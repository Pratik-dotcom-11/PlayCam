import { useEffect, useRef, useState } from 'react';
import { PRODUCT_IDENTITY } from '../../../core/config/app';

interface IntroSequenceProps {
  readonly onComplete: () => void;
}

interface IntroParticle {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  colorIndex: number;
  size: number;
  delay: number;
  speed: number;
}

const INTRO_DURATION_MS = 2500;
const PARTICLE_COLORS = ['#D8794D', '#F1EDE4', '#C6D47B', '#E5C89E', '#8B927E'] as const;

function sampleLogoTargets(
  width: number,
  height: number,
  maxPoints: number,
): Array<{ x: number; y: number }> {
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return [];

  const fontSize = Math.max(48, Math.min(width * 0.14, 152));
  ctx.fillStyle = '#F1EDE4';
  ctx.font = `600 ${fontSize}px "Space Grotesk", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PRODUCT_IDENTITY.name, width / 2, height / 2);

  const image = ctx.getImageData(0, 0, width, height).data;
  const candidates: Array<{ x: number; y: number }> = [];
  const step = width < 640 ? 5 : 6;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      if (image[(y * width + x) * 4 + 3] > 140) {
        candidates.push({ x, y });
      }
    }
  }

  if (candidates.length <= maxPoints) return candidates;
  const stride = candidates.length / maxPoints;
  const sampled: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < maxPoints; i++) {
    sampled.push(candidates[Math.floor(i * stride)]);
  }
  return sampled;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function IntroSequence({ onComplete }: IntroSequenceProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const finishTimerRef = useRef<number | null>(null);
  const [fading, setFading] = useState(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFading(true);
    finishTimerRef.current = window.setTimeout(() => {
      finishTimerRef.current = null;
      onCompleteRef.current();
    }, 340);
  };

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      finish();
      return;
    }

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    // Pre-cache static radial bloom canvas once instead of allocating gradients per frame
    const bloomCanvas = document.createElement('canvas');
    bloomCanvas.width = width;
    bloomCanvas.height = height;
    const bCtx = bloomCanvas.getContext('2d');
    const centerX = width / 2;
    const centerY = height / 2;
    if (bCtx) {
      const grad = bCtx.createRadialGradient(
        centerX,
        centerY,
        20,
        centerX,
        centerY,
        Math.min(width, height) * 0.46,
      );
      grad.addColorStop(0, 'rgba(216, 121, 77, 0.22)');
      grad.addColorStop(0.5, 'rgba(139, 146, 126, 0.11)');
      grad.addColorStop(1, 'rgba(23, 23, 21, 0)');
      bCtx.fillStyle = grad;
      bCtx.fillRect(0, 0, width, height);
    }

    const maxPoints = width < 640 ? 380 : 720;
    const targets = sampleLogoTargets(width, height, maxPoints);
    const spreadRadius = Math.max(width, height) * 0.52;

    // Group particles by color index so we issue only 5 fill calls per frame instead of 720
    const buckets: IntroParticle[][] = PARTICLE_COLORS.map(() => []);
    for (let index = 0; index < targets.length; index++) {
      const target = targets[index];
      const angle =
        (index / Math.max(targets.length, 1)) * Math.PI * 2 +
        Math.sin(index * 12.9898) * 1.4;
      const dist = spreadRadius * (0.28 + ((Math.sin(index * 78.233) + 1) * 0.5) * 0.72);
      const colorIndex = index % PARTICLE_COLORS.length;
      buckets[colorIndex].push({
        startX: centerX + Math.cos(angle) * dist,
        startY: centerY + Math.sin(angle) * dist,
        targetX: target.x,
        targetY: target.y,
        colorIndex,
        size: 1.8 + ((Math.cos(index * 31.7) + 1) * 0.5) * 1.6,
        delay: (index % 18) * 0.012,
        speed: 0.92 + ((index * 17) % 9) * 0.03,
      });
    }

    const startTime = performance.now();
    const fontSize = Math.max(48, Math.min(width * 0.14, 152));
    const fontStr = `600 ${fontSize}px "Space Grotesk", system-ui, sans-serif`;

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / INTRO_DURATION_MS, 1);

      ctx.fillStyle = '#171715';
      ctx.fillRect(0, 0, width, height);

      ctx.globalAlpha = 0.35 + Math.sin(t * Math.PI) * 0.65;
      ctx.drawImage(bloomCanvas, 0, 0);

      const particleFade = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
      if (particleFade > 0.01) {
        ctx.globalAlpha = particleFade;
        for (let c = 0; c < buckets.length; c++) {
          const list = buckets[c];
          if (list.length === 0) continue;
          ctx.fillStyle = PARTICLE_COLORS[c];
          ctx.beginPath();
          for (let i = 0; i < list.length; i++) {
            const p = list[i];
            const localT = Math.max(0, Math.min(1, ((t - p.delay) / 0.56) * p.speed));
            const ease = easeOutExpo(localT);
            const x = p.startX + (p.targetX - p.startX) * ease;
            const y = p.startY + (p.targetY - p.startY) * ease;
            const r = p.size * (1.2 - ease * 0.25);
            ctx.rect(x - r * 0.5, y - r * 0.5, r, r);
          }
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (t > 0.46) {
        const reveal = Math.min(1, (t - 0.46) / 0.24);
        const depthAlpha = reveal * (t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1);
        ctx.font = fontStr;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let l = 2; l >= 1; l--) {
          ctx.globalAlpha = depthAlpha * (0.14 - l * 0.03);
          ctx.fillStyle = l % 2 === 0 ? '#D8794D' : '#8B927E';
          ctx.fillText(PRODUCT_IDENTITY.name, centerX + l * 1.8, centerY + l * 1.8);
        }

        ctx.globalAlpha = depthAlpha;
        const sweepX = centerX - fontSize * 3.0 + ((t - 0.46) / 0.54) * fontSize * 6.0;
        const textGrad = ctx.createLinearGradient(sweepX - 110, centerY, sweepX + 110, centerY);
        textGrad.addColorStop(0, '#E6DDCF');
        textGrad.addColorStop(0.5, '#F1EDE4');
        textGrad.addColorStop(1, '#D8794D');
        ctx.fillStyle = textGrad;
        ctx.fillText(PRODUCT_IDENTITY.name, centerX, centerY);
        ctx.globalAlpha = 1;
      }

      if (elapsed < INTRO_DURATION_MS) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        finish();
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="dialog"
      aria-label="PlayCam opening animation"
      aria-modal="false"
      className={`fixed inset-0 z-50 bg-[#171715] transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <button
        type="button"
        onClick={finish}
        className="fixed bottom-8 right-6 sm:right-10 px-4 py-2 min-h-[40px] border border-[rgba(241,237,228,0.14)] bg-[#24231F]/85 text-xs font-medium tracking-wide text-[#F1EDE4] hover:border-[#D8794D] hover:text-[#D8794D] transition-colors cursor-pointer whitespace-nowrap"
      >
        Skip intro
      </button>
    </div>
  );
}
