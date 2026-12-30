import { formatAppError } from '../core/errors/AppError';
import { AirCalibrationManager } from './AirCalibrationManager';
import { AirCameraManager } from './AirCameraManager';
import { AirCursorController } from './AirCursorController';
import { AirFaceTracker } from './AirFaceTracker';
import { AirGestureRecognizer } from './AirGestureRecognizer';
import { AirHandTracker } from './AirHandTracker';
import { AirInteractionEngine } from './AirInteractionEngine';
import { AirSpaceRenderer } from './AirSpaceRenderer';
import { AirSpaceSettings } from './AirSpaceSettings';
import { AirWindowManager } from './AirWindowManager';
import type {
  AirFaceLandmarkFrame,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirInteractionEvent,
  AirSpaceLifecycleState,
  AirSpaceSnapshot,
  AirSpaceUserPreferences,
  AirTrackingConfidence,
} from './types';

export type AirSpaceListener = (snapshot: AirSpaceSnapshot) => void;

const EMPTY_GESTURE: AirGestureEvent = {
  kind: 'neutral',
  confidence: 0,
  pinchRatio: 0.72,
  isPinching: false,
  dwellProgress: 0,
  timestampMs: 0,
};

const EMPTY_HEAD_POSE: AirHeadPose = {
  available: false,
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
};

const LOST_GRACE_FRAMES = 14;

/**
 * Top-level AirSpace coordinator managing lifecycle transitions, camera hardware,
 * MediaPipe Hand & Face models, calibration, pointer mapping, and spatial UI interactions.
 */
export class AirSpaceController {
  public readonly settings: AirSpaceSettings;
  public readonly cameraManager: AirCameraManager;
  public readonly handTracker: AirHandTracker;
  public readonly faceTracker: AirFaceTracker;
  public readonly gestureRecognizer: AirGestureRecognizer;
  public readonly cursorController: AirCursorController;
  public readonly interactionEngine: AirInteractionEngine;
  public readonly calibrationManager: AirCalibrationManager;
  public readonly windowManager: AirWindowManager;
  public readonly renderer: AirSpaceRenderer;

  private readonly listeners = new Set<AirSpaceListener>();
  private canvasEl: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private viewportSize = { width: 1280, height: 760 };

  private lifecycle: AirSpaceLifecycleState = 'inactive';
  private errorMessage: string | null = null;
  private launchSeq = 0;
  private disposed = false;

  private rafId = 0;
  private loopActive = false;
  private lastVideoTime = -1;
  private lastTimestampMs = -1;
  private lastInferenceAtMs = -1;
  private lastUiEmitAtMs = 0;
  private consecutiveEmptyFrames = 0;

  private latestHands: AirHandLandmarkFrame[] = [];
  private latestFaces: AirFaceLandmarkFrame[] = [];
  private latestHeadPose: AirHeadPose = EMPTY_HEAD_POSE;
  private latestInferenceMs: number | null = null;
  private latestGesture: AirGestureEvent = EMPTY_GESTURE;
  private latestDwellProgress = 0;
  private hoveredTargetId: string | null = null;
  private draggingPanelId: string | null = null;
  private recentInteractions: readonly AirInteractionEvent[] = [];
  private interactionCount = 0;

  constructor() {
    this.settings = new AirSpaceSettings();
    this.cameraManager = new AirCameraManager();
    this.handTracker = new AirHandTracker(this.settings.getPreferences().cursorSmoothing);
    this.faceTracker = new AirFaceTracker(this.settings.getPreferences().cursorSmoothing);
    this.gestureRecognizer = new AirGestureRecognizer();
    this.cursorController = new AirCursorController();
    this.interactionEngine = new AirInteractionEngine();
    this.calibrationManager = new AirCalibrationManager(this.settings.loadStoredCalibration());
    this.windowManager = new AirWindowManager();
    this.renderer = new AirSpaceRenderer();

    if (typeof window !== 'undefined') {
      this.viewportSize = {
        width: window.innerWidth,
        height: window.innerHeight,
      };
      this.windowManager.setViewportSize(window.innerWidth, window.innerHeight);
    }
  }

  public getLifecycle(): AirSpaceLifecycleState {
    return this.lifecycle;
  }

  public subscribe(listener: AirSpaceListener): () => void {
    this.listeners.add(listener);
    listener(this.buildSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public attachStageElements(
    video: HTMLVideoElement | null,
    canvas: HTMLCanvasElement | null,
  ): void {
    this.cameraManager.attachVideoElement(video);
    this.canvasEl = canvas;

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (canvas && typeof ResizeObserver !== 'undefined') {
      const syncSize = (w: number, h: number) => {
        const nextW = Math.max(1, Math.round(w));
        const nextH = Math.max(1, Math.round(h));
        if (canvas.width !== nextW || canvas.height !== nextH) {
          canvas.width = nextW;
          canvas.height = nextH;
        }
        this.viewportSize = { width: nextW, height: nextH };
        this.windowManager.setViewportSize(nextW, nextH);
      };
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        syncSize(rect.width, rect.height);
      }
      this.resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        syncSize(entry.contentRect.width, entry.contentRect.height);
      });
      this.resizeObserver.observe(canvas);
    }
  }

  /**
   * Executes the full AirSpace Launch sequence:
   * initializing -> camera_permission_requested -> camera_ready -> loading_models -> tracking -> calibrating
   */
  public async launch(): Promise<void> {
    if (
      this.lifecycle === 'initializing' ||
      this.lifecycle === 'camera_permission_requested' ||
      this.lifecycle === 'loading_models'
    ) {
      return;
    }

    const reqSeq = ++this.launchSeq;
    this.errorMessage = null;
    this.transitionTo('initializing');

    const capabilities = this.cameraManager.getCapabilities();
    if (!capabilities.supported) {
      this.errorMessage = capabilities.reason ?? 'Camera APIs are unavailable in this browser.';
      this.transitionTo('error');
      return;
    }

    this.transitionTo('camera_permission_requested');
    try {
      await this.cameraManager.requestAndStart({
        mirrored: this.settings.getPreferences().mirrored,
      });
    } catch (err) {
      if (this.disposed || reqSeq !== this.launchSeq) return;
      this.errorMessage = formatAppError(err);
      this.transitionTo('error');
      return;
    }

    if (this.disposed || reqSeq !== this.launchSeq) {
      return;
    }

    this.transitionTo('camera_ready');
    this.transitionTo('loading_models');

    const [handReady, faceReady] = await Promise.all([
      this.handTracker.load({ delegate: 'GPU' }),
      this.faceTracker.load({ delegate: 'GPU' }),
    ]);

    if (this.disposed || reqSeq !== this.launchSeq) {
      return;
    }

    if (!handReady && !faceReady) {
      this.errorMessage =
        'Neither Hand nor Face MediaPipe models could be initialized. Check network access and retry.';
      this.transitionTo('error');
      return;
    }

    this.transitionTo('tracking');
    this.startLoop();

    // Begin live guided calibration cleanly unless user restarts directly into workspace
    this.calibrationManager.beginCalibration();
    this.transitionTo('calibrating');
  }

  public startCalibration(): void {
    if (this.lifecycle === 'inactive' || this.lifecycle === 'error' || this.lifecycle === 'exiting') {
      return;
    }
    this.calibrationManager.beginCalibration();
    this.transitionTo('calibrating');
  }

  public advanceCalibrationStep(): void {
    if (this.lifecycle !== 'calibrating') return;
    const next = this.calibrationManager.advanceStep();
    if (next.completed) {
      this.settings.saveStoredCalibration(next);
      this.transitionTo('active');
    } else {
      this.emitNow();
    }
  }

  public completeCalibration(): void {
    const done = this.calibrationManager.completeCalibration();
    this.settings.saveStoredCalibration(done);
    if (this.cameraManager.getSnapshot().ready) {
      this.transitionTo('active');
    }
  }

  public pause(): void {
    if (this.lifecycle === 'active' || this.lifecycle === 'tracking_lost') {
      this.interactionEngine.reset();
      this.transitionTo('paused');
    }
  }

  public resume(): void {
    if (this.lifecycle === 'paused') {
      this.consecutiveEmptyFrames = 0;
      this.transitionTo('active');
    }
  }

  public stopCameraAndExitToIntro(): void {
    this.launchSeq += 1;
    this.transitionTo('exiting');
    this.stopLoop();
    this.interactionEngine.reset();
    this.cursorController.reset();
    this.gestureRecognizer.reset();
    this.cameraManager.stop();
    this.renderer.clear(this.canvasEl);
    this.latestHands = [];
    this.latestFaces = [];
    this.latestHeadPose = EMPTY_HEAD_POSE;
    this.latestInferenceMs = null;
    this.latestGesture = EMPTY_GESTURE;
    this.errorMessage = null;
    this.transitionTo('inactive');
  }

  public async switchCameraDevice(deviceId: string): Promise<void> {
    this.errorMessage = null;
    try {
      await this.cameraManager.switchDevice(deviceId);
      this.emitNow();
    } catch (err) {
      this.errorMessage = formatAppError(err);
      this.transitionTo('error');
    }
  }

  public updatePreferences(patch: Partial<AirSpaceUserPreferences>): void {
    const next = this.settings.updatePreferences(patch);
    this.handTracker.setSmoothing(next.cursorSmoothing);
    this.faceTracker.setSmoothing(next.cursorSmoothing);
    this.emitNow();
  }

  public focusPanel(panelId: string): void {
    this.windowManager.focusPanel(panelId);
    this.emitNow();
  }

  public toggleMinimizePanel(panelId: string): void {
    this.windowManager.toggleMinimize(panelId);
    this.emitNow();
  }

  public resetPanelLayout(): void {
    this.windowManager.resetLayout();
    this.emitNow();
  }

  public dispose(): void {
    this.disposed = true;
    this.launchSeq += 1;
    this.transitionTo('exiting');
    this.stopLoop();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.interactionEngine.reset();
    this.cursorController.reset();
    this.gestureRecognizer.reset();
    this.cameraManager.dispose();
    this.handTracker.dispose();
    this.faceTracker.dispose();
    this.renderer.clear(this.canvasEl);
    this.listeners.clear();
  }

  private transitionTo(next: AirSpaceLifecycleState): void {
    if (this.lifecycle === next) return;
    this.lifecycle = next;
    this.emitNow();
  }

  private startLoop(): void {
    if (this.loopActive) return;
    this.loopActive = true;
    const step = () => {
      if (!this.loopActive) return;
      this.tickFrame(performance.now());
      if (this.loopActive) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  private stopLoop(): void {
    this.loopActive = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.lastVideoTime = -1;
    this.lastInferenceAtMs = -1;
  }

  private tickFrame(nowMs: number): void {
    const video = this.cameraManager.getVideoElement();
    const prefs = this.settings.getPreferences();

    if (
      !video ||
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      this.lifecycle === 'inactive' ||
      this.lifecycle === 'paused' ||
      this.lifecycle === 'exiting' ||
      this.lifecycle === 'error'
    ) {
      if (this.canvasEl && this.lifecycle === 'paused') {
        this.renderer.clear(this.canvasEl);
      }
      return;
    }

    this.cameraManager.notifyVideoTick();

    // Run MediaPipe inference when a fresh video frame arrives and pace interval is met (~30Hz max)
    const minIntervalMs = this.latestInferenceMs && this.latestInferenceMs > 26 ? 55 : 33;
    if (
      video.currentTime !== this.lastVideoTime &&
      (this.lastInferenceAtMs < 0 || nowMs - this.lastInferenceAtMs >= minIntervalMs)
    ) {
      this.lastVideoTime = video.currentTime;
      this.lastInferenceAtMs = nowMs;

      const timestampMs = nowMs > this.lastTimestampMs ? nowMs : this.lastTimestampMs + 1;
      this.lastTimestampMs = timestampMs;

      const t0 = performance.now();
      const neutralHead = this.calibrationManager.getData().neutralHeadPose;

      this.latestHands = this.handTracker.isAvailable()
        ? this.handTracker.detect(video, timestampMs)
        : [];
      const faceOut = this.faceTracker.isAvailable()
        ? this.faceTracker.detect(video, timestampMs, neutralHead)
        : { faces: [], headPose: EMPTY_HEAD_POSE };

      this.latestFaces = faceOut.faces;
      this.latestHeadPose = faceOut.headPose;
      this.latestInferenceMs = Math.round(performance.now() - t0);

      // Calibration sample recording from real tracking output
      if (this.lifecycle === 'calibrating') {
        this.calibrationManager.recordSample(
          this.latestHands,
          this.latestFaces,
          this.latestHeadPose,
          prefs.mirrored,
        );
      }

      // Tracking-lost lifecycle monitoring while active
      if (this.lifecycle === 'active' || this.lifecycle === 'tracking_lost') {
        const hasSignal = this.latestHands.length > 0 || this.latestFaces.length > 0;
        if (hasSignal) {
          this.consecutiveEmptyFrames = 0;
          if (this.lifecycle === 'tracking_lost') {
            this.lifecycle = 'active';
          }
        } else {
          this.consecutiveEmptyFrames += 1;
          if (this.consecutiveEmptyFrames >= LOST_GRACE_FRAMES && this.lifecycle === 'active') {
            this.lifecycle = 'tracking_lost';
            this.interactionEngine.reset();
          }
        }
      }
    }

    const pointerEnabled = this.lifecycle === 'active' || this.lifecycle === 'calibrating';

    // Update gesture state (Phase 1 basic pinch + dwell confirmation)
    this.latestGesture = this.gestureRecognizer.process(
      this.latestHands,
      prefs.pinchThreshold,
      this.latestDwellProgress,
      false,
      nowMs,
    );

    const cursor = this.cursorController.update({
      enabled: pointerEnabled,
      hands: this.latestHands,
      headPose: this.latestHeadPose,
      calibration: this.calibrationManager.getData(),
      preferences: prefs,
      viewportWidth: this.viewportSize.width,
      viewportHeight: this.viewportSize.height,
      isSelecting: this.latestGesture.isPinching,
      dwellProgress: this.latestDwellProgress,
      nowMs,
    });

    // Execute spatial UI interactions ONLY when lifecycle === 'active'
    const interactionTick = this.interactionEngine.process({
      lifecycle: this.lifecycle,
      cursor,
      gesture: this.latestGesture,
      preferences: prefs,
      windowManager: this.windowManager,
      nowMs,
    });

    this.latestDwellProgress = interactionTick.dwellProgress;
    this.hoveredTargetId = interactionTick.hoveredTargetId;
    this.draggingPanelId = interactionTick.draggingPanelId;
    this.recentInteractions = interactionTick.recentInteractions;
    this.interactionCount = interactionTick.interactionCount;

    const syncedCursor = {
      ...cursor,
      dwellProgress: this.latestDwellProgress,
    };

    if (this.canvasEl) {
      this.renderer.render({
        canvas: this.canvasEl,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        lifecycle: this.lifecycle,
        hands: this.latestHands,
        faces: this.latestFaces,
        headPose: this.latestHeadPose,
        cursor: syncedCursor,
        gesture: {
          ...this.latestGesture,
          dwellProgress: this.latestDwellProgress,
          kind: interactionTick.dwellConfirmed ? 'dwell_confirm' : this.latestGesture.kind,
        },
        calibration: this.calibrationManager.getData(),
        preferences: prefs,
      });
    }

    // Emit snapshot to React UI cleanly at ~18 Hz max to preserve buttery smoothness
    if (nowMs - this.lastUiEmitAtMs >= 55) {
      this.lastUiEmitAtMs = nowMs;
      this.emitSnapshot(syncedCursor);
    }
  }

  private buildTrackingConfidence(): AirTrackingConfidence {
    const handAvail = this.handTracker.isAvailable();
    const faceAvail = this.faceTracker.isAvailable();
    const handScore = this.latestHands[0]?.confidence ?? 0;
    const faceScore = this.latestFaces[0]?.confidence ?? 0;

    let overall = 0;
    if (handScore > 0 && faceScore > 0) {
      overall = Math.round(((handScore + faceScore) * 0.5) * 100) / 100;
    } else {
      overall = Math.round(Math.max(handScore, faceScore) * 100) / 100;
    }

    return {
      overall,
      hand: Math.round(handScore * 100) / 100,
      face: Math.round(faceScore * 100) / 100,
      handsDetected: this.latestHands.length,
      facesDetected: this.latestFaces.length,
      inferenceMs: this.latestInferenceMs,
      trackingLost: this.lifecycle === 'tracking_lost',
      availability: {
        handModelState: this.handTracker.getState(),
        faceModelState: this.faceTracker.getState(),
        handAvailable: handAvail,
        faceAvailable: faceAvail,
        delegateUsed: this.handTracker.getDelegate() ?? this.faceTracker.getDelegate(),
      },
    };
  }

  private buildSnapshot(
    cursorOverride?: ReturnType<AirCursorController['update']>,
  ): AirSpaceSnapshot {
    const prefs = this.settings.getPreferences();
    const cursor =
      cursorOverride ??
      this.cursorController.update({
        enabled: this.lifecycle === 'active' || this.lifecycle === 'calibrating',
        hands: this.latestHands,
        headPose: this.latestHeadPose,
        calibration: this.calibrationManager.getData(),
        preferences: prefs,
        viewportWidth: this.viewportSize.width,
        viewportHeight: this.viewportSize.height,
        isSelecting: this.latestGesture.isPinching,
        dwellProgress: this.latestDwellProgress,
        nowMs: performance.now(),
      });

    return {
      lifecycle: this.lifecycle,
      errorMessage: this.errorMessage,
      camera: this.cameraManager.getSnapshot(),
      tracking: this.buildTrackingConfidence(),
      headPose: this.latestHeadPose,
      hands: this.latestHands,
      faces: this.latestFaces,
      gesture: this.latestGesture,
      cursor,
      calibration: this.calibrationManager.getData(),
      panels: this.windowManager.getPanels(),
      preferences: prefs,
      hoveredTargetId: this.hoveredTargetId,
      draggingPanelId: this.draggingPanelId,
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  private emitSnapshot(
    cursorOverride?: ReturnType<AirCursorController['update']>,
  ): void {
    const snap = this.buildSnapshot(cursorOverride);
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private emitNow(): void {
    this.lastUiEmitAtMs = performance.now();
    this.emitSnapshot();
  }
}
