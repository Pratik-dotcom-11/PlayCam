import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SectionHeader } from '../../components/ui';
import {
  ARCHITECTURE_MODULES,
  DEVELOPMENT_PHASES,
  PRODUCT_IDENTITY,
  ROUTES,
} from '../../core/config/app';
import { LandingLayout } from './LandingLayout';

export function LandingPage() {
  return (
    <LandingLayout>
      <section
        id="overview"
        className="playcam-ambient-field border-b border-white/[0.08]"
      >
        <div className="mx-auto max-w-6xl px-6 py-24 sm:py-32">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl"
          >
            <p className="text-sm text-[#9BA5B7] mb-5">
              Phase 0 Foundation
              <span className="mx-2" aria-hidden="true">
                ·
              </span>
              Architecture initialized
            </p>
            <h1 className="font-display text-[clamp(2.5rem,5vw,4rem)] leading-[1.08] font-semibold tracking-tight text-[#F4F6FA]">
              {PRODUCT_IDENTITY.tagline}
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-[#9BA5B7] max-w-[60ch]">
              {PRODUCT_IDENTITY.description} The modular architecture, routing
              boundaries, and design tokens are now in place. The full 3D
              scrollytelling scene is scheduled for Phase 1.
            </p>

            <div className="mt-10 flex flex-wrap items-center gap-6">
              <Link
                to={ROUTES.studio}
                className="px-5 py-3 min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
              >
                <span>Open Studio Shell</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <a
                href="#architecture"
                className="text-sm font-medium text-[#F4F6FA] hover:text-[#22D3EE] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Inspect architecture
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <section id="architecture" className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <SectionHeader
          index="01"
          title="Modular architecture"
          description="Camera capture, computer vision inference, effects registration, gesture dispatch, and 3D rendering live in independent TypeScript modules."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
          {ARCHITECTURE_MODULES.map((mod) => (
            <article
              key={mod.id}
              className="py-7 border-b border-white/[0.08] flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-[#F4F6FA]">
                    {mod.layer}
                  </h3>
                  <span className="font-mono text-xs text-[#22D3EE]">{mod.path}</span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#9BA5B7]">
                  {mod.responsibility}
                </p>
              </div>
              <p className="text-xs text-[#6F7B90]">{mod.boundary}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="roadmap" className="border-t border-white/[0.08]">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
          <SectionHeader
            index="02"
            title="Phased build sequence"
            description="Only Phase 0 is active right now. Each subsequent phase activates real functionality without mock fallbacks."
          />

          <ol className="divide-y divide-white/[0.08]">
            {DEVELOPMENT_PHASES.map((phase) => (
              <li
                key={phase.id}
                className="py-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-baseline"
              >
                <span className="font-mono text-xs tabular-nums text-[#6F7B90] md:col-span-1">
                  {phase.index}
                </span>
                <h3 className="font-display text-base font-semibold text-[#F4F6FA] md:col-span-4">
                  {phase.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#9BA5B7] md:col-span-5">
                  {phase.summary}
                </p>
                <span
                  className={`text-xs font-medium md:col-span-2 md:text-right ${
                    phase.status === 'complete' ? 'text-[#34D399]' : 'text-[#6F7B90]'
                  }`}
                >
                  {phase.status === 'complete' ? 'Initialized' : 'Scheduled'}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </LandingLayout>
  );
}
