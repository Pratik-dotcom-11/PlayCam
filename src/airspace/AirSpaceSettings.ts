import type {
  AirCalibrationData,
  AirCalibrationTargetId,
  AirCalibrationTargetSample,
  AirGestureActionId,
  AirGestureMappings,
  AirGestureName,
  AirSpaceUserPreferences,
} from './types';

const PREFS_STORAGE_KEY = 'playcam_airspace_prefs_v4';
const CALIBRATION_STORAGE_KEY = 'playcam_airspace_calibration_v3';

export const CALIBRATION_TARGET_ORDER: readonly AirCalibrationTargetId[] = [
  'center',
  'top_left',
  'top_right',
  'bottom_right',
  'bottom_left',
];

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

export const GESTURE_ACTION_LABELS: Readonly<Record<AirGestureActionId, string>> = {
  none: 'Unassigned',
  click_or_drag: 'Click / Drag Target',
  precision_mode_hold: 'Hold Precision Mode',
  scroll_or_navigate: 'Scroll / Navigate',
  toggle_controls: 'Toggle Controls Panel',
  confirm_target: 'Confirm Action',
  grab_workspace_drag: 'Grab & Drag Panel',
  adjust_cursor_range_up: 'Expand Reach Range',
  adjust_cursor_range_down: 'Tighten Reach Range',
  switch_panel_tab: 'Switch Deck Tab',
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
  two_hand_swipe: 'Two-Hand Swipe',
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

/**
 * Validates compatibility and uniqueness when customizing gesture-to-action mappings.
 * Prevents incompatible bindings (e.g., thumb-up mapped to continuous scroll) and singleton collisions.
 */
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

  // Compatibility checks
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

  // Singleton conflict prevention
  if (SINGLETON_ACTIONS.has(action)) {
    const conflictingGesture = (Object.keys(current) as Array<Exclude<AirGestureName, 'none'>>).find(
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
  pointerMode: 'auto',
  preferredHand: 'auto',
  mirrored: true,
  confidenceThreshold: 0.52,
  cursorSmoothing: 0.36,
  deadZone: 0.004,
  handSensitivity: 1.0,
  cursorAcceleration: 1.25,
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
  enableGazeTracking: false,
  enableDwellSelect: true,
  lowLightCompensation: true,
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

export class AirSpaceSettings {
  private preferences: AirSpaceUserPreferences;

  constructor(initial?: Partial<AirSpaceUserPreferences>) {
    const stored = this.loadStoredPreferences();
    this.preferences = {
      ...DEFAULT_AIRSPACE_PREFERENCES,
      ...stored,
      ...initial,
      gestureMappings: {
        ...DEFAULT_GESTURE_MAPPINGS,
        ...(stored.gestureMappings ?? {}),
        ...(initial?.gestureMappings ?? {}),
      },
    };
  }

  public getPreferences(): AirSpaceUserPreferences {
    return this.preferences;
  }

  public updatePreferences(patch: Partial<AirSpaceUserPreferences>): AirSpaceUserPreferences {
    const next: AirSpaceUserPreferences = {
      ...this.preferences,
      ...patch,
      headNavThresholdDeg:
        typeof patch.headNavThresholdDeg === 'number'
          ? Math.max(10, Math.min(35, Math.round(patch.headNavThresholdDeg)))
          : this.preferences.headNavThresholdDeg,
      headNavDeadZoneDeg:
        typeof patch.headNavDeadZoneDeg === 'number'
          ? Math.max(3, Math.min(16, Math.round(patch.headNavDeadZoneDeg)))
          : this.preferences.headNavDeadZoneDeg,
      headNavDelayMs:
        typeof patch.headNavDelayMs === 'number'
          ? Math.max(100, Math.min(900, Math.round(patch.headNavDelayMs)))
          : this.preferences.headNavDelayMs,
      headNavCooldownMs:
        typeof patch.headNavCooldownMs === 'number'
          ? Math.max(350, Math.min(2000, Math.round(patch.headNavCooldownMs)))
          : this.preferences.headNavCooldownMs,
      scrollSensitivity:
        typeof patch.scrollSensitivity === 'number'
          ? Math.max(0.4, Math.min(2.2, patch.scrollSensitivity))
          : this.preferences.scrollSensitivity,
      gestureSensitivity:
        typeof patch.gestureSensitivity === 'number'
          ? Math.max(0.6, Math.min(1.8, patch.gestureSensitivity))
          : this.preferences.gestureSensitivity,
      confidenceThreshold:
        typeof patch.confidenceThreshold === 'number'
          ? Math.max(0.25, Math.min(0.85, patch.confidenceThreshold))
          : this.preferences.confidenceThreshold,
      cursorSmoothing:
        typeof patch.cursorSmoothing === 'number'
          ? Math.max(0.1, Math.min(0.85, patch.cursorSmoothing))
          : this.preferences.cursorSmoothing,
      deadZone:
        typeof patch.deadZone === 'number'
          ? Math.max(0, Math.min(0.025, patch.deadZone))
          : this.preferences.deadZone,
      handSensitivity:
        typeof patch.handSensitivity === 'number'
          ? Math.max(0.5, Math.min(1.8, patch.handSensitivity))
          : this.preferences.handSensitivity,
      cursorAcceleration:
        typeof patch.cursorAcceleration === 'number'
          ? Math.max(1.0, Math.min(2.2, patch.cursorAcceleration))
          : this.preferences.cursorAcceleration,
      movementRange:
        typeof patch.movementRange === 'number'
          ? Math.max(0.65, Math.min(1.35, patch.movementRange))
          : this.preferences.movementRange,
      cursorSize:
        typeof patch.cursorSize === 'number'
          ? Math.max(0.75, Math.min(1.6, patch.cursorSize))
          : this.preferences.cursorSize,
      headSensitivity:
        typeof patch.headSensitivity === 'number'
          ? Math.max(0.5, Math.min(1.8, patch.headSensitivity))
          : this.preferences.headSensitivity,
      gazeSensitivity:
        typeof patch.gazeSensitivity === 'number'
          ? Math.max(0.6, Math.min(2.0, patch.gazeSensitivity))
          : this.preferences.gazeSensitivity,
      gazeDwellDurationMs:
        typeof patch.gazeDwellDurationMs === 'number'
          ? Math.max(650, Math.min(2600, Math.round(patch.gazeDwellDurationMs)))
          : this.preferences.gazeDwellDurationMs,
      dwellDurationMs:
        typeof patch.dwellDurationMs === 'number'
          ? Math.max(600, Math.min(2200, Math.round(patch.dwellDurationMs)))
          : this.preferences.dwellDurationMs,
      pinchThreshold:
        typeof patch.pinchThreshold === 'number'
          ? Math.max(0.2, Math.min(0.55, patch.pinchThreshold))
          : this.preferences.pinchThreshold,
      gestureMappings: patch.gestureMappings
        ? { ...this.preferences.gestureMappings, ...patch.gestureMappings }
        : this.preferences.gestureMappings,
    };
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
      if (!parsed.reachBounds || !parsed.neutralHeadPose || !parsed.targets) {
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
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Partial<AirSpaceUserPreferences>;
    } catch {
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
