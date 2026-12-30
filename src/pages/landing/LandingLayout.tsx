import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../core/config/app';

interface LandingLayoutProps {
  readonly children: ReactNode;
}

export function LandingLayout({ children }: LandingLayoutProps) {
  return (
    <div className="min-h-screen bg-[#171715] text-[#F1EDE4] flex flex-col">
      <header className="sticky top-0 z-30 border-b border-[rgba(241,237,228,0.10)] bg-[#171715]/96">
        <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14 h-[68px] flex items-center justify-between gap-8">
          <Link
            to={ROUTES.landing}
            className="font-display text-lg font-semibold tracking-tight text-[#F1EDE4] whitespace-nowrap shrink-0"
          >
            {PRODUCT_IDENTITY.name}
          </Link>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A8A398]"
          >
            <a
              href="#overview"
              className="hover:text-[#F1EDE4] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#architecture"
              className="hover:text-[#F1EDE4] transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#roadmap"
              className="hover:text-[#F1EDE4] transition-colors whitespace-nowrap shrink-0"
            >
              Roadmap
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={ROUTES.studio}
              className="px-4 py-2 min-h-[40px] inline-flex items-center justify-center rounded-[2px] bg-[#D8794D] text-[#171715] text-sm font-semibold hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
            >
              Open Studio
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[rgba(241,237,228,0.12)] py-12 px-6 sm:px-10 lg:px-14">
        <div className="mx-auto max-w-[1440px] flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-sm text-[#A8A398]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-semibold text-[#F1EDE4]">
              {PRODUCT_IDENTITY.name}
            </span>
            <span aria-hidden="true" className="text-[#8B927E]">·</span>
            <span className="font-editorial italic text-base text-[#A8A398]">
              {PRODUCT_IDENTITY.tagline}
            </span>
          </div>
          <Link
            to={ROUTES.studio}
            className="hover:text-[#D8794D] transition-colors underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Go to Studio Shell
          </Link>
        </div>
      </footer>
    </div>
  );
}
