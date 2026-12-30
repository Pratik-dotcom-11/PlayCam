import { getNumberParam, getStringParam } from '../../EffectSettings';
import { drawCoverMirrored } from '../../helpers/compositing';
import type { PlayCamEffectModule } from '../../types';

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  seed: number;
}

const RINGS: ShockRing[] = [];
let frameCopy: HTMLCanvasElement | null = null;
let prevWristPos: { x: number; y: number } | null = null;
let cooldown = 0;
let spikeIntensity = 0;

function clearHiss(): void {
  RINGS.length = 0;
  prevWristPos = null;
  cooldown = 0;
  spikeIntensity = 0;
}

function cleanupHiss(): void {
  clearHiss();
  frameCopy = null;
}

export const hissEffect: PlayCamEffectModule = {
  id: 'hiss',
  name: 'HISS',
  description: 'Artistic signal distortion, horizontal scanline tear interference, and acoustic wave bursts.',
  category: 'visual',
  group: 'additional',
  iconKey: 'hiss',
  requiredModels: ['hand', 'face'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Open your mouth or flick your hand to spike CRT tear distortion and shockwave rings.',
  designNote: 'Combines live horizontal video slice displacement, RGB interference bands, scanline noise, and radial shockwaves driven by hand speed and jawOpen blendshape.',
  parameters: [
    { kind: 'range', key: 'intensity', label: 'Base interference', min: 0.1, max: 1.5, step: 0.1, defaultValue: 0.65 },
    { kind: 'range', key: 'sensitivity', label: 'Spike sensitivity', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.0 },
    {
      kind: 'select',
      key: 'tone',
      label: 'Signal color',
      defaultValue: 'cyan-rose',
      options: [
        { label: 'Terracotta & Chartreuse', value: 'cyan-rose' },
        { label: 'Amber Static', value: 'amber' },
        { label: 'Monochrome CRT', value: 'mono' },
      ],
    },
  ],
  lifecycle: {
    onDeactivate: clearHiss,
    onReset: clearHiss,
    onCleanup: cleanupHiss,
  },
  render(ctx, context) {
    const { videoElement, vision, projection, params, deltaSeconds, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    const baseIntensity = getNumberParam(params, 'intensity', 0.65);
    const sensitivity = getNumberParam(params, 'sensitivity', 1.0);
    const tone = getStringParam(params, 'tone', 'cyan-rose');

    cooldown = Math.max(0, cooldown - deltaSeconds);
    spikeIntensity = Math.max(0, spikeIntensity - deltaSeconds * 2.2);

    if (vision && cooldown <= 0) {
      const jawOpen = vision.faces[0]?.blendshapes?.jawOpen ?? 0;
      if (jawOpen > 0.42 / sensitivity && vision.faces[0]?.landmarks[14]) {
        const mouth = projection.project(vision.faces[0].landmarks[14].x, vision.faces[0].landmarks[14].y);
        RINGS.push({ x: mouth.x, y: mouth.y, radius: 18, maxRadius: 240, life: 0, maxLife: 0.78, seed: timeSeconds * 7 });
        spikeIntensity = Math.min(1, spikeIntensity + 0.85);
        cooldown = 0.18;
      } else if (vision.hands[0]?.landmarks[9]) {
        const p = projection.project(vision.hands[0].landmarks[9].x, vision.hands[0].landmarks[9].y);
        if (prevWristPos) {
          const speed = Math.hypot(p.x - prevWristPos.x, p.y - prevWristPos.y) / deltaSeconds;
          if (speed > 400 / sensitivity) {
            RINGS.push({ x: p.x, y: p.y, radius: 16, maxRadius: 220, life: 0, maxLife: 0.72, seed: timeSeconds * 11 });
            spikeIntensity = Math.min(1, spikeIntensity + 0.75);
            cooldown = 0.16;
          }
        }
        prevWristPos = p;
      }
    }

    const total = Math.min(1.6, baseIntensity + spikeIntensity);

    // 1. Horizontal scanline tear slices from live video
    if (videoElement && videoElement.readyState >= 2) {
      if (!frameCopy) frameCopy = document.createElement('canvas');
      if (frameCopy.width !== w || frameCopy.height !== h) {
        frameCopy.width = w;
        frameCopy.height = h;
      }
      const fctx = frameCopy.getContext('2d');
      if (fctx) {
        fctx.clearRect(0, 0, w, h);
        drawCoverMirrored(fctx, videoElement, videoElement.videoWidth, videoElement.videoHeight, projection);

        const slices = Math.round(4 + total * 10);
        for (let i = 0; i < slices; i++) {
          const seed = Math.sin(timeSeconds * 31 + i * 17.3);
          if (Math.abs(seed) < 0.35 && spikeIntensity < 0.2) continue;
          const sy = ((Math.abs(Math.sin(timeSeconds * 11 + i * 4.7))) * h) | 0;
          const sh = Math.max(4, Math.min(34, Math.round(8 + Math.abs(seed) * 20 * total)));
          const shiftX = seed * 36 * total;
          ctx.save();
          ctx.globalAlpha = Math.min(0.85, 0.35 + total * 0.3);
          ctx.drawImage(frameCopy, 0, sy, w, sh, shiftX, sy, w, sh);
          ctx.restore();
        }
      }
    }

    // 2. CRT scanlines & subtle rolling interference bar
    ctx.fillStyle = 'rgba(18, 18, 16, 0.22)';
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1);
    }

    const rollY = (timeSeconds * 150) % h;
    const barColor =
      tone === 'amber'
        ? 'rgba(216, 162, 86, 0.14)'
        : tone === 'mono'
          ? 'rgba(241, 237, 228, 0.12)'
          : 'rgba(216, 121, 77, 0.14)';
    const barGrad = ctx.createLinearGradient(0, rollY - 40, 0, rollY + 40);
    barGrad.addColorStop(0, 'rgba(0,0,0,0)');
    barGrad.addColorStop(0.5, barColor);
    barGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, rollY - 40, w, 80);

    // 3. Static hiss grain speckles
    const grainCount = Math.round(36 + total * 60);
    ctx.fillStyle = tone === 'amber' ? 'rgba(216, 162, 86, 0.35)' : 'rgba(241, 237, 228, 0.32)';
    for (let g = 0; g < grainCount; g++) {
      const gx = ((Math.sin(timeSeconds * 97 + g * 12.9898) * 43758.5453) % 1 + 1) % 1 * w;
      const gy = ((Math.sin(timeSeconds * 53 + g * 78.233) * 43758.5453) % 1 + 1) % 1 * h;
      const gw = 4 + (g % 5) * 6;
      ctx.fillRect(gx, gy, gw, 1.5);
    }

    // 4. Radial spiky acoustic shockwaves
    for (let i = RINGS.length - 1; i >= 0; i--) {
      const r = RINGS[i];
      r.life += deltaSeconds;
      if (r.life >= r.maxLife) {
        RINGS.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const curR = r.radius + (r.maxRadius - r.radius) * Math.pow(t, 0.75);
      const alpha = (1 - t) * 0.92;
      const colorA =
        tone === 'amber' ? `rgba(216, 162, 86, ${alpha})` : tone === 'mono' ? `rgba(241, 237, 228, ${alpha})` : `rgba(216, 121, 77, ${alpha})`;
      const colorB =
        tone === 'amber' ? `rgba(212, 98, 76, ${alpha})` : tone === 'mono' ? `rgba(168, 163, 152, ${alpha})` : `rgba(198, 212, 123, ${alpha})`;

      ctx.strokeStyle = i % 2 === 0 ? colorA : colorB;
      ctx.lineWidth = 2.6 * (1 - t * 0.6);
      ctx.beginPath();
      const steps = 40;
      for (let s = 0; s <= steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const spike = Math.sin(ang * 12 + r.seed + t * 8) * (12 + 16 * total) * (1 - t * 0.4);
        const rr = curR + spike;
        const px = r.x + Math.cos(ang) * rr;
        const py = r.y + Math.sin(ang) * rr;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  },
};
