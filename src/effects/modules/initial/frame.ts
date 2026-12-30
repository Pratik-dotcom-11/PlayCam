import { getBooleanParam, getNumberParam, getStringParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

function getFramePalette(style: string): { primary: string; secondary: string; soft: string } {
  if (style === 'cinema') {
    return {
      primary: 'rgba(241, 237, 228, 0.88)',
      secondary: 'rgba(216, 162, 86, 0.68)',
      soft: 'rgba(241, 237, 228, 0.22)',
    };
  }
  if (style === 'violet') {
    return {
      primary: 'rgba(139, 146, 126, 0.92)',
      secondary: 'rgba(198, 212, 123, 0.72)',
      soft: 'rgba(139, 146, 126, 0.28)',
    };
  }
  return {
    primary: 'rgba(216, 121, 77, 0.92)',
    secondary: 'rgba(198, 212, 123, 0.72)',
    soft: 'rgba(216, 121, 77, 0.26)',
  };
}

export const frameEffect: PlayCamEffectModule = {
  id: 'frame',
  name: 'FRAME',
  description: 'Artistic optical viewfinder frame with animated corner brackets and light sweeps.',
  category: 'creative',
  group: 'initial',
  iconKey: 'frame',
  requiredModels: [],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Live camera stream only (no vision model required).',
  parameters: [
    {
      kind: 'select',
      key: 'style',
      label: 'Frame style',
      defaultValue: 'optical',
      options: [
        { label: 'Terracotta Optical', value: 'optical' },
        { label: 'Cinema Letterbox', value: 'cinema' },
        { label: 'Sage & Chartreuse', value: 'violet' },
      ],
    },
    { kind: 'range', key: 'padding', label: 'Frame inset', min: 16, max: 72, step: 2, defaultValue: 32 },
    { kind: 'range', key: 'vignette', label: 'Vignette depth', min: 0, max: 0.9, step: 0.05, defaultValue: 0.35 },
    { kind: 'toggle', key: 'guides', label: 'Rule-of-thirds guides', defaultValue: true },
    { kind: 'toggle', key: 'letterbox', label: 'Cinema bars (2.35:1)', defaultValue: false },
  ],
  render(ctx, context) {
    const { canvasWidth: w, canvasHeight: h, timeSeconds, params } = context;
    const style = getStringParam(params, 'style', 'optical');
    const pad = Math.min(getNumberParam(params, 'padding', 32), Math.min(w, h) * 0.22);
    const vignette = getNumberParam(params, 'vignette', 0.35);
    const showGuides = getBooleanParam(params, 'guides', true);
    const letterbox = getBooleanParam(params, 'letterbox', false);
    const colors = getFramePalette(style);

    // Soft atmospheric vignette
    if (vignette > 0.01) {
      const grad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.28,
        w * 0.5,
        h * 0.5,
        Math.hypot(w, h) * 0.58,
      );
      grad.addColorStop(0, 'rgba(18, 18, 16, 0)');
      grad.addColorStop(1, `rgba(18, 18, 16, ${vignette})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // Optional cinema bars
    let topEdge = pad;
    let bottomEdge = h - pad;
    if (letterbox) {
      const targetH = w / 2.35;
      const barH = Math.max(0, (h - targetH) * 0.5);
      if (barH > 4) {
        ctx.fillStyle = 'rgba(18, 18, 16, 0.92)';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
        topEdge = Math.max(pad, barH + 14);
        bottomEdge = Math.min(h - pad, h - barH - 14);
      }
    }

    const x0 = pad;
    const y0 = topEdge;
    const fw = Math.max(40, w - pad * 2);
    const fh = Math.max(40, bottomEdge - topEdge);
    const x1 = x0 + fw;
    const y1 = y0 + fh;

    // Fine outer border
    ctx.strokeStyle = colors.soft;
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, fw, fh);

    // Animated light sweep traveling along top & bottom rails
    const sweepT = (timeSeconds * 0.28) % 1;
    const sweepX = x0 + sweepT * fw;
    const sweepLen = Math.min(180, fw * 0.28);

    const topGrad = ctx.createLinearGradient(sweepX - sweepLen, y0, sweepX + sweepLen, y0);
    topGrad.addColorStop(0, 'rgba(255,255,255,0)');
    topGrad.addColorStop(0.5, colors.primary);
    topGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = topGrad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.max(x0, sweepX - sweepLen), y0);
    ctx.lineTo(Math.min(x1, sweepX + sweepLen), y0);
    ctx.stroke();

    const botX = x1 - sweepT * fw;
    const botGrad = ctx.createLinearGradient(botX - sweepLen, y1, botX + sweepLen, y1);
    botGrad.addColorStop(0, 'rgba(255,255,255,0)');
    botGrad.addColorStop(0.5, colors.secondary);
    botGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = botGrad;
    ctx.beginPath();
    ctx.moveTo(Math.max(x0, botX - sweepLen), y1);
    ctx.lineTo(Math.min(x1, botX + sweepLen), y1);
    ctx.stroke();

    // Subtle rule-of-thirds guides + center reticle
    if (showGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(241, 237, 228, 0.12)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(x0 + fw / 3, y0);
      ctx.lineTo(x0 + fw / 3, y1);
      ctx.moveTo(x0 + (fw * 2) / 3, y0);
      ctx.lineTo(x0 + (fw * 2) / 3, y1);
      ctx.moveTo(x0, y0 + fh / 3);
      ctx.lineTo(x1, y0 + fh / 3);
      ctx.moveTo(x0, y0 + (fh * 2) / 3);
      ctx.lineTo(x1, y0 + (fh * 2) / 3);
      ctx.stroke();
      ctx.restore();
    }

    // Center optical ring subtly breathing
    const cx = w * 0.5;
    const cy = (y0 + y1) * 0.5;
    const pulse = 1 + Math.sin(timeSeconds * 1.8) * 0.08;
    const reticleR = 16 * pulse;
    ctx.strokeStyle = colors.soft;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, reticleR, 0, Math.PI * 2);
    ctx.moveTo(cx - reticleR - 8, cy);
    ctx.lineTo(cx - reticleR + 3, cy);
    ctx.moveTo(cx + reticleR - 3, cy);
    ctx.lineTo(cx + reticleR + 8, cy);
    ctx.moveTo(cx, cy - reticleR - 8);
    ctx.lineTo(cx, cy - reticleR + 3);
    ctx.moveTo(cx, cy + reticleR - 3);
    ctx.lineTo(cx, cy + reticleR + 8);
    ctx.stroke();

    // Articulated corner brackets
    const cornerLen = Math.min(40, Math.min(fw, fh) * 0.12) + Math.sin(timeSeconds * 2.2) * 2.5;
    ctx.strokeStyle = colors.primary;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'square';
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0, y0 + cornerLen);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + cornerLen, y0);
    // Top-right
    ctx.moveTo(x1 - cornerLen, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, y0 + cornerLen);
    // Bottom-right
    ctx.moveTo(x1, y1 - cornerLen);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 - cornerLen, y1);
    // Bottom-left
    ctx.moveTo(x0 + cornerLen, y1);
    ctx.lineTo(x0, y1);
    ctx.lineTo(x0, y1 - cornerLen);
    ctx.stroke();

    // Minimal optical scale ticks on left & right rails
    ctx.strokeStyle = colors.soft;
    ctx.lineWidth = 1;
    const ticks = 9;
    ctx.beginPath();
    for (let i = 1; i < ticks; i++) {
      const ty = y0 + (fh * i) / ticks;
      const len = i === Math.floor(ticks / 2) ? 12 : 6;
      ctx.moveTo(x0 + 6, ty);
      ctx.lineTo(x0 + 6 + len, ty);
      ctx.moveTo(x1 - 6, ty);
      ctx.lineTo(x1 - 6 - len, ty);
    }
    ctx.stroke();

    // Clean corner typography
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(241, 237, 228, 0.80)';
    ctx.fillText('PLAYCAM OPTICAL', x0 + 12, y0 + 20);
    const aspectLabel = letterbox ? '2.35:1' : `${Math.round(w)}×${Math.round(h)}`;
    const tw = ctx.measureText(aspectLabel).width;
    ctx.fillText(aspectLabel, x1 - tw - 12, y1 - 12);
  },
};
