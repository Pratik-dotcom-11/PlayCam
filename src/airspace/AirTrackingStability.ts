import type { NormalizedLandmark } from '../core/types';

export interface HandMatchInput {
  readonly handedness: 'Left' | 'Right' | 'Unknown';
  readonly wrist: NormalizedLandmark | null;
  readonly landmarks: readonly NormalizedLandmark[];
}

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);
const WRIST_PALM_INDICES = new Set([0, 1, 5, 9, 13, 17]);

/**
 * Low-overhead One Euro Filter (Casiez et al., CHI 2012) for a single scalar signal.
 * Suppresses sensor jitter when stationary while sharply raising cutoff frequency
 * during rapid hand motion so the skeleton tracks movement with minimal latency.
 */
export class OneEuroScalar {
  private hasValue = false;
  private prevX = 0;
  private prevDx = 0;

  public reset(): void {
    this.hasValue = false;
    this.prevX = 0;
    this.prevDx = 0;
  }

  public filter(
    value: number,
    dtSec: number,
    minCutoff: number,
    beta: number,
    dCutoff = 1.0,
  ): number {
    if (!this.hasValue || !Number.isFinite(this.prevX)) {
      this.prevX = value;
      this.prevDx = 0;
      this.hasValue = true;
      return value;
    }

    const dt = Math.max(1 / 240, Math.min(0.25, dtSec));
    const dx = (value - this.prevX) / dt;
    const aD = smoothingFactor(dt, dCutoff);
    const edx = aD * dx + (1 - aD) * this.prevDx;
    this.prevDx = edx;

    const cutoff = minCutoff + beta * Math.abs(edx);
    const a = smoothingFactor(dt, cutoff);
    const filtered = a * value + (1 - a) * this.prevX;
    this.prevX = filtered;
    return filtered;
  }
}

function smoothingFactor(dtSec: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * dtSec;
  return r / (r + 1);
}

interface LandmarkFilterTriplet {
  readonly x: OneEuroScalar;
  readonly y: OneEuroScalar;
  readonly z: OneEuroScalar;
}

interface TrackedHandSlot {
  stableId: string;
  handedness: 'Left' | 'Right' | 'Unknown';
  anchorX: number;
  anchorY: number;
  missingFrames: number;
  consecutiveOutliers: number;
  lastTimestampMs: number;
  velocityNormPerSec: number;
  filters: LandmarkFilterTriplet[];
  smoothedLandmarks: NormalizedLandmark[];
}

function createFilterTriplets(count: number): LandmarkFilterTriplet[] {
  const out: LandmarkFilterTriplet[] = new Array(count);
  for (let i = 0; i < count; i++) {
    out[i] = {
      x: new OneEuroScalar(),
      y: new OneEuroScalar(),
      z: new OneEuroScalar(),
    };
  }
  return out;
}

/**
 * Single-stage adaptive One Euro landmark filter, teleport-spike guard,
 * and stable cross-frame multi-hand identity matcher.
 *
 * Cutoffs are differentiated by anatomical role:
 *   - Wrist / palm anchors: calmer damping for stable hand basis
 *   - Intermediate finger joints: balanced response
 *   - Fingertips (4, 8, 12, 16, 20): highest speed responsiveness for pointing & pinching
 */
export class AirHandStabilityFilter {
  private slots = new Map<string, TrackedHandSlot>();
  private nextSlotSeq = 1;
  private outlierCount = 0;

  public getRejectedOutlierCount(): number {
    return this.outlierCount;
  }

  public getSlotVelocity(stableId: string): number {
    return this.slots.get(stableId)?.velocityNormPerSec ?? 0;
  }

  public reset(): void {
    this.slots.clear();
    this.nextSlotSeq = 1;
    this.outlierCount = 0;
  }

  public stabilizeHands<T extends HandMatchInput>(
    detections: readonly T[],
    baseAlpha = 0.36,
    timestampMs?: number,
  ): Array<{ item: T; stableId: string; smoothedLandmarks: NormalizedLandmark[] }> {
    const nowMs = typeof timestampMs === 'number' && Number.isFinite(timestampMs) ? timestampMs : 0;

    // Age existing slots cleanly; purge departed hands quickly so nothing ghosts
    for (const [key, slot] of this.slots.entries()) {
      slot.missingFrames += 1;
      if (slot.missingFrames > 8) {
        this.slots.delete(key);
      }
    }

    // Map user smoothing setting [0.10..0.85] into One Euro base cutoff multiplier.
    // Higher baseAlpha feels snappier (matching legacy semantics inside AirSpaceSettings).
    const snappyScale = Math.max(0.55, Math.min(2.2, 0.6 + baseAlpha * 1.9));

    const usedSlotIds = new Set<string>();
    const results: Array<{ item: T; stableId: string; smoothedLandmarks: NormalizedLandmark[] }> = [];

    for (const det of detections) {
      const anchor = det.wrist ?? det.landmarks[9] ?? det.landmarks[0];
      const ax = anchor?.x ?? 0.5;
      const ay = anchor?.y ?? 0.5;

      // Match closest active slot prioritizing handedness parity
      let matchedSlot: TrackedHandSlot | null = null;
      let bestScore = Infinity;

      for (const slot of this.slots.values()) {
        if (usedSlotIds.has(slot.stableId)) continue;
        const dist = Math.hypot(ax - slot.anchorX, ay - slot.anchorY);
        const handednessPenalty =
          det.handedness !== 'Unknown' &&
          slot.handedness !== 'Unknown' &&
          det.handedness !== slot.handedness
            ? 0.45
            : 0;
        const score = dist + handednessPenalty;
        if (dist < 0.42 && score < bestScore) {
          bestScore = score;
          matchedSlot = slot;
        }
      }

      if (!matchedSlot) {
        const prefix = det.handedness === 'Unknown' ? 'Hand' : det.handedness;
        const stableId = `${prefix}-${this.nextSlotSeq++}`;
        const filters = createFilterTriplets(det.landmarks.length);
        const copied: NormalizedLandmark[] = new Array(det.landmarks.length);
        for (let i = 0; i < det.landmarks.length; i++) {
          const lm = det.landmarks[i];
          copied[i] = {
            x: filters[i].x.filter(lm.x, 1 / 60, 1.8, 35),
            y: filters[i].y.filter(lm.y, 1 / 60, 1.8, 35),
            z: filters[i].z.filter(lm.z, 1 / 60, 1.4, 24),
            visibility: lm.visibility,
          };
        }
        matchedSlot = {
          stableId,
          handedness: det.handedness,
          anchorX: ax,
          anchorY: ay,
          missingFrames: 0,
          consecutiveOutliers: 0,
          lastTimestampMs: nowMs,
          velocityNormPerSec: 0,
          filters,
          smoothedLandmarks: copied,
        };
        this.slots.set(stableId, matchedSlot);
        usedSlotIds.add(stableId);
        results.push({ item: det, stableId, smoothedLandmarks: copied });
        continue;
      }

      usedSlotIds.add(matchedSlot.stableId);
      matchedSlot.missingFrames = 0;

      const dtSec =
        nowMs > 0 && matchedSlot.lastTimestampMs > 0
          ? Math.max(1 / 240, Math.min(0.25, (nowMs - matchedSlot.lastTimestampMs) / 1000))
          : 1 / 30;
      const jumpDist = Math.hypot(ax - matchedSlot.anchorX, ay - matchedSlot.anchorY);

      // Guard only against truly impossible single-frame teleports (> 38% frame width).
      // Fast real hand sweeps (0.15..0.36) pass through immediately with zero dropped frames.
      if (jumpDist > 0.38 && matchedSlot.consecutiveOutliers < 1) {
        matchedSlot.consecutiveOutliers += 1;
        matchedSlot.lastTimestampMs = nowMs;
        this.outlierCount += 1;
        results.push({
          item: det,
          stableId: matchedSlot.stableId,
          smoothedLandmarks: matchedSlot.smoothedLandmarks,
        });
        continue;
      }

      matchedSlot.consecutiveOutliers = 0;
      matchedSlot.anchorX = ax;
      matchedSlot.anchorY = ay;
      matchedSlot.lastTimestampMs = nowMs;
      matchedSlot.velocityNormPerSec = jumpDist / dtSec;
      if (det.handedness !== 'Unknown') {
        matchedSlot.handedness = det.handedness;
      }

      const count = det.landmarks.length;
      if (matchedSlot.filters.length !== count) {
        matchedSlot.filters = createFilterTriplets(count);
      }

      const nextLandmarks: NormalizedLandmark[] = new Array(count);
      for (let i = 0; i < count; i++) {
        const cur = det.landmarks[i];
        const f = matchedSlot.filters[i];

        let minCutoff: number;
        let beta: number;
        if (FINGERTIP_INDICES.has(i)) {
          minCutoff = 1.85 * snappyScale;
          beta = 40 * snappyScale;
        } else if (WRIST_PALM_INDICES.has(i)) {
          minCutoff = 1.15 * snappyScale;
          beta = 26 * snappyScale;
        } else {
          minCutoff = 1.45 * snappyScale;
          beta = 32 * snappyScale;
        }

        nextLandmarks[i] = {
          x: f.x.filter(cur.x, dtSec, minCutoff, beta),
          y: f.y.filter(cur.y, dtSec, minCutoff, beta),
          z: f.z.filter(cur.z, dtSec, minCutoff * 0.8, beta * 0.65),
          visibility: cur.visibility,
        };
      }

      matchedSlot.smoothedLandmarks = nextLandmarks;
      results.push({
        item: det,
        stableId: matchedSlot.stableId,
        smoothedLandmarks: nextLandmarks,
      });
    }

    return results;
  }
}

/**
 * Lightweight 16x12 video luminance sampler to detect low-light conditions
 * cleanly without introducing GPU readback bottlenecks.
 */
export class VideoLumaMonitor {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private lastSampleMs = 0;
  private lastLuma: number | null = null;

  public sample(video: HTMLVideoElement, nowMs: number): { luma: number | null; lowLight: boolean } {
    if (nowMs - this.lastSampleMs < 750) {
      return {
        luma: this.lastLuma,
        lowLight: this.lastLuma !== null && this.lastLuma < 56,
      };
    }
    this.lastSampleMs = nowMs;

    if (typeof document === 'undefined' || video.readyState < 2 || video.videoWidth === 0) {
      return { luma: this.lastLuma, lowLight: false };
    }

    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = 16;
      this.canvas.height = 12;
      this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    }
    const ctx = this.ctx;
    if (!ctx) return { luma: this.lastLuma, lowLight: false };

    try {
      ctx.drawImage(video, 0, 0, 16, 12);
      const data = ctx.getImageData(0, 0, 16, 12).data;
      let sum = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      this.lastLuma = Math.round(sum / Math.max(1, pixels));
    } catch {
      // Ignore transient frame read errors
    }

    return {
      luma: this.lastLuma,
      lowLight: this.lastLuma !== null && this.lastLuma < 56,
    };
  }

  public reset(): void {
    this.lastSampleMs = 0;
    this.lastLuma = null;
  }
}
