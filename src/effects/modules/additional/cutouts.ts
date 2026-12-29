import type { NormalizedLandmark } from '../../../core/types';
import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

function drawVideoCropWindow(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  mirrored: boolean,
  srcCenterNx: number,
  srcCenterNy: number,
  cropFrac: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  label: string,
): void {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (vw <= 0 || vh <= 0) return;

  const side = Math.min(vw, vh) * cropFrac;
  const sx = Math.max(0, Math.min(vw - side, srcCenterNx * vw - side * 0.5));
  const sy = Math.max(0, Math.min(vh - side, srcCenterNy * vh - side * 0.5));

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(dstX, dstY, dstW, dstH, 12);
  ctx.clip();

  if (mirrored) {
    ctx.translate(dstX + dstW, dstY);
    ctx.scale(-1, 1);
    ctx.drawImage(video, sx, sy, side, side, 0, 0, dstW, dstH);
  } else {
    ctx.drawImage(video, sx, sy, side, side, dstX, dstY, dstW, dstH);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(dstX, dstY, dstW, dstH, 12);
  ctx.stroke();

  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(6, 7, 11, 0.82)';
  ctx.fillRect(dstX + 8, dstY + 8, 86, 18);
  ctx.fillStyle = '#22D3EE';
  ctx.fillText(label, dstX + 14, dstY + 20);
}

function getCenter(lms: readonly NormalizedLandmark[]): { x: number; y: number } {
  let x = 0;
  let y = 0;
  for (const lm of lms) {
    x += lm.x;
    y += lm.y;
  }
  const n = Math.max(1, lms.length);
  return { x: x / n, y: y / n };
}

export const cutoutsEffect: PlayCamEffectModule = {
  id: 'cutouts',
  name: 'CUTOUTS',
  description: 'Floating magnified live video crop windows framed around detected faces and hands.',
  category: 'creative',
  group: 'additional',
  iconKey: 'cutouts',
  requiredModels: ['hand', 'face'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Show your face or hands to pop out live magnified video cutouts.',
  designNote: 'Creative interpretation: extracts mirror-aware square crops straight from the live <video> element into floating picture-in-picture cards.',
  parameters: [
    { kind: 'range', key: 'size', label: 'Window size', min: 110, max: 240, step: 10, defaultValue: 164 },
    { kind: 'range', key: 'zoom', label: 'Crop zoom', min: 0.16, max: 0.45, step: 0.02, defaultValue: 0.28 },
  ],
  render(ctx, context) {
    const { videoElement, vision, projection, params, canvasWidth: w, canvasHeight: h } = context;
    if (!videoElement || videoElement.readyState < 2 || !vision) return;

    const size = getNumberParam(params, 'size', 164);
    const zoom = getNumberParam(params, 'zoom', 0.28);

    const targets: { cx: number; cy: number; label: string }[] = [];
    if (vision.faces[0]) {
      const c = getCenter(vision.faces[0].landmarks);
      targets.push({ cx: c.x, cy: c.y, label: 'FACE CROP' });
    }
    vision.hands.slice(0, 2).forEach((hand, i) => {
      const c = getCenter(hand.landmarks);
      targets.push({ cx: c.x, cy: c.y, label: `HAND ${i + 1}` });
    });

    targets.forEach((t, i) => {
      const px = projection.project(t.cx, t.cy);
      const dstX = Math.max(16, Math.min(w - size - 16, i % 2 === 0 ? 24 : w - size - 24));
      const dstY = Math.max(24, Math.min(h - size - 24, 28 + Math.floor(i / 2) * (size + 18) + (i === 1 ? 0 : 0)));

      // Connector leader line to live tracked subject
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(dstX + size * 0.5, dstY + size * 0.5);
      ctx.lineTo(px.x, px.y);
      ctx.stroke();
      ctx.setLineDash([]);

      drawVideoCropWindow(ctx, videoElement, projection.mirrored, t.cx, t.cy, zoom, dstX, dstY, size, size, t.label);
    });
  },
};
