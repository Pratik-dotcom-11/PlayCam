import { IndexFingertipTracker } from './AirIndexFingerTracker';
import { OneEuroScalar } from './AirTrackingStability';
import {
  clamp01,
  mapCameraPointToViewport,
  normalizedViewportToScreen,
} from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirCursorDebugInfo,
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

const MAX_TRAIL_LENGTH = 10;

const EMPTY_DEBUG: AirCursorDebugInfo = {
  rawCameraX: null,
  rawCameraY: null,
  coverVisualX: null,
  coverVisualY: null,
  lockedHandId: null,
  trackingStatus: 'idle',
  updateHz: 0,
  mappingMode: 'none',
};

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
  validatingReacquire: false,
  debug: EMPTY_DEBUG,
};

/**
 * Dedicated Precision Cursor Controller for PlayCam AirSpace.
 *
 * Single, clean, low-latency pipeline:
 *   1. Strict MediaPipe landmark 8 extraction with sticky hand locking (IndexFingertipTracker)
 *   2. Unified camera -> object-cover visual -> 2D affine calibration -> viewport transform
 *   3. Single-stage velocity-adaptive One Euro Filter (no stacked smoothing!)
 *   4. Lightweight rAF interpolation between inference frames with zero extra lag
 *   5. Safe tracking-loss freeze, anti-jump re-acquisition glide, and live Cursor Test Mode telemetry
 */
export class AirCursorController {
  private readonly fingerTracker = new IndexFingertipTracker();
  private readonly filterX = new OneEuroScalar();
  private readonly filterY = new OneEuroScalar();

  private targetNorm: NormalizedViewportPoint = { space: 'normalized', x: 0.5, y: 0.5 };
  private smoothedNorm: NormalizedViewportPoint = { space: 'normalized', x: 0.5, y: 0.5 };
  private lastScreen: ScreenPoint = { space: 'screen', x: 0, y: 0 };
  private lastCalibrated: CalibratedMovementPoint | null = null;
  private lastDebug: AirCursorDebugInfo = EMPTY_DEBUG;
  private trail: ScreenPoint[] = [];

  private lastTimestampMs = 0;
  private lastInterpMs = 0;
  private hasCursorSample = false;
  private hadSignalLoss = false;
  private reacquireBlendRemaining = 0;
  private lastViewportW = 1280;
  private lastViewportH = 720;

  private updateCount = 0;
  private updateWindowStartMs = -1;
  private updateHz = 0;
  private lastActiveCursor: AirCursorCoordinates = INACTIVE_CURSOR;

  public reset(): void {
    this.fingerTracker.reset();
    this.filterX.reset();
    this.filterY.reset();
    this.targetNorm = { space: 'normalized', x: 0.5, y: 0.5 };
    this.smoothedNorm = { space: 'normalized', x: 0.5, y: 0.5 };
    this.lastScreen = { space: 'screen', x: 0, y: 0 };
    this.lastCalibrated = null;
    this.lastDebug = EMPTY_DEBUG;
    this.trail = [];
    this.lastTimestampMs = 0;
    this.lastInterpMs = 0;
    this.hasCursorSample = false;
    this.hadSignalLoss = false;
    this.reacquireBlendRemaining = 0;
    this.updateCount = 0;
    this.updateWindowStartMs = -1;
    this.updateHz = 0;
    this.lastActiveCursor = INACTIVE_CURSOR;
  }

  public getInactiveCursor(): AirCursorCoordinates {
    return INACTIVE_CURSOR;
  }

  public getLastSnapshot(): AirCursorCoordinates {
    if (this.lastActiveCursor !== INACTIVE_CURSOR) {
      return this.lastActiveCursor;
    }
    return {
      ...INACTIVE_CURSOR,
      active: this.hasCursorSample && !this.hadSignalLoss,
      calibratedPoint: this.lastCalibrated,
      normalizedPoint: this.smoothedNorm,
      screenPoint: this.lastScreen,
      trail: this.trail,
      debug: this.lastDebug,
    };
  }

  private recordUpdateTick(nowMs: number): void {
    if (this.updateWindowStartMs < 0) {
      this.updateWindowStartMs = nowMs;
      this.updateCount = 1;
      return;
    }
    this.updateCount += 1;
    const elapsed = nowMs - this.updateWindowStartMs;
    if (elapsed >= 750) {
      this.updateHz = Math.round((this.updateCount * 1000) / elapsed);
      this.updateCount = 0;
      this.updateWindowStartMs = nowMs;
    }
  }

  /**
   * Lightweight display-rate (rAF) convergence between camera inference frames.
   * Never adds lag: moves the rendered dot briskly toward the latest filtered target
   * so 60/120 Hz displays feel continuous without re-running MediaPipe or React renders.
   */
  public interpolate(nowMs: number, reducedMotion = false): AirCursorCoordinates {
    if (!this.hasCursorSample || this.hadSignalLoss || !this.lastActiveCursor.active) {
      return this.lastActiveCursor;
    }
    if (reducedMotion) {
      return this.lastActiveCursor;
    }
    const dt =
      this.lastInterpMs > 0
        ? Math.max(0.002, Math.min(0.06, (nowMs - this.lastInterpMs) / 1000))
        : 1 / 60;
    this.lastInterpMs = nowMs;

    const dx = this.targetNorm.x - this.smoothedNorm.x;
    const dy = this.targetNorm.y - this.smoothedNorm.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0004) {
      return this.lastActiveCursor;
    }

    // Fast time-based catch-up (~10 ms time constant) — crisp, no trailing float
    const gain = 1 - Math.exp(-dt / 0.011);
    this.smoothedNorm = {
      space: 'normalized',
      x: clamp01(this.smoothedNorm.x + dx * gain),
      y: clamp01(this.smoothedNorm.y + dy * gain),
    };
    const screenPoint = normalizedViewportToScreen(
      this.smoothedNorm,
      this.lastViewportW,
      this.lastViewportH,
    );
    this.lastScreen = screenPoint;
    this.lastActiveCursor = {
      ...this.lastActiveCursor,
      normalizedPoint: this.smoothedNorm,
      screenPoint,
    };
    return this.lastActiveCursor;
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
    readonly videoWidth?: number;
    readonly videoHeight?: number;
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
      videoWidth = viewportWidth,
      videoHeight = viewportHeight,
      isSelecting,
      dwellProgress,
      nowMs,
    } = options;

    this.lastViewportW = Math.max(1, viewportWidth);
    this.lastViewportH = Math.max(1, viewportHeight);
    this.lastInterpMs = nowMs;

    if (!enabled) {
      this.hadSignalLoss = true;
      this.trail = [];
      this.lastDebug = {
        ...EMPTY_DEBUG,
        trackingStatus: 'paused',
        updateHz: this.updateHz,
      };
      this.lastActiveCursor = {
        ...INACTIVE_CURSOR,
        normalizedPoint: this.smoothedNorm,
        screenPoint: this.hasCursorSample
          ? normalizedViewportToScreen(this.smoothedNorm, this.lastViewportW, this.lastViewportH)
          : INACTIVE_CURSOR.screenPoint,
        debug: this.lastDebug,
      };
      return this.lastActiveCursor;
    }

    // Step 1: Strictly extract MediaPipe landmark 8 with sticky hand locking
    const tipSample = this.fingerTracker.extract(hands, {
      preferredHand: preferences.preferredHand,
      minConfidence: Math.max(0.2, preferences.confidenceThreshold * 0.65),
      timestampMs: nowMs,
    });

    let source: AirPointerSource = 'none';
    let nextTargetNorm: NormalizedViewportPoint | null = null;
    let calibratedPoint: CalibratedMovementPoint | null = null;
    let cameraPoint = tipSample.valid
      ? { space: 'camera' as const, x: tipSample.x, y: tipSample.y, z: tipSample.z }
      : null;
    let coverVisual: { readonly x: number; readonly y: number } | null = null;
    let mappingMode: AirCursorDebugInfo['mappingMode'] = 'none';
    const preferredHandUsed = tipSample.valid ? tipSample.handedness : null;

    const wantHand =
      preferences.pointerMode === 'hand' ||
      (preferences.pointerMode === 'auto' && tipSample.valid);
    const wantGaze =
      preferences.pointerMode === 'gaze' &&
      preferences.enableGazeTracking &&
      gaze.available;
    const wantHead =
      preferences.pointerMode === 'head' ||
      (preferences.pointerMode === 'auto' && !tipSample.valid && headPose.available) ||
      (preferences.pointerMode === 'gaze' && !wantGaze && headPose.available);

    // Step 2: Unified coordinate transformation pipeline (single mirror pass + cover fit + affine cal)
    if (wantHand && tipSample.valid && cameraPoint) {
      source = 'hand';
      const mapped = mapCameraPointToViewport({
        point: cameraPoint,
        mirrored: preferences.mirrored,
        videoWidth,
        videoHeight,
        viewportWidth: this.lastViewportW,
        viewportHeight: this.lastViewportH,
        calibration,
        movementRange: preferences.movementRange,
        sensitivity: preferences.handSensitivity * (preferences.cursorSpeed ?? 1.0),
        acceleration: preferences.cursorAcceleration,
        precisionMode: preferences.precisionMode,
      });
      coverVisual = mapped.coverVisual;
      calibratedPoint = mapped.calibrated;
      nextTargetNorm = mapped.normalized;
      mappingMode = mapped.mappingMode;
    } else if (wantGaze) {
      source = 'gaze';
      cameraPoint = null;
      nextTargetNorm = gaze.normalizedPoint;
      mappingMode = 'gaze';
    } else if (wantHead && headPose.available) {
      source = 'head';
      cameraPoint = null;
      const gain =
        0.48 *
        preferences.headSensitivity *
        (preferences.cursorSpeed ?? 1.0) *
        (preferences.precisionMode ? 0.55 : 1);
      const dirX = preferences.mirrored ? -headPose.normalizedX : headPose.normalizedX;
      nextTargetNorm = {
        space: 'normalized',
        x: clamp01(0.5 + dirX * gain),
        y: clamp01(0.5 + headPose.normalizedY * gain),
      };
      mappingMode = 'head';
    }

    if (!nextTargetNorm) {
      // Safe Freeze on Tracking Loss: deactivate cursor and preserve last safe position
      this.hadSignalLoss = true;
      this.trail = [];
      this.filterX.reset();
      this.filterY.reset();
      this.lastDebug = {
        rawCameraX: null,
        rawCameraY: null,
        coverVisualX: null,
        coverVisualY: null,
        lockedHandId: this.fingerTracker.getLockedHandId(),
        trackingStatus: tipSample.reason ?? 'Tracking lost',
        updateHz: this.updateHz,
        mappingMode: 'none',
      };
      this.lastActiveCursor = {
        ...INACTIVE_CURSOR,
        visualState: 'tracking_lost',
        calibratedPoint: this.lastCalibrated,
        normalizedPoint: this.smoothedNorm,
        screenPoint: normalizedViewportToScreen(
          this.smoothedNorm,
          this.lastViewportW,
          this.lastViewportH,
        ),
        precisionMode: preferences.precisionMode,
        debug: this.lastDebug,
      };
      return this.lastActiveCursor;
    }

    if (this.hadSignalLoss) {
      this.hadSignalLoss = false;
      this.reacquireBlendRemaining = 5;
      // Prime One Euro filters from current safe position so re-acquisition never snaps
      this.filterX.reset();
      this.filterY.reset();
      this.filterX.filter(this.smoothedNorm.x, 1 / 60, 1.5, 20);
      this.filterY.filter(this.smoothedNorm.y, 1 / 60, 1.5, 20);
    }

    this.lastCalibrated = calibratedPoint;
    this.recordUpdateTick(nowMs);

    const dtSec =
      this.lastTimestampMs > 0
        ? Math.max(1 / 240, Math.min(0.25, (nowMs - this.lastTimestampMs) / 1000))
        : 1 / 30;

    // Step 3: Single-stage velocity-adaptive One Euro Filtering in viewport space
    if (!this.hasCursorSample) {
      this.smoothedNorm = nextTargetNorm;
      this.targetNorm = nextTargetNorm;
      this.filterX.reset();
      this.filterY.reset();
      this.filterX.filter(nextTargetNorm.x, dtSec, 1.8, 35);
      this.filterY.filter(nextTargetNorm.y, dtSec, 1.8, 35);
      this.hasCursorSample = true;
    } else {
      const dx = nextTargetNorm.x - this.smoothedNorm.x;
      const dy = nextTargetNorm.y - this.smoothedNorm.y;
      const dist = Math.hypot(dx, dy);

      const effectiveDeadZone = preferences.precisionMode
        ? preferences.deadZone * 1.15
        : preferences.deadZone;

      if (dist <= effectiveDeadZone) {
        // Hold rock steady inside micro-tremor dead zone
        this.targetNorm = this.smoothedNorm;
      } else if (this.reacquireBlendRemaining > 0) {
        // Smooth anti-jump glide when hand re-enters frame after tracking loss
        this.reacquireBlendRemaining -= 1;
        const glideAlpha = 0.28;
        const gx = clamp01(this.smoothedNorm.x + dx * glideAlpha);
        const gy = clamp01(this.smoothedNorm.y + dy * glideAlpha);
        this.targetNorm = { space: 'normalized', x: gx, y: gy };
        this.smoothedNorm = this.targetNorm;
        this.filterX.reset();
        this.filterY.reset();
        this.filterX.filter(gx, dtSec, 1.8, 35);
        this.filterY.filter(gy, dtSec, 1.8, 35);
      } else {
        // Remove dead-zone step bias so motion starts seamlessly right past dead zone
        const excessRatio = effectiveDeadZone > 0 ? Math.max(0, (dist - effectiveDeadZone) / dist) : 1;
        const adjustedX = clamp01(this.smoothedNorm.x + dx * excessRatio);
        const adjustedY = clamp01(this.smoothedNorm.y + dy * excessRatio);

        // User smoothing preference mapped into One Euro cutoff:
        // Steady at rest (low minCutoff), immediate on fast sweeps & reversals (high beta).
        const smoothScale = Math.max(0.55, Math.min(2.0, 0.7 + preferences.cursorSmoothing * 1.7));
        const minCutoff = preferences.precisionMode ? 1.05 * smoothScale : 1.65 * smoothScale;
        const beta = preferences.precisionMode ? 24 * smoothScale : 44 * smoothScale;

        const fx = clamp01(this.filterX.filter(adjustedX, dtSec, minCutoff, beta, 1.4));
        const fy = clamp01(this.filterY.filter(adjustedY, dtSec, minCutoff, beta, 1.4));

        this.targetNorm = { space: 'normalized', x: adjustedX, y: adjustedY };
        this.smoothedNorm = { space: 'normalized', x: fx, y: fy };
      }
    }

    const screenPoint = normalizedViewportToScreen(
      this.smoothedNorm,
      this.lastViewportW,
      this.lastViewportH,
    );

    const stepPx = Math.hypot(screenPoint.x - this.lastScreen.x, screenPoint.y - this.lastScreen.y);
    const velocityPxPerSec = this.lastTimestampMs > 0 ? Math.round(stepPx / dtSec) : 0;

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

    this.lastDebug = {
      rawCameraX: cameraPoint ? Number(cameraPoint.x.toFixed(4)) : null,
      rawCameraY: cameraPoint ? Number(cameraPoint.y.toFixed(4)) : null,
      coverVisualX: coverVisual ? Number(coverVisual.x.toFixed(4)) : null,
      coverVisualY: coverVisual ? Number(coverVisual.y.toFixed(4)) : null,
      lockedHandId: this.fingerTracker.getLockedHandId(),
      trackingStatus: tipSample.validatingReacquire
        ? 'reacquiring'
        : source === 'hand'
          ? 'tracking L8'
          : source,
      updateHz: this.updateHz,
      mappingMode,
    };

    this.lastActiveCursor = {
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
      validatingReacquire: tipSample.validatingReacquire,
      debug: this.lastDebug,
    };

    return this.lastActiveCursor;
  }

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
