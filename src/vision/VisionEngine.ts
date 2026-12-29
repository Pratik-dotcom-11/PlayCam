import { formatAppError } from '../core/errors/AppError';
import type {
  VisionEngineConfig,
  VisionFrame,
  VisionStatusSnapshot,
  VisionTaskKind,
} from '../core/types';
import { DEFAULT_VISION_CONFIG } from './config';
import { FaceTrackerService } from './FaceTrackerService';
import { HandTrackerService } from './HandTrackerService';
import { PoseTrackerService } from './PoseTrackerService';

/**
 * Decoupled multi-task computer vision coordinator.
 * Enforces monotonic timestamps and strictly prevents overlapping inference calls.
 */
export class VisionEngine {
  private readonly config: VisionEngineConfig;
  private readonly handTracker: HandTrackerService;
  private readonly faceTracker: FaceTrackerService;
  private readonly poseTracker: PoseTrackerService;

  private isInferring = false;
  private lastTimestampMs = -1;
  private lastVideoTime = -1;
  private lastInferenceAtMs = -1;
  private inferenceEmaMs = 10;
  private configuredConfidence: number;
  private activeError: string | null = null;

  constructor(config: Partial<VisionEngineConfig> = {}) {
    this.config = { ...DEFAULT_VISION_CONFIG, ...config };
    this.configuredConfidence = this.config.minDetectionConfidence;
    this.handTracker = new HandTrackerService(this.config.smoothingAlpha);
    this.faceTracker = new FaceTrackerService(this.config.smoothingAlpha);
    this.poseTracker = new PoseTrackerService(this.config.smoothingAlpha);
  }

  public getStatus(latestFrame: VisionFrame | null = null): VisionStatusSnapshot {
    const delegateUsed =
      this.handTracker.getDelegate() ??
      this.faceTracker.getDelegate() ??
      this.poseTracker.getDelegate();

    const handsDetected = latestFrame?.hands.length ?? 0;
    const facesDetected = latestFrame?.faces.length ?? 0;
    const posesDetected = latestFrame?.poses.length ?? 0;
    const totalDetected = handsDetected + facesDetected + posesDetected;

    return {
      modelStates: {
        hand: this.handTracker.getState(),
        face: this.faceTracker.getState(),
        pose: this.poseTracker.getState(),
      },
      delegateUsed,
      handsDetected,
      facesDetected,
      posesDetected,
      headOrientation: latestFrame?.faces[0]?.headOrientation ?? null,
      inferenceMs: latestFrame ? Math.round(latestFrame.inferenceMs) : null,
      trackingLost: latestFrame !== null && totalDetected === 0,
      errorMessage: this.activeError,
    };
  }

  public async ensureTaskLoaded(task: VisionTaskKind): Promise<void> {
    this.activeError = null;
    const minConfidence = this.configuredConfidence;
    const minTracking = Math.max(0.2, minConfidence - 0.05);
    try {
      if (task === 'hand') {
        await this.handTracker.load({
          numHands: this.config.maxNumHands,
          minHandDetectionConfidence: minConfidence,
          minHandPresenceConfidence: minConfidence,
          minTrackingConfidence: minTracking,
          smoothingAlpha: this.config.smoothingAlpha,
          preferredDelegate: this.config.delegate,
        });
        await this.handTracker.updateThresholds(this.configuredConfidence);
      } else if (task === 'face') {
        await this.faceTracker.load({
          numFaces: this.config.maxNumFaces,
          minFaceDetectionConfidence: minConfidence,
          minFacePresenceConfidence: minConfidence,
          minTrackingConfidence: minTracking,
          smoothingAlpha: this.config.smoothingAlpha,
          preferredDelegate: this.config.delegate,
        });
        await this.faceTracker.updateThresholds(this.configuredConfidence);
      } else {
        await this.poseTracker.load({
          minPoseDetectionConfidence: minConfidence,
          minPosePresenceConfidence: minConfidence,
          minTrackingConfidence: minTracking,
          smoothingAlpha: this.config.smoothingAlpha,
          preferredDelegate: this.config.delegate,
        });
        await this.poseTracker.updateThresholds(this.configuredConfidence);
      }
    } catch (err) {
      this.activeError = formatAppError(err);
      throw err;
    }
  }

  public setDefaultConfidence(threshold: number): void {
    this.configuredConfidence = threshold;
  }

  public async setConfidenceThreshold(task: VisionTaskKind, threshold: number): Promise<void> {
    this.configuredConfidence = threshold;
    if (task === 'hand') await this.handTracker.updateThresholds(threshold);
    else if (task === 'face') await this.faceTracker.updateThresholds(threshold);
    else await this.poseTracker.updateThresholds(threshold);
  }

  /**
   * Resets duplicate-frame tracking when a camera stream stops or restarts
   * while preserving strictly monotonic timestamps for MediaPipe VIDEO mode.
   */
  public resetVideoClock(): void {
    this.lastVideoTime = -1;
    this.lastInferenceAtMs = -1;
  }

  private getMinInferenceIntervalMs(activeTaskCount: number): number {
    // Keep effect rendering smooth at 60fps while adapting tracking cadence to device speed
    if (this.inferenceEmaMs >= 28 || activeTaskCount >= 3) return 75;
    if (this.inferenceEmaMs >= 16 || activeTaskCount === 2) return 50;
    return 33;
  }

  public setSmoothing(alpha: number): void {
    this.handTracker.setSmoothing(alpha);
    this.faceTracker.setSmoothing(alpha);
    this.poseTracker.setSmoothing(alpha);
  }

  /**
   * Executes one non-overlapping inference step for the requested active tasks.
   * Returns null if video is not ready, frame is duplicated, or inference is busy.
   */
  public processFrame(
    video: HTMLVideoElement,
    activeTasks: readonly VisionTaskKind[],
    nowMs = performance.now(),
  ): VisionFrame | null {
    if (this.isInferring) return null;
    if (activeTasks.length === 0) return null;
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) return null;
    if (video.currentTime === this.lastVideoTime) return null;

    const minInterval = this.getMinInferenceIntervalMs(activeTasks.length);
    if (this.lastInferenceAtMs >= 0 && nowMs - this.lastInferenceAtMs < minInterval) {
      return null;
    }

    // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps
    const timestampMs = nowMs > this.lastTimestampMs ? nowMs : this.lastTimestampMs + 1;
    this.lastTimestampMs = timestampMs;
    this.lastVideoTime = video.currentTime;
    this.lastInferenceAtMs = nowMs;
    this.isInferring = true;

    const start = performance.now();
    try {
      const hands =
        activeTasks.includes('hand') && this.handTracker.getState() === 'ready'
          ? this.handTracker.detect(video, timestampMs)
          : [];
      const faces =
        activeTasks.includes('face') && this.faceTracker.getState() === 'ready'
          ? this.faceTracker.detect(video, timestampMs)
          : [];
      const poses =
        activeTasks.includes('pose') && this.poseTracker.getState() === 'ready'
          ? this.poseTracker.detect(video, timestampMs)
          : [];

      const inferenceMs = performance.now() - start;
      this.inferenceEmaMs = this.inferenceEmaMs * 0.78 + inferenceMs * 0.22;

      this.activeError = null;
      return {
        timestampMs,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        hands,
        faces,
        poses,
        segmentationMaskCanvas: activeTasks.includes('pose')
          ? this.poseTracker.getSegmentationMaskCanvas()
          : null,
        inferenceMs,
      };
    } catch (err) {
      this.activeError = formatAppError(err);
      return null;
    } finally {
      this.isInferring = false;
    }
  }

  public dispose(): void {
    this.handTracker.dispose();
    this.faceTracker.dispose();
    this.poseTracker.dispose();
    this.isInferring = false;
    this.lastTimestampMs = -1;
    this.lastVideoTime = -1;
    this.lastInferenceAtMs = -1;
    this.inferenceEmaMs = 10;
    this.activeError = null;
  }
}
