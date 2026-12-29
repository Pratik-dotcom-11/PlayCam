import { getStringParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

export const handFilmEffect: PlayCamEffectModule = {
  id: 'hand-film',
  name: 'HAND FILM',
  description: 'Floating cinema film-strip window stretched between your two index fingertips.',
  category: 'creative',
  group: 'additional',
  iconKey: 'hand-film',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Hold both hands up and move your index fingertips to stretch the film window.',
  designNote: 'Creative interpretation: projects a sprocketed 35mm cinema frame spanning between two index fingertips (or thumb-to-index on one hand) displaying the live video feed.',
  parameters: [
    {
      kind: 'select',
      key: 'grade',
      label: 'Film tint',
      defaultValue: 'cyan-noir',
      options: [
        { label: 'Cyan Noir', value: 'cyan-noir' },
        { label: 'Warm Amber', value: 'amber' },
        { label: 'Clean Neutral', value: 'neutral' },
      ],
    },
  ],
  render(ctx, context) {
    const { videoElement, vision, projection, params } = context;
    if (!videoElement || videoElement.readyState < 2 || !vision || vision.hands.length === 0) return;

    const grade = getStringParam(params, 'grade', 'cyan-noir');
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
    const width = Math.max(120, maxX - minX);
    const height = Math.max(76, Math.min(340, width * 0.58));
    const x = minX;
    const y = midY - height * 0.5;
    const railH = 16;

    // Film backing
    ctx.fillStyle = 'rgba(6, 7, 11, 0.94)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - railH, width + 12, height + railH * 2, 8);
    ctx.fill();

    // Live camera window inside frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();

    if (projection.mirrored) {
      ctx.translate(x + width, y);
      ctx.scale(-1, 1);
      ctx.drawImage(videoElement, 0, 0, width, height);
    } else {
      ctx.drawImage(videoElement, x, y, width, height);
    }

    if (grade === 'cyan-noir') {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.fillRect(x, y, width, height);
    } else if (grade === 'amber') {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
      ctx.fillRect(x, y, width, height);
    }
    ctx.restore();

    // Film sprocket holes along top and bottom rails
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    const holeSpacing = 22;
    for (let hx = x + 6; hx < x + width - 10; hx += holeSpacing) {
      ctx.fillRect(hx, y - railH + 4, 10, 8);
      ctx.fillRect(hx, y + height + 4, 10, 8);
    }

    // Corner border highlight & finger anchors
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, width, height);

    for (const pt of [a, b]) {
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};
