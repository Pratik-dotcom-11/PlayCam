import { X } from 'lucide-react';
import { memo } from 'react';
import { STUDIO_CATEGORIES, STUDIO_EFFECTS } from '../catalog';
import type { StudioEffectCategoryId, StudioEffectItem } from '../types';

interface EffectSidebarProps {
  readonly activeCategory: StudioEffectCategoryId;
  readonly activeEffectId: string;
  readonly mobileOpen: boolean;
  readonly onSelectCategory: (id: StudioEffectCategoryId) => void;
  readonly onSelectEffect: (effect: StudioEffectItem) => void;
  readonly onCloseMobile: () => void;
}

function SidebarContent({
  activeCategory,
  activeEffectId,
  onSelectCategory,
  onSelectEffect,
}: Omit<EffectSidebarProps, 'mobileOpen' | 'onCloseMobile'>) {
  const categoryEffects = STUDIO_EFFECTS.filter((fx) => fx.category === activeCategory);
  const currentCategory = STUDIO_CATEGORIES.find((c) => c.id === activeCategory);

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-white/[0.08]">
        <h2 className="font-display text-sm font-semibold text-[#F4F6FA]">Categories</h2>
        <div
          role="tablist"
          aria-label="Effect categories"
          className="mt-3 flex flex-col gap-1"
        >
          {STUDIO_CATEGORIES.map((category) => {
            const isSelected = category.id === activeCategory;
            const count = STUDIO_EFFECTS.filter((fx) => fx.category === category.id).length;
            return (
              <button
                key={category.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => onSelectCategory(category.id)}
                className={`w-full px-3 py-2 min-h-[38px] rounded-lg flex items-center justify-between text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#22D3EE]/12 text-[#22D3EE] font-medium'
                    : 'text-[#9BA5B7] hover:text-[#F4F6FA] hover:bg-white/[0.04]'
                }`}
              >
                <span className="truncate">{category.label}</span>
                <span className="font-mono text-xs tabular-nums text-[#6F7B90] ml-2">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="mb-3">
          <h3 className="font-display text-xs font-semibold text-[#F4F6FA]">
            {currentCategory?.label}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#6F7B90]">
            {currentCategory?.description}
          </p>
        </div>

        <ul className="flex flex-col gap-2">
          {categoryEffects.map((effect) => {
            const Icon = effect.icon;
            const isActive = effect.id === activeEffectId;
            return (
              <li key={effect.id}>
                <button
                  type="button"
                  onClick={() => onSelectEffect(effect)}
                  aria-pressed={isActive}
                  className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#121928] border-[#22D3EE]/70 text-[#F4F6FA]'
                      : 'bg-[#0C1018] border-white/[0.06] text-[#CBD5E1] hover:border-white/20 hover:bg-[#101521]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                        isActive
                          ? 'bg-[#22D3EE]/15 text-[#22D3EE]'
                          : 'bg-white/[0.05] text-[#9BA5B7]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-[#F4F6FA] truncate">
                          {effect.name}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#6F7B90] shrink-0">
                          {effect.group === 'initial' ? 'Core' : 'Ext'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#9BA5B7]">
                        {effect.shortDescription}
                      </p>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function EffectSidebarInner(props: EffectSidebarProps) {
  return (
    <>
      {/* Desktop persistent left sidebar */}
      <aside
        aria-label="Effect navigation"
        className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-white/[0.08] bg-[#080B12] overflow-hidden"
      >
        <SidebarContent
          activeCategory={props.activeCategory}
          activeEffectId={props.activeEffectId}
          onSelectCategory={props.onSelectCategory}
          onSelectEffect={props.onSelectEffect}
        />
      </aside>

      {/* Mobile / tablet slide-over drawer */}
      {props.mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Effects navigation drawer"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-black/70"
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[min(320px,86vw)] h-full bg-[#080B12] border-r border-white/10 flex flex-col">
            <div className="h-14 px-4 border-b border-white/[0.08] flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-[#F4F6FA]">
                Effects
              </span>
              <button
                type="button"
                aria-label="Close effects drawer"
                onClick={props.onCloseMobile}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-white/10 text-[#9BA5B7] hover:text-[#F4F6FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <SidebarContent
                activeCategory={props.activeCategory}
                activeEffectId={props.activeEffectId}
                onSelectCategory={props.onSelectCategory}
                onSelectEffect={(fx) => {
                  props.onSelectEffect(fx);
                  props.onCloseMobile();
                }}
              />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}

export const EffectSidebar = memo(EffectSidebarInner);
