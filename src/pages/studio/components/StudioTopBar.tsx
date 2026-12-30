import {
  ArrowLeft,
  HelpCircle,
  Layers,
  PanelLeft,
  PanelRight,
  SlidersHorizontal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

interface StudioTopBarProps {
  readonly activeEffectName: string;
  readonly isRecording?: boolean;
  readonly leftPanelOpen: boolean;
  readonly rightPanelOpen: boolean;
  readonly onToggleLeftPanel: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onOpenEffects: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenHelp: () => void;
}

export function StudioTopBar({
  activeEffectName,
  isRecording = false,
  leftPanelOpen,
  rightPanelOpen,
  onToggleLeftPanel,
  onToggleRightPanel,
  onOpenEffects,
  onOpenSettings,
  onOpenHelp,
}: StudioTopBarProps) {
  return (
    <header className="shrink-0 h-11 border-b border-[rgba(241,237,228,0.10)] bg-[#1C1B18] px-3 sm:px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          to={ROUTES.landing}
          className="font-display text-[15px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0"
        >
          {PRODUCT_IDENTITY.name}
        </Link>
        <span className="hidden sm:inline text-[rgba(241,237,228,0.18)]" aria-hidden="true">
          /
        </span>
        <span className="hidden sm:inline font-display font-normal text-[13px] tracking-[-0.01em] leading-none text-[#A8A398] whitespace-nowrap shrink-0">
          Studio
        </span>
        <span className="hidden md:inline text-[rgba(241,237,228,0.18)]" aria-hidden="true">
          /
        </span>
        <span className="hidden md:inline text-[12.5px] font-medium text-[#F1EDE4] tracking-[-0.01em] truncate">
          {activeEffectName}
        </span>
        {isRecording ? (
          <span className="inline-flex items-center gap-1.5 ml-1 text-[#D4624C] font-mono text-[11px] tracking-wider whitespace-nowrap shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D4624C] animate-pulse" aria-hidden="true" />
            REC
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {/* Desktop workspace panel toggles */}
        <button
          type="button"
          onClick={onToggleLeftPanel}
          aria-pressed={leftPanelOpen}
          aria-label={leftPanelOpen ? 'Hide effects panel' : 'Show effects panel'}
          title={leftPanelOpen ? 'Hide effects rail' : 'Show effects rail'}
          className={`hidden lg:inline-flex w-8 h-8 items-center justify-center transition-colors cursor-pointer shrink-0 ${
            leftPanelOpen
              ? 'text-[#F1EDE4] bg-[#2C2A25]'
              : 'text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25]/60'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleRightPanel}
          aria-pressed={rightPanelOpen}
          aria-label={rightPanelOpen ? 'Hide inspector panel' : 'Show inspector panel'}
          title={rightPanelOpen ? 'Hide inspector' : 'Show inspector'}
          className={`hidden lg:inline-flex w-8 h-8 items-center justify-center transition-colors cursor-pointer shrink-0 ${
            rightPanelOpen
              ? 'text-[#F1EDE4] bg-[#2C2A25]'
              : 'text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25]/60'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {/* Mobile / tablet drawer triggers */}
        <button
          type="button"
          onClick={onOpenEffects}
          aria-label="Open effects menu"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-2.5 h-8 text-[12px] font-medium text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
          <span className="hidden sm:inline">Effects</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings panel"
          className="lg:hidden inline-flex items-center justify-center gap-1.5 px-2.5 h-8 text-[12px] font-medium text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
          <span className="hidden sm:inline">Inspector</span>
        </button>

        <span
          aria-hidden="true"
          className="mx-1.5 h-4 w-px bg-[rgba(241,237,228,0.12)] shrink-0"
        />

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts and privacy info"
          title="Shortcuts & privacy (?)"
          className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <Link
          to={ROUTES.landing}
          title="Exit Studio (stops camera tracks)"
          className="inline-flex items-center justify-center gap-1.5 px-2.5 h-8 text-[12px] font-medium text-[#A8A398] hover:text-[#D8794D] hover:bg-[#2C2A25] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Exit</span>
        </Link>
      </div>
    </header>
  );
}
