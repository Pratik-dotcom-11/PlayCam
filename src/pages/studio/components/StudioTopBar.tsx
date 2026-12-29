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
    <header className="shrink-0 h-14 border-b border-white/[0.08] bg-[#090B12] px-4 sm:px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <Link
          to={ROUTES.landing}
          className="font-display text-base font-semibold tracking-tight text-[#F4F6FA] hover:text-[#22D3EE] transition-colors whitespace-nowrap shrink-0"
        >
          {PRODUCT_IDENTITY.name}
        </Link>
      </div>

      <p className="hidden sm:block text-sm text-[#9BA5B7] truncate whitespace-nowrap">
        Studio
        <span className="mx-2 text-[#475569]" aria-hidden="true">
          ·
        </span>
        <span className="text-[#F4F6FA] font-medium">{activeEffectName}</span>
        {isRecording ? (
          <>
            <span className="mx-2 text-[#475569]" aria-hidden="true">·</span>
            <span className="text-[#F87171] font-mono text-xs">REC</span>
          </>
        ) : null}
      </p>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts and privacy info"
          title="Shortcuts & privacy (?)"
          className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0E1119] text-[#9BA5B7] hover:text-[#22D3EE] hover:border-[#22D3EE]/60 transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-4 h-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onOpenEffects}
          aria-label="Open effects menu"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs font-medium text-[#F4F6FA] hover:border-[#22D3EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Effects</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings panel"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs font-medium text-[#F4F6FA] hover:border-[#22D3EE] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Settings</span>
        </button>

        <Link
          to={ROUTES.landing}
          title="Exit Studio (stops camera tracks)"
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-white/10 text-xs font-medium text-[#9BA5B7] hover:text-[#F4F6FA] hover:bg-white/5 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Exit</span>
        </Link>
      </div>
    </header>
  );
}
