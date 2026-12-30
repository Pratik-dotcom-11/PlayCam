import { ArrowDown, ArrowRight } from 'lucide-react';
import { memo } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../../core/config/app';
import { LANDING_SECTIONS, VISUAL_EFFECT_FORMATIONS } from '../sections';
import type { LandingSectionId } from '../types';

interface ChapterOverlaysProps {
  readonly activeFormationIndex: number;
  readonly onExplore: (id: LandingSectionId) => void;
}

const HAND_TRACKING_METRICS = [
  { value: '21', label: 'Articulated landmarks' },
  { value: '3D', label: 'Continuous hand skeleton' },
  { value: '0', label: 'Frames sent off-device' },
] as const;

const GESTURE_VOCABULARY = ['Pinch', 'Sweep', 'Hover', 'Hold'] as const;

function ChapterOverlaysInner({
  activeFormationIndex,
  onExplore,
}: ChapterOverlaysProps) {
  const safeFormationIndex = Math.max(
    0,
    Math.min(VISUAL_EFFECT_FORMATIONS.length - 1, activeFormationIndex),
  );

  return (
    <div className="relative z-10 pointer-events-none">
      {LANDING_SECTIONS.map((section) => {
        if (section.id === 'hero') {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[108vh] flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-24 sm:pt-28 pb-10 sm:pb-14"
            >
              {/* Atmospheric edgeless scrims protecting left display typography and lower deck */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full md:w-[70%] bg-gradient-to-r from-[#171715]/92 via-[#171715]/48 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#171715]/92 via-[#171715]/38 to-transparent"
              />

              <div className="relative mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between gap-12">
                {/* Top chapter hairline cue */}
                <div className="flex items-center justify-between gap-6">
                  <p className="inline-flex items-center gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em]">
                    <span className="font-mono tabular-nums text-[#D8794D]">
                      {section.index}
                    </span>
                    <span aria-hidden="true" className="h-px w-8 bg-[#D8794D]/55" />
                    <span>{section.eyebrow}</span>
                  </p>
                  <p className="hidden sm:block text-[12px] text-[#8B927E] tracking-[0.02em]">
                    Real-time optics · Browser-native
                  </p>
                </div>

                {/* Stepped monumental editorial headline leaving right field open for the 3D lens */}
                <div
                  data-chapter-card={section.id}
                  className="pointer-events-auto flex flex-col justify-end flex-1"
                >
                  <h1
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(3.15rem,7.5vw,6.8rem)] leading-[0.93] font-semibold tracking-[-0.04em] text-[#F1EDE4] max-w-[16ch]"
                  >
                    <span className="block">Your camera.</span>
                    <span className="block font-editorial italic font-normal text-[1.11em] tracking-[-0.015em] text-[#F1EDE4] sm:pl-[0.44em] my-[0.02em]">
                      Your movements.
                    </span>
                    <span className="block text-[#D8794D]">Your playground.</span>
                  </h1>

                  {/* Architectural bottom split deck anchored on a crisp hairline */}
                  <div className="mt-10 sm:mt-14 pt-6 sm:pt-7 border-t border-[rgba(241,237,228,0.14)] grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-end">
                    <p className="md:col-span-5 text-[15px] sm:text-[16.5px] leading-[1.68] text-[#A8A398] max-w-[38ch]">
                      Real-time computer vision, spatial optics, and tactile gesture art running quietly inside your browser. Zero uploads.
                    </p>

                    <div className="md:col-span-7 flex flex-wrap items-center md:justify-end gap-5 sm:gap-7">
                      <button
                        type="button"
                        onClick={() => onExplore('hand-tracking')}
                        className="py-2 min-h-[44px] inline-flex items-center gap-2 text-[13px] font-medium text-[#F1EDE4]/85 hover:text-[#C6D47B] border-b border-[rgba(241,237,228,0.24)] hover:border-[#C6D47B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Scroll to open lens</span>
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <Link
                        to={ROUTES.studio}
                        className="px-7 py-3.5 min-h-[48px] inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-sm font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>Open PlayCam Studio</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (section.id === 'hand-tracking') {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[118vh] flex flex-col justify-end md:justify-center px-6 sm:px-10 lg:px-14 pt-28 pb-16 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-[68%] hidden md:block bg-gradient-to-r from-[#171715]/90 via-[#171715]/44 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#171715]/95 via-[#171715]/52 to-transparent md:hidden"
              />

              {/* Monograph plate composition: large editorial serif numeral + crisp hairline datum ledger */}
              <div className="relative mx-auto w-full max-w-[1440px]">
                <div
                  data-chapter-card={section.id}
                  className="pointer-events-auto flex flex-col items-start max-w-[38rem]"
                >
                  <div className="flex items-end gap-5 mb-6">
                    <span className="font-editorial italic text-[clamp(3rem,5vw,4.35rem)] leading-[0.82] text-[#D8794D] tabular-nums">
                      {section.index}
                    </span>
                    <div className="pb-1.5 flex items-center gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em]">
                      <span aria-hidden="true" className="h-px w-8 bg-[#8B927E]/65" />
                      <span>{section.eyebrow}</span>
                    </div>
                  </div>

                  <h2
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.55rem,5vw,4.45rem)] leading-[0.98] font-semibold tracking-[-0.036em] text-[#F1EDE4]"
                  >
                    <span className="block">Twenty-one points</span>
                    <span className="block">
                      of{' '}
                      <span className="font-editorial italic font-normal text-[1.13em] tracking-[-0.015em] text-[#F1EDE4]">
                        expressive
                      </span>{' '}
                      control.
                    </span>
                  </h2>

                  <p className="mt-6 text-[15.5px] sm:text-[16.5px] leading-[1.7] text-[#A8A398] max-w-[40ch]">
                    {section.body}
                  </p>

                  {/* Unboxed 3-datum architectural specification strip */}
                  <dl className="mt-10 pt-5 border-t border-[rgba(241,237,228,0.12)] w-full grid grid-cols-3 gap-5 sm:gap-8">
                    {HAND_TRACKING_METRICS.map((metric) => (
                      <div key={metric.label} className="flex flex-col gap-1">
                        <dt className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[#F1EDE4] tabular-nums">
                          {metric.value}
                        </dt>
                        <dd className="text-[11.5px] sm:text-[12px] leading-snug text-[#8B927E]">
                          {metric.label}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </section>
          );
        }

        if (section.id === 'face-body') {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[118vh] flex flex-col justify-end md:justify-center px-6 sm:px-10 lg:px-14 pt-28 pb-16 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-[68%] hidden md:block bg-gradient-to-l from-[#171715]/90 via-[#171715]/44 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[#171715]/95 via-[#171715]/52 to-transparent md:hidden"
              />

              {/* Right-shifted editorial essay: leads with oversized italic serif voice */}
              <div className="relative mx-auto w-full max-w-[1440px]">
                <div
                  data-chapter-card={section.id}
                  className="pointer-events-auto md:ml-auto md:mr-[2vw] flex flex-col items-start max-w-[39rem]"
                >
                  <p className="w-full flex items-center md:justify-end gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em] mb-6">
                    <span>{section.eyebrow}</span>
                    <span aria-hidden="true" className="h-px w-8 bg-[#8B927E]/65" />
                    <span className="font-mono tabular-nums text-[#C6D47B]">
                      {section.index}
                    </span>
                  </p>

                  <h2
                    id={`heading-${section.id}`}
                    className="font-editorial italic font-normal text-[clamp(3rem,5.8vw,5.25rem)] leading-[0.95] tracking-[-0.015em] text-[#F1EDE4]"
                  >
                    <span className="block">Every glance, gesture,</span>
                    <span className="block">
                      and posture{' '}
                      <span className="font-display not-italic font-semibold text-[0.82em] tracking-[-0.035em] text-[#D8794D]">
                        in motion.
                      </span>
                    </span>
                  </h2>

                  {/* Deliberate editorial indentation creates tension beside the 3D sculpture */}
                  <div className="mt-8 md:pl-14 pt-6 border-t border-[rgba(241,237,228,0.12)] w-full">
                    <p className="text-[15.5px] sm:text-[16.5px] leading-[1.72] text-[#A8A398] max-w-[38ch]">
                      {section.body}
                    </p>
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (section.id === 'visual-effects') {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[144vh] flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-28 sm:pt-36 pb-14 sm:pb-20"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-full md:w-[66%] bg-gradient-to-r from-[#171715]/88 via-[#171715]/40 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-[#171715]/92 via-[#171715]/45 to-transparent"
              />

              {/* Wide exhibition sequence: upper-left display + full-width bottom formation ledger */}
              <div
                data-chapter-card={section.id}
                className="relative mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between gap-16 pointer-events-auto"
              >
                <div className="max-w-[42rem] pt-8 md:pt-16">
                  <p className="inline-flex items-center gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em] mb-5">
                    <span className="font-mono tabular-nums text-[#C6D47B]">
                      {section.index}
                    </span>
                    <span aria-hidden="true" className="h-px w-8 bg-[#D8794D]/60" />
                    <span>{section.eyebrow}</span>
                  </p>

                  <h2
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.7rem,5.4vw,4.85rem)] leading-[0.96] font-semibold tracking-[-0.036em] text-[#F1EDE4]"
                  >
                    <span className="block">Sculpt light, smoke,</span>
                    <span className="block">
                      and{' '}
                      <span className="font-editorial italic font-normal text-[1.12em] tracking-[-0.015em] text-[#F1EDE4]">
                        living geometry.
                      </span>
                    </span>
                  </h2>

                  <p className="mt-6 text-[15.5px] sm:text-[16.5px] leading-[1.7] text-[#A8A398] max-w-[42ch]">
                    {section.body}
                  </p>
                </div>

                {/* Live-synced 6-stage horizontal typographic formation ledger */}
                <ol
                  aria-label="Particle morph sequence"
                  className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-5 gap-y-6"
                >
                  {VISUAL_EFFECT_FORMATIONS.map((item, idx) => {
                    const isActive = idx === safeFormationIndex;
                    const isCompleted = idx < safeFormationIndex;
                    return (
                      <li
                        key={item.id}
                        aria-current={isActive ? 'step' : undefined}
                        className={`pt-3.5 border-t transition-colors duration-300 ${
                          isActive
                            ? 'border-[#D8794D]'
                            : isCompleted
                              ? 'border-[#C6D47B]/65'
                              : 'border-[rgba(241,237,228,0.14)]'
                        }`}
                      >
                        <div className="flex items-baseline gap-2">
                          <span
                            className={`font-mono text-[11px] tabular-nums ${
                              isActive
                                ? 'text-[#D8794D]'
                                : isCompleted
                                  ? 'text-[#C6D47B]'
                                  : 'text-[#787469]'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`text-[13px] font-medium tracking-[-0.01em] truncate ${
                              isActive ? 'text-[#F1EDE4]' : isCompleted ? 'text-[#F1EDE4]/80' : 'text-[#A8A398]/75'
                            }`}
                          >
                            {item.label}
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-[11.5px] leading-snug ${
                            isActive ? 'text-[#A8A398]' : 'text-[#787469]'
                          }`}
                        >
                          {item.description}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </section>
          );
        }

        if (section.id === 'gesture-interaction') {
          return (
            <section
              key={section.id}
              id={section.id}
              data-section-id={section.id}
              aria-labelledby={`heading-${section.id}`}
              className="relative w-full min-h-[118vh] flex flex-col justify-end md:justify-center px-6 sm:px-10 lg:px-14 pt-28 pb-16 sm:pb-24"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-[66%] hidden md:block bg-gradient-to-l from-[#171715]/90 via-[#171715]/44 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-t from-[#171715]/94 via-[#171715]/52 to-transparent md:hidden"
              />

              {/* Right-aligned tactile manifesto with hairline vocabulary band */}
              <div className="relative mx-auto w-full max-w-[1440px]">
                <div
                  data-chapter-card={section.id}
                  className="pointer-events-auto md:ml-auto flex flex-col items-start max-w-[36rem]"
                >
                  <p className="inline-flex items-center gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em] mb-6">
                    <span className="font-mono tabular-nums text-[#C6D47B]">
                      {section.index}
                    </span>
                    <span aria-hidden="true" className="h-px w-8 bg-[#8B927E]/65" />
                    <span>{section.eyebrow}</span>
                  </p>

                  <h2
                    id={`heading-${section.id}`}
                    className="font-display text-[clamp(2.55rem,4.9vw,4.35rem)] leading-[1.0] font-semibold tracking-[-0.034em] text-[#F1EDE4]"
                  >
                    <span className="block">Direct the scene</span>
                    <span className="block">
                      without{' '}
                      <span className="font-editorial italic font-normal text-[1.12em] tracking-[-0.015em] text-[#D8794D]">
                        touching
                      </span>
                    </span>
                    <span className="font-editorial italic font-normal text-[1.12em] tracking-[-0.015em] text-[#F1EDE4]">
                      a screen.
                    </span>
                  </h2>

                  {/* Unboxed tactile vocabulary ribbon bounded by crisp hairline rules */}
                  <div className="mt-9 w-full py-3.5 border-y border-[rgba(241,237,228,0.14)] flex flex-wrap items-center gap-x-4 gap-y-1 font-editorial italic text-[20px] sm:text-[23px] text-[#F1EDE4]/90">
                    {GESTURE_VOCABULARY.map((word, idx) => (
                      <span key={word} className="inline-flex items-center gap-4">
                        <span>{word}</span>
                        {idx < GESTURE_VOCABULARY.length - 1 ? (
                          <span aria-hidden="true" className="not-italic text-xs text-[#D8794D]">
                            ·
                          </span>
                        ) : null}
                      </span>
                    ))}
                  </div>

                  <p className="mt-6 text-[15.5px] sm:text-[16.5px] leading-[1.7] text-[#A8A398] max-w-[39ch]">
                    {section.body}
                  </p>
                </div>
              </div>
            </section>
          );
        }

        /* Chapter 06: Portal — Open-center monumental threshold leaving the 3D aperture unobstructed */
        return (
          <section
            key={section.id}
            id={section.id}
            data-section-id={section.id}
            aria-labelledby={`heading-${section.id}`}
            className="relative w-full min-h-[124vh] flex flex-col justify-between px-6 sm:px-10 lg:px-14 pt-24 sm:pt-28 pb-16 sm:pb-24"
          >
            {/* Subtle edge scrims only — keep the central glowing portal completely open */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-[#171715]/78 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[48%] bg-gradient-to-t from-[#171715]/96 via-[#171715]/68 to-transparent"
            />

            <div className="relative mx-auto w-full max-w-[1440px] flex-1 flex flex-col justify-between">
              {/* Top edge framing line */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="inline-flex items-center gap-3 text-[12px] sm:text-[13px] text-[#A8A398] tracking-[0.02em]">
                  <span className="font-mono tabular-nums text-[#C6D47B]">
                    {section.index}
                  </span>
                  <span aria-hidden="true" className="h-px w-8 bg-[#D8794D]/65" />
                  <span>{section.eyebrow}</span>
                </p>
                <p className="hidden sm:block text-[12px] text-[#8B927E] tracking-[0.02em]">
                  No account required · Local processing
                </p>
              </div>

              {/* Lower-third architectural threshold split */}
              <div
                data-chapter-card={section.id}
                className="pointer-events-auto pt-8 border-t border-[rgba(241,237,228,0.14)] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-end"
              >
                <h2
                  id={`heading-${section.id}`}
                  className="lg:col-span-7 font-display text-[clamp(3rem,6.4vw,5.65rem)] leading-[0.94] font-semibold tracking-[-0.038em] text-[#F1EDE4]"
                >
                  <span className="block">Step inside</span>
                  <span className="block">
                    the{' '}
                    <span className="font-editorial italic font-normal text-[1.12em] tracking-[-0.015em] text-[#D8794D]">
                      studio.
                    </span>
                  </span>
                </h2>

                <div className="lg:col-span-5 flex flex-col items-start lg:items-end lg:text-right gap-6">
                  <p className="text-[15.5px] sm:text-[17px] leading-[1.66] text-[#A8A398] max-w-[38ch]">
                    {section.body}
                  </p>
                  <Link
                    to={ROUTES.studio}
                    className="px-8 py-4 min-h-[52px] inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-sm font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Launch PlayCam Studio</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const ChapterOverlays = memo(ChapterOverlaysInner);
