import type { CoverProjection } from '../types';

/**
 * Draws an image/video/canvas onto ctx using exact object-fit: cover geometry
 * and optional horizontal mirroring so composited masks align pixel-for-pixel
 * with the live <video class="object-cover"> element.
 */
export function drawCoverMirrored(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sourceW: number,
  sourceH: number,
  projection: CoverProjection,
): void {
  if (sourceW <= 0 || sourceH <= 0) return;
  const { width, height, scale, offsetX, offsetY, mirrored } = projection;
  const drawW = sourceW * scale;
  const drawH = sourceH * scale;

  ctx.save();
  if (mirrored) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    const mx = width - (offsetX + drawW);
    ctx.drawImage(source, mx, offsetY, drawW, drawH);
  } else {
    ctx.drawImage(source, offsetX, offsetY, drawW, drawH);
  }
  ctx.restore();
}

/**
 * Draws a mask canvas (whose coordinate space matches the source video)
 * onto the destination canvas with exact cover+mirror alignment.
 */
export function drawMaskAligned(
  ctx: CanvasRenderingContext2D,
  maskCanvas: HTMLCanvasElement,
  projection: CoverProjection,
): void {
  drawCoverMirrored(ctx, maskCanvas, maskCanvas.width, maskCanvas.height, projection);
}

/**
 * Computes a fast downsampled grayscale luminance array for optical motion detection.
 */
export function sampleMotionGrid(
  video: HTMLVideoElement,
  bufferCanvas: HTMLCanvasElement,
  prevLuma: Uint8Array | null,
  cols: number,
  rows: number,
): { luma: Uint8Array; energy: Float32Array; totalMotion: number } {
  if (bufferCanvas.width !== cols || bufferCanvas.height !== rows) {
    bufferCanvas.width = cols;
    bufferCanvas.height = rows;
  }
  const bctx = bufferCanvas.getContext('2d', { willReadFrequently: true });
  const total = cols * rows;
  const luma = new Uint8Array(total);
  const energy = new Float32Array(total);
  if (!bctx) return { luma, energy, totalMotion: 0 };

  bctx.drawImage(video, 0, 0, cols, rows);
  const data = bctx.getImageData(0, 0, cols, rows).data;
  let sum = 0;

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const g = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    luma[i] = g;
    if (prevLuma && prevLuma.length === total) {
      const diff = Math.abs(g - prevLuma[i]) / 255;
      const e = diff > 0.06 ? diff : 0;
      energy[i] = e;
      sum += e;
    }
  }

  return { luma, energy, totalMotion: sum / total };
}
