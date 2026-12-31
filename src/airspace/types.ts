import type {
  CameraDeviceInfo,
  CameraStatus,
  FingerExtensionMap,
  HeadOrientation,
  NormalizedLandmark,
  VisionModelState,
} from '../core/types';

/**
 * Exhaustive application lifecycle states for AirSpace.
 */
export type AirSpaceLifecycleState =
  | 'inactive'
  | 'initializing'
  | 'camera_permission_requested'
  | 'camera_ready'
  | 'loading_models'
  | 'tracking'
  | 'calibrating'
  | 'active'
  | 'paused'
  | 'tracking_lost'
  | 'error'
  | 'exiting';

/**
 * Explicit Coordinate Space Markers
 */
export interface CameraNormalizedPoint {
  readonly space: 'camera';
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CalibratedMovementPoint {
  readonly space: 'calibrated';
  readonly x: number;
  readonly y: number;
}

export interface NormalizedViewportPoint {
  readonly space: 'normalized';
  readonly x: number;
  readonly y: number;
}

export interface ScreenPoint {
  readonly space: 'screen';
  readonly x: number;
  readonly y: number;
}

export interface AirHandFingerTips {
  readonly thumbTip: CameraNormalizedPoint | null;
  readonly indexTip: CameraNormalizedPoint | null;
  readonly middleTip: CameraNormalizedPoint | null;
  readonly ringTip: CameraNormalizedPoint | null;
  readonly pinkyTip: CameraNormalizedPoint | null;
}

export interface AirHandFingerGroups {
  readonly thumb: readonly CameraNormalizedPoint[];
  readonly index: readonly CameraNormalizedPoint[];
  readonly middle: readonly CameraNormalizedPoint[];
  readonly ring: readonly CameraNormalizedPoint[];
  readonly pinky: readonly CameraNormalizedPoint[];
}

export type AirPalmFacing = 'camera' | 'away' | 'side';

export interface AirPalmOrientation {
  readonly normal: { readonly x: number; readonly y: number; readonly z: number };
  readonly facing: AirPalmFacing;
  readonly rollDeg: number;
}

export interface AirHandLandmarkFrame {
  readonly stableId: string;
  readonly handedness: 'Left' | 'Right' | 'Unknown';
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly wrist: CameraNormalizedPoint | null;
  readonly thumbTip: CameraNormalizedPoint | null;
  readonly indexTip: CameraNormalizedPoint | null;
  /** Unsmoothed raw MediaPipe landmark 8 for single-stage low-latency precision cursor tracking. */
  readonly rawIndexTip?: CameraNormalizedPoint | null;
  readonly fingerTips: AirHandFingerTips;
  readonly fingerGroups: AirHandFingerGroups;
  readonly palmCenter: CameraNormalizedPoint | null;
  readonly palmOrientation: AirPalmOrientation;
  readonly fingerExtensions: FingerExtensionMap;
  readonly openness: number;
  readonly pinchRatio: number;
  readonly partiallyOccluded: boolean;
}

export interface AirFaceBoundingBox {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly center: CameraNormalizedPoint;
}

export interface AirFaceLandmarkFrame {
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly boundingBox: AirFaceBoundingBox;
  readonly noseBridge: CameraNormalizedPoint | null;
  readonly leftEyeOuter: CameraNormalizedPoint | null;
  readonly rightEyeOuter: CameraNormalizedPoint | null;
  readonly leftIrisCenter: CameraNormalizedPoint | null;
  readonly rightIrisCenter: CameraNormalizedPoint | null;
  readonly partiallyOccluded: boolean;
}

export type AirHeadDirectionLabel =
  | 'Center'
  | 'Left'
  | 'Right'
  | 'Up'
  | 'Down'
  | 'Up-Left'
  | 'Up-Right'
  | 'Down-Left'
  | 'Down-Right';

export interface AirHeadPose {
  readonly available: boolean;
  readonly source: 'matrix' | 'landmarks' | 'none';
  readonly orientation: HeadOrientation;
  readonly relativeOrientation?: HeadOrientation;
  readonly normalizedX: number;
  readonly normalizedY: number;
  readonly direction: AirHeadDirectionLabel;
  readonly confidence: number;
}

export type AirHeadTiltAction =
  | 'none'
  | 'toggle_nav_menu'
  | 'toggle_pause'
  | 'toggle_particles'
  | 'scroll_step';

export interface AirHeadNavState {
  readonly direction: 'neutral' | 'left' | 'right' | 'tilt_up' | 'tilt_down';
  readonly latched: boolean;
  readonly activationProgress: number;
  readonly relativeYawDeg: number;
  readonly relativePitchDeg: number;
  readonly relativeRollDeg: number;
  readonly cooldownRemainingMs: number;
}

export interface AirFacialSignals {
  readonly facePresent: boolean;
  readonly confidence: number;
  readonly eyeAperture: number;
  readonly leftBlink: boolean;
  readonly rightBlink: boolean;
  readonly blinkDetected: boolean;
  readonly experimental: true;
}

export type AirTwoHandMode = 'auto' | 'scale' | 'translate' | 'rotate';

export interface AirTwoHandSessionState {
  readonly active: boolean;
  readonly mode: 'none' | 'scale' | 'translate' | 'rotate';
  readonly initialSpan: number | null;
  readonly currentSpan: number | null;
  readonly scaleRatio: number;
  readonly midpoint: { readonly x: number; readonly y: number } | null;
  readonly rotationDeltaDeg: number;
  readonly confidence: number;
}

export interface AirGazeEstimate {
  readonly supported: boolean;
  readonly available: boolean;
  readonly confidence: number;
  readonly horizontal: number;
  readonly vertical: number;
  readonly normalizedPoint: NormalizedViewportPoint;
  readonly reason: string | null;
}

export interface AirTrackingAvailability {
  readonly handModelState: VisionModelState;
  readonly faceModelState: VisionModelState;
  readonly handAvailable: boolean;
  readonly faceAvailable: boolean;
  readonly gazeSupported: boolean;
  readonly delegateUsed: 'GPU' | 'CPU' | null;
}

export interface AirTrackingConfidence {
  readonly overall: number;
  readonly hand: number;
  readonly face: number;
  readonly gaze: number;
  readonly handsDetected: number;
  readonly facesDetected: number;
  readonly inferenceMs: number | null;
  readonly emaInferenceMs: number | null;
  readonly processingFps: number | null;
  readonly rejectedOutliers: number;
  readonly overlappedSkips: number;
  readonly trackingLost: boolean;
  readonly lowLightWarning: boolean;
  readonly averageLuma: number | null;
  readonly availability: AirTrackingAvailability;
  readonly handInferenceMs?: number | null;
  readonly faceInferenceMs?: number | null;
  readonly emaHandInferenceMs?: number | null;
  readonly handInferenceFps?: number | null;
  readonly faceInferenceFps?: number | null;
  readonly renderFps?: number | null;
  readonly landmarkAgeMs?: number | null;
  readonly pendingInferences?: number;
  readonly perfTier?: 'high' | 'balanced' | 'lite';
  readonly faceEveryNFrames?: number;
}

export type AirGestureName =
  | 'none'
  | 'pinch'
  | 'open_palm'
  | 'closed_fist'
  | 'pointing'
  | 'two_finger'
  | 'thumb_up'
  | 'two_hand_spread'
  | 'two_hand_pinch_zoom'
  | 'two_hand_swipe'
  | 'two_hand_rotate';

export type AirGestureState =
  | 'IDLE'
  | 'CANDIDATE'
  | 'ACTIVATED'
  | 'HOLDING'
  | 'RELEASED'
  | 'COOLDOWN'
  | 'TRACKING_LOST';

export interface AirGestureMovementInfo {
  readonly deltaX: number;
  readonly deltaY: number;
  readonly velocityNormPerSec: number;
  readonly twoHandSpreadDelta: number;
  readonly twoHandRotationDeltaDeg: number;
  readonly twoHandMidDeltaX?: number;
  readonly twoHandMidDeltaY?: number;
  readonly twoHandSpan?: number | null;
  readonly twoHandInitialSpan?: number | null;
  readonly twoHandMidpointX?: number | null;
  readonly twoHandMidpointY?: number | null;
  readonly holdDurationMs: number;
  readonly pinchClassification: 'none' | 'click' | 'drag';
  readonly scrollDeltaY: number;
  readonly navigationDeltaX: number;
}

export type AirGestureKind =
  | 'neutral'
  | 'pinch_select_start'
  | 'pinch_select_hold'
  | 'pinch_select_end'
  | 'dwell_confirm';

export interface AirGestureEvent {
  readonly gestureName: AirGestureName;
  readonly label: string;
  readonly activeHand: 'Left' | 'Right' | 'Both' | 'None';
  readonly confidence: number;
  readonly state: AirGestureState;
  readonly progress: number;
  readonly activationTimeMs: number | null;
  readonly timestampMs: number;
  readonly releaseSummary: string | null;
  readonly pinchRatio: number;
  readonly isPinching: boolean;
  readonly isTwoHand: boolean;
  readonly movement: AirGestureMovementInfo;
  readonly kind: AirGestureKind;
  readonly dwellProgress: number;
}

export type AirGestureActionId =
  | 'none'
  | 'click_or_drag'
  | 'precision_mode_hold'
  | 'scroll_or_navigate'
  | 'toggle_controls'
  | 'confirm_target'
  | 'grab_workspace_drag'
  | 'adjust_cursor_range_up'
  | 'adjust_cursor_range_down'
  | 'switch_panel_tab'
  | 'cycle_mode'
  | 'pause_toggle';

export type AirGestureMappings = Readonly<Record<Exclude<AirGestureName, 'none'>, AirGestureActionId>>;

export type AirGestureEnabledMap = Readonly<Record<Exclude<AirGestureName, 'none'>, boolean>>;

export type AirOperatingMode = 'precision' | 'navigation' | 'creative';

export type AirCursorAppearance = 'ring' | 'crosshair' | 'dot';

export type AirCameraResolutionPreset = '640x480' | '1280x720' | '1920x1080';

export type AirTutorialStepId =
  | 'intro'
  | 'camera_setup'
  | 'detect_hand_face'
  | 'move_cursor'
  | 'pinch_click'
  | 'drag_object'
  | 'two_finger_scroll'
  | 'navigation'
  | 'two_hand'
  | 'complete';

export type AirPointerSource = 'hand' | 'head' | 'gaze' | 'none';

export type AirCursorVisualState =
  | 'idle'
  | 'moving'
  | 'hovering'
  | 'selecting'
  | 'dragging'
  | 'tracking_lost';

export interface AirCursorDebugInfo {
  readonly rawCameraX: number | null;
  readonly rawCameraY: number | null;
  readonly coverVisualX: number | null;
  readonly coverVisualY: number | null;
  readonly lockedHandId: string | null;
  readonly trackingStatus: string;
  readonly updateHz: number;
  readonly mappingMode: 'affine' | 'bounds' | 'cover_direct' | 'head' | 'gaze' | 'none';
}

export interface AirCursorCoordinates {
  readonly active: boolean;
  readonly source: AirPointerSource;
  readonly visualState: AirCursorVisualState;
  readonly cameraPoint: CameraNormalizedPoint | null;
  readonly calibratedPoint: CalibratedMovementPoint | null;
  readonly normalizedPoint: NormalizedViewportPoint;
  readonly screenPoint: ScreenPoint;
  readonly trail: readonly ScreenPoint[];
  readonly velocityPxPerSec: number;
  readonly dwellProgress: number;
  readonly isSelecting: boolean;
  readonly precisionMode: boolean;
  readonly preferredHandUsed: 'Left' | 'Right' | 'Unknown' | null;
  readonly validatingReacquire?: boolean;
  readonly debug?: AirCursorDebugInfo;
}

export type AirInteractionEventKind =
  | 'hover_enter'
  | 'hover_move'
  | 'hover_exit'
  | 'select_start'
  | 'select_confirm'
  | 'double_click'
  | 'drag_start'
  | 'drag_move'
  | 'drag_end'
  | 'slider_change'
  | 'scroll'
  | 'navigation'
  | 'gesture_action'
  | 'confirmation_requested'
  | 'confirmation_accepted'
  | 'confirmation_cancelled'
  | 'emergency_pause';

export type AirInputMode = 'hands_free' | 'conventional';

export type AirInteractionMode =
  | 'idle'
  | 'hovering'
  | 'selecting'
  | 'dragging'
  | 'scrolling'
  | 'navigating'
  | 'slider_adjust'
  | 'locked'
  | 'paused';

/** Lower number = higher priority inside central coordinator */
export type AirInteractionPriority = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const INTERACTION_PRIORITY = {
  EMERGENCY_PAUSE: 1 as AirInteractionPriority,
  ACTIVE_DRAG: 2 as AirInteractionPriority,
  PINCH_SELECTION: 3 as AirInteractionPriority,
  TWO_HAND_MANIPULATION: 4 as AirInteractionPriority,
  SCROLLING: 5 as AirInteractionPriority,
  NAVIGATION: 6 as AirInteractionPriority,
  CURSOR_MOVE: 7 as AirInteractionPriority,
} as const;

export type AirTargetElementType =
  | 'button'
  | 'tab'
  | 'menu_item'
  | 'slider'
  | 'panel_handle'
  | 'toggle'
  | 'link'
  | 'effect_card'
  | 'destructive_button';

export interface AirTargetRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AirSliderTargetConfig {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly unit?: string;
}

export interface AirInteractionTarget {
  readonly id: string;
  readonly label: string;
  readonly type: AirTargetElementType;
  readonly rect: AirTargetRect;
  readonly enabled: boolean;
  readonly priority: number;
  readonly panelId?: string | null;
  readonly panelZIndex?: number;
  readonly scrollContainerId?: string | null;
  readonly destructive?: boolean;
  readonly destructiveDescription?: string;
  readonly sliderConfig?: AirSliderTargetConfig;
  readonly onActivate?: () => void;
  readonly onDoubleActivate?: () => void;
  readonly onSliderChange?: (nextValue: number) => void;
}

export interface AirPendingConfirmation {
  readonly id: string;
  readonly targetId: string;
  readonly label: string;
  readonly description: string;
  readonly requestedAtMs: number;
}

export interface AirScrollState {
  readonly active: boolean;
  readonly direction: 'up' | 'down' | 'none';
  readonly velocityPxPerSec: number;
  readonly containerId: string | null;
}

export type AirFeedbackKind =
  | 'click'
  | 'double_click'
  | 'drag'
  | 'drop'
  | 'scroll'
  | 'nav'
  | 'effect'
  | 'slider'
  | 'safety';

export interface AirFeedbackBanner {
  readonly id: string;
  readonly kind: AirFeedbackKind;
  readonly text: string;
  readonly timestampMs: number;
}

export interface AirInteractionEvent {
  readonly id: string;
  readonly kind: AirInteractionEventKind;
  readonly targetId: string | null;
  readonly targetLabel: string | null;
  readonly screenPoint: ScreenPoint;
  readonly triggerMethod: 'pinch' | 'dwell' | 'pointer' | 'gesture' | 'head' | 'keyboard';
  readonly timestampMs: number;
  readonly detail?: string;
}

export interface AirCalibrationBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export type AirCalibrationTargetId =
  | 'center'
  | 'top_left'
  | 'top_right'
  | 'bottom_right'
  | 'bottom_left';

export type AirCalibrationStep = AirCalibrationTargetId | 'complete' | 'failed';

export interface AirCalibrationTargetSample {
  readonly id: AirCalibrationTargetId;
  readonly label: string;
  readonly screenNormX: number;
  readonly screenNormY: number;
  readonly capturedVisualX: number | null;
  readonly capturedVisualY: number | null;
  readonly sampleCount: number;
  readonly confidence: number;
  readonly completed: boolean;
}

export interface AirAffineTransform {
  /** screenNormX = a * visualX + b * visualY + tx */
  readonly a: number;
  readonly b: number;
  readonly tx: number;
  /** screenNormY = c * visualX + d * visualY + ty */
  readonly c: number;
  readonly d: number;
  readonly ty: number;
}

export interface AirCalibrationData {
  readonly completed: boolean;
  readonly step: AirCalibrationStep;
  readonly sampleCount: number;
  readonly activeTargetProgress: number;
  readonly trackingReadyForSample: boolean;
  readonly targets: Readonly<Record<AirCalibrationTargetId, AirCalibrationTargetSample>>;
  readonly neutralHandPoint: CameraNormalizedPoint;
  readonly neutralHeadPose: HeadOrientation;
  readonly neutralGazeOffset: { readonly horizontal: number; readonly vertical: number };
  readonly reachBounds: AirCalibrationBounds;
  readonly affineTransform?: AirAffineTransform | null;
  readonly calibratedWithMirrored?: boolean;
  readonly baselinePinchRatio: number;
  readonly errorReason: string | null;
  readonly calibratedAtMs: number | null;
}

export type AirPanelKind = 'monitor' | 'controls' | 'diagnostics' | 'navigation';

export interface AirPanelBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AirWorkspacePanel {
  readonly id: string;
  readonly kind: AirPanelKind;
  readonly title: string;
  readonly subtitle: string;
  readonly bounds: AirPanelBounds;
  readonly zIndex: number;
  readonly focused: boolean;
  readonly minimized: boolean;
  readonly visible: boolean;
  readonly selected: boolean;
  readonly locked: boolean;
  readonly accent: 'terracotta' | 'chartreuse' | 'sage';
}

export type AirWorkspaceSection =
  | 'command'
  | 'canvas'
  | 'media'
  | 'effects'
  | 'settings';

export type AirCanvasObjectKind =
  | 'monolith'
  | 'orbital'
  | 'prism'
  | 'beacon'
  | 'helix';

export interface AirCanvasObject {
  readonly id: string;
  readonly name: string;
  readonly kind: AirCanvasObjectKind;
  readonly color: string;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: number;
}

export interface AirCreativeCanvasState {
  readonly objects: readonly AirCanvasObject[];
  readonly selectedObjectId: string | null;
  readonly particleTrailsEnabled: boolean;
  readonly trailBurstCount: number;
}

export interface AirMediaTrackInfo {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly durationSec: number;
  readonly baseFreqHz: number;
  readonly accent: string;
}

export interface AirMediaState {
  readonly tracks: readonly AirMediaTrackInfo[];
  readonly currentTrackIndex: number;
  readonly isPlaying: boolean;
  readonly volume: number;
  readonly progressSec: number;
  readonly durationSec: number;
}

export interface AirSpaceUserPreferences {
  readonly schemaVersion: number;
  readonly operatingMode: AirOperatingMode;
  readonly inputMode: AirInputMode;
  readonly interactionLocked: boolean;
  readonly enableHeadNavigation: boolean;
  readonly headNavThresholdDeg: number;
  readonly headNavDeadZoneDeg: number;
  readonly headNavDelayMs: number;
  readonly headNavCooldownMs: number;
  readonly headTiltAction: AirHeadTiltAction;
  readonly enableFacialSignals: boolean;
  readonly enableBlinkSelect: boolean;
  readonly twoHandMode: AirTwoHandMode;
  readonly scrollSensitivity: number;
  readonly gestureSensitivity: number;
  readonly gestureActivationDelayScale: number;
  readonly gestureReleaseThreshold: number;
  readonly gestureCooldownScale: number;
  readonly enabledGestures: AirGestureEnabledMap;
  readonly pointerMode: 'auto' | 'hand' | 'head' | 'gaze';
  readonly preferredHand: 'auto' | 'Right' | 'Left';
  readonly mirrored: boolean;
  readonly cameraPreviewEnabled: boolean;
  readonly cameraResolutionPreset: AirCameraResolutionPreset;
  readonly confidenceThreshold: number;
  readonly cursorSmoothing: number;
  readonly cursorSpeed: number;
  readonly cursorAppearance: AirCursorAppearance;
  readonly deadZone: number;
  readonly handSensitivity: number;
  readonly cursorAcceleration: number;
  readonly movementRange: number;
  readonly precisionMode: boolean;
  readonly cursorSize: number;
  readonly showCursorTrail: boolean;
  readonly headSensitivity: number;
  readonly gazeSensitivity: number;
  readonly gazeDwellDurationMs: number;
  readonly dwellDurationMs: number;
  readonly pinchThreshold: number;
  readonly showTrackingOverlay: boolean;
  readonly showFaceMesh: boolean;
  readonly showHeadAxes: boolean;
  readonly showTrackingIndicators: boolean;
  readonly motionIntensity: number;
  readonly reducedMotion: boolean;
  readonly enableGazeTracking: boolean;
  readonly enableDwellSelect: boolean;
  readonly lowLightCompensation: boolean;
  readonly soundFeedback: boolean;
  readonly showDeveloperDiagnostics: boolean;
  readonly cursorTestMode?: boolean;
  readonly inferenceIntervalMs: number;
  readonly tutorialCompleted: boolean;
  readonly tutorialDismissed: boolean;
  readonly gestureMappings: AirGestureMappings;
}

export interface AirCameraSnapshot {
  readonly status: CameraStatus;
  readonly ready: boolean;
  readonly width: number;
  readonly height: number;
  readonly fps: number | null;
  readonly activeDeviceId: string | null;
  readonly availableDevices: readonly CameraDeviceInfo[];
  readonly errorMessage: string | null;
}

export type AirDeckTab = 'targets' | 'effects' | 'cursor' | 'gestures' | 'settings';

export interface AirSpaceSnapshot {
  readonly lifecycle: AirSpaceLifecycleState;
  readonly errorMessage: string | null;
  readonly camera: AirCameraSnapshot;
  readonly tracking: AirTrackingConfidence;
  readonly headPose: AirHeadPose;
  readonly headNavState: AirHeadNavState;
  readonly facialSignals: AirFacialSignals;
  readonly twoHandSession: AirTwoHandSessionState;
  readonly gaze: AirGazeEstimate;
  readonly hands: readonly AirHandLandmarkFrame[];
  readonly faces: readonly AirFaceLandmarkFrame[];
  readonly gesture: AirGestureEvent;
  readonly cursor: AirCursorCoordinates;
  readonly calibration: AirCalibrationData;
  readonly panels: readonly AirWorkspacePanel[];
  readonly preferences: AirSpaceUserPreferences;
  readonly activeSection: AirWorkspaceSection;
  readonly sectionHistory: readonly AirWorkspaceSection[];
  readonly activeDeckTab: AirDeckTab;
  readonly tabHistory: readonly AirDeckTab[];
  readonly navMenuOpen: boolean;
  readonly pendingConfirmation: AirPendingConfirmation | null;
  readonly activeEffectId: string | null;
  readonly activeEffectParams: Readonly<Record<string, number | boolean | string>>;
  readonly effectIntensity: number;
  readonly canvasState: AirCreativeCanvasState;
  readonly mediaState: AirMediaState;
  readonly interactionMode: AirInteractionMode;
  readonly activePriority: AirInteractionPriority;
  readonly hoveredTargetId: string | null;
  readonly hoveredTargetLabel: string | null;
  readonly selectedTargetId: string | null;
  readonly draggingPanelId: string | null;
  readonly activeSliderId: string | null;
  readonly scrollState: AirScrollState;
  readonly feedbackBanner: AirFeedbackBanner | null;
  readonly registeredTargetCount: number;
  readonly recentInteractions: readonly AirInteractionEvent[];
  readonly interactionCount: number;
}
