import { getBooleanParam, getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface HarpString {
  energy: number;
  phase: number;
  freq: number;
}

const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const STRINGS: HarpString[] = PENTATONIC.map((freq) => ({ energy: 0, phase: 0, freq }));
const prevFingerX = new Map<string, number>();
let audioCtx: AudioContext | null = null;

function playPluck(freq: number): void {
  try {
    if (!audioCtx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.95);
  } catch {
    // Audio playback may be blocked until user gesture
  }
}

function resetHarp(): void {
  for (const s of STRINGS) {
    s.energy = 0;
    s.phase = 0;
  }
  prevFingerX.clear();
}

function cleanupHarp(): void {
  resetHarp();
  if (audioCtx) {
    void audioCtx.close().catch(() => undefined);
    audioCtx = null;
  }
}

export const harpEffect: PlayCamEffectModule = {
  id: 'harp',
  name: 'HARP',
  description: 'Interactive vertical light strings plucked as your fingertips sweep across the frame.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'harp',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Sweep your fingertips horizontally across the glowing harp strings.',
  designNote: 'Creative interpretation: pentatonic optical string array with damped harmonic vibration and optional Web Audio synthesis.',
  parameters: [
    { kind: 'range', key: 'strings', label: 'String count', min: 5, max: 10, step: 1, defaultValue: 8 },
    { kind: 'range', key: 'resonance', label: 'Decay length', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.1 },
    { kind: 'toggle', key: 'sound', label: 'Synthesize audio', defaultValue: false },
  ],
  lifecycle: {
    onDeactivate: cleanupHarp,
    onReset: resetHarp,
    onCleanup: cleanupHarp,
  },
  render(ctx, context) {
    const { vision, projection, params, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    const count = Math.max(5, Math.min(STRINGS.length, Math.round(getNumberParam(params, 'strings', 8))));
    const resonance = getNumberParam(params, 'resonance', 1.1);
    const soundEnabled = getBooleanParam(params, 'sound', false);

    const marginX = w * 0.12;
    const usableW = Math.max(120, w - marginX * 2);
    const topY = h * 0.14;
    const bottomY = h * 0.86;
    const activeKeys = new Set<string>();

    // Pluck detection from fingertip horizontal crossings
    if (vision && vision.hands.length > 0) {
      vision.hands.forEach((hand, hIdx) => {
        for (const tipIdx of [8, 12, 4]) {
          const lm = hand.landmarks[tipIdx];
          if (!lm) continue;
          const p = projection.project(lm.x, lm.y);
          const key = `${hIdx}-${tipIdx}`;
          activeKeys.add(key);
          const prevX = prevFingerX.get(key);
          prevFingerX.set(key, p.x);

          if (prevX === undefined || p.y < topY || p.y > bottomY) continue;
          for (let i = 0; i < count; i++) {
            const sx = marginX + (usableW * i) / (count - 1);
            const crossed = (prevX < sx && p.x >= sx) || (prevX > sx && p.x <= sx);
            if (crossed) {
              const s = STRINGS[i];
              s.energy = 1;
              if (soundEnabled) playPluck(s.freq);
            }
          }
        }
      });
    }

    for (const k of prevFingerX.keys()) {
      if (!activeKeys.has(k)) prevFingerX.delete(k);
    }

    // Subtle bridge rails
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX - 18, topY);
    ctx.lineTo(marginX + usableW + 18, topY);
    ctx.moveTo(marginX - 18, bottomY);
    ctx.lineTo(marginX + usableW + 18, bottomY);
    ctx.stroke();

    // Render vibrating optical strings
    for (let i = 0; i < count; i++) {
      const s = STRINGS[i];
      s.energy = Math.max(0, s.energy - (deltaSeconds * 0.9) / resonance);
      s.phase += deltaSeconds * (28 + i * 4.5);

      const baseX = marginX + (usableW * i) / (count - 1);
      const amp = s.energy * 18;
      const hue = 185 + (i / count) * 95;

      // Glow pass
      if (s.energy > 0.05) {
        ctx.strokeStyle = `hsla(${hue}, 92%, 66%, ${0.38 * s.energy})`;
        ctx.lineWidth = 8 * s.energy + 2;
        ctx.beginPath();
        ctx.moveTo(baseX, topY);
        const midX = baseX + Math.sin(s.phase) * amp;
        ctx.quadraticCurveTo(midX, (topY + bottomY) * 0.5, baseX, bottomY);
        ctx.stroke();
      }

      // Core string
      ctx.strokeStyle =
        s.energy > 0.05
          ? `hsla(${hue}, 95%, 82%, ${0.55 + s.energy * 0.45})`
          : 'rgba(203, 213, 225, 0.34)';
      ctx.lineWidth = 1.4 + s.energy * 1.4;
      ctx.beginPath();
      const midX = baseX + Math.sin(s.phase) * amp;
      ctx.moveTo(baseX, topY);
      ctx.quadraticCurveTo(midX, (topY + bottomY) * 0.5, baseX, bottomY);
      ctx.stroke();

      // Anchor nodes
      ctx.fillStyle = s.energy > 0.08 ? `hsl(${hue}, 95%, 74%)` : 'rgba(148, 163, 184, 0.55)';
      ctx.beginPath();
      ctx.arc(baseX, topY, 3, 0, Math.PI * 2);
      ctx.arc(baseX, bottomY, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};
