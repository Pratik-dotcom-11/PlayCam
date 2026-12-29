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
        className={`px-3 py-2 min-h-[42px] rounded-xl border flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          isActive
            ? 'bg-[#22D3EE]/14 border-[#22D3EE]/80 text-[#F4F6FA]'
            : 'bg-[#0D111A] border-white/[0.06] text-[#9BA5B7] hover:text-[#F4F6FA] hover:border-white/20'
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#22D3EE]' : 'text-[#9BA5B7]'}`}
          aria-hidden="true"
        />
        <span className="text-xs font-medium">{effect.name}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Quick effect switcher"
      className="shrink-0 border-t border-white/[0.08] bg-[#090B12] px-3 sm:px-4 py-2.5 overflow-x-auto"
    >
      <div className="flex items-center gap-2 min-w-max">
        {INITIAL_EFFECTS.map(renderButton)}
        <span className="mx-1 h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />
        {ADDITIONAL_EFFECTS.map(renderButton)}
      </div>
    </nav>
  );
}

export const EffectDock = memo(EffectDockInner);
