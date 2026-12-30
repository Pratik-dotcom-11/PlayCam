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
 * 1. CameraNormalizedPoint: Raw [0..1] top-left space straight from MediaPipe sensor output.
 * 2. CalibratedMovementPoint: Mirror-corrected & reach-normalized [0..1] calibrated hand space.
 * 3. NormalizedViewportPoint: Sensitivity/dead-zone/acceleration-adjusted [0..1] screen ratio.
 * 4. ScreenPoint: Physical CSS/canvas pixel space [0..width-1, 0..height-1].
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
  /** Persistent cross-frame identity key (e.g. 'Left-1', 'Right-1') */
  readonly stableId: string;
  readonly handedness: 'Left' | 'Right' | 'Unknown';
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly wrist: CameraNormalizedPoint | null;
  readonly thumbTip: CameraNormalizedPoint | null;
  readonly indexTip: CameraNormalizedPoint | null;
  readonly fingerTips: AirHandFingerTips;
  readonly fingerGroups: AirHandFingerGroups;
  readonly palmCenter: CameraNormalizedPoint | null;
  readonly palmOrientation: AirPalmOrientation;
  readonly fingerExtensions: FingerExtensionMap;
  /** Normalized hand openness 0.0 (closed fist) to 1.0 (fully spread) */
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
  /** Normalized centered steering vector in [-1..1] for horizontal yaw & vertical pitch */
  readonly normalizedX: number;
  readonly normalizedY: number;
  readonly direction: AirHeadDirectionLabel;
  readonly confidence: number;
}

/**
 * Optional approximate iris gaze estimation from MediaPipe iris landmarks + eyeLook blendshapes.
 * Distinct from head-direction tracking and never mislabeled as clinical eye tracking.
 */
export interface AirGazeEstimate {
  readonly supported: boolean;
  readonly available: boolean;
  readonly confidence: number;
  /** Centered eye-gaze offset [-1..1] relative to eye aperture */
  readonly horizontal: number;
  readonly vertical: number;
  /** Calibrated normalized screen estimate [0..1] */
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
}

export type AirGestureKind =
  | 'neutral'
  | 'pinch_select_start'
  | 'pinch_select_hold'
  | 'pinch_select_end'
  | 'dwell_confirm';

export interface AirGestureEvent {
  readonly kind: AirGestureKind;
  readonly confidence: number;
  readonly pinchRatio: number;
  readonly isPinching: boolean;
  readonly dwellProgress: number;
  readonly timestampMs: number;
}

export type AirPointerSource = 'hand' | 'head' | 'gaze' | 'none';

export type AirCursorVisualState =
  | 'idle'
  | 'moving'
  | 'hovering'
  | 'selecting'
  | 'dragging'
  | 'tracking_lost';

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
}

export type AirInteractionEventKind =
  | 'hover_enter'
  | 'hover_move'
  | 'hover_exit'
  | 'select_start'
  | 'select_confirm'
  | 'drag_start'
  | 'drag_move'
  | 'drag_end';

export interface AirInteractionEvent {
  readonly id: string;
  readonly kind: AirInteractionEventKind;
  readonly targetId: string | null;
  readonly targetLabel: string | null;
  readonly screenPoint: ScreenPoint;
  readonly triggerMethod: 'pinch' | 'dwell' | 'pointer';
  readonly timestampMs: number;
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
  readonly accent: 'terracotta' | 'chartreuse' | 'sage';
}

export interface AirSpaceUserPreferences {
  readonly pointerMode: 'auto' | 'hand' | 'head' | 'gaze';
  readonly preferredHand: 'auto' | 'Right' | 'Left';
  readonly mirrored: boolean;
  readonly confidenceThreshold: number;
  readonly cursorSmoothing: number;
  readonly deadZone: number;
  readonly handSensitivity: number;
  readonly cursorAcceleration: number;
  readonly movementRange: number;
  readonly precisionMode: boolean;
  readonly cursorSize: number;
  readonly showCursorTrail: boolean;
  readonly headSensitivity: number;
  readonly gazeSensitivity: number;
  readonly dwellDurationMs: number;
  readonly pinchThreshold: number;
  readonly showTrackingOverlay: boolean;
  readonly showFaceMesh: boolean;
  readonly showHeadAxes: boolean;
  readonly enableGazeTracking: boolean;
  readonly enableDwellSelect: boolean;
  readonly lowLightCompensation: boolean;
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

export interface AirSpaceSnapshot {
  readonly lifecycle: AirSpaceLifecycleState;
  readonly errorMessage: string | null;
  readonly camera: AirCameraSnapshot;
  readonly tracking: AirTrackingConfidence;
  readonly headPose: AirHeadPose;
  readonly gaze: AirGazeEstimate;
  readonly hands: readonly AirHandLandmarkFrame[];
  readonly faces: readonly AirFaceLandmarkFrame[];
  readonly gesture: AirGestureEvent;
  readonly cursor: AirCursorCoordinates;
  readonly calibration: AirCalibrationData;
  readonly panels: readonly AirWorkspacePanel[];
  readonly preferences: AirSpaceUserPreferences;
  readonly hoveredTargetId: string | null;
  readonly draggingPanelId: string | null;
  readonly recentInteractions: readonly AirInteractionEvent[];
  readonly interactionCount: number;
}
