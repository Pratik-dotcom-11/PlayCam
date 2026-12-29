import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';
import { LANDING_NAV_ITEMS, getSectionNavTarget } from '../sections';
import type { LandingSectionId } from '../types';

interface LandingNavProps {
  readonly activeSection: LandingSectionId;
  readonly scrolled: boolean;
  readonly onNavigate: (id: LandingSectionId) => void;
}

export function LandingNav({ activeSection, scrolled, onNavigate }: LandingNavProps) {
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
          ? 'bg-[#06070B]/88 border-b border-white/[0.08]'
          : 'bg-gradient-to-b from-[#06070B]/70 to-transparent border-b border-transparent'
      }`}
    >
      <div className="mx-auto max-w-[1380px] px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLinkClick('hero')}
          className="font-display text-lg font-semibold tracking-tight text-[#F4F6FA] hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {PRODUCT_IDENTITY.name}
        </button>

        <nav aria-label="Landing sections" className="hidden md:flex items-center gap-8">
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = highlightedTarget === item.targetId;
            return (
              <button
                key={item.targetId}
                type="button"
                onClick={() => handleLinkClick(item.targetId)}
                aria-current={isActive ? 'true' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive ? 'text-[#F4F6FA]' : 'text-[#9BA5B7] hover:text-[#F4F6FA]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#22D3EE] transition-transform duration-200 origin-left ${
                    isActive ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to={ROUTES.studio}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[40px] rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] transition-colors whitespace-nowrap shrink-0"
          >
            Enter Studio
          </Link>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/15 bg-[#090B12]/80 text-[#F4F6FA] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-white/[0.08] bg-[#06070B]/95 px-5 py-4 flex flex-col gap-2"
        >
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = highlightedTarget === item.targetId;
            return (
              <button
                key={item.targetId}
                type="button"
                onClick={() => handleLinkClick(item.targetId)}
                className={`text-left py-2.5 min-h-[44px] text-base font-medium border-b border-white/[0.06] cursor-pointer ${
                  isActive ? 'text-[#22D3EE]' : 'text-[#F4F6FA]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <Link
            to={ROUTES.studio}
            onClick={() => setMobileOpen(false)}
            className="mt-3 inline-flex items-center justify-center px-4 py-3 min-h-[44px] rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold"
          >
            Enter Studio
          </Link>
        </nav>
      ) : null}
    </header>
  );
}
