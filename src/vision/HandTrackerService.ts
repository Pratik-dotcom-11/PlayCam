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
  readonly skipSmoothing?: boolean;
}

export class HandTrackerService {
  private landmarker: HandLandmarker | null = null;
  private state: VisionModelState = 'idle';
  private delegateUsed: 'GPU' | 'CPU' | null = null;
  private loadPromise: Promise<void> | null = null;
  private loadToken = 0;
  private readonly smoother: LandmarkSmoother;
  private skipSmoothing: boolean;

  constructor(alpha = 0.42, skipSmoothing = false) {
    this.smoother = new LandmarkSmoother(alpha, LOST_TRACKING_GRACE_FRAMES);
    this.skipSmoothing = skipSmoothing;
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

  public setSkipSmoothing(skip: boolean): void {
    this.skipSmoothing = skip;
  }

  public async load(options: HandTrackerOptions): Promise<void> {
    if (typeof options.skipSmoothing === 'boolean') {
      this.skipSmoothing = options.skipSmoothing;
    }
    if (this.landmarker && this.state === 'ready') return;
    if (this.loadPromise) return this.loadPromise;

    const token = ++this.loadToken;
    this.state = 'loading';

    const runLoad = async () => {
      const fileset = await getVisionFileset();
      if (token !== this.loadToken) return;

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

      const commit = (instance: HandLandmarker, delegate: 'GPU' | 'CPU') => {
        if (token !== this.loadToken) {
          instance.close();
          return;
        }
        this.landmarker = instance;
        this.delegateUsed = delegate;
        this.state = 'ready';
      };

      try {
        const instance = await tryCreate(options.preferredDelegate);
        commit(instance, options.preferredDelegate);
      } catch (gpuError) {
        if (token !== this.loadToken) return;
        if (options.preferredDelegate === 'GPU') {
          try {
            const instance = await tryCreate('CPU');
            commit(instance, 'CPU');
            return;
          } catch (cpuError) {
            if (token !== this.loadToken) return;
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
    };

    const promise = runLoad().finally(() => {
      if (this.loadPromise === promise) {
        this.loadPromise = null;
      }
    });
    this.loadPromise = promise;
    return promise;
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
      if (!this.skipSmoothing) {
        this.smoother.smoothBatch([]);
      }
      return [];
    }

    const landmarkBatches = this.skipSmoothing
      ? result.landmarks.map((hand) =>
          hand.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
        )
      : this.smoother.smoothBatch(
          result.landmarks.map((hand) =>
            hand.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
          ),
        );

    return landmarkBatches.map((landmarks, idx) => {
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
    this.loadToken += 1;
    this.loadPromise = null;
    this.landmarker?.close();
    this.landmarker = null;
    this.state = 'idle';
    this.delegateUsed = null;
    this.smoother.reset();
  }
}
