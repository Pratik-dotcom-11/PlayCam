import {
  cameraToNormalizedViewport,
  clamp01,
  normalizedViewportToScreen,
} from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirPointerSource,
  AirSpaceUserPreferences,
  NormalizedViewportPoint,
} from './types';

const INACTIVE_CURSOR: AirCursorCoordinates = {
  active: false,
  source: 'none',
  cameraPoint: null,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  screenPoint: { space: 'screen', x: 0, y: 0 },
  velocityPxPerSec: 0,
  dwellProgress: 0,
  isSelecting: false,
};

/**
 * Translates calibrated hand landmarks or head orientation into smooth,
 * screen-mapped spatial cursor coordinates.
 * Completely inactive unless AirSpace is in 'calibrating' or 'active' state.
 */
export class AirCursorController {
  private smoothedNorm: NormalizedViewportPoint = { space: 'normalized', x: 0.5, y: 0.5 };
  private lastScreen = { x: 0, y: 0 };
  private lastTimestampMs = 0;
  private hasCursorSample = false;

  public reset(): void {
    this.smoothedNorm = { space: 'normalized', x: 0.5, y: 0.5 };
    this.lastScreen = { x: 0, y: 0 };
    this.lastTimestampMs = 0;
    this.hasCursorSample = false;
  }

  public getInactiveCursor(): AirCursorCoordinates {
    return INACTIVE_CURSOR;
  }

  public update(options: {
    readonly enabled: boolean;
    readonly hands: readonly AirHandLandmarkFrame[];
    readonly headPose: AirHeadPose;
    readonly calibration: AirCalibrationData;
    readonly preferences: AirSpaceUserPreferences;
    readonly viewportWidth: number;
    readonly viewportHeight: number;
    readonly isSelecting: boolean;
    readonly dwellProgress: number;
    readonly nowMs: number;
  }): AirCursorCoordinates {
    const {
      enabled,
      hands,
      headPose,
      calibration,
      preferences,
      viewportWidth,
      viewportHeight,
      isSelecting,
      dwellProgress,
      nowMs,
    } = options;

    if (!enabled) {
      return INACTIVE_CURSOR;
    }

    const primaryHand = hands[0] ?? null;
    const handPoint = primaryHand?.indexTip ?? primaryHand?.palmCenter ?? null;

    let source: AirPointerSource = 'none';
    let targetNorm: NormalizedViewportPoint | null = null;
    let cameraPoint = handPoint;

    const wantHand =
      preferences.pointerMode === 'hand' ||
      (preferences.pointerMode === 'auto' && handPoint !== null);
    const wantHead =
      preferences.pointerMode === 'head' ||
      (preferences.pointerMode === 'auto' && handPoint === null && headPose.available);

    if (wantHand && handPoint) {
      source = 'hand';
      const mapped = cameraToNormalizedViewport(
        handPoint,
        preferences.mirrored,
        calibration.reachBounds,
      );
      // Apply subtle hand sensitivity around viewport center
      const gain = preferences.handSensitivity;
      targetNorm = {
        space: 'normalized',
        x: clamp01(0.5 + (mapped.x - 0.5) * gain),
        y: clamp01(0.5 + (mapped.y - 0.5) * gain),
      };
    } else if (wantHead && headPose.available) {
      source = 'head';
      cameraPoint = null;
      const gain = 0.48 * preferences.headSensitivity;
      const dirX = preferences.mirrored ? -headPose.normalizedX : headPose.normalizedX;
      targetNorm = {
        space: 'normalized',
        x: clamp01(0.5 + dirX * gain),
        y: clamp01(0.5 + headPose.normalizedY * gain),
      };
    }

    if (!targetNorm) {
      return {
        ...INACTIVE_CURSOR,
        dwellProgress: 0,
      };
    }

    if (!this.hasCursorSample) {
      this.smoothedNorm = targetNorm;
      this.hasCursorSample = true;
    } else {
      const dx = targetNorm.x - this.smoothedNorm.x;
      const dy = targetNorm.y - this.smoothedNorm.y;
      const dist = Math.hypot(dx, dy);

      // Micro-deadzone prevents optical tremor when holding cursor steady over targets
      if (dist > 0.0028) {
        const alpha = Math.max(0.1, Math.min(0.85, preferences.cursorSmoothing));
        this.smoothedNorm = {
          space: 'normalized',
          x: this.smoothedNorm.x + dx * alpha,
          y: this.smoothedNorm.y + dy * alpha,
        };
      }
    }

    const screenPoint = normalizedViewportToScreen(
      this.smoothedNorm,
      viewportWidth,
      viewportHeight,
    );

    const dt =
      this.lastTimestampMs > 0
        ? Math.max(0.008, Math.min(0.25, (nowMs - this.lastTimestampMs) / 1000))
        : 1 / 60;
    const velocityPxPerSec =
      this.lastTimestampMs > 0
        ? Math.round(
            Math.hypot(screenPoint.x - this.lastScreen.x, screenPoint.y - this.lastScreen.y) / dt,
          )
        : 0;

    this.lastScreen = { x: screenPoint.x, y: screenPoint.y };
    this.lastTimestampMs = nowMs;

    return {
      active: true,
      source,
      cameraPoint,
      normalizedPoint: this.smoothedNorm,
      screenPoint,
      velocityPxPerSec,
      dwellProgress,
      isSelecting,
    };
  }
}
