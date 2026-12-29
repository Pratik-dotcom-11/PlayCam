import { ArrowDown, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../../core/config/app';
import { LANDING_SECTIONS, VISUAL_EFFECT_FORMATIONS } from '../sections';
import type { LandingSectionConfig, LandingSectionId } from '../types';

interface ChapterOverlaysProps {
  readonly activeFormationIndex: number;
  readonly onExplore: (id: LandingSectionId) => void;
}

function getAlignmentClasses(align: LandingSectionConfig['align']): string {
  if (align === 'right') {
    return 'md:ml-auto md:text-left items-start';
  }
  if (align === 'center') {
    return 'mx-auto text-center items-center';
  }
  return 'items-start';
}

export function ChapterOverlays({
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

        if (isHero) {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[108vh] flex flex-col justify-end md:justify-center px-6 sm:px-10 pt-24 pb-16 sm:pb-20"
            >
              {/* Edgeless atmospheric scrim guarantees WCAG AA contrast without a card box */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06070B]/88 via-[#06070B]/38 to-transparent md:w-[66%]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[56%] bg-gradient-to-t from-[#06070B]/90 via-[#06070B]/38 to-transparent md:hidden"
              />

              <div className="relative mx-auto w-full max-w-[1380px]">
                <div
                  data-chapter-card={section.id}
                  className="flex flex-col items-start max-w-xl pointer-events-auto"
                >
                  <p className="text-xs sm:text-[13px] font-medium text-[#A3AEBF] tracking-[0.04em] mb-4">
                    <span className="font-mono tabular-nums text-[#7DD3FC] mr-2.5">
                      {section.index}
                    </span>
                    <span aria-hidden="true" className="text-[#566175] mr-2.5">
                      ·
                    </span>
                    {section.eyebrow}
                  </p>

                  <h1
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.65rem,5.4vw,4.7rem)] leading-[1.02] font-semibold tracking-[-0.03em] text-[#F4F6FA] text-balance"
                  >
                    {section.headline}
                  </h1>

                  <p className="mt-5 text-base sm:text-[18px] leading-[1.6] text-[#C8D1DF] max-w-[44ch]">
                    {section.body}
                  </p>

                  <div className="mt-9 flex flex-wrap items-center gap-6">
                    <Link
                      to={ROUTES.studio}
                      className="px-6 py-3 min-h-[46px] inline-flex items-center gap-2.5 rounded-full bg-[#F4F6FA] text-[#06070B] text-sm font-semibold hover:bg-[#D8EEFB] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Enter PlayCam</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => onExplore('hand-tracking')}
                      className="py-2 min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-[#C8D1DF] hover:text-[#F4F6FA] border-b border-white/20 hover:border-white/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              {/* Soft edgeless radial scrim preserves portal glow while keeping typography crisp */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,7,14,0.74)_0%,rgba(4,7,14,0.3)_35%,transparent_64%)]"
              />

              <div
                data-chapter-card={section.id}
                className="relative flex flex-col items-center text-center max-w-2xl pointer-events-auto will-change-transform"
              >
                <p className="text-xs sm:text-[13px] font-medium text-[#B0BCCC] tracking-[0.06em] mb-4">
                  <span className="font-mono tabular-nums text-[#7DD3FC] mr-2.5">
                    {section.index}
                  </span>
                  <span aria-hidden="true" className="text-[#5E6B80] mr-2.5">
                    ·
                  </span>
                  {section.eyebrow}
                </p>

                <h2
                  id={`heading-${section.id}`}
                  className="font-display text-[clamp(2.5rem,5.2vw,4.35rem)] leading-[1.04] font-semibold tracking-[-0.03em] text-[#F4F6FA] text-balance"
                >
                  {section.headline}
                </h2>

                <p className="mt-5 text-base sm:text-[18px] leading-[1.6] text-[#CBD5E1] max-w-[46ch]">
                  {section.body}
                </p>

                <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                  <Link
                    to={ROUTES.studio}
                    className="px-7 py-3.5 min-h-[50px] inline-flex items-center gap-2.5 rounded-full bg-[#F4F6FA] text-[#06070B] text-sm font-semibold hover:bg-[#D8EEFB] transition-colors whitespace-nowrap shrink-0"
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
              isEffects ? 'min-h-[140vh] pt-28 pb-16 sm:pb-24' : 'min-h-[118vh] pt-24 pb-16 sm:pb-20'
            }`}
          >
            {/* Unified edgeless directional atmospheric scrim replacing boxed cards */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 w-[70%] hidden md:block ${
                isRight
                  ? 'right-0 bg-gradient-to-l from-[#06070B]/84 via-[#06070B]/36 to-transparent'
                  : 'left-0 bg-gradient-to-r from-[#06070B]/84 via-[#06070B]/36 to-transparent'
              }`}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-[#06070B]/92 via-[#06070B]/48 to-transparent md:hidden"
            />

            <div className="relative mx-auto w-full max-w-[1380px]">
              <div
                data-chapter-card={section.id}
                className={`flex flex-col max-w-[34rem] pointer-events-auto will-change-transform ${getAlignmentClasses(section.align)}`}
              >
                <p className="text-xs sm:text-[13px] font-medium text-[#A3AEBF] tracking-[0.04em] mb-4">
                  <span className="font-mono tabular-nums text-[#7DD3FC] mr-2.5">
                    {section.index}
                  </span>
                  <span aria-hidden="true" className="text-[#566175] mr-2.5">
                    ·
                  </span>
                  {section.eyebrow}
                </p>

                <h2
                  id={`heading-${section.id}`}
                  className="font-display text-[clamp(2.15rem,4.2vw,3.55rem)] leading-[1.06] font-semibold tracking-[-0.028em] text-[#F4F6FA] text-balance"
                >
                  {section.headline}
                </h2>

                <p className="mt-5 text-base sm:text-[17px] leading-[1.62] text-[#CBD5E1] max-w-[46ch]">
                  {section.body}
                </p>

                {isEffects ? (
                  <div className="mt-8 pt-5 border-t border-white/[0.12] w-full">
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                      <span className="text-[#9BA5B7] font-medium">
                        <span className="font-mono tabular-nums text-[#7DD3FC] mr-2">
                          {String(safeFormationIndex + 1).padStart(2, '0')} / {String(VISUAL_EFFECT_FORMATIONS.length).padStart(2, '0')}
                        </span>
                        {formation.label}
                      </span>
                      <span className="text-[#CBD5E1] font-normal text-right">
                        {formation.description}
                      </span>
                    </div>
                    <div className="mt-3.5 grid grid-cols-6 gap-1.5" aria-hidden="true">
                      {VISUAL_EFFECT_FORMATIONS.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`h-[2px] transition-colors duration-300 ${
                            idx <= safeFormationIndex
                              ? 'bg-[#7DD3FC]'
                              : 'bg-white/[0.14]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div
                    aria-hidden="true"
                    className="mt-7 h-px w-12 bg-gradient-to-r from-[#7DD3FC]/80 to-transparent"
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
