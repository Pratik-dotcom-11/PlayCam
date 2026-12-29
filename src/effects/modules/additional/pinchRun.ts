import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface GateBar {
  x: number;
  gapY: number;
  gapH: number;
  scored: boolean;
}

const state = {
  orbY: 0.5,
  score: 0,
  best: 0,
  gates: [] as GateBar[],
  spawnTimer: 0,
  hitFlash: 0,
};

function resetGame(): void {
  state.orbY = 0.5;
  state.score = 0;
  state.gates = [];
  state.spawnTimer = 0.5;
  state.hitFlash = 0;
}

export const pinchRunEffect: PlayCamEffectModule = {
  id: 'pinch-run',
  name: 'PINCH RUN',
  description: 'Mini-game where your thumb-index pinch steers an energy orb through moving gate bars.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'pinch-run',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Pinch thumb & index finger tightly to lift the orb; release to glide down.',
  designNote: 'Creative interpretation: endless side-scrolling gate runner controlled continuously by normalized thumb-index pinch ratio.',
  parameters: [
    { kind: 'range', key: 'speed', label: 'Gate speed', min: 140, max: 380, step: 20, defaultValue: 230 },
    { kind: 'range', key: 'gapSize', label: 'Gate opening', min: 110, max: 240, step: 10, defaultValue: 170 },
  ],
  lifecycle: {
    onActivate: resetGame,
    onDeactivate: resetGame,
    onReset: resetGame,
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const speed = getNumberParam(params, 'speed', 230);
    const gapSize = Math.min(h * 0.55, getNumberParam(params, 'gapSize', 170));

    // Read pinch control using GestureEngine hysteresis-smoothed state when available
    let targetYNorm = 0.62;
    let pinching = false;
    const gestureHand = gestures?.hands[0];

    if (vision?.hands[0]) {
      const lms = vision.hands[0].landmarks;
      const wrist = lms[0];
      const midMcp = lms[9];
      const thumb = lms[4];
      const index = lms[8];
      if (wrist && midMcp && thumb && index) {
        const pinchRatio = gestureHand
          ? gestureHand.pinchRatio
          : Math.hypot(thumb.x - index.x, thumb.y - index.y) /
            Math.max(0.05, Math.hypot(midMcp.x - wrist.x, midMcp.y - wrist.y));
        targetYNorm = Math.max(0.12, Math.min(0.88, pinchRatio * 0.95));
        pinching = gestureHand ? gestureHand.isPinching : pinchRatio < 0.36;

        const pt = projection.project(thumb.x, thumb.y);
        const pi = projection.project(index.x, index.y);
        ctx.strokeStyle = pinching ? '#22D3EE' : 'rgba(203, 213, 225, 0.55)';
        ctx.lineWidth = pinching ? 3 : 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.lineTo(pi.x, pi.y);
        ctx.stroke();
      }
    }

    const lerp = 1 - Math.exp(-8 * deltaSeconds);
    state.orbY += (targetYNorm - state.orbY) * lerp;
    const orbX = w * 0.24;
    const orbPy = state.orbY * h;
    const orbR = 16;

    // Spawn gates
    state.spawnTimer -= deltaSeconds;
    if (state.spawnTimer <= 0) {
      const margin = Math.max(60, gapSize * 0.6);
      const gapY = margin + Math.random() * Math.max(40, h - margin * 2);
      state.gates.push({ x: w + 40, gapY, gapH: gapSize, scored: false });
      state.spawnTimer = Math.max(1.25, 340 / speed);
    }

    // Move gates & check collisions
    for (let i = state.gates.length - 1; i >= 0; i--) {
      const g = state.gates[i];
      g.x -= speed * deltaSeconds;
      const barW = 24;

      if (!g.scored && g.x + barW < orbX) {
        g.scored = true;
        state.score++;
        if (state.score > state.best) state.best = state.score;
      }

      const inX = orbX + orbR > g.x && orbX - orbR < g.x + barW;
      const hitTop = orbPy - orbR < g.gapY - g.gapH * 0.5;
      const hitBot = orbPy + orbR > g.gapY + g.gapH * 0.5;
      if (inX && (hitTop || hitBot)) {
        state.hitFlash = 0.45;
        state.score = 0;
        g.scored = true;
      }

      // Draw top & bottom bars
      ctx.fillStyle = 'rgba(139, 92, 246, 0.45)';
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.85)';
      ctx.lineWidth = 1.5;
      const topH = Math.max(0, g.gapY - g.gapH * 0.5);
      const botY = g.gapY + g.gapH * 0.5;
      ctx.fillRect(g.x, 0, barW, topH);
      ctx.strokeRect(g.x, 0, barW, topH);
      ctx.fillRect(g.x, botY, barW, Math.max(0, h - botY));
      ctx.strokeRect(g.x, botY, barW, Math.max(0, h - botY));

      if (g.x + barW < -20) {
        state.gates.splice(i, 1);
      }
    }

    // Hit feedback flash
    if (state.hitFlash > 0) {
      state.hitFlash = Math.max(0, state.hitFlash - deltaSeconds);
      ctx.fillStyle = `rgba(239, 68, 68, ${state.hitFlash * 0.55})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Render energy orb
    const glow = ctx.createRadialGradient(orbX, orbPy, 4, orbX, orbPy, orbR * 2.4);
    glow.addColorStop(0, pinching ? 'rgba(34, 211, 238, 0.95)' : 'rgba(103, 232, 249, 0.8)');
    glow.addColorStop(0.5, 'rgba(139, 92, 246, 0.35)');
    glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(orbX, orbPy, orbR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(orbX, orbPy, orbR * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Minimal HUD score readout
    ctx.fillStyle = 'rgba(6, 7, 11, 0.78)';
    ctx.beginPath();
    ctx.roundRect(18, 18, 146, 36, 8);
    ctx.fill();
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#22D3EE';
    ctx.fillText(`SCORE ${state.score}`, 30, 40);
    ctx.fillStyle = '#9BA5B7';
    ctx.fillText(`BEST ${state.best}`, 104, 40);
  },
};
