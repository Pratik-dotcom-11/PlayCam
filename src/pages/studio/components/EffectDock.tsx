import { STUDIO_EFFECTS } from '../catalog';
import type { StudioEffectItem } from '../types';

interface EffectDockProps {
  readonly activeEffectId: string;
  readonly onSelectEffect: (effect: StudioEffectItem) => void;
}

export function EffectDock({ activeEffectId, onSelectEffect }: EffectDockProps) {
  return (
    <nav
      aria-label="Quick effect switcher"
      className="shrink-0 border-t border-white/[0.08] bg-[#090B12] px-3 sm:px-4 py-2.5 overflow-x-auto"
    >
      <div className="flex items-center gap-2 min-w-max">
        {STUDIO_EFFECTS.map((effect) => {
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
        })}
      </div>
    </nav>
  );
}
