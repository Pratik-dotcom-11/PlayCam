import { HandLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark } from '../../../core/types';
import { getBooleanParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface ShapeMatch {
  readonly code: string;
  readonly label: string;
  readonly hint: string;
  readonly extended: readonly boolean[];
}

const SUPPORTED_SIGNS: readonly string[] = [
  'OPEN / 5',
  'FIST / A',
  'POINT / D',
  'PEACE / V',
  'OK / PINCH',
  'ROCK / ILY',
  'THUMB UP',
];

function dist(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyLimitedSign(lms: readonly NormalizedLandmark[]): ShapeMatch {
  const wrist = lms[0];
  const palmSize = Math.max(0.05, dist(wrist, lms[9]));

  const thumbExt = dist(lms[4], lms[17]) > dist(lms[2], lms[17]) * 1.18;
  const thumbUp = thumbExt && lms[4].y < lms[2].y - 0.04;
  const indexExt = dist(lms[8], wrist) > dist(lms[6], wrist) * 1.12;
  const middleExt = dist(lms[12], wrist) > dist(lms[10], wrist) * 1.12;
  const ringExt = dist(lms[16], wrist) > dist(lms[14], wrist) * 1.12;
  const pinkyExt = dist(lms[20], wrist) > dist(lms[18], wrist) * 1.12;

  const pinchDist = dist(lms[4], lms[8]) / palmSize;
  const extended = [thumbExt, indexExt, middleExt, ringExt, pinkyExt];

  if (pinchDist < 0.34 && middleExt && ringExt) {
    return { code: 'OK / PINCH', label: 'OK / Pinch', hint: 'Thumb & index joined', extended };
  }
  if (thumbUp && !indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { code: 'THUMB UP', label: 'Thumbs Up', hint: 'Thumb raised upright', extended };
  }
  if (!indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { code: 'FIST / A', label: 'Closed Fist / A', hint: 'All fingers curled', extended };
  }
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { code: 'POINT / D', label: 'Point / D', hint: 'Index extended', extended };
  }
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return { code: 'PEACE / V', label: 'Peace / V', hint: 'Index & middle extended', extended };
  }
  if (indexExt && !middleExt && !ringExt && pinkyExt) {
    return { code: 'ROCK / ILY', label: 'ILY / Rock', hint: 'Index & pinky extended', extended };
  }
  if (thumbExt && indexExt && middleExt && ringExt && pinkyExt) {
    return { code: 'OPEN / 5', label: 'Open Palm / 5', hint: 'All five fingers open', extended };
  }
  return { code: '—', label: 'Unmatched', hint: 'Try a supported pose below', extended };
}

const FINGER_NAMES = ['T', 'I', 'M', 'R', 'P'];

export const aslEffect: PlayCamEffectModule = {
  id: 'asl',
  name: 'ASL',
  description: 'Limited geometric sign demo recognizing 7 static hand poses. Not a full ASL translator.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'asl',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Show one hand clearly to match one of the 7 supported static poses.',
  designNote: 'Limited demo: supports OPEN/5, FIST/A, POINT/D, PEACE/V, OK/PINCH, ROCK/ILY, and THUMB UP via finger extension ratios. Does not perform full ASL translation.',
  parameters: [
    { kind: 'toggle', key: 'showSkeleton', label: 'Overlay hand lines', defaultValue: true },
    { kind: 'toggle', key: 'showFingerBars', label: 'Show finger indicators', defaultValue: true },
    { kind: 'toggle', key: 'showGuide', label: 'Supported sign strip', defaultValue: true },
  ],
  render(ctx, context) {
    const { vision, projection, params, canvasWidth: w, canvasHeight: h } = context;
    const showSkeleton = getBooleanParam(params, 'showSkeleton', true);
    const showFingerBars = getBooleanParam(params, 'showFingerBars', true);
    const showGuide = getBooleanParam(params, 'showGuide', true);

    let activeCode = '';

    if (vision && vision.hands.length > 0) {
      for (const hand of vision.hands) {
        const lms = hand.landmarks;
        const pts = lms.map((lm) => projection.project(lm.x, lm.y));
        const match = classifyLimitedSign(lms);
        if (!activeCode && match.code !== '—') activeCode = match.code;

        if (showSkeleton) {
          ctx.strokeStyle = 'rgba(216, 121, 77, 0.78)';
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

          [4, 8, 12, 16, 20].forEach((tipIdx, i) => {
            const p = pts[tipIdx];
            if (!p) return;
            ctx.fillStyle = match.extended[i] ? '#C6D47B' : 'rgba(139, 146, 126, 0.55)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, match.extended[i] ? 6 : 4, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        const anchor = pts[9] ?? pts[0];
        if (!anchor) continue;
        const panelX = Math.max(12, Math.min(w - 188, anchor.x - 88));
        const panelY = Math.max(18, anchor.y - 126);
        const panelW = 176;
        const panelH = showFingerBars ? 72 : 46;

        ctx.fillStyle = 'rgba(23, 23, 21, 0.90)';
        ctx.strokeStyle = match.code !== '—' ? 'rgba(198, 212, 123, 0.72)' : 'rgba(241, 237, 228, 0.16)';
        ctx.lineWidth = 1.25;
        ctx.fillRect(panelX, panelY, panelW, panelH);
        ctx.strokeRect(panelX, panelY, panelW, panelH);

        ctx.font = '600 12px "JetBrains Mono", monospace';
        ctx.fillStyle = match.code !== '—' ? '#C6D47B' : '#A8A398';
        ctx.fillText(match.label, panelX + 12, panelY + 21);

        ctx.font = '400 8.5px "Unbounded", sans-serif';
        ctx.fillStyle = '#D9D3C7';
        ctx.fillText(match.hint, panelX + 12, panelY + 36);

        if (showFingerBars) {
          FINGER_NAMES.forEach((letter, i) => {
            const bx = panelX + 12 + i * 31;
            const by = panelY + 47;
            ctx.fillStyle = match.extended[i] ? '#C6D47B' : 'rgba(241, 237, 228, 0.14)';
            ctx.fillRect(bx, by, 23, 6);
            ctx.font = '500 9px "JetBrains Mono", monospace';
            ctx.fillStyle = match.extended[i] ? '#F1EDE4' : '#787469';
            ctx.fillText(letter, bx + 8, by + 17);
          });
        }
      }
    }

    // Compact reference strip documenting exact supported static demo poses
    if (showGuide) {
      const stripY = Math.max(20, h - 76);
      const textGap = 10;
      ctx.font = '500 10px "JetBrains Mono", monospace';
      let totalW = 16;
      for (const item of SUPPORTED_SIGNS) {
        totalW += ctx.measureText(item).width + textGap + 12;
      }
      const startX = Math.max(12, (w - totalW) * 0.5);
      const stripW = Math.min(w - 24, totalW);
      ctx.fillStyle = 'rgba(23, 23, 21, 0.88)';
      ctx.fillRect(startX, stripY, stripW, 26);
      ctx.strokeStyle = 'rgba(241, 237, 228, 0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(startX, stripY, stripW, 26);

      let curX = startX + 10;
      for (const item of SUPPORTED_SIGNS) {
        const iw = ctx.measureText(item).width;
        if (curX + iw > w - 18) break;
        ctx.fillStyle = activeCode === item ? '#C6D47B' : '#A8A398';
        ctx.fillText(item, curX, stripY + 16);
        curX += iw + textGap + 12;
      }
    }
  },
};
