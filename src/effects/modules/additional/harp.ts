import { getBooleanParam, getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

interface HarpString {
  energy: number;
  phase: number;
  freq: number;
  note: string;
}

interface PluckSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

const SCALE: readonly { freq: number; note: string }[] = [
  { freq: 261.63, note: 'C4' },
  { freq: 293.66, note: 'D4' },
  { freq: 329.63, note: 'E4' },
  { freq: 392.0, note: 'G4' },
  { freq: 440.0, note: 'A4' },
  { freq: 523.25, note: 'C5' },
  { freq: 587.33, note: 'D5' },
  { freq: 659.25, note: 'E5' },
  { freq: 783.99, note: 'G5' },
  { freq: 880.0, note: 'A5' },
];

const STRINGS: HarpString[] = SCALE.map((item) => ({ energy: 0, phase: 0, freq: item.freq, note: item.note }));
const SPARKS: PluckSpark[] = [];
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
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.0);
  } catch {
    // Audio playback may be blocked until user gesture
  }
}

function resetHarp(): void {
  for (const s of STRINGS) {
    s.energy = 0;
    s.phase = 0;
  }
  SPARKS.length = 0;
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
  description: 'Interactive virtual optical harp with labeled pentatonic strings, pluck sparks, and optional audio.',
  category: 'gesture',
  group: 'additional',
  iconKey: 'harp',
  requiredModels: ['hand'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Sweep your fingertips horizontally across the glowing harp strings.',
  designNote: 'Pentatonic virtual string array with damped harmonic vibration, pluck spark bursts, note indicators, and optional Web Audio synthesis.',
  parameters: [
    { kind: 'range', key: 'strings', label: 'String count', min: 5, max: 10, step: 1, defaultValue: 8 },
    { kind: 'range', key: 'resonance', label: 'Decay length', min: 0.4, max: 2.0, step: 0.1, defaultValue: 1.15 },
    { kind: 'toggle', key: 'showNotes', label: 'Show note labels', defaultValue: true },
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
    const resonance = getNumberParam(params, 'resonance', 1.15);
    const showNotes = getBooleanParam(params, 'showNotes', true);
    const soundEnabled = getBooleanParam(params, 'sound', false);

    const marginX = w * 0.12;
    const usableW = Math.max(120, w - marginX * 2);
    const topY = h * 0.14;
    const bottomY = h * 0.84;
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
              const hue = 185 + (i / count) * 95;
              for (let k = 0; k < 6; k++) {
                SPARKS.push({
                  x: sx,
                  y: p.y,
                  vx: (Math.random() - 0.5) * 180,
                  vy: (Math.random() - 0.5) * 140,
                  life: 0.55,
                  hue,
                });
              }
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
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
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

      if (s.energy > 0.05) {
        ctx.strokeStyle = `hsla(${hue}, 92%, 66%, ${0.38 * s.energy})`;
        ctx.lineWidth = 9 * s.energy + 2;
        ctx.beginPath();
        ctx.moveTo(baseX, topY);
        ctx.quadraticCurveTo(baseX + Math.sin(s.phase) * amp, (topY + bottomY) * 0.5, baseX, bottomY);
        ctx.stroke();
      }

      ctx.strokeStyle =
        s.energy > 0.05
          ? `hsla(${hue}, 95%, 84%, ${0.58 + s.energy * 0.42})`
          : 'rgba(203, 213, 225, 0.34)';
      ctx.lineWidth = 1.4 + s.energy * 1.4;
      ctx.beginPath();
      ctx.moveTo(baseX, topY);
      ctx.quadraticCurveTo(baseX + Math.sin(s.phase) * amp, (topY + bottomY) * 0.5, baseX, bottomY);
      ctx.stroke();

      ctx.fillStyle = s.energy > 0.08 ? `hsl(${hue}, 95%, 74%)` : 'rgba(148, 163, 184, 0.55)';
      ctx.beginPath();
      ctx.arc(baseX, topY, 3, 0, Math.PI * 2);
      ctx.arc(baseX, bottomY, 3, 0, Math.PI * 2);
      ctx.fill();

      if (showNotes) {
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = s.energy > 0.12 ? `hsl(${hue}, 95%, 80%)` : 'rgba(155, 165, 183, 0.72)';
        const nw = ctx.measureText(s.note).width;
        ctx.fillText(s.note, baseX - nw * 0.5, topY - 10);
      }
    }

    // Update & render pluck sparks
    for (let i = SPARKS.length - 1; i >= 0; i--) {
      const sp = SPARKS[i];
      sp.life -= deltaSeconds;
      if (sp.life <= 0) {
        SPARKS.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * deltaSeconds;
      sp.y += sp.vy * deltaSeconds;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
      ctx.fillStyle = `hsla(${sp.hue}, 95%, 78%, ${sp.life * 1.6})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.5 * (sp.life / 0.55) + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};
