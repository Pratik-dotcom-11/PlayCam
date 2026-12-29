import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

export function LandingFooter() {
  return (
    <footer className="relative z-20 border-t border-white/[0.08] bg-[#06070B]/95">
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#9BA5B7]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-display font-semibold text-[#F4F6FA]">
            {PRODUCT_IDENTITY.name}
          </span>
          <span aria-hidden="true">·</span>
          <span>{PRODUCT_IDENTITY.tagline}</span>
        </div>
        <Link
          to={ROUTES.studio}
          className="text-[#F4F6FA] hover:text-[#22D3EE] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
        >
          Launch Studio
        </Link>
      </div>
    </footer>
  );
}
