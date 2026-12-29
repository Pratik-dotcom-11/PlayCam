import { HandLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark } from '../../../core/types';
import { getBooleanParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface ShapeMatch {
  readonly label: string;
  readonly hint: string;
  readonly extended: readonly boolean[];
}

function dist(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyBasicShape(lms: readonly NormalizedLandmark[]): ShapeMatch {
  const wrist = lms[0];
  const palmSize = Math.max(0.05, dist(wrist, lms[9]));

  const thumbExt = dist(lms[4], lms[17]) > dist(lms[2], lms[17]) * 1.18;
  const indexExt = dist(lms[8], wrist) > dist(lms[6], wrist) * 1.12;
  const middleExt = dist(lms[12], wrist) > dist(lms[10], wrist) * 1.12;
  const ringExt = dist(lms[16], wrist) > dist(lms[14], wrist) * 1.12;
  const pinkyExt = dist(lms[20], wrist) > dist(lms[18], wrist) * 1.12;

  const pinchDist = dist(lms[4], lms[8]) / palmSize;
  const extended = [thumbExt, indexExt, middleExt, ringExt, pinkyExt];

  if (pinchDist < 0.34 && middleExt && ringExt) {
    return { label: 'OK / PINCH', hint: 'Thumb & index joined', extended };
  }
  if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { label: 'FIST / A', hint: 'Closed hand shape', extended };
  }
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { label: 'POINT / D', hint: 'Index extended', extended };
  }
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return { label: 'PEACE / V', hint: 'Index & middle extended', extended };
  }
  if (indexExt && !middleExt && !ringExt && pinkyExt) {
    return { label: 'ROCK / ILY', hint: 'Index & pinky extended', extended };
  }
  if (thumbExt && indexExt && middleExt && ringExt && pinkyExt) {
    return { label: 'OPEN PALM / 5', hint: 'All fingers extended', extended };
  }
  return { label: 'CUSTOM POSE', hint: 'Adjust fingers to match guide', extended };
}

const FINGER_NAMES = ['T', 'I', 'M', 'R', 'P'];

export const aslEffect: PlayCamEffectModule = {
  id: 'asl',
  name: 'ASL',
  description: 'Lightweight geometric hand-shape guide highlighting basic poses (Open, Fist, Point, Peace, Pinch).',
  category: 'gesture',
  group: 'additional',
  iconKey: 'asl',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Show one hand clearly to classify basic geometric finger shapes.',
  designNote: 'Basic geometric pose heuristic only (5-finger extension ratios) — not a full ASL alphabet or language translator.',
  parameters: [
    { kind: 'toggle', key: 'showSkeleton', label: 'Overlay hand lines', defaultValue: true },
    { kind: 'toggle', key: 'showFingerBars', label: 'Show finger indicators', defaultValue: true },
  ],
  render(ctx, context) {
    const { vision, projection, params } = context;
    if (!vision || vision.hands.length === 0) return;

    const showSkeleton = getBooleanParam(params, 'showSkeleton', true);
    const showFingerBars = getBooleanParam(params, 'showFingerBars', true);

    for (const hand of vision.hands) {
      const lms = hand.landmarks;
      const pts = lms.map((lm) => projection.project(lm.x, lm.y));
      const match = classifyBasicShape(lms);

      if (showSkeleton) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const conn of HandLandmarker.HAND_CONNECTIONS) {
          const a = pts[conn.start];
          const b = pts[conn.end];
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();

        const tips = [4, 8, 12, 16, 20];
        tips.forEach((tipIdx, i) => {
          const p = pts[tipIdx];
          if (!p) return;
          ctx.fillStyle = match.extended[i] ? '#22D3EE' : 'rgba(148, 163, 184, 0.55)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, match.extended[i] ? 6 : 4, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Clean floating label anchored above middle knuckle
      const anchor = pts[9] ?? pts[0];
      if (!anchor) continue;
      const panelX = anchor.x - 84;
      const panelY = Math.max(24, anchor.y - 122);
      const panelW = 168;
      const panelH = showFingerBars ? 68 : 44;

      ctx.fillStyle = 'rgba(6, 7, 11, 0.86)';
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, panelW, panelH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#22D3EE';
      ctx.fillText(match.label, panelX + 12, panelY + 20);

      ctx.font = '400 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(match.hint, panelX + 12, panelY + 35);

      if (showFingerBars) {
        FINGER_NAMES.forEach((letter, i) => {
          const bx = panelX + 12 + i * 30;
          const by = panelY + 46;
          ctx.fillStyle = match.extended[i] ? '#22D3EE' : 'rgba(255,255,255,0.14)';
          ctx.fillRect(bx, by, 22, 6);
          ctx.font = '500 9px "JetBrains Mono", monospace';
          ctx.fillStyle = match.extended[i] ? '#F4F6FA' : '#6F7B90';
          ctx.fillText(letter, bx + 8, by + 17);
        });
      }
    }
  },
};
