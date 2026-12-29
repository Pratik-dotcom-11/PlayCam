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
  const formation =
    VISUAL_EFFECT_FORMATIONS[
      Math.max(0, Math.min(VISUAL_EFFECT_FORMATIONS.length - 1, activeFormationIndex))
    ];

  return (
    <div className="relative z-10 pointer-events-none">
      {LANDING_SECTIONS.map((section) => {
        const isHero = section.id === 'hero';
        const isEffects = section.id === 'visual-effects';
        const isPortal = section.id === 'portal';

        return (
          <section
            key={section.id}
            id={section.id}
            data-section-id={section.id}
            aria-labelledby={`heading-${section.id}`}
            className={`relative w-full flex flex-col justify-center px-5 sm:px-8 ${
              isHero
                ? 'min-h-[110vh] pt-24 pb-20'
                : isEffects
                  ? 'min-h-[135vh] py-28'
                  : isPortal
                    ? 'min-h-[115vh] py-28'
                    : 'min-h-[115vh] py-24'
            }`}
          >
            <div className="mx-auto w-full max-w-[1380px]">
              <div
                data-chapter-card={section.id}
                className={`flex flex-col max-w-xl rounded-2xl p-6 sm:p-8 pointer-events-auto will-change-transform ${
                  isHero
                    ? 'bg-gradient-to-r from-[#06070B]/88 via-[#06070B]/70 to-[#06070B]/30 border border-white/[0.06]'
                    : isPortal
                      ? 'bg-[#06070B]/78 border border-white/[0.1]'
                      : 'bg-[#06070B]/74 border border-white/[0.08]'
                } ${getAlignmentClasses(section.align)}`}
              >
                <p className="text-xs font-medium text-[#9BA5B7] tracking-wide mb-3">
                  <span className="font-mono tabular-nums text-[#22D3EE] mr-2">
                    {section.index}
                  </span>
                  {section.eyebrow}
                </p>

                {isHero ? (
                  <h1
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.35rem,5vw,4.15rem)] leading-[1.06] font-bold tracking-tight text-[#F4F6FA]"
                  >
                    {section.headline}
                  </h1>
                ) : (
                  <h2
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(1.9rem,3.6vw,3.15rem)] leading-[1.1] font-semibold tracking-tight text-[#F4F6FA]"
                  >
                    {section.headline}
                  </h2>
                )}

                <p className="mt-4 text-base sm:text-lg leading-relaxed text-[#CBD5E1] max-w-[56ch]">
                  {section.body}
                </p>

                {isEffects ? (
                  <div className="mt-6 pt-5 border-t border-white/10 w-full flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="text-[#9BA5B7]">Active formation</span>
                    <span className="font-display font-semibold text-[#22D3EE]">
                      {formation.label}
                      <span className="text-[#6F7B90] font-normal mx-2" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#CBD5E1] font-normal">
                        {formation.description}
                      </span>
                    </span>
                  </div>
                ) : null}

                {isHero ? (
                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <Link
                      to={ROUTES.studio}
                      className="px-5 py-3 min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>ENTER PLAYCAM</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => onExplore('hand-tracking')}
                      className="px-5 py-3 min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#090B12]/70 text-[#F4F6FA] text-sm font-medium hover:border-[#22D3EE] hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>EXPLORE THE EXPERIENCE</span>
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : null}

                {isPortal ? (
                  <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                    <Link
                      to={ROUTES.studio}
                      className="px-6 py-3.5 min-h-[48px] inline-flex items-center gap-2.5 rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>LAUNCH PLAYCAM STUDIO</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
