import { selectPreferredHand } from './AirCalibrationManager';
import {
  calibratedToNormalizedViewport,
  cameraToCalibratedMovement,
  clamp01,
  normalizedViewportToScreen,
} from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirCursorVisualState,
  AirGazeEstimate,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirPointerSource,
  AirSpaceUserPreferences,
  CalibratedMovementPoint,
  NormalizedViewportPoint,
  ScreenPoint,
} from './types';

const MAX_TRAIL_LENGTH = 12;

const INACTIVE_CURSOR: AirCursorCoordinates = {
  active: false,
  source: 'none',
  visualState: 'tracking_lost',
  cameraPoint: null,
  calibratedPoint: null,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  screenPoint: { space: 'screen', x: 0, y: 0 },
  trail: [],
  velocityPxPerSec: 0,
  dwellProgress: 0,
  isSelecting: false,
  precisionMode: false,
  preferredHandUsed: null,
};

/**
 * Translates calibrated index-fingertip landmarks, head direction, or optional iris gaze
 * into low-latency filtered screen coordinates across normal, precision, rapid, and tracking-lost states.
 */
export class AirCursorController {
  private smoothedNorm: NormalizedViewportPoint = { space: 'normalized', x: 0.5, y: 0.5 };
  private lastScreen: ScreenPoint = { space: 'screen', x: 0, y: 0 };
  private lastCalibrated: CalibratedMovementPoint | null = null;
  private trail: ScreenPoint[] = [];
  private lastTimestampMs = 0;
  private hasCursorSample = false;
  private hadSignalLoss = false;
  private reacquireBlendRemaining = 0;

  public reset(): void {
    this.smoothedNorm = { space: 'normalized', x: 0.5, y: 0.5 };
    this.lastScreen = { space: 'screen', x: 0, y: 0 };
    this.lastCalibrated = null;
    this.trail = [];
    this.lastTimestampMs = 0;
    this.hasCursorSample = false;
    this.hadSignalLoss = false;
    this.reacquireBlendRemaining = 0;
  }

  public getInactiveCursor(): AirCursorCoordinates {
    return INACTIVE_CURSOR;
  }

  public getLastSnapshot(): AirCursorCoordinates {
    return {
      ...INACTIVE_CURSOR,
      active: this.hasCursorSample && !this.hadSignalLoss,
      calibratedPoint: this.lastCalibrated,
      normalizedPoint: this.smoothedNorm,
      screenPoint: this.lastScreen,
      trail: this.trail,
    };
  }

  public update(options: {
    readonly enabled: boolean;
    readonly hands: readonly AirHandLandmarkFrame[];
    readonly headPose: AirHeadPose;
    readonly gaze: AirGazeEstimate;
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
      gaze,
      calibration,
      preferences,
      viewportWidth,
      viewportHeight,
      isSelecting,
      dwellProgress,
      nowMs,
    } = options;

    if (!enabled) {
      this.hadSignalLoss = true;
      this.trail = [];
      return {
        ...INACTIVE_CURSOR,
        normalizedPoint: this.smoothedNorm,
        screenPoint: this.hasCursorSample
          ? normalizedViewportToScreen(this.smoothedNorm, viewportWidth, viewportHeight)
          : INACTIVE_CURSOR.screenPoint,
      };
    }

    const activeHand = selectPreferredHand(hands, preferences.preferredHand);
    const handPoint = activeHand?.indexTip ?? activeHand?.palmCenter ?? null;

    let source: AirPointerSource = 'none';
    let targetNorm: NormalizedViewportPoint | null = null;
    let calibratedPoint: CalibratedMovementPoint | null = null;
    let cameraPoint = handPoint;
    const preferredHandUsed = activeHand?.handedness ?? null;

    const wantHand =
      preferences.pointerMode === 'hand' ||
      (preferences.pointerMode === 'auto' && handPoint !== null);
    const wantGaze =
      preferences.pointerMode === 'gaze' &&
      preferences.enableGazeTracking &&
      gaze.available;
    const wantHead =
      preferences.pointerMode === 'head' ||
      (preferences.pointerMode === 'auto' && handPoint === null && headPose.available) ||
      (preferences.pointerMode === 'gaze' && !wantGaze && headPose.available);

    if (wantHand && handPoint) {
      source = 'hand';
      calibratedPoint = cameraToCalibratedMovement(
        handPoint,
        preferences.mirrored,
        calibration.reachBounds,
        preferences.movementRange,
      );
      targetNorm = calibratedToNormalizedViewport(calibratedPoint, {
        sensitivity: preferences.handSensitivity * (preferences.cursorSpeed ?? 1.0),
        acceleration: preferences.cursorAcceleration,
        precisionMode: preferences.precisionMode,
      });
    } else if (wantGaze) {
      source = 'gaze';
      cameraPoint = null;
      targetNorm = gaze.normalizedPoint;
    } else if (wantHead && headPose.available) {
      source = 'head';
      cameraPoint = null;
      const gain =
        0.48 *
        preferences.headSensitivity *
        (preferences.cursorSpeed ?? 1.0) *
        (preferences.precisionMode ? 0.55 : 1);
      const dirX = preferences.mirrored ? -headPose.normalizedX : headPose.normalizedX;
      targetNorm = {
        space: 'normalized',
        x: clamp01(0.5 + dirX * gain),
        y: clamp01(0.5 + headPose.normalizedY * gain),
      };
    }

    if (!targetNorm) {
      // Safe Freeze on Tracking Loss: preserve last safe position and suppress trail
      this.hadSignalLoss = true;
      this.trail = [];
      return {
        ...INACTIVE_CURSOR,
        visualState: 'tracking_lost',
        calibratedPoint: this.lastCalibrated,
        normalizedPoint: this.smoothedNorm,
        screenPoint: this.hasCursorSample
          ? normalizedViewportToScreen(this.smoothedNorm, viewportWidth, viewportHeight)
          : normalizedViewportToScreen(this.smoothedNorm, viewportWidth, viewportHeight),
        precisionMode: preferences.precisionMode,
      };
    }

    if (this.hadSignalLoss) {
      this.hadSignalLoss = false;
      this.reacquireBlendRemaining = 4;
    }

    this.lastCalibrated = calibratedPoint;

    if (!this.hasCursorSample) {
      this.smoothedNorm = targetNorm;
      this.hasCursorSample = true;
    } else {
      const dx = targetNorm.x - this.smoothedNorm.x;
      const dy = targetNorm.y - this.smoothedNorm.y;
      const dist = Math.hypot(dx, dy);

      // Dead-zone suppresses micro-tremor jitter cleanly while keeping responsiveness outside radius
      const effectiveDeadZone = preferences.precisionMode
        ? preferences.deadZone * 1.15
        : preferences.deadZone;

      if (dist > effectiveDeadZone) {
        const speedFactor = Math.max(0.5, Math.min(2.0, preferences.cursorSpeed ?? 1.0));
        // Input fingertip landmarks are already One Euro filtered, so cursor smoothing stays light
        // to eliminate stacked triple-EMA trailing lag while preserving calm precision control.
        const dtSec =
          this.lastTimestampMs > 0
            ? Math.max(0.008, Math.min(0.25, (nowMs - this.lastTimestampMs) / 1000))
            : 1 / 30;
        const speed = dist / dtSec;

        let alpha: number;
        if (this.reacquireBlendRemaining > 0) {
          this.reacquireBlendRemaining -= 1;
          alpha = 0.28;
        } else if (preferences.precisionMode) {
          alpha = Math.min(0.92, Math.max(0.32, 0.48 + speed * 0.65));
        } else if (speed > 0.35 || dist > 0.03) {
          // Rapid movement follows fingertip directly without noticeable trailing
          alpha = Math.min(0.98, 0.82 + Math.min(0.16, speed * 0.14 * speedFactor));
        } else {
          // Gentle movement still responsive while damping residual tremor
          alpha = Math.min(0.92, 0.62 + speed * 0.55 * speedFactor);
        }

        const excessRatio = effectiveDeadZone > 0 ? Math.max(0, (dist - effectiveDeadZone) / dist) : 1;
        this.smoothedNorm = {
          space: 'normalized',
          x: clamp01(this.smoothedNorm.x + dx * excessRatio * alpha),
          y: clamp01(this.smoothedNorm.y + dy * excessRatio * alpha),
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
    const stepPx = Math.hypot(screenPoint.x - this.lastScreen.x, screenPoint.y - this.lastScreen.y);
    const velocityPxPerSec = this.lastTimestampMs > 0 ? Math.round(stepPx / dt) : 0;

    if (preferences.showCursorTrail && !preferences.reducedMotion) {
      if (stepPx >= 2) {
        this.trail = [...this.trail, screenPoint].slice(-MAX_TRAIL_LENGTH);
      } else if (this.trail.length > 0) {
        this.trail = this.trail.slice(1);
      }
    } else {
      this.trail = [];
    }

    this.lastScreen = screenPoint;
    this.lastTimestampMs = nowMs;

    const visualState: AirCursorVisualState = isSelecting
      ? 'selecting'
      : velocityPxPerSec > 48
        ? 'moving'
        : 'idle';

    return {
      active: true,
      source,
      visualState,
      cameraPoint,
      calibratedPoint,
      normalizedPoint: this.smoothedNorm,
      screenPoint,
      trail: this.trail,
      velocityPxPerSec,
      dwellProgress,
      isSelecting,
      precisionMode: preferences.precisionMode,
      preferredHandUsed,
    };
  }

  /**
   * Enriches base kinematic cursor with live interaction state (hovering / dragging / selecting).
   */
  public resolveVisualState(
    cursor: AirCursorCoordinates,
    options: {
      readonly hoveredTargetId: string | null;
      readonly draggingPanelId: string | null;
      readonly gesture: AirGestureEvent;
    },
  ): AirCursorCoordinates {
    if (!cursor.active) {
      return { ...cursor, visualState: 'tracking_lost' };
    }

    let visualState: AirCursorVisualState = cursor.visualState;
    if (options.draggingPanelId) {
      visualState = 'dragging';
    } else if (options.gesture.isPinching || options.gesture.kind === 'dwell_confirm') {
      visualState = 'selecting';
    } else if (options.hoveredTargetId) {
      visualState = 'hovering';
    } else if (cursor.velocityPxPerSec > 48) {
      visualState = 'moving';
    } else {
      visualState = 'idle';
    }

    return {
      ...cursor,
      visualState,
    };
  }
}
