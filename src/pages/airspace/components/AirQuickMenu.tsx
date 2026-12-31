import { AnimatePresence, motion } from 'framer-motion';
import { Box, Home, Pause, Play, Settings2, Sparkles } from 'lucide-react';
import type { AirInteractionRegistry, AirWorkspaceSection } from '../../../airspace';
import { useRegisterAirTarget } from './AirTargetBinding';

interface AirQuickMenuProps {
  readonly open: boolean;
  readonly isPaused: boolean;
  readonly activeSection: AirWorkspaceSection;
  readonly settingsOpen: boolean;
  readonly registry: AirInteractionRegistry;
  readonly hoveredTargetId?: string | null;
  readonly reducedMotion: boolean;
  readonly onSelectHome: () => void;
  readonly onSelectCreative: () => void;
  readonly onSelectEffects: () => void;
  readonly onSelectSettings: () => void;
  readonly onTogglePause: () => void;
  readonly onClose: () => void;
}

function QuickMenuItem({
  id,
  label,
  icon,
  active,
  registry,
  hoveredTargetId,
  onSelect,
}: {
  readonly id: string;
  readonly label: string;
  readonly icon: React.ReactNode;
  readonly active?: boolean;
  readonly registry: AirInteractionRegistry;
  readonly hoveredTargetId?: string | null;
  readonly onSelect: () => void;
}) {
  const ref = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id,
    label,
    type: 'menu_item',
    enabled: true,
    priority: 110,
    onActivate: onSelect,
  });
  const isHovered = hoveredTargetId === id;

  return (
    <button
      ref={ref}
      type="button"
      onClick={onSelect}
      className={`min-w-[116px] px-4 py-3 flex flex-col items-center gap-2 border transition-colors cursor-pointer ${
        isHovered
          ? 'border-[#C6D47B] bg-[#C6D47B]/16 text-[#F1EDE4]'
          : active
            ? 'border-[#D8794D]/70 bg-[#D8794D]/14 text-[#F1EDE4]'
            : 'border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.3)] hover:text-[#F1EDE4]'
      }`}
    >
      <span className={active ? 'text-[#D8794D]' : isHovered ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
        {icon}
      </span>
      <span className="text-[12px] font-medium whitespace-nowrap">{label}</span>
    </button>
  );
}

/**
 * Predictable fixed-position Floating Quick Menu (bottom-center).
 * Deliberately contains ONLY 5 essential items: Home, Creative Workspace, Effects, Settings, Pause.
 * Never follows the hand; auto-closes immediately on selection.
 */
export function AirQuickMenu({
  open,
  isPaused,
  activeSection,
  settingsOpen,
  registry,
  hoveredTargetId,
  reducedMotion,
  onSelectHome,
  onSelectCreative,
  onSelectEffects,
  onSelectSettings,
  onTogglePause,
  onClose,
}: AirQuickMenuProps) {
  const wrap = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.nav
          aria-label="Quick menu"
          initial={reducedMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? undefined : { opacity: 0, y: 10 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 pointer-events-auto"
        >
          <div className="bg-[#171715]/96 border border-[rgba(241,237,228,0.16)] p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 max-w-[94vw]">
            <QuickMenuItem
              id="quick-menu-home"
              label="Home"
              icon={<Home className="w-4 h-4" aria-hidden="true" />}
              active={activeSection === 'command' && !settingsOpen}
              registry={registry}
              hoveredTargetId={hoveredTargetId}
              onSelect={wrap(onSelectHome)}
            />
            <QuickMenuItem
              id="quick-menu-creative"
              label="Creative"
              icon={<Box className="w-4 h-4" aria-hidden="true" />}
              active={activeSection === 'canvas' && !settingsOpen}
              registry={registry}
              hoveredTargetId={hoveredTargetId}
              onSelect={wrap(onSelectCreative)}
            />
            <QuickMenuItem
              id="quick-menu-effects"
              label="Effects"
              icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
              active={activeSection === 'effects' && !settingsOpen}
              registry={registry}
              hoveredTargetId={hoveredTargetId}
              onSelect={wrap(onSelectEffects)}
            />
            <QuickMenuItem
              id="quick-menu-settings"
              label="Settings"
              icon={<Settings2 className="w-4 h-4" aria-hidden="true" />}
              active={settingsOpen}
              registry={registry}
              hoveredTargetId={hoveredTargetId}
              onSelect={wrap(onSelectSettings)}
            />
            <QuickMenuItem
              id="quick-menu-pause"
              label={isPaused ? 'Resume' : 'Pause'}
              icon={
                isPaused ? (
                  <Play className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                )
              }
              registry={registry}
              hoveredTargetId={hoveredTargetId}
              onSelect={wrap(onTogglePause)}
            />
          </div>
        </motion.nav>
      ) : null}
    </AnimatePresence>
  );
}
