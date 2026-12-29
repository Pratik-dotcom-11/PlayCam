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
}

export class FaceTrackerService {
  private landmarker: FaceLandmarker | null = null;
  private state: VisionModelState = 'idle';
  private delegateUsed: 'GPU' | 'CPU' | null = null;
  private readonly smoother: LandmarkSmoother;

  constructor(alpha = 0.45) {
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

  public async load(options: FaceTrackerOptions): Promise<void> {
    if (this.landmarker && this.state === 'ready') return;
    this.state = 'loading';
    const fileset = await getVisionFileset();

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
      this.smoother.smoothBatch([]);
      return [];
    }

    const smoothedBatches = this.smoother.smoothBatch(
      result.faceLandmarks.map((face) =>
        face.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z, visibility: lm.visibility })),
      ),
    );

    return smoothedBatches.map((landmarks, idx) => {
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
    this.landmarker?.close();
    this.landmarker = null;
    this.state = 'idle';
    this.delegateUsed = null;
    this.smoother.reset();
  }
}
