import { getNumberParam } from '../../EffectSettings';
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
let prevWristPos: { x: number; y: number } | null = null;
let cooldown = 0;

function clearRings(): void {
  RINGS.length = 0;
  prevWristPos = null;
  cooldown = 0;
}

export const hissEffect: PlayCamEffectModule = {
  id: 'hiss',
  name: 'HISS',
  description: 'Spiky radial sound-wave burst rings triggered by sharp hand flicks or an open mouth.',
  category: 'visual',
  group: 'additional',
  iconKey: 'hiss',
  requiredModels: ['hand', 'face'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Open your mouth wide or flick your hand quickly to emit wave bursts.',
  designNote: 'Creative interpretation: detects MediaPipe jawOpen blendshape or wrist velocity spikes to emit jagged radial acoustic shockwaves.',
  parameters: [
    { kind: 'range', key: 'sensitivity', label: 'Trigger sensitivity', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.0 },
    { kind: 'range', key: 'spikiness', label: 'Wave distortion', min: 4, max: 28, step: 2, defaultValue: 16 },
  ],
  lifecycle: {
    onDeactivate: clearRings,
    onReset: clearRings,
    onCleanup: clearRings,
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, timeSeconds } = context;
    const sensitivity = getNumberParam(params, 'sensitivity', 1.0);
    const spikiness = getNumberParam(params, 'spikiness', 16);

    cooldown = Math.max(0, cooldown - deltaSeconds);

    if (vision && cooldown <= 0) {
      // Mouth open trigger via face blendshape
      const jawOpen = vision.faces[0]?.blendshapes?.jawOpen ?? 0;
      if (jawOpen > 0.45 / sensitivity && vision.faces[0]?.landmarks[14]) {
        const mouth = projection.project(vision.faces[0].landmarks[14].x, vision.faces[0].landmarks[14].y);
        RINGS.push({ x: mouth.x, y: mouth.y, radius: 18, maxRadius: 230, life: 0, maxLife: 0.78, seed: timeSeconds * 7 });
        cooldown = 0.18;
      } else if (vision.hands[0]?.landmarks[9]) {
        // Fast hand flick trigger
        const p = projection.project(vision.hands[0].landmarks[9].x, vision.hands[0].landmarks[9].y);
        if (prevWristPos) {
          const speed = Math.hypot(p.x - prevWristPos.x, p.y - prevWristPos.y) / deltaSeconds;
          if (speed > 420 / sensitivity) {
            RINGS.push({ x: p.x, y: p.y, radius: 16, maxRadius: 210, life: 0, maxLife: 0.72, seed: timeSeconds * 11 });
            cooldown = 0.16;
          }
        }
        prevWristPos = p;
      }
    }

    for (let i = RINGS.length - 1; i >= 0; i--) {
      const r = RINGS[i];
      r.life += deltaSeconds;
      if (r.life >= r.maxLife) {
        RINGS.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const curR = r.radius + (r.maxRadius - r.radius) * Math.pow(t, 0.75);
      const alpha = (1 - t) * 0.9;
      const steps = 40;

      ctx.strokeStyle = i % 2 === 0 ? `rgba(34, 211, 238, ${alpha})` : `rgba(196, 181, 253, ${alpha})`;
      ctx.lineWidth = 2.6 * (1 - t * 0.6);
      ctx.beginPath();
      for (let s = 0; s <= steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const spike = Math.sin(ang * 12 + r.seed + t * 8) * spikiness * (1 - t * 0.4);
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
