import type { HeadOrientation } from '../core/types';
import { DEFAULT_CALIBRATION_DATA } from './AirSpaceSettings';
import type {
  AirCalibrationBounds,
  AirCalibrationData,
  AirCalibrationStep,
  AirFaceLandmarkFrame,
  AirGazeEstimate,
  AirHandLandmarkFrame,
  AirHeadPose,
  CameraNormalizedPoint,
} from './types';

/**
 * Manages live 3-stage AirSpace calibration from real MediaPipe tracking frames.
 * Records neutral hand/head/gaze center, comfortable reach bounds, and pinch baseline
 * without introducing any synthetic or fake landmark values.
 */
export class AirCalibrationManager {
  private data: AirCalibrationData;
  private neutralHandAccum = { x: 0, y: 0, count: 0 };
  private neutralHeadAccum = { yaw: 0, pitch: 0, roll: 0, count: 0 };
  private neutralGazeAccum = { h: 0, v: 0, count: 0 };
  private reachObserved: AirCalibrationBounds | null = null;
  private pinchSamples: number[] = [];

  constructor(initial?: AirCalibrationData | null) {
    this.data = initial ? { ...initial } : { ...DEFAULT_CALIBRATION_DATA };
  }

  public getData(): AirCalibrationData {
    return this.data;
  }

  public beginCalibration(): AirCalibrationData {
    this.neutralHandAccum = { x: 0, y: 0, count: 0 };
    this.neutralHeadAccum = { yaw: 0, pitch: 0, roll: 0, count: 0 };
    this.neutralGazeAccum = { h: 0, v: 0, count: 0 };
    this.reachObserved = null;
    this.pinchSamples = [];

    this.data = {
      ...DEFAULT_CALIBRATION_DATA,
      completed: false,
      step: 'neutral_center',
      sampleCount: 0,
      calibratedAtMs: null,
    };
    return this.data;
  }

  public recordSample(
    hands: readonly AirHandLandmarkFrame[],
    faces: readonly AirFaceLandmarkFrame[],
    headPose: AirHeadPose,
    gaze: AirGazeEstimate,
    mirrored: boolean,
  ): AirCalibrationData {
    const primaryHand = hands[0] ?? null;
    const pointer = primaryHand?.indexTip ?? primaryHand?.palmCenter ?? null;
    const face = faces[0] ?? null;

    if (!pointer && !face) {
      return this.data;
    }

    if (this.data.step === 'neutral_center') {
      if (pointer) {
        this.neutralHandAccum.x += pointer.x;
        this.neutralHandAccum.y += pointer.y;
        this.neutralHandAccum.count += 1;
      }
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

      const handCenter: CameraNormalizedPoint =
        this.neutralHandAccum.count > 0
          ? {
              space: 'camera',
              x: this.neutralHandAccum.x / this.neutralHandAccum.count,
              y: this.neutralHandAccum.y / this.neutralHandAccum.count,
              z: 0,
            }
          : this.data.neutralHandPoint;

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
        neutralHandPoint: handCenter,
        neutralHeadPose: headCenter,
        neutralGazeOffset: gazeCenter,
      };
    } else if (this.data.step === 'reach_bounds' && pointer) {
      const visualX = mirrored ? 1 - pointer.x : pointer.x;
      const visualY = pointer.y;

      const current = this.reachObserved ?? {
        minX: visualX - 0.14,
        maxX: visualX + 0.14,
        minY: visualY - 0.14,
        maxY: visualY + 0.14,
      };

      const nextBounds: AirCalibrationBounds = {
        minX: Math.max(0.04, Math.min(current.minX, visualX)),
        maxX: Math.min(0.96, Math.max(current.maxX, visualX)),
        minY: Math.max(0.04, Math.min(current.minY, visualY)),
        maxY: Math.min(0.96, Math.max(current.maxY, visualY)),
      };
      this.reachObserved = nextBounds;

      this.data = {
        ...this.data,
        sampleCount: this.data.sampleCount + 1,
        reachBounds: {
          minX: Math.min(nextBounds.minX, DEFAULT_CALIBRATION_DATA.reachBounds.minX),
          maxX: Math.max(nextBounds.maxX, DEFAULT_CALIBRATION_DATA.reachBounds.maxX),
          minY: Math.min(nextBounds.minY, DEFAULT_CALIBRATION_DATA.reachBounds.minY),
          maxY: Math.max(nextBounds.maxY, DEFAULT_CALIBRATION_DATA.reachBounds.maxY),
        },
      };
    } else if (this.data.step === 'select_check' && primaryHand) {
      this.pinchSamples.push(primaryHand.pinchRatio);
      if (this.pinchSamples.length > 45) {
        this.pinchSamples.shift();
      }
      const avg =
        this.pinchSamples.reduce((sum, val) => sum + val, 0) / Math.max(1, this.pinchSamples.length);
      this.data = {
        ...this.data,
        sampleCount: this.data.sampleCount + 1,
        baselinePinchRatio: Number(avg.toFixed(3)),
      };
    }

    return this.data;
  }

  public advanceStep(): AirCalibrationData {
    const order: AirCalibrationStep[] = ['neutral_center', 'reach_bounds', 'select_check', 'complete'];
    const idx = order.indexOf(this.data.step);
    const nextStep = order[Math.min(order.length - 1, idx + 1)];

    if (nextStep === 'complete') {
      return this.completeCalibration();
    }

    this.data = {
      ...this.data,
      step: nextStep,
    };
    return this.data;
  }

  public completeCalibration(): AirCalibrationData {
    const b = this.data.reachBounds;
    const spanX = Math.max(0.28, b.maxX - b.minX);
    const spanY = Math.max(0.26, b.maxY - b.minY);
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;

    this.data = {
      ...this.data,
      completed: true,
      step: 'complete',
      reachBounds: {
        minX: Math.max(0.05, cx - spanX * 0.5),
        maxX: Math.min(0.95, cx + spanX * 0.5),
        minY: Math.max(0.05, cy - spanY * 0.5),
        maxY: Math.min(0.95, cy + spanY * 0.5),
      },
      calibratedAtMs: Date.now(),
    };
    return this.data;
  }

  public loadPersisted(saved: AirCalibrationData): void {
    this.data = { ...saved };
  }
}
