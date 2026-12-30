import { memo } from 'react';
import { STUDIO_EFFECTS } from '../catalog';
import type { StudioEffectItem } from '../types';

interface EffectDockProps {
  readonly activeEffectId: string;
  readonly onSelectEffect: (effect: StudioEffectItem) => void;
}

const INITIAL_EFFECTS = STUDIO_EFFECTS.filter((fx) => fx.group === 'initial');
const ADDITIONAL_EFFECTS = STUDIO_EFFECTS.filter((fx) => fx.group === 'additional');

function EffectDockInner({ activeEffectId, onSelectEffect }: EffectDockProps) {
  const renderButton = (effect: StudioEffectItem) => {
    const Icon = effect.icon;
    const isActive = effect.id === activeEffectId;
    return (
      <button
        key={effect.id}
        type="button"
        onClick={() => onSelectEffect(effect)}
        aria-pressed={isActive}
        title={`${effect.name} — ${effect.shortDescription}`}
        className={`px-3 py-2 min-h-[40px] rounded-[2px] border flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isActive
            ? 'bg-[#2C2A25] border-[#D8794D] text-[#F1EDE4]'
            : 'bg-transparent border-[rgba(241,237,228,0.10)] text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#343129] hover:border-[rgba(241,237,228,0.22)]'
        }`}
      >
        <Icon
          className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#C6D47B]' : 'text-[#8B927E]'}`}
          aria-hidden="true"
        />
        <span className="text-xs font-medium tracking-[0.01em]">{effect.name}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Quick effect switcher"
      className="shrink-0 border-t border-[rgba(241,237,228,0.10)] bg-[#24231F] px-3 sm:px-4 py-2.5 overflow-x-auto"
    >
      <div className="flex items-center gap-1.5 min-w-max">
        {INITIAL_EFFECTS.map(renderButton)}
        <span className="mx-1.5 h-5 w-px bg-[rgba(241,237,228,0.14)] shrink-0" aria-hidden="true" />
        {ADDITIONAL_EFFECTS.map(renderButton)}
      </div>
    </nav>
  );
}

export const EffectDock = memo(EffectDockInner);
