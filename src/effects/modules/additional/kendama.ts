import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const ball = {
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  initialized: false,
};

function resetBall(): void {
  ball.vx = 0;
  ball.vy = 0;
  ball.initialized = false;
}

export const kendamaEffect: PlayCamEffectModule = {
  id: 'kendama',
  name: 'KENDAMA',
  description: 'Physics-simulated energy ball tethered by a glowing elastic string to your fingertip.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'kendama',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Hold your hand up and flick your index finger to swing the tethered ball.',
  designNote: 'Creative interpretation: damped spring-pendulum physics ball anchored to live index fingertip or wrist landmark.',
  parameters: [
    { kind: 'range', key: 'gravity', label: 'Gravity', min: 200, max: 1400, step: 50, defaultValue: 780 },
    { kind: 'range', key: 'stringLength', label: 'String length', min: 80, max: 220, step: 10, defaultValue: 130 },
    { kind: 'range', key: 'damping', label: 'Air drag', min: 0.94, max: 0.995, step: 0.005, defaultValue: 0.98 },
  ],
  lifecycle: {
    onDeactivate: resetBall,
    onReset: resetBall,
    onCleanup: resetBall,
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const gravity = getNumberParam(params, 'gravity', 780);
    const restLen = getNumberParam(params, 'stringLength', 130);
    const damping = getNumberParam(params, 'damping', 0.98);

    const tip = vision?.hands[0]?.landmarks[8];
    const anchor = tip ? projection.project(tip.x, tip.y) : { x: w * 0.5, y: h * 0.34 };

    if (!ball.initialized) {
      ball.x = anchor.x;
      ball.y = anchor.y + restLen;
      ball.initialized = true;
    }

    // Spring-tether physics integration
    const dx = ball.x - anchor.x;
    const dy = ball.y - anchor.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));
    if (dist > restLen) {
      const stretch = dist - restLen;
      const nx = dx / dist;
      const ny = dy / dist;
      const springK = 36;
      ball.vx -= nx * stretch * springK * deltaSeconds;
      ball.vy -= ny * stretch * springK * deltaSeconds;
    }

    ball.vy += gravity * deltaSeconds;
    const drag = Math.pow(damping, deltaSeconds * 60);
    ball.vx *= drag;
    ball.vy *= drag;
    ball.x += ball.vx * deltaSeconds;
    ball.y += ball.vy * deltaSeconds;

    // Draw tether string
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(anchor.x, anchor.y);
    ctx.quadraticCurveTo(
      (anchor.x + ball.x) * 0.5,
      Math.max(anchor.y, ball.y) * 0.5 + 18,
      ball.x,
      ball.y,
    );
    ctx.stroke();

    // Anchor handle ring
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(anchor.x, anchor.y, 10, 0, Math.PI * 2);
    ctx.stroke();

    // Ball body with specular highlight
    const ballR = 22;
    const grad = ctx.createRadialGradient(
      ball.x - ballR * 0.32,
      ball.y - ballR * 0.32,
      ballR * 0.12,
      ball.x,
      ball.y,
      ballR,
    );
    grad.addColorStop(0, '#F8FAFC');
    grad.addColorStop(0.45, '#22D3EE');
    grad.addColorStop(1, '#5B21B6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ballR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle hole ring matching a classic kendama tama
    ctx.fillStyle = 'rgba(6, 7, 11, 0.65)';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y + 4, 6, 0, Math.PI * 2);
    ctx.fill();
  },
};
