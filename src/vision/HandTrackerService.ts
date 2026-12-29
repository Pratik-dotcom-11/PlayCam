import { HandLandmarker } from '@mediapipe/tasks-vision';
import { VisionError } from '../core/errors/AppError';
import type {
  HandDetectionResult,
  HandednessLabel,
  NormalizedLandmark,
  VisionModelState,
} from '../core/types';
import {
  HAND_LANDMARK_INDICES,
  LOST_TRACKING_GRACE_FRAMES,
  MEDIAPIPE_MODEL_URLS,
} from './config';
import { getVisionFileset } from './filesets';
import { LandmarkSmoother } from './smoothing';

export interface HandTrackerOptions {
  readonly numHands: number;
  readonly minHandDetectionConfidence: number;
  readonly minHandPresenceConfidence: number;
  readonly minTrackingConfidence: number;
  readonly smoothingAlpha: number;
  readonly preferredDelegate: 'GPU' | 'CPU';
}

export class HandTrackerService {
  private landmarker: HandLandmarker | null = null;
  private state: VisionModelState = 'idle';
  private delegateUsed: 'GPU' | 'CPU' | null = null;
  private readonly smoother: LandmarkSmoother;

  constructor(alpha = 0.42) {
    this.smoother = new LandmarkSmoother(alpha, LOST_TRACKING_GRACE_FRAMES);
  }

  public getState(): VisionModelState {
    return this.state;
  }

  public getDelegate(): 'GPU' | 'CPU' | null {
    return this.delegateUsed;
  }

  public setSmoothing(alpha: number): void {
    this.smoother.setAlpha(alpha);
  }

  public async load(options: HandTrackerOptions): Promise<void> {
    if (this.landmarker && this.state === 'ready') return;
    this.state = 'loading';
    const fileset = await getVisionFileset();

    const tryCreate = async (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: MEDIAPIPE_MODEL_URLS.hand,
          delegate,
        },
        runningMode: 'VIDEO',
        numHands: options.numHands,
        minHandDetectionConfidence: options.minHandDetectionConfidence,
        minHandPresenceConfidence: options.minHandPresenceConfidence,
        minTrackingConfidence: options.minTrackingConfidence,
      });

    try {
      this.landmarker = await tryCreate(options.preferredDelegate);
      this.delegateUsed = options.preferredDelegate;
      this.state = 'ready';
    } catch (gpuError) {
      if (options.preferredDelegate === 'GPU') {
        try {
          this.landmarker = await tryCreate('CPU');
          this.delegateUsed = 'CPU';
          this.state = 'ready';
          return;
        } catch (cpuError) {
          this.state = 'error';
          throw new VisionError(
            'HAND_MODEL_LOAD_FAILED',
            'Failed to initialize the Hand Landmarker model.',
            true,
            cpuError,
          );
        }
      }
      this.state = 'error';
      throw new VisionError(
        'HAND_MODEL_LOAD_FAILED',
        'Failed to initialize the Hand Landmarker model.',
        true,
        gpuError,
      );
    }
  }

  public async updateThresholds(
    minConfidence: number,
  ): Promise<void> {
    if (!this.landmarker) return;
    try {
      await this.landmarker.setOptions({
        minHandDetectionConfidence: minConfidence,
        minHandPresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.2, minConfidence - 0.05),
      });
    } catch {
      // Ignore transient option update failures while frame is processing
    }
  }

  public detect(video: HTMLVideoElement, timestampMs: number): HandDetectionResult[] {
    if (!this.landmarker || this.state !== 'ready') return [];

    const result = this.landmarker.detectForVideo(video, timestampMs);
    if (!result.landmarks || result.landmarks.length === 0) {
      this.smoother.smoothBatch([]);
      return [];
    }

    const smoothedBatches = this.smoother.smoothBatch(
      result.landmarks.map((hand) =>
        hand.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
      ),
    );

    return smoothedBatches.map((landmarks, idx) => {
      const cat = result.handednesses?.[idx]?.[0];
      const rawLabel = cat?.categoryName ?? cat?.displayName ?? '';
      const handedness: HandednessLabel =
        rawLabel === 'Left' || rawLabel === 'Right' ? rawLabel : 'Unknown';
      const worldRaw = result.worldLandmarks?.[idx] ?? [];
      const worldLandmarks: NormalizedLandmark[] = worldRaw.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
      }));

      return {
        handedness,
        confidence: cat?.score ?? 0,
        landmarks,
        worldLandmarks,
        wrist: landmarks[HAND_LANDMARK_INDICES.wrist] ?? null,
        fingerTips: {
          thumbTip: landmarks[HAND_LANDMARK_INDICES.thumbTip] ?? null,
          indexTip: landmarks[HAND_LANDMARK_INDICES.indexTip] ?? null,
          middleTip: landmarks[HAND_LANDMARK_INDICES.middleTip] ?? null,
          ringTip: landmarks[HAND_LANDMARK_INDICES.ringTip] ?? null,
          pinkyTip: landmarks[HAND_LANDMARK_INDICES.pinkyTip] ?? null,
        },
      };
    });
  }

  public dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.state = 'idle';
    this.delegateUsed = null;
    this.smoother.reset();
  }
}
