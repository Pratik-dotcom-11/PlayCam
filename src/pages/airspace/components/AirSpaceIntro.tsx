import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, Hand, Lock, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../../core/config/app';

interface AirSpaceIntroProps {
  readonly onLaunch: () => void;
}

const CAPABILITIES = [
  {
    index: '01',
    icon: Hand,
    title: 'Hand & Pinch Pointer',
    body: 'Track articulated finger landmarks in real time to steer the spatial cursor and engage targets with a natural thumb-index pinch or dwell hold.',
  },
  {
    index: '02',
    icon: Eye,
    title: 'Head Pose Orientation',
    body: 'Optional pitch and yaw tracking adapts smoothly when hands rest, steering cursor focus directly from natural head movement.',
  },
  {
    index: '03',
    icon: Lock,
    title: 'Private Browser Execution',
    body: 'Webcam frames never leave your device. Permissions are requested only on Launch and tracks terminate the moment you stop or exit.',
  },
] as const;

export function AirSpaceIntro({ onLaunch }: AirSpaceIntroProps) {
  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col justify-between px-6 sm:px-10 lg:px-16 py-8 sm:py-10">
      {/* Top hairline bar */}
      <header className="mx-auto w-full max-w-[1320px] flex items-center justify-between gap-4 pb-5 border-b border-[rgba(241,237,228,0.10)]">
        <div className="flex items-center gap-3">
          <Link
            to={ROUTES.landing}
            className="font-display text-[15px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors"
          >
            PlayCam
          </Link>
          <span className="text-[rgba(241,237,228,0.18)]" aria-hidden="true">/</span>
          <span className="font-display text-[13px] font-medium text-[#D8794D]">AirSpace</span>
        </div>

        <div className="flex items-center gap-4 text-[12px]">
          <Link
            to={ROUTES.studio}
            className="text-[#A8A398] hover:text-[#F1EDE4] transition-colors whitespace-nowrap"
          >
            Open Studio
          </Link>
          <Link
            to={ROUTES.landing}
            className="inline-flex items-center gap-1.5 text-[#A8A398] hover:text-[#D8794D] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </Link>
        </div>
      </header>

      {/* Main editorial centerpiece */}
      <main className="mx-auto w-full max-w-[1320px] py-10 sm:py-14">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-3xl"
        >
          <p className="inline-flex items-center gap-3 text-[11.5px] font-mono tracking-[0.06em] uppercase text-[#C6D47B] mb-5">
            <Sparkles className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
            <span>Phase 01 · Spatial Interface Foundation</span>
          </p>

          <h1 className="font-display text-[clamp(2.2rem,5vw,4.35rem)] font-bold tracking-[-0.04em] leading-[1.0] text-[#F1EDE4]">
            Operate the screen
            <span className="block font-normal tracking-[-0.03em] text-[#D8794D]">
              through open space.
            </span>
          </h1>

          <p className="mt-6 text-[15px] sm:text-[17px] leading-[1.68] text-[#A8A398] max-w-[54ch]">
            AirSpace turns your local webcam into a calibrated spatial pointer powered by browser-native hand and facial tracking. Hover, dwell, or pinch to control floating panels without touching a trackpad.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={onLaunch}
              className="px-7 h-12 inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-[13.5px] font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Launch AirSpace</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <span className="inline-flex items-center gap-2 text-[12px] text-[#8B927E]">
              <Lock className="w-3.5 h-3.5 text-[#C6D47B]" aria-hidden="true" />
              <span>Camera requested only after launch · Zero uploads</span>
            </span>
          </div>
        </motion.div>

        {/* Three-column specification ledger */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="mt-14 pt-8 border-t border-[rgba(241,237,228,0.12)] grid grid-cols-1 md:grid-cols-3 gap-8"
        >
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.index} className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#8B927E]">
                  <span className="text-[#D8794D]">{item.index}</span>
                  <Icon className="w-4 h-4 text-[#A8A398]" aria-hidden="true" />
                </div>
                <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#F1EDE4]">
                  {item.title}
                </h2>
                <p className="text-[13px] leading-[1.65] text-[#A8A398]">{item.body}</p>
              </div>
            );
          })}
        </motion.div>
      </main>

      {/* Quiet bottom status line */}
      <footer className="mx-auto w-full max-w-[1320px] pt-5 border-t border-[rgba(241,237,228,0.08)] flex flex-wrap items-center justify-between gap-4 text-[11.5px] text-[#787469]">
        <span>Guided flow: Permission → Vision Models → Neutral Calibration → Spatial Workspace</span>
        <span className="font-mono text-[#8B927E]">Coordinate pipeline: Camera → Normalized → Screen</span>
      </footer>
    </div>
  );
}
