import type { HeadOrientation } from '../core/types';
import {
  CALIBRATION_TARGET_ORDER,
  DEFAULT_CALIBRATION_DATA,
  createDefaultCalibrationTargets,
} from './AirSpaceSettings';
import { extractRawIndexFingertip } from './AirIndexFingerTracker';
import { cameraToCoverVisual, cameraToMirroredVisual, solveAffineTransform } from './coordinates';
import type {
  AirCalibrationBounds,
  AirCalibrationData,
  AirCalibrationTargetId,
  AirCalibrationTargetSample,
  AirFaceLandmarkFrame,
  AirGazeEstimate,
  AirHandLandmarkFrame,
  AirHeadPose,
} from './types';

/**
 * Selects the active controlling hand.
 * Strictly respects explicit 'Right' / 'Left' preference (never falls back to the opposite hand).
 */
export function selectPreferredHand(
  hands: readonly AirHandLandmarkFrame[],
  preferredHand: 'auto' | 'Right' | 'Left',
): AirHandLandmarkFrame | null {
  if (hands.length === 0) return null;
  if (preferredHand !== 'auto') {
    const exact = hands.find((h) => h.handedness === preferredHand);
    return exact ?? null;
  }
  return hands[0];
}

const REQUIRED_STEADY_SAMPLES = 16;
const MIN_MANUAL_SAMPLES = 4;

interface RawTargetSample {
  visualX: number;
  visualY: number;
  rawX: number;
  rawY: number;
  conf: number;
  pinch: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) * 0.5 : sorted[mid];
}

/**
 * Rejects outlier fingertip captures using Median Absolute Deviation (MAD)
 * so single-frame landmark glitches never skew calibration targets.
 */
function robustAverageSamples(samples: readonly RawTargetSample[]): {
  visualX: number;
  visualY: number;
  rawX: number;
  rawY: number;
  conf: number;
  pinch: number;
} {
  const medVX = median(samples.map((s) => s.visualX));
  const medVY = median(samples.map((s) => s.visualY));
  const dists = samples.map((s) => Math.hypot(s.visualX - medVX, s.visualY - medVY));
  const mad = Math.max(0.008, median(dists));
  const threshold = mad * 2.5;

  const inliers = samples.filter((_, i) => dists[i] <= threshold);
  const pool = inliers.length >= 2 ? inliers : samples;
  const n = pool.length;

  return {
    visualX: pool.reduce((s, p) => s + p.visualX, 0) / n,
    visualY: pool.reduce((s, p) => s + p.visualY, 0) / n,
    rawX: pool.reduce((s, p) => s + p.rawX, 0) / n,
    rawY: pool.reduce((s, p) => s + p.rawY, 0) / n,
    conf: pool.reduce((s, p) => s + p.conf, 0) / n,
    pinch: pool.reduce((s, p) => s + p.pinch, 0) / n,
  };
}

/**
 * Interactive 5-Target Spatial Calibration Manager (Centre + 4 Corners).
 * Captures real MediaPipe landmark 8 (index fingertip) positions in object-cover visual space,
 * rejects outliers via MAD filtering, computes a 2D least-squares affine mapping + fallback bounds,
 * preserves mirror polarity, and refuses automatic completion without real tracking input.
 */
export class AirCalibrationManager {
  private data: AirCalibrationData;
  private targetSamples: RawTargetSample[] = [];
  private lastSamplePoint: { x: number; y: number } | null = null;
  private neutralHeadAccum = { yaw: 0, pitch: 0, roll: 0, count: 0 };
  private neutralGazeAccum = { h: 0, v: 0, count: 0 };
  private pinchReleaseSeen = true;
  private calibratedWithMirrored = true;

  constructor(initial?: AirCalibrationData | null) {
    this.data = initial ? { ...initial } : { ...DEFAULT_CALIBRATION_DATA };
    this.calibratedWithMirrored = initial?.calibratedWithMirrored ?? true;
  }

  public getData(): AirCalibrationData {
    return this.data;
  }

  public beginCalibration(): AirCalibrationData {
    this.targetSamples = [];
    this.lastSamplePoint = null;
    this.neutralHeadAccum = { yaw: 0, pitch: 0, roll: 0, count: 0 };
    this.neutralGazeAccum = { h: 0, v: 0, count: 0 };
    this.pinchReleaseSeen = true;

    this.data = {
      ...DEFAULT_CALIBRATION_DATA,
      completed: false,
      step: 'center',
      sampleCount: 0,
      activeTargetProgress: 0,
      trackingReadyForSample: false,
      targets: createDefaultCalibrationTargets(),
      affineTransform: null,
      calibratedWithMirrored: this.calibratedWithMirrored,
      errorReason: null,
      calibratedAtMs: null,
    };
    return this.data;
  }

  public recordSample(options: {
    readonly hands: readonly AirHandLandmarkFrame[];
    readonly faces: readonly AirFaceLandmarkFrame[];
    readonly headPose: AirHeadPose;
    readonly gaze: AirGazeEstimate;
    readonly mirrored: boolean;
    readonly confidenceThreshold: number;
    readonly preferredHand: 'auto' | 'Right' | 'Left';
    readonly isPinching?: boolean;
    readonly videoWidth?: number;
    readonly videoHeight?: number;
    readonly viewportWidth?: number;
    readonly viewportHeight?: number;
  }): AirCalibrationData {
    if (this.data.step === 'complete' || this.data.step === 'failed') {
      return this.data;
    }

    const {
      hands,
      headPose,
      gaze,
      mirrored,
      confidenceThreshold,
      preferredHand,
      isPinching = false,
      videoWidth = 0,
      videoHeight = 0,
      viewportWidth = 0,
      viewportHeight = 0,
    } = options;

    this.calibratedWithMirrored = mirrored;

    if (!isPinching) {
      this.pinchReleaseSeen = true;
    }

    if (this.data.step === 'center') {
      if (headPose.available) {
        this.neutralHeadAccum.yaw += headPose.orientation.yaw;
        this.neutralHeadAccum.pitch += headPose.orientation.pitch;
        this.neutralHeadAccum.roll += headPose.orientation.roll;
        this.neutralHeadAccum.count += 1;
      }
      if (gaze.available) {
        this.neutralGazeAccum.h += gaze.horizontal;
        this.neutralGazeAccum.v += gaze.vertical;
        this.neutralGazeAccum.count += 1;
      }
    }

    const primaryHand = selectPreferredHand(hands, preferredHand);
    const tip = primaryHand ? extractRawIndexFingertip(primaryHand) : null;
    const minNeededConf = Math.max(0.25, confidenceThreshold * 0.78);

    if (!primaryHand || !tip || primaryHand.confidence < minNeededConf) {
      this.lastSamplePoint = null;
      this.data = {
        ...this.data,
        trackingReadyForSample: false,
      };
      return this.data;
    }

    // Use exact object-cover visual coordinates when video/viewport dimensions are available
    // so calibration coordinates match the displayed <video> preview identically.
    const visual =
      videoWidth > 0 && videoHeight > 0 && viewportWidth > 0 && viewportHeight > 0
        ? cameraToCoverVisual(tip, mirrored, videoWidth, videoHeight, viewportWidth, viewportHeight)
        : cameraToMirroredVisual({ space: 'camera', x: tip.x, y: tip.y, z: tip.z }, mirrored);

    if (this.lastSamplePoint) {
      const dist = Math.hypot(visual.x - this.lastSamplePoint.x, visual.y - this.lastSamplePoint.y);
      if (dist > 0.048) {
        // User is moving between targets: restart hold dwell cleanly
        this.targetSamples = [];
      }
    }
    this.lastSamplePoint = { x: visual.x, y: visual.y };

    this.targetSamples.push({
      visualX: visual.x,
      visualY: visual.y,
      rawX: tip.x,
      rawY: tip.y,
      conf: primaryHand.confidence,
      pinch: primaryHand.pinchRatio,
    });
    if (this.targetSamples.length > 24) {
      this.targetSamples.shift();
    }

    const activeId = this.data.step as AirCalibrationTargetId;
    const progress = Math.min(1, this.targetSamples.length / REQUIRED_STEADY_SAMPLES);
    const activeSample = this.data.targets[activeId];

    const updatedTargets = {
      ...this.data.targets,
      [activeId]: {
        ...activeSample,
        sampleCount: this.targetSamples.length,
        confidence: primaryHand.confidence,
      },
    };

    const headCenter: HeadOrientation =
      this.neutralHeadAccum.count > 0
        ? {
            yaw: Math.round(this.neutralHeadAccum.yaw / this.neutralHeadAccum.count),
            pitch: Math.round(this.neutralHeadAccum.pitch / this.neutralHeadAccum.count),
            roll: Math.round(this.neutralHeadAccum.roll / this.neutralHeadAccum.count),
          }
        : this.data.neutralHeadPose;

    const gazeCenter =
      this.neutralGazeAccum.count > 0
        ? {
            horizontal: Number((this.neutralGazeAccum.h / this.neutralGazeAccum.count).toFixed(3)),
            vertical: Number((this.neutralGazeAccum.v / this.neutralGazeAccum.count).toFixed(3)),
          }
        : this.data.neutralGazeOffset;

    this.data = {
      ...this.data,
      sampleCount: this.data.sampleCount + 1,
      activeTargetProgress: progress,
      trackingReadyForSample: true,
      targets: updatedTargets,
      neutralHeadPose: headCenter,
      neutralGazeOffset: gazeCenter,
    };

    const pinchCommitReady =
      isPinching && this.pinchReleaseSeen && this.targetSamples.length >= MIN_MANUAL_SAMPLES;
    if (this.targetSamples.length >= REQUIRED_STEADY_SAMPLES || pinchCommitReady) {
      if (isPinching) {
        this.pinchReleaseSeen = false;
      }
      this.commitCurrentTarget();
    }

    return this.data;
  }

  public captureCurrentTargetManual(): { readonly ok: boolean; readonly reason?: string } {
    if (this.data.step === 'complete' || this.data.step === 'failed') {
      return { ok: false, reason: 'Calibration is not in an active target capture step.' };
    }
    if (!this.data.trackingReadyForSample || this.targetSamples.length < MIN_MANUAL_SAMPLES) {
      return {
        ok: false,
        reason: 'Point your index finger steadily inside the camera view before capturing this target.',
      };
    }
    this.commitCurrentTarget();
    return { ok: true };
  }

  public commitCurrentTarget(): AirCalibrationData {
    if (this.data.step === 'complete' || this.data.step === 'failed') {
      return this.data;
    }

    const activeId = this.data.step as AirCalibrationTargetId;
    if (this.targetSamples.length === 0) {
      return this.data;
    }

    const avg = robustAverageSamples(this.targetSamples);

    const lockedTarget: AirCalibrationTargetSample = {
      ...this.data.targets[activeId],
      capturedVisualX: Number(avg.visualX.toFixed(4)),
      capturedVisualY: Number(avg.visualY.toFixed(4)),
      sampleCount: this.targetSamples.length,
      confidence: Number(avg.conf.toFixed(2)),
      completed: true,
    };

    const nextTargets = {
      ...this.data.targets,
      [activeId]: lockedTarget,
    };

    const nextNeutralHand =
      activeId === 'center'
        ? { space: 'camera' as const, x: avg.rawX, y: avg.rawY, z: 0 }
        : this.data.neutralHandPoint;

    const nextPinchRatio =
      activeId === 'center' ? Number(avg.pinch.toFixed(3)) : this.data.baselinePinchRatio;

    this.targetSamples = [];
    this.lastSamplePoint = null;

    const idx = CALIBRATION_TARGET_ORDER.indexOf(activeId);
    const nextId = CALIBRATION_TARGET_ORDER[idx + 1];

    if (!nextId) {
      return this.finalizeFromTargets(nextTargets, nextNeutralHand, nextPinchRatio);
    }

    this.data = {
      ...this.data,
      step: nextId,
      activeTargetProgress: 0,
      targets: nextTargets,
      neutralHandPoint: nextNeutralHand,
      baselinePinchRatio: nextPinchRatio,
      errorReason: null,
    };
    return this.data;
  }

  private finalizeFromTargets(
    targets: Readonly<Record<AirCalibrationTargetId, AirCalibrationTargetSample>>,
    neutralHandPoint: AirCalibrationData['neutralHandPoint'],
    baselinePinchRatio: number,
  ): AirCalibrationData {
    const tl = targets.top_left;
    const tr = targets.top_right;
    const br = targets.bottom_right;
    const bl = targets.bottom_left;
    const center = targets.center;

    if (
      tl.capturedVisualX === null ||
      tl.capturedVisualY === null ||
      tr.capturedVisualX === null ||
      tr.capturedVisualY === null ||
      br.capturedVisualX === null ||
      br.capturedVisualY === null ||
      bl.capturedVisualX === null ||
      bl.capturedVisualY === null
    ) {
      this.data = {
        ...this.data,
        completed: false,
        step: 'failed',
        targets,
        affineTransform: null,
        errorReason: 'Not all corner targets captured valid tracking samples.',
      };
      return this.data;
    }

    const leftX = (tl.capturedVisualX + bl.capturedVisualX) * 0.5;
    const rightX = (tr.capturedVisualX + br.capturedVisualX) * 0.5;
    const topY = (tl.capturedVisualY + tr.capturedVisualY) * 0.5;
    const bottomY = (bl.capturedVisualY + br.capturedVisualY) * 0.5;

    const spanX = rightX - leftX;
    const spanY = bottomY - topY;

    if (spanX < 0.08 || spanY < 0.06) {
      this.data = {
        ...this.data,
        completed: false,
        step: 'failed',
        targets,
        affineTransform: null,
        activeTargetProgress: 0,
        errorReason:
          spanX < 0
            ? 'Horizontal range appeared inverted. Check Mirror setting or point left then right and recalibrate.'
            : 'Captured hand movement range was too narrow. Move comfortably toward each corner target and recalibrate.',
      };
      return this.data;
    }

    // Solve 2D least-squares affine mapping from all 5 valid points (center + 4 corners)
    const pairs = [center, tl, tr, br, bl]
      .filter((t) => t.capturedVisualX !== null && t.capturedVisualY !== null)
      .map((t) => ({
        visualX: t.capturedVisualX as number,
        visualY: t.capturedVisualY as number,
        screenX: t.screenNormX,
        screenY: t.screenNormY,
      }));
    const affineTransform = solveAffineTransform(pairs);

    // Also compute extrapolated reachBounds fallback for legacy compatibility
    const marginPadX = spanX * (0.12 / 0.76);
    const marginPadY = spanY * (0.14 / 0.72);
    const reachBounds: AirCalibrationBounds = {
      minX: Math.max(0.01, Number((leftX - marginPadX).toFixed(4))),
      maxX: Math.min(0.99, Number((rightX + marginPadX).toFixed(4))),
      minY: Math.max(0.01, Number((topY - marginPadY).toFixed(4))),
      maxY: Math.min(0.99, Number((bottomY + marginPadY).toFixed(4))),
    };

    this.data = {
      ...this.data,
      completed: true,
      step: 'complete',
      activeTargetProgress: 1,
      targets,
      neutralHandPoint,
      reachBounds,
      affineTransform,
      calibratedWithMirrored: this.calibratedWithMirrored,
      baselinePinchRatio,
      errorReason: null,
      calibratedAtMs: Date.now(),
    };
    return this.data;
  }

  public loadPersisted(saved: AirCalibrationData): void {
    this.data = { ...saved };
    this.calibratedWithMirrored = saved.calibratedWithMirrored ?? true;
  }
}
