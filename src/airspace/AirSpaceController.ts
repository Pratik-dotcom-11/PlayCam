import { formatAppError } from '../core/errors/AppError';
import { AirCalibrationManager } from './AirCalibrationManager';
import { AirCameraManager } from './AirCameraManager';
import { AirCursorController } from './AirCursorController';
import { AirFaceTracker } from './AirFaceTracker';
import { AirGestureRecognizer } from './AirGestureRecognizer';
import { AirHandTracker } from './AirHandTracker';
import { AirInteractionEngine } from './AirInteractionEngine';
import { AirSpaceRenderer } from './AirSpaceRenderer';
import {
  AirSpaceSettings,
  DEFAULT_GESTURE_MAPPINGS,
  GESTURE_ACTION_LABELS,
  validateGestureMappingChange,
} from './AirSpaceSettings';
import { VideoLumaMonitor } from './AirTrackingStability';
import { AirWindowManager } from './AirWindowManager';
import type {
  AirDeckTab,
  AirFaceLandmarkFrame,
  AirGazeEstimate,
  AirGestureActionId,
  AirGestureEvent,
  AirGestureName,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirInteractionEvent,
  AirSpaceLifecycleState,
  AirSpaceSnapshot,
  AirSpaceUserPreferences,
  AirTrackingConfidence,
} from './types';

export type AirSpaceListener = (snapshot: AirSpaceSnapshot) => void;

const DECK_TAB_ORDER: readonly AirDeckTab[] = ['targets', 'cursor', 'gestures'];

const EMPTY_GESTURE: AirGestureEvent = {
  gestureName: 'none',
  label: 'Neutral',
  activeHand: 'None',
  confidence: 0,
  state: 'IDLE',
  progress: 0,
  activationTimeMs: null,
  timestampMs: 0,
  releaseSummary: null,
  pinchRatio: 0.72,
  isPinching: false,
  isTwoHand: false,
  movement: {
    deltaX: 0,
    deltaY: 0,
    velocityNormPerSec: 0,
    twoHandSpreadDelta: 0,
    twoHandRotationDeltaDeg: 0,
    holdDurationMs: 0,
    pinchClassification: 'none',
    scrollDeltaY: 0,
    navigationDeltaX: 0,
  },
  kind: 'neutral',
  dwellProgress: 0,
};

const EMPTY_HEAD_POSE: AirHeadPose = {
  available: false,
  source: 'none',
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
  direction: 'Center',
  confidence: 0,
};

const EMPTY_GAZE: AirGazeEstimate = {
  supported: false,
  available: false,
  confidence: 0,
  horizontal: 0,
  vertical: 0,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  reason: 'Gaze tracking idle.',
};

const LOST_GRACE_FRAMES = 12;

/**
 * Top-level AirSpace coordinator managing lifecycle transitions, camera hardware,
 * non-overlapping MediaPipe Hand & Face inference, 5-point calibration, adaptive cursor filtering,
 * low-light monitoring, tracking-loss safety, and spatial UI interactions.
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
  private readonly lumaMonitor = new VideoLumaMonitor();
  private unsubscribeDisconnect: (() => void) | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private viewportSize = { width: 1280, height: 760 };

  private lifecycle: AirSpaceLifecycleState = 'inactive';
  private errorMessage: string | null = null;
  private launchSeq = 0;
  private disposed = false;

  private rafId = 0;
  private vfcId: number | null = null;
  private vfcVideo: (HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  }) | null = null;
  private loopActive = false;
  private isInferring = false;
  private lastVideoTime = -1;
  private lastTimestampMs = -1;
  private lastInferenceAtMs = -1;
  private lastUiEmitAtMs = 0;
  private consecutiveEmptyFrames = 0;

  private processingCount = 0;
  private processingWindowStartMs = 0;
  private processingFps: number | null = null;
  private emaInferenceMs: number | null = null;
  private overlappedSkips = 0;
  private lowLightWarning = false;
  private averageLuma: number | null = null;

  private latestHands: AirHandLandmarkFrame[] = [];
  private latestFaces: AirFaceLandmarkFrame[] = [];
  private latestHeadPose: AirHeadPose = EMPTY_HEAD_POSE;
  private latestGaze: AirGazeEstimate = EMPTY_GAZE;
  private latestInferenceMs: number | null = null;
  private latestGesture: AirGestureEvent = EMPTY_GESTURE;
  private latestDwellProgress = 0;
  private hoveredTargetId: string | null = null;
  private hoveredTargetLabel: string | null = null;
  private draggingPanelId: string | null = null;
  private recentInteractions: readonly AirInteractionEvent[] = [];
  private interactionCount = 0;
  private activeDeckTab: AirDeckTab = 'targets';
  private lastHandledActivationMs = -1;
  private lastTwoFingerNavMs = -1;

  constructor() {
    this.settings = new AirSpaceSettings();
    const initialPrefs = this.settings.getPreferences();
    this.cameraManager = new AirCameraManager();
    this.handTracker = new AirHandTracker(initialPrefs.cursorSmoothing);
    this.faceTracker = new AirFaceTracker(initialPrefs.cursorSmoothing);
    this.gestureRecognizer = new AirGestureRecognizer();
    this.cursorController = new AirCursorController();
    this.interactionEngine = new AirInteractionEngine();
    this.calibrationManager = new AirCalibrationManager(this.settings.loadStoredCalibration());
    this.windowManager = new AirWindowManager();
    this.renderer = new AirSpaceRenderer();

    this.unsubscribeDisconnect = this.cameraManager.onUnexpectedDisconnect((reason) => {
      if (this.disposed || this.lifecycle === 'inactive' || this.lifecycle === 'exiting') {
        return;
      }
      this.stopLoop();
      this.interactionEngine.reset();
      this.cursorController.reset();
      this.latestHands = [];
      this.latestFaces = [];
      this.latestHeadPose = EMPTY_HEAD_POSE;
      this.latestGaze = EMPTY_GAZE;
      this.errorMessage = reason;
      this.transitionTo('error');
    });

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

    const prefs = this.settings.getPreferences();
    this.transitionTo('camera_permission_requested');
    try {
      await this.cameraManager.requestAndStart({
        mirrored: prefs.mirrored,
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
      this.handTracker.load({
        numHands: 2,
        minConfidence: prefs.confidenceThreshold,
        smoothingAlpha: prefs.cursorSmoothing,
        delegate: 'GPU',
      }),
      this.faceTracker.load({
        numFaces: 1,
        minConfidence: prefs.confidenceThreshold,
        smoothingAlpha: prefs.cursorSmoothing,
        delegate: 'GPU',
      }),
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

    this.calibrationManager.beginCalibration();
    this.transitionTo('calibrating');
  }

  public startCalibration(): void {
    if (this.lifecycle === 'inactive' || this.lifecycle === 'error' || this.lifecycle === 'exiting') {
      return;
    }
    this.interactionEngine.reset();
    this.calibrationManager.beginCalibration();
    this.transitionTo('calibrating');
  }

  public captureCalibrationTarget(): { readonly ok: boolean; readonly reason?: string } {
    if (this.lifecycle !== 'calibrating') {
      return { ok: false, reason: 'Calibration is not active.' };
    }
    const result = this.calibrationManager.captureCurrentTargetManual();
    const cal = this.calibrationManager.getData();
    if (cal.completed) {
      this.settings.saveStoredCalibration(cal);
    }
    this.emitNow();
    return result;
  }

  public enterWorkspaceAfterCalibration(): void {
    const cal = this.calibrationManager.getData();
    if (cal.completed && this.cameraManager.getSnapshot().ready) {
      this.settings.saveStoredCalibration(cal);
      this.consecutiveEmptyFrames = 0;
      this.transitionTo('active');
    }
  }

  public enterWorkspaceWithFallback(): void {
    if (this.cameraManager.getSnapshot().ready) {
      this.consecutiveEmptyFrames = 0;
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
    this.lumaMonitor.reset();
    this.cameraManager.stop();
    this.renderer.clear(this.canvasEl);
    this.latestHands = [];
    this.latestFaces = [];
    this.latestHeadPose = EMPTY_HEAD_POSE;
    this.latestGaze = EMPTY_GAZE;
    this.latestInferenceMs = null;
    this.emaInferenceMs = null;
    this.processingFps = null;
    this.overlappedSkips = 0;
    this.lowLightWarning = false;
    this.averageLuma = null;
    this.latestGesture = EMPTY_GESTURE;
    this.hoveredTargetId = null;
    this.hoveredTargetLabel = null;
    this.draggingPanelId = null;
    this.errorMessage = null;
    this.transitionTo('inactive');
  }

  public async switchCameraDevice(deviceId: string): Promise<void> {
    this.errorMessage = null;
    try {
      await this.cameraManager.switchDevice(deviceId);
      this.lastVideoTime = -1;
      this.emitNow();
    } catch (err) {
      this.errorMessage = formatAppError(err);
      this.transitionTo('error');
    }
  }

  public async changeResolution(width: number, height: number): Promise<void> {
    this.errorMessage = null;
    try {
      await this.cameraManager.applyResolution(width, height);
      this.lastVideoTime = -1;
      this.emitNow();
    } catch (err) {
      this.errorMessage = formatAppError(err);
      this.emitNow();
    }
  }

  public updatePreferences(patch: Partial<AirSpaceUserPreferences>): void {
    const next = this.settings.updatePreferences(patch);
    this.handTracker.setSmoothing(next.cursorSmoothing);
    this.faceTracker.setSmoothing(next.cursorSmoothing);

    if (typeof patch.confidenceThreshold === 'number') {
      void this.handTracker.setConfidenceThreshold(next.confidenceThreshold);
      void this.faceTracker.setConfidenceThreshold(next.confidenceThreshold);
    }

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

  public setDeckTab(tab: AirDeckTab): void {
    if (this.activeDeckTab === tab) return;
    this.activeDeckTab = tab;
    this.emitNow();
  }

  public cycleDeckTab(direction: 1 | -1 = 1): void {
    const curIdx = DECK_TAB_ORDER.indexOf(this.activeDeckTab);
    const nextIdx = (curIdx + direction + DECK_TAB_ORDER.length) % DECK_TAB_ORDER.length;
    this.activeDeckTab = DECK_TAB_ORDER[nextIdx];
    this.emitNow();
  }

  public updateGestureMapping(
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ): { readonly ok: boolean; readonly reason?: string } {
    const current = this.settings.getPreferences().gestureMappings;
    const validation = validateGestureMappingChange(current, gesture, action);
    if (!validation.ok || !validation.next) {
      return { ok: false, reason: validation.reason };
    }
    this.updatePreferences({ gestureMappings: validation.next });
    return { ok: true };
  }

  public resetGestureMappings(): void {
    this.updatePreferences({ gestureMappings: DEFAULT_GESTURE_MAPPINGS });
  }

  public dispose(): void {
    this.disposed = true;
    this.launchSeq += 1;
    this.transitionTo('exiting');
    this.stopLoop();
    this.unsubscribeDisconnect?.();
    this.unsubscribeDisconnect = null;
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.interactionEngine.reset();
    this.cursorController.reset();
    this.gestureRecognizer.reset();
    this.lumaMonitor.reset();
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
    this.processingCount = 0;
    this.processingWindowStartMs = performance.now();

    const stepRaf = () => {
      if (!this.loopActive) return;
      this.tickFrame(performance.now());
      if (this.loopActive) {
        this.rafId = requestAnimationFrame(stepRaf);
      }
    };
    this.rafId = requestAnimationFrame(stepRaf);

    const video = this.cameraManager.getVideoElement() as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
          cancelVideoFrameCallback?: (handle: number) => void;
        })
      | null;

    if (video?.requestVideoFrameCallback) {
      this.vfcVideo = video;
      const onVideoFrame = () => {
        if (!this.loopActive || this.vfcVideo !== video) return;
        this.runVideoInferenceIfReady(video, performance.now());
        if (this.loopActive && video.requestVideoFrameCallback) {
          this.vfcId = video.requestVideoFrameCallback(onVideoFrame);
        }
      };
      this.vfcId = video.requestVideoFrameCallback(onVideoFrame);
    }
  }

  private stopLoop(): void {
    this.loopActive = false;
    this.isInferring = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.vfcId !== null && this.vfcVideo?.cancelVideoFrameCallback) {
      this.vfcVideo.cancelVideoFrameCallback(this.vfcId);
    }
    this.vfcId = null;
    this.vfcVideo = null;
    this.lastVideoTime = -1;
    this.lastInferenceAtMs = -1;
  }

  private runVideoInferenceIfReady(video: HTMLVideoElement, nowMs: number): void {
    if (
      video.readyState < 2 ||
      video.videoWidth === 0 ||
      video.videoHeight === 0 ||
      this.lifecycle === 'inactive' ||
      this.lifecycle === 'paused' ||
      this.lifecycle === 'exiting' ||
      this.lifecycle === 'error'
    ) {
      return;
    }

    this.cameraManager.notifyVideoTick();

    if (this.isInferring) {
      this.overlappedSkips += 1;
      return;
    }

    const minIntervalMs = this.latestInferenceMs && this.latestInferenceMs > 26 ? 55 : 30;
    if (
      video.currentTime === this.lastVideoTime ||
      (this.lastInferenceAtMs >= 0 && nowMs - this.lastInferenceAtMs < minIntervalMs)
    ) {
      return;
    }

    this.isInferring = true;
    try {
      this.lastVideoTime = video.currentTime;
      this.lastInferenceAtMs = nowMs;

      const timestampMs = nowMs > this.lastTimestampMs ? nowMs : this.lastTimestampMs + 1;
      this.lastTimestampMs = timestampMs;

      const prefs = this.settings.getPreferences();
      const cal = this.calibrationManager.getData();

      const lumaSample = this.lumaMonitor.sample(video, nowMs);
      this.averageLuma = lumaSample.luma;
      this.lowLightWarning = lumaSample.lowLight;

      const t0 = performance.now();
      this.latestHands = this.handTracker.isAvailable()
        ? this.handTracker.detect(video, timestampMs)
        : [];

      const faceOut = this.faceTracker.isAvailable()
        ? this.faceTracker.detect(video, timestampMs, {
            neutralBaseline: cal.neutralHeadPose,
            neutralGaze: cal.neutralGazeOffset,
            mirrored: prefs.mirrored,
            gazeSensitivity: prefs.gazeSensitivity,
            enableGaze: prefs.enableGazeTracking,
          })
        : { faces: [], headPose: EMPTY_HEAD_POSE, gaze: EMPTY_GAZE };

      this.latestFaces = faceOut.faces;
      this.latestHeadPose = faceOut.headPose;
      this.latestGaze = faceOut.gaze;

      const infMs = Math.max(1, Math.round(performance.now() - t0));
      this.latestInferenceMs = infMs;
      this.emaInferenceMs =
        this.emaInferenceMs === null
          ? infMs
          : Math.round(this.emaInferenceMs * 0.8 + infMs * 0.2);

      this.processingCount += 1;
      const elapsedProc = nowMs - this.processingWindowStartMs;
      if (elapsedProc >= 850) {
        this.processingFps = Math.round((this.processingCount * 1000) / elapsedProc);
        this.processingCount = 0;
        this.processingWindowStartMs = nowMs;
      }

      if (this.lifecycle === 'calibrating') {
        const gestureNow = this.gestureRecognizer.process(
          this.latestHands,
          prefs.pinchThreshold,
          0,
          false,
          nowMs,
          prefs.preferredHand,
          prefs.confidenceThreshold,
          prefs.mirrored,
        );
        const updated = this.calibrationManager.recordSample({
          hands: this.latestHands,
          faces: this.latestFaces,
          headPose: this.latestHeadPose,
          gaze: this.latestGaze,
          mirrored: prefs.mirrored,
          confidenceThreshold: prefs.confidenceThreshold,
          preferredHand: prefs.preferredHand,
          isPinching: gestureNow.kind === 'pinch_select_start',
        });
        if (updated.completed) {
          this.settings.saveStoredCalibration(updated);
        }
      }

      if (this.lifecycle === 'active' || this.lifecycle === 'tracking_lost') {
        const hasSignal =
          prefs.pointerMode === 'hand'
            ? this.latestHands.length > 0
            : this.latestHands.length > 0 || this.latestFaces.length > 0;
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
            this.hoveredTargetId = null;
            this.hoveredTargetLabel = null;
            this.draggingPanelId = null;
          }
        }
      }
    } finally {
      this.isInferring = false;
    }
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

    if (this.vfcId === null) {
      this.runVideoInferenceIfReady(video, nowMs);
    }

    const cal = this.calibrationManager.getData();
    const pointerEnabled =
      this.lifecycle === 'active' ||
      (this.lifecycle === 'calibrating' && cal.step === 'complete');

    this.latestGesture = this.gestureRecognizer.process(
      this.latestHands,
      prefs.pinchThreshold,
      this.latestDwellProgress,
      false,
      nowMs,
      prefs.preferredHand,
      prefs.confidenceThreshold,
      prefs.mirrored,
    );

    const activeAction =
      this.latestGesture.gestureName !== 'none'
        ? prefs.gestureMappings[this.latestGesture.gestureName]
        : 'none';

    // Held precision gesture temporarily enables precision cursor scaling without clobbering user preference
    const precisionFromGesture =
      this.lifecycle === 'active' &&
      activeAction === 'precision_mode_hold' &&
      (this.latestGesture.state === 'ACTIVATED' || this.latestGesture.state === 'HOLDING');

    const effectiveCursorPrefs: AirSpaceUserPreferences = precisionFromGesture
      ? { ...prefs, precisionMode: true }
      : prefs;

    const baseCursor = this.cursorController.update({
      enabled: pointerEnabled,
      hands: this.latestHands,
      headPose: this.latestHeadPose,
      gaze: this.latestGaze,
      calibration: cal,
      preferences: effectiveCursorPrefs,
      viewportWidth: this.viewportSize.width,
      viewportHeight: this.viewportSize.height,
      isSelecting:
        this.latestGesture.isPinching &&
        prefs.gestureMappings.pinch === 'click_or_drag',
      dwellProgress: this.latestDwellProgress,
      nowMs,
    });

    // Execute discrete mapped actions STRICTLY ONCE per ACTIVATED edge in 'active' lifecycle
    if (
      this.lifecycle === 'active' &&
      this.latestGesture.state === 'ACTIVATED' &&
      this.latestGesture.activationTimeMs !== null &&
      this.latestGesture.activationTimeMs !== this.lastHandledActivationMs &&
      activeAction !== 'none' &&
      activeAction !== 'click_or_drag' &&
      activeAction !== 'precision_mode_hold' &&
      activeAction !== 'grab_workspace_drag' &&
      activeAction !== 'scroll_or_navigate'
    ) {
      this.lastHandledActivationMs = this.latestGesture.activationTimeMs;
      this.executeDiscreteGestureAction(activeAction, baseCursor, nowMs);
    }

    // Two-finger horizontal swipe navigation across Spatial Deck tabs
    if (
      this.lifecycle === 'active' &&
      activeAction === 'scroll_or_navigate' &&
      this.latestGesture.state === 'HOLDING' &&
      Math.abs(this.latestGesture.movement.navigationDeltaX) > 0.036 &&
      nowMs - this.lastTwoFingerNavMs > 550
    ) {
      this.lastTwoFingerNavMs = nowMs;
      this.cycleDeckTab(this.latestGesture.movement.navigationDeltaX > 0 ? 1 : -1);
      this.interactionEngine.recordGestureAction(
        'Two-Finger Switch Tab',
        null,
        baseCursor,
        nowMs,
      );
    }

    const interactionTick = this.interactionEngine.process({
      lifecycle: this.lifecycle,
      cursor: baseCursor,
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

    const syncedCursor = this.cursorController.resolveVisualState(
      {
        ...baseCursor,
        dwellProgress: this.latestDwellProgress,
      },
      {
        hoveredTargetId: this.hoveredTargetId,
        draggingPanelId: this.draggingPanelId,
        gesture: {
          ...this.latestGesture,
          kind: interactionTick.dwellConfirmed ? 'dwell_confirm' : this.latestGesture.kind,
        },
      },
    );

    // Resolve hover target label cleanly when hovering an element
    const latestHoverEv = this.recentInteractions.find(
      (ev) => ev.targetId && ev.targetId === this.hoveredTargetId,
    );
    this.hoveredTargetLabel = latestHoverEv?.targetLabel ?? this.hoveredTargetId;

    if (this.canvasEl) {
      this.renderer.render({
        canvas: this.canvasEl,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        lifecycle: this.lifecycle,
        hands: this.latestHands,
        faces: this.latestFaces,
        headPose: this.latestHeadPose,
        gaze: this.latestGaze,
        cursor: syncedCursor,
        gesture: {
          ...this.latestGesture,
          dwellProgress: this.latestDwellProgress,
          kind: interactionTick.dwellConfirmed ? 'dwell_confirm' : this.latestGesture.kind,
        },
        calibration: cal,
        preferences: prefs,
        hoveredTargetLabel: this.hoveredTargetLabel,
      });
    }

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
    const gazeScore = this.latestGaze.available ? this.latestGaze.confidence : 0;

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
      gaze: Math.round(gazeScore * 100) / 100,
      handsDetected: this.latestHands.length,
      facesDetected: this.latestFaces.length,
      inferenceMs: this.latestInferenceMs,
      emaInferenceMs: this.emaInferenceMs,
      processingFps: this.processingFps,
      rejectedOutliers:
        this.handTracker.getRejectedOutliers() + this.faceTracker.getRejectedOutliers(),
      overlappedSkips: this.overlappedSkips,
      trackingLost: this.lifecycle === 'tracking_lost',
      lowLightWarning: this.lowLightWarning,
      averageLuma: this.averageLuma,
      availability: {
        handModelState: this.handTracker.getState(),
        faceModelState: this.faceTracker.getState(),
        handAvailable: handAvail,
        faceAvailable: faceAvail,
        gazeSupported: this.latestGaze.supported || faceAvail,
        delegateUsed: this.handTracker.getDelegate() ?? this.faceTracker.getDelegate(),
      },
    };
  }

  private buildSnapshot(
    cursorOverride?: ReturnType<AirCursorController['resolveVisualState']>,
  ): AirSpaceSnapshot {
    const prefs = this.settings.getPreferences();
    const cal = this.calibrationManager.getData();
    const cursor =
      cursorOverride ??
      this.cursorController.resolveVisualState(
        this.cursorController.update({
          enabled:
            this.lifecycle === 'active' ||
            (this.lifecycle === 'calibrating' && cal.step === 'complete'),
          hands: this.latestHands,
          headPose: this.latestHeadPose,
          gaze: this.latestGaze,
          calibration: cal,
          preferences: prefs,
          viewportWidth: this.viewportSize.width,
          viewportHeight: this.viewportSize.height,
          isSelecting: this.latestGesture.isPinching,
          dwellProgress: this.latestDwellProgress,
          nowMs: performance.now(),
        }),
        {
          hoveredTargetId: this.hoveredTargetId,
          draggingPanelId: this.draggingPanelId,
          gesture: this.latestGesture,
        },
      );

    return {
      lifecycle: this.lifecycle,
      errorMessage: this.errorMessage,
      camera: this.cameraManager.getSnapshot(),
      tracking: this.buildTrackingConfidence(),
      headPose: this.latestHeadPose,
      gaze: this.latestGaze,
      hands: this.latestHands,
      faces: this.latestFaces,
      gesture: this.latestGesture,
      cursor,
      calibration: cal,
      panels: this.windowManager.getPanels(),
      preferences: prefs,
      activeDeckTab: this.activeDeckTab,
      hoveredTargetId: this.hoveredTargetId,
      draggingPanelId: this.draggingPanelId,
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  private executeDiscreteGestureAction(
    action: AirGestureActionId,
    cursor: ReturnType<AirCursorController['update']>,
    nowMs: number,
  ): void {
    const prefs = this.settings.getPreferences();

    switch (action) {
      case 'toggle_controls': {
        this.windowManager.toggleMinimize('panel-controls');
        this.windowManager.focusPanel('panel-controls');
        break;
      }
      case 'confirm_target': {
        const targetToConfirm = this.hoveredTargetId ?? 'btn-spatial-ping';
        this.interactionEngine.clickTargetById(targetToConfirm);
        break;
      }
      case 'adjust_cursor_range_up': {
        this.updatePreferences({ movementRange: prefs.movementRange + 0.08 });
        break;
      }
      case 'adjust_cursor_range_down': {
        this.updatePreferences({ movementRange: prefs.movementRange - 0.08 });
        break;
      }
      case 'switch_panel_tab': {
        this.cycleDeckTab(1);
        break;
      }
      case 'pause_toggle': {
        this.pause();
        break;
      }
      default:
        return;
    }

    const logged = this.interactionEngine.recordGestureAction(
      GESTURE_ACTION_LABELS[action],
      this.hoveredTargetId,
      cursor,
      nowMs,
    );
    this.recentInteractions = logged.recentInteractions;
    this.interactionCount = logged.interactionCount;
  }

  private emitSnapshot(
    cursorOverride?: ReturnType<AirCursorController['resolveVisualState']>,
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
