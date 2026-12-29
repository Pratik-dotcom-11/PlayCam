import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../core/config/app';

interface StudioLayoutProps {
  readonly children: ReactNode;
}

export function StudioLayout({ children }: StudioLayoutProps) {
  return (
    <div className="min-h-screen bg-[#06070B] text-[#F4F6FA] flex flex-col">
      <header className="border-b border-white/[0.08] bg-[#090B12]">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <Link
            to={ROUTES.landing}
            className="font-display text-base font-semibold tracking-tight text-[#F4F6FA] whitespace-nowrap shrink-0"
          >
            {PRODUCT_IDENTITY.name}
          </Link>

          <span className="text-sm text-[#9BA5B7] whitespace-nowrap truncate">
            Studio Shell
          </span>

          <Link
            to={ROUTES.landing}
            className="px-3.5 py-2 min-h-[38px] inline-flex items-center gap-2 rounded-lg border border-white/10 text-sm text-[#F4F6FA] hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Landing</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
