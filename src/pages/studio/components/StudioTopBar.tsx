import { ArrowLeft, HelpCircle, Layers, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

interface StudioTopBarProps {
  readonly activeEffectName: string;
  readonly isRecording?: boolean;
  readonly onOpenEffects: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenHelp: () => void;
}

export function StudioTopBar({
  activeEffectName,
  isRecording = false,
  onOpenEffects,
  onOpenSettings,
  onOpenHelp,
}: StudioTopBarProps) {
  return (
    <header className="shrink-0 h-14 border-b border-[rgba(241,237,228,0.10)] bg-[#24231F] px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <Link
          to={ROUTES.landing}
          className="font-display text-[16px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0"
        >
          {PRODUCT_IDENTITY.name}
        </Link>
      </div>

      <p className="hidden sm:flex items-center gap-2.5 text-sm text-[#A8A398] truncate whitespace-nowrap">
        <span className="font-editorial italic text-[18px] leading-none text-[#A8A398]">Studio</span>
        <span className="text-[rgba(241,237,228,0.22)]" aria-hidden="true">/</span>
        <span className="font-display text-[13.5px] text-[#F1EDE4] font-medium tracking-[-0.015em]">
          {activeEffectName}
        </span>
        {isRecording ? (
          <>
            <span className="text-[rgba(241,237,228,0.22)]" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-[#D4624C] font-mono text-[11px] tracking-wider uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-[#D4624C] animate-pulse" aria-hidden="true" />
              REC
            </span>
          </>
        ) : null}
      </p>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts and privacy info"
          title="Shortcuts & privacy (?)"
          className="w-9 h-9 inline-flex items-center justify-center rounded-[2px] border border-[rgba(241,237,228,0.10)] bg-[#2C2A25] text-[#A8A398] hover:text-[#F1EDE4] hover:border-[#D8794D]/70 hover:bg-[#343129] transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenEffects}
          aria-label="Open effects menu"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.10)] bg-[#2C2A25] text-xs font-medium text-[#F1EDE4] hover:border-[#D8794D] hover:bg-[#343129] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
          <span className="hidden sm:inline">Effects</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings panel"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.10)] bg-[#2C2A25] text-xs font-medium text-[#F1EDE4] hover:border-[#D8794D] hover:bg-[#343129] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>

        <Link
          to={ROUTES.landing}
          title="Exit Studio (stops camera tracks)"
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.10)] text-xs font-medium text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#343129] hover:border-[rgba(241,237,228,0.22)] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Exit</span>
        </Link>
      </div>
    </header>
  );
}
