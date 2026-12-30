import type { HeadOrientation, VisionModelState } from '../core/types';
import { FaceTrackerService } from '../vision/FaceTrackerService';
import { createCameraPoint } from './coordinates';
import type { AirFaceLandmarkFrame, AirHeadPose } from './types';

export interface AirFaceTrackerConfig {
  readonly numFaces?: number;
  readonly minConfidence?: number;
  readonly smoothingAlpha?: number;
  readonly delegate?: 'GPU' | 'CPU';
}

const NEUTRAL_HEAD_POSE: AirHeadPose = {
  available: false,
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
};

function clampSigned(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, val));
}

/**
 * AirSpace face landmarker and head pose adapter built on PlayCam's FaceTrackerService.
 */
export class AirFaceTracker {
  private readonly service: FaceTrackerService;
  private smoothedPose: HeadOrientation = { pitch: 0, yaw: 0, roll: 0 };
  private hasPoseSample = false;

  constructor(smoothingAlpha = 0.45) {
    this.service = new FaceTrackerService(smoothingAlpha);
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

  public setSmoothing(alpha: number): void {
    this.service.setSmoothing(alpha);
  }

  public async load(config: AirFaceTrackerConfig = {}): Promise<boolean> {
    const minConfidence = config.minConfidence ?? 0.55;
    try {
      await this.service.load({
        numFaces: config.numFaces ?? 1,
        minFaceDetectionConfidence: minConfidence,
        minFacePresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.25, minConfidence - 0.05),
        smoothingAlpha: config.smoothingAlpha ?? 0.45,
        preferredDelegate: config.delegate ?? 'GPU',
      });
      return this.service.getState() === 'ready';
    } catch {
      return false;
    }
  }

  public detect(
    video: HTMLVideoElement,
    timestampMs: number,
    neutralBaseline: HeadOrientation = { pitch: 0, yaw: 0, roll: 0 },
  ): { faces: AirFaceLandmarkFrame[]; headPose: AirHeadPose } {
    if (this.service.getState() !== 'ready') {
      return { faces: [], headPose: NEUTRAL_HEAD_POSE };
    }

    const rawFaces = this.service.detect(video, timestampMs);
    if (rawFaces.length === 0) {
      this.hasPoseSample = false;
      return { faces: [], headPose: NEUTRAL_HEAD_POSE };
    }

    const faces: AirFaceLandmarkFrame[] = rawFaces.map((face) => {
      const lms = face.landmarks;
      // Canonical MediaPipe FaceMesh indices: nose bridge (1), left outer eye (33), right outer eye (263)
      const noseLm = lms[1] ?? lms[4] ?? null;
      const leftEyeLm = lms[33] ?? null;
      const rightEyeLm = lms[263] ?? null;

      return {
        confidence: lms.length > 0 ? 0.92 : 0,
        landmarks: lms,
        noseBridge: noseLm ? createCameraPoint(noseLm) : null,
        leftEyeOuter: leftEyeLm ? createCameraPoint(leftEyeLm) : null,
        rightEyeOuter: rightEyeLm ? createCameraPoint(rightEyeLm) : null,
      };
    });

    const primaryOrientation = rawFaces[0]?.headOrientation;
    if (!primaryOrientation) {
      return { faces, headPose: NEUTRAL_HEAD_POSE };
    }

    if (!this.hasPoseSample) {
      this.smoothedPose = { ...primaryOrientation };
      this.hasPoseSample = true;
    } else {
      const alpha = 0.28;
      this.smoothedPose = {
        pitch: this.smoothedPose.pitch + (primaryOrientation.pitch - this.smoothedPose.pitch) * alpha,
        yaw: this.smoothedPose.yaw + (primaryOrientation.yaw - this.smoothedPose.yaw) * alpha,
        roll: this.smoothedPose.roll + (primaryOrientation.roll - this.smoothedPose.roll) * alpha,
      };
    }

    const deltaYaw = this.smoothedPose.yaw - neutralBaseline.yaw;
    const deltaPitch = this.smoothedPose.pitch - neutralBaseline.pitch;

    const headPose: AirHeadPose = {
      available: true,
      orientation: {
        pitch: Math.round(this.smoothedPose.pitch),
        yaw: Math.round(this.smoothedPose.yaw),
        roll: Math.round(this.smoothedPose.roll),
      },
      // Comfortable +/- 18 deg yaw and +/- 14 deg pitch span maps cleanly to [-1..1]
      normalizedX: clampSigned(deltaYaw / 18),
      normalizedY: clampSigned(deltaPitch / 14),
    };

    return { faces, headPose };
  }

  public dispose(): void {
    this.hasPoseSample = false;
    this.smoothedPose = { pitch: 0, yaw: 0, roll: 0 };
    this.service.dispose();
  }
}
