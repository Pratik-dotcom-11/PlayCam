import { formatAppError } from '../core/errors/AppError';
import type { VisionFrame } from '../core/types';
import {
  EffectRenderer,
  createDefaultEffectManager,
  type EffectManager,
} from '../effects';
import { AirCalibrationManager } from './AirCalibrationManager';
import { AirCameraManager } from './AirCameraManager';
import { AirCursorController } from './AirCursorController';
import { AirFaceTracker } from './AirFaceTracker';
import { AirGestureRecognizer } from './AirGestureRecognizer';
import { AirHandTracker } from './AirHandTracker';
import { AirInteractionEngine, type CoordinatorCommand } from './AirInteractionEngine';
import { AirInteractionRegistry } from './AirInteractionRegistry';
import { AirSpaceRenderer } from './AirSpaceRenderer';
import {
  AirSpaceSettings,
  DEFAULT_GESTURE_MAPPINGS,
  OPERATING_MODE_PROFILES,
  validateGestureMappingChange,
} from './AirSpaceSettings';
import { AirPerformanceManager } from './AirPerformanceManager';
import { VideoLumaMonitor } from './AirTrackingStability';
import { playAirSpaceCue } from './AirSoundFeedback';
import { AirWindowManager } from './AirWindowManager';
import { PlayCamMediaPlayer } from './PlayCamMediaPlayer';
import {
  INTERACTION_PRIORITY,
  type AirCanvasObject,
  type AirCanvasObjectKind,
  type AirCreativeCanvasState,
  type AirDeckTab,
  type AirFaceLandmarkFrame,
  type AirFacialSignals,
  type AirFeedbackBanner,
  type AirGazeEstimate,
  type AirGestureActionId,
  type AirGestureEvent,
  type AirGestureName,
  type AirHandLandmarkFrame,
  type AirHeadNavState,
  type AirHeadPose,
  type AirInteractionEvent,
  type AirInteractionMode,
  type AirInteractionPriority,
  type AirOperatingMode,
  type AirPendingConfirmation,
  type AirScrollState,
  type AirSpaceLifecycleState,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirTrackingConfidence,
  type AirTwoHandSessionState,
  type AirWorkspaceSection,
} from './types';

export type AirSpaceListener = (snapshot: AirSpaceSnapshot) => void;

const WORKSPACE_SECTION_ORDER: readonly AirWorkspaceSection[] = [
  'command',
  'canvas',
  'media',
  'effects',
  'settings',
];

const CANVAS_OBJECT_LABELS: Record<AirCanvasObjectKind, string> = {
  monolith: 'Monolith',
  orbital: 'Orbital',
  prism: 'Prism',
  beacon: 'Beacon',
  helix: 'Helix',
};

const CANVAS_PALETTE = ['#D8794D', '#C6D47B', '#F1EDE4', '#8B927E', '#D8A256', '#24231F'];

function createInitialCanvasState(): AirCreativeCanvasState {
  return {
    objects: [
      {
        id: 'obj-orbital-1',
        name: 'Orbital 01',
        kind: 'orbital',
        color: '#D8794D',
        position: [-1.15, 0.25, 0],
        rotation: [0.2, 0.55, 0],
        scale: 1.05,
      },
      {
        id: 'obj-monolith-1',
        name: 'Monolith 02',
        kind: 'monolith',
        color: '#8B927E',
        position: [1.35, -0.05, -0.55],
        rotation: [0.05, -0.42, 0],
        scale: 0.95,
      },
    ],
    selectedObjectId: 'obj-orbital-1',
    particleTrailsEnabled: true,
    trailBurstCount: 0,
  };
}

const DECK_TAB_ORDER: readonly AirDeckTab[] = [
  'targets',
  'effects',
  'cursor',
  'gestures',
  'settings',
];

const IDLE_SCROLL: AirScrollState = {
  active: false,
  direction: 'none',
  velocityPxPerSec: 0,
  containerId: null,
};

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

const EMPTY_HEAD_NAV: AirHeadNavState = {
  direction: 'neutral',
  latched: false,
  activationProgress: 0,
  relativeYawDeg: 0,
  relativePitchDeg: 0,
  relativeRollDeg: 0,
  cooldownRemainingMs: 0,
};

const EMPTY_FACIAL_SIGNALS: AirFacialSignals = {
  facePresent: false,
  confidence: 0,
  eyeAperture: 0,
  leftBlink: false,
  rightBlink: false,
  blinkDetected: false,
  experimental: true,
};

const EMPTY_TWO_HAND_SESSION: AirTwoHandSessionState = {
  active: false,
  mode: 'none',
  initialSpan: null,
  currentSpan: null,
  scaleRatio: 1,
  midpoint: null,
  rotationDeltaDeg: 0,
  confidence: 0,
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
  public readonly interactionRegistry: AirInteractionRegistry;
  public readonly interactionEngine: AirInteractionEngine;
  public readonly calibrationManager: AirCalibrationManager;
  public readonly windowManager: AirWindowManager;
  public readonly mediaPlayer: PlayCamMediaPlayer;
  public readonly renderer: AirSpaceRenderer;
  public readonly effectManager: EffectManager;
  public readonly effectRenderer: EffectRenderer;

  private readonly listeners = new Set<AirSpaceListener>();
  private readonly lumaMonitor = new VideoLumaMonitor();
  private readonly perfManager = new AirPerformanceManager();
  private downscaleCanvas: HTMLCanvasElement | null = null;
  private downscaleCtx: CanvasRenderingContext2D | null = null;
  private unsubscribeDisconnect: (() => void) | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private effectCanvasEl: HTMLCanvasElement | null = null;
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

  private handResultSeq = 0;
  private lastProcessedHandSeq = -1;
  private faceResultSeq = 0;
  private lastProcessedFaceSeq = -1;
  private lastHandTimestampMs = 0;
  private lastCursorSnapshot: ReturnType<AirCursorController['resolveVisualState']> | null = null;
  private lastBaseCursor: ReturnType<AirCursorController['update']> | null = null;

  private latestHands: AirHandLandmarkFrame[] = [];
  private latestFaces: AirFaceLandmarkFrame[] = [];
  private latestHeadPose: AirHeadPose = EMPTY_HEAD_POSE;
  private latestHeadNavState: AirHeadNavState = EMPTY_HEAD_NAV;
  private latestFacialSignals: AirFacialSignals = EMPTY_FACIAL_SIGNALS;
  private latestTwoHandSession: AirTwoHandSessionState = EMPTY_TWO_HAND_SESSION;
  private twoHandScaleBaseline: { objectId: string; scale: number } | null = null;
  private latestGaze: AirGazeEstimate = EMPTY_GAZE;
  private latestInferenceMs: number | null = null;
  private latestGesture: AirGestureEvent = EMPTY_GESTURE;
  private latestDwellProgress = 0;
  private hoveredTargetId: string | null = null;
  private hoveredTargetLabel: string | null = null;
  private selectedTargetId: string | null = null;
  private draggingPanelId: string | null = null;
  private activeSliderId: string | null = null;
  private scrollState: AirScrollState = IDLE_SCROLL;
  private interactionMode: AirInteractionMode = 'idle';
  private activePriority: AirInteractionPriority = INTERACTION_PRIORITY.CURSOR_MOVE;
  private feedbackBanner: AirFeedbackBanner | null = null;
  private recentInteractions: readonly AirInteractionEvent[] = [];
  private interactionCount = 0;
  private activeSection: AirWorkspaceSection = 'command';
  private sectionHistory: AirWorkspaceSection[] = [];
  private activeDeckTab: AirDeckTab = 'targets';
  private tabHistory: AirDeckTab[] = [];
  private navMenuOpen = false;
  private pendingConfirmation: AirPendingConfirmation | null = null;
  private activeEffectId: string | null = null;
  private activeEffectParams: Record<string, number | boolean | string> = {};
  private effectIntensity = 1.0;
  private canvasState: AirCreativeCanvasState = createInitialCanvasState();
  private nextCanvasObjectSeq = 3;
  private lastTickPerfMs = 0;

  constructor() {
    this.settings = new AirSpaceSettings();
    const initialPrefs = this.settings.getPreferences();
    this.cameraManager = new AirCameraManager();
    this.handTracker = new AirHandTracker(initialPrefs.cursorSmoothing);
    this.faceTracker = new AirFaceTracker(initialPrefs.cursorSmoothing);
    this.gestureRecognizer = new AirGestureRecognizer();
    this.cursorController = new AirCursorController();
    this.interactionRegistry = new AirInteractionRegistry();
    this.interactionEngine = new AirInteractionEngine();
    this.calibrationManager = new AirCalibrationManager(this.settings.loadStoredCalibration());
    this.windowManager = new AirWindowManager();
    this.mediaPlayer = new PlayCamMediaPlayer();
    this.renderer = new AirSpaceRenderer();
    this.effectManager = createDefaultEffectManager();
    this.effectRenderer = new EffectRenderer();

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
    effectCanvas: HTMLCanvasElement | null = null,
  ): void {
    this.cameraManager.attachVideoElement(video);
    this.canvasEl = canvas;
    this.effectCanvasEl = effectCanvas;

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
        if (this.effectCanvasEl && (this.effectCanvasEl.width !== nextW || this.effectCanvasEl.height !== nextH)) {
          this.effectCanvasEl.width = nextW;
          this.effectCanvasEl.height = nextH;
        }
        this.viewportSize = { width: nextW, height: nextH };
        this.windowManager.setViewportSize(nextW, nextH);
        this.effectManager.resize(nextW, nextH);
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
      playAirSpaceCue('pause', this.settings.getPreferences().soundFeedback);
      this.transitionTo('paused');
    }
  }

  public resume(): void {
    if (this.lifecycle === 'paused') {
      this.consecutiveEmptyFrames = 0;
      playAirSpaceCue('ready', this.settings.getPreferences().soundFeedback);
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
    this.perfManager.reset();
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
    this.handResultSeq = 0;
    this.lastProcessedHandSeq = -1;
    this.faceResultSeq = 0;
    this.lastProcessedFaceSeq = -1;
    this.lastHandTimestampMs = 0;
    this.lastCursorSnapshot = null;
    this.lastBaseCursor = null;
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

  public setOperatingMode(
    mode: AirOperatingMode,
  ): { readonly ok: boolean; readonly reason?: string } {
    // Prevent switching modes during active drag, slider scrub, or two-hand resize/manipulation
    if (this.draggingPanelId || this.activeSliderId || this.latestTwoHandSession.active) {
      const reason = 'Finish dragging, adjusting, or resizing before switching interaction modes.';
      this.feedbackBanner = this.interactionEngine.showFeedback('safety', reason, performance.now());
      this.emitNow();
      return { ok: false, reason };
    }

    const profile = OPERATING_MODE_PROFILES[mode];
    const next = this.settings.updatePreferences({
      ...profile.defaults,
      operatingMode: mode,
    });
    this.handTracker.setSmoothing(next.cursorSmoothing);
    this.faceTracker.setSmoothing(next.cursorSmoothing);
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      `${profile.label} mode — ${profile.purpose}`,
      performance.now(),
    );
    playAirSpaceCue('mode', next.soundFeedback);
    this.emitNow();
    return { ok: true };
  }

  public cycleOperatingMode(): { readonly ok: boolean; readonly reason?: string } {
    const order: readonly AirOperatingMode[] = ['precision', 'navigation', 'creative'];
    const current = this.settings.getPreferences().operatingMode;
    const nextMode = order[(order.indexOf(current) + 1) % order.length];
    return this.setOperatingMode(nextMode);
  }

  public resetAllSettings(): void {
    const next = this.settings.resetPreferences();
    this.handTracker.setSmoothing(next.cursorSmoothing);
    this.faceTracker.setSmoothing(next.cursorSmoothing);
    void this.handTracker.setConfidenceThreshold(next.confidenceThreshold);
    void this.faceTracker.setConfidenceThreshold(next.confidenceThreshold);
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      'All AirSpace settings reset to defaults',
      performance.now(),
    );
    this.emitNow();
  }

  public focusPanel(panelId: string): void {
    this.windowManager.focusPanel(panelId);
    this.emitNow();
  }

  public selectPanel(panelId: string): void {
    this.windowManager.selectPanel(panelId);
    this.emitNow();
  }

  public resizePanel(panelId: string, width: number, height: number): void {
    this.windowManager.resizePanel(panelId, width, height);
    this.emitNow();
  }

  public setPanelVisible(panelId: string, visible: boolean): void {
    this.windowManager.setPanelVisible(panelId, visible);
    this.emitNow();
  }

  public toggleLockPanel(panelId: string): void {
    this.windowManager.toggleLockPanel(panelId);
    this.emitNow();
  }

  public restoreAllPanels(): void {
    this.windowManager.restoreAllPanels();
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      'All workspace panels restored',
      performance.now(),
    );
    this.emitNow();
  }

  public toggleMinimizePanel(panelId: string): void {
    this.windowManager.toggleMinimize(panelId);
    this.emitNow();
  }

  public resetPanelLayout(): void {
    this.windowManager.resetLayout();
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      'Workspace layout reset',
      performance.now(),
    );
    this.emitNow();
  }

  public setActiveSection(section: AirWorkspaceSection): void {
    if (this.activeSection === section) return;
    this.sectionHistory = [...this.sectionHistory.slice(-7), this.activeSection];
    this.activeSection = section;
    // Ensure the contextual controls panel is visible & unminimized when switching sections
    this.windowManager.setPanelVisible('panel-controls', true);
    const controlsPanel = this.windowManager.getPanel('panel-controls');
    if (controlsPanel?.minimized) {
      this.windowManager.toggleMinimize('panel-controls');
    }
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      `Section: ${section.charAt(0).toUpperCase()}${section.slice(1)}`,
      performance.now(),
    );
    this.emitNow();
  }

  public navigateBackSection(): void {
    if (this.sectionHistory.length === 0) return;
    const prev = this.sectionHistory[this.sectionHistory.length - 1];
    this.sectionHistory = this.sectionHistory.slice(0, -1);
    this.activeSection = prev;
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      `Returned to ${prev}`,
      performance.now(),
    );
    this.emitNow();
  }

  public cycleSection(direction: 1 | -1 = 1): void {
    const idx = WORKSPACE_SECTION_ORDER.indexOf(this.activeSection);
    const nextIdx =
      (idx + direction + WORKSPACE_SECTION_ORDER.length) % WORKSPACE_SECTION_ORDER.length;
    this.setActiveSection(WORKSPACE_SECTION_ORDER[nextIdx]);
  }

  // Creative Canvas CRUD & spatial transforms
  public addCanvasObject(kind: AirCanvasObjectKind): void {
    const seq = this.nextCanvasObjectSeq++;
    const color = CANVAS_PALETTE[(seq - 1) % CANVAS_PALETTE.length];
    const angle = (seq * 1.1) % (Math.PI * 2);
    const radius = Math.min(2.2, 0.65 + (seq % 4) * 0.42);
    const nextObj: AirCanvasObject = {
      id: `obj-${kind}-${seq}`,
      name: `${CANVAS_OBJECT_LABELS[kind]} ${String(seq).padStart(2, '0')}`,
      kind,
      color,
      position: [
        Number((Math.cos(angle) * radius).toFixed(2)),
        Number((((seq % 3) - 1) * 0.35).toFixed(2)),
        Number((Math.sin(angle) * radius * 0.55).toFixed(2)),
      ],
      rotation: [0.1, Number((angle * 0.4).toFixed(2)), 0],
      scale: 0.95,
    };
    this.canvasState = {
      ...this.canvasState,
      objects: [...this.canvasState.objects, nextObj],
      selectedObjectId: nextObj.id,
      trailBurstCount: this.canvasState.trailBurstCount + 1,
    };
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'effect',
      `Added ${nextObj.name}`,
      performance.now(),
    );
    this.emitNow();
  }

  public selectCanvasObject(objectId: string | null): void {
    this.canvasState = {
      ...this.canvasState,
      selectedObjectId: objectId,
    };
    this.emitNow();
  }

  public updateCanvasObject(
    objectId: string,
    patch: Partial<Pick<AirCanvasObject, 'color' | 'position' | 'rotation' | 'scale'>>,
  ): void {
    this.canvasState = {
      ...this.canvasState,
      objects: this.canvasState.objects.map((obj) => {
        if (obj.id !== objectId) return obj;
        return {
          ...obj,
          color: patch.color ?? obj.color,
          position: patch.position
            ? [
                Math.max(-3.2, Math.min(3.2, Number(patch.position[0].toFixed(2)))),
                Math.max(-2.0, Math.min(2.2, Number(patch.position[1].toFixed(2)))),
                Math.max(-2.5, Math.min(2.2, Number(patch.position[2].toFixed(2)))),
              ]
            : obj.position,
          rotation: patch.rotation
            ? [
                Number(patch.rotation[0].toFixed(2)),
                Number(patch.rotation[1].toFixed(2)),
                Number(patch.rotation[2].toFixed(2)),
              ]
            : obj.rotation,
          scale:
            typeof patch.scale === 'number'
              ? Math.max(0.4, Math.min(2.2, Number(patch.scale.toFixed(2))))
              : obj.scale,
        };
      }),
    };
    this.emitNow();
  }

  public deleteCanvasObject(objectId: string): void {
    const remaining = this.canvasState.objects.filter((obj) => obj.id !== objectId);
    const nextSelected =
      this.canvasState.selectedObjectId === objectId
        ? remaining[0]?.id ?? null
        : this.canvasState.selectedObjectId;
    this.canvasState = {
      ...this.canvasState,
      objects: remaining,
      selectedObjectId: nextSelected,
    };
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      'Object removed from canvas',
      performance.now(),
    );
    this.emitNow();
  }

  public toggleCanvasParticles(): void {
    this.canvasState = {
      ...this.canvasState,
      particleTrailsEnabled: !this.canvasState.particleTrailsEnabled,
    };
    this.emitNow();
  }

  public emitCanvasTrailBurst(): void {
    this.canvasState = {
      ...this.canvasState,
      particleTrailsEnabled: true,
      trailBurstCount: this.canvasState.trailBurstCount + 1,
    };
    this.emitNow();
  }

  public clearCanvasObjects(): void {
    this.canvasState = {
      ...this.canvasState,
      objects: [],
      selectedObjectId: null,
    };
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      'Creative Canvas cleared',
      performance.now(),
    );
    this.emitNow();
  }

  // PlayCam application-level Media Controls
  public mediaTogglePlay(): void {
    const playing = this.mediaPlayer.togglePlay();
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'click',
      playing ? 'Playing PlayCam soundscape' : 'Paused PlayCam soundscape',
      performance.now(),
    );
    this.emitNow();
  }

  public mediaPrev(): void {
    this.mediaPlayer.previous();
    this.emitNow();
  }

  public mediaNext(): void {
    this.mediaPlayer.next();
    this.emitNow();
  }

  public mediaSelectTrack(index: number): void {
    this.mediaPlayer.selectTrack(index);
    if (!this.mediaPlayer.getState().isPlaying) {
      this.mediaPlayer.play();
    }
    this.emitNow();
  }

  public mediaSetVolume(volume: number): void {
    this.mediaPlayer.setVolume(volume);
    this.emitNow();
  }

  public mediaSeek(seconds: number): void {
    this.mediaPlayer.seek(seconds);
    this.emitNow();
  }

  public setDeckTab(tab: AirDeckTab): void {
    if (this.activeDeckTab === tab) return;
    this.tabHistory = [...this.tabHistory.slice(-7), this.activeDeckTab];
    this.activeDeckTab = tab;
    this.emitNow();
  }

  public navigateBackTab(): void {
    if (this.tabHistory.length === 0) return;
    const prev = this.tabHistory[this.tabHistory.length - 1];
    this.tabHistory = this.tabHistory.slice(0, -1);
    this.activeDeckTab = prev;
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      `Returned to ${prev}`,
      performance.now(),
    );
    this.emitNow();
  }

  public cycleDeckTab(direction: 1 | -1 = 1): void {
    const curIdx = DECK_TAB_ORDER.indexOf(this.activeDeckTab);
    const nextIdx = (curIdx + direction + DECK_TAB_ORDER.length) % DECK_TAB_ORDER.length;
    this.setDeckTab(DECK_TAB_ORDER[nextIdx]);
  }

  public setNavMenuOpen(open: boolean): void {
    if (this.navMenuOpen === open) return;
    this.navMenuOpen = open;
    playAirSpaceCue('menu', this.settings.getPreferences().soundFeedback);
    this.emitNow();
  }

  public toggleNavMenu(): void {
    this.navMenuOpen = !this.navMenuOpen;
    playAirSpaceCue('menu', this.settings.getPreferences().soundFeedback);
    this.emitNow();
  }

  public setActiveEffect(effectId: string | null): void {
    if (effectId === this.activeEffectId) {
      this.emitNow();
      return;
    }
    if (!effectId) {
      this.activeEffectId = null;
      this.activeEffectParams = {};
      this.clearEffectCanvas();
      this.feedbackBanner = this.interactionEngine.showFeedback(
        'effect',
        'Effect cleared',
        performance.now(),
      );
      this.emitNow();
      return;
    }
    const activated = this.effectManager.activate(
      effectId,
      this.viewportSize.width,
      this.viewportSize.height,
    );
    if (activated) {
      this.activeEffectId = activated.id;
      this.applyEffectIntensityToModule(activated.id, this.effectIntensity);
      this.activeEffectParams = this.readEffectParams(activated.id);
      this.feedbackBanner = this.interactionEngine.showFeedback(
        'effect',
        `Activated ${activated.name}`,
        performance.now(),
      );
    }
    this.emitNow();
  }

  public setEffectParameter(
    effectId: string,
    key: string,
    value: number | boolean | string,
  ): void {
    this.effectManager.setParameter(effectId, key, value);
    if (effectId === this.activeEffectId) {
      this.activeEffectParams = this.readEffectParams(effectId);
    }
    this.emitNow();
  }

  public resetActiveEffect(): void {
    if (!this.activeEffectId) return;
    const mod = this.effectManager.registry.get(this.activeEffectId);
    if (!mod) return;
    for (const p of mod.parameters) {
      this.effectManager.setParameter(mod.id, p.key, p.defaultValue);
    }
    this.effectIntensity = 1.0;
    this.activeEffectParams = this.readEffectParams(mod.id);
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'effect',
      `Reset ${mod.name}`,
      performance.now(),
    );
    this.emitNow();
  }

  public setEffectIntensity(intensity: number): void {
    const clamped = Math.max(0.2, Math.min(2.0, Number(intensity.toFixed(2))));
    this.effectIntensity = clamped;
    if (this.activeEffectId) {
      this.applyEffectIntensityToModule(this.activeEffectId, clamped);
      this.activeEffectParams = this.readEffectParams(this.activeEffectId);
    }
    this.emitNow();
  }

  public requestConfirmation(confirmation: AirPendingConfirmation): void {
    this.pendingConfirmation = confirmation;
    this.emitNow();
  }

  public acceptPendingConfirmation(): void {
    const pending = this.pendingConfirmation;
    if (!pending) return;
    this.pendingConfirmation = null;
    const target = this.interactionRegistry.get(pending.targetId);
    const cursorNow = this.cursorController.getLastSnapshot();
    const logged = this.interactionEngine.recordExternalEvent(
      'confirmation_accepted',
      pending.targetId,
      pending.label,
      cursorNow,
      'pointer',
      performance.now(),
    );
    this.recentInteractions = logged.recentInteractions;
    this.interactionCount = logged.interactionCount;
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      `Confirmed: ${pending.label}`,
      performance.now(),
    );
    target?.onActivate?.();
    this.emitNow();
  }

  public cancelPendingConfirmation(): void {
    const pending = this.pendingConfirmation;
    if (!pending) return;
    this.pendingConfirmation = null;
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      `Cancelled: ${pending.label}`,
      performance.now(),
    );
    this.emitNow();
  }

  public clearStoredCalibration(): void {
    this.settings.clearStoredCalibration();
    this.calibrationManager.beginCalibration();
    this.transitionTo('calibrating');
  }

  public recalibrateNeutralHeadAndGaze(): { readonly ok: boolean; readonly reason?: string } {
    if (!this.latestHeadPose.available) {
      return {
        ok: false,
        reason: 'Face not detected yet — look straight at the camera and try again.',
      };
    }
    const cur = this.calibrationManager.getData();
    const updated = {
      ...cur,
      neutralHeadPose: { ...this.latestHeadPose.orientation },
      neutralGazeOffset: this.latestGaze.available
        ? {
            horizontal: this.latestGaze.horizontal,
            vertical: this.latestGaze.vertical,
          }
        : cur.neutralGazeOffset,
    };
    this.calibrationManager.loadPersisted(updated);
    this.settings.saveStoredCalibration(updated);
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'nav',
      'Neutral head & gaze baseline saved',
      performance.now(),
    );
    this.emitNow();
    return { ok: true };
  }

  public emergencyPause(): void {
    this.interactionEngine.reset();
    this.pendingConfirmation = null;
    this.feedbackBanner = this.interactionEngine.showFeedback(
      'safety',
      'Emergency Pause engaged',
      performance.now(),
    );
    if (this.lifecycle === 'active' || this.lifecycle === 'tracking_lost') {
      this.transitionTo('paused');
    } else {
      this.emitNow();
    }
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
    this.interactionRegistry.clear();
    this.interactionEngine.reset();
    this.cursorController.reset();
    this.gestureRecognizer.reset();
    this.lumaMonitor.reset();
    this.effectManager.dispose();
    this.mediaPlayer.dispose();
    this.clearEffectCanvas();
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

    const userIntervalMs = this.settings.getPreferences().inferenceIntervalMs;
    // Do NOT artificially throttle hand tracking down to 18-33fps; let rVFC pace naturally
    // at camera frame rate while honoring an explicit user CPU-limit override if > 0.
    const minIntervalMs = userIntervalMs > 0 ? userIntervalMs : 0;
    if (
      video.currentTime === this.lastVideoTime ||
      (minIntervalMs > 0 &&
        this.lastInferenceAtMs >= 0 &&
        nowMs - this.lastInferenceAtMs < minIntervalMs)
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

      // Optional reusable downscale buffer only when under adaptive 'lite' load with >960px input
      let inferenceInput: HTMLVideoElement | HTMLCanvasElement = video;
      if (this.perfManager.shouldDownscaleInput(video.videoWidth)) {
        const targetW = 640;
        const targetH = Math.max(1, Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * targetW));
        if (!this.downscaleCanvas) {
          this.downscaleCanvas = document.createElement('canvas');
          this.downscaleCtx = this.downscaleCanvas.getContext('2d', { willReadFrequently: false });
        }
        if (this.downscaleCanvas.width !== targetW || this.downscaleCanvas.height !== targetH) {
          this.downscaleCanvas.width = targetW;
          this.downscaleCanvas.height = targetH;
        }
        if (this.downscaleCtx) {
          this.downscaleCtx.drawImage(video, 0, 0, targetW, targetH);
          inferenceInput = this.downscaleCanvas;
        }
      }

      const seq = this.perfManager.nextInferenceSeq();
      const t0 = performance.now();

      // Priority 1: hand tracking runs on EVERY ready frame for lowest motion-to-screen latency
      if (this.handTracker.isAvailable()) {
        this.latestHands = this.handTracker.detect(inferenceInput, timestampMs);
        const handDuration = performance.now() - t0;
        this.perfManager.recordHandInference(handDuration, nowMs);
        this.handResultSeq += 1;
        this.lastHandTimestampMs = this.latestHands.length > 0 ? nowMs : 0;
      } else {
        this.latestHands = [];
        this.lastHandTimestampMs = 0;
      }

      // Priority 2: face tracking runs adaptively so it never starves hand skeleton responsiveness
      const needHighRateFace =
        this.lifecycle === 'calibrating' ||
        this.latestHands.length === 0 ||
        prefs.pointerMode === 'head' ||
        prefs.pointerMode === 'gaze' ||
        prefs.enableHeadNavigation ||
        prefs.enableGazeTracking ||
        prefs.enableFacialSignals;

      if (
        this.faceTracker.isAvailable() &&
        this.perfManager.shouldRunFace(seq, needHighRateFace)
      ) {
        const tf0 = performance.now();
        const faceOut = this.faceTracker.detect(inferenceInput, timestampMs, {
          neutralBaseline: cal.neutralHeadPose,
          neutralGaze: cal.neutralGazeOffset,
          mirrored: prefs.mirrored,
          gazeSensitivity: prefs.gazeSensitivity,
          enableGaze: prefs.enableGazeTracking,
        });
        this.perfManager.recordFaceInference(performance.now() - tf0, nowMs);
        this.latestFaces = faceOut.faces;
        this.latestHeadPose = faceOut.headPose;
        this.latestGaze = faceOut.gaze;
        this.latestFacialSignals = faceOut.facialSignals;
        this.faceResultSeq += 1;
      } else if (!this.faceTracker.isAvailable()) {
        this.latestFaces = [];
        this.latestHeadPose = EMPTY_HEAD_POSE;
        this.latestGaze = EMPTY_GAZE;
        this.latestFacialSignals = EMPTY_FACIAL_SIGNALS;
      }

      const infMs = Math.max(1, Math.round(performance.now() - t0));
      this.latestInferenceMs = infMs;
      this.emaInferenceMs =
        this.emaInferenceMs === null
          ? infMs
          : Math.round(this.emaInferenceMs * 0.8 + infMs * 0.2);
      this.perfManager.recordCombinedFrame(infMs);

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
          {
            releaseOffset: prefs.gestureReleaseThreshold,
            activationDelayScale: prefs.gestureActivationDelayScale,
            cooldownScale: prefs.gestureCooldownScale,
            enabledGestures: prefs.enabledGestures,
          },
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
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          viewportWidth: this.viewportSize.width,
          viewportHeight: this.viewportSize.height,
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
            this.feedbackBanner = this.interactionEngine.showFeedback(
              'click',
              "Hand detected. You're ready.",
              nowMs,
            );
            playAirSpaceCue('ready', prefs.soundFeedback);
          }
        } else {
          this.consecutiveEmptyFrames += 1;
          if (this.consecutiveEmptyFrames >= LOST_GRACE_FRAMES && this.lifecycle === 'active') {
            this.lifecycle = 'tracking_lost';
            this.interactionEngine.reset();
            this.hoveredTargetId = null;
            this.hoveredTargetLabel = null;
            this.draggingPanelId = null;
            this.feedbackBanner = this.interactionEngine.showFeedback(
              'safety',
              'Hand not detected. Move your hand into the camera view.',
              nowMs,
            );
          }
        }
      }
    } finally {
      this.isInferring = false;
    }
  }

  private tickFrame(nowMs: number): void {
    const dtSec = this.lastTickPerfMs > 0 ? Math.min(0.15, (nowMs - this.lastTickPerfMs) / 1000) : 0;
    this.lastTickPerfMs = nowMs;
    if (dtSec > 0) {
      this.mediaPlayer.tick(dtSec);
    }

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

    this.perfManager.recordRenderFrame(nowMs);

    const cal = this.calibrationManager.getData();
    const pointerEnabled =
      this.lifecycle === 'active' ||
      (this.lifecycle === 'calibrating' && cal.step === 'complete');

    const hasNewVisionData =
      this.handResultSeq !== this.lastProcessedHandSeq ||
      this.faceResultSeq !== this.lastProcessedFaceSeq ||
      !this.lastBaseCursor;

    let baseCursor = this.lastBaseCursor ?? this.cursorController.getInactiveCursor();
    if (hasNewVisionData) {
      this.lastProcessedHandSeq = this.handResultSeq;
      this.lastProcessedFaceSeq = this.faceResultSeq;

      this.latestGesture = this.gestureRecognizer.process(
        this.latestHands,
        prefs.pinchThreshold,
        this.latestDwellProgress,
        false,
        nowMs,
        prefs.preferredHand,
        prefs.confidenceThreshold,
        prefs.mirrored,
        {
          releaseOffset: prefs.gestureReleaseThreshold,
          activationDelayScale: prefs.gestureActivationDelayScale,
          cooldownScale: prefs.gestureCooldownScale,
          enabledGestures: prefs.enabledGestures,
        },
      );

      const activeAction =
        this.latestGesture.gestureName !== 'none'
          ? prefs.gestureMappings[this.latestGesture.gestureName]
          : 'none';

      // Never let ordinary index-finger pointing shrink the cursor into 0.48x center-pulled Precision Mode.
      // Explicit precisionMode toggle in settings remains available for users who want slower damping.
      const precisionFromGesture =
        this.lifecycle === 'active' &&
        activeAction === 'precision_mode_hold' &&
        this.latestGesture.gestureName !== 'pointing' &&
        (this.latestGesture.state === 'ACTIVATED' || this.latestGesture.state === 'HOLDING');

      const effectiveCursorPrefs: AirSpaceUserPreferences = precisionFromGesture
        ? { ...prefs, precisionMode: true }
        : prefs;

      baseCursor = this.cursorController.update({
        enabled: pointerEnabled && prefs.inputMode === 'hands_free',
        hands: this.latestHands,
        headPose: this.latestHeadPose,
        gaze: this.latestGaze,
        calibration: cal,
        preferences: effectiveCursorPrefs,
        viewportWidth: this.viewportSize.width,
        viewportHeight: this.viewportSize.height,
        videoWidth: video.videoWidth,
        videoHeight: video.videoHeight,
        isSelecting:
          this.latestGesture.isPinching &&
          prefs.gestureMappings.pinch === 'click_or_drag',
        dwellProgress: this.latestDwellProgress,
        nowMs,
      });
      this.lastBaseCursor = baseCursor;
    } else if (pointerEnabled && prefs.inputMode === 'hands_free') {
      baseCursor = this.cursorController.interpolate(nowMs, prefs.reducedMotion);
      this.lastBaseCursor = baseCursor;
    }

    const interactionTick = this.interactionEngine.process({
      lifecycle: this.lifecycle,
      cursor: baseCursor,
      gesture: this.latestGesture,
      headPose: this.latestHeadPose,
      facialSignals: this.latestFacialSignals,
      preferences: prefs,
      windowManager: this.windowManager,
      registry: this.interactionRegistry,
      pendingConfirmation: this.pendingConfirmation,
      viewportWidth: this.viewportSize.width,
      viewportHeight: this.viewportSize.height,
      nowMs,
    });

    this.latestHeadNavState = interactionTick.headNavState;
    this.latestTwoHandSession = interactionTick.twoHandSession;
    if (!this.latestTwoHandSession.active) {
      this.twoHandScaleBaseline = null;
    }

    for (const cmd of interactionTick.commands) {
      this.applyCoordinatorCommand(cmd);
    }

    this.interactionMode = interactionTick.interactionMode;
    this.activePriority = interactionTick.activePriority;
    this.latestDwellProgress = interactionTick.dwellProgress;
    this.hoveredTargetId = interactionTick.hoveredTargetId;
    this.hoveredTargetLabel = interactionTick.hoveredTargetLabel;
    this.selectedTargetId = interactionTick.selectedTargetId;
    this.draggingPanelId = interactionTick.draggingPanelId;
    this.activeSliderId = interactionTick.activeSliderId;
    this.scrollState = interactionTick.scrollState;
    this.feedbackBanner = interactionTick.feedbackBanner;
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
    this.lastCursorSnapshot = syncedCursor;

    // Render active PlayCam effect module onto dedicated background effect canvas
    if (this.effectCanvasEl && this.activeEffectId && this.lifecycle === 'active') {
      const eCtx = this.effectCanvasEl.getContext('2d');
      if (eCtx) {
        const visionFrame = this.buildVisionFrame(video.videoWidth, video.videoHeight, nowMs);
        this.effectRenderer.renderFrame({
          ctx: eCtx,
          canvasWidth: this.effectCanvasEl.width,
          canvasHeight: this.effectCanvasEl.height,
          manager: this.effectManager,
          videoElement: video,
          vision: visionFrame,
          mirrored: prefs.mirrored,
          nowMs,
        });
      }
    } else if (this.effectCanvasEl && !this.activeEffectId) {
      this.clearEffectCanvas();
    }

    const landmarkAgeMs =
      this.latestHands.length > 0 && this.lastHandTimestampMs > 0
        ? Math.max(0, Math.round(nowMs - this.lastHandTimestampMs))
        : null;
    const needHighRateFace =
      this.lifecycle === 'calibrating' ||
      this.latestHands.length === 0 ||
      prefs.pointerMode === 'head' ||
      prefs.pointerMode === 'gaze' ||
      prefs.enableHeadNavigation ||
      prefs.enableGazeTracking ||
      prefs.enableFacialSignals;
    const perfMetrics = this.perfManager.getMetrics(needHighRateFace);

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
        interactionMode: this.interactionMode,
        scrollState: this.scrollState,
        activeSliderId: this.activeSliderId,
        feedbackBanner: this.feedbackBanner,
        landmarkAgeMs,
        perfOverlay: prefs.showDeveloperDiagnostics
          ? {
              cameraFps: this.cameraManager.getSnapshot().fps,
              handFps: perfMetrics.handInferenceFps,
              faceFps: perfMetrics.faceInferenceFps,
              renderFps: perfMetrics.renderFps,
              handMs: perfMetrics.handInferenceMs,
              faceMs: perfMetrics.faceInferenceMs,
              emaHandMs: perfMetrics.emaHandInferenceMs,
              pending: this.isInferring ? 1 : 0,
              skips: this.overlappedSkips,
              tier: perfMetrics.perfTier,
              faceEveryN: perfMetrics.faceEveryNFrames,
            }
          : undefined,
      });
    }

    if (interactionTick.dwellConfirmed) {
      playAirSpaceCue('click', prefs.soundFeedback);
    }
    const discreteStateChanged = interactionTick.commands.length > 0 || interactionTick.dwellConfirmed;
    if (discreteStateChanged || nowMs - this.lastUiEmitAtMs >= 85) {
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
    const prefs = this.settings.getPreferences();
    const needHighRateFace =
      this.lifecycle === 'calibrating' ||
      this.latestHands.length === 0 ||
      prefs.pointerMode === 'head' ||
      prefs.pointerMode === 'gaze' ||
      prefs.enableHeadNavigation ||
      prefs.enableGazeTracking ||
      prefs.enableFacialSignals;
    const perfMetrics = this.perfManager.getMetrics(needHighRateFace);
    const landmarkAgeMs =
      this.latestHands.length > 0 && this.lastHandTimestampMs > 0
        ? Math.max(0, Math.round(performance.now() - this.lastHandTimestampMs))
        : null;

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
      processingFps: perfMetrics.handInferenceFps ?? this.processingFps,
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
      handInferenceMs: perfMetrics.handInferenceMs,
      faceInferenceMs: perfMetrics.faceInferenceMs,
      emaHandInferenceMs: perfMetrics.emaHandInferenceMs,
      handInferenceFps: perfMetrics.handInferenceFps,
      faceInferenceFps: perfMetrics.faceInferenceFps,
      renderFps: perfMetrics.renderFps,
      landmarkAgeMs,
      pendingInferences: this.isInferring ? 1 : 0,
      perfTier: perfMetrics.perfTier,
      faceEveryNFrames: perfMetrics.faceEveryNFrames,
    };
  }

  private buildSnapshot(
    cursorOverride?: ReturnType<AirCursorController['resolveVisualState']>,
  ): AirSpaceSnapshot {
    const prefs = this.settings.getPreferences();
    const cal = this.calibrationManager.getData();
    // Never mutate cursor smoothing state inside buildSnapshot(); reuse cached cursor snapshot.
    const cursor =
      cursorOverride ??
      this.lastCursorSnapshot ??
      this.cursorController.resolveVisualState(this.cursorController.getLastSnapshot(), {
        hoveredTargetId: this.hoveredTargetId,
        draggingPanelId: this.draggingPanelId,
        gesture: this.latestGesture,
      });

    return {
      lifecycle: this.lifecycle,
      errorMessage: this.errorMessage,
      camera: this.cameraManager.getSnapshot(),
      tracking: this.buildTrackingConfidence(),
      headPose: this.latestHeadPose,
      headNavState: this.latestHeadNavState,
      facialSignals: this.latestFacialSignals,
      twoHandSession: this.latestTwoHandSession,
      gaze: this.latestGaze,
      hands: this.latestHands,
      faces: this.latestFaces,
      gesture: this.latestGesture,
      cursor,
      calibration: cal,
      panels: this.windowManager.getPanels(),
      preferences: prefs,
      activeSection: this.activeSection,
      sectionHistory: this.sectionHistory,
      activeDeckTab: this.activeDeckTab,
      tabHistory: this.tabHistory,
      navMenuOpen: this.navMenuOpen,
      pendingConfirmation: this.pendingConfirmation,
      activeEffectId: this.activeEffectId,
      activeEffectParams: this.activeEffectParams,
      effectIntensity: this.effectIntensity,
      canvasState: this.canvasState,
      mediaState: this.mediaPlayer.getState(),
      interactionMode: this.interactionMode,
      activePriority: this.activePriority,
      hoveredTargetId: this.hoveredTargetId,
      hoveredTargetLabel: this.hoveredTargetLabel,
      selectedTargetId: this.selectedTargetId,
      draggingPanelId: this.draggingPanelId,
      activeSliderId: this.activeSliderId,
      scrollState: this.scrollState,
      feedbackBanner: this.feedbackBanner,
      registeredTargetCount: this.interactionRegistry.size(),
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  private applyCoordinatorCommand(cmd: CoordinatorCommand): void {
    switch (cmd.type) {
      case 'toggle_controls': {
        this.windowManager.toggleMinimize('panel-controls');
        this.windowManager.focusPanel('panel-controls');
        break;
      }
      case 'toggle_nav_menu': {
        this.navMenuOpen = !this.navMenuOpen;
        playAirSpaceCue('menu', this.settings.getPreferences().soundFeedback);
        break;
      }
      case 'cycle_tab': {
        this.cycleDeckTab(cmd.direction);
        break;
      }
      case 'cycle_section': {
        this.cycleSection(cmd.direction);
        break;
      }
      case 'cycle_mode': {
        this.cycleOperatingMode();
        break;
      }
      case 'head_tilt_action': {
        if (cmd.action === 'toggle_nav_menu') {
          this.navMenuOpen = !this.navMenuOpen;
        } else if (cmd.action === 'toggle_pause') {
          if (this.lifecycle === 'active') this.pause();
          else if (this.lifecycle === 'paused') this.resume();
        } else if (cmd.action === 'toggle_particles') {
          this.toggleCanvasParticles();
        } else if (cmd.action === 'scroll_step') {
          this.cycleSection(1);
        }
        break;
      }
      case 'navigate_back': {
        this.navigateBackSection();
        break;
      }
      case 'adjust_range': {
        const cur = this.settings.getPreferences().movementRange;
        this.updatePreferences({ movementRange: cur + cmd.delta });
        break;
      }
      case 'adjust_effect_intensity': {
        this.setEffectIntensity(this.effectIntensity + cmd.delta);
        break;
      }
      case 'scale_active_or_panel': {
        if (this.activeSection === 'canvas' && this.canvasState.selectedObjectId) {
          const obj = this.canvasState.objects.find(
            (o) => o.id === this.canvasState.selectedObjectId,
          );
          if (obj) {
            if (typeof cmd.scaleRatio === 'number') {
              if (!this.twoHandScaleBaseline || this.twoHandScaleBaseline.objectId !== obj.id) {
                this.twoHandScaleBaseline = { objectId: obj.id, scale: obj.scale };
              }
              const targetScale = this.twoHandScaleBaseline.scale * cmd.scaleRatio;
              const smoothScale = obj.scale + (targetScale - obj.scale) * 0.42;
              this.updateCanvasObject(obj.id, { scale: smoothScale });
            } else {
              this.updateCanvasObject(obj.id, {
                scale: obj.scale + cmd.spreadDelta * 2.2,
              });
            }
          }
        } else {
          this.windowManager.scaleFocusedPanel(
            cmd.spreadDelta * 900,
            cmd.spreadDelta * 620,
          );
        }
        break;
      }
      case 'translate_active_object': {
        if (this.activeSection === 'canvas' && this.canvasState.selectedObjectId) {
          const obj = this.canvasState.objects.find(
            (o) => o.id === this.canvasState.selectedObjectId,
          );
          if (obj) {
            this.updateCanvasObject(obj.id, {
              position: [
                obj.position[0] + cmd.deltaX,
                obj.position[1] + cmd.deltaY,
                obj.position[2],
              ],
            });
          }
        }
        break;
      }
      case 'rotate_active_or_effect': {
        if (this.activeSection === 'canvas' && this.canvasState.selectedObjectId) {
          const obj = this.canvasState.objects.find(
            (o) => o.id === this.canvasState.selectedObjectId,
          );
          if (obj) {
            const rad = (cmd.rotationDeltaDeg * Math.PI) / 180;
            this.updateCanvasObject(obj.id, {
              rotation: [obj.rotation[0], obj.rotation[1] + rad, obj.rotation[2]],
            });
          }
        } else {
          const delta = cmd.rotationDeltaDeg >= 0 ? 0.08 : -0.08;
          this.setEffectIntensity(this.effectIntensity + delta);
        }
        break;
      }
      case 'confirm_target': {
        const target = cmd.targetId ? this.interactionRegistry.get(cmd.targetId) : undefined;
        target?.onActivate?.();
        break;
      }
      case 'request_confirmation': {
        this.pendingConfirmation = cmd.confirmation;
        break;
      }
      case 'emergency_pause': {
        this.emergencyPause();
        break;
      }
    }
  }

  private readEffectParams(effectId: string): Record<string, number | boolean | string> {
    const mod = this.effectManager.registry.get(effectId);
    const out: Record<string, number | boolean | string> = {};
    if (!mod) return out;
    const settings = this.effectManager.getSettings(effectId);
    for (const p of mod.parameters) {
      const val = settings?.[p.key];
      out[p.key] = val !== undefined ? val : p.defaultValue;
    }
    return out;
  }

  private applyEffectIntensityToModule(effectId: string, intensity: number): void {
    const mod = this.effectManager.registry.get(effectId);
    if (!mod) return;
    const firstRange = mod.parameters.find((p) => p.kind === 'range');
    if (firstRange) {
      const scaled = Math.max(
        firstRange.min,
        Math.min(firstRange.max, firstRange.defaultValue * intensity),
      );
      this.effectManager.setParameter(effectId, firstRange.key, scaled);
    }
  }

  private clearEffectCanvas(): void {
    if (!this.effectCanvasEl) return;
    const ctx = this.effectCanvasEl.getContext('2d');
    ctx?.clearRect(0, 0, this.effectCanvasEl.width, this.effectCanvasEl.height);
  }

  private buildVisionFrame(videoWidth: number, videoHeight: number, nowMs: number): VisionFrame {
    return {
      timestampMs: nowMs,
      videoWidth,
      videoHeight,
      hands: this.latestHands.map((h) => ({
        handedness: h.handedness,
        confidence: h.confidence,
        landmarks: h.landmarks,
        worldLandmarks: h.landmarks,
        wrist: h.wrist,
        fingerTips: {
          thumbTip: h.fingerTips.thumbTip,
          indexTip: h.fingerTips.indexTip,
          middleTip: h.fingerTips.middleTip,
          ringTip: h.fingerTips.ringTip,
          pinkyTip: h.fingerTips.pinkyTip,
        },
      })),
      faces: this.latestFaces.map((f) => ({
        landmarks: f.landmarks,
        headOrientation: this.latestHeadPose.available ? this.latestHeadPose.orientation : null,
      })),
      poses: [],
      inferenceMs: this.latestInferenceMs ?? 0,
    };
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
