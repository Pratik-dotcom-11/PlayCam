import type { GestureFrameSnapshot, VisionFrame } from '../core/types';
import type { EffectManager } from './EffectManager';
import type { CoverProjection, PlayCamEffectModule } from './types';

/**
 * Computes exact object-fit: cover mapping so normalized MediaPipe landmarks align
 * pixel-perfectly over the <video class="object-cover"> preview regardless of aspect ratio.
 */
export function buildCoverProjection(
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
  mirrored: boolean,
): CoverProjection {
  const safeVW = videoWidth > 0 ? videoWidth : canvasWidth;
  const safeVH = videoHeight > 0 ? videoHeight : canvasHeight;
  const scale = Math.max(canvasWidth / safeVW, canvasHeight / safeVH);
  const drawW = safeVW * scale;
  const drawH = safeVH * scale;
  const offsetX = (canvasWidth - drawW) / 2;
  const offsetY = (canvasHeight - drawH) / 2;

  return {
    width: canvasWidth,
    height: canvasHeight,
    videoWidth: safeVW,
    videoHeight: safeVH,
    scale,
    offsetX,
    offsetY,
    mirrored,
    project(nx: number, ny: number) {
      const px = nx * safeVW * scale + offsetX;
      return {
        x: mirrored ? canvasWidth - px : px,
        y: ny * safeVH * scale + offsetY,
      };
    },
  };
}

/**
 * Executes the active PlayCamEffectModule safely inside a saved canvas state.
 */
export class EffectRenderer {
  private lastTimestampMs = 0;

  public renderFrame(options: {
    readonly ctx: CanvasRenderingContext2D;
    readonly canvasWidth: number;
    readonly canvasHeight: number;
    readonly manager: EffectManager;
    readonly videoElement: HTMLVideoElement | null;
    readonly vision: VisionFrame | null;
    readonly gestures?: GestureFrameSnapshot | null;
    readonly mirrored: boolean;
    readonly nowMs: number;
    readonly effectOverride?: PlayCamEffectModule | null;
  }): void {
    const {
      ctx,
      canvasWidth,
      canvasHeight,
      manager,
      videoElement,
      vision,
      gestures = null,
      mirrored,
      nowMs,
      effectOverride,
    } = options;

    const deltaSeconds =
      this.lastTimestampMs > 0
        ? Math.min(0.06, Math.max(0.001, (nowMs - this.lastTimestampMs) / 1000))
        : 1 / 60;
    this.lastTimestampMs = nowMs;

    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    const activeEffect = effectOverride ?? manager.getActiveEffect();
    if (!activeEffect) return;

    const videoW = vision?.videoWidth || videoElement?.videoWidth || canvasWidth;
    const videoH = vision?.videoHeight || videoElement?.videoHeight || canvasHeight;
    const projection = buildCoverProjection(canvasWidth, canvasHeight, videoW, videoH, mirrored);
    const params = manager.getSettings(activeEffect.id);

    ctx.save();
    try {
      activeEffect.render(ctx, {
        canvasWidth,
        canvasHeight,
        timeSeconds: nowMs / 1000,
        deltaSeconds,
        videoElement,
        vision,
        gestures,
        params,
        projection,
        registerCleanup: (fn) => manager.cleanup.register(activeEffect.id, fn),
      });
    } catch (error) {
      console.error(`[EffectRenderer] render error in "${activeEffect.id}"`, error);
    } finally {
      ctx.restore();
    }
  }

  public resetClock(): void {
    this.lastTimestampMs = 0;
  }
}
