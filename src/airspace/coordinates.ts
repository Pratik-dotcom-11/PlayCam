import type { NormalizedLandmark } from '../core/types';
import { buildCoverProjection } from '../effects';
import type {
  AirAffineTransform,
  AirCalibrationBounds,
  AirCalibrationData,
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
 * Exact object-fit: cover mapping from raw MediaPipe camera coordinates [0..1]
 * into normalized displayed preview coordinates [0..1], accounting for aspect-ratio
 * cropping, letterboxing, and single-pass mirroring.
 *
 * Returns unclamped coordinates before final screen mapping so edge extrapolation stays exact.
 */
export function cameraToCoverVisual(
  point: { readonly x: number; readonly y: number },
  mirrored: boolean,
  videoWidth: number,
  videoHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): { readonly x: number; readonly y: number } {
  const safeVW = videoWidth > 0 ? videoWidth : Math.max(1, viewportWidth);
  const safeVH = videoHeight > 0 ? videoHeight : Math.max(1, viewportHeight);
  const safeCW = Math.max(1, viewportWidth);
  const safeCH = Math.max(1, viewportHeight);

  const proj = buildCoverProjection(safeCW, safeCH, safeVW, safeVH, mirrored);
  const px = proj.project(point.x, point.y);
  return {
    x: px.x / safeCW,
    y: px.y / safeCH,
  };
}

/**
 * Solves least-squares 2D affine transformation from calibration samples:
 *   screenNormX = a * visualX + b * visualY + tx
 *   screenNormY = c * visualX + d * visualY + ty
 *
 * Rejects singular, inverted, or excessively compressed solutions so calibration fails safely.
 */
export function solveAffineTransform(
  pairs: readonly {
    readonly visualX: number;
    readonly visualY: number;
    readonly screenX: number;
    readonly screenY: number;
  }[],
): AirAffineTransform | null {
  if (pairs.length < 3) return null;

  let sXX = 0;
  let sXY = 0;
  let sX = 0;
  let sYY = 0;
  let sY = 0;
  const n = pairs.length;

  let sXSx = 0;
  let sYSx = 0;
  let sSx = 0;
  let sXSy = 0;
  let sYSy = 0;
  let sSy = 0;

  for (const p of pairs) {
    sXX += p.visualX * p.visualX;
    sXY += p.visualX * p.visualY;
    sX += p.visualX;
    sYY += p.visualY * p.visualY;
    sY += p.visualY;

    sXSx += p.visualX * p.screenX;
    sYSx += p.visualY * p.screenX;
    sSx += p.screenX;

    sXSy += p.visualX * p.screenY;
    sYSy += p.visualY * p.screenY;
    sSy += p.screenY;
  }

  // 3x3 normal matrix determinant
  const det =
    sXX * (sYY * n - sY * sY) -
    sXY * (sXY * n - sY * sX) +
    sX * (sXY * sY - sYY * sX);

  if (!Number.isFinite(det) || Math.abs(det) < 1e-7) {
    return null;
  }

  const invDet = 1 / det;
  // Cofactor inverse of symmetric 3x3 matrix
  const i00 = (sYY * n - sY * sY) * invDet;
  const i01 = -(sXY * n - sX * sY) * invDet;
  const i02 = (sXY * sY - sYY * sX) * invDet;
  const i11 = (sXX * n - sX * sX) * invDet;
  const i12 = -(sXX * sY - sXY * sX) * invDet;
  const i22 = (sXX * sYY - sXY * sXY) * invDet;

  const a = i00 * sXSx + i01 * sYSx + i02 * sSx;
  const b = i01 * sXSx + i11 * sYSx + i12 * sSx;
  const tx = i02 * sXSx + i12 * sYSx + i22 * sSx;

  const c = i00 * sXSy + i01 * sYSy + i02 * sSy;
  const d = i01 * sXSy + i11 * sYSy + i12 * sSy;
  const ty = i02 * sXSy + i12 * sYSy + i22 * sSy;

  if (![a, b, tx, c, d, ty].every(Number.isFinite)) {
    return null;
  }

  // Validate positive orientation & sane scaling (no flip, no wild blow-up or collapse)
  const linearDet = a * d - b * c;
  if (linearDet < 0.2 || linearDet > 36 || a < 0.15 || d < 0.15) {
    return null;
  }

  return {
    a: Number(a.toFixed(5)),
    b: Number(b.toFixed(5)),
    tx: Number(tx.toFixed(5)),
    c: Number(c.toFixed(5)),
    d: Number(d.toFixed(5)),
    ty: Number(ty.toFixed(5)),
  };
}

export function applyAffineTransform(
  transform: AirAffineTransform,
  visualX: number,
  visualY: number,
): CalibratedMovementPoint {
  return {
    space: 'calibrated',
    x: clamp01(transform.a * visualX + transform.b * visualY + transform.tx),
    y: clamp01(transform.c * visualX + transform.d * visualY + transform.ty),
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

export interface UnifiedMapOptions {
  readonly point: CameraNormalizedPoint;
  readonly mirrored: boolean;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly calibration: AirCalibrationData;
  readonly movementRange?: number;
  readonly sensitivity?: number;
  readonly acceleration?: number;
  readonly precisionMode?: boolean;
}

export interface UnifiedMapResult {
  readonly coverVisual: { readonly x: number; readonly y: number };
  readonly calibrated: CalibratedMovementPoint;
  readonly normalized: NormalizedViewportPoint;
  readonly mappingMode: 'affine' | 'bounds' | 'cover_direct';
}

/**
 * Single reusable coordinate mapping pipeline for AirSpace:
 *   1. Raw MediaPipe camera frame -> object-cover visual space [0..1] (handles crop/aspect/mirror ONCE)
 *   2. Visual space -> calibrated workspace space (affine 5-point fit if available, else bounds map)
 *   3. Workspace space -> normalized viewport [0..1] (sensitivity / precision)
 */
export function mapCameraPointToViewport(options: UnifiedMapOptions): UnifiedMapResult {
  const {
    point,
    mirrored,
    videoWidth,
    videoHeight,
    viewportWidth,
    viewportHeight,
    calibration,
    movementRange = 1.0,
    sensitivity = 1.0,
    acceleration = 1.0,
    precisionMode = false,
  } = options;

  const coverVisual = cameraToCoverVisual(
    point,
    mirrored,
    videoWidth,
    videoHeight,
    viewportWidth,
    viewportHeight,
  );

  // Use affine transform when calibration completed and mirror polarity matches cleanly
  const mirrorFlippedAfterCal =
    typeof calibration.calibratedWithMirrored === 'boolean' &&
    calibration.calibratedWithMirrored !== mirrored;
  const calVisualX = mirrorFlippedAfterCal ? 1 - coverVisual.x : coverVisual.x;

  let calibrated: CalibratedMovementPoint;
  let mappingMode: UnifiedMapResult['mappingMode'];

  if (calibration.completed && calibration.affineTransform) {
    const rawAff = applyAffineTransform(calibration.affineTransform, calVisualX, coverVisual.y);
    // Apply user movementRange cleanly around center
    const safeRange = Math.max(0.55, Math.min(1.5, movementRange));
    calibrated = {
      space: 'calibrated',
      x: clamp01(0.5 + (rawAff.x - 0.5) / safeRange),
      y: clamp01(0.5 + (rawAff.y - 0.5) / safeRange),
    };
    mappingMode = 'affine';
  } else if (calibration.completed) {
    calibrated = mirroredVisualToCalibrated(
      calVisualX,
      coverVisual.y,
      calibration.reachBounds,
      movementRange,
    );
    mappingMode = 'bounds';
  } else {
    // Uncalibrated: align cursor 1:1 with the displayed object-cover index fingertip
    // so the cursor dot sits directly on the user's real finger instead of drifting via arbitrary bounds.
    const safeRange = Math.max(0.55, Math.min(1.5, movementRange));
    calibrated = {
      space: 'calibrated',
      x: clamp01(0.5 + (coverVisual.x - 0.5) / safeRange),
      y: clamp01(0.5 + (coverVisual.y - 0.5) / safeRange),
    };
    mappingMode = 'cover_direct';
  }

  const normalized = calibratedToNormalizedViewport(calibrated, {
    sensitivity,
    acceleration,
    precisionMode,
  });

  return {
    coverVisual,
    calibrated,
    normalized,
    mappingMode,
  };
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
