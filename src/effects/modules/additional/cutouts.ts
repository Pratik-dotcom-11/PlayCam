import { getNumberParam, getStringParam } from '../../EffectSettings';
import { drawCoverMirrored, drawMaskAligned } from '../../helpers/compositing';
import type { PlayCamEffectModule } from '../../types';

let personCanvas: HTMLCanvasElement | null = null;
let silhouetteCanvas: HTMLCanvasElement | null = null;

function ensureLayer(canvas: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = canvas ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function cleanupCutouts(): void {
  personCanvas = null;
  silhouetteCanvas = null;
}

export const cutoutsEffect: PlayCamEffectModule = {
  id: 'cutouts',
  name: 'CUTOUTS',
  description: 'Separates you from the background into layered posterized cutout compositions.',
  category: 'creative',
  group: 'additional',
  iconKey: 'cutouts',
  requiredModels: ['pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Stand or sit in view so Pose segmentation separates your silhouette from the background.',
  designNote: 'Uses MediaPipe Pose segmentation masks to isolate the live subject and composite offset graphic echoes over stylized backdrops.',
  parameters: [
    {
      kind: 'select',
      key: 'backdrop',
      label: 'Backdrop style',
      defaultValue: 'obsidian-grid',
      options: [
        { label: 'Obsidian Grid', value: 'obsidian-grid' },
        { label: 'Split Duotone', value: 'duotone' },
        { label: 'Dimmed Live', value: 'dim-live' },
      ],
    },
    { kind: 'range', key: 'layers', label: 'Shadow layers', min: 1, max: 4, step: 1, defaultValue: 3 },
    { kind: 'range', key: 'offset', label: 'Layer offset', min: 8, max: 48, step: 4, defaultValue: 22 },
  ],
  lifecycle: {
    onCleanup: cleanupCutouts,
  },
  render(ctx, context) {
    const { videoElement, vision, projection, params, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    if (!videoElement || videoElement.readyState < 2) return;

    const backdrop = getStringParam(params, 'backdrop', 'obsidian-grid');
    const layers = Math.max(1, Math.min(4, Math.round(getNumberParam(params, 'layers', 3))));
    const offset = getNumberParam(params, 'offset', 22);

    const mask = vision?.segmentationMaskCanvas;
    if (!mask) {
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.82)';
      const label = 'SEPARATING SUBJECT FROM BACKGROUND…';
      ctx.fillText(label, w * 0.5 - ctx.measureText(label).width * 0.5, h - 48);
      return;
    }

    // 1. Replace or dim background behind the separated person
    if (backdrop === 'obsidian-grid') {
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#070A14');
      bgGrad.addColorStop(1, '#121226');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.lineWidth = 1;
      const step = 42;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Subtle animated horizon accent band
      const bandY = h * 0.52 + Math.sin(timeSeconds * 0.7) * 18;
      const bandGrad = ctx.createLinearGradient(0, bandY, w, bandY);
      bandGrad.addColorStop(0, 'rgba(34, 211, 238, 0.12)');
      bandGrad.addColorStop(0.5, 'rgba(139, 92, 246, 0.25)');
      bandGrad.addColorStop(1, 'rgba(34, 211, 238, 0.12)');
      ctx.fillStyle = bandGrad;
      ctx.fillRect(0, bandY - 56, w, 112);
    } else if (backdrop === 'duotone') {
      ctx.fillStyle = '#0B1020';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.62, 0);
      ctx.lineTo(w * 0.36, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(139, 92, 246, 0.22)';
      ctx.beginPath();
      ctx.moveTo(w * 0.62, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.36, h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
      ctx.fillRect(0, 0, w, h);
    }

    // 2. Isolate live subject pixels into reusable offscreen layer
    personCanvas = ensureLayer(personCanvas, w, h);
    const pctx = personCanvas.getContext('2d');
    if (!pctx) return;

    pctx.clearRect(0, 0, w, h);
    pctx.save();
    pctx.globalCompositeOperation = 'source-over';
    drawMaskAligned(pctx, mask, projection);
    pctx.globalCompositeOperation = 'source-in';
    drawCoverMirrored(pctx, videoElement, videoElement.videoWidth, videoElement.videoHeight, projection);
    pctx.restore();

    // 3. Draw offset stylized cutout echo silhouettes behind the live subject
    silhouetteCanvas = ensureLayer(silhouetteCanvas, w, h);
    const sctx = silhouetteCanvas.getContext('2d');
    const colors = ['#22D3EE', '#8B5CF6', '#F43F5E', '#FBBF24'];

    if (sctx) {
      for (let i = layers; i >= 1; i--) {
        sctx.clearRect(0, 0, w, h);
        sctx.save();
        sctx.globalCompositeOperation = 'source-over';
        drawMaskAligned(sctx, mask, projection);
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = colors[(i - 1) % colors.length];
        sctx.fillRect(0, 0, w, h);
        sctx.restore();

        const sway = Math.sin(timeSeconds * 1.4 + i) * 5;
        ctx.save();
        ctx.globalAlpha = 0.55 - (i - 1) * 0.1;
        ctx.drawImage(silhouetteCanvas, -i * offset + sway, i * (offset * 0.25));
        ctx.restore();
      }
    }

    // 4. Composite crisp foreground cutout of the real person on top
    ctx.drawImage(personCanvas, 0, 0);
  },
};
