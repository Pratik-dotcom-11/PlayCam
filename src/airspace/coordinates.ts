import type { NormalizedLandmark } from '../core/types';
import { buildCoverProjection } from '../effects';
import type {
  AirCalibrationBounds,
  CalibratedMovementPoint,
  CameraNormalizedPoint,
  NormalizedViewportPoint,
  ScreenPoint,
} from './types';

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

export function createCameraPoint(landmark: NormalizedLandmark): CameraNormalizedPoint {
  return {
    space: 'camera',
    x: landmark.x,
    y: landmark.y,
    z: landmark.z,
  };
}

/**
 * Stage 1: Raw Camera Landmark -> Mirror-corrected Visual Coordinates [0..1].
 * Moving physical hand to user's right increases visualX toward 1.0 when mirrored is active.
 */
export function cameraToMirroredVisual(
  point: CameraNormalizedPoint,
  mirrored: boolean,
): { readonly x: number; readonly y: number } {
  return {
    x: clamp01(mirrored ? 1 - point.x : point.x),
    y: clamp01(point.y),
  };
}

/**
 * Stage 2: Mirror-corrected Visual Coordinates -> Calibrated Movement Space [0..1].
 * Applies calibrated center + corner reach bounds and user movementRange scaling.
 */
export function mirroredVisualToCalibrated(
  visualX: number,
  visualY: number,
  bounds: AirCalibrationBounds,
  movementRange = 1.0,
): CalibratedMovementPoint {
  const safeRange = Math.max(0.55, Math.min(1.5, movementRange));
  const cx = (bounds.minX + bounds.maxX) * 0.5;
  const cy = (bounds.minY + bounds.maxY) * 0.5;
  const halfSpanX = Math.max(0.06, ((bounds.maxX - bounds.minX) * 0.5) * safeRange);
  const halfSpanY = Math.max(0.05, ((bounds.maxY - bounds.minY) * 0.5) * safeRange);

  const effMinX = cx - halfSpanX;
  const effMinY = cy - halfSpanY;
  const spanX = halfSpanX * 2;
  const spanY = halfSpanY * 2;

  return {
    space: 'calibrated',
    x: clamp01((visualX - effMinX) / spanX),
    y: clamp01((visualY - effMinY) / spanY),
  };
}

export function cameraToCalibratedMovement(
  point: CameraNormalizedPoint,
  mirrored: boolean,
  bounds: AirCalibrationBounds,
  movementRange = 1.0,
): CalibratedMovementPoint {
  const visual = cameraToMirroredVisual(point, mirrored);
  return mirroredVisualToCalibrated(visual.x, visual.y, bounds, movementRange);
}

/**
 * Stage 3: Calibrated Movement Space -> Normalized Viewport Space [0..1].
 * Applies cursor sensitivity, optional precision scaling, and radial acceleration around center.
 */
export function calibratedToNormalizedViewport(
  calibrated: CalibratedMovementPoint,
  options: {
    readonly sensitivity?: number;
    readonly acceleration?: number;
    readonly precisionMode?: boolean;
  } = {},
): NormalizedViewportPoint {
  const sens = options.sensitivity ?? 1.0;
  const accel = Math.max(1.0, Math.min(2.2, options.acceleration ?? 1.0));
  const precisionScale = options.precisionMode ? 0.48 : 1.0;

  const dx = calibrated.x - 0.5;
  const dy = calibrated.y - 0.5;

  // Apply gentle exponential gain curve when acceleration > 1.0
  const radial = Math.min(0.75, Math.hypot(dx, dy));
  const accelFactor = accel > 1.01 ? 1 + (accel - 1) * Math.pow(radial / 0.5, 1.35) * 0.45 : 1.0;
  const totalGain = sens * precisionScale * accelFactor;

  return {
    space: 'normalized',
    x: clamp01(0.5 + dx * totalGain),
    y: clamp01(0.5 + dy * totalGain),
  };
}

/**
 * Unified helper: Raw Camera -> Normalized Viewport Space [0..1].
 */
export function cameraToNormalizedViewport(
  point: CameraNormalizedPoint,
  mirrored: boolean,
  bounds: AirCalibrationBounds,
  options: {
    readonly movementRange?: number;
    readonly sensitivity?: number;
    readonly acceleration?: number;
    readonly precisionMode?: boolean;
  } = {},
): NormalizedViewportPoint {
  const cal = cameraToCalibratedMovement(point, mirrored, bounds, options.movementRange ?? 1.0);
  return calibratedToNormalizedViewport(cal, options);
}

/**
 * Stage 4: Viewport Normalized Space [0..1] -> Physical Screen Pixel Space [0..W-1, 0..H-1].
 */
export function normalizedViewportToScreen(
  point: NormalizedViewportPoint,
  viewportWidth: number,
  viewportHeight: number,
): ScreenPoint {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  return {
    space: 'screen',
    x: Math.max(0, Math.min(safeW - 1, Math.round(clamp01(point.x) * (safeW - 1)))),
    y: Math.max(0, Math.min(safeH - 1, Math.round(clamp01(point.y) * (safeH - 1)))),
  };
}

/**
 * Stage 5: Pixel Screen Space -> AirSpace DOM Interaction Coordinates.
 */
export function screenToInteractionPoint(point: ScreenPoint): { readonly x: number; readonly y: number } {
  return {
    x: point.x,
    y: point.y,
  };
}

/**
 * Explicit conversion for rendering exact anatomical landmarks onto a CSS object-cover video overlay canvas.
 */
export function cameraPointToOverlayPixel(
  point: CameraNormalizedPoint,
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  mirrored: boolean,
): ScreenPoint {
  const projection = buildCoverProjection(
    canvasWidth,
    canvasHeight,
    videoWidth,
    videoHeight,
    mirrored,
  );
  const projected = projection.project(point.x, point.y);
  return {
    space: 'screen',
    x: projected.x,
    y: projected.y,
  };
}
