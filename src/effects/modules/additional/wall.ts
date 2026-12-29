import { getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

const COLS = 20;
const ROWS = 12;
const energyGrid = new Float32Array(COLS * ROWS);
const nextGrid = new Float32Array(COLS * ROWS);

function clearGrid(): void {
  energyGrid.fill(0);
  nextGrid.fill(0);
}

export const wallEffect: PlayCamEffectModule = {
  id: 'wall',
  name: 'WALL',
  description: 'Interactive spatial tile wall with ripple propagation driven by hands, pose arms, and gestures.',
  category: 'visual',
  group: 'additional',
  iconKey: 'wall',
  requiredModels: ['hand', 'pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Sweep your hands or arms across the camera view to ripple energy through the wall.',
  designNote: 'Projects a reactive tile grid whose cells charge from hand/pose landmarks and gesture waves, diffusing ripples softly across neighboring tiles.',
  parameters: [
    { kind: 'range', key: 'decay', label: 'Trail fade', min: 0.5, max: 3.0, step: 0.1, defaultValue: 1.3 },
    { kind: 'range', key: 'opacity', label: 'Tile intensity', min: 0.2, max: 0.9, step: 0.05, defaultValue: 0.62 },
  ],
  lifecycle: {
    onDeactivate: clearGrid,
    onReset: clearGrid,
    onCleanup: clearGrid,
  },
  render(ctx, context) {
    const { vision, gestures, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const decay = getNumberParam(params, 'decay', 1.3);
    const opacity = getNumberParam(params, 'opacity', 0.62);

    const cellW = w / COLS;
    const cellH = h / ROWS;

    // Decay + soft 4-neighbor ripple diffusion
    const fade = Math.exp(-decay * deltaSeconds);
    const spread = Math.min(0.22, deltaSeconds * 3.2);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const idx = r * COLS + c;
        let maxNeighbor = energyGrid[idx];
        if (c > 0 && energyGrid[idx - 1] > maxNeighbor) maxNeighbor = energyGrid[idx - 1];
        if (c < COLS - 1 && energyGrid[idx + 1] > maxNeighbor) maxNeighbor = energyGrid[idx + 1];
        if (r > 0 && energyGrid[idx - COLS] > maxNeighbor) maxNeighbor = energyGrid[idx - COLS];
        if (r < ROWS - 1 && energyGrid[idx + COLS] > maxNeighbor) maxNeighbor = energyGrid[idx + COLS];
        nextGrid[idx] = (energyGrid[idx] + (maxNeighbor - energyGrid[idx]) * spread) * fade;
      }
    }
    energyGrid.set(nextGrid);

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

    // Amplify wall wave on discrete gesture events (swipe / arm flap)
    if (gestures) {
      for (const ev of gestures.activeEvents) {
        if (ev.type === 'arm_movement') {
          const row = Math.max(0, Math.min(ROWS - 1, Math.floor(ev.position.y * ROWS)));
          for (let c = 0; c < COLS; c++) {
            energyGrid[row * COLS + c] = 1;
          }
        } else if (ev.type === 'swipe_left' || ev.type === 'swipe_right' || ev.type === 'swipe_up' || ev.type === 'swipe_down') {
          energize(ev.position.x, ev.position.y, 1.0);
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
