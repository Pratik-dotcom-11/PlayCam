import type { NormalizedLandmark } from '../core/types';

export interface HandMatchInput {
  readonly handedness: 'Left' | 'Right' | 'Unknown';
  readonly wrist: NormalizedLandmark | null;
  readonly landmarks: readonly NormalizedLandmark[];
}

interface TrackedHandSlot {
  stableId: string;
  handedness: 'Left' | 'Right' | 'Unknown';
  anchorX: number;
  anchorY: number;
  missingFrames: number;
  consecutiveOutliers: number;
  smoothedLandmarks: NormalizedLandmark[];
}

/**
 * Adaptive velocity-aware landmark smoother, outlier jump filter,
 * and stable cross-frame multi-hand identity matcher.
 * Avoids sluggish smoothing lag during fast deliberate movements while
 * damping sensor micro-jitter when steady.
 */
export class AirHandStabilityFilter {
  private slots = new Map<string, TrackedHandSlot>();
  private nextSlotSeq = 1;
  private outlierCount = 0;

  public getRejectedOutlierCount(): number {
    return this.outlierCount;
  }

  public reset(): void {
    this.slots.clear();
    this.nextSlotSeq = 1;
    this.outlierCount = 0;
  }

  public stabilizeHands<T extends HandMatchInput>(
    detections: readonly T[],
    baseAlpha = 0.42,
  ): Array<{ item: T; stableId: string; smoothedLandmarks: NormalizedLandmark[] }> {
    // Age existing slots cleanly
    for (const [key, slot] of this.slots.entries()) {
      slot.missingFrames += 1;
      if (slot.missingFrames > 14) {
        this.slots.delete(key);
      }
    }

    const usedSlotIds = new Set<string>();
    const results: Array<{ item: T; stableId: string; smoothedLandmarks: NormalizedLandmark[] }> = [];

    for (const det of detections) {
      const anchor = det.wrist ?? det.landmarks[9] ?? det.landmarks[0];
      const ax = anchor?.x ?? 0.5;
      const ay = anchor?.y ?? 0.5;

      // Find best matching slot prioritizing handedness + minimum Euclidean anchor distance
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
        if (dist < 0.34 && score < bestScore) {
          bestScore = score;
          matchedSlot = slot;
        }
      }

      if (!matchedSlot) {
        const prefix = det.handedness === 'Unknown' ? 'Hand' : det.handedness;
        const stableId = `${prefix}-${this.nextSlotSeq++}`;
        const copied = det.landmarks.map((lm) => ({ ...lm }));
        matchedSlot = {
          stableId,
          handedness: det.handedness,
          anchorX: ax,
          anchorY: ay,
          missingFrames: 0,
          consecutiveOutliers: 0,
          smoothedLandmarks: copied,
        };
        this.slots.set(stableId, matchedSlot);
        usedSlotIds.add(stableId);
        results.push({ item: det, stableId, smoothedLandmarks: copied });
        continue;
      }

      usedSlotIds.add(matchedSlot.stableId);
      matchedSlot.missingFrames = 0;

      const jumpDist = Math.hypot(ax - matchedSlot.anchorX, ay - matchedSlot.anchorY);
      // Outlier guard: ignore impossible single-frame teleport unless sustained for 2 frames
      if (jumpDist > 0.24 && matchedSlot.consecutiveOutliers < 2) {
        matchedSlot.consecutiveOutliers += 1;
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
      if (det.handedness !== 'Unknown') {
        matchedSlot.handedness = det.handedness;
      }

      // Adaptive velocity-aware EMA: higher speed raises alpha dynamically to prevent input lag
      const speedBoost = Math.min(0.45, jumpDist * 3.8);
      const alpha = Math.max(0.18, Math.min(0.92, baseAlpha + speedBoost));
      const inv = 1 - alpha;

      const prev = matchedSlot.smoothedLandmarks;
      if (prev.length !== det.landmarks.length) {
        matchedSlot.smoothedLandmarks = det.landmarks.map((lm) => ({ ...lm }));
      } else {
        matchedSlot.smoothedLandmarks = det.landmarks.map((cur, idx) => {
          const old = prev[idx];
          return {
            x: old.x * inv + cur.x * alpha,
            y: old.y * inv + cur.y * alpha,
            z: old.z * inv + cur.z * alpha,
            visibility: cur.visibility,
          };
        });
      }

      results.push({
        item: det,
        stableId: matchedSlot.stableId,
        smoothedLandmarks: matchedSlot.smoothedLandmarks,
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
