import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const COLS = 20;
const ROWS = 12;
const energyGrid = new Float32Array(COLS * ROWS);

function clearGrid(): void {
  energyGrid.fill(0);
}

export const wallEffect: PlayCamEffectModule = {
  id: 'wall',
  name: 'WALL',
  description: 'Reactive luminous tile wall that illuminates and pulses wherever hands or body joints pass.',
  category: 'visual',
  group: 'additional',
  iconKey: 'wall',
  requiredModels: ['hand', 'pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Sweep your hands or arms across the camera view to light up wall tiles.',
  designNote: 'Creative interpretation: projects a full-frame interactive grid whose cells charge up on contact with tracked landmarks and slowly decay.',
  parameters: [
    { kind: 'range', key: 'decay', label: 'Trail fade', min: 0.5, max: 3.0, step: 0.1, defaultValue: 1.4 },
    { kind: 'range', key: 'opacity', label: 'Tile intensity', min: 0.2, max: 0.9, step: 0.05, defaultValue: 0.6 },
  ],
  lifecycle: {
    onDeactivate: clearGrid,
    onReset: clearGrid,
    onCleanup: clearGrid,
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const decay = getNumberParam(params, 'decay', 1.4);
    const opacity = getNumberParam(params, 'opacity', 0.6);

    const cellW = w / COLS;
    const cellH = h / ROWS;

    // Decay existing cell energies
    const fade = Math.exp(-decay * deltaSeconds);
    for (let i = 0; i < energyGrid.length; i++) {
      energyGrid[i] *= fade;
    }

    // Charge tiles touched by hands or pose wrists
    const energize = (nx: number, ny: number, amount: number) => {
      const p = projection.project(nx, ny);
      const col = Math.floor(p.x / cellW);
      const row = Math.floor(p.y / cellH);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = col + dx;
          const ry = row + dy;
          if (cx < 0 || cx >= COLS || ry < 0 || ry >= ROWS) continue;
          const idx = ry * COLS + cx;
          const distFactor = dx === 0 && dy === 0 ? 1 : 0.45;
          energyGrid[idx] = Math.min(1, Math.max(energyGrid[idx], amount * distFactor));
        }
      }
    };

    if (vision) {
      for (const hand of vision.hands) {
        for (const lmIdx of [0, 4, 8, 12, 16, 20]) {
          const lm = hand.landmarks[lmIdx];
          if (lm) energize(lm.x, lm.y, 1.0);
        }
      }
      for (const pose of vision.poses) {
        for (const lmIdx of [13, 14, 15, 16]) {
          const lm = pose.landmarks[lmIdx];
          if (lm && (lm.visibility ?? 1) > 0.4) energize(lm.x, lm.y, 0.85);
        }
      }
    }

    const pad = 3;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const e = energyGrid[r * COLS + c];
        const x = c * cellW + pad;
        const y = r * cellH + pad;
        const tw = cellW - pad * 2;
        const th = cellH - pad * 2;

        if (e > 0.04) {
          const hue = 188 + (1 - e) * 85;
          ctx.fillStyle = `hsla(${hue}, 88%, 62%, ${e * opacity})`;
          ctx.fillRect(x, y, tw, th);
          ctx.strokeStyle = `hsla(${hue}, 95%, 80%, ${e * 0.85})`;
          ctx.lineWidth = 1.25;
          ctx.strokeRect(x, y, tw, th);
        } else {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, tw, th);
        }
      }
    }
  },
};
