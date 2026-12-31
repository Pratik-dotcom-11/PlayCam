import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { VisionError } from '../core/errors/AppError';
import type { FaceDetectionResult, VisionModelState } from '../core/types';
import { LOST_TRACKING_GRACE_FRAMES, MEDIAPIPE_MODEL_URLS } from './config';
import { getVisionFileset } from './filesets';
import { extractHeadOrientation, LandmarkSmoother } from './smoothing';

export interface FaceTrackerOptions {
  readonly numFaces: number;
  readonly minFaceDetectionConfidence: number;
  readonly minFacePresenceConfidence: number;
  readonly minTrackingConfidence: number;
  readonly smoothingAlpha: number;
  readonly preferredDelegate: 'GPU' | 'CPU';
  readonly skipSmoothing?: boolean;
}

export class FaceTrackerService {
  private landmarker: FaceLandmarker | null = null;
  private state: VisionModelState = 'idle';
  private delegateUsed: 'GPU' | 'CPU' | null = null;
  private loadPromise: Promise<void> | null = null;
  private loadToken = 0;
  private readonly smoother: LandmarkSmoother;
  private skipSmoothing: boolean;

  constructor(alpha = 0.45, skipSmoothing = false) {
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

  public async load(options: FaceTrackerOptions): Promise<void> {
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
        FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MEDIAPIPE_MODEL_URLS.face,
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: options.numFaces,
          minFaceDetectionConfidence: options.minFaceDetectionConfidence,
          minFacePresenceConfidence: options.minFacePresenceConfidence,
          minTrackingConfidence: options.minTrackingConfidence,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });

      const commit = (instance: FaceLandmarker, delegate: 'GPU' | 'CPU') => {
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
              'FACE_MODEL_LOAD_FAILED',
              'Failed to initialize the Face Landmarker model.',
              true,
              cpuError,
            );
          }
        }
        this.state = 'error';
        throw new VisionError(
          'FACE_MODEL_LOAD_FAILED',
          'Failed to initialize the Face Landmarker model.',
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
        minFaceDetectionConfidence: minConfidence,
        minFacePresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.2, minConfidence - 0.05),
      });
    } catch {
      // Ignore transient option update failures
    }
  }

  public detect(video: HTMLVideoElement, timestampMs: number): FaceDetectionResult[] {
    if (!this.landmarker || this.state !== 'ready') return [];

    const result = this.landmarker.detectForVideo(video, timestampMs);
    if (!result.faceLandmarks || result.faceLandmarks.length === 0) {
      if (!this.skipSmoothing) {
        this.smoother.smoothBatch([]);
      }
      return [];
    }

    const landmarkBatches = this.skipSmoothing
      ? result.faceLandmarks.map((face) =>
          face.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
        )
      : this.smoother.smoothBatch(
          result.faceLandmarks.map((face) =>
            face.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
          ),
        );

    return landmarkBatches.map((landmarks, idx) => {
      const matrixData = result.facialTransformationMatrixes?.[idx]?.data;
      const headOrientation = extractHeadOrientation(matrixData);

      let blendshapes: Record<string, number> | undefined;
      const rawShapes = result.faceBlendshapes?.[idx]?.categories;
      if (rawShapes && rawShapes.length > 0) {
        blendshapes = {};
        for (const cat of rawShapes) {
          blendshapes[cat.categoryName] = cat.score;
        }
      }

      return {
        landmarks,
        blendshapes,
        headOrientation,
        transformationMatrix: matrixData ? Array.from(matrixData) : undefined,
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
