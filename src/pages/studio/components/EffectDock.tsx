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
        className={`relative h-10 px-3 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-[1.5px] ${
          isActive
            ? 'bg-[#24231F] border-[#D8794D] text-[#F1EDE4]'
            : 'bg-transparent border-transparent text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#1C1B18]'
        }`}
      >
        <Icon
          className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#C6D47B]' : 'text-[#787469]'}`}
          aria-hidden="true"
        />
        <span className="text-[11.5px] font-medium tracking-[0.005em]">{effect.name}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Quick effect switcher"
      className="shrink-0 h-10 border-t border-[rgba(241,237,228,0.10)] bg-[#171715] px-2 sm:px-3 overflow-x-auto overflow-y-hidden"
    >
      <div className="flex items-center min-w-max h-full">
        {INITIAL_EFFECTS.map(renderButton)}
        <span
          className="mx-2 h-4 w-px bg-[rgba(241,237,228,0.14)] shrink-0"
          aria-hidden="true"
        />
        {ADDITIONAL_EFFECTS.map(renderButton)}
      </div>
    </nav>
  );
}

export const EffectDock = memo(EffectDockInner);
