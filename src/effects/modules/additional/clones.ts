import { getNumberParam, getStringParam } from '../../EffectSettings';
import { drawCoverMirrored } from '../../helpers/compositing';
import type { PlayCamEffectModule } from '../../types';

const MAX_BUFFER = 20;
let ringBuffer: HTMLCanvasElement[] = [];
let tintCanvas: HTMLCanvasElement | null = null;
let writeIdx = 0;
let captureAccum = 0;

function ensureSlot(index: number, w: number, h: number): HTMLCanvasElement {
  let c = ringBuffer[index];
  if (!c) {
    c = document.createElement('canvas');
    ringBuffer[index] = c;
  }
  const targetW = Math.max(180, Math.min(520, Math.round(w * 0.5)));
  const targetH = Math.max(100, Math.round((targetW * h) / Math.max(1, w)));
  if (c.width !== targetW || c.height !== targetH) {
    c.width = targetW;
    c.height = targetH;
  }
  return c;
}

function clearBuffer(): void {
  ringBuffer = [];
  tintCanvas = null;
  writeIdx = 0;
  captureAccum = 0;
}

export const clonesEffect: PlayCamEffectModule = {
  id: 'clones',
  name: 'CLONES',
  description: 'Delayed visual copies and chromatic motion trails composited from live frame history.',
  category: 'creative',
  group: 'additional',
  iconKey: 'clones',
  requiredModels: [],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Move across the camera view to leave layered delayed clones.',
  designNote: 'Maintains a compact offscreen ring-buffer of cover-aligned video snapshots composited with temporal delay, horizontal offsets, and color tinting.',
  parameters: [
    { kind: 'range', key: 'count', label: 'Clone count', min: 2, max: 6, step: 1, defaultValue: 4 },
    { kind: 'range', key: 'offset', label: 'Horizontal spread', min: 0, max: 64, step: 4, defaultValue: 26 },
    { kind: 'range', key: 'interval', label: 'Delay step (ms)', min: 50, max: 220, step: 10, defaultValue: 90 },
    {
      kind: 'select',
      key: 'palette',
      label: 'Echo tint',
      defaultValue: 'chromatic',
      options: [
        { label: 'Warm Terracotta/Chartreuse', value: 'chromatic' },
        { label: 'Natural Ghost', value: 'natural' },
        { label: 'RGB Split', value: 'rgb' },
      ],
    },
  ],
  lifecycle: {
    onDeactivate: clearBuffer,
    onReset: clearBuffer,
    onCleanup: clearBuffer,
  },
  render(ctx, context) {
    const { videoElement, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    if (!videoElement || videoElement.readyState < 2) return;

    const count = Math.max(2, Math.min(6, Math.round(getNumberParam(params, 'count', 4))));
    const offset = getNumberParam(params, 'offset', 26);
    const intervalSec = getNumberParam(params, 'interval', 90) / 1000;
    const palette = getStringParam(params, 'palette', 'chromatic');

    captureAccum += deltaSeconds;
    if (captureAccum >= intervalSec || ringBuffer.length === 0) {
      captureAccum = 0;
      const slot = ensureSlot(writeIdx, w, h);
      const sctx = slot.getContext('2d');
      if (sctx) {
        const subProj = {
          ...projection,
          width: slot.width,
          height: slot.height,
          scale: projection.scale * (slot.width / Math.max(1, w)),
          offsetX: projection.offsetX * (slot.width / Math.max(1, w)),
          offsetY: projection.offsetY * (slot.height / Math.max(1, h)),
        };
        sctx.clearRect(0, 0, slot.width, slot.height);
        drawCoverMirrored(sctx, videoElement, videoElement.videoWidth, videoElement.videoHeight, subProj);
      }
      writeIdx = (writeIdx + 1) % MAX_BUFFER;
    }

    const tintPalette =
      palette === 'rgb'
        ? ['rgba(212, 98, 76, 0.35)', 'rgba(139, 146, 126, 0.32)', 'rgba(241, 237, 228, 0.28)']
        : ['rgba(216, 121, 77, 0.34)', 'rgba(198, 212, 123, 0.32)', 'rgba(216, 162, 86, 0.26)'];

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 1; i <= count; i++) {
      const idx = (writeIdx - 1 - i + MAX_BUFFER * 4) % MAX_BUFFER;
      const frame = ringBuffer[idx];
      if (!frame) continue;

      const shiftX = (i - (count + 1) * 0.5) * offset;
      const alpha = 0.56 * (1 - (i - 1) / (count + 0.5));
      ctx.globalAlpha = Math.max(0.08, alpha);

      if (palette === 'natural') {
        ctx.drawImage(frame, shiftX, 0, w, h);
      } else {
        if (!tintCanvas) tintCanvas = document.createElement('canvas');
        if (tintCanvas.width !== frame.width || tintCanvas.height !== frame.height) {
          tintCanvas.width = frame.width;
          tintCanvas.height = frame.height;
        }
        const tctx = tintCanvas.getContext('2d');
        if (tctx) {
          tctx.clearRect(0, 0, tintCanvas.width, tintCanvas.height);
          tctx.drawImage(frame, 0, 0);
          tctx.globalCompositeOperation = 'source-atop';
          tctx.fillStyle = tintPalette[(i - 1) % tintPalette.length];
          tctx.fillRect(0, 0, tintCanvas.width, tintCanvas.height);
          tctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(tintCanvas, shiftX, 0, w, h);
        }
      }
    }
    ctx.restore();
  },
};
