import type { NormalizedLandmark } from '../../../core/types';
import { getBooleanParam, getNumberParam } from '../../EffectSettings';
import type { CoverProjection, PlayCamEffectModule } from '../../types';

interface BoxRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  label: string;
  sublabel: string;
  color: string;
  accent: string;
}

const smoothedBoxes = new Map<string, { x0: number; y0: number; x1: number; y1: number }>();

function computeBox(
  landmarks: readonly NormalizedLandmark[],
  projection: CoverProjection,
  paddingPx: number,
  minVis = 0,
): { x0: number; y0: number; x1: number; y1: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const lm of landmarks) {
    if (minVis > 0 && (lm.visibility ?? 1) < minVis) continue;
    const p = projection.project(lm.x, lm.y);
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    count++;
  }

  if (count < 2 || !Number.isFinite(minX)) return null;
  return {
    x0: minX - paddingPx,
    y0: minY - paddingPx,
    x1: maxX + paddingPx,
    y1: maxY + paddingPx,
  };
}

function smoothRect(
  key: string,
  target: { x0: number; y0: number; x1: number; y1: number },
  dt: number,
): { x0: number; y0: number; x1: number; y1: number } {
  const prev = smoothedBoxes.get(key);
  if (!prev) {
    smoothedBoxes.set(key, { ...target });
    return target;
  }
  const alpha = 1 - Math.exp(-16 * dt);
  const next = {
    x0: prev.x0 + (target.x0 - prev.x0) * alpha,
    y0: prev.y0 + (target.y0 - prev.y0) * alpha,
    x1: prev.x1 + (target.x1 - prev.x1) * alpha,
    y1: prev.y1 + (target.y1 - prev.y1) * alpha,
  };
  smoothedBoxes.set(key, next);
  return next;
}

export const boxesEffect: PlayCamEffectModule = {
  id: 'boxes',
  name: 'BOXES',
  description: 'Smooth tracking bounding boxes with corner reticles around detected hands, faces, and bodies.',
  category: 'tracking',
  group: 'initial',
  iconKey: 'boxes',
  requiredModels: ['hand', 'face', 'pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Runs Hand, Face, and Pose Landmarkers simultaneously.',
  parameters: [
    { kind: 'range', key: 'padding', label: 'Box padding', min: 6, max: 48, step: 2, defaultValue: 20 },
    { kind: 'range', key: 'lineWidth', label: 'Border weight', min: 1, max: 4, step: 0.5, defaultValue: 2 },
    { kind: 'toggle', key: 'showHands', label: 'Track hands', defaultValue: true },
    { kind: 'toggle', key: 'showFaces', label: 'Track faces', defaultValue: true },
    { kind: 'toggle', key: 'showBodies', label: 'Track bodies', defaultValue: true },
    { kind: 'toggle', key: 'showMetrics', label: 'Show coordinates', defaultValue: true },
  ],
  lifecycle: {
    onDeactivate: () => smoothedBoxes.clear(),
    onReset: () => smoothedBoxes.clear(),
    onCleanup: () => smoothedBoxes.clear(),
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    const pad = getNumberParam(params, 'padding', 20);
    const lineWidth = getNumberParam(params, 'lineWidth', 2);
    const showHands = getBooleanParam(params, 'showHands', true);
    const showFaces = getBooleanParam(params, 'showFaces', true);
    const showBodies = getBooleanParam(params, 'showBodies', true);
    const showMetrics = getBooleanParam(params, 'showMetrics', true);

    const activeKeys = new Set<string>();
    const boxes: BoxRect[] = [];

    if (vision) {
      if (showBodies) {
        vision.poses.forEach((pose, idx) => {
          const raw = computeBox(pose.landmarks, projection, pad * 0.9, 0.35);
          if (!raw) return;
          const key = `body-${idx}`;
          activeKeys.add(key);
          const rect = smoothRect(key, raw, deltaSeconds);
          boxes.push({
            ...rect,
            label: `BODY ${idx + 1}`,
            sublabel: '33 PTS',
            color: 'rgba(139, 146, 126, 0.88)',
            accent: '#8B927E',
          });
        });
      }

      if (showFaces) {
        vision.faces.forEach((face, idx) => {
          const raw = computeBox(face.landmarks, projection, pad * 0.75);
          if (!raw) return;
          const key = `face-${idx}`;
          activeKeys.add(key);
          const rect = smoothRect(key, raw, deltaSeconds);
          const orient = face.headOrientation;
          boxes.push({
            ...rect,
            label: `FACE ${idx + 1}`,
            sublabel: orient ? `Y:${orient.yaw}° P:${orient.pitch}°` : '478 PTS',
            color: 'rgba(241, 237, 228, 0.92)',
            accent: '#F1EDE4',
          });
        });
      }

      if (showHands) {
        vision.hands.forEach((hand, idx) => {
          const raw = computeBox(hand.landmarks, projection, pad);
          if (!raw) return;
          const key = `hand-${idx}`;
          activeKeys.add(key);
          const rect = smoothRect(key, raw, deltaSeconds);
          boxes.push({
            ...rect,
            label: `${hand.handedness.toUpperCase()} HAND`,
            sublabel: `${Math.round(hand.confidence * 100)}%`,
            color: 'rgba(216, 121, 77, 0.95)',
            accent: '#D8794D',
          });
        });
      }
    }

    // Prune stale smoothing entries
    for (const key of smoothedBoxes.keys()) {
      if (!activeKeys.has(key)) smoothedBoxes.delete(key);
    }

    if (boxes.length === 0) {
      // Gentle scanning reticle so the user knows BOXES is live & waiting
      const cx = w * 0.5;
      const cy = h * 0.5;
      const size = Math.min(w, h) * 0.24 + Math.sin(timeSeconds * 1.8) * 6;
      const x0 = cx - size;
      const y0 = cy - size * 0.78;
      const x1 = cx + size;
      const y1 = cy + size * 0.78;
      const cl = 22;

      ctx.strokeStyle = 'rgba(216, 121, 77, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.setLineDash([]);

      ctx.strokeStyle = 'rgba(216, 121, 77, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + cl); ctx.lineTo(x0, y0); ctx.lineTo(x0 + cl, y0);
      ctx.moveTo(x1 - cl, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + cl);
      ctx.moveTo(x1, y1 - cl); ctx.lineTo(x1, y1); ctx.lineTo(x1 - cl, y1);
      ctx.moveTo(x0 + cl, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - cl);
      ctx.stroke();

      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(241, 237, 228, 0.72)';
      const msg = 'SCANNING FOR SUBJECTS…';
      ctx.fillText(msg, cx - ctx.measureText(msg).width * 0.5, y1 + 22);
      return;
    }

    for (const box of boxes) {
      const bw = Math.max(24, box.x1 - box.x0);
      const bh = Math.max(24, box.y1 - box.y0);
      const cl = Math.min(26, Math.min(bw, bh) * 0.25);
      const cx = (box.x0 + box.x1) * 0.5;
      const cy = (box.y0 + box.y1) * 0.5;

      // Faint inner tint
      ctx.fillStyle = box.color.replace(/[\d.]+\)$/, '0.07)');
      ctx.fillRect(box.x0, box.y0, bw, bh);

      // Subtle dashed perimeter
      ctx.strokeStyle = box.color.replace(/[\d.]+\)$/, '0.35)');
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.strokeRect(box.x0, box.y0, bw, bh);
      ctx.setLineDash([]);

      // Solid corner brackets
      ctx.strokeStyle = box.color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(box.x0, box.y0 + cl); ctx.lineTo(box.x0, box.y0); ctx.lineTo(box.x0 + cl, box.y0);
      ctx.moveTo(box.x1 - cl, box.y0); ctx.lineTo(box.x1, box.y0); ctx.lineTo(box.x1, box.y0 + cl);
      ctx.moveTo(box.x1, box.y1 - cl); ctx.lineTo(box.x1, box.y1); ctx.lineTo(box.x1 - cl, box.y1);
      ctx.moveTo(box.x0 + cl, box.y1); ctx.lineTo(box.x0, box.y1); ctx.lineTo(box.x0, box.y1 - cl);
      ctx.stroke();

      // Animated horizontal scan bar inside box
      const scanY = box.y0 + ((Math.sin(timeSeconds * 2.1) * 0.5 + 0.5) * bh);
      const scanGrad = ctx.createLinearGradient(box.x0, scanY, box.x1, scanY);
      scanGrad.addColorStop(0, 'rgba(216, 121, 77, 0)');
      scanGrad.addColorStop(0.5, box.color.replace(/[\d.]+\)$/, '0.38)'));
      scanGrad.addColorStop(1, 'rgba(216, 121, 77, 0)');
      ctx.strokeStyle = scanGrad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(box.x0 + 2, scanY);
      ctx.lineTo(box.x1 - 2, scanY);
      ctx.stroke();

      // Center crosshair
      ctx.strokeStyle = box.accent;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy); ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5); ctx.lineTo(cx, cy + 5);
      ctx.stroke();

      // Top label tag
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const labelText = `${box.label}  ${box.sublabel}`;
      const tw = ctx.measureText(labelText).width;
      const tagY = Math.max(22, box.y0 - 6);
      ctx.fillStyle = 'rgba(23, 23, 21, 0.88)';
      ctx.fillRect(box.x0, tagY - 15, tw + 12, 18);
      ctx.fillStyle = box.accent;
      ctx.fillText(labelText, box.x0 + 6, tagY - 2);

      // Optional bottom metrics
      if (showMetrics) {
        const metrics = `${Math.round(bw)}×${Math.round(bh)}px  (${Math.round(cx)},${Math.round(cy)})`;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(241, 237, 228, 0.80)';
        ctx.fillText(metrics, box.x0 + 2, Math.min(h - 8, box.y1 + 13));
      }
    }
  },
};
