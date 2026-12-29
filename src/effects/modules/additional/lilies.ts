import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface LilyBloom {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  maxScale: number;
  rot: number;
  vRot: number;
  life: number;
  maxLife: number;
  petals: number;
  hue: number;
}

const MAX_BLOOMS = 36;
const BLOOMS: LilyBloom[] = Array.from({ length: MAX_BLOOMS }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  scale: 0,
  maxScale: 24,
  rot: 0,
  vRot: 0,
  life: 0,
  maxLife: 2,
  petals: 6,
  hue: 190,
}));
let cursor = 0;
let spawnCooldown = 0;

function spawnLily(x: number, y: number, maxScale: number, hue: number): void {
  const b = BLOOMS[cursor];
  cursor = (cursor + 1) % MAX_BLOOMS;
  b.active = true;
  b.x = x;
  b.y = y;
  b.vx = (Math.random() - 0.5) * 28;
  b.vy = -18 - Math.random() * 26;
  b.scale = 4;
  b.maxScale = maxScale;
  b.rot = Math.random() * Math.PI * 2;
  b.vRot = (Math.random() - 0.5) * 0.7;
  b.life = 0;
  b.maxLife = 2.6 + Math.random() * 1.4;
  b.petals = Math.random() > 0.5 ? 6 : 8;
  b.hue = hue;
}

function clearBlooms(): void {
  for (const b of BLOOMS) b.active = false;
  spawnCooldown = 0;
}

export const liliesEffect: PlayCamEffectModule = {
  id: 'lilies',
  name: 'LILIES',
  description: 'Luminous blooming water-lily blossoms that unfurl from your fingertips and drift upward.',
  category: 'visual',
  group: 'additional',
  iconKey: 'lilies',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Wave your fingers to bloom floating botanical blossoms.',
  designNote: 'Creative interpretation: spawns layered radial lotus-lily petals anchored to live fingertip landmarks with gentle upward buoyancy.',
  parameters: [
    { kind: 'range', key: 'bloomSize', label: 'Blossom size', min: 18, max: 64, step: 2, defaultValue: 36 },
    { kind: 'range', key: 'spawnRate', label: 'Bloom rate', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.0 },
  ],
  lifecycle: {
    onDeactivate: clearBlooms,
    onReset: clearBlooms,
    onCleanup: clearBlooms,
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    const bloomSize = getNumberParam(params, 'bloomSize', 36);
    const spawnRate = getNumberParam(params, 'spawnRate', 1.0);

    spawnCooldown -= deltaSeconds * spawnRate;
    if (spawnCooldown <= 0) {
      if (vision && vision.hands.length > 0) {
        const hand = vision.hands[Math.floor(Math.random() * vision.hands.length)];
        const tipIdx = [4, 8, 12, 16, 20][Math.floor(Math.random() * 5)];
        const lm = hand.landmarks[tipIdx];
        if (lm) {
          const p = projection.project(lm.x, lm.y);
          spawnLily(p.x, p.y, bloomSize * (0.75 + Math.random() * 0.5), 182 + Math.random() * 110);
          spawnCooldown = 0.22;
        }
      } else {
        spawnLily(
          w * (0.2 + Math.random() * 0.6),
          h * (0.55 + Math.random() * 0.3),
          bloomSize * (0.75 + Math.random() * 0.45),
          190 + Math.random() * 95,
        );
        spawnCooldown = 0.65;
      }
    }

    for (const b of BLOOMS) {
      if (!b.active) continue;
      b.life += deltaSeconds;
      if (b.life >= b.maxLife) {
        b.active = false;
        continue;
      }

      const t = b.life / b.maxLife;
      const open = Math.min(1, Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5));
      const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.3);

      b.x += (b.vx + Math.sin(timeSeconds * 1.4 + b.rot) * 18) * deltaSeconds;
      b.y += b.vy * deltaSeconds;
      b.rot += b.vRot * deltaSeconds;
      const r = b.maxScale * open;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.globalAlpha = Math.max(0, alpha * 0.86);

      // Outer luminous petals
      for (let i = 0; i < b.petals; i++) {
        ctx.save();
        ctx.rotate((i / b.petals) * Math.PI * 2);
        const grad = ctx.createLinearGradient(0, 0, r, 0);
        grad.addColorStop(0, `hsla(${b.hue}, 85%, 78%, 0.85)`);
        grad.addColorStop(1, `hsla(${b.hue + 28}, 90%, 62%, 0.12)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.34, r, 0);
        ctx.quadraticCurveTo(r * 0.55, r * 0.34, 0, 0);
        ctx.fill();
        ctx.restore();
      }

      // Inner stamen glow
      ctx.fillStyle = 'rgba(254, 249, 195, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
