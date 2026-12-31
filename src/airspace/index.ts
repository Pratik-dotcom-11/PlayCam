export { AirCalibrationManager, selectPreferredHand } from './AirCalibrationManager';
export { AirCameraManager } from './AirCameraManager';
export { AirCursorController } from './AirCursorController';
export {
  IndexFingertipTracker,
  extractRawIndexFingertip,
  type IndexFingertipSample,
} from './AirIndexFingerTracker';
export { AirFaceTracker } from './AirFaceTracker';
export {
  AirGestureRecognizer,
  type AirGestureRecognizerOptions,
} from './AirGestureRecognizer';
export { AirHandTracker } from './AirHandTracker';
export {
  AirInteractionEngine,
  type AirInteractionTickResult,
  type CoordinatorCommand,
} from './AirInteractionEngine';
export {
  AirInteractionRegistry,
  type ScrollableContainerEntry,
} from './AirInteractionRegistry';
export { AirSpaceController } from './AirSpaceController';
export { AirSpaceRenderer } from './AirSpaceRenderer';
export {
  AIRSPACE_PREFS_SCHEMA_VERSION,
  AirSpaceSettings,
  CALIBRATION_TARGET_ORDER,
  CAMERA_RESOLUTION_PRESETS,
  DEFAULT_AIRSPACE_PREFERENCES,
  DEFAULT_CALIBRATION_DATA,
  DEFAULT_ENABLED_GESTURES,
  DEFAULT_GESTURE_MAPPINGS,
  GESTURE_ACTION_LABELS,
  GESTURE_INSTRUCTIONS,
  GESTURE_LABELS,
  OPERATING_MODE_PROFILES,
  createDefaultCalibrationTargets,
  sanitizeAirSpacePreferences,
  validateGestureMappingChange,
  type AirGestureInstructionItem,
  type AirOperatingModeProfile,
} from './AirSpaceSettings';
export {
  AirPerformanceManager,
  type AirPerfTier,
  type AirPerformanceMetrics,
} from './AirPerformanceManager';
export {
  AirHandStabilityFilter,
  OneEuroScalar,
  VideoLumaMonitor,
} from './AirTrackingStability';
export {
  AIR_TUTORIAL_STEPS,
  INITIAL_TUTORIAL_PROGRESS,
  evaluateTutorialStepProgress,
  type AirTutorialLiveProgress,
  type AirTutorialSignalInput,
  type AirTutorialStepMeta,
} from './AirTutorialLogic';
export { playAirSpaceCue, type AirSoundCue } from './AirSoundFeedback';
export { AirWindowManager } from './AirWindowManager';
export { PLAYCAM_AMBIENT_TRACKS, PlayCamMediaPlayer } from './PlayCamMediaPlayer';
export {
  applyAffineTransform,
  calibratedToNormalizedViewport,
  cameraPointToOverlayPixel,
  cameraToCalibratedMovement,
  cameraToCoverVisual,
  cameraToMirroredVisual,
  cameraToNormalizedViewport,
  clamp01,
  createCameraPoint,
  mapCameraPointToViewport,
  mirroredVisualToCalibrated,
  normalizedViewportToScreen,
  screenToInteractionPoint,
  solveAffineTransform,
  type UnifiedMapOptions,
  type UnifiedMapResult,
} from './coordinates';
export { INTERACTION_PRIORITY } from './types';
export type {
  AirAffineTransform,
  AirCalibrationBounds,
  AirCalibrationData,
  AirCalibrationStep,
  AirCalibrationTargetId,
  AirCalibrationTargetSample,
  AirCameraResolutionPreset,
  AirCameraSnapshot,
  AirCanvasObject,
  AirCanvasObjectKind,
  AirCreativeCanvasState,
  AirCursorAppearance,
  AirCursorCoordinates,
  AirCursorDebugInfo,
  AirCursorVisualState,
  AirDeckTab,
  AirFaceBoundingBox,
  AirFaceLandmarkFrame,
  AirFacialSignals,
  AirFeedbackBanner,
  AirFeedbackKind,
  AirGazeEstimate,
  AirGestureActionId,
  AirGestureEnabledMap,
  AirGestureEvent,
  AirGestureKind,
  AirGestureMappings,
  AirGestureMovementInfo,
  AirGestureName,
  AirGestureState,
  AirHandFingerGroups,
  AirHandFingerTips,
  AirHandLandmarkFrame,
  AirHeadDirectionLabel,
  AirHeadNavState,
  AirHeadPose,
  AirHeadTiltAction,
  AirInputMode,
  AirInteractionEvent,
  AirInteractionEventKind,
  AirInteractionMode,
  AirInteractionPriority,
  AirInteractionTarget,
  AirMediaState,
  AirMediaTrackInfo,
  AirOperatingMode,
  AirPalmFacing,
  AirPalmOrientation,
  AirPanelBounds,
  AirPanelKind,
  AirPendingConfirmation,
  AirPointerSource,
  AirScrollState,
  AirSliderTargetConfig,
  AirSpaceLifecycleState,
  AirSpaceSnapshot,
  AirSpaceUserPreferences,
  AirTargetElementType,
  AirTargetRect,
  AirTrackingAvailability,
  AirTrackingConfidence,
  AirTutorialStepId,
  AirTwoHandMode,
  AirTwoHandSessionState,
  AirWorkspacePanel,
  AirWorkspaceSection,
  CalibratedMovementPoint,
  CameraNormalizedPoint,
  NormalizedViewportPoint,
  ScreenPoint,
} from './types';
