import {
  ArrowLeft,
  HelpCircle,
  Layers,
  SlidersHorizontal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PRODUCT_IDENTITY, ROUTES } from '../../../core/config/app';

interface StudioTopBarProps {
  readonly activeEffectName: string;
  readonly isRecording?: boolean;
  readonly recordingSeconds?: number;
  readonly isCameraActive?: boolean;
  readonly fps?: number | null;
  readonly resolutionLabel?: string;
  readonly effectsOpen: boolean;
  readonly inspectorOpen: boolean;
  readonly onToggleEffects: () => void;
  readonly onToggleInspector: () => void;
  readonly onOpenHelp: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function StudioTopBar({
  activeEffectName,
  isRecording = false,
  recordingSeconds = 0,
  isCameraActive = false,
  fps = null,
  resolutionLabel,
  effectsOpen,
  inspectorOpen,
  onToggleEffects,
  onToggleInspector,
  onOpenHelp,
}: StudioTopBarProps) {
  return (
    <header className="shrink-0 h-11 border-b border-[rgba(241,237,228,0.09)] bg-[#141412] px-3 sm:px-5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          to={ROUTES.landing}
          className="font-display text-[14.5px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap shrink-0"
        >
          {PRODUCT_IDENTITY.name}
        </Link>
        <span className="hidden sm:inline text-[rgba(241,237,228,0.16)]" aria-hidden="true">
          /
        </span>
        <span className="hidden sm:inline font-display font-normal text-[12.5px] tracking-[-0.01em] leading-none text-[#8B927E] whitespace-nowrap shrink-0">
          Studio
        </span>
        <span className="hidden md:inline text-[rgba(241,237,228,0.16)]" aria-hidden="true">
          /
        </span>
        <button
          type="button"
          onClick={onToggleEffects}
          title="Browse effects (E)"
          className={`hidden md:inline-flex items-center text-[12.5px] font-medium tracking-[-0.01em] truncate transition-colors cursor-pointer ${
            effectsOpen ? 'text-[#D8794D]' : 'text-[#F1EDE4] hover:text-[#D8794D]'
          }`}
        >
          {activeEffectName}
        </button>

        {isRecording ? (
          <span className="inline-flex items-center gap-1.5 ml-1.5 px-2 py-0.5 border border-[#D4624C]/45 bg-[#D4624C]/12 text-[#F1B4A6] font-mono text-[10.5px] tracking-wider tabular-nums whitespace-nowrap shrink-0">
            <span className="w-1.5 h-1.5 bg-[#D4624C]" aria-hidden="true" />
            REC {formatClock(recordingSeconds)}
          </span>
        ) : isCameraActive ? (
          <span className="hidden xl:inline-flex items-center gap-2 ml-2 pl-2.5 border-l border-[rgba(241,237,228,0.10)] font-mono text-[10.5px] tabular-nums text-[#787469] whitespace-nowrap shrink-0">
            <span className="inline-flex items-center gap-1.5 text-[#C6D47B]">
              <span className="w-1.5 h-1.5 bg-[#C6D47B]" aria-hidden="true" />
              LIVE
            </span>
            {fps !== null ? <span>{fps} fps</span> : null}
            {resolutionLabel ? <span>{resolutionLabel}</span> : null}
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleEffects}
          aria-pressed={effectsOpen}
          aria-label={effectsOpen ? 'Close effects drawer' : 'Open effects drawer'}
          title="Effects (E)"
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-7 border text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            effectsOpen
              ? 'border-[#D8794D]/65 bg-[#D8794D]/14 text-[#F1EDE4]'
              : 'border-[rgba(241,237,228,0.10)] bg-[#1B1A17] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.24)] hover:text-[#F1EDE4]'
          }`}
        >
          <Layers
            className={`w-3.5 h-3.5 ${effectsOpen ? 'text-[#D8794D]' : 'text-[#A8A398]'}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Effects</span>
        </button>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={inspectorOpen}
          aria-label={inspectorOpen ? 'Close inspector drawer' : 'Open inspector drawer'}
          title="Inspector (I)"
          className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-7 border text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            inspectorOpen
              ? 'border-[#D8794D]/65 bg-[#D8794D]/14 text-[#F1EDE4]'
              : 'border-[rgba(241,237,228,0.10)] bg-[#1B1A17] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.24)] hover:text-[#F1EDE4]'
          }`}
        >
          <SlidersHorizontal
            className={`w-3.5 h-3.5 ${inspectorOpen ? 'text-[#D8794D]' : 'text-[#A8A398]'}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Inspector</span>
        </button>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-[rgba(241,237,228,0.10)] shrink-0"
        />

        <Link
          to={ROUTES.airspace}
          title="Switch to AirSpace hands-free workspace (stops Studio camera tracks)"
          className="hidden sm:inline-flex items-center justify-center px-2.5 h-7 border border-[rgba(241,237,228,0.10)] bg-[#1B1A17] text-[11.5px] font-medium text-[#C6D47B] hover:border-[#C6D47B]/60 transition-colors whitespace-nowrap shrink-0"
        >
          AirSpace
        </Link>

        <button
          type="button"
          onClick={onOpenHelp}
          aria-label="Keyboard shortcuts and privacy info"
          title="Shortcuts & privacy (?)"
          className="w-7 h-7 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#22211D] transition-colors cursor-pointer shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <Link
          to={ROUTES.landing}
          title="Exit Studio (stops camera tracks)"
          className="inline-flex items-center justify-center gap-1.5 px-2 h-7 text-[11.5px] font-medium text-[#8B927E] hover:text-[#D8794D] hover:bg-[#22211D] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Exit</span>
        </Link>
      </div>
    </header>
  );
}
