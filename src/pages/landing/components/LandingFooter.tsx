import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

export function LandingFooter() {
  return (
    <footer className="relative z-20 border-t border-[rgba(241,237,228,0.12)] bg-transparent">
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14 pt-12 pb-24 sm:pt-16 sm:pb-24 grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-end">
        <div className="md:col-span-7 flex flex-col gap-2">
          <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#F1EDE4]">
            {PRODUCT_IDENTITY.name}
          </span>
          <p className="font-display font-medium text-[clamp(1.15rem,2.1vw,1.65rem)] leading-[1.2] tracking-[-0.025em] text-[#A8A398] max-w-[28ch]">
            Your camera. Your movements. Your playground.
          </p>
        </div>

        <div className="md:col-span-5 flex flex-col items-start md:items-end gap-4 md:text-right">
          <Link
            to={ROUTES.studio}
            className="inline-flex items-center gap-2 font-display text-[15px] font-medium tracking-[-0.01em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors border-b border-[rgba(241,237,228,0.28)] hover:border-[#D8794D] pb-1 whitespace-nowrap shrink-0"
          >
            <span>Enter PlayCam Studio</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          <p className="text-[12px] leading-relaxed text-[#8B927E] max-w-[34ch]">
            All tracking, inference, and visual effects execute locally inside your browser. Zero uploads.
          </p>
        </div>
      </div>
    </footer>
  );
}
