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
  color: string;
  size: number;
  delay: number;
  speed: number;
}

const INTRO_DURATION_MS = 2500;
const PARTICLE_COLORS = ['#22D3EE', '#67E8F9', '#8B5CF6', '#C4B5FD', '#F4F6FA'];

function sampleLogoTargets(width: number, height: number, maxPoints: number): Array<{ x: number; y: number }> {
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return [];

  const fontSize = Math.max(48, Math.min(width * 0.14, 152));
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${fontSize}px Outfit, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PRODUCT_IDENTITY.name, width / 2, height / 2);

  const image = ctx.getImageData(0, 0, width, height).data;
  const candidates: Array<{ x: number; y: number }> = [];
  const step = width < 640 ? 4 : 5;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const alpha = image[(y * width + x) * 4 + 3];
      if (alpha > 140) {
        candidates.push({ x, y });
      }
    }
  }

  if (candidates.length <= maxPoints) {
    return candidates;
  }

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
  const [fading, setFading] = useState(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setFading(true);
    window.setTimeout(() => {
      onComplete();
    }, 380);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      finish();
      return;
    }

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    const maxPoints = width < 640 ? 480 : 920;
    const targets = sampleLogoTargets(width, height, maxPoints);
    const centerX = width / 2;
    const centerY = height / 2;
    const spreadRadius = Math.max(width, height) * 0.55;

    const particles: IntroParticle[] = targets.map((target, index) => {
      const angle = (index / Math.max(targets.length, 1)) * Math.PI * 2 + Math.sin(index * 12.9898) * 1.4;
      const dist = spreadRadius * (0.28 + ((Math.sin(index * 78.233) + 1) * 0.5) * 0.72);
      return {
        startX: centerX + Math.cos(angle) * dist,
        startY: centerY + Math.sin(angle) * dist,
        targetX: target.x,
        targetY: target.y,
        color: PARTICLE_COLORS[index % PARTICLE_COLORS.length],
        size: 1.2 + ((Math.cos(index * 31.7) + 1) * 0.5) * 1.8,
        delay: (index % 20) * 0.012,
        speed: 0.9 + ((index * 17) % 10) * 0.03,
      };
    });

    const startTime = performance.now();
    const fontSize = Math.max(48, Math.min(width * 0.14, 152));

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / INTRO_DURATION_MS, 1);

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#040509';
      ctx.fillRect(0, 0, width, height);

      // Subtle optical bloom backdrop centered on logo
      const bloomAlpha = 0.08 + Math.sin(t * Math.PI) * 0.16;
      const grad = ctx.createRadialGradient(centerX, centerY, 20, centerX, centerY, Math.min(width, height) * 0.45);
      grad.addColorStop(0, `rgba(34, 211, 238, ${bloomAlpha})`);
      grad.addColorStop(0.5, `rgba(139, 92, 246, ${bloomAlpha * 0.55})`);
      grad.addColorStop(1, 'rgba(4, 5, 9, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Converging particle swarm
      const particleFade = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const localT = Math.max(0, Math.min(1, ((t - p.delay) / 0.58) * p.speed));
        const ease = easeOutExpo(localT);
        const x = p.startX + (p.targetX - p.startX) * ease;
        const y = p.startY + (p.targetY - p.startY) * ease;
        const alpha = Math.min(1, localT * 2.2) * particleFade;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(x, y, p.size * (1.2 - ease * 0.25), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Subtle 3D extruded wordmark reveal with volumetric light sweep
      if (t > 0.46) {
        const reveal = Math.min(1, (t - 0.46) / 0.24);
        const depthAlpha = reveal * (t > 0.85 ? 1 - (t - 0.85) / 0.15 : 1);
        ctx.save();
        ctx.font = `700 ${fontSize}px Outfit, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Extrusion depth slices
        const layers = 6;
        for (let l = layers; l >= 1; l--) {
          ctx.globalAlpha = depthAlpha * (0.14 - l * 0.015);
          ctx.fillStyle = l % 2 === 0 ? '#22D3EE' : '#8B5CF6';
          ctx.fillText(PRODUCT_IDENTITY.name, centerX + l * 1.4, centerY + l * 1.4);
        }

        // Crisp illuminated foreground logo
        ctx.globalAlpha = depthAlpha;
        const sweepX = centerX - fontSize * 3.2 + ((t - 0.46) / 0.54) * fontSize * 6.4;
        const textGrad = ctx.createLinearGradient(sweepX - 110, centerY, sweepX + 110, centerY);
        textGrad.addColorStop(0, '#D8E3F2');
        textGrad.addColorStop(0.5, '#FFFFFF');
        textGrad.addColorStop(1, '#22D3EE');
        ctx.fillStyle = textGrad;
        ctx.fillText(PRODUCT_IDENTITY.name, centerX, centerY);
        ctx.restore();
      }

      if (elapsed < INTRO_DURATION_MS) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        finish();
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role="dialog"
      aria-label="PlayCam opening animation"
      aria-modal="false"
      className={`fixed inset-0 z-50 bg-[#040509] transition-opacity duration-350 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <button
        type="button"
        onClick={finish}
        className="fixed bottom-8 right-6 sm:right-10 px-4 py-2 min-h-[40px] rounded-lg border border-white/15 bg-[#090B12]/80 text-xs font-medium tracking-wide text-[#F4F6FA] hover:border-[#22D3EE] hover:text-[#22D3EE] transition-colors cursor-pointer whitespace-nowrap"
      >
        Skip intro
      </button>
    </div>
  );
}
