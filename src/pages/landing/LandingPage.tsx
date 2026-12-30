import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ChapterOverlays } from './components/ChapterOverlays';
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
  // Defer WebGL mount briefly while the opening intro plays so both run at 60fps
  const [mountCanvas, setMountCanvas] = useState<boolean>(() => !showIntro);
  const [activeSection, setActiveSection] = useState<LandingSectionId>('hero');
  const [scrolled, setScrolled] = useState(false);
  const [activeFormationIndex, setActiveFormationIndex] = useState(0);
  const progressBarRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mountCanvas) return;
    const timer = window.setTimeout(() => setMountCanvas(true), 1250);
    return () => window.clearTimeout(timer);
  }, [mountCanvas]);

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

          if (progressBarRef.current) {
            progressBarRef.current.style.transform = `scaleX(${p})`;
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
            { y: 24, opacity: 0.55 },
            {
              y: 0,
              opacity: 1,
              ease: 'none',
              force3D: true,
              scrollTrigger: {
                trigger: card.closest('section'),
                start: 'top 86%',
                end: 'center 58%',
                scrub: true,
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
        className="fixed top-16 left-0 right-0 h-[1.5px] z-40 pointer-events-none bg-transparent"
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
    </div>
  );
}
