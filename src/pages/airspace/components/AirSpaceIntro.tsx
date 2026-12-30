import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Eye, Hand, Lock } from 'lucide-react';
import { memo } from 'react';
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
    body: 'Track articulated finger landmarks locally to steer the spatial cursor and engage targets with a natural thumb-index pinch or dwell hold.',
  },
  {
    index: '02',
    icon: Eye,
    title: 'Head Pose Navigation',
    body: 'Optional pitch and yaw tracking adapts smoothly when hands rest, letting you browse sections or guide focus from natural head movement.',
  },
  {
    index: '03',
    icon: Lock,
    title: 'Private Browser Execution',
    body: 'Webcam frames never leave your device. Permissions are requested only on launch, and camera tracks terminate the moment you stop.',
  },
] as const;

const EASE_SETTLE: [number, number, number, number] = [0.16, 1, 0.3, 1];

function AirSpaceIntroInner({ onLaunch }: AirSpaceIntroProps) {
  return (
    <div className="relative z-10 min-h-[100dvh] flex flex-col justify-between px-6 sm:px-10 lg:px-16 py-7 sm:py-9">
      {/* Clean three-zone top bar */}
      <header className="mx-auto w-full max-w-[1320px] flex items-center justify-between gap-6 pb-5 border-b border-[rgba(241,237,228,0.10)]">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Link
            to={ROUTES.landing}
            className="font-display text-[15px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors"
          >
            PlayCam
          </Link>
          <span className="text-[rgba(241,237,228,0.22)]" aria-hidden="true">
            /
          </span>
          <span className="font-display text-[14px] font-medium text-[#D8794D]">AirSpace</span>
        </div>

        <nav className="flex items-center gap-6 text-[13px]">
          <Link
            to={ROUTES.studio}
            className="text-[#A8A398] hover:text-[#F1EDE4] transition-colors whitespace-nowrap shrink-0"
          >
            Studio
          </Link>
          <Link
            to={ROUTES.landing}
            className="inline-flex items-center gap-1.5 text-[#A8A398] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Home</span>
          </Link>
        </nav>
      </header>

      {/* Main editorial centerpiece */}
      <main className="mx-auto w-full max-w-[1320px] py-10 sm:py-14">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_SETTLE }}
          className="max-w-3xl"
        >
          <p className="text-[12px] tracking-[0.02em] text-[#8B927E] mb-5">
            Hands-free spatial environment
            <span className="mx-2 text-[rgba(241,237,228,0.2)]" aria-hidden="true">
              ·
            </span>
            Local webcam tracking
          </p>

          <h1 className="font-display text-[clamp(2.5rem,5.6vw,4.75rem)] font-semibold tracking-[-0.035em] leading-[0.98] text-[#F1EDE4]">
            Operate the screen
            <span className="block font-editorial-serif italic font-normal text-[1.08em] tracking-[-0.01em] text-[#D8794D] mt-1">
              through open space.
            </span>
          </h1>

          <p className="mt-6 text-[15px] sm:text-[16.5px] leading-[1.68] text-[#A8A398] max-w-[56ch]">
            AirSpace turns your webcam into a calibrated spatial pointer powered by real-time hand and facial tracking. Choose Precision, Navigation, or Creative mode and operate floating panels without touching a trackpad.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={onLaunch}
              className="px-7 h-12 inline-flex items-center gap-3 bg-[#D8794D] text-[#171715] text-[13.5px] font-semibold tracking-[-0.005em] hover:bg-[#E38C63] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Launch AirSpace</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>

            <span className="text-[12.5px] text-[#8B927E]">
              Camera starts only on launch · Zero cloud uploads
            </span>
          </div>
        </motion.div>

        {/* Clean hairline three-column ledger (no boxed cards) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08, ease: EASE_SETTLE }}
          className="mt-16 pt-8 border-t border-[rgba(241,237,228,0.10)] grid grid-cols-1 md:grid-cols-3 gap-10"
        >
          {CAPABILITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.index} className="space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8B927E]">
                  <span className="text-[#D8794D]">{item.index}</span>
                  <Icon className="w-4 h-4 text-[#8B927E]" aria-hidden="true" />
                </div>
                <h2 className="font-display text-[16px] font-semibold tracking-[-0.02em] text-[#F1EDE4]">
                  {item.title}
                </h2>
                <p className="text-[13.5px] leading-[1.65] text-[#A8A398]">{item.body}</p>
              </div>
            );
          })}
        </motion.div>
      </main>

      {/* Quiet bottom guide line */}
      <footer className="mx-auto w-full max-w-[1320px] pt-5 border-t border-[rgba(241,237,228,0.08)] flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#787469]">
        <span>Permission · Vision models · Five-point calibration · Spatial workspace</span>
        <span className="font-mono text-[11px] tabular-nums text-[#8B927E]">
          100% browser-local inference
        </span>
      </footer>
    </div>
  );
}

export const AirSpaceIntro = memo(AirSpaceIntroInner);
