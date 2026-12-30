import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const state = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  initialized: false,
  catches: 0,
  catchFlash: 0,
  inCup: false,
};

function resetKendama(): void {
  state.vx = 0;
  state.vy = 0;
  state.initialized = false;
  state.catches = 0;
  state.catchFlash = 0;
  state.inCup = false;
}

export const kendamaEffect: PlayCamEffectModule = {
  id: 'kendama',
  name: 'KENDAMA',
  description: 'Gesture-controlled virtual kendama with physics tama ball, ken cup silhouette, and catch counter.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'kendama',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Flick your hand to swing the tethered ball and catch it on the glowing cup above your index finger.',
  designNote: 'Combines damped spring-pendulum physics with live wrist/index orientation, cup catch scoring, and pinch-to-boost toss.',
  parameters: [
    { kind: 'range', key: 'gravity', label: 'Gravity', min: 240, max: 1300, step: 40, defaultValue: 740 },
    { kind: 'range', key: 'stringLength', label: 'String length', min: 80, max: 220, step: 10, defaultValue: 132 },
    { kind: 'range', key: 'damping', label: 'Air drag', min: 0.94, max: 0.995, step: 0.005, defaultValue: 0.982 },
  ],
  lifecycle: {
    onDeactivate: resetKendama,
    onReset: resetKendama,
    onCleanup: resetKendama,
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const gravity = getNumberParam(params, 'gravity', 740);
    const restLen = getNumberParam(params, 'stringLength', 132);
    const damping = getNumberParam(params, 'damping', 0.982);

    const tip = vision?.hands[0]?.landmarks[8];
    const wrist = vision?.hands[0]?.landmarks[0];
    const anchor = tip ? projection.project(tip.x, tip.y) : { x: w * 0.5, y: h * 0.44 };
    const handleBase = wrist ? projection.project(wrist.x, wrist.y) : { x: anchor.x, y: anchor.y + 64 };
    const cup = { x: anchor.x, y: anchor.y - 14 };

    if (!state.initialized) {
      state.x = anchor.x;
      state.y = anchor.y + restLen;
      state.initialized = true;
    }

    // Pinch adds a gentle upward toss pulse when ball is below cup
    const gestureHand = gestures?.hands[0];
    if (gestureHand?.isPinching && state.y > anchor.y + 10) {
      state.vy -= 520 * deltaSeconds;
    }

    // Spring-tether physics integration
    const dx = state.x - anchor.x;
    const dy = state.y - anchor.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));
    if (dist > restLen) {
      const stretch = dist - restLen;
      const nx = dx / dist;
      const ny = dy / dist;
      const springK = 38;
      state.vx -= nx * stretch * springK * deltaSeconds;
      state.vy -= ny * stretch * springK * deltaSeconds;
    }

    state.vy += gravity * deltaSeconds;
    const drag = Math.pow(damping, deltaSeconds * 60);
    state.vx *= drag;
    state.vy *= drag;
    state.x += state.vx * deltaSeconds;
    state.y += state.vy * deltaSeconds;

    // Detect clean downward catch in the cup
    const cupDist = Math.hypot(state.x - cup.x, state.y - cup.y);
    if (cupDist < 28 && state.vy > -40 && state.y < cup.y + 14) {
      if (!state.inCup && Math.abs(state.vy) > 40) {
        state.catches++;
        state.catchFlash = 0.65;
      }
      state.inCup = true;
      state.x += (cup.x - state.x) * 0.28;
      state.y += (cup.y - state.y) * 0.28;
      state.vy *= 0.4;
      state.vx *= 0.5;
    } else if (cupDist > 42) {
      state.inCup = false;
    }

    if (state.catchFlash > 0) {
      state.catchFlash = Math.max(0, state.catchFlash - deltaSeconds);
    }

    // Draw tether string
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.quadraticCurveTo(
      (anchor.x + state.x) * 0.5,
      Math.max(anchor.y, state.y) * 0.5 + 16,
      state.x,
      state.y,
    );
    ctx.stroke();

    // Draw ken handle & cup silhouette
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.72)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(handleBase.x, handleBase.y);
    ctx.lineTo(anchor.x, anchor.y);
    ctx.stroke();

    ctx.strokeStyle = state.catchFlash > 0 ? '#C6D47B' : '#D8794D';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cup.x, cup.y + 6, 24, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    // Catch burst ring
    if (state.catchFlash > 0) {
      ctx.strokeStyle = `rgba(198, 212, 123, ${state.catchFlash})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cup.x, cup.y, 26 + (0.65 - state.catchFlash) * 70, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Tama ball body with specular highlight
    const ballR = 22;
    const grad = ctx.createRadialGradient(
      state.x - ballR * 0.32,
      state.y - ballR * 0.32,
      ballR * 0.12,
      state.x,
      state.y,
      ballR,
    );
    grad.addColorStop(0, '#F1EDE4');
    grad.addColorStop(0.45, state.inCup ? '#C6D47B' : '#D8794D');
    grad.addColorStop(1, '#4A2B1D');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(state.x, state.y, ballR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(23, 23, 21, 0.72)';
    ctx.beginPath();
    ctx.arc(state.x, state.y + 4, 6, 0, Math.PI * 2);
    ctx.fill();

    // Minimal sharp catch score HUD
    ctx.fillStyle = 'rgba(23, 23, 21, 0.88)';
    ctx.fillRect(18, 18, 132, 34);
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(18, 18, 132, 34);
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#D8794D';
    ctx.fillText(`CATCHES ${state.catches}`, 30, 39);
  },
};
