import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

export function LandingFooter() {
  return (
    <footer className="relative z-20 border-t border-[rgba(241,237,228,0.10)] bg-[#171715]">
      <div className="mx-auto max-w-[1400px] px-6 sm:px-10 py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="flex flex-col gap-1.5">
          <span className="font-display text-lg font-semibold tracking-[-0.02em] text-[#F1EDE4]">
            {PRODUCT_IDENTITY.name}
          </span>
          <p className="font-editorial italic text-xl text-[#A8A398] leading-snug">
            Your camera. Your movements. Your playground.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm">
          <span className="text-[#8B927E] text-xs tracking-[0.02em]">
            All processing runs locally in your browser
          </span>
          <Link
            to={ROUTES.studio}
            className="inline-flex items-center gap-1.5 text-[#F1EDE4] hover:text-[#D8794D] transition-colors border-b border-[rgba(241,237,228,0.28)] hover:border-[#D8794D] pb-0.5 whitespace-nowrap shrink-0"
          >
            <span>Open Studio</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </footer>
  );
}
