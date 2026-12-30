import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CameraOff,
  Compass,
  Crosshair,
  Eye,
  FlipHorizontal2,
  GripHorizontal,
  Hand,
  LayoutGrid,
  Lock,
  Menu,
  Minus,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  GESTURE_ACTION_LABELS,
  GESTURE_LABELS,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirHandLandmarkFrame,
  type AirInteractionRegistry,
  type AirSpaceController,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirWorkspacePanel,
} from '../../../airspace';
import { ROUTES } from '../../../core/config/app';
import { ALL_EFFECT_MODULES } from '../../../effects';
import {
  useRegisterAirScrollContainer,
  useRegisterAirTarget,
} from './AirTargetBinding';

interface AirSpaceWorkspaceProps {
  readonly controller: AirSpaceController;
  readonly snapshot: AirSpaceSnapshot;
  readonly onStopCamera: () => void;
  readonly onPause: () => void;
  readonly onEmergencyPause: () => void;
  readonly onResume: () => void;
  readonly onRecalibrate: () => void;
  readonly onClearCalibration: () => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onChangeResolution: (width: number, height: number) => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
  readonly onSetDeckTab: (tab: AirDeckTab) => void;
  readonly onNavigateBackTab: () => void;
  readonly onSetNavMenuOpen: (open: boolean) => void;
  readonly onToggleNavMenu: () => void;
  readonly onSetActiveEffect: (effectId: string | null) => void;
  readonly onSetEffectIntensity: (intensity: number) => void;
  readonly onAcceptConfirmation: () => void;
  readonly onCancelConfirmation: () => void;
  readonly onUpdateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly onResetGestureMappings: () => void;
  readonly onFocusPanel: (panelId: string) => void;
  readonly onToggleMinimizePanel: (panelId: string) => void;
  readonly onResetLayout: () => void;
}

const DECK_TABS: readonly { readonly id: AirDeckTab; readonly label: string }[] = [
  { id: 'targets', label: 'Targets' },
  { id: 'effects', label: 'Effects' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'gestures', label: 'Gestures' },
  { id: 'settings', label: 'Settings' },
];

const CUSTOMIZABLE_GESTURES: readonly Exclude<AirGestureName, 'none'>[] = [
  'pinch',
  'open_palm',
  'closed_fist',
  'pointing',
  'two_finger',
  'thumb_up',
  'two_hand_spread',
  'two_hand_pinch_zoom',
  'two_hand_swipe',
  'two_hand_rotate',
];

const ALL_ACTION_OPTIONS: readonly AirGestureActionId[] = [
  'none',
  'click_or_drag',
  'precision_mode_hold',
  'scroll_or_navigate',
  'toggle_controls',
  'confirm_target',
  'grab_workspace_drag',
  'adjust_cursor_range_up',
  'adjust_cursor_range_down',
  'switch_panel_tab',
  'pause_toggle',
];

const RESOLUTION_PRESETS = [
  { label: '640×480', width: 640, height: 480 },
  { label: '1280×720', width: 1280, height: 720 },
  { label: '1920×1080', width: 1920, height: 1080 },
] as const;

function getLifecycleLabel(lifecycle: AirSpaceSnapshot['lifecycle']): {
  label: string;
  colorClass: string;
} {
  switch (lifecycle) {
    case 'active':
      return { label: 'ACTIVE', colorClass: 'border-[#C6D47B]/50 bg-[#C6D47B]/12 text-[#C6D47B]' };
    case 'paused':
      return { label: 'PAUSED', colorClass: 'border-[#D8A256]/55 bg-[#D8A256]/12 text-[#D8A256]' };
    case 'tracking_lost':
      return {
        label: 'TRACKING LOST',
        colorClass: 'border-[#D4624C]/60 bg-[#D4624C]/14 text-[#F1B4A6]',
      };
    default:
      return {
        label: lifecycle.toUpperCase(),
        colorClass: 'border-[rgba(241,237,228,0.16)] bg-[#24231F] text-[#A8A398]',
      };
  }
}

function AirButton({
  registry,
  id,
  label,
  type = 'button',
  panelId = null,
  panelZIndex = 20,
  scrollContainerId = null,
  priority = 2,
  destructive = false,
  destructiveDescription,
  hovered,
  onActivate,
  onDoubleActivate,
  className,
  children,
  title,
  disabled = false,
}: {
  readonly registry: AirInteractionRegistry;
  readonly id: string;
  readonly label: string;
  readonly type?: 'button' | 'tab' | 'menu_item' | 'toggle' | 'link' | 'effect_card' | 'destructive_button';
  readonly panelId?: string | null;
  readonly panelZIndex?: number;
  readonly scrollContainerId?: string | null;
  readonly priority?: number;
  readonly destructive?: boolean;
  readonly destructiveDescription?: string;
  readonly hovered: boolean;
  readonly onActivate: () => void;
  readonly onDoubleActivate?: () => void;
  readonly className: string;
  readonly children: ReactNode;
  readonly title?: string;
  readonly disabled?: boolean;
}) {
  const ref = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id,
    label,
    type,
    enabled: !disabled,
    priority,
    panelId,
    panelZIndex,
    scrollContainerId,
    destructive,
    destructiveDescription,
    onActivate,
    onDoubleActivate,
  });

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      title={title}
      data-air-target-id={id}
      onClick={onActivate}
      onDoubleClick={onDoubleActivate}
      className={`${className} ${hovered ? 'ring-1 ring-[#C6D47B]' : ''}`}
    >
      {children}
    </button>
  );
}

function AirSliderControl({
  registry,
  id,
  label,
  min,
  max,
  step,
  value,
  unit = '',
  panelId,
  panelZIndex,
  scrollContainerId,
  hovered,
  active,
  onChange,
  accentClass = 'bg-[#D8794D]',
}: {
  readonly registry: AirInteractionRegistry;
  readonly id: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly unit?: string;
  readonly panelId: string;
  readonly panelZIndex: number;
  readonly scrollContainerId: string;
  readonly hovered: boolean;
  readonly active: boolean;
  readonly onChange: (val: number) => void;
  readonly accentClass?: string;
}) {
  const trackRef = useRegisterAirTarget<HTMLDivElement>({
    registry,
    id,
    label,
    type: 'slider',
    priority: 3,
    panelId,
    panelZIndex,
    scrollContainerId,
    sliderConfig: { min, max, step, value, unit },
    onSliderChange: onChange,
  });

  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(0.0001, max - min)) * 100));

  return (
    <div className="space-y-1">
      <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
        <span>{label}</span>
        <span className={active ? 'text-[#C6D47B]' : 'text-[#F1EDE4]'}>
          {value.toFixed(step < 0.1 ? 2 : 1)}
          {unit}
          {active ? ' · ADJUSTING' : ''}
        </span>
      </div>
      <div
        ref={trackRef}
        className={`relative h-6 flex items-center cursor-pointer ${
          hovered || active ? 'ring-1 ring-[#C6D47B]' : ''
        }`}
      >
        <div className="w-full h-1.5 bg-[#171715] border border-[rgba(241,237,228,0.12)] overflow-hidden">
          <div className={`h-full ${active ? 'bg-[#C6D47B]' : accentClass}`} style={{ width: `${pct}%` }} />
        </div>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full opacity-0 cursor-pointer"
        />
      </div>
    </div>
  );
}

function PanelFrame({
  registry,
  panel,
  isDragging,
  hoveredTargetId,
  onFocus,
  onMinimize,
  children,
}: {
  readonly registry: AirInteractionRegistry;
  readonly panel: AirWorkspacePanel;
  readonly isDragging: boolean;
  readonly hoveredTargetId: string | null;
  readonly onFocus: () => void;
  readonly onMinimize: () => void;
  readonly children: (scrollContainerId: string) => ReactNode;
}) {
  const accentBorder = panel.focused
    ? 'border-[#D8794D]/65'
    : 'border-[rgba(241,237,228,0.13)]';

  const scrollId = `scroll-${panel.id}`;
  const scrollRef = useRegisterAirScrollContainer(registry, scrollId);

  const dragHandleRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `drag-${panel.id}`,
    label: `Move ${panel.title}`,
    type: 'panel_handle',
    priority: 2,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    onActivate: onFocus,
  });

  const minRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `min-${panel.id}`,
    label: `Minimize ${panel.title}`,
    type: 'button',
    priority: 3,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    onActivate: onMinimize,
  });

  return (
    <section
      data-air-panel-id={panel.id}
      onMouseDown={onFocus}
      style={{
        left: `${panel.bounds.x}px`,
        top: `${panel.bounds.y}px`,
        width: `${panel.bounds.width}px`,
        zIndex: panel.zIndex,
      }}
      aria-label={panel.title}
      className={`absolute bg-[#24231F]/92 border ${accentBorder} shadow-[0_18px_48px_rgba(0,0,0,0.58)] flex flex-col transition-colors ${
        isDragging ? 'ring-1 ring-[#C6D47B]' : ''
      }`}
    >
      {/* Draggable Titlebar */}
      <div className="h-9 px-3 border-b border-[rgba(241,237,228,0.09)] bg-[#1B1A17] flex items-center justify-between gap-2">
        <button
          ref={dragHandleRef}
          type="button"
          onClick={onFocus}
          title="Pinch & hold (or Closed Fist) to drag panel"
          className={`flex-1 min-w-0 flex items-center gap-2 text-left cursor-grab active:cursor-grabbing ${
            hoveredTargetId === `drag-${panel.id}` ? 'text-[#C6D47B]' : ''
          }`}
        >
          <GripHorizontal className="w-3.5 h-3.5 text-[#8B927E] shrink-0" aria-hidden="true" />
          <span className="font-display text-[12px] font-medium text-[#F1EDE4] truncate">
            {panel.title}
          </span>
        </button>

        <button
          ref={minRef}
          type="button"
          onClick={onMinimize}
          aria-label={`Toggle ${panel.title}`}
          className={`w-6 h-6 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors cursor-pointer shrink-0 ${
            hoveredTargetId === `min-${panel.id}` ? 'ring-1 ring-[#C6D47B]' : ''
          }`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>

      {!panel.minimized ? (
        <div
          ref={scrollRef}
          data-air-scroll-id={scrollId}
          className="p-3.5 text-[12px] text-[#D9D3C7] space-y-2.5 max-h-[395px] overflow-y-auto"
        >
          {children(scrollId)}
        </div>
      ) : null}
    </section>
  );
}

function HandTelemetryCard({ hand }: { readonly hand: AirHandLandmarkFrame }) {
  const ext = hand.fingerExtensions;
  const fingerBadges = [
    { key: 'T', on: ext.thumb },
    { key: 'I', on: ext.index },
    { key: 'M', on: ext.middle },
    { key: 'R', on: ext.ring },
    { key: 'P', on: ext.pinky },
  ];

  return (
    <div className="bg-[#171715] p-2 border border-[rgba(241,237,228,0.08)] space-y-1.5 font-mono text-[10.5px] tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[#C6D47B] font-semibold truncate">{hand.stableId}</span>
        <span className="text-[#F1EDE4]">
          {Math.round(hand.confidence * 100)}% · Open {Math.round(hand.openness * 100)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-[#A8A398]">
        <span>
          Palm: {hand.palmOrientation.facing} ({hand.palmOrientation.rollDeg}°)
        </span>
        <span className="flex items-center gap-0.5">
          {fingerBadges.map((f) => (
            <span
              key={f.key}
              className={`w-4 h-4 inline-flex items-center justify-center text-[9.5px] border ${
                f.on
                  ? 'border-[#C6D47B]/60 bg-[#C6D47B]/14 text-[#C6D47B]'
                  : 'border-[rgba(241,237,228,0.10)] text-[#787469]'
              }`}
            >
              {f.key}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

export function AirSpaceWorkspace({
  controller,
  snapshot,
  onStopCamera,
  onPause,
  onEmergencyPause,
  onResume,
  onRecalibrate,
  onClearCalibration,
  onSwitchDevice,
  onChangeResolution,
  onUpdatePreferences,
  onSetDeckTab,
  onNavigateBackTab,
  onSetNavMenuOpen,
  onToggleNavMenu,
  onSetActiveEffect,
  onSetEffectIntensity,
  onAcceptConfirmation,
  onCancelConfirmation,
  onUpdateGestureMapping,
  onResetGestureMappings,
  onFocusPanel,
  onToggleMinimizePanel,
  onResetLayout,
}: AirSpaceWorkspaceProps) {
  const navigate = useNavigate();
  const registry = controller.interactionRegistry;

  const [pulseCount, setPulseCount] = useState(0);
  const [doublePulseCount, setDoublePulseCount] = useState(0);
  const [selectedSurface, setSelectedSurface] = useState<'Orbit' | 'Grid' | 'Focus'>('Orbit');
  const [mappingError, setMappingError] = useState<string | null>(null);

  const {
    lifecycle,
    camera,
    tracking,
    headPose,
    gaze,
    hands,
    faces,
    gesture,
    cursor,
    panels,
    preferences,
    activeDeckTab: deckTab,
    tabHistory,
    navMenuOpen,
    pendingConfirmation,
    activeEffectId,
    effectIntensity,
    interactionMode,
    activePriority,
    hoveredTargetId,
    draggingPanelId,
    activeSliderId,
    scrollState,
    registeredTargetCount,
    recentInteractions,
    interactionCount,
  } = snapshot;

  const badge = getLifecycleLabel(lifecycle);
  const isPaused = lifecycle === 'paused';
  const interactionsLocked = lifecycle !== 'active' || preferences.interactionLocked;
  const currentRes = `${camera.width}×${camera.height}`;
  const isHovered = (id: string) => hoveredTargetId === id;

  return (
    <div className="relative z-20 h-[100dvh] w-full overflow-hidden">
      {/* Top Studio Header Bar */}
      <header className="relative z-40 h-12 px-3 sm:px-5 border-b border-[rgba(241,237,228,0.10)] bg-[#171715]/95 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to={ROUTES.landing}
            className="font-display text-[14.5px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap"
          >
            PlayCam
          </Link>
          <span className="text-[rgba(241,237,228,0.18)]" aria-hidden="true">/</span>
          <span className="font-display text-[12.5px] font-medium text-[#D8794D] whitespace-nowrap">
            AirSpace
          </span>

          <span
            className={`px-2 py-0.5 border font-mono text-[10px] tracking-wider whitespace-nowrap ${badge.colorClass}`}
          >
            {badge.label}
          </span>

          <span className="hidden xl:inline font-mono text-[10.5px] tabular-nums text-[#8B927E] whitespace-nowrap">
            Mode {interactionMode.toUpperCase()} · P{activePriority} · Targets {registeredTargetCount} ·{' '}
            {scrollState.active ? `SCROLL ${scrollState.direction.toUpperCase()}` : `FX ${activeEffectId ?? 'OFF'}`}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tracking.lowLightWarning ? (
            <span className="hidden md:inline-flex items-center gap-1 px-2 h-7 border border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256] font-mono text-[10.5px]">
              <Sun className="w-3 h-3" aria-hidden="true" />
              Low Light
            </span>
          ) : null}

          {/* Conventional vs Hands-Free Mode Switch */}
          <AirButton
            registry={registry}
            id="btn-input-mode"
            label="Switch Input Mode"
            type="toggle"
            panelZIndex={45}
            hovered={isHovered('btn-input-mode')}
            onActivate={() =>
              onUpdatePreferences({
                inputMode: preferences.inputMode === 'hands_free' ? 'conventional' : 'hands_free',
              })
            }
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              preferences.inputMode === 'hands_free'
                ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                : 'border-[rgba(241,237,228,0.16)] bg-[#24231F] text-[#D9D3C7]'
            }`}
          >
            {preferences.inputMode === 'hands_free' ? (
              <>
                <Hand className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Hands-Free</span>
              </>
            ) : (
              <>
                <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Mouse &amp; Keys</span>
              </>
            )}
          </AirButton>

          {/* Interaction Lock Safety Toggle */}
          <AirButton
            registry={registry}
            id="btn-lock-toggle"
            label={preferences.interactionLocked ? 'Unlock Interactions' : 'Lock Interactions'}
            type="toggle"
            panelZIndex={45}
            hovered={isHovered('btn-lock-toggle')}
            onActivate={() =>
              onUpdatePreferences({ interactionLocked: !preferences.interactionLocked })
            }
            className={`px-2 h-8 inline-flex items-center gap-1 border text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
              preferences.interactionLocked
                ? 'border-[#D8A256]/70 bg-[#D8A256]/16 text-[#D8A256]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398] hover:text-[#F1EDE4]'
            }`}
            title="Lock hands-free clicks while keeping cursor visible"
          >
            {preferences.interactionLocked ? (
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </AirButton>

          {/* Quick Navigation Menu Button */}
          <AirButton
            registry={registry}
            id="btn-nav-menu"
            label="Quick Navigation"
            type="menu_item"
            panelZIndex={45}
            hovered={isHovered('btn-nav-menu')}
            onActivate={onToggleNavMenu}
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              navMenuOpen
                ? 'border-[#D8794D] bg-[#D8794D]/18 text-[#F1EDE4]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D]'
            }`}
          >
            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Menu</span>
          </AirButton>

          {/* Emergency Pause / Resume */}
          <button
            type="button"
            onClick={isPaused ? onResume : onEmergencyPause}
            className="px-2.5 h-8 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] text-[11.5px] font-medium hover:border-[#D8794D] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-[#C6D47B]" aria-hidden="true" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#D8A256]" aria-hidden="true" />
                <span>Pause</span>
              </>
            )}
          </button>

          {/* Manual Immediate Camera Stop */}
          <button
            type="button"
            onClick={onStopCamera}
            className="px-3 h-8 inline-flex items-center gap-1.5 border border-[#D4624C]/60 bg-[#D4624C]/16 text-[#F1B4A6] text-[11.5px] font-medium hover:bg-[#D4624C]/28 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Stop Camera</span>
          </button>

          <Link
            to={ROUTES.studio}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-8 text-[11.5px] text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#24231F] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Studio</span>
          </Link>
        </div>
      </header>

      {/* Safety Banner when paused, locked, or tracking lost */}
      {interactionsLocked ? (
        <div
          role="status"
          className="relative z-30 mx-auto mt-3 w-fit max-w-[92%] px-4 py-1.5 bg-[#171715]/95 border border-[#D8A256]/55 text-[12px] text-[#F1EDE4] flex items-center gap-3"
        >
          <span>
            {preferences.interactionLocked
              ? 'Interaction Lock enabled — hands-free clicks suspended.'
              : isPaused
                ? 'AirSpace is paused (Esc to toggle). Spatial interactions suspended.'
                : 'Tracking lost — active drags/clicks safely suspended until hand returns.'}
          </span>
          {preferences.interactionLocked ? (
            <button
              type="button"
              onClick={() => onUpdatePreferences({ interactionLocked: false })}
              className="text-[#C6D47B] underline underline-offset-2 cursor-pointer"
            >
              Unlock
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="text-[#C6D47B] underline underline-offset-2 cursor-pointer"
            >
              Resume
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Hands-Free Quick Navigation Drawer */}
      {navMenuOpen ? (
        <div
          role="menu"
          className="fixed top-14 right-4 z-50 w-72 bg-[#1D1C19]/98 border border-[#D8794D]/55 shadow-[0_24px_64px_rgba(0,0,0,0.7)] p-3 space-y-2"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[rgba(241,237,228,0.1)]">
            <span className="font-display text-[12.5px] font-medium text-[#F1EDE4]">
              Quick Navigation
            </span>
            <AirButton
              registry={registry}
              id="nav-close"
              label="Close menu"
              type="menu_item"
              panelZIndex={60}
              priority={5}
              hovered={isHovered('nav-close')}
              onActivate={() => onSetNavMenuOpen(false)}
              className="w-6 h-6 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </AirButton>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {DECK_TABS.map((tab) => (
              <AirButton
                key={tab.id}
                registry={registry}
                id={`nav-tab-${tab.id}`}
                label={`Open ${tab.label}`}
                type="menu_item"
                panelZIndex={60}
                priority={5}
                hovered={isHovered(`nav-tab-${tab.id}`)}
                onActivate={() => {
                  onSetDeckTab(tab.id);
                  onSetNavMenuOpen(false);
                }}
                className={`h-8 border text-[11px] font-medium cursor-pointer ${
                  deckTab === tab.id
                    ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                    : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                }`}
              >
                {tab.label}
              </AirButton>
            ))}

            <AirButton
              registry={registry}
              id="nav-back"
              label="Previous section"
              type="menu_item"
              panelZIndex={60}
              priority={5}
              disabled={tabHistory.length === 0}
              hovered={isHovered('nav-back')}
              onActivate={() => {
                onNavigateBackTab();
                onSetNavMenuOpen(false);
              }}
              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-3 h-3" />
              Back
            </AirButton>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-[rgba(241,237,228,0.1)]">
            <AirButton
              registry={registry}
              id="nav-studio"
              label="Open PlayCam Studio"
              type="link"
              panelZIndex={60}
              priority={5}
              hovered={isHovered('nav-studio')}
              onActivate={() => navigate(ROUTES.studio)}
              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#F1EDE4] text-[11px] cursor-pointer"
            >
              Studio
            </AirButton>
            <AirButton
              registry={registry}
              id="nav-home"
              label="Exit to Home"
              type="link"
              panelZIndex={60}
              priority={5}
              hovered={isHovered('nav-home')}
              onActivate={() => navigate(ROUTES.landing)}
              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398] text-[11px] cursor-pointer"
            >
              Home
            </AirButton>
          </div>

          <AirButton
            registry={registry}
            id="nav-stop-confirm"
            label="Stop Camera"
            type="destructive_button"
            panelZIndex={60}
            priority={5}
            destructive
            destructiveDescription="This stops the live webcam stream and closes your current AirSpace session."
            hovered={isHovered('nav-stop-confirm')}
            onActivate={onStopCamera}
            className="w-full h-8 border border-[#D4624C]/60 bg-[#D4624C]/16 text-[#F1B4A6] text-[11px] font-medium cursor-pointer"
          >
            Stop Camera (Confirmed)
          </AirButton>
        </div>
      ) : null}

      {/* Destructive Action Confirmation Dialog (Hands-Free Accessible) */}
      {pendingConfirmation ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-sm bg-[#24231F] border border-[#D4624C]/70 shadow-[0_28px_80px_rgba(0,0,0,0.8)] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#D4624C] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display text-[15px] font-medium text-[#F1EDE4]">
                  Confirm {pendingConfirmation.label}
                </h2>
                <p className="text-[12px] text-[#A8A398] leading-relaxed">
                  {pendingConfirmation.description}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <AirButton
                registry={registry}
                id="confirm-dialog-cancel"
                label="Cancel"
                type="button"
                panelZIndex={100}
                priority={10}
                hovered={isHovered('confirm-dialog-cancel')}
                onActivate={onCancelConfirmation}
                className="h-10 border border-[rgba(241,237,228,0.18)] bg-[#171715] text-[#D9D3C7] text-[12px] font-medium cursor-pointer"
              >
                Cancel
              </AirButton>
              <AirButton
                registry={registry}
                id="confirm-dialog-accept"
                label="Confirm Action"
                type="button"
                panelZIndex={100}
                priority={10}
                hovered={isHovered('confirm-dialog-accept')}
                onActivate={onAcceptConfirmation}
                className="h-10 border border-[#D4624C] bg-[#D4624C]/28 text-[#F1EDE4] text-[12px] font-medium cursor-pointer"
              >
                Confirm
              </AirButton>
            </div>
          </div>
        </div>
      ) : null}

      {/* Floating Spatial Panels Layer */}
      {panels.map((panel) => {
        if (panel.kind === 'monitor') {
          return (
            <PanelFrame
              key={panel.id}
              registry={registry}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              hoveredTargetId={hoveredTargetId}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
              {(scrollId) => (
                <>
                  {hands.length === 0 ? (
                    <div className="bg-[#171715] p-2.5 border border-[rgba(241,237,228,0.08)] font-mono text-[11px] text-[#8B927E]">
                      HANDS (0/2): Searching frame…
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {hands.map((h) => (
                        <HandTelemetryCard key={h.stableId} hand={h} />
                      ))}
                    </div>
                  )}

                  <div className="bg-[#171715] p-2 border border-[rgba(241,237,228,0.08)] font-mono text-[10.5px] tabular-nums space-y-1">
                    <div className="flex justify-between text-[#8B927E]">
                      <span>FACE / HEAD DIR</span>
                      <span className={headPose.available ? 'text-[#C6D47B]' : 'text-[#787469]'}>
                        {headPose.available ? headPose.direction.toUpperCase() : 'SEARCHING'}
                      </span>
                    </div>
                    {headPose.available ? (
                      <div className="flex justify-between text-[#F1EDE4]">
                        <span>
                          Y:{headPose.orientation.yaw}° P:{headPose.orientation.pitch}° R:
                          {headPose.orientation.roll}°
                        </span>
                        <span className="text-[#A8A398]">
                          {Math.round((faces[0]?.confidence ?? 0) * 100)}% ({headPose.source})
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {RESOLUTION_PRESETS.map((res) => {
                      const active = currentRes === res.label;
                      const id = `res-${res.width}`;
                      return (
                        <AirButton
                          key={res.label}
                          registry={registry}
                          id={id}
                          label={`Resolution ${res.label}`}
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered(id)}
                          onActivate={() => onChangeResolution(res.width, res.height)}
                          className={`h-7 border font-mono text-[10px] cursor-pointer transition-colors ${
                            active
                              ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E] hover:text-[#F1EDE4]'
                          }`}
                        >
                          {res.label}
                        </AirButton>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <AirButton
                      registry={registry}
                      id="toggle-mirror"
                      label="Mirror preview"
                      type="toggle"
                      panelId={panel.id}
                      panelZIndex={panel.zIndex}
                      scrollContainerId={scrollId}
                      hovered={isHovered('toggle-mirror')}
                      onActivate={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
                      className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer transition-colors ${
                        preferences.mirrored
                          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3 h-3" aria-hidden="true" />
                      <span>Mirror</span>
                    </AirButton>

                    <AirButton
                      registry={registry}
                      id="toggle-overlay"
                      label="Skeleton overlay"
                      type="toggle"
                      panelId={panel.id}
                      panelZIndex={panel.zIndex}
                      scrollContainerId={scrollId}
                      hovered={isHovered('toggle-overlay')}
                      onActivate={() =>
                        onUpdatePreferences({
                          showTrackingOverlay: !preferences.showTrackingOverlay,
                        })
                      }
                      className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer transition-colors ${
                        preferences.showTrackingOverlay
                          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                      }`}
                    >
                      <Activity className="w-3 h-3" aria-hidden="true" />
                      <span>Overlay</span>
                    </AirButton>
                  </div>

                  {camera.availableDevices.length > 1 ? (
                    <select
                      aria-label="Camera input device"
                      value={camera.activeDeviceId ?? ''}
                      onChange={(e) => {
                        if (e.target.value) onSwitchDevice(e.target.value);
                      }}
                      className="w-full h-8 px-2 bg-[#171715] border border-[rgba(241,237,228,0.12)] text-[11px] text-[#F1EDE4]"
                    >
                      {camera.availableDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </>
              )}
            </PanelFrame>
          );
        }

        if (panel.kind === 'diagnostics') {
          return (
            <PanelFrame
              key={panel.id}
              registry={registry}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              hoveredTargetId={hoveredTargetId}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
              {(scrollId) => (
                <>
                  <div className="space-y-1.5 font-mono text-[10.5px] tabular-nums">
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Mode / Priority</span>
                      <span className="text-[#C6D47B]">
                        {interactionMode.toUpperCase()} (P{activePriority})
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Cursor state</span>
                      <span className="text-[#F1EDE4]">
                        {cursor.visualState.toUpperCase()} ({cursor.preferredHandUsed ?? cursor.source})
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Active Effect</span>
                      <span className="text-[#D8794D] uppercase">
                        {activeEffectId ?? 'None'} ({effectIntensity.toFixed(1)}×)
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Inference (cur / EMA)</span>
                      <span className="text-[#F1EDE4]">
                        {tracking.inferenceMs ?? '—'}ms / {tracking.emaInferenceMs ?? '—'}ms
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Proc FPS / Cam FPS</span>
                      <span className="text-[#F1EDE4]">
                        {tracking.processingFps ?? '—'} / {camera.fps ?? '—'}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Outliers / Overlaps</span>
                      <span className="text-[#F1EDE4]">
                        {tracking.rejectedOutliers} / {tracking.overlappedSkips}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Ambient Luma</span>
                      <span className={tracking.lowLightWarning ? 'text-[#D8A256]' : 'text-[#C6D47B]'}>
                        {tracking.averageLuma ?? '—'} {tracking.lowLightWarning ? '(Low)' : '(Good)'}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#A8A398]">
                      <span>Iris Gaze (Approx)</span>
                      <span className={gaze.available ? 'text-[#D8A256]' : 'text-[#787469]'}>
                        {preferences.enableGazeTracking
                          ? gaze.available
                            ? `${Math.round(gaze.confidence * 100)}%`
                            : gaze.reason ?? 'Searching'
                          : 'Off'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[rgba(241,237,228,0.08)] space-y-2">
                    <AirSliderControl
                      registry={registry}
                      id="slider-conf-threshold"
                      label="Confidence threshold"
                      min={0.25}
                      max={0.85}
                      step={0.05}
                      value={preferences.confidenceThreshold}
                      panelId={panel.id}
                      panelZIndex={panel.zIndex}
                      scrollContainerId={scrollId}
                      hovered={isHovered('slider-conf-threshold')}
                      active={activeSliderId === 'slider-conf-threshold'}
                      onChange={(val) => onUpdatePreferences({ confidenceThreshold: val })}
                    />

                    <div className="grid grid-cols-3 gap-1">
                      <AirButton
                        registry={registry}
                        id="btn-diag-mesh"
                        label="Toggle Face Mesh"
                        type="toggle"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('btn-diag-mesh')}
                        onActivate={() =>
                          onUpdatePreferences({ showFaceMesh: !preferences.showFaceMesh })
                        }
                        className={`h-7 border text-[10px] cursor-pointer ${
                          preferences.showFaceMesh
                            ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                            : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                        }`}
                      >
                        Mesh
                      </AirButton>
                      <AirButton
                        registry={registry}
                        id="btn-diag-axes"
                        label="Toggle Head Axes"
                        type="toggle"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('btn-diag-axes')}
                        onActivate={() =>
                          onUpdatePreferences({ showHeadAxes: !preferences.showHeadAxes })
                        }
                        className={`h-7 border text-[10px] cursor-pointer ${
                          preferences.showHeadAxes
                            ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                            : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                        }`}
                      >
                        Head Axis
                      </AirButton>
                      <AirButton
                        registry={registry}
                        id="btn-diag-lowlight"
                        label="Toggle Low-Light Boost"
                        type="toggle"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('btn-diag-lowlight')}
                        onActivate={() =>
                          onUpdatePreferences({
                            lowLightCompensation: !preferences.lowLightCompensation,
                          })
                        }
                        className={`h-7 border text-[10px] cursor-pointer ${
                          preferences.lowLightCompensation
                            ? 'border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256]'
                            : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                        }`}
                      >
                        Low-Light
                      </AirButton>
                    </div>
                  </div>
                </>
              )}
            </PanelFrame>
          );
        }

        if (panel.kind === 'controls') {
          return (
            <PanelFrame
              key={panel.id}
              registry={registry}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              hoveredTargetId={hoveredTargetId}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
              {(scrollId) => (
                <>
                  {/* 5 Hands-Free Sub-View Tabs */}
                  <div className="grid grid-cols-5 gap-0.5 bg-[#171715] p-1 border border-[rgba(241,237,228,0.08)]">
                    {DECK_TABS.map((t) => {
                      const id = `tab-deck-${t.id}`;
                      return (
                        <AirButton
                          key={t.id}
                          registry={registry}
                          id={id}
                          label={`${t.label} tab`}
                          type="tab"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered(id)}
                          onActivate={() => onSetDeckTab(t.id)}
                          className={`h-7 text-[10px] font-medium cursor-pointer transition-colors ${
                            deckTab === t.id
                              ? 'bg-[#2C2A25] text-[#F1EDE4]'
                              : 'text-[#8B927E] hover:text-[#D9D3C7]'
                          }`}
                        >
                          {t.label}
                        </AirButton>
                      );
                    })}
                  </div>

                  {deckTab === 'targets' ? (
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between text-[11px] text-[#8B927E] mb-1.5">
                          <span className="inline-flex items-center gap-1.5">
                            <Compass className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                            Pointer input source
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {(['auto', 'hand', 'head', 'gaze'] as const).map((mode) => {
                            const active = preferences.pointerMode === mode;
                            const id = `ptr-mode-${mode}`;
                            return (
                              <AirButton
                                key={mode}
                                registry={registry}
                                id={id}
                                label={`Pointer ${mode}`}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered(id)}
                                onActivate={() =>
                                  onUpdatePreferences({
                                    pointerMode: mode,
                                    ...(mode === 'gaze' ? { enableGazeTracking: true } : {}),
                                  })
                                }
                                className={`h-8 border text-[10.5px] capitalize cursor-pointer transition-colors ${
                                  active
                                    ? 'border-[#D8794D] bg-[#D8794D]/18 text-[#F1EDE4]'
                                    : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                }`}
                              >
                                {mode === 'hand' ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Hand className="w-3 h-3" aria-hidden="true" />
                                    Hand
                                  </span>
                                ) : mode === 'gaze' ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Eye className="w-3 h-3" aria-hidden="true" />
                                    Gaze
                                  </span>
                                ) : (
                                  mode
                                )}
                              </AirButton>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <AirButton
                          registry={registry}
                          id="btn-precision-toggle"
                          label="Precision mode"
                          type="toggle"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered('btn-precision-toggle')}
                          onActivate={() =>
                            onUpdatePreferences({ precisionMode: !preferences.precisionMode })
                          }
                          className={`h-8 px-2 border flex items-center justify-between text-[10.5px] cursor-pointer ${
                            preferences.precisionMode
                              ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                          }`}
                        >
                          <span>Precision</span>
                          <span className="font-mono">{preferences.precisionMode ? 'ON' : 'OFF'}</span>
                        </AirButton>

                        <AirButton
                          registry={registry}
                          id="btn-dwell-toggle"
                          label="Dwell click"
                          type="toggle"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered('btn-dwell-toggle')}
                          onActivate={() =>
                            onUpdatePreferences({
                              enableDwellSelect: !preferences.enableDwellSelect,
                            })
                          }
                          className={`h-8 px-2 border flex items-center justify-between text-[10.5px] cursor-pointer ${
                            preferences.enableDwellSelect
                              ? 'border-[#C6D47B]/60 bg-[#C6D47B]/10 text-[#C6D47B]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                          }`}
                        >
                          <span>Dwell</span>
                          <span className="font-mono">
                            {preferences.enableDwellSelect ? 'ON' : 'OFF'}
                          </span>
                        </AirButton>
                      </div>

                      <div>
                        <div className="text-[11px] text-[#8B927E] mb-1.5">
                          Spatial selection targets
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(['Orbit', 'Grid', 'Focus'] as const).map((mode) => {
                            const id = `surface-${mode.toLowerCase()}`;
                            const selected = selectedSurface === mode;
                            return (
                              <AirButton
                                key={mode}
                                registry={registry}
                                id={id}
                                label={`Select ${mode}`}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered(id)}
                                onActivate={() => setSelectedSurface(mode)}
                                className={`h-8 border text-[11.5px] font-medium cursor-pointer transition-colors ${
                                  selected
                                    ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                                    : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                                }`}
                              >
                                {mode}
                              </AirButton>
                            );
                          })}
                        </div>
                      </div>

                      <AirButton
                        registry={registry}
                        id="btn-spatial-ping"
                        label="Trigger spatial pulse"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('btn-spatial-ping')}
                        onActivate={() => setPulseCount((c) => c + 1)}
                        onDoubleActivate={() => setDoublePulseCount((c) => c + 1)}
                        className="w-full h-9 px-3 border flex items-center justify-between text-[12px] font-medium cursor-pointer transition-colors border-[#D8794D]/60 bg-[#D8794D]/14 text-[#F1EDE4]"
                      >
                        <span className="inline-flex items-center gap-2">
                          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                          Click / Double-Click Target
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums">
                          1×:{pulseCount} · 2×:{doublePulseCount}
                        </span>
                      </AirButton>

                      <div className="max-h-14 overflow-hidden space-y-0.5 font-mono text-[10px] text-[#A8A398] border-t border-[rgba(241,237,228,0.08)] pt-1.5">
                        {recentInteractions.length === 0 ? (
                          <div className="text-[#787469] inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 text-[#8B927E]" aria-hidden="true" />
                            <span>Pinch or dwell any registered target…</span>
                          </div>
                        ) : (
                          recentInteractions.slice(0, 3).map((ev) => (
                            <div key={ev.id} className="flex justify-between gap-2 truncate">
                              <span className="truncate">
                                {ev.targetLabel ?? ev.targetId ?? ev.kind}
                              </span>
                              <span className="text-[#C6D47B] shrink-0">{ev.triggerMethod}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#787469] text-right">
                        Total actions: {interactionCount}
                      </div>
                    </div>
                  ) : deckTab === 'effects' ? (
                    /* Real PlayCam Effects Library inside AirSpace */
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[11px] text-[#8B927E]">
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                          Live PlayCam Effects
                        </span>
                        <AirButton
                          registry={registry}
                          id="fx-clear"
                          label="Clear Effect"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered('fx-clear')}
                          onActivate={() => onSetActiveEffect(null)}
                          className="text-[10.5px] text-[#D8794D] hover:underline cursor-pointer"
                        >
                          Turn Off
                        </AirButton>
                      </div>

                      <AirSliderControl
                        registry={registry}
                        id="slider-effect-intensity"
                        label="Effect intensity"
                        min={0.2}
                        max={2.0}
                        step={0.1}
                        value={effectIntensity}
                        unit="×"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-effect-intensity')}
                        active={activeSliderId === 'slider-effect-intensity'}
                        onChange={onSetEffectIntensity}
                        accentClass="bg-[#C6D47B]"
                      />

                      <div className="grid grid-cols-2 gap-1.5">
                        {ALL_EFFECT_MODULES.map((fx) => {
                          const active = activeEffectId === fx.id;
                          const id = `fx-card-${fx.id}`;
                          return (
                            <AirButton
                              key={fx.id}
                              registry={registry}
                              id={id}
                              label={fx.name}
                              type="effect_card"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered(id)}
                              onActivate={() => onSetActiveEffect(active ? null : fx.id)}
                              className={`p-2 border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#F1EDE4]'
                                  : 'border-[rgba(241,237,228,0.1)] bg-[#171715] text-[#D9D3C7] hover:border-[#D8794D]'
                              }`}
                            >
                              <div className="font-mono text-[10.5px] font-semibold truncate">
                                {fx.name}
                              </div>
                              <div className="text-[9.5px] text-[#8B927E] capitalize truncate">
                                {fx.category}
                              </div>
                            </AirButton>
                          );
                        })}
                      </div>
                    </div>
                  ) : deckTab === 'cursor' ? (
                    <div className="space-y-2.5 text-[11px]">
                      <div>
                        <div className="text-[#8B927E] mb-1">Preferred hand</div>
                        <div className="grid grid-cols-3 gap-1">
                          {(['auto', 'Right', 'Left'] as const).map((handOpt) => {
                            const id = `hand-opt-${handOpt}`;
                            return (
                              <AirButton
                                key={handOpt}
                                registry={registry}
                                id={id}
                                label={`Hand ${handOpt}`}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered(id)}
                                onActivate={() => onUpdatePreferences({ preferredHand: handOpt })}
                                className={`h-7 border capitalize cursor-pointer ${
                                  preferences.preferredHand === handOpt
                                    ? 'border-[#C6D47B] bg-[#C6D47B]/12 text-[#C6D47B]'
                                    : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                                }`}
                              >
                                {handOpt}
                              </AirButton>
                            );
                          })}
                        </div>
                      </div>

                      <AirSliderControl
                        registry={registry}
                        id="slider-cursor-sens"
                        label="Cursor sensitivity"
                        min={0.5}
                        max={1.8}
                        step={0.05}
                        value={preferences.handSensitivity}
                        unit="×"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-cursor-sens')}
                        active={activeSliderId === 'slider-cursor-sens'}
                        onChange={(val) => onUpdatePreferences({ handSensitivity: val })}
                      />

                      <AirSliderControl
                        registry={registry}
                        id="slider-cursor-smooth"
                        label="Filtering responsiveness"
                        min={0.1}
                        max={0.85}
                        step={0.02}
                        value={preferences.cursorSmoothing}
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-cursor-smooth')}
                        active={activeSliderId === 'slider-cursor-smooth'}
                        onChange={(val) => onUpdatePreferences({ cursorSmoothing: val })}
                      />

                      <AirSliderControl
                        registry={registry}
                        id="slider-cursor-range"
                        label="Movement reach range"
                        min={0.65}
                        max={1.35}
                        step={0.05}
                        value={preferences.movementRange}
                        unit="×"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-cursor-range')}
                        active={activeSliderId === 'slider-cursor-range'}
                        onChange={(val) => onUpdatePreferences({ movementRange: val })}
                        accentClass="bg-[#C6D47B]"
                      />

                      <AirSliderControl
                        registry={registry}
                        id="slider-cursor-deadzone"
                        label="Dead zone"
                        min={0}
                        max={0.025}
                        step={0.001}
                        value={preferences.deadZone}
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-cursor-deadzone')}
                        active={activeSliderId === 'slider-cursor-deadzone'}
                        onChange={(val) => onUpdatePreferences({ deadZone: val })}
                      />

                      <AirButton
                        registry={registry}
                        id="btn-recalibrate-cursor"
                        label="Recalibrate 5-Point Bounds"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('btn-recalibrate-cursor')}
                        onActivate={onRecalibrate}
                        className="w-full h-8 border border-[#D8794D]/60 bg-[#D8794D]/14 text-[#F1EDE4] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium hover:bg-[#D8794D]/26 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                        <span>Recalibrate 5-Point Bounds</span>
                      </AirButton>
                    </div>
                  ) : deckTab === 'gestures' ? (
                    <div className="space-y-2.5 text-[11px]">
                      <div className="bg-[#171715] p-2.5 border border-[rgba(241,237,228,0.08)] space-y-1.5 font-mono text-[10.5px] tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#F1EDE4] font-semibold truncate">
                            {gesture.label}
                          </span>
                          <span
                            className={
                              gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING'
                                ? 'text-[#C6D47B]'
                                : gesture.state === 'CANDIDATE'
                                  ? 'text-[#D8794D]'
                                  : gesture.state === 'TRACKING_LOST'
                                    ? 'text-[#D4624C]'
                                    : 'text-[#8B927E]'
                            }
                          >
                            {gesture.state}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-[#24231F] overflow-hidden">
                          <div
                            className="h-full bg-[#C6D47B] transition-all duration-75"
                            style={{ width: `${Math.round(gesture.progress * 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-[#A8A398]">
                          <span>Hand: {gesture.activeHand}</span>
                          <span>
                            Conf {Math.round(gesture.confidence * 100)}% · Hold{' '}
                            {gesture.movement.holdDurationMs}ms
                          </span>
                        </div>
                      </div>

                      <AirSliderControl
                        registry={registry}
                        id="slider-pinch-threshold"
                        label="Pinch proximity threshold"
                        min={0.2}
                        max={0.55}
                        step={0.02}
                        value={preferences.pinchThreshold}
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-pinch-threshold')}
                        active={activeSliderId === 'slider-pinch-threshold'}
                        onChange={(val) => onUpdatePreferences({ pinchThreshold: val })}
                      />

                      {mappingError ? (
                        <div
                          role="alert"
                          className="p-2 border border-[#D4624C]/60 bg-[#D4624C]/14 text-[#F1B4A6] text-[10.5px] leading-snug"
                        >
                          {mappingError}
                        </div>
                      ) : null}

                      <div className="space-y-1.5 border-t border-[rgba(241,237,228,0.08)] pt-2">
                        <div className="flex items-center justify-between text-[10.5px] text-[#8B927E]">
                          <span>Gesture mappings</span>
                          <button
                            type="button"
                            onClick={() => {
                              setMappingError(null);
                              onResetGestureMappings();
                            }}
                            className="text-[#D8794D] hover:underline cursor-pointer"
                          >
                            Reset defaults
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {CUSTOMIZABLE_GESTURES.map((gName) => {
                            const assignedAction = preferences.gestureMappings[gName];
                            return (
                              <label
                                key={gName}
                                className="flex items-center justify-between gap-2 bg-[#171715] px-2 py-1.5 border border-[rgba(241,237,228,0.07)]"
                              >
                                <span className="text-[10.5px] text-[#D9D3C7] truncate">
                                  {GESTURE_LABELS[gName]}
                                </span>
                                <select
                                  aria-label={`Action for ${GESTURE_LABELS[gName]}`}
                                  value={assignedAction}
                                  onChange={(e) => {
                                    const res = onUpdateGestureMapping(
                                      gName,
                                      e.target.value as AirGestureActionId,
                                    );
                                    if (!res.ok) {
                                      setMappingError(res.reason ?? 'Invalid gesture mapping.');
                                    } else {
                                      setMappingError(null);
                                    }
                                  }}
                                  className="max-w-[140px] h-6 px-1.5 bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[10px] text-[#F1EDE4]"
                                >
                                  {ALL_ACTION_OPTIONS.map((act) => (
                                    <option key={act} value={act}>
                                      {GESTURE_ACTION_LABELS[act]}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Settings Tab: Input Mode, Head Navigation, Scroll Speed, Safety Controls */
                    <div className="space-y-2.5 text-[11px]">
                      <AirButton
                        registry={registry}
                        id="set-head-nav"
                        label="Head-based navigation"
                        type="toggle"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('set-head-nav')}
                        onActivate={() =>
                          onUpdatePreferences({
                            enableHeadNavigation: !preferences.enableHeadNavigation,
                          })
                        }
                        className={`w-full h-8 px-2.5 border flex items-center justify-between cursor-pointer ${
                          preferences.enableHeadNavigation
                            ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                            : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                        }`}
                      >
                        <span>Head-Based Navigation</span>
                        <span className="font-mono">
                          {preferences.enableHeadNavigation ? 'ON' : 'OFF'}
                        </span>
                      </AirButton>

                      <AirSliderControl
                        registry={registry}
                        id="slider-scroll-sens"
                        label="Two-finger scroll speed"
                        min={0.4}
                        max={2.2}
                        step={0.1}
                        value={preferences.scrollSensitivity}
                        unit="×"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('slider-scroll-sens')}
                        active={activeSliderId === 'slider-scroll-sens'}
                        onChange={(val) => onUpdatePreferences({ scrollSensitivity: val })}
                      />

                      <div className="pt-1.5 border-t border-[rgba(241,237,228,0.08)] space-y-1.5">
                        <AirButton
                          registry={registry}
                          id="set-reset-layout-confirm"
                          label="Reset Layout"
                          type="destructive_button"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          destructive
                          destructiveDescription="Moves all floating panels back to their default positions."
                          hovered={isHovered('set-reset-layout-confirm')}
                          onActivate={onResetLayout}
                          className="w-full h-8 border border-[#D8A256]/55 bg-[#171715] text-[#D8A256] text-[11px] cursor-pointer"
                        >
                          Reset Panel Layout
                        </AirButton>

                        <AirButton
                          registry={registry}
                          id="set-clear-calibration"
                          label="Clear Calibration"
                          type="destructive_button"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          destructive
                          destructiveDescription="Deletes your saved 5-point calibration bounds and restarts calibration."
                          hovered={isHovered('set-clear-calibration')}
                          onActivate={onClearCalibration}
                          className="w-full h-8 border border-[#D4624C]/55 bg-[#D4624C]/12 text-[#F1B4A6] text-[11px] cursor-pointer"
                        >
                          Clear Calibration Bounds
                        </AirButton>
                      </div>
                    </div>
                  )}
                </>
              )}
            </PanelFrame>
          );
        }

        // Navigation & Session panel
        return (
          <PanelFrame
            key={panel.id}
            registry={registry}
            panel={panel}
            isDragging={draggingPanelId === panel.id}
            hoveredTargetId={hoveredTargetId}
            onFocus={() => onFocusPanel(panel.id)}
            onMinimize={() => onToggleMinimizePanel(panel.id)}
          >
            {(scrollId) => (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <AirButton
                    registry={registry}
                    id="btn-open-effects"
                    label="Open Effects"
                    panelId={panel.id}
                    panelZIndex={panel.zIndex}
                    scrollContainerId={scrollId}
                    hovered={isHovered('btn-open-effects')}
                    onActivate={() => onSetDeckTab('effects')}
                    className="h-8 border border-[#D8794D]/55 bg-[#D8794D]/14 text-[#F1EDE4] text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-[#D8794D]" aria-hidden="true" />
                    Effects
                  </AirButton>

                  <AirButton
                    registry={registry}
                    id="btn-nav-back-panel"
                    label="Previous Section"
                    panelId={panel.id}
                    panelZIndex={panel.zIndex}
                    scrollContainerId={scrollId}
                    disabled={tabHistory.length === 0}
                    hovered={isHovered('btn-nav-back-panel')}
                    onActivate={onNavigateBackTab}
                    className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" aria-hidden="true" />
                    Back
                  </AirButton>
                </div>

                <AirButton
                  registry={registry}
                  id="btn-reset-layout"
                  label="Reset panel layout"
                  panelId={panel.id}
                  panelZIndex={panel.zIndex}
                  scrollContainerId={scrollId}
                  hovered={isHovered('btn-reset-layout')}
                  onActivate={onResetLayout}
                  className="w-full h-8 px-3 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11.5px] inline-flex items-center justify-between hover:border-[#D8794D] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <LayoutGrid className="w-3.5 h-3.5 text-[#8B927E]" aria-hidden="true" />
                    Reset Workspace Layout
                  </span>
                </AirButton>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <AirButton
                    registry={registry}
                    id="link-studio"
                    label="Open Studio"
                    type="link"
                    panelId={panel.id}
                    panelZIndex={panel.zIndex}
                    scrollContainerId={scrollId}
                    hovered={isHovered('link-studio')}
                    onActivate={() => navigate(ROUTES.studio)}
                    className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[11.5px] text-[#F1EDE4] inline-flex items-center justify-center hover:border-[#D8794D] cursor-pointer"
                  >
                    Open Studio
                  </AirButton>
                  <AirButton
                    registry={registry}
                    id="link-home"
                    label="Exit to Home"
                    type="link"
                    panelId={panel.id}
                    panelZIndex={panel.zIndex}
                    scrollContainerId={scrollId}
                    hovered={isHovered('link-home')}
                    onActivate={() => navigate(ROUTES.landing)}
                    className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[11.5px] text-[#A8A398] inline-flex items-center justify-center hover:text-[#F1EDE4] hover:border-[#D8794D] cursor-pointer"
                  >
                    Home
                  </AirButton>
                </div>

                <AirButton
                  registry={registry}
                  id="btn-recalibrate-nav"
                  label="Recalibrate"
                  panelId={panel.id}
                  panelZIndex={panel.zIndex}
                  scrollContainerId={scrollId}
                  hovered={isHovered('btn-recalibrate-nav')}
                  onActivate={onRecalibrate}
                  className="w-full h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1.5 hover:border-[#D8794D] cursor-pointer"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                  <span>Recalibrate</span>
                </AirButton>
              </div>
            )}
          </PanelFrame>
        );
      })}
    </div>
  );
}
