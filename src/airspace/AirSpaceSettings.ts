import type {
  AirCalibrationData,
  AirCalibrationTargetId,
  AirCalibrationTargetSample,
  AirSpaceUserPreferences,
} from './types';

const PREFS_STORAGE_KEY = 'playcam_airspace_prefs_v3';
const CALIBRATION_STORAGE_KEY = 'playcam_airspace_calibration_v3';

export const CALIBRATION_TARGET_ORDER: readonly AirCalibrationTargetId[] = [
  'center',
  'top_left',
  'top_right',
  'bottom_right',
  'bottom_left',
];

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
  dwellDurationMs: 1150,
  pinchThreshold: 0.34,
  showTrackingOverlay: true,
  showFaceMesh: true,
  showHeadAxes: true,
  enableGazeTracking: false,
  enableDwellSelect: true,
  lowLightCompensation: true,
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
    this.preferences = {
      ...DEFAULT_AIRSPACE_PREFERENCES,
      ...this.loadStoredPreferences(),
      ...initial,
    };
  }

  public getPreferences(): AirSpaceUserPreferences {
    return this.preferences;
  }

  public updatePreferences(patch: Partial<AirSpaceUserPreferences>): AirSpaceUserPreferences {
    const next: AirSpaceUserPreferences = {
      ...this.preferences,
      ...patch,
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
      dwellDurationMs:
        typeof patch.dwellDurationMs === 'number'
          ? Math.max(600, Math.min(2200, Math.round(patch.dwellDurationMs)))
          : this.preferences.dwellDurationMs,
      pinchThreshold:
        typeof patch.pinchThreshold === 'number'
          ? Math.max(0.2, Math.min(0.55, patch.pinchThreshold))
          : this.preferences.pinchThreshold,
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
