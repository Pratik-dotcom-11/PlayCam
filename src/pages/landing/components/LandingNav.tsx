import { Menu, X } from 'lucide-react';
import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';
import { LANDING_NAV_ITEMS, getSectionNavTarget } from '../sections';
import type { LandingSectionId } from '../types';

interface LandingNavProps {
  readonly activeSection: LandingSectionId;
  readonly scrolled: boolean;
  readonly onNavigate: (id: LandingSectionId) => void;
}

function LandingNavInner({ activeSection, scrolled, onNavigate }: LandingNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const highlightedTarget = getSectionNavTarget(activeSection);

  const handleLinkClick = (id: LandingSectionId) => {
    setMobileOpen(false);
    onNavigate(id);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'bg-[#171715]/92 border-b border-[rgba(241,237,228,0.10)]'
          : 'bg-gradient-to-b from-[#171715]/78 to-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-6 sm:px-10 lg:px-14 h-[68px] flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLinkClick('hero')}
          className="font-display text-[17px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {PRODUCT_IDENTITY.name}
        </button>

        <nav aria-label="Landing sections" className="hidden md:flex items-center gap-10">
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = highlightedTarget === item.targetId;
            return (
              <button
                key={item.targetId}
                type="button"
                onClick={() => handleLinkClick(item.targetId)}
                aria-current={isActive ? 'true' : undefined}
                className={`relative py-1 text-[13px] font-medium tracking-[0.01em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-[#F1EDE4]' : 'text-[#A8A398] hover:text-[#F1EDE4]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#D8794D] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to={ROUTES.airspace}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[38px] border border-[rgba(241,237,228,0.18)] bg-[#1D1C19]/85 text-[#F1EDE4] text-[13px] font-medium tracking-[0.01em] hover:border-[#D8794D] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0"
          >
            AirSpace
          </Link>
          <Link
            to={ROUTES.studio}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2 min-h-[38px] bg-[#D8794D] text-[#171715] text-[13px] font-semibold tracking-[0.01em] hover:bg-[#E38C63] transition-colors whitespace-nowrap shrink-0"
          >
            Enter Studio
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 border border-[rgba(241,237,228,0.16)] bg-[#24231F]/90 text-[#F1EDE4] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[rgba(241,237,228,0.10)] bg-[#171715]/98 px-6 py-5 flex flex-col gap-1"
        >
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = highlightedTarget === item.targetId;
            return (
              <button
                key={item.targetId}
                type="button"
                onClick={() => handleLinkClick(item.targetId)}
                className={`text-left py-3 min-h-[44px] text-base font-medium border-b border-[rgba(241,237,228,0.08)] cursor-pointer ${
                  isActive ? 'text-[#D8794D]' : 'text-[#F1EDE4]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <Link
              to={ROUTES.airspace}
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center px-4 py-3 min-h-[46px] border border-[rgba(241,237,228,0.18)] bg-[#24231F] text-[#F1EDE4] text-sm font-medium"
            >
              AirSpace
            </Link>
            <Link
              to={ROUTES.studio}
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center justify-center px-4 py-3 min-h-[46px] bg-[#D8794D] text-[#171715] text-sm font-semibold"
            >
              Enter Studio
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

export const LandingNav = memo(LandingNavInner);
