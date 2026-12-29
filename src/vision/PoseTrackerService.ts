import { PoseLandmarker } from '@mediapipe/tasks-vision';
import { VisionError } from '../core/errors/AppError';
import type {
  NormalizedLandmark,
  PoseDetectionResult,
  VisionModelState,
} from '../core/types';
import {
  LOST_TRACKING_GRACE_FRAMES,
  MEDIAPIPE_MODEL_URLS,
  POSE_LANDMARK_INDICES,
} from './config';
import { getVisionFileset } from './filesets';
import { LandmarkSmoother } from './smoothing';

export interface PoseTrackerOptions {
  readonly minPoseDetectionConfidence: number;
  readonly minPosePresenceConfidence: number;
  readonly minTrackingConfidence: number;
  readonly smoothingAlpha: number;
  readonly preferredDelegate: 'GPU' | 'CPU';
}

export class PoseTrackerService {
  private landmarker: PoseLandmarker | null = null;
  private state: VisionModelState = 'idle';
  private delegateUsed: 'GPU' | 'CPU' | null = null;
  private loadPromise: Promise<void> | null = null;
  private loadToken = 0;
  private readonly smoother: LandmarkSmoother;
  private maskCanvas: HTMLCanvasElement | null = null;
  private maskImageData: ImageData | null = null;
  private hasMask = false;

  constructor(alpha = 0.4) {
    this.smoother = new LandmarkSmoother(alpha, LOST_TRACKING_GRACE_FRAMES);
  }

  public getSegmentationMaskCanvas(): HTMLCanvasElement | null {
    return this.hasMask ? this.maskCanvas : null;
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

  public async load(options: PoseTrackerOptions): Promise<void> {
    if (this.landmarker && this.state === 'ready') return;
    if (this.loadPromise) return this.loadPromise;

    const token = ++this.loadToken;
    this.state = 'loading';

    const runLoad = async () => {
      const fileset = await getVisionFileset();
      if (token !== this.loadToken) return;

      const tryCreate = async (delegate: 'GPU' | 'CPU') =>
        PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL_URLS.pose,
            delegate,
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          outputSegmentationMasks: true,
          minPoseDetectionConfidence: options.minPoseDetectionConfidence,
          minPosePresenceConfidence: options.minPosePresenceConfidence,
          minTrackingConfidence: options.minTrackingConfidence,
        });

      const commit = (instance: PoseLandmarker, delegate: 'GPU' | 'CPU') => {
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
              'POSE_MODEL_LOAD_FAILED',
              'Failed to initialize the Pose Landmarker model.',
              true,
              cpuError,
            );
          }
        }
        this.state = 'error';
        throw new VisionError(
          'POSE_MODEL_LOAD_FAILED',
          'Failed to initialize the Pose Landmarker model.',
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

  public async updateThresholds(minConfidence: number): Promise<void> {
    if (!this.landmarker) return;
    try {
      await this.landmarker.setOptions({
        minPoseDetectionConfidence: minConfidence,
        minPosePresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.2, minConfidence - 0.05),
      });
    } catch {
      // Ignore transient option update failures
    }
  }

  public detect(video: HTMLVideoElement, timestampMs: number): PoseDetectionResult[] {
    if (!this.landmarker || this.state !== 'ready') return [];

    const result = this.landmarker.detectForVideo(video, timestampMs);

    // Extract reusable person segmentation mask and ALWAYS close WASM MPMask
    const rawMask = result.segmentationMasks?.[0];
    if (rawMask) {
      try {
        const mw = rawMask.width;
        const mh = rawMask.height;
        if (mw > 0 && mh > 0) {
          if (!this.maskCanvas) {
            this.maskCanvas = document.createElement('canvas');
          }
          if (this.maskCanvas.width !== mw || this.maskCanvas.height !== mh || !this.maskImageData) {
            this.maskCanvas.width = mw;
            this.maskCanvas.height = mh;
            this.maskImageData = new ImageData(mw, mh);
          }
          const mctx = this.maskCanvas.getContext('2d');
          const data = rawMask.getAsFloat32Array();
          const pixels = this.maskImageData.data;
          for (let i = 0; i < data.length; i++) {
            const p = i * 4;
            const v = Math.max(0, Math.min(1, data[i]));
            // Soft feather ramp around 0.42–0.65 for clean hair/edge separation
            const alpha = Math.max(0, Math.min(1, (v - 0.34) / 0.34));
            pixels[p] = 255;
            pixels[p + 1] = 255;
            pixels[p + 2] = 255;
            pixels[p + 3] = Math.round(alpha * 255);
          }
          mctx?.putImageData(this.maskImageData, 0, 0);
          this.hasMask = true;
        }
      } catch {
        this.hasMask = false;
      } finally {
        for (const m of result.segmentationMasks ?? []) {
          try {
            m.close();
          } catch {
            // Ignore double-close
          }
        }
      }
    } else {
      this.hasMask = false;
    }

    if (!result.landmarks || result.landmarks.length === 0) {
      this.smoother.smoothBatch([]);
      return [];
    }

    const smoothedBatches = this.smoother.smoothBatch(
      result.landmarks.map((pose) =>
        pose.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
      ),
    );

    return smoothedBatches.map((landmarks, idx) => {
      const rawWorld = result.worldLandmarks?.[idx] ?? [];
      const worldLandmarks: NormalizedLandmark[] = rawWorld.map((lm) => ({
        x: lm.x,
        y: lm.y,
        z: lm.z,
        visibility: lm.visibility,
      }));

      return {
        landmarks,
        worldLandmarks,
        arms: {
          leftShoulder: landmarks[POSE_LANDMARK_INDICES.leftShoulder] ?? null,
          leftElbow: landmarks[POSE_LANDMARK_INDICES.leftElbow] ?? null,
          leftWrist: landmarks[POSE_LANDMARK_INDICES.leftWrist] ?? null,
          rightShoulder: landmarks[POSE_LANDMARK_INDICES.rightShoulder] ?? null,
          rightElbow: landmarks[POSE_LANDMARK_INDICES.rightElbow] ?? null,
          rightWrist: landmarks[POSE_LANDMARK_INDICES.rightWrist] ?? null,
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
    this.maskCanvas = null;
    this.maskImageData = null;
    this.hasMask = false;
    this.smoother.reset();
  }
}
