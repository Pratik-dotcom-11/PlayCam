import type { VisionModelState } from '../core/types';
import { computePinchRatio } from '../gestures/classifiers';
import { HAND_LANDMARK_INDICES } from '../vision/config';
import { HandTrackerService } from '../vision/HandTrackerService';
import { createCameraPoint } from './coordinates';
import type { AirHandLandmarkFrame } from './types';

export interface AirHandTrackerConfig {
  readonly numHands?: number;
  readonly minConfidence?: number;
  readonly smoothingAlpha?: number;
  readonly delegate?: 'GPU' | 'CPU';
}

/**
 * AirSpace hand landmarker adapter built on top of PlayCam's HandTrackerService.
 * Produces strictly typed CameraNormalizedPoint coordinates and real confidence readouts.
 */
export class AirHandTracker {
  private readonly service: HandTrackerService;

  constructor(smoothingAlpha = 0.42) {
    this.service = new HandTrackerService(smoothingAlpha);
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

  public async load(config: AirHandTrackerConfig = {}): Promise<boolean> {
    const minConfidence = config.minConfidence ?? 0.55;
    try {
      await this.service.load({
        numHands: config.numHands ?? 2,
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.25, minConfidence - 0.05),
        smoothingAlpha: config.smoothingAlpha ?? 0.42,
        preferredDelegate: config.delegate ?? 'GPU',
      });
      return this.service.getState() === 'ready';
    } catch {
      return false;
    }
  }

  public detect(video: HTMLVideoElement, timestampMs: number): AirHandLandmarkFrame[] {
    if (this.service.getState() !== 'ready') return [];
    const results = this.service.detect(video, timestampMs);
    return results.map((hand) => {
      const lms = hand.landmarks;
      const palmLm = lms[9] ?? lms[HAND_LANDMARK_INDICES.wrist] ?? null;
      const pinchRatio = computePinchRatio(lms);

      return {
        handedness: hand.handedness,
        confidence: hand.confidence,
        landmarks: lms,
        wrist: hand.wrist ? createCameraPoint(hand.wrist) : null,
        thumbTip: hand.fingerTips.thumbTip ? createCameraPoint(hand.fingerTips.thumbTip) : null,
        indexTip: hand.fingerTips.indexTip ? createCameraPoint(hand.fingerTips.indexTip) : null,
        palmCenter: palmLm ? createCameraPoint(palmLm) : null,
        pinchRatio,
      };
    });
  }

  public dispose(): void {
    this.service.dispose();
  }
}
