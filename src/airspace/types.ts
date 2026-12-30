import type {
  CameraDeviceInfo,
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
 * 2. NormalizedViewportPoint: Mirrored & calibrated [0..1] ergonomic workspace space.
 * 3. ScreenPoint: Physical CSS/canvas pixel space [0..width, 0..height].
 */
export interface CameraNormalizedPoint {
  readonly space: 'camera';
  readonly x: number;
  readonly y: number;
  readonly z: number;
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

export interface AirHandLandmarkFrame {
  readonly handedness: 'Left' | 'Right' | 'Unknown';
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly wrist: CameraNormalizedPoint | null;
  readonly thumbTip: CameraNormalizedPoint | null;
  readonly indexTip: CameraNormalizedPoint | null;
  readonly palmCenter: CameraNormalizedPoint | null;
  readonly pinchRatio: number;
}

export interface AirFaceLandmarkFrame {
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly noseBridge: CameraNormalizedPoint | null;
  readonly leftEyeOuter: CameraNormalizedPoint | null;
  readonly rightEyeOuter: CameraNormalizedPoint | null;
}

export interface AirHeadPose {
  readonly available: boolean;
  readonly orientation: HeadOrientation;
  /** Normalized centered steering vector in [-1..1] for horizontal yaw & vertical pitch */
  readonly normalizedX: number;
  readonly normalizedY: number;
}

export interface AirTrackingAvailability {
  readonly handModelState: VisionModelState;
  readonly faceModelState: VisionModelState;
  readonly handAvailable: boolean;
  readonly faceAvailable: boolean;
  readonly delegateUsed: 'GPU' | 'CPU' | null;
}

export interface AirTrackingConfidence {
  readonly overall: number;
  readonly hand: number;
  readonly face: number;
  readonly handsDetected: number;
  readonly facesDetected: number;
  readonly inferenceMs: number | null;
  readonly trackingLost: boolean;
  readonly availability: AirTrackingAvailability;
}

/**
 * Phase 1 basic spatial interaction gestures only (advanced multi-gesture combos deferred).
 */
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

export type AirPointerSource = 'hand' | 'head' | 'none';

export interface AirCursorCoordinates {
  readonly active: boolean;
  readonly source: AirPointerSource;
  readonly cameraPoint: CameraNormalizedPoint | null;
  readonly normalizedPoint: NormalizedViewportPoint;
  readonly screenPoint: ScreenPoint;
  readonly velocityPxPerSec: number;
  readonly dwellProgress: number;
  readonly isSelecting: boolean;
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

export type AirCalibrationStep =
  | 'neutral_center'
  | 'reach_bounds'
  | 'select_check'
  | 'complete';

export interface AirCalibrationData {
  readonly completed: boolean;
  readonly step: AirCalibrationStep;
  readonly sampleCount: number;
  readonly neutralHandPoint: CameraNormalizedPoint;
  readonly neutralHeadPose: HeadOrientation;
  readonly reachBounds: AirCalibrationBounds;
  readonly baselinePinchRatio: number;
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
  readonly pointerMode: 'auto' | 'hand' | 'head';
  readonly mirrored: boolean;
  readonly cursorSmoothing: number;
  readonly handSensitivity: number;
  readonly headSensitivity: number;
  readonly dwellDurationMs: number;
  readonly pinchThreshold: number;
  readonly showTrackingOverlay: boolean;
  readonly showHeadAxes: boolean;
  readonly enableDwellSelect: boolean;
}

export interface AirCameraSnapshot {
  readonly ready: boolean;
  readonly width: number;
  readonly height: number;
  readonly fps: number | null;
  readonly activeDeviceId: string | null;
  readonly availableDevices: readonly CameraDeviceInfo[];
}

export interface AirSpaceSnapshot {
  readonly lifecycle: AirSpaceLifecycleState;
  readonly errorMessage: string | null;
  readonly camera: AirCameraSnapshot;
  readonly tracking: AirTrackingConfidence;
  readonly headPose: AirHeadPose;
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
