import { getNumberParam, getStringParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  growth: number;
  life: number;
  maxLife: number;
  rot: number;
  vRot: number;
  tint: 0 | 1;
}

const MAX_PARTICLES = 180;
const POOL: SmokeParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  radius: 16,
  growth: 28,
  life: 0,
  maxLife: 1,
  rot: 0,
  vRot: 0,
  tint: 0,
}));

const prevTips = new Map<string, { x: number; y: number }>();
let spriteCacheKey = '';
let spriteA: HTMLCanvasElement | null = null;
let spriteB: HTMLCanvasElement | null = null;
let poolCursor = 0;

function getSmokeColors(palette: string): [string, string] {
  if (palette === 'ember') {
    return ['216, 162, 86', '212, 98, 76'];
  }
  if (palette === 'mist') {
    return ['241, 237, 228', '139, 146, 126'];
  }
  return ['216, 121, 77', '198, 212, 123'];
}

function buildSprite(rgb: string): HTMLCanvasElement {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const sctx = c.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.48);
    grad.addColorStop(0, `rgba(${rgb}, 0.58)`);
    grad.addColorStop(0.42, `rgba(${rgb}, 0.24)`);
    grad.addColorStop(0.75, `rgba(${rgb}, 0.08)`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, size, size);
  }
  return c;
}

function ensureSprites(palette: string): [HTMLCanvasElement, HTMLCanvasElement] {
  if (spriteCacheKey !== palette || !spriteA || !spriteB) {
    const [rgbA, rgbB] = getSmokeColors(palette);
    spriteA = buildSprite(rgbA);
    spriteB = buildSprite(rgbB);
    spriteCacheKey = palette;
  }
  return [spriteA, spriteB];
}

function spawnParticle(x: number, y: number, vx: number, vy: number, baseRadius: number, maxLife: number, tint: 0 | 1): void {
  const p = POOL[poolCursor];
  poolCursor = (poolCursor + 1) % MAX_PARTICLES;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.radius = baseRadius;
  p.growth = 22 + Math.random() * 28;
  p.life = 0;
  p.maxLife = maxLife;
  p.rot = Math.random() * Math.PI * 2;
  p.vRot = (Math.random() - 0.5) * 1.4;
  p.tint = tint;
}

function resetPool(): void {
  for (let i = 0; i < MAX_PARTICLES; i++) {
    POOL[i].active = false;
  }
  prevTips.clear();
  spriteA = null;
  spriteB = null;
  spriteCacheKey = '';
}

export const smokeEffect: PlayCamEffectModule = {
  id: 'smoke',
  name: 'SMOKE',
  description: 'Pre-allocated soft volumetric smoke particles driven by hand and fingertip velocity.',
  category: 'visual',
  group: 'initial',
  iconKey: 'smoke',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Move your hands to churn smoke curls; idles with gentle ambient drift.',
  parameters: [
    { kind: 'range', key: 'density', label: 'Emission density', min: 0.2, max: 1.5, step: 0.1, defaultValue: 0.85 },
    { kind: 'range', key: 'dissipation', label: 'Fade rate', min: 0.3, max: 1.8, step: 0.1, defaultValue: 0.85 },
    { kind: 'range', key: 'buoyancy', label: 'Upward lift', min: -30, max: 120, step: 5, defaultValue: 48 },
    {
      kind: 'select',
      key: 'palette',
      label: 'Smoke tint',
      defaultValue: 'aurora',
      options: [
        { label: 'Terracotta & Chartreuse', value: 'aurora' },
        { label: 'Ivory Mist', value: 'mist' },
        { label: 'Ember Glow', value: 'ember' },
      ],
    },
  ],
  lifecycle: {
    onDeactivate: resetPool,
    onReset: resetPool,
    onCleanup: resetPool,
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, deltaSeconds, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    const density = getNumberParam(params, 'density', 0.85);
    const dissipation = getNumberParam(params, 'dissipation', 0.85);
    const buoyancy = getNumberParam(params, 'buoyancy', 48);
    const palette = getStringParam(params, 'palette', 'aurora');

    const [texA, texB] = ensureSprites(palette);
    const activeTipKeys = new Set<string>();

    // Determine primary gesture interaction force
    const primaryHand = gestures?.hands[0] ?? null;
    const gestureMode = primaryHand?.activeGesture ?? null;
    const handAnchor = primaryHand
      ? projection.project(primaryHand.position.x, primaryHand.position.y)
      : null;
    const windX = primaryHand ? (projection.mirrored ? -primaryHand.velocity.x : primaryHand.velocity.x) * 180 : 0;
    const rotSwirl = primaryHand ? Math.max(-180, Math.min(180, primaryHand.rotationSpeedDeg)) * 0.9 : 0;

    if (vision && vision.hands.length > 0) {
      const emitIndices = [0, 4, 8, 12, 16, 20];
      const palmBoost = gestureMode === 'open_palm' ? 1.85 : gestureMode === 'closed_fist' ? 0.35 : 1;

      vision.hands.forEach((hand, hIdx) => {
        for (const lmIdx of emitIndices) {
          const lm = hand.landmarks[lmIdx];
          if (!lm) continue;
          const p = projection.project(lm.x, lm.y);
          const key = `${hIdx}-${lmIdx}`;
          activeTipKeys.add(key);

          const prev = prevTips.get(key);
          const vx = prev ? (p.x - prev.x) / deltaSeconds : 0;
          const vy = prev ? (p.y - prev.y) / deltaSeconds : 0;
          prevTips.set(key, p);

          const speed = Math.min(900, Math.hypot(vx, vy));
          const chance = Math.min(1, (0.28 + speed / 650) * density * palmBoost);
          if (Math.random() < chance) {
            const count = speed > 280 || gestureMode === 'open_palm' ? 2 : 1;
            for (let k = 0; k < count; k++) {
              spawnParticle(
                p.x + (Math.random() - 0.5) * 14,
                p.y + (Math.random() - 0.5) * 14,
                vx * 0.28 + windX * 0.12 + (Math.random() - 0.5) * (gestureMode === 'open_palm' ? 92 : 44),
                vy * 0.28 - buoyancy * (0.4 + Math.random() * 0.6),
                (gestureMode === 'open_palm' ? 24 : 18) + Math.random() * 20,
                (1.1 + Math.random() * 0.85) / dissipation,
                (lmIdx === 4 || lmIdx === 12 || lmIdx === 20 ? 1 : 0),
              );
            }
          }
        }
      });
    } else if (Math.random() < 0.42 * density) {
      // Subtle ambient plume along bottom edge when waiting for hands
      const ax = w * (0.5 + Math.sin(timeSeconds * 0.7) * 0.28);
      spawnParticle(
        ax + (Math.random() - 0.5) * 60,
        h * 0.92,
        Math.cos(timeSeconds * 1.1) * 28,
        -buoyancy * (0.8 + Math.random() * 0.7),
        28 + Math.random() * 24,
        (2.1 + Math.random()) / dissipation,
        Math.random() > 0.5 ? 1 : 0,
      );
    }

    for (const key of prevTips.keys()) {
      if (!activeTipKeys.has(key)) prevTips.delete(key);
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = POOL[i];
      if (!p.active) continue;

      p.life += deltaSeconds;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }

      const progress = p.life / p.maxLife;
      const curl = Math.sin(timeSeconds * 1.9 + p.y * 0.015 + i) * 32;

      if (handAnchor && primaryHand) {
        const dx = handAnchor.x - p.x;
        const dy = handAnchor.y - p.y;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const nx = dx / dist;
        const ny = dy / dist;

        if (primaryHand.isPinching) {
          // Pinch: vortex attraction orbiting closely around the pinched hand
          const pull = Math.min(620, 320 + (1 - Math.min(1, dist / 360)) * 280);
          p.vx += (nx * pull - ny * 180) * deltaSeconds;
          p.vy += (ny * pull + nx * 180) * deltaSeconds;
        } else if (gestureMode === 'closed_fist') {
          // Closed fist: rapid collapse/implosion toward palm center
          const collapse = 840;
          p.vx += nx * collapse * deltaSeconds;
          p.vy += ny * collapse * deltaSeconds;
          p.radius = Math.max(6, p.radius - deltaSeconds * 38);
          p.life += deltaSeconds * 0.9;
        } else if (gestureMode === 'open_palm' && dist < 240) {
          // Open palm: radial outward bloom wave
          const push = (1 - dist / 240) * 360;
          p.vx -= nx * push * deltaSeconds;
          p.vy -= ny * push * deltaSeconds;
        }

        if (Math.abs(rotSwirl) > 15 && dist < 340) {
          p.vx += -ny * rotSwirl * deltaSeconds;
          p.vy += nx * rotSwirl * deltaSeconds;
        }
      }

      p.vx = p.vx * (1 - deltaSeconds * 1.8) + (curl + windX * 0.45) * deltaSeconds;
      p.vy = p.vy * (1 - deltaSeconds * 1.2) - buoyancy * deltaSeconds * 0.35;
      p.x += p.vx * deltaSeconds;
      p.y += p.vy * deltaSeconds;
      p.radius += p.growth * deltaSeconds;
      p.rot += p.vRot * deltaSeconds;

      const fadeIn = Math.min(1, progress * 5);
      const fadeOut = Math.pow(1 - progress, 1.45);
      const alpha = fadeIn * fadeOut * 0.72 * Math.min(1.2, density);
      if (alpha < 0.01) continue;

      const sprite = p.tint === 0 ? texA : texB;
      const drawSize = p.radius * 2;
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, p.x - p.radius, p.y - p.radius, drawSize, drawSize);
    }

    // Subtle visual ring for pinch / collapse / burst gesture feedback
    if (handAnchor && primaryHand && (primaryHand.isPinching || gestureMode === 'closed_fist' || gestureMode === 'open_palm')) {
      ctx.globalAlpha = 0.65;
      ctx.strokeStyle = primaryHand.isPinching
        ? '#C6D47B'
        : gestureMode === 'closed_fist'
          ? '#D4624C'
          : '#D8794D';
      ctx.lineWidth = 1.6;
      const ringR = primaryHand.isPinching
        ? 24 + Math.sin(timeSeconds * 8) * 3
        : gestureMode === 'closed_fist'
          ? 18
          : 54 + Math.sin(timeSeconds * 5) * 6;
      ctx.beginPath();
      ctx.arc(handAnchor.x, handAnchor.y, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  },
};
