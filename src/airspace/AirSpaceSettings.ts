import type {
  AirCalibrationData,
  AirCalibrationTargetId,
  AirCalibrationTargetSample,
  AirCameraResolutionPreset,
  AirCursorAppearance,
  AirGestureActionId,
  AirGestureEnabledMap,
  AirGestureMappings,
  AirGestureName,
  AirHeadTiltAction,
  AirInputMode,
  AirOperatingMode,
  AirSpaceUserPreferences,
  AirTwoHandMode,
} from './types';

export const AIRSPACE_PREFS_SCHEMA_VERSION = 8;
const PREFS_STORAGE_KEY = 'playcam_airspace_prefs_v8';
const LEGACY_PREFS_STORAGE_KEY = 'playcam_airspace_prefs_v4';
const CALIBRATION_STORAGE_KEY = 'playcam_airspace_calibration_v3';

export const CALIBRATION_TARGET_ORDER: readonly AirCalibrationTargetId[] = [
  'center',
  'top_left',
  'top_right',
  'bottom_right',
  'bottom_left',
];

export const CAMERA_RESOLUTION_PRESETS: Readonly<
  Record<AirCameraResolutionPreset, { readonly width: number; readonly height: number; readonly label: string }>
> = {
  '640x480': { width: 640, height: 480, label: '640 × 480 (Fast)' },
  '1280x720': { width: 1280, height: 720, label: '1280 × 720 (HD)' },
  '1920x1080': { width: 1920, height: 1080, label: '1920 × 1080 (Full HD)' },
};

export interface AirOperatingModeProfile {
  readonly id: AirOperatingMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly purpose: string;
  readonly interactions: readonly string[];
  readonly defaults: Partial<AirSpaceUserPreferences>;
}

export const OPERATING_MODE_PROFILES: Readonly<Record<AirOperatingMode, AirOperatingModeProfile>> = {
  precision: {
    id: 'precision',
    label: 'Precision',
    shortLabel: 'Precision',
    purpose: 'Cursor, click, and drag',
    interactions: [
      'Point index finger to move cursor',
      'Quick pinch to click',
      'Pinch and hold to drag',
    ],
    defaults: {
      cursorSmoothing: 0.42,
      handSensitivity: 0.92,
      cursorSpeed: 0.92,
      deadZone: 0.006,
      enableHeadNavigation: false,
      twoHandMode: 'auto',
      precisionMode: false,
    },
  },
  navigation: {
    id: 'navigation',
    label: 'Navigation',
    shortLabel: 'Navigation',
    purpose: 'Scrolling, browsing, and switching',
    interactions: [
      'Open palm opens Quick Menu',
      'Two fingers scroll up or down',
      'Head left or right switches sections',
    ],
    defaults: {
      cursorSmoothing: 0.38,
      handSensitivity: 1.0,
      cursorSpeed: 1.0,
      deadZone: 0.004,
      enableHeadNavigation: true,
      scrollSensitivity: 1.15,
      twoHandMode: 'auto',
      precisionMode: false,
    },
  },
  creative: {
    id: 'creative',
    label: 'Creative',
    shortLabel: 'Creative',
    purpose: 'Objects, effects, and workspace',
    interactions: [
      'Pinch to select objects',
      'Pinch and hold to move',
      'Two hands resize or rotate',
    ],
    defaults: {
      cursorSmoothing: 0.34,
      handSensitivity: 1.15,
      cursorSpeed: 1.15,
      deadZone: 0.003,
      enableHeadNavigation: false,
      twoHandMode: 'auto',
      precisionMode: false,
    },
  },
};

export const DEFAULT_ENABLED_GESTURES: AirGestureEnabledMap = {
  pinch: true,
  open_palm: true,
  closed_fist: true,
  pointing: true,
  two_finger: true,
  thumb_up: true,
  two_hand_spread: true,
  two_hand_pinch_zoom: true,
  two_hand_swipe: true,
  two_hand_rotate: true,
};

export const DEFAULT_GESTURE_MAPPINGS: AirGestureMappings = {
  pinch: 'click_or_drag',
  open_palm: 'toggle_controls',
  closed_fist: 'grab_workspace_drag',
  pointing: 'precision_mode_hold',
  two_finger: 'scroll_or_navigate',
  thumb_up: 'confirm_target',
  two_hand_spread: 'adjust_cursor_range_up',
  two_hand_pinch_zoom: 'adjust_cursor_range_down',
  two_hand_swipe: 'switch_panel_tab',
  two_hand_rotate: 'none',
};

export interface AirGestureInstructionItem {
  readonly gesture: Exclude<AirGestureName, 'none'>;
  readonly howTo: string;
  readonly defaultUse: string;
  readonly recommendedMode: AirOperatingMode | 'all';
  readonly tutorialStepId?: 'pinch_click' | 'drag_object' | 'two_finger_scroll' | 'navigation' | 'two_hand';
}

export const GESTURE_INSTRUCTIONS: readonly AirGestureInstructionItem[] = [
  {
    gesture: 'pinch',
    howTo: 'Touch thumb tip and index fingertip gently together.',
    defaultUse: 'Short pinch clicks. Hold ≥ 260 ms to drag panels, sliders, or objects.',
    recommendedMode: 'all',
    tutorialStepId: 'pinch_click',
  },
  {
    gesture: 'open_palm',
    howTo: 'Face your open hand toward the camera with all five fingers relaxed and visible.',
    defaultUse: 'Hold briefly to open or close the AirSpace navigation menu.',
    recommendedMode: 'navigation',
    tutorialStepId: 'navigation',
  },
  {
    gesture: 'two_finger',
    howTo: 'Extend index and middle fingers together (peace sign) and move up or down.',
    defaultUse: 'Smooth scrolling inside panels; swipe sideways to cycle deck tabs.',
    recommendedMode: 'navigation',
    tutorialStepId: 'two_finger_scroll',
  },
  {
    gesture: 'pointing',
    howTo: 'Extend only your index finger while keeping other fingers curled.',
    defaultUse: 'Hold for slower, tremor-damped precision cursor movement.',
    recommendedMode: 'precision',
  },
  {
    gesture: 'closed_fist',
    howTo: 'Curl all four fingers into a relaxed fist (keep thumb tucked to the side).',
    defaultUse: 'Grab and drag the active unlocked workspace panel.',
    recommendedMode: 'creative',
    tutorialStepId: 'drag_object',
  },
  {
    gesture: 'thumb_up',
    howTo: 'Curl fingers and point your thumb straight upward above your knuckles.',
    defaultUse: 'Confirm the active selection or trigger a mapped shortcut (e.g. Cycle Mode).',
    recommendedMode: 'all',
  },
  {
    gesture: 'two_hand_spread',
    howTo: 'Hold both open hands in view and slowly move them farther apart.',
    defaultUse: 'Scale up the selected 3D object or expand the focused panel.',
    recommendedMode: 'creative',
    tutorialStepId: 'two_hand',
  },
  {
    gesture: 'two_hand_pinch_zoom',
    howTo: 'Hold both open hands in view and move them closer together.',
    defaultUse: 'Shrink the selected 3D object or tighten the focused panel.',
    recommendedMode: 'creative',
    tutorialStepId: 'two_hand',
  },
  {
    gesture: 'two_hand_swipe',
    howTo: 'Keep both hands spaced evenly and glide them left, right, up, or down.',
    defaultUse: 'Translate the selected 3D object across the Creative Canvas.',
    recommendedMode: 'creative',
    tutorialStepId: 'two_hand',
  },
  {
    gesture: 'two_hand_rotate',
    howTo: 'Tilt the line between your two hands like turning a steering wheel.',
    defaultUse: 'Rotate supported 3D objects in Creative Canvas.',
    recommendedMode: 'creative',
    tutorialStepId: 'two_hand',
  },
];

export const GESTURE_ACTION_LABELS: Readonly<Record<AirGestureActionId, string>> = {
  none: 'Unassigned',
  click_or_drag: 'Click / Drag Target',
  precision_mode_hold: 'Hold Precision Mode',
  scroll_or_navigate: 'Scroll / Navigate',
  toggle_controls: 'Toggle Navigation Menu',
  confirm_target: 'Confirm Action',
  grab_workspace_drag: 'Grab & Drag Panel',
  adjust_cursor_range_up: 'Expand / Scale Up',
  adjust_cursor_range_down: 'Tighten / Scale Down',
  switch_panel_tab: 'Switch Tab / Move',
  cycle_mode: 'Cycle Interaction Mode',
  pause_toggle: 'Pause / Resume',
};

export const GESTURE_LABELS: Readonly<Record<AirGestureName, string>> = {
  none: 'Neutral',
  pinch: 'Pinch',
  open_palm: 'Open Palm',
  closed_fist: 'Closed Fist',
  pointing: 'Pointing',
  two_finger: 'Two-Finger Scroll',
  thumb_up: 'Thumb-Up',
  two_hand_spread: 'Two-Hand Spread',
  two_hand_pinch_zoom: 'Two-Hand Closer',
  two_hand_swipe: 'Two-Hand Move',
  two_hand_rotate: 'Two-Hand Rotate',
};

const CONTINUOUS_HOLD_ACTIONS = new Set<AirGestureActionId>([
  'click_or_drag',
  'precision_mode_hold',
  'scroll_or_navigate',
  'grab_workspace_drag',
]);

const SINGLETON_ACTIONS = new Set<AirGestureActionId>([
  'click_or_drag',
  'precision_mode_hold',
  'scroll_or_navigate',
  'grab_workspace_drag',
  'toggle_controls',
  'confirm_target',
]);

const INSTANT_ONLY_GESTURES = new Set<Exclude<AirGestureName, 'none'>>([
  'thumb_up',
  'two_hand_spread',
  'two_hand_pinch_zoom',
  'two_hand_swipe',
]);

const VALID_OPERATING_MODES = new Set<AirOperatingMode>(['precision', 'navigation', 'creative']);
const VALID_INPUT_MODES = new Set<AirInputMode>(['hands_free', 'conventional']);
const VALID_POINTER_MODES = new Set<AirSpaceUserPreferences['pointerMode']>(['auto', 'hand', 'head', 'gaze']);
const VALID_PREFERRED_HANDS = new Set<AirSpaceUserPreferences['preferredHand']>(['auto', 'Right', 'Left']);
const VALID_CURSOR_APPEARANCES = new Set<AirCursorAppearance>(['ring', 'crosshair', 'dot']);
const VALID_RESOLUTION_PRESETS = new Set<AirCameraResolutionPreset>(['640x480', '1280x720', '1920x1080']);
const VALID_HEAD_TILT_ACTIONS = new Set<AirHeadTiltAction>([
  'none',
  'toggle_nav_menu',
  'toggle_pause',
  'toggle_particles',
  'scroll_step',
]);
const VALID_TWO_HAND_MODES = new Set<AirTwoHandMode>(['auto', 'scale', 'translate', 'rotate']);
const VALID_ACTION_IDS = new Set<AirGestureActionId>(Object.keys(GESTURE_ACTION_LABELS) as AirGestureActionId[]);
const ALL_GESTURE_KEYS = Object.keys(DEFAULT_GESTURE_MAPPINGS) as Array<Exclude<AirGestureName, 'none'>>;

export function validateGestureMappingChange(
  current: AirGestureMappings,
  gesture: Exclude<AirGestureName, 'none'>,
  action: AirGestureActionId,
): { readonly ok: boolean; readonly next?: AirGestureMappings; readonly reason?: string } {
  if (action === 'none') {
    return {
      ok: true,
      next: { ...current, [gesture]: 'none' },
    };
  }

  if (INSTANT_ONLY_GESTURES.has(gesture) && CONTINUOUS_HOLD_ACTIONS.has(action)) {
    return {
      ok: false,
      reason: `"${GESTURE_LABELS[gesture]}" is a discrete trigger and cannot control continuous "${GESTURE_ACTION_LABELS[action]}".`,
    };
  }

  if (action === 'scroll_or_navigate' && gesture !== 'two_finger' && gesture !== 'open_palm') {
    return {
      ok: false,
      reason: `"${GESTURE_ACTION_LABELS[action]}" requires Two-Finger or Open Palm directional tracking.`,
    };
  }

  if (SINGLETON_ACTIONS.has(action)) {
    const conflictingGesture = ALL_GESTURE_KEYS.find(
      (g) => g !== gesture && current[g] === action,
    );
    if (conflictingGesture) {
      return {
        ok: false,
        reason: `"${GESTURE_ACTION_LABELS[action]}" is already assigned to "${GESTURE_LABELS[conflictingGesture]}". Unbind it first to avoid conflicting triggers.`,
      };
    }
  }

  return {
    ok: true,
    next: {
      ...current,
      [gesture]: action,
    },
  };
}

export function createDefaultCalibrationTargets(): Record<
  AirCalibrationTargetId,
  AirCalibrationTargetSample
> {
  return {
    center: {
      id: 'center',
      label: 'Centre',
      screenNormX: 0.5,
      screenNormY: 0.5,
      capturedVisualX: null,
      capturedVisualY: null,
      sampleCount: 0,
      confidence: 0,
      completed: false,
    },
    top_left: {
      id: 'top_left',
      label: 'Top-Left',
      screenNormX: 0.12,
      screenNormY: 0.14,
      capturedVisualX: null,
      capturedVisualY: null,
      sampleCount: 0,
      confidence: 0,
      completed: false,
    },
    top_right: {
      id: 'top_right',
      label: 'Top-Right',
      screenNormX: 0.88,
      screenNormY: 0.14,
      capturedVisualX: null,
      capturedVisualY: null,
      sampleCount: 0,
      confidence: 0,
      completed: false,
    },
    bottom_right: {
      id: 'bottom_right',
      label: 'Bottom-Right',
      screenNormX: 0.88,
      screenNormY: 0.86,
      capturedVisualX: null,
      capturedVisualY: null,
      sampleCount: 0,
      confidence: 0,
      completed: false,
    },
    bottom_left: {
      id: 'bottom_left',
      label: 'Bottom-Left',
      screenNormX: 0.12,
      screenNormY: 0.86,
      capturedVisualX: null,
      capturedVisualY: null,
      sampleCount: 0,
      confidence: 0,
      completed: false,
    },
  };
}

export const DEFAULT_AIRSPACE_PREFERENCES: AirSpaceUserPreferences = {
  schemaVersion: AIRSPACE_PREFS_SCHEMA_VERSION,
  operatingMode: 'precision',
  inputMode: 'hands_free',
  interactionLocked: false,
  enableHeadNavigation: false,
  headNavThresholdDeg: 18,
  headNavDeadZoneDeg: 7,
  headNavDelayMs: 280,
  headNavCooldownMs: 900,
  headTiltAction: 'toggle_nav_menu',
  enableFacialSignals: false,
  enableBlinkSelect: false,
  twoHandMode: 'auto',
  scrollSensitivity: 1.0,
  gestureSensitivity: 1.0,
  gestureActivationDelayScale: 1.0,
  gestureReleaseThreshold: 0.14,
  gestureCooldownScale: 1.0,
  enabledGestures: DEFAULT_ENABLED_GESTURES,
  pointerMode: 'auto',
  preferredHand: 'auto',
  mirrored: true,
  cameraPreviewEnabled: true,
  cameraResolutionPreset: '1280x720',
  confidenceThreshold: 0.52,
  cursorSmoothing: 0.36,
  cursorSpeed: 1.0,
  cursorAppearance: 'ring',
  deadZone: 0.004,
  handSensitivity: 1.0,
  cursorAcceleration: 1.0,
  movementRange: 1.0,
  precisionMode: false,
  cursorSize: 1.0,
  showCursorTrail: true,
  headSensitivity: 1.0,
  gazeSensitivity: 1.0,
  gazeDwellDurationMs: 1300,
  dwellDurationMs: 1150,
  pinchThreshold: 0.34,
  showTrackingOverlay: true,
  showFaceMesh: true,
  showHeadAxes: true,
  showTrackingIndicators: true,
  motionIntensity: 1.0,
  reducedMotion: false,
  enableGazeTracking: false,
  enableDwellSelect: true,
  lowLightCompensation: true,
  soundFeedback: false,
  showDeveloperDiagnostics: false,
  cursorTestMode: false,
  inferenceIntervalMs: 0,
  tutorialCompleted: false,
  tutorialDismissed: false,
  gestureMappings: DEFAULT_GESTURE_MAPPINGS,
};

export const DEFAULT_CALIBRATION_DATA: AirCalibrationData = {
  completed: false,
  step: 'center',
  sampleCount: 0,
  activeTargetProgress: 0,
  trackingReadyForSample: false,
  targets: createDefaultCalibrationTargets(),
  neutralHandPoint: { space: 'camera', x: 0.5, y: 0.5, z: 0 },
  neutralHeadPose: { pitch: 0, yaw: 0, roll: 0 },
  neutralGazeOffset: { horizontal: 0, vertical: 0 },
  reachBounds: {
    minX: 0.16,
    maxX: 0.84,
    minY: 0.16,
    maxY: 0.84,
  },
  baselinePinchRatio: 0.65,
  errorReason: null,
  calibratedAtMs: null,
};

function numClamp(val: unknown, fallback: number, min: number, max: number, round = false): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  const clamped = Math.max(min, Math.min(max, val));
  return round ? Math.round(clamped) : clamped;
}

function boolOr(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

/**
 * Sanitizes any untrusted/corrupted/outdated preference object into a guaranteed-valid
 * AirSpaceUserPreferences record without ever throwing or persisting media/images.
 */
export function sanitizeAirSpacePreferences(
  raw: unknown,
  base: AirSpaceUserPreferences = DEFAULT_AIRSPACE_PREFERENCES,
): AirSpaceUserPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...base };
  }
  const src = raw as Record<string, unknown>;

  const rawMappings =
    src.gestureMappings && typeof src.gestureMappings === 'object' && !Array.isArray(src.gestureMappings)
      ? (src.gestureMappings as Record<string, unknown>)
      : {};
  const nextMappings: Record<Exclude<AirGestureName, 'none'>, AirGestureActionId> = {
    ...base.gestureMappings,
  };
  for (const key of ALL_GESTURE_KEYS) {
    const candidate = rawMappings[key];
    if (typeof candidate === 'string' && VALID_ACTION_IDS.has(candidate as AirGestureActionId)) {
      nextMappings[key] = candidate as AirGestureActionId;
    }
  }

  const rawEnabled =
    src.enabledGestures && typeof src.enabledGestures === 'object' && !Array.isArray(src.enabledGestures)
      ? (src.enabledGestures as Record<string, unknown>)
      : {};
  const nextEnabled: Record<Exclude<AirGestureName, 'none'>, boolean> = {
    ...base.enabledGestures,
  };
  for (const key of ALL_GESTURE_KEYS) {
    if (typeof rawEnabled[key] === 'boolean') {
      nextEnabled[key] = rawEnabled[key] as boolean;
    }
  }

  const operatingMode = VALID_OPERATING_MODES.has(src.operatingMode as AirOperatingMode)
    ? (src.operatingMode as AirOperatingMode)
    : base.operatingMode;
  const inputMode = VALID_INPUT_MODES.has(src.inputMode as AirInputMode)
    ? (src.inputMode as AirInputMode)
    : base.inputMode;
  const pointerMode = VALID_POINTER_MODES.has(src.pointerMode as AirSpaceUserPreferences['pointerMode'])
    ? (src.pointerMode as AirSpaceUserPreferences['pointerMode'])
    : base.pointerMode;
  const preferredHand = VALID_PREFERRED_HANDS.has(src.preferredHand as AirSpaceUserPreferences['preferredHand'])
    ? (src.preferredHand as AirSpaceUserPreferences['preferredHand'])
    : base.preferredHand;
  const cursorAppearance = VALID_CURSOR_APPEARANCES.has(src.cursorAppearance as AirCursorAppearance)
    ? (src.cursorAppearance as AirCursorAppearance)
    : base.cursorAppearance;
  const cameraResolutionPreset = VALID_RESOLUTION_PRESETS.has(
    src.cameraResolutionPreset as AirCameraResolutionPreset,
  )
    ? (src.cameraResolutionPreset as AirCameraResolutionPreset)
    : base.cameraResolutionPreset;
  const headTiltAction = VALID_HEAD_TILT_ACTIONS.has(src.headTiltAction as AirHeadTiltAction)
    ? (src.headTiltAction as AirHeadTiltAction)
    : base.headTiltAction;
  const twoHandMode = VALID_TWO_HAND_MODES.has(src.twoHandMode as AirTwoHandMode)
    ? (src.twoHandMode as AirTwoHandMode)
    : base.twoHandMode;

  return {
    schemaVersion: AIRSPACE_PREFS_SCHEMA_VERSION,
    operatingMode,
    inputMode,
    interactionLocked: boolOr(src.interactionLocked, base.interactionLocked),
    enableHeadNavigation: boolOr(src.enableHeadNavigation, base.enableHeadNavigation),
    headNavThresholdDeg: numClamp(src.headNavThresholdDeg, base.headNavThresholdDeg, 10, 35, true),
    headNavDeadZoneDeg: numClamp(src.headNavDeadZoneDeg, base.headNavDeadZoneDeg, 3, 16, true),
    headNavDelayMs: numClamp(src.headNavDelayMs, base.headNavDelayMs, 100, 900, true),
    headNavCooldownMs: numClamp(src.headNavCooldownMs, base.headNavCooldownMs, 350, 2000, true),
    headTiltAction,
    enableFacialSignals: boolOr(src.enableFacialSignals, base.enableFacialSignals),
    enableBlinkSelect: boolOr(src.enableBlinkSelect, base.enableBlinkSelect),
    twoHandMode,
    scrollSensitivity: numClamp(src.scrollSensitivity, base.scrollSensitivity, 0.4, 2.2),
    gestureSensitivity: numClamp(src.gestureSensitivity, base.gestureSensitivity, 0.6, 1.8),
    gestureActivationDelayScale: numClamp(
      src.gestureActivationDelayScale,
      base.gestureActivationDelayScale,
      0.5,
      2.0,
    ),
    gestureReleaseThreshold: numClamp(
      src.gestureReleaseThreshold,
      base.gestureReleaseThreshold,
      0.06,
      0.28,
    ),
    gestureCooldownScale: numClamp(src.gestureCooldownScale, base.gestureCooldownScale, 0.5, 2.0),
    enabledGestures: nextEnabled,
    pointerMode,
    preferredHand,
    mirrored: boolOr(src.mirrored, base.mirrored),
    cameraPreviewEnabled: boolOr(src.cameraPreviewEnabled, base.cameraPreviewEnabled),
    cameraResolutionPreset,
    confidenceThreshold: numClamp(src.confidenceThreshold, base.confidenceThreshold, 0.25, 0.85),
    cursorSmoothing: numClamp(src.cursorSmoothing, base.cursorSmoothing, 0.1, 0.85),
    cursorSpeed: numClamp(src.cursorSpeed, base.cursorSpeed, 0.5, 2.0),
    cursorAppearance,
    deadZone: numClamp(src.deadZone, base.deadZone, 0, 0.025),
    handSensitivity: numClamp(src.handSensitivity, base.handSensitivity, 0.5, 1.8),
    cursorAcceleration: numClamp(src.cursorAcceleration, base.cursorAcceleration, 1.0, 2.2),
    movementRange: numClamp(src.movementRange, base.movementRange, 0.65, 1.35),
    precisionMode: boolOr(src.precisionMode, base.precisionMode),
    cursorSize: numClamp(src.cursorSize, base.cursorSize, 0.75, 1.6),
    showCursorTrail: boolOr(src.showCursorTrail, base.showCursorTrail),
    headSensitivity: numClamp(src.headSensitivity, base.headSensitivity, 0.5, 1.8),
    gazeSensitivity: numClamp(src.gazeSensitivity, base.gazeSensitivity, 0.6, 2.0),
    gazeDwellDurationMs: numClamp(src.gazeDwellDurationMs, base.gazeDwellDurationMs, 650, 2600, true),
    dwellDurationMs: numClamp(src.dwellDurationMs, base.dwellDurationMs, 600, 2200, true),
    pinchThreshold: numClamp(src.pinchThreshold, base.pinchThreshold, 0.2, 0.55),
    showTrackingOverlay: boolOr(src.showTrackingOverlay, base.showTrackingOverlay),
    showFaceMesh: boolOr(src.showFaceMesh, base.showFaceMesh),
    showHeadAxes: boolOr(src.showHeadAxes, base.showHeadAxes),
    showTrackingIndicators: boolOr(src.showTrackingIndicators, base.showTrackingIndicators),
    motionIntensity: numClamp(src.motionIntensity, base.motionIntensity, 0, 1),
    reducedMotion: boolOr(src.reducedMotion, base.reducedMotion),
    enableGazeTracking: boolOr(src.enableGazeTracking, base.enableGazeTracking),
    enableDwellSelect: boolOr(src.enableDwellSelect, base.enableDwellSelect),
    lowLightCompensation: boolOr(src.lowLightCompensation, base.lowLightCompensation),
    soundFeedback: boolOr(src.soundFeedback, base.soundFeedback),
    showDeveloperDiagnostics: boolOr(src.showDeveloperDiagnostics, base.showDeveloperDiagnostics),
    cursorTestMode: boolOr(src.cursorTestMode, Boolean(base.cursorTestMode)),
    inferenceIntervalMs: numClamp(src.inferenceIntervalMs, base.inferenceIntervalMs, 0, 150, true),
    tutorialCompleted: boolOr(src.tutorialCompleted, base.tutorialCompleted),
    tutorialDismissed: boolOr(src.tutorialDismissed, base.tutorialDismissed),
    gestureMappings: nextMappings,
  };
}

export class AirSpaceSettings {
  private preferences: AirSpaceUserPreferences;
  private recoveredFromCorruption = false;

  constructor(initial?: Partial<AirSpaceUserPreferences>) {
    const stored = this.loadStoredPreferences();
    this.preferences = sanitizeAirSpacePreferences({
      ...DEFAULT_AIRSPACE_PREFERENCES,
      ...stored,
      ...initial,
      gestureMappings: {
        ...DEFAULT_GESTURE_MAPPINGS,
        ...(stored.gestureMappings ?? {}),
        ...(initial?.gestureMappings ?? {}),
      },
      enabledGestures: {
        ...DEFAULT_ENABLED_GESTURES,
        ...(stored.enabledGestures ?? {}),
        ...(initial?.enabledGestures ?? {}),
      },
    });
  }

  public didRecoverFromCorruption(): boolean {
    return this.recoveredFromCorruption;
  }

  public getPreferences(): AirSpaceUserPreferences {
    return this.preferences;
  }

  public updatePreferences(patch: Partial<AirSpaceUserPreferences>): AirSpaceUserPreferences {
    const next = sanitizeAirSpacePreferences(
      {
        ...this.preferences,
        ...patch,
        gestureMappings: patch.gestureMappings
          ? { ...this.preferences.gestureMappings, ...patch.gestureMappings }
          : this.preferences.gestureMappings,
        enabledGestures: patch.enabledGestures
          ? { ...this.preferences.enabledGestures, ...patch.enabledGestures }
          : this.preferences.enabledGestures,
      },
      this.preferences,
    );
    this.preferences = next;
    this.saveStoredPreferences(next);
    return next;
  }

  public resetPreferences(): AirSpaceUserPreferences {
    this.preferences = { ...DEFAULT_AIRSPACE_PREFERENCES };
    this.saveStoredPreferences(this.preferences);
    return this.preferences;
  }

  public loadStoredCalibration(): AirCalibrationData | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AirCalibrationData>;
      if (!parsed || typeof parsed !== 'object' || !parsed.reachBounds || !parsed.neutralHeadPose || !parsed.targets) {
        return null;
      }
      return {
        ...DEFAULT_CALIBRATION_DATA,
        ...parsed,
        targets: {
          ...createDefaultCalibrationTargets(),
          ...parsed.targets,
        },
      };
    } catch {
      return null;
    }
  }

  public saveStoredCalibration(data: AirCalibrationData): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota / privacy mode issues
    }
  }

  public clearStoredCalibration(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private loadStoredPreferences(): Partial<AirSpaceUserPreferences> {
    if (typeof window === 'undefined') return {};
    try {
      const currentRaw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (currentRaw !== null) {
        const parsed = JSON.parse(currentRaw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          this.recoveredFromCorruption = true;
          return {};
        }
        return parsed as Partial<AirSpaceUserPreferences>;
      }
      // Graceful migration from Phase 4–7 v4 key
      const legacyRaw = window.localStorage.getItem(LEGACY_PREFS_STORAGE_KEY);
      if (legacyRaw !== null) {
        const parsed = JSON.parse(legacyRaw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Partial<AirSpaceUserPreferences>;
        }
        this.recoveredFromCorruption = true;
      }
      return {};
    } catch {
      this.recoveredFromCorruption = true;
      try {
        window.localStorage.removeItem(PREFS_STORAGE_KEY);
      } catch {
        // Ignore cleanup failure
      }
      return {};
    }
  }

  private saveStoredPreferences(prefs: AirSpaceUserPreferences): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }
}
