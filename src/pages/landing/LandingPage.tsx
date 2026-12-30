import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChapterOverlays } from './components/ChapterOverlays';
import { CinematicScrollControl } from './components/CinematicScrollControl';
import { IntroSequence } from './components/IntroSequence';
import { LandingFooter } from './components/LandingFooter';
import { LandingNav } from './components/LandingNav';
import { getActiveSectionId, VISUAL_EFFECT_FORMATIONS } from './sections';
import type { DeviceTier, LandingSectionId, ScrollState } from './types';

gsap.registerPlugin(ScrollTrigger);

const PlayCamCanvas = lazy(() => import('./components/PlayCamCanvas'));
const INTRO_SEEN_KEY = 'playcam_intro_seen_v1';

function detectDeviceTier(): DeviceTier {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function LandingPage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<ScrollState>({
    progress: 0,
    pointerX: 0,
    pointerY: 0,
    isActive: true,
  });

  const [deviceTier, setDeviceTier] = useState<DeviceTier>(() => detectDeviceTier());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    if (prefersReducedMotion()) return false;
    try {
      return sessionStorage.getItem(INTRO_SEEN_KEY) !== '1';
    } catch {
      return false;
    }
  });
  // Mount WebGL cleanly after the intro completes so both run smoothly with zero mid-intro stutter
  const [mountCanvas, setMountCanvas] = useState<boolean>(() => !showIntro);
  const [activeSection, setActiveSection] = useState<LandingSectionId>('hero');
  const [scrolled, setScrolled] = useState(false);
  const [activeFormationIndex, setActiveFormationIndex] = useState(0);
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [reelEnded, setReelEnded] = useState(false);
  const [reelSpeed, setReelSpeed] = useState<1 | 1.5 | 2>(1);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const autoScrollProgressRef = useRef(0);
  const reelSpeedRef = useRef<1 | 1.5 | 2>(1);
  reelSpeedRef.current = reelSpeed;

  const stopAutoScroll = useCallback(() => {
    setIsAutoScrolling(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (isAutoScrolling) {
      setIsAutoScrolling(false);
      return;
    }

    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (maxScroll <= 1) return;

    // If at or near the bottom, smoothly return to the top and replay from frame 1
    if (reelEnded || window.scrollY >= maxScroll - 8) {
      setReelEnded(false);
      autoScrollProgressRef.current = 0;
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    setIsAutoScrolling(true);
  }, [isAutoScrolling, reelEnded]);

  const handleCycleSpeed = useCallback(() => {
    setReelSpeed((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  }, []);

  const handleIntroComplete = useCallback(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    setMountCanvas(true);
    setShowIntro(false);
  }, []);

  const handleNavigate = useCallback((id: LandingSectionId) => {
    setIsAutoScrolling(false);
    setReelEnded(false);
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  useEffect(() => {
    const handleResize = () => setDeviceTier(detectDeviceTier());
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleMotionChange = (event: MediaQueryListEvent) => {
      setReducedMotion(event.matches);
    };

    window.addEventListener('resize', handleResize, { passive: true });
    media.addEventListener('change', handleMotionChange);
    return () => {
      window.removeEventListener('resize', handleResize);
      media.removeEventListener('change', handleMotionChange);
    };
  }, []);

  useEffect(() => {
    if (reducedMotion || deviceTier === 'mobile') return;
    const handlePointerMove = (event: PointerEvent) => {
      scrollRef.current.pointerX = (event.clientX / window.innerWidth) * 2 - 1;
      scrollRef.current.pointerY = -(event.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [reducedMotion, deviceTier]);

  useEffect(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return;

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: trackEl,
        start: 'top top',
        end: 'bottom bottom',
        // Zero scrub lag here: Three.js damp() performs silky single-stage interpolation
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          scrollRef.current.progress = p;
          autoScrollProgressRef.current = p;

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${p})`;
          }

          if (p < 0.985) {
            setReelEnded((prev) => (prev ? false : prev));
          }

          const isScrolled = p > 0.015;
          setScrolled((prev) => (prev === isScrolled ? prev : isScrolled));

          const nextSection = getActiveSectionId(p);
          setActiveSection((prev) => (prev === nextSection ? prev : nextSection));

          if (p >= 0.5 && p <= 0.75) {
            const local = Math.max(0, Math.min(1, (p - 0.53) / 0.19));
            const idx = Math.min(
              VISUAL_EFFECT_FORMATIONS.length - 1,
              Math.floor(local * VISUAL_EFFECT_FORMATIONS.length),
            );
            setActiveFormationIndex((prev) => (prev === idx ? prev : idx));
          }
        },
      });

      if (!reducedMotion) {
        const cards = trackEl.querySelectorAll<HTMLElement>('[data-chapter-card]');
        cards.forEach((card) => {
          if (card.dataset.chapterCard === 'hero') return;
          gsap.fromTo(
            card,
            { y: 18, opacity: 0.4 },
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: card.closest('section'),
                start: 'top 82%',
                once: true,
              },
            },
          );
        });
      }
    }, trackRef);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion]);

  // Cinematic auto-scroll dolly loop with chapter breathing rhythm and instant user-interrupt pause
  useEffect(() => {
    if (!isAutoScrolling) return;

    const getMaxScroll = () =>
      Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let subPixelY = window.scrollY;

    // Gentle slowdown near key narrative focal beats (mirrors a camera director's dolly shot)
    const focalBeats = [0.02, 0.2, 0.39, 0.62, 0.8, 0.96];
    const baseDurationSec = 38;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const maxScroll = getMaxScroll();
      if (maxScroll <= 1) {
        setIsAutoScrolling(false);
        return;
      }

      const norm = Math.max(0, Math.min(1, subPixelY / maxScroll));

      // Smooth ramp-in when Play begins (0 -> 1 over 0.75s)
      const rampIn = Math.min(1, elapsed / 0.75);
      const easedRamp = rampIn * rampIn * (3 - 2 * rampIn);

      // Gentle deceleration near the end portal arrival
      const tailEase = norm > 0.92 ? Math.max(0.32, 1 - ((norm - 0.92) / 0.08) * 0.68) : 1;

      // Subtle breathing cadence dipping speed slightly through each chapter reveal
      let beatDip = 0;
      for (let i = 0; i < focalBeats.length; i++) {
        const dist = Math.abs(norm - focalBeats[i]);
        if (dist < 0.075) {
          beatDip = Math.max(beatDip, Math.cos((dist / 0.075) * (Math.PI / 2)) * 0.32);
        }
      }
      const cadence = 1 - beatDip;

      const velocityPx = (maxScroll / baseDurationSec) * reelSpeedRef.current * easedRamp * cadence * tailEase;
      subPixelY = Math.min(maxScroll, subPixelY + velocityPx * dt);
      autoScrollProgressRef.current = subPixelY / maxScroll;

      window.scrollTo({ top: subPixelY, behavior: 'instant' as ScrollBehavior });

      if (subPixelY >= maxScroll - 0.5) {
        setIsAutoScrolling(false);
        setReelEnded(true);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    const handleUserInterrupt = () => stopAutoScroll();
    const handleKeyInterrupt = (event: KeyboardEvent) => {
      if (
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp' ||
        event.key === 'PageDown' ||
        event.key === 'PageUp' ||
        event.key === 'Home' ||
        event.key === 'End' ||
        event.key === ' '
      ) {
        stopAutoScroll();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') stopAutoScroll();
    };

    window.addEventListener('wheel', handleUserInterrupt, { passive: true });
    window.addEventListener('touchmove', handleUserInterrupt, { passive: true });
    window.addEventListener('keydown', handleKeyInterrupt);
    document.addEventListener('visibilitychange', handleVisibility);

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', handleUserInterrupt);
      window.removeEventListener('touchmove', handleUserInterrupt);
      window.removeEventListener('keydown', handleKeyInterrupt);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAutoScrolling, stopAutoScroll]);

  // Press "P" anywhere on the landing page to toggle cinematic auto-scroll
  useEffect(() => {
    if (showIntro) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key.toLowerCase() === 'p') {
        event.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIntro, handleTogglePlay]);

  return (
    <div className="relative min-h-screen bg-[#171715] text-[#F1EDE4] overflow-x-clip">
      {showIntro ? <IntroSequence onComplete={handleIntroComplete} /> : null}

      <LandingNav
        activeSection={activeSection}
        scrolled={scrolled}
        onNavigate={handleNavigate}
      />

      <div
        aria-hidden="true"
        className="fixed top-[68px] left-0 right-0 h-[1.5px] z-40 pointer-events-none bg-transparent"
      >
        <div
          ref={progressBarRef}
          className="h-full w-full bg-gradient-to-r from-[#D8794D] via-[#C6D47B] to-[#D8794D] origin-left will-change-transform"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      {mountCanvas ? (
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="fixed inset-0 z-0 bg-[#171715] playcam-ambient-field"
            />
          }
        >
          <PlayCamCanvas
            scrollRef={scrollRef}
            deviceTier={deviceTier}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 bg-[#171715] playcam-ambient-field"
        />
      )}

      <main ref={trackRef} className="relative z-10">
        <ChapterOverlays
          activeFormationIndex={activeFormationIndex}
          onExplore={handleNavigate}
        />
      </main>

      <LandingFooter />

      {!showIntro ? (
        <CinematicScrollControl
          isPlaying={isAutoScrolling}
          isEnded={reelEnded}
          speed={reelSpeed}
          progressRef={autoScrollProgressRef}
          onTogglePlay={handleTogglePlay}
          onCycleSpeed={handleCycleSpeed}
        />
      ) : null}
    </div>
  );
}
