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
      <div className="px-5 py-5 border-b border-[rgba(241,237,228,0.10)]">
        <h2 className="font-display text-[12px] font-medium tracking-[0.01em] text-[#8B927E]">
          Collections
        </h2>
        <div
          role="tablist"
          aria-label="Effect categories"
          className="mt-3 flex flex-col gap-0.5"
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
                className={`w-full px-3 py-2 min-h-[38px] flex items-center justify-between text-[13.5px] transition-colors cursor-pointer whitespace-nowrap border-b ${
                  isSelected
                    ? 'border-[#D8794D]/80 bg-[#2C2A25] text-[#F1EDE4] font-medium'
                    : 'border-transparent text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#343129]/60'
                }`}
              >
                <span className="truncate">{category.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ml-2 ${
                    isSelected ? 'text-[#C6D47B]' : 'text-[#787469]'
                  }`}
                >
                  {String(count).padStart(2, '0')}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5">
        <div className="mb-4">
          <h3 className="font-editorial italic text-[22px] leading-[1.1] font-normal text-[#F1EDE4]">
            {currentCategory?.label}
          </h3>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[#A8A398]">
            {currentCategory?.description}
          </p>
        </div>

        <ul className="flex flex-col divide-y divide-[rgba(241,237,228,0.08)] border-y border-[rgba(241,237,228,0.08)]">
          {categoryEffects.map((effect) => {
            const Icon = effect.icon;
            const isActive = effect.id === activeEffectId;
            return (
              <li key={effect.id}>
                <button
                  type="button"
                  onClick={() => onSelectEffect(effect)}
                  aria-pressed={isActive}
                  className={`w-full text-left px-3 py-3.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#2C2A25] text-[#F1EDE4]'
                      : 'bg-transparent text-[#D9D3C7] hover:bg-[#343129]/65'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 w-7 h-7 rounded-[2px] shrink-0 flex items-center justify-center ${
                        isActive
                          ? 'bg-[#C6D47B]/12 text-[#C6D47B]'
                          : 'bg-[#2C2A25] text-[#8B927E]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`font-display text-[13.5px] font-medium tracking-[-0.01em] truncate ${
                            isActive ? 'text-[#F1EDE4]' : 'text-[#D9D3C7]'
                          }`}
                        >
                          {effect.name}
                        </span>
                        <span
                          className={`text-[10.5px] tracking-[0.02em] shrink-0 ${
                            isActive ? 'text-[#C6D47B]' : 'text-[#787469]'
                          }`}
                        >
                          {isActive ? 'Active' : effect.group === 'initial' ? 'Core' : 'Ext'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-[#A8A398]">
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
        className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-[rgba(241,237,228,0.10)] bg-[#24231F] overflow-hidden"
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
            className="absolute inset-0 bg-black/75"
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[min(320px,86vw)] h-full bg-[#24231F] border-r border-[rgba(241,237,228,0.12)] flex flex-col">
            <div className="h-14 px-4 border-b border-[rgba(241,237,228,0.10)] flex items-center justify-between">
              <span className="font-display text-sm font-semibold text-[#F1EDE4]">
                Effects
              </span>
              <button
                type="button"
                aria-label="Close effects drawer"
                onClick={props.onCloseMobile}
                className="w-9 h-9 inline-flex items-center justify-center rounded-[2px] border border-[rgba(241,237,228,0.10)] text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#343129] cursor-pointer"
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
