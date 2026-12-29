import { getNumberParam, getStringParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

export const cloakEffect: PlayCamEffectModule = {
  id: 'cloak',
  name: 'CLOAK',
  description: 'Shimmering holographic energy cloak draped dynamically across shoulders, arms, and torso.',
  category: 'creative',
  group: 'additional',
  iconKey: 'cloak',
  requiredModels: ['pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Step back slightly so your shoulders and upper torso are visible.',
  designNote: 'Creative interpretation: projects a flowing translucent energy mantle with scan ribbons anchored to Pose Landmarker shoulder and hip coordinates.',
  parameters: [
    { kind: 'range', key: 'opacity', label: 'Cloak opacity', min: 0.2, max: 0.95, step: 0.05, defaultValue: 0.68 },
    { kind: 'range', key: 'shimmer', label: 'Ribbon shimmer', min: 0.2, max: 2.0, step: 0.1, defaultValue: 1.0 },
    {
      kind: 'select',
      key: 'tone',
      label: 'Fabric spectrum',
      defaultValue: 'prism',
      options: [
        { label: 'Prism Violet', value: 'prism' },
        { label: 'Obsidian Cyan', value: 'cyan' },
        { label: 'Stealth Silver', value: 'silver' },
      ],
    },
  ],
  render(ctx, context) {
    const { vision, projection, params, timeSeconds, canvasHeight: h } = context;
    if (!vision || vision.poses.length === 0) return;

    const opacity = getNumberParam(params, 'opacity', 0.68);
    const shimmer = getNumberParam(params, 'shimmer', 1.0);
    const tone = getStringParam(params, 'tone', 'prism');

    const colorA =
      tone === 'cyan' ? '34, 211, 238' : tone === 'silver' ? '226, 232, 240' : '139, 92, 246';
    const colorB =
      tone === 'cyan' ? '14, 116, 144' : tone === 'silver' ? '100, 116, 139' : '34, 211, 238';

    for (const pose of vision.poses) {
      const lms = pose.landmarks;
      const ls = lms[11];
      const rs = lms[12];
      const lh = lms[23];
      const rh = lms[24];
      if (!ls || !rs) continue;

      const pLS = projection.project(ls.x, ls.y);
      const pRS = projection.project(rs.x, rs.y);
      const shoulderW = Math.hypot(pRS.x - pLS.x, pRS.y - pLS.y);
      const centerX = (pLS.x + pRS.x) * 0.5;
      const topY = Math.min(pLS.y, pRS.y) - shoulderW * 0.14;

      const leftSide = pLS.x < pRS.x ? pLS : pRS;
      const rightSide = pLS.x < pRS.x ? pRS : pLS;

      const pLH = lh ? projection.project(lh.x, lh.y) : { x: leftSide.x - shoulderW * 0.35, y: h };
      const pRH = rh ? projection.project(rh.x, rh.y) : { x: rightSide.x + shoulderW * 0.35, y: h };
      const bottomY = Math.min(h + 24, Math.max(pLH.y, pRH.y) + shoulderW * 0.9);
      const wave = Math.sin(timeSeconds * 2.2) * 18 * shimmer;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftSide.x - shoulderW * 0.24, topY);
      ctx.quadraticCurveTo(centerX, topY - shoulderW * 0.1, rightSide.x + shoulderW * 0.24, topY);
      ctx.quadraticCurveTo(
        rightSide.x + shoulderW * 0.52 + wave,
        (topY + bottomY) * 0.52,
        rightSide.x + shoulderW * 0.64 - wave * 0.6,
        bottomY,
      );
      ctx.lineTo(leftSide.x - shoulderW * 0.64 + wave * 0.6, bottomY);
      ctx.quadraticCurveTo(
        leftSide.x - shoulderW * 0.52 - wave,
        (topY + bottomY) * 0.52,
        leftSide.x - shoulderW * 0.24,
        topY,
      );
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(centerX, topY, centerX, bottomY);
      bodyGrad.addColorStop(0, `rgba(${colorA}, ${opacity * 0.52})`);
      bodyGrad.addColorStop(0.55, `rgba(10, 12, 24, ${opacity * 0.78})`);
      bodyGrad.addColorStop(1, `rgba(${colorB}, ${opacity * 0.28})`);
      ctx.fillStyle = bodyGrad;
      ctx.fill();

      // Clip inside cloak for shimmering vertical energy ribbons
      ctx.clip();
      const ribbons = 9;
      for (let i = 0; i < ribbons; i++) {
        const u = i / (ribbons - 1);
        const rx = leftSide.x - shoulderW * 0.55 + u * shoulderW * 2.1;
        const drift = Math.sin(timeSeconds * 2.8 * shimmer + i * 0.9) * 14;
        const ribGrad = ctx.createLinearGradient(rx, topY, rx + drift, bottomY);
        ribGrad.addColorStop(0, `rgba(${colorB}, ${opacity * 0.55})`);
        ribGrad.addColorStop(0.5, `rgba(${colorA}, ${opacity * 0.14})`);
        ribGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = ribGrad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx, topY);
        ctx.bezierCurveTo(
          rx + drift,
          topY + (bottomY - topY) * 0.35,
          rx - drift,
          topY + (bottomY - topY) * 0.7,
          rx + drift * 0.5,
          bottomY,
        );
        ctx.stroke();
      }
      ctx.restore();

      // Collar seam highlight
      ctx.strokeStyle = `rgba(${colorB}, ${opacity})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(leftSide.x - shoulderW * 0.24, topY);
      ctx.quadraticCurveTo(centerX, topY - shoulderW * 0.1, rightSide.x + shoulderW * 0.24, topY);
      ctx.stroke();
    }
  },
};
