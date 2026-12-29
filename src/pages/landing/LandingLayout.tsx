import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../core/config/app';

interface LandingLayoutProps {
  readonly children: ReactNode;
}

export function LandingLayout({ children }: LandingLayoutProps) {
  return (
    <div className="min-h-screen bg-[#06070B] text-[#F4F6FA] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#06070B]/90">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to={ROUTES.landing}
            className="font-display text-lg font-semibold tracking-tight text-[#F4F6FA] whitespace-nowrap shrink-0"
          >
            {PRODUCT_IDENTITY.name}
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9BA5B7]"
          >
            <a
              href="#overview"
              className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#architecture"
              className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#roadmap"
              className="hover:text-[#F4F6FA] transition-colors whitespace-nowrap shrink-0"
            >
              Roadmap
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={ROUTES.studio}
              className="px-4 py-2 min-h-[40px] inline-flex items-center justify-center rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
            >
              Open Studio
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-white/[0.08] py-10 px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-[#9BA5B7]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-semibold text-[#F4F6FA]">
              {PRODUCT_IDENTITY.name}
            </span>
            <span aria-hidden="true">·</span>
            <span>{PRODUCT_IDENTITY.tagline}</span>
          </div>
          <Link
            to={ROUTES.studio}
            className="hover:text-[#F4F6FA] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Go to Studio Shell
          </Link>
        </div>
      </footer>
    </div>
  );
}
