import { Pause, Play, RotateCcw } from 'lucide-react';
import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';

interface CinematicScrollControlProps {
  readonly isPlaying: boolean;
  readonly isEnded: boolean;
  readonly speed: 1 | 1.5 | 2;
  readonly progressRef: MutableRefObject<number>;
  readonly onTogglePlay: () => void;
  readonly onCycleSpeed: () => void;
}

function CinematicScrollControlInner({
  isPlaying,
  isEnded,
  speed,
  progressRef,
  onTogglePlay,
  onCycleSpeed,
}: CinematicScrollControlProps) {
  const miniBarRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);

  // Sync the tiny integrated progress bar via rAF only when playing or hovered — zero React renders per frame
  useEffect(() => {
    const syncBar = () => {
      if (miniBarRef.current) {
        miniBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, progressRef.current))})`;
      }
    };
    syncBar();
    if (!isPlaying && !hovered) return;

    let rafId = 0;
    const tick = () => {
      syncBar();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, hovered, progressRef]);

  const label = isEnded ? 'Replay' : isPlaying ? 'Pause' : 'Play reel';
  const ariaLabel = isEnded
    ? 'Replay cinematic scroll'
    : isPlaying
      ? 'Pause cinematic scroll'
      : 'Play cinematic scroll';

  return (
    <div
      role="region"
      aria-label="Cinematic auto-scroll controls"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="fixed bottom-5 right-5 sm:bottom-8 sm:right-10 z-40 flex items-stretch border border-[rgba(241,237,228,0.18)] bg-[#1C1B18]/78 backdrop-blur-md text-[#F1EDE4] overflow-hidden select-none transition-colors duration-200 hover:border-[rgba(216,121,77,0.55)]"
    >
      <button
        type="button"
        onClick={onTogglePlay}
        aria-pressed={isPlaying}
        aria-label={ariaLabel}
        title={`${label} (P)`}
        className="relative px-3.5 sm:px-4 h-11 inline-flex items-center gap-2.5 text-[11px] sm:text-[11.5px] font-medium tracking-[0.01em] hover:bg-[#2C2A25]/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isPlaying ? (
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-[#C6D47B] animate-pulse shrink-0"
          />
        ) : null}

        {isEnded ? (
          <RotateCcw className="w-3.5 h-3.5 text-[#D8794D] shrink-0" aria-hidden="true" />
        ) : isPlaying ? (
          <Pause className="w-3.5 h-3.5 text-[#C6D47B] shrink-0" aria-hidden="true" />
        ) : (
          <Play className="w-3.5 h-3.5 text-[#D8794D] fill-[#D8794D] shrink-0" aria-hidden="true" />
        )}

        <span className={isPlaying ? 'text-[#F1EDE4]' : 'text-[#F1EDE4]/92'}>
          {label}
        </span>
      </button>

      <span aria-hidden="true" className="w-px bg-[rgba(241,237,228,0.12)] shrink-0" />

      <button
        type="button"
        onClick={onCycleSpeed}
        aria-label={`Auto-scroll speed ${speed}x. Click to change.`}
        title="Change playback speed"
        className="px-2.5 sm:px-3 h-11 inline-flex items-center justify-center font-mono text-[11px] tabular-nums text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#2C2A25]/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {speed}×
      </button>

      {/* Ultra-thin integrated reel progress bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 bottom-0 h-[1.5px] bg-[rgba(241,237,228,0.08)]"
      >
        <div
          ref={miniBarRef}
          className="h-full w-full bg-gradient-to-r from-[#D8794D] via-[#C6D47B] to-[#D8794D] origin-left will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </div>
  );
}

export const CinematicScrollControl = memo(CinematicScrollControlInner);
