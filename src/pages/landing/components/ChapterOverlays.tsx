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
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#06070B]/85 via-[#06070B]/35 to-transparent md:w-[68%]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-[#06070B]/88 via-[#06070B]/35 to-transparent md:hidden"
              />

              <div className="relative mx-auto w-full max-w-[1380px]">
                <div
                  data-chapter-card={section.id}
                  className="flex flex-col items-start max-w-xl pointer-events-auto"
                >
                  <p className="text-xs sm:text-[13px] font-medium text-[#A3AEBF] tracking-[0.06em] mb-4">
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
                    className="font-display text-[clamp(2.65rem,5.4vw,4.65rem)] leading-[1.03] font-semibold tracking-[-0.03em] text-[#F4F6FA] text-balance"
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
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,7,14,0.72)_0%,rgba(4,7,14,0.28)_34%,transparent_64%)]"
              />

              <div
                data-chapter-card={section.id}
                className="relative flex flex-col items-center text-center max-w-2xl pointer-events-auto will-change-transform"
              >
                <p className="text-xs sm:text-[13px] font-medium text-[#B0BCCC] tracking-[0.08em] mb-4">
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
                  Ready to step inside?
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
            className={`relative w-full flex flex-col justify-center px-5 sm:px-8 ${
              isEffects ? 'min-h-[135vh] py-28' : 'min-h-[115vh] py-24'
            }`}
          >
            <div className="mx-auto w-full max-w-[1380px]">
              <div
                data-chapter-card={section.id}
                className={`flex flex-col max-w-xl rounded-2xl p-6 sm:p-8 pointer-events-auto will-change-transform bg-[#06070B]/74 border border-white/[0.08] ${getAlignmentClasses(section.align)}`}
              >
                <p className="text-xs font-medium text-[#9BA5B7] tracking-wide mb-3">
                  <span className="font-mono tabular-nums text-[#22D3EE] mr-2">
                    {section.index}
                  </span>
                  {section.eyebrow}
                </p>

                <h2
                  id={`heading-${section.id}`}
                  className="font-display text-[clamp(1.9rem,3.6vw,3.15rem)] leading-[1.1] font-semibold tracking-tight text-[#F4F6FA] text-balance"
                >
                  {section.headline}
                </h2>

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
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
