import { Search, X } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { STUDIO_CATEGORIES, STUDIO_EFFECTS } from '../catalog';
import type { StudioEffectCategoryId, StudioEffectItem } from '../types';

interface EffectSidebarProps {
  readonly activeCategory: StudioEffectCategoryId;
  readonly activeEffectId: string;
  readonly desktopOpen: boolean;
  readonly mobileOpen: boolean;
  readonly onSelectCategory: (id: StudioEffectCategoryId) => void;
  readonly onSelectEffect: (effect: StudioEffectItem) => void;
  readonly onCloseMobile: () => void;
}

const SHORT_LABELS: Readonly<Record<StudioEffectCategoryId, string>> = {
  tracking: 'Track',
  visual: 'FX',
  face: 'Face',
  gesture: 'Gesture',
  creative: 'Modes',
};

function SidebarContent({
  activeCategory,
  activeEffectId,
  onSelectCategory,
  onSelectEffect,
}: Omit<EffectSidebarProps, 'desktopOpen' | 'mobileOpen' | 'onCloseMobile'>) {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredEffects = useMemo(() => {
    if (normalizedQuery.length > 0) {
      return STUDIO_EFFECTS.filter(
        (fx) =>
          fx.name.toLowerCase().includes(normalizedQuery) ||
          fx.shortDescription.toLowerCase().includes(normalizedQuery) ||
          fx.category.toLowerCase().includes(normalizedQuery),
      );
    }
    if (showAll) {
      return STUDIO_EFFECTS;
    }
    return STUDIO_EFFECTS.filter((fx) => fx.category === activeCategory);
  }, [activeCategory, normalizedQuery, showAll]);

  const currentCategory = STUDIO_CATEGORIES.find((c) => c.id === activeCategory);

  return (
    <div className="flex flex-col h-full">
      {/* Compact search + filter header */}
      <div className="px-3.5 pt-3.5 pb-2.5 border-b border-[rgba(241,237,228,0.09)] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[12px] font-medium tracking-[0.01em] text-[#A8A398]">
            Effects
          </h2>
          <span className="font-mono text-[10.5px] tabular-nums text-[#787469]">
            {filteredEffects.length} / {STUDIO_EFFECTS.length}
          </span>
        </div>

        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-2.5 w-3.5 h-3.5 text-[#787469]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter effects…"
            aria-label="Filter effects"
            className="w-full h-8 pl-8 pr-7 bg-[#171715] border border-[rgba(241,237,228,0.10)] text-[12px] text-[#F1EDE4] placeholder:text-[#787469] focus:border-[#D8794D]/75 focus:outline-none transition-colors"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear effect filter"
              className="absolute right-1.5 w-5 h-5 inline-flex items-center justify-center text-[#787469] hover:text-[#F1EDE4] cursor-pointer"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Flat hairline category tabs */}
        <div
          role="tablist"
          aria-label="Effect categories"
          className="flex flex-wrap gap-x-1 gap-y-1 pt-0.5"
        >
          <button
            role="tab"
            type="button"
            aria-selected={showAll && !normalizedQuery}
            onClick={() => {
              setQuery('');
              setShowAll(true);
            }}
            className={`px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap border-b ${
              showAll && !normalizedQuery
                ? 'border-[#D8794D] text-[#F1EDE4]'
                : 'border-transparent text-[#8B927E] hover:text-[#F1EDE4]'
            }`}
          >
            All
          </button>
          {STUDIO_CATEGORIES.map((category) => {
            const isSelected = !showAll && !normalizedQuery && category.id === activeCategory;
            return (
              <button
                key={category.id}
                role="tab"
                type="button"
                aria-selected={isSelected}
                onClick={() => {
                  setQuery('');
                  setShowAll(false);
                  onSelectCategory(category.id);
                }}
                className={`px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap border-b ${
                  isSelected
                    ? 'border-[#D8794D] text-[#F1EDE4]'
                    : 'border-transparent text-[#8B927E] hover:text-[#F1EDE4]'
                }`}
              >
                {SHORT_LABELS[category.id]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable compact effect index */}
      <div className="flex-1 overflow-y-auto">
        {!normalizedQuery && !showAll && currentCategory ? (
          <div className="px-3.5 pt-3 pb-2 border-b border-[rgba(241,237,228,0.06)]">
            <h3 className="font-display font-semibold text-[14px] tracking-[-0.02em] leading-tight text-[#F1EDE4]">
              {currentCategory.label}
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed text-[#787469]">
              {currentCategory.description}
            </p>
          </div>
        ) : null}

        {filteredEffects.length === 0 ? (
          <div className="px-3.5 py-8 text-center">
            <p className="text-[12px] text-[#8B927E]">No effects match &ldquo;{query}&rdquo;.</p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 text-[11.5px] text-[#D8794D] hover:underline cursor-pointer"
            >
              Clear filter
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[rgba(241,237,228,0.06)]">
            {filteredEffects.map((effect) => {
              const Icon = effect.icon;
              const isActive = effect.id === activeEffectId;
              return (
                <li key={effect.id}>
                  <button
                    type="button"
                    onClick={() => onSelectEffect(effect)}
                    aria-pressed={isActive}
                    className={`w-full text-left px-3.5 py-2.5 flex items-start gap-2.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#2C2A25] text-[#F1EDE4]'
                        : 'bg-transparent text-[#D9D3C7] hover:bg-[#24231F]'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#D8794D]' : 'text-[#8B927E]'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-[12.5px] font-medium tracking-[-0.01em] truncate ${
                            isActive ? 'text-[#F1EDE4]' : 'text-[#D9D3C7]'
                          }`}
                        >
                          {effect.name}
                        </span>
                        <span
                          className={`text-[10px] tracking-[0.02em] shrink-0 ${
                            isActive ? 'text-[#C6D47B]' : 'text-[#787469]'
                          }`}
                        >
                          {isActive ? 'Active' : effect.group === 'initial' ? 'Core' : 'Ext'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#8B927E] truncate">
                        {effect.shortDescription}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function EffectSidebarInner(props: EffectSidebarProps) {
  return (
    <>
      {/* Desktop collapsible compact effects rail */}
      {props.desktopOpen ? (
        <aside
          aria-label="Effect navigation"
          className="hidden lg:flex lg:flex-col w-[244px] shrink-0 border-r border-[rgba(241,237,228,0.10)] bg-[#1C1B18] overflow-hidden"
        >
          <SidebarContent
            activeCategory={props.activeCategory}
            activeEffectId={props.activeEffectId}
            onSelectCategory={props.onSelectCategory}
            onSelectEffect={props.onSelectEffect}
          />
        </aside>
      ) : null}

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
          <aside className="relative z-10 w-[min(300px,86vw)] h-full bg-[#1C1B18] border-r border-[rgba(241,237,228,0.14)] flex flex-col">
            <div className="h-11 px-3.5 border-b border-[rgba(241,237,228,0.10)] flex items-center justify-between shrink-0">
              <span className="font-display text-[13px] font-medium text-[#F1EDE4]">
                Effects
              </span>
              <button
                type="button"
                aria-label="Close effects drawer"
                onClick={props.onCloseMobile}
                className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#2C2A25] cursor-pointer"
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
