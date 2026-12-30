import { ArrowDown, ArrowRight } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../../core/config/app';
import { LANDING_SECTIONS, VISUAL_EFFECT_FORMATIONS } from '../sections';
import type { LandingSectionConfig, LandingSectionId } from '../types';

interface ChapterOverlaysProps {
  readonly activeFormationIndex: number;
  readonly onExplore: (id: LandingSectionId) => void;
}

const EDITORIAL_HEADLINES: Readonly<
  Record<LandingSectionId, { readonly main: string; readonly serifAccent?: string; readonly tail?: string }>
> = {
  hero: {
    main: 'Your camera.',
    serifAccent: 'Your movements.',
    tail: 'Your playground.',
  },
  'hand-tracking': {
    main: 'Twenty-one points of ',
    serifAccent: 'expressive',
    tail: ' control.',
  },
  'face-body': {
    main: 'Every glance, gesture, and ',
    serifAccent: 'posture',
    tail: ' in motion.',
  },
  'visual-effects': {
    main: 'Sculpt light, smoke, and ',
    serifAccent: 'living geometry.',
  },
  'gesture-interaction': {
    main: 'Direct the scene without ',
    serifAccent: 'touching a screen.',
  },
  portal: {
    main: 'Step inside the ',
    serifAccent: 'studio.',
  },
};

function getAlignmentClasses(align: LandingSectionConfig['align']): string {
  if (align === 'right') {
    return 'md:ml-auto md:text-left items-start';
  }
  if (align === 'center') {
    return 'mx-auto text-center items-center';
  }
  return 'items-start';
}

function ChapterOverlaysInner({
  activeFormationIndex,
  onExplore,
}: ChapterOverlaysProps) {
  const safeFormationIndex = Math.max(
    0,
    Math.min(VISUAL_EFFECT_FORMATIONS.length - 1, activeFormationIndex),
  );
  const formation = VISUAL_EFFECT_FORMATIONS[safeFormationIndex];

  return (
    <div className="relative z-10 pointer-events-none">
      {LANDING_SECTIONS.map((section) => {
        const isHero = section.id === 'hero';
        const isEffects = section.id === 'visual-effects';
        const isPortal = section.id === 'portal';
        const isRight = section.align === 'right';
        const displayCopy = EDITORIAL_HEADLINES[section.id];

        if (isHero) {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[108vh] flex flex-col justify-end md:justify-center px-6 sm:px-10 pt-28 pb-16 sm:pb-24"
            >
              {/* Warm edgeless atmospheric scrim guarantees sharp ivory contrast */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#171715]/92 via-[#171715]/48 to-transparent md:w-[68%]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#171715]/94 via-[#171715]/45 to-transparent md:hidden"
              />

              <div className="relative mx-auto w-full max-w-[1400px]">
                <div
                  data-chapter-card={section.id}
                  className="flex flex-col items-start max-w-[40rem] pointer-events-auto"
                >
                  <p className="text-[12px] sm:text-[13px] font-medium text-[#A8A398] tracking-[0.04em] mb-5 flex items-center gap-3">
                    <span className="font-mono tabular-nums text-[#D8794D]">
                      {section.index}
                    </span>
                    <span aria-hidden="true" className="h-px w-6 bg-[#D8794D]/60" />
                    <span>{section.eyebrow}</span>
                  </p>

                  <h1
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.85rem,6vw,5.15rem)] leading-[0.98] font-semibold tracking-[-0.035em] text-[#F1EDE4]"
                  >
                    <span className="block">{displayCopy.main}</span>
                    <span className="block font-editorial italic font-normal text-[1.12em] tracking-[-0.015em] text-[#F1EDE4] my-0.5">
                      {displayCopy.serifAccent}
                    </span>
                    <span className="block text-[#D8794D]">{displayCopy.tail}</span>
                  </h1>

                  <p className="mt-7 text-[15px] sm:text-[17px] leading-[1.68] text-[#A8A398] max-w-[44ch]">
                    Real-time computer vision, spatial optics, and tactile gesture art running quietly inside your browser. Zero uploads.
                  </p>

                  <div className="mt-10 flex flex-wrap items-center gap-6">
                    <Link
                      to={ROUTES.studio}
                      className="px-7 py-3.5 min-h-[48px] inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-sm font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Open PlayCam Studio</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => onExplore('hand-tracking')}
                      className="py-2 min-h-[44px] inline-flex items-center gap-2 text-[13px] font-medium text-[#F1EDE4]/85 hover:text-[#C6D47B] border-b border-[rgba(241,237,228,0.24)] hover:border-[#C6D47B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Scroll to open lens</span>
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (isPortal) {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[120vh] flex flex-col items-center justify-center px-6 sm:px-10 py-28"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(23,23,21,0.80)_0%,rgba(23,23,21,0.34)_38%,transparent_68%)]"
              />

              <div
                data-chapter-card={section.id}
                className="relative flex flex-col items-center text-center max-w-2xl pointer-events-auto"
              >
                <p className="text-[12px] sm:text-[13px] font-medium text-[#A8A398] tracking-[0.06em] mb-5 flex items-center gap-3">
                  <span className="font-mono tabular-nums text-[#C6D47B]">
                    {section.index}
                  </span>
                  <span aria-hidden="true" className="h-px w-6 bg-[#D8794D]/60" />
                  <span>{section.eyebrow}</span>
                </p>

                <h2
                  id={`heading-${section.id}`}
                  className="font-display text-[clamp(2.65rem,5.6vw,4.75rem)] leading-[1.0] font-semibold tracking-[-0.03em] text-[#F1EDE4] text-balance"
                >
                  {displayCopy.main}
                  <span className="font-editorial italic font-normal text-[1.12em] text-[#D8794D]">
                    {displayCopy.serifAccent}
                  </span>
                </h2>

                <p className="mt-6 text-[16px] sm:text-[18px] leading-[1.65] text-[#A8A398] max-w-[46ch]">
                  {section.body}
                </p>

                <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
                  <Link
                    to={ROUTES.studio}
                    className="px-8 py-4 min-h-[52px] inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-sm font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Launch PlayCam Studio</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </section>
          );
        }

        return (
          <section
            key={section.id}
            id={section.id}
            data-section-id={section.id}
            aria-labelledby={`heading-${section.id}`}
            className={`relative w-full flex flex-col justify-end md:justify-center px-6 sm:px-10 ${
              isEffects ? 'min-h-[142vh] pt-28 pb-16 sm:pb-24' : 'min-h-[118vh] pt-24 pb-16 sm:pb-20'
            }`}
          >
            {/* Edgeless directional atmospheric scrim */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 w-[68%] hidden md:block ${
                isRight
                  ? 'right-0 bg-gradient-to-l from-[#171715]/88 via-[#171715]/42 to-transparent'
                  : 'left-0 bg-gradient-to-r from-[#171715]/88 via-[#171715]/42 to-transparent'
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#171715]/94 via-[#171715]/52 to-transparent md:hidden"
            />

            <div className="relative mx-auto w-full max-w-[1400px]">
              <div
                data-chapter-card={section.id}
                className={`flex flex-col max-w-[34rem] pointer-events-auto ${getAlignmentClasses(section.align)}`}
              >
                <p className="text-[12px] sm:text-[13px] font-medium text-[#A8A398] tracking-[0.04em] mb-4 flex items-center gap-3">
                  <span className="font-mono tabular-nums text-[#C6D47B]">
                    {section.index}
                  </span>
                  <span aria-hidden="true" className="h-px w-6 bg-[#8B927E]/60" />
                  <span>{section.eyebrow}</span>
                </p>

                <h2
                  id={`heading-${section.id}`}
                  className="font-display text-[clamp(2.2rem,4.3vw,3.65rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-[#F1EDE4] text-balance"
                >
                  {displayCopy.main}
                  {displayCopy.serifAccent ? (
                    <span className="font-editorial italic font-normal text-[1.1em] tracking-[-0.01em] text-[#F1EDE4]">
                      {displayCopy.serifAccent}
                    </span>
                  ) : null}
                  {displayCopy.tail ?? null}
                </h2>

                <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.68] text-[#A8A398] max-w-[46ch]">
                  {section.body}
                </p>

                {isEffects ? (
                  <div className="mt-9 pt-5 border-t border-[rgba(241,237,228,0.12)] w-full">
                    <div className="flex items-baseline justify-between gap-4 text-[13px]">
                      <span className="text-[#F1EDE4] font-medium">
                        <span className="font-mono tabular-nums text-[#C6D47B] mr-2.5">
                          {String(safeFormationIndex + 1).padStart(2, '0')} / {String(VISUAL_EFFECT_FORMATIONS.length).padStart(2, '0')}
                        </span>
                        {formation.label}
                      </span>
                      <span className="text-[#8B927E] font-normal text-right">
                        {formation.description}
                      </span>
                    </div>
                    <div className="mt-3.5 grid grid-cols-6 gap-1.5" aria-hidden="true">
                      {VISUAL_EFFECT_FORMATIONS.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`h-[2px] transition-colors duration-300 ${
                            idx === safeFormationIndex
                              ? 'bg-[#D8794D]'
                              : idx < safeFormationIndex
                                ? 'bg-[#C6D47B]/75'
                                : 'bg-[rgba(241,237,228,0.14)]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    className="mt-8 h-px w-14 bg-gradient-to-r from-[#D8794D]/85 to-transparent"
                  />
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const ChapterOverlays = memo(ChapterOverlaysInner);
