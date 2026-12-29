import { getBooleanParam, getStringParam } from '../../EffectSettings';
import { drawCoverMirrored } from '../../helpers/compositing';
import type { PlayCamEffectModule } from '../../types';

interface FrameTrail {
  x: number;
  y: number;
  w: number;
  h: number;
  life: number;
}

const TRAILS: FrameTrail[] = [];
let trailTimer = 0;

function clearTrails(): void {
  TRAILS.length = 0;
  trailTimer = 0;
}

export const handFilmEffect: PlayCamEffectModule = {
  id: 'hand-film',
  name: 'HAND FILM',
  description: 'Artistic 35mm cinema strip stretched live between your index fingertips with exposure markings.',
  category: 'creative',
  group: 'additional',
  iconKey: 'hand-film',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Hold both hands up and move your index fingertips to stretch and frame the film window.',
  designNote: 'Renders a cover-cropped live video frame between two index fingertips (or thumb-to-index on one hand) with 35mm sprockets, tint grades, and ghost trails.',
  parameters: [
    {
      kind: 'select',
      key: 'grade',
      label: 'Film stock',
      defaultValue: 'cyan-noir',
      options: [
        { label: 'Cyan Noir', value: 'cyan-noir' },
        { label: 'Kodak Amber', value: 'amber' },
        { label: 'Clean Neutral', value: 'neutral' },
      ],
    },
    { kind: 'toggle', key: 'showTrails', label: 'Frame ghost trails', defaultValue: true },
  ],
  lifecycle: {
    onDeactivate: clearTrails,
    onReset: clearTrails,
    onCleanup: clearTrails,
  },
  render(ctx, context) {
    const { videoElement, vision, projection, params, deltaSeconds, timeSeconds } = context;
    if (!videoElement || videoElement.readyState < 2 || !vision || vision.hands.length === 0) return;

    const grade = getStringParam(params, 'grade', 'cyan-noir');
    const showTrails = getBooleanParam(params, 'showTrails', true);

    let a: { x: number; y: number } | null = null;
    let b: { x: number; y: number } | null = null;

    if (vision.hands.length >= 2) {
      const h0 = vision.hands[0].landmarks[8];
      const h1 = vision.hands[1].landmarks[8];
      if (h0 && h1) {
        a = projection.project(h0.x, h0.y);
        b = projection.project(h1.x, h1.y);
      }
    } else {
      const thumb = vision.hands[0].landmarks[4];
      const index = vision.hands[0].landmarks[8];
      if (thumb && index) {
        a = projection.project(thumb.x, thumb.y);
        b = projection.project(index.x, index.y);
      }
    }
    if (!a || !b) return;

    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const midY = (a.y + b.y) * 0.5;
    const width = Math.max(140, maxX - minX);
    const height = Math.max(88, Math.min(360, width * 0.58));
    const x = minX;
    const y = midY - height * 0.5;
    const railH = 18;

    // Optional ghost trail frames
    if (showTrails) {
      trailTimer += deltaSeconds;
      if (trailTimer > 0.14) {
        trailTimer = 0;
        TRAILS.unshift({ x, y, w: width, h: height, life: 0.6 });
        if (TRAILS.length > 5) TRAILS.pop();
      }
      for (let i = TRAILS.length - 1; i >= 0; i--) {
        const tr = TRAILS[i];
        tr.life -= deltaSeconds;
        if (tr.life <= 0) {
          TRAILS.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(34, 211, 238, ${tr.life * 0.45})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(tr.x, tr.y, tr.w, tr.h);
      }
    }

    // Slight dim around outside film frame
    ctx.fillStyle = 'rgba(4, 6, 12, 0.35)';
    ctx.fillRect(0, 0, context.canvasWidth, context.canvasHeight);

    // 35mm film strip backing
    ctx.fillStyle = 'rgba(6, 7, 11, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x - 8, y - railH, width + 16, height + railH * 2, 8);
    ctx.fill();

    // Aspect-preserving live camera window inside frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();

    drawCoverMirrored(ctx, videoElement, videoElement.videoWidth, videoElement.videoHeight, projection);

    if (grade === 'cyan-noir') {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.fillRect(x, y, width, height);
    } else if (grade === 'amber') {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.fillRect(x, y, width, height);
    }

    // Subtle film gate reticle & timecode stamp
    const cx = x + width * 0.5;
    const cy = y + height * 0.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy);
    ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10);
    ctx.stroke();
    ctx.restore();

    // Film sprocket holes along top and bottom rails
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    const holeSpacing = 24;
    for (let hx = x + 6; hx < x + width - 12; hx += holeSpacing) {
      ctx.fillRect(hx, y - railH + 5, 10, 8);
      ctx.fillRect(hx, y + height + 5, 10, 8);
    }

    // Frame stamp
    const frameNo = Math.floor(timeSeconds * 24) % 9999;
    ctx.font = '500 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FBBF24';
    ctx.fillText(`35MM · FR ${String(frameNo).padStart(4, '0')}`, x + 8, y + height - 8);

    // Border & fingertip anchors
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, width, height);

    for (const pt of [a, b]) {
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
};
