import type { NormalizedLandmark } from '../core/types';
import { buildCoverProjection } from '../effects';
import type {
  AirCalibrationBounds,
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
 * Explicit conversion: Camera Normalized Space -> Viewport Normalized Space [0..1].
 * Applies mirroring (so right hand movement goes right on screen) and calibrated reach bounds.
 */
export function cameraToNormalizedViewport(
  point: CameraNormalizedPoint,
  mirrored: boolean,
  bounds: AirCalibrationBounds,
): NormalizedViewportPoint {
  const visualX = mirrored ? 1 - point.x : point.x;
  const visualY = point.y;

  const spanX = Math.max(0.18, bounds.maxX - bounds.minX);
  const spanY = Math.max(0.18, bounds.maxY - bounds.minY);

  const mappedX = clamp01((visualX - bounds.minX) / spanX);
  const mappedY = clamp01((visualY - bounds.minY) / spanY);

  return {
    space: 'normalized',
    x: mappedX,
    y: mappedY,
  };
}

/**
 * Explicit conversion: Viewport Normalized Space [0..1] -> Screen Pixel Space.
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
    x: Math.round(clamp01(point.x) * safeW),
    y: Math.round(clamp01(point.y) * safeH),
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
