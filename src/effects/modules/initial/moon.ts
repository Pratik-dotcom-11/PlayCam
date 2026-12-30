import { getBooleanParam, getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface StarDot {
  angle: number;
  orbit: number;
  speed: number;
  size: number;
  twinkle: number;
}

const STARS: StarDot[] = Array.from({ length: 44 }, (_, i) => ({
  angle: (i / 44) * Math.PI * 2,
  orbit: 1.28 + ((i * 37) % 100) * 0.011,
  speed: (i % 2 === 0 ? 1 : -1) * (0.18 + ((i * 19) % 30) * 0.015),
  size: 1.1 + ((i * 13) % 18) * 0.12,
  twinkle: i * 1.37,
}));

let moonTexture: HTMLCanvasElement | null = null;
const moonPos = { x: 0, y: 0, initialized: false };

function ensureMoonTexture(): HTMLCanvasElement {
  if (moonTexture) return moonTexture;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const mctx = c.getContext('2d');
  if (mctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = size * 0.48;

    const baseGrad = mctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.12, cx, cy, r);
    baseGrad.addColorStop(0, '#F1EDE4');
    baseGrad.addColorStop(0.55, '#C7BEB0');
    baseGrad.addColorStop(1, '#787469');

    mctx.beginPath();
    mctx.arc(cx, cy, r, 0, Math.PI * 2);
    mctx.fillStyle = baseGrad;
    mctx.fill();

    // Subtle procedural maria & craters
    const craters = [
      [0.36, 0.38, 0.12, 0.18],
      [0.62, 0.32, 0.08, 0.14],
      [0.54, 0.58, 0.15, 0.16],
      [0.28, 0.62, 0.09, 0.12],
      [0.72, 0.64, 0.07, 0.14],
      [0.45, 0.26, 0.06, 0.11],
      [0.42, 0.72, 0.05, 0.15],
      [0.66, 0.48, 0.045, 0.12],
    ];
    for (const [nx, ny, nr, alpha] of craters) {
      const x = nx * size;
      const y = ny * size;
      const cr = nr * size;
      const cg = mctx.createRadialGradient(x + cr * 0.12, y + cr * 0.12, cr * 0.1, x, y, cr);
      cg.addColorStop(0, `rgba(92, 84, 74, ${alpha})`);
      cg.addColorStop(0.85, `rgba(120, 116, 105, ${alpha * 0.5})`);
      cg.addColorStop(1, 'rgba(168, 163, 152, 0)');
      mctx.fillStyle = cg;
      mctx.beginPath();
      mctx.arc(x, y, cr, 0, Math.PI * 2);
      mctx.fill();
    }
  }
  moonTexture = c;
  return c;
}

export const moonEffect: PlayCamEffectModule = {
  id: 'moon',
  name: 'MOON',
  description: 'Layered atmospheric lunar sphere with dynamic phase control and orbiting star dust that follows your hand or face.',
  category: 'visual',
  group: 'initial',
  iconKey: 'moon',
  requiredModels: ['hand', 'face'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Follows your palm or floats above your head when detected.',
  parameters: [
    { kind: 'range', key: 'radius', label: 'Moon size', min: 36, max: 140, step: 4, defaultValue: 74 },
    { kind: 'range', key: 'phase', label: 'Lunar phase', min: -1, max: 1, step: 0.05, defaultValue: 0.35 },
    { kind: 'range', key: 'glow', label: 'Corona glow', min: 0.2, max: 1.8, step: 0.1, defaultValue: 1.0 },
    { kind: 'toggle', key: 'showOrbit', label: 'Orbiting star dust', defaultValue: true },
  ],
  lifecycle: {
    onDeactivate: () => {
      moonPos.initialized = false;
    },
    onReset: () => {
      moonPos.initialized = false;
    },
    onCleanup: () => {
      moonPos.initialized = false;
      moonTexture = null;
    },
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, timeSeconds, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const baseRadius = getNumberParam(params, 'radius', 74);
    const basePhase = getNumberParam(params, 'phase', 0.35);
    const baseGlow = getNumberParam(params, 'glow', 1.0);
    const showOrbit = getBooleanParam(params, 'showOrbit', true);

    const primaryHand = gestures?.hands[0] ?? null;
    const radius = primaryHand?.isPinching ? baseRadius * 1.24 : baseRadius;
    const phase = primaryHand
      ? Math.max(-1, Math.min(1, basePhase + primaryHand.rotationDeg / 110))
      : basePhase;
    const glow =
      primaryHand?.activeGesture === 'open_palm'
        ? baseGlow * 1.42
        : primaryHand?.activeGesture === 'closed_fist'
          ? baseGlow * 0.45
          : baseGlow;

    // Determine target position: hand palm > above head > gentle floating orbit
    let targetX = w * 0.5 + Math.cos(timeSeconds * 0.42) * w * 0.16;
    let targetY = h * 0.32 + Math.sin(timeSeconds * 0.6) * h * 0.07;

    if (vision?.hands[0]?.landmarks[9]) {
      const p = projection.project(vision.hands[0].landmarks[9].x, vision.hands[0].landmarks[9].y);
      targetX = p.x;
      targetY = p.y - radius * 0.95;
    } else if (vision?.faces[0]?.landmarks[10]) {
      const forehead = projection.project(vision.faces[0].landmarks[10].x, vision.faces[0].landmarks[10].y);
      targetX = forehead.x;
      targetY = Math.max(radius + 20, forehead.y - radius * 1.18);
    }

    if (!moonPos.initialized) {
      moonPos.x = targetX;
      moonPos.y = targetY;
      moonPos.initialized = true;
    } else {
      const lerp = 1 - Math.exp(-6.5 * deltaSeconds);
      moonPos.x += (targetX - moonPos.x) * lerp;
      moonPos.y += (targetY - moonPos.y) * lerp;
    }

    const mx = moonPos.x;
    const my = moonPos.y;

    // Soft warm nocturnal tint across frame
    const ambient = ctx.createRadialGradient(mx, my, radius * 0.4, mx, my, Math.max(w, h) * 0.72);
    ambient.addColorStop(0, `rgba(216, 121, 77, ${0.14 * glow})`);
    ambient.addColorStop(0.38, `rgba(216, 162, 86, ${0.09 * glow})`);
    ambient.addColorStop(1, 'rgba(23, 23, 21, 0.26)');
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, w, h);

    // Subtle twinkling background starfield across upper frame
    for (let i = 0; i < 28; i++) {
      const sx = (((i * 197.3) % 100) / 100) * w;
      const sy = (((i * 73.1) % 68) / 100) * h;
      const twinkle = 0.18 + (Math.sin(timeSeconds * 1.8 + i * 2.1) * 0.5 + 0.5) * 0.45;
      ctx.fillStyle = `rgba(241, 237, 228, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.7 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer corona halo
    const corona = ctx.createRadialGradient(mx, my, radius * 0.85, mx, my, radius * 2.5);
    corona.addColorStop(0, `rgba(241, 237, 228, ${0.42 * glow})`);
    corona.addColorStop(0.35, `rgba(216, 121, 77, ${0.18 * glow})`);
    corona.addColorStop(1, 'rgba(23, 23, 21, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(mx, my, radius * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Tilted orbital ring
    if (showOrbit) {
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(-0.22);
      ctx.strokeStyle = 'rgba(216, 162, 86, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.68, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Moon sphere body with cached crater texture
    const tex = ensureMoonTexture();
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(tex, mx - radius, my - radius, radius * 2, radius * 2);

    // Dynamic lunar phase shadow terminator
    const shadowShift = phase * radius * 1.65;
    if (Math.abs(phase) > 0.02) {
      ctx.fillStyle = 'rgba(23, 23, 21, 0.86)';
      ctx.beginPath();
      ctx.arc(mx + shadowShift, my, radius * 1.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // Warm rim light highlight
    const rim = ctx.createRadialGradient(
      mx - radius * 0.35,
      my - radius * 0.35,
      radius * 0.65,
      mx,
      my,
      radius * 1.02,
    );
    rim.addColorStop(0, 'rgba(241, 237, 228, 0)');
    rim.addColorStop(1, 'rgba(216, 121, 77, 0.34)');
    ctx.fillStyle = rim;
    ctx.fillRect(mx - radius, my - radius, radius * 2, radius * 2);
    ctx.restore();

    // Orbiting star dust particles
    if (showOrbit) {
      for (const s of STARS) {
        const ang = s.angle + timeSeconds * s.speed;
        const sx = mx + Math.cos(ang) * radius * s.orbit;
        const sy = my + Math.sin(ang) * radius * s.orbit * 0.45;
        const alpha = 0.35 + (Math.sin(timeSeconds * 3 + s.twinkle) * 0.5 + 0.5) * 0.6;
        ctx.fillStyle = `rgba(241, 237, 228, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
};
