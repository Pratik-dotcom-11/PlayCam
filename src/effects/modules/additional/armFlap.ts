import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface WingPulse {
  active: boolean;
  x: number;
  y: number;
  dir: -1 | 1;
  life: number;
  maxLife: number;
  radius: number;
}

const PULSES: WingPulse[] = [];
let prevLeftLift = 0;
let prevRightLift = 0;

function clearPulses(): void {
  PULSES.length = 0;
  prevLeftLift = 0;
  prevRightLift = 0;
}

export const armFlapEffect: PlayCamEffectModule = {
  id: 'arm-flap',
  name: 'ARM FLAP',
  description: 'Dynamic luminous wing arcs and lift bursts triggered by raising and flapping your arms.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'arm-flap',
  requiredModels: ['pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Stand back and flap your arms up and down to launch wing arcs.',
  designNote: 'Creative interpretation: tracks wrist-to-shoulder elevation velocity to fan segmented holographic wings and emit pulse waves.',
  parameters: [
    { kind: 'range', key: 'span', label: 'Wing span', min: 0.6, max: 1.8, step: 0.1, defaultValue: 1.15 },
    { kind: 'range', key: 'sensitivity', label: 'Flap sensitivity', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.0 },
  ],
  lifecycle: {
    onDeactivate: clearPulses,
    onReset: clearPulses,
    onCleanup: clearPulses,
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, deltaSeconds } = context;
    const span = getNumberParam(params, 'span', 1.15);
    const sensitivity = getNumberParam(params, 'sensitivity', 1.0);

    // Update active flap burst arcs
    for (let i = PULSES.length - 1; i >= 0; i--) {
      const p = PULSES[i];
      p.life += deltaSeconds;
      if (p.life >= p.maxLife) {
        PULSES.splice(i, 1);
        continue;
      }
      const t = p.life / p.maxLife;
      const r = p.radius + t * 140;
      ctx.strokeStyle = `rgba(216, 121, 77, ${(1 - t) * 0.72})`;
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath();
      const start = p.dir < 0 ? Math.PI * 0.65 : -Math.PI * 0.35;
      const end = p.dir < 0 ? Math.PI * 1.35 : Math.PI * 0.35;
      ctx.arc(p.x, p.y, r, start, end);
      ctx.stroke();
    }

    if (!vision || vision.poses.length === 0) return;

    const pose = vision.poses[0];
    const ls = pose.arms.leftShoulder;
    const rs = pose.arms.rightShoulder;
    const lw = pose.arms.leftWrist;
    const rw = pose.arms.rightWrist;
    if (!ls || !rs || !lw || !rw) return;

    const pLS = projection.project(ls.x, ls.y);
    const pRS = projection.project(rs.x, rs.y);
    const pLW = projection.project(lw.x, lw.y);
    const pRW = projection.project(rw.x, rw.y);

    // Prefer debounced GestureEngine arm state when active
    const armState = gestures?.arms;
    const leftLift = armState?.detected ? armState.leftLift : (pLS.y - pLW.y) / 140;
    const rightLift = armState?.detected ? armState.rightLift : (pRS.y - pRW.y) / 140;
    const flapVelL = armState?.detected ? armState.leftSpeed : (prevLeftLift - leftLift) / deltaSeconds;
    const flapVelR = armState?.detected ? armState.rightSpeed : (prevRightLift - rightLift) / deltaSeconds;
    prevLeftLift = leftLift;
    prevRightLift = rightLift;

    const triggerThreshold = 1.6 / sensitivity;
    const triggeredByEvent = gestures?.activeEvents.some((e) => e.type === 'arm_movement');
    if ((triggeredByEvent || flapVelL > triggerThreshold) && PULSES.length < 18) {
      PULSES.push({ active: true, x: pLS.x, y: pLS.y, dir: pLW.x < pLS.x ? -1 : 1, life: 0, maxLife: 0.75, radius: 32 });
    }
    if ((triggeredByEvent || flapVelR > triggerThreshold) && PULSES.length < 18) {
      PULSES.push({ active: true, x: pRS.x, y: pRS.y, dir: pRW.x < pRS.x ? -1 : 1, life: 0, maxLife: 0.75, radius: 32 });
    }

    const drawWing = (shoulder: { x: number; y: number }, wrist: { x: number; y: number }, lift: number) => {
      const dir = wrist.x < shoulder.x ? -1 : 1;
      const baseAngle = Math.atan2(wrist.y - shoulder.y, wrist.x - shoulder.x);
      const feathers = 6;
      const reach = Math.max(90, Math.hypot(wrist.x - shoulder.x, wrist.y - shoulder.y) * 1.15) * span;

      for (let f = 0; f < feathers; f++) {
        const u = f / (feathers - 1);
        const angle = baseAngle + dir * (u * 0.65);
        const len = reach * (1 - u * 0.42);
        const tipX = shoulder.x + Math.cos(angle) * len;
        const tipY = shoulder.y + Math.sin(angle) * len + Math.max(0, -lift) * 12;

        const grad = ctx.createLinearGradient(shoulder.x, shoulder.y, tipX, tipY);
        grad.addColorStop(0, 'rgba(216, 121, 77, 0.74)');
        grad.addColorStop(0.65, 'rgba(216, 162, 86, 0.54)');
        grad.addColorStop(1, 'rgba(198, 212, 123, 0.10)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 10 - u * 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shoulder.x, shoulder.y);
        ctx.quadraticCurveTo(
          (shoulder.x + tipX) * 0.5,
          (shoulder.y + tipY) * 0.5 - 24 * (1 - u * 0.5),
          tipX,
          tipY,
        );
        ctx.stroke();
      }
    };

    drawWing(pLS, pLW, leftLift);
    drawWing(pRS, pRW, rightLift);
  },
};
