import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const MAX_BUFFER = 16;
let ringBuffer: HTMLCanvasElement[] = [];
let writeIdx = 0;
let captureAccum = 0;

function ensureSlot(index: number, w: number, h: number): HTMLCanvasElement {
  let c = ringBuffer[index];
  if (!c) {
    c = document.createElement('canvas');
    ringBuffer[index] = c;
  }
  const targetW = Math.max(160, Math.min(480, Math.round(w * 0.45)));
  const targetH = Math.max(90, Math.round((targetW * h) / Math.max(1, w)));
  if (c.width !== targetW || c.height !== targetH) {
    c.width = targetW;
    c.height = targetH;
  }
  return c;
}

function clearBuffer(): void {
  ringBuffer = [];
  writeIdx = 0;
  captureAccum = 0;
}

export const clonesEffect: PlayCamEffectModule = {
  id: 'clones',
  name: 'CLONES',
  description: 'Layered delayed echo frames of your live camera feed trailing your movement.',
  category: 'creative',
  group: 'additional',
  iconKey: 'clones',
  requiredModels: [],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Move across the camera view to leave translucent motion echoes.',
  designNote: 'Creative interpretation: maintains a compact offscreen ring-buffer of scaled video snapshots drawn with offset trails and screen blending.',
  parameters: [
    { kind: 'range', key: 'count', label: 'Clone count', min: 2, max: 5, step: 1, defaultValue: 3 },
    { kind: 'range', key: 'offset', label: 'Trail offset', min: 0, max: 56, step: 4, defaultValue: 24 },
    { kind: 'range', key: 'interval', label: 'Delay step (ms)', min: 60, max: 220, step: 20, defaultValue: 100 },
  ],
  lifecycle: {
    onDeactivate: clearBuffer,
    onReset: clearBuffer,
    onCleanup: clearBuffer,
  },
  render(ctx, context) {
    const { videoElement, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    if (!videoElement || videoElement.readyState < 2) return;

    const count = Math.max(2, Math.min(5, Math.round(getNumberParam(params, 'count', 3))));
    const offset = getNumberParam(params, 'offset', 24);
    const intervalSec = getNumberParam(params, 'interval', 100) / 1000;

    captureAccum += deltaSeconds;
    if (captureAccum >= intervalSec || ringBuffer.length === 0) {
      captureAccum = 0;
      const slot = ensureSlot(writeIdx, w, h);
      const sctx = slot.getContext('2d');
      if (sctx) {
        sctx.clearRect(0, 0, slot.width, slot.height);
        if (projection.mirrored) {
          sctx.save();
          sctx.translate(slot.width, 0);
          sctx.scale(-1, 1);
          sctx.drawImage(videoElement, 0, 0, slot.width, slot.height);
          sctx.restore();
        } else {
          sctx.drawImage(videoElement, 0, 0, slot.width, slot.height);
        }
      }
      writeIdx = (writeIdx + 1) % MAX_BUFFER;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 1; i <= count; i++) {
      const idx = (writeIdx - 1 - i + MAX_BUFFER * 4) % MAX_BUFFER;
      const frame = ringBuffer[idx];
      if (!frame) continue;

      const shiftX = (i - (count + 1) * 0.5) * offset;
      const alpha = 0.48 * (1 - (i - 1) / (count + 0.6));
      ctx.globalAlpha = Math.max(0.08, alpha);
      ctx.drawImage(frame, shiftX, 0, w, h);
    }
    ctx.restore();
  },
};
