import { getNumberParam } from '../../EffectSettings';
import { sampleMotionGrid } from '../../helpers/compositing';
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

const MAX_BLOOMS = 42;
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

const MOTION_COLS = 16;
const MOTION_ROWS = 9;
let motionCanvas: HTMLCanvasElement | null = null;
let prevLuma: Uint8Array | null = null;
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
  b.maxLife = 2.8 + Math.random() * 1.4;
  b.petals = Math.random() > 0.5 ? 6 : 8;
  b.hue = hue;
}

function clearBlooms(): void {
  for (const b of BLOOMS) b.active = false;
  spawnCooldown = 0;
  prevLuma = null;
}

function cleanupLilies(): void {
  clearBlooms();
  motionCanvas = null;
}

export const liliesEffect: PlayCamEffectModule = {
  id: 'lilies',
  name: 'LILIES',
  description: 'Floating luminous blossoms responding to live camera motion, fingertips, and gestures.',
  category: 'visual',
  group: 'additional',
  iconKey: 'lilies',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Move anywhere in view or wave your fingers to bloom and drift blossoms.',
  designNote: 'Combines hand landmarks and gestures (open palm bloom, pinch gather, fist close) with downsampled camera optical motion sampling.',
  parameters: [
    { kind: 'range', key: 'bloomSize', label: 'Blossom size', min: 18, max: 64, step: 2, defaultValue: 36 },
    { kind: 'range', key: 'spawnRate', label: 'Bloom rate', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.0 },
    { kind: 'range', key: 'motionForce', label: 'Motion sensitivity', min: 0.2, max: 2.0, step: 0.1, defaultValue: 1.0 },
  ],
  lifecycle: {
    onDeactivate: clearBlooms,
    onReset: clearBlooms,
    onCleanup: cleanupLilies,
  },
  render(ctx, context) {
    const { videoElement, vision, gestures, projection, params, deltaSeconds, timeSeconds, canvasWidth: w, canvasHeight: h } = context;
    const bloomSize = getNumberParam(params, 'bloomSize', 36);
    const baseSpawnRate = getNumberParam(params, 'spawnRate', 1.0);
    const motionForce = getNumberParam(params, 'motionForce', 1.0);

    // Lightweight optical camera motion sampling (16×9 downsampled grid)
    let motionEnergy: Float32Array | null = null;
    if (videoElement && videoElement.readyState >= 2) {
      if (!motionCanvas) motionCanvas = document.createElement('canvas');
      const sampled = sampleMotionGrid(videoElement, motionCanvas, prevLuma, MOTION_COLS, MOTION_ROWS);
      prevLuma = sampled.luma;
      motionEnergy = sampled.energy;
    }

    const primaryHand = gestures?.hands[0] ?? null;
    const handAnchor = primaryHand
      ? projection.project(primaryHand.position.x, primaryHand.position.y)
      : null;
    const spawnRate =
      primaryHand?.activeGesture === 'open_palm'
        ? baseSpawnRate * 2.1
        : primaryHand?.activeGesture === 'closed_fist'
          ? baseSpawnRate * 0.2
          : baseSpawnRate;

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
        // Prefer spawning near the highest optical motion cell if detected
        let bestIdx = -1;
        let bestE = 0.14;
        if (motionEnergy) {
          for (let i = 0; i < motionEnergy.length; i++) {
            if (motionEnergy[i] > bestE) {
              bestE = motionEnergy[i];
              bestIdx = i;
            }
          }
        }
        if (bestIdx >= 0) {
          const rawCol = bestIdx % MOTION_COLS;
          const row = Math.floor(bestIdx / MOTION_COLS);
          const col = projection.mirrored ? MOTION_COLS - 1 - rawCol : rawCol;
          spawnLily(
            ((col + 0.5) / MOTION_COLS) * w,
            ((row + 0.5) / MOTION_ROWS) * h,
            bloomSize * (0.75 + Math.random() * 0.5),
            188 + Math.random() * 100,
          );
          spawnCooldown = 0.3;
        } else {
          spawnLily(
            w * (0.2 + Math.random() * 0.6),
            h * (0.55 + Math.random() * 0.3),
            bloomSize * (0.75 + Math.random() * 0.45),
            190 + Math.random() * 95,
          );
          spawnCooldown = 0.6;
        }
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
      const openBase = Math.min(1, Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5));
      const open = primaryHand?.activeGesture === 'closed_fist' ? openBase * 0.42 : openBase;
      const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.3);

      // Push blossoms gently upward when live camera motion occurs beneath them
      if (motionEnergy) {
        const col = Math.max(0, Math.min(MOTION_COLS - 1, Math.floor((b.x / Math.max(1, w)) * MOTION_COLS)));
        const row = Math.max(0, Math.min(MOTION_ROWS - 1, Math.floor((b.y / Math.max(1, h)) * MOTION_ROWS)));
        const srcCol = projection.mirrored ? MOTION_COLS - 1 - col : col;
        const m = motionEnergy[row * MOTION_COLS + srcCol] ?? 0;
        if (m > 0.08) {
          b.vy -= m * 160 * motionForce * deltaSeconds;
          b.vRot += (Math.random() - 0.5) * m * 2 * deltaSeconds;
        }
      }

      if (handAnchor && primaryHand?.isPinching) {
        b.x += (handAnchor.x - b.x) * Math.min(1, deltaSeconds * 3.8);
        b.y += (handAnchor.y - b.y) * Math.min(1, deltaSeconds * 3.8);
      } else {
        b.x += (b.vx + Math.sin(timeSeconds * 1.4 + b.rot) * 18) * deltaSeconds;
        b.y += b.vy * deltaSeconds;
      }
      b.rot += b.vRot * deltaSeconds;
      const r = b.maxScale * open;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.globalAlpha = Math.max(0, alpha * 0.88);

      for (let i = 0; i < b.petals; i++) {
        ctx.save();
        ctx.rotate((i / b.petals) * Math.PI * 2);
        const grad = ctx.createLinearGradient(0, 0, r, 0);
        grad.addColorStop(0, `hsla(${b.hue}, 85%, 80%, 0.88)`);
        grad.addColorStop(1, `hsla(${b.hue + 28}, 90%, 62%, 0.14)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.34, r, 0);
        ctx.quadraticCurveTo(r * 0.55, r * 0.34, 0, 0);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(254, 249, 195, 0.94)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * 0.16), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
