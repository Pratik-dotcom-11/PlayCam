import type { AirCalibrationData, AirSpaceUserPreferences } from './types';

const PREFS_STORAGE_KEY = 'playcam_airspace_prefs_v2';
const CALIBRATION_STORAGE_KEY = 'playcam_airspace_calibration_v2';

export const DEFAULT_AIRSPACE_PREFERENCES: AirSpaceUserPreferences = {
  pointerMode: 'auto',
  mirrored: true,
  confidenceThreshold: 0.52,
  cursorSmoothing: 0.34,
  handSensitivity: 1.0,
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
  step: 'neutral_center',
  sampleCount: 0,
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
      handSensitivity:
        typeof patch.handSensitivity === 'number'
          ? Math.max(0.6, Math.min(1.6, patch.handSensitivity))
          : this.preferences.handSensitivity,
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
    try {
      const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<AirCalibrationData>;
      if (!parsed.reachBounds || !parsed.neutralHeadPose || !parsed.neutralHandPoint) {
        return null;
      }
      return {
        ...DEFAULT_CALIBRATION_DATA,
        ...parsed,
      };
    } catch {
      return null;
    }
  }

  public saveStoredCalibration(data: AirCalibrationData): void {
    try {
      window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota / privacy mode issues
    }
  }

  public clearStoredCalibration(): void {
    try {
      window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  private loadStoredPreferences(): Partial<AirSpaceUserPreferences> {
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Partial<AirSpaceUserPreferences>;
    } catch {
      return {};
    }
  }

  private saveStoredPreferences(prefs: AirSpaceUserPreferences): void {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage errors
    }
  }
}
