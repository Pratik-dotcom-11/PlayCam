import type { HeadOrientation } from '../core/types';
import {
  CALIBRATION_TARGET_ORDER,
  DEFAULT_CALIBRATION_DATA,
  createDefaultCalibrationTargets,
} from './AirSpaceSettings';
import { cameraToMirroredVisual } from './coordinates';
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

export function selectPreferredHand(
  hands: readonly AirHandLandmarkFrame[],
  preferredHand: 'auto' | 'Right' | 'Left',
): AirHandLandmarkFrame | null {
  if (hands.length === 0) return null;
  if (preferredHand !== 'auto') {
    const exact = hands.find((h) => h.handedness === preferredHand);
    if (exact) return exact;
  }
  return hands[0];
}

const REQUIRED_STEADY_SAMPLES = 16;
const MIN_MANUAL_SAMPLES = 4;

/**
 * Interactive 5-Target Spatial Calibration Manager (Centre + 4 Corners).
 * Captures real index-fingertip camera coordinates for each target, checks hand stability
 * and tracking confidence, validates usable movement bounds, and refuses automatic
 * completion without real tracking input.
 */
export class AirCalibrationManager {
  private data: AirCalibrationData;
  private targetSamples: Array<{ visualX: number; visualY: number; rawX: number; rawY: number; conf: number; pinch: number }> = [];
  private lastSamplePoint: { x: number; y: number } | null = null;
  private neutralHeadAccum = { yaw: 0, pitch: 0, roll: 0, count: 0 };
  private neutralGazeAccum = { h: 0, v: 0, count: 0 };
  private pinchReleaseSeen = true;

  constructor(initial?: AirCalibrationData | null) {
    this.data = initial ? { ...initial } : { ...DEFAULT_CALIBRATION_DATA };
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
    } = options;

    if (!isPinching) {
      this.pinchReleaseSeen = true;
    }

    // Opportunistically sample neutral head pose & gaze during center step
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
    const tip = primaryHand?.indexTip ?? null;
    const minNeededConf = Math.max(0.25, confidenceThreshold * 0.78);

    if (!primaryHand || !tip || primaryHand.confidence < minNeededConf) {
      this.lastSamplePoint = null;
      this.data = {
        ...this.data,
        trackingReadyForSample: false,
      };
      return this.data;
    }

    const visual = cameraToMirroredVisual(tip, mirrored);

    // Check dwell steadiness between successive frames while aiming at current target
    if (this.lastSamplePoint) {
      const dist = Math.hypot(visual.x - this.lastSamplePoint.x, visual.y - this.lastSamplePoint.y);
      if (dist > 0.045) {
        // User is actively moving their hand between targets: restart hold dwell cleanly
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

    // Lock current target automatically after steady dwell OR deliberate fresh pinch with enough samples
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

  /**
   * Allows manual confirmation of the active target strictly when real fingertip samples exist.
   */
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

    const count = this.targetSamples.length;
    const avgVX = this.targetSamples.reduce((s, p) => s + p.visualX, 0) / count;
    const avgVY = this.targetSamples.reduce((s, p) => s + p.visualY, 0) / count;
    const avgRX = this.targetSamples.reduce((s, p) => s + p.rawX, 0) / count;
    const avgRY = this.targetSamples.reduce((s, p) => s + p.rawY, 0) / count;
    const avgConf = this.targetSamples.reduce((s, p) => s + p.conf, 0) / count;
    const avgPinch = this.targetSamples.reduce((s, p) => s + p.pinch, 0) / count;

    const lockedTarget: AirCalibrationTargetSample = {
      ...this.data.targets[activeId],
      capturedVisualX: Number(avgVX.toFixed(4)),
      capturedVisualY: Number(avgVY.toFixed(4)),
      sampleCount: count,
      confidence: Number(avgConf.toFixed(2)),
      completed: true,
    };

    const nextTargets = {
      ...this.data.targets,
      [activeId]: lockedTarget,
    };

    const nextNeutralHand =
      activeId === 'center'
        ? { space: 'camera' as const, x: avgRX, y: avgRY, z: 0 }
        : this.data.neutralHandPoint;

    const nextPinchRatio =
      activeId === 'center' ? Number(avgPinch.toFixed(3)) : this.data.baselinePinchRatio;

    // Reset per-target accumulator for next target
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

    // Validate usable non-collapsed movement range across all four corners
    if (spanX < 0.08 || spanY < 0.06) {
      this.data = {
        ...this.data,
        completed: false,
        step: 'failed',
        targets,
        activeTargetProgress: 0,
        errorReason:
          spanX < 0
            ? 'Horizontal range appeared inverted. Check Mirror Correction setting or point toward left then right targets.'
            : 'Captured hand movement range was too narrow. Stretch smoothly toward each corner target and recalibrate.',
      };
      return this.data;
    }

    // Targets sit at ergonomic screen margins [0.12..0.88] X and [0.14..0.86] Y.
    // Extrapolate smoothly to [0..1] viewport edges so users reach 100% of edges without leaving camera view.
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
      baselinePinchRatio,
      errorReason: null,
      calibratedAtMs: Date.now(),
    };
    return this.data;
  }

  /**
   * Preserves fallback skip-to-workspace for experienced users using stored calibration,
   * while marking uncalibrated if never completed before.
   */
  public loadPersisted(saved: AirCalibrationData): void {
    this.data = { ...saved };
  }
}
