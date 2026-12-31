import type { NormalizedLandmark, VisionModelState } from '../core/types';
import {
  computeFingerExtensions,
  computeHandRotationDeg,
  computePinchRatio,
} from '../gestures/classifiers';
import { HAND_LANDMARK_INDICES } from '../vision/config';
import { HandTrackerService } from '../vision/HandTrackerService';
import { AirHandStabilityFilter } from './AirTrackingStability';
import { createCameraPoint } from './coordinates';
import type {
  AirHandFingerGroups,
  AirHandLandmarkFrame,
  AirPalmFacing,
  AirPalmOrientation,
  CameraNormalizedPoint,
} from './types';

export interface AirHandTrackerConfig {
  readonly numHands?: number;
  readonly minConfidence?: number;
  readonly smoothingAlpha?: number;
  readonly delegate?: 'GPU' | 'CPU';
}

function sliceGroup(
  landmarks: readonly NormalizedLandmark[],
  indices: readonly number[],
): CameraNormalizedPoint[] {
  const pts: CameraNormalizedPoint[] = [];
  for (const idx of indices) {
    const lm = landmarks[idx];
    if (lm) pts.push(createCameraPoint(lm));
  }
  return pts;
}

function computePalmCenter(landmarks: readonly NormalizedLandmark[]): CameraNormalizedPoint | null {
  const anchors = [0, 5, 9, 13, 17];
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let count = 0;
  for (const idx of anchors) {
    const lm = landmarks[idx];
    if (!lm) continue;
    sx += lm.x;
    sy += lm.y;
    sz += lm.z;
    count += 1;
  }
  if (count === 0) return null;
  return {
    space: 'camera',
    x: sx / count,
    y: sy / count,
    z: sz / count,
  };
}

function computePalmOrientation(
  landmarks: readonly NormalizedLandmark[],
  handedness: 'Left' | 'Right' | 'Unknown',
): AirPalmOrientation {
  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const pinkyMcp = landmarks[17];
  const rollDeg = Math.round(computeHandRotationDeg(landmarks));

  if (!wrist || !indexMcp || !pinkyMcp) {
    return {
      normal: { x: 0, y: 0, z: -1 },
      facing: 'camera',
      rollDeg,
    };
  }

  // Vector from wrist to index knuckle & wrist to pinky knuckle
  const v1 = { x: indexMcp.x - wrist.x, y: indexMcp.y - wrist.y, z: indexMcp.z - wrist.z };
  const v2 = { x: pinkyMcp.x - wrist.x, y: pinkyMcp.y - wrist.y, z: pinkyMcp.z - wrist.z };

  // Cross product v1 x v2 yields palm normal
  let nx = v1.y * v2.z - v1.z * v2.y;
  let ny = v1.z * v2.x - v1.x * v2.z;
  let nz = v1.x * v2.y - v1.y * v2.x;
  const mag = Math.max(1e-5, Math.hypot(nx, ny, nz));
  nx /= mag;
  ny /= mag;
  nz /= mag;

  // Flip sign based on anatomical handedness parity in camera coordinates
  const parity = handedness === 'Left' ? -1 : 1;
  const alignedZ = nz * parity;

  let facing: AirPalmFacing = 'side';
  if (alignedZ < -0.35) facing = 'camera';
  else if (alignedZ > 0.35) facing = 'away';

  return {
    normal: {
      x: Number((nx * parity).toFixed(3)),
      y: Number((ny * parity).toFixed(3)),
      z: Number(alignedZ.toFixed(3)),
    },
    facing,
    rollDeg,
  };
}

function computeHandOpenness(landmarks: readonly NormalizedLandmark[]): number {
  const { ratios } = computeFingerExtensions(landmarks);
  const avg = (ratios.thumb + ratios.index + ratios.middle + ratios.ring + ratios.pinky) / 5;
  // Normalize typical range ~0.75 (fist) .. ~1.55 (wide open palm)
  return Math.max(0, Math.min(1, Number(((avg - 0.78) / 0.72).toFixed(2))));
}

function isHandPartiallyOccluded(landmarks: readonly NormalizedLandmark[]): boolean {
  let edgeHits = 0;
  for (const lm of landmarks) {
    if (lm.x <= 0.015 || lm.x >= 0.985 || lm.y <= 0.015 || lm.y >= 0.985) {
      edgeHits += 1;
    }
  }
  return edgeHits >= 3;
}

/**
 * AirSpace multi-hand landmarker built on MediaPipe HandLandmarker.
 * Extracts all 21 standard landmarks, finger groups, palm center & orientation,
 * extension states, hand openness, handedness, and cross-frame stable identities.
 */
export class AirHandTracker {
  private readonly service: HandTrackerService;
  private readonly stabilityFilter = new AirHandStabilityFilter();
  private smoothingAlpha = 0.42;
  private minConfidence = 0.52;

  constructor(smoothingAlpha = 0.42) {
    this.smoothingAlpha = smoothingAlpha;
    this.service = new HandTrackerService(smoothingAlpha, true);
  }

  public getState(): VisionModelState {
    return this.service.getState();
  }

  public getDelegate(): 'GPU' | 'CPU' | null {
    return this.service.getDelegate();
  }

  public isAvailable(): boolean {
    return this.service.getState() === 'ready';
  }

  public getRejectedOutliers(): number {
    return this.stabilityFilter.getRejectedOutlierCount();
  }

  public setSmoothing(alpha: number): void {
    this.smoothingAlpha = alpha;
    this.service.setSmoothing(alpha);
  }

  public async setConfidenceThreshold(threshold: number): Promise<void> {
    this.minConfidence = threshold;
    await this.service.updateThresholds(threshold);
  }

  public async load(config: AirHandTrackerConfig = {}): Promise<boolean> {
    this.minConfidence = config.minConfidence ?? this.minConfidence;
    try {
      await this.service.load({
        numHands: config.numHands ?? 2,
        minHandDetectionConfidence: this.minConfidence,
        minHandPresenceConfidence: this.minConfidence,
        minTrackingConfidence: Math.max(0.25, this.minConfidence - 0.05),
        smoothingAlpha: config.smoothingAlpha ?? this.smoothingAlpha,
        preferredDelegate: config.delegate ?? 'GPU',
        skipSmoothing: true,
      });
      return this.service.getState() === 'ready';
    } catch {
      return false;
    }
  }

  public detect(
    video: HTMLVideoElement | HTMLCanvasElement,
    timestampMs: number,
  ): AirHandLandmarkFrame[] {
    if (this.service.getState() !== 'ready') return [];
    const rawResults = this.service.detect(video as HTMLVideoElement, timestampMs);
    if (rawResults.length === 0) {
      this.stabilityFilter.stabilizeHands([], this.smoothingAlpha, timestampMs);
      return [];
    }

    const filtered = rawResults.filter((h) => h.confidence >= Math.max(0.2, this.minConfidence * 0.65));
    const stabilized = this.stabilityFilter.stabilizeHands(filtered, this.smoothingAlpha, timestampMs);

    return stabilized.map(({ item: hand, stableId, smoothedLandmarks: lms }) => {
      const pinchRatio = computePinchRatio(lms);
      const { map: fingerExtensions } = computeFingerExtensions(lms);
      const palmCenter = computePalmCenter(lms);
      const palmOrientation = computePalmOrientation(lms, hand.handedness);
      const openness = computeHandOpenness(lms);
      const partiallyOccluded = isHandPartiallyOccluded(lms);

      const fingerGroups: AirHandFingerGroups = {
        thumb: sliceGroup(lms, [1, 2, 3, 4]),
        index: sliceGroup(lms, [5, 6, 7, 8]),
        middle: sliceGroup(lms, [9, 10, 11, 12]),
        ring: sliceGroup(lms, [13, 14, 15, 16]),
        pinky: sliceGroup(lms, [17, 18, 19, 20]),
      };

      const wristLm = lms[HAND_LANDMARK_INDICES.wrist] ?? null;
      const thumbLm = lms[HAND_LANDMARK_INDICES.thumbTip] ?? null;
      const indexLm = lms[HAND_LANDMARK_INDICES.indexTip] ?? null;
      const rawIndexLm = hand.landmarks[HAND_LANDMARK_INDICES.indexTip] ?? null;
      const middleLm = lms[HAND_LANDMARK_INDICES.middleTip] ?? null;
      const ringLm = lms[HAND_LANDMARK_INDICES.ringTip] ?? null;
      const pinkyLm = lms[HAND_LANDMARK_INDICES.pinkyTip] ?? null;

      return {
        stableId,
        handedness: hand.handedness,
        confidence: hand.confidence,
        landmarks: lms,
        wrist: wristLm ? createCameraPoint(wristLm) : null,
        thumbTip: thumbLm ? createCameraPoint(thumbLm) : null,
        indexTip: indexLm ? createCameraPoint(indexLm) : null,
        rawIndexTip: rawIndexLm ? createCameraPoint(rawIndexLm) : null,
        fingerTips: {
          thumbTip: thumbLm ? createCameraPoint(thumbLm) : null,
          indexTip: indexLm ? createCameraPoint(indexLm) : null,
          middleTip: middleLm ? createCameraPoint(middleLm) : null,
          ringTip: ringLm ? createCameraPoint(ringLm) : null,
          pinkyTip: pinkyLm ? createCameraPoint(pinkyLm) : null,
        },
        fingerGroups,
        palmCenter,
        palmOrientation,
        fingerExtensions,
        openness,
        pinchRatio,
        partiallyOccluded,
      };
    });
  }

  public dispose(): void {
    this.stabilityFilter.reset();
    this.service.dispose();
  }
}
