import { HandLandmarker } from '@mediapipe/tasks-vision';
import { getBooleanParam, getNumberParam, getStringParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const TIP_INDICES = new Set([4, 8, 12, 16, 20]);

function getXrayPalette(name: string): { bone: string; glow: string; joint: string; tip: string } {
  if (name === 'ice-white') {
    return {
      bone: '#E2E8F0',
      glow: 'rgba(186, 230, 253, 0.55)',
      joint: '#F8FAFC',
      tip: '#22D3EE',
    };
  }
  if (name === 'amber') {
    return {
      bone: '#FBBF24',
      glow: 'rgba(251, 146, 60, 0.55)',
      joint: '#FEF3C7',
      tip: '#FB923C',
    };
  }
  return {
    bone: '#67E8F9',
    glow: 'rgba(139, 92, 246, 0.62)',
    joint: '#F4F6FA',
    tip: '#22D3EE',
  };
}

export const xrayEffect: PlayCamEffectModule = {
  id: 'xray',
  name: 'X-RAY',
  description: 'Luminous 21-joint hand skeleton with bone glow layers, energy pulse waves, and fingertip reticles.',
  category: 'tracking',
  group: 'initial',
  iconKey: 'xray',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Hold one or both hands in front of the camera.',
  parameters: [
    { kind: 'range', key: 'jointRadius', label: 'Joint size', min: 3, max: 14, step: 1, defaultValue: 6 },
    { kind: 'range', key: 'glowStrength', label: 'Bone glow', min: 0.2, max: 2, step: 0.1, defaultValue: 1.15 },
    { kind: 'toggle', key: 'showLabels', label: 'Show landmark indices', defaultValue: false },
    { kind: 'toggle', key: 'showPulse', label: 'Traveling pulse wave', defaultValue: true },
    {
      kind: 'select',
      key: 'palette',
      label: 'Phosphor palette',
      defaultValue: 'cyan-violet',
      options: [
        { label: 'Cyan & Violet', value: 'cyan-violet' },
        { label: 'Clinical Ice', value: 'ice-white' },
        { label: 'Thermal Amber', value: 'amber' },
      ],
    },
  ],
  render(ctx, context) {
    const { vision, projection, params, timeSeconds } = context;
    if (!vision || vision.hands.length === 0) return;

    const jointRadius = getNumberParam(params, 'jointRadius', 6);
    const glowStrength = getNumberParam(params, 'glowStrength', 1.15);
    const showLabels = getBooleanParam(params, 'showLabels', false);
    const showPulse = getBooleanParam(params, 'showPulse', true);
    const palette = getXrayPalette(getStringParam(params, 'palette', 'cyan-violet'));

    for (const hand of vision.hands) {
      const lms = hand.landmarks;
      const pts = lms.map((lm) => projection.project(lm.x, lm.y));

      // Subtle dark x-ray contrast halo behind palm
      if (pts[0] && pts[9]) {
        const palmR = Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y) * 1.4;
        const palmGrad = ctx.createRadialGradient(
          pts[9].x,
          pts[9].y,
          palmR * 0.1,
          pts[9].x,
          pts[9].y,
          palmR,
        );
        palmGrad.addColorStop(0, 'rgba(6, 12, 26, 0.45)');
        palmGrad.addColorStop(1, 'rgba(6, 12, 26, 0)');
        ctx.fillStyle = palmGrad;
        ctx.beginPath();
        ctx.arc(pts[9].x, pts[9].y, palmR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pass 1: wide outer bone glow (screen-blended, no expensive shadowBlur per segment)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = palette.glow;
      ctx.globalAlpha = Math.min(1, 0.36 * glowStrength);
      ctx.lineWidth = jointRadius * 2.4;
      ctx.beginPath();
      for (const conn of HandLandmarker.HAND_CONNECTIONS) {
        const a = pts[conn.start];
        const b = pts[conn.end];
        if (!a || !b) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Pass 2: crisp inner bone tube
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = palette.bone;
      ctx.lineWidth = Math.max(2, jointRadius * 0.62);
      ctx.stroke();

      // Pass 3: subtle skeletal core highlight
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1, jointRadius * 0.22);
      ctx.stroke();
      ctx.restore();

      // Traveling energy wave from wrist (0) through joints to tips (4,8,12,16,20)
      const wavePhase = (timeSeconds * 1.9) % 1;

      // Render joints & fingertip reticles
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const isTip = TIP_INDICES.has(i);
        const depth = Math.max(0.75, Math.min(1.28, 1 - (lms[i]?.z ?? 0) * 2.2));
        const r = jointRadius * depth * (isTip ? 1.1 : 0.72);

        if (showPulse) {
          const fingerDist = (i % 4) / 4;
          const distDelta = Math.abs(wavePhase - fingerDist);
          const energy = Math.max(0, 1 - distDelta * 4.5);
          if (energy > 0.08) {
            ctx.fillStyle = palette.tip;
            ctx.globalAlpha = energy * 0.48 * Math.min(1.2, glowStrength);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r * (1.8 + energy * 1.1), 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }

        // Joint socket ring
        ctx.fillStyle = 'rgba(6, 7, 11, 0.75)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isTip ? palette.tip : palette.joint;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (isTip) {
          const ringR = r + 6 + Math.sin(timeSeconds * 3.5 + i) * 1.5;
          const angle = timeSeconds * 1.4 + i;
          ctx.strokeStyle = palette.tip;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, angle, angle + Math.PI * 0.8);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, angle + Math.PI, angle + Math.PI * 1.8);
          ctx.stroke();
        }

        if (showLabels) {
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillStyle = '#F4F6FA';
          ctx.fillText(String(i), p.x + r + 5, p.y + 3);
        }
      }

      if (pts[0]) {
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = palette.tip;
        ctx.fillText(
          `${hand.handedness.toUpperCase()} · ${Math.round(hand.confidence * 100)}%`,
          pts[0].x + 14,
          pts[0].y + 20,
        );
      }
    }
  },
};
