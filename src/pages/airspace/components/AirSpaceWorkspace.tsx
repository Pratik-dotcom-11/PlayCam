import {
  Activity,
  ArrowLeft,
  Box,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  GripHorizontal,
  Hand,
  LayoutGrid,
  Lock,
  Menu,
  Minus,
  MousePointer2,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CAMERA_RESOLUTION_PRESETS,
  GESTURE_ACTION_LABELS,
  GESTURE_INSTRUCTIONS,
  GESTURE_LABELS,
  OPERATING_MODE_PROFILES,
  type AirCameraResolutionPreset,
  type AirCanvasObject,
  type AirCanvasObjectKind,
  type AirCursorAppearance,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirHandLandmarkFrame,
  type AirInteractionRegistry,
  type AirOperatingMode,
  type AirSpaceController,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirTutorialStepId,
  type AirWorkspacePanel,
  type AirWorkspaceSection,
} from '../../../airspace';
import { ROUTES } from '../../../core/config/app';
import { ALL_EFFECT_MODULES } from '../../../effects';
import { AirCreativeCanvas3D } from './AirCreativeCanvas3D';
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
  readonly onSetOperatingMode: (mode: AirOperatingMode) => { readonly ok: boolean; readonly reason?: string };
  readonly onResetAllSettings: () => void;
  readonly onOpenTutorial: () => void;
  readonly onRelearnGesture: (stepId: AirTutorialStepId) => void;
  readonly onSetActiveSection: (section: AirWorkspaceSection) => void;
  readonly onNavigateBackSection: () => void;
  readonly onSetDeckTab: (tab: AirDeckTab) => void;
  readonly onNavigateBackTab: () => void;
  readonly onSetNavMenuOpen: (open: boolean) => void;
  readonly onToggleNavMenu: () => void;
  readonly onSetActiveEffect: (effectId: string | null) => void;
  readonly onSetEffectParameter: (
    effectId: string,
    key: string,
    value: number | boolean | string,
  ) => void;
  readonly onResetActiveEffect: () => void;
  readonly onSetEffectIntensity: (intensity: number) => void;
  readonly onAddCanvasObject: (kind: AirCanvasObjectKind) => void;
  readonly onSelectCanvasObject: (id: string | null) => void;
  readonly onUpdateCanvasObject: (
    id: string,
    patch: Partial<Pick<AirCanvasObject, 'color' | 'position' | 'rotation' | 'scale'>>,
  ) => void;
  readonly onDeleteCanvasObject: (id: string) => void;
  readonly onToggleCanvasParticles: () => void;
  readonly onEmitCanvasTrailBurst: () => void;
  readonly onClearCanvasObjects: () => void;
  readonly onMediaTogglePlay: () => void;
  readonly onMediaPrev: () => void;
  readonly onMediaNext: () => void;
  readonly onMediaSelectTrack: (index: number) => void;
  readonly onMediaSetVolume: (volume: number) => void;
  readonly onMediaSeek: (seconds: number) => void;
  readonly onAcceptConfirmation: () => void;
  readonly onCancelConfirmation: () => void;
  readonly onUpdateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly onResetGestureMappings: () => void;
  readonly onFocusPanel: (panelId: string) => void;
  readonly onSelectPanel: (panelId: string) => void;
  readonly onResizePanel: (panelId: string, width: number, height: number) => void;
  readonly onSetPanelVisible: (panelId: string, visible: boolean) => void;
  readonly onToggleLockPanel: (panelId: string) => void;
  readonly onRestoreAllPanels: () => void;
  readonly onToggleMinimizePanel: (panelId: string) => void;
  readonly onResetLayout: () => void;
  readonly onRecalibrateNeutralHead: () => { readonly ok: boolean; readonly reason?: string };
}

const SECTIONS: readonly {
  readonly id: AirWorkspaceSection;
  readonly label: string;
  readonly shortLabel: string;
}[] = [
  { id: 'command', label: 'Command Center', shortLabel: 'Command' },
  { id: 'canvas', label: 'Creative Canvas', shortLabel: 'Canvas' },
  { id: 'media', label: 'Media Control', shortLabel: 'Media' },
  { id: 'effects', label: 'PlayCam Effects', shortLabel: 'Effects' },
  { id: 'settings', label: 'AirSpace Settings', shortLabel: 'Settings' },
];

const CANVAS_OBJECT_KINDS: readonly {
  readonly kind: AirCanvasObjectKind;
  readonly label: string;
}[] = [
  { kind: 'orbital', label: 'Orbital' },
  { kind: 'monolith', label: 'Monolith' },
  { kind: 'prism', label: 'Prism' },
  { kind: 'beacon', label: 'Beacon' },
  { kind: 'helix', label: 'Helix' },
];

const CANVAS_SWATCHES = [
  { hex: '#D8794D', label: 'Terracotta' },
  { hex: '#C6D47B', label: 'Chartreuse' },
  { hex: '#F1EDE4', label: 'Ivory' },
  { hex: '#8B927E', label: 'Sage' },
  { hex: '#D8A256', label: 'Amber' },
  { hex: '#24231F', label: 'Graphite' },
] as const;

const EFFECT_CATEGORIES = ['all', 'tracking', 'visual', 'face', 'gesture', 'creative'] as const;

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
  'cycle_mode',
  'pause_toggle',
];

const OPERATING_MODES: readonly AirOperatingMode[] = ['precision', 'navigation', 'creative'];

type SettingsCategoryTab = 'cursor' | 'gestures' | 'head' | 'camera' | 'visual' | 'help';
const SETTINGS_TABS: readonly { readonly id: SettingsCategoryTab; readonly label: string }[] = [
  { id: 'cursor', label: 'Cursor' },
  { id: 'gestures', label: 'Gestures' },
  { id: 'head', label: 'Head' },
  { id: 'camera', label: 'Camera' },
  { id: 'visual', label: 'Visual' },
  { id: 'help', label: 'Help' },
];

const RESOLUTION_PRESETS = [
  { label: '640×480', width: 640, height: 480 },
  { label: '1280×720', width: 1280, height: 720 },
  { label: '1920×1080', width: 1920, height: 1080 },
] as const;

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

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

function SectionIcon({ section }: { readonly section: AirWorkspaceSection }) {
  switch (section) {
    case 'command':
      return <Compass className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'canvas':
      return <Box className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'media':
      return <Music2 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'effects':
      return <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'settings':
      return <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />;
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
  readonly type?:
    | 'button'
    | 'tab'
    | 'menu_item'
    | 'toggle'
    | 'link'
    | 'effect_card'
    | 'destructive_button';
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
        <span className="truncate pr-2">{label}</span>
        <span className={active ? 'text-[#C6D47B]' : 'text-[#F1EDE4]'}>
          {value.toFixed(step < 0.1 ? 2 : step < 1 ? 1 : 0)}
          {unit}
          {active ? ' · ADJ' : ''}
        </span>
      </div>
      <div
        ref={trackRef}
        className={`relative h-5 flex items-center cursor-pointer ${
          hovered || active ? 'ring-1 ring-[#C6D47B]' : ''
        }`}
      >
        <div className="w-full h-1.5 bg-[#171715] border border-[rgba(241,237,228,0.12)] overflow-hidden">
          <div
            className={`h-full transition-[width] duration-75 ${
              active ? 'bg-[#C6D47B]' : accentClass
            }`}
            style={{ width: `${pct}%` }}
          />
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
  onToggleLock,
  onHide,
  onResize,
  titleOverride,
  subtitleOverride,
  children,
}: {
  readonly registry: AirInteractionRegistry;
  readonly panel: AirWorkspacePanel;
  readonly isDragging: boolean;
  readonly hoveredTargetId: string | null;
  readonly onFocus: () => void;
  readonly onMinimize: () => void;
  readonly onToggleLock: () => void;
  readonly onHide: () => void;
  readonly onResize: (width: number, height: number) => void;
  readonly titleOverride?: string;
  readonly subtitleOverride?: string;
  readonly children: (scrollContainerId: string) => ReactNode;
}) {
  const resizeStartRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const displayTitle = titleOverride ?? panel.title;
  const accentBorder = panel.locked
    ? 'border-[#D8A256]/55'
    : panel.focused || panel.selected
      ? 'border-[#D8794D]/65'
      : 'border-[rgba(241,237,228,0.13)]';

  const scrollId = `scroll-${panel.id}`;
  const scrollRef = useRegisterAirScrollContainer(registry, scrollId);

  const dragHandleRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `drag-${panel.id}`,
    label: `Move ${displayTitle}`,
    type: 'panel_handle',
    priority: 2,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    enabled: !panel.locked,
    onActivate: onFocus,
  });

  const lockRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `lock-${panel.id}`,
    label: panel.locked ? `Unlock ${displayTitle}` : `Lock ${displayTitle}`,
    type: 'toggle',
    priority: 3,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    onActivate: onToggleLock,
  });

  const minRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `min-${panel.id}`,
    label: `Minimize ${displayTitle}`,
    type: 'button',
    priority: 3,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    onActivate: onMinimize,
  });

  const closeRef = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id: `hide-${panel.id}`,
    label: `Hide ${displayTitle}`,
    type: 'button',
    priority: 3,
    panelId: panel.id,
    panelZIndex: panel.zIndex,
    onActivate: onHide,
  });

  const startPointerResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (panel.locked) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      w: panel.bounds.width,
      h: panel.bounds.height,
    };
  };

  const movePointerResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = resizeStartRef.current;
    if (!start || panel.locked) return;
    onResize(start.w + (e.clientX - start.x), start.h + (e.clientY - start.y));
  };

  const endPointerResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!resizeStartRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resizeStartRef.current = null;
  };

  if (!panel.visible) return null;

  return (
    <section
      data-air-panel-id={panel.id}
      onMouseDown={onFocus}
      style={{
        left: `${panel.bounds.x}px`,
        top: `${panel.bounds.y}px`,
        width: `${panel.bounds.width}px`,
        maxHeight: panel.minimized ? undefined : `${panel.bounds.height}px`,
        zIndex: panel.zIndex,
      }}
      aria-label={displayTitle}
      className={`max-md:!static max-md:!w-full max-md:!max-h-none md:absolute bg-[#201F1B]/95 border ${accentBorder} shadow-[0_22px_56px_rgba(0,0,0,0.62)] flex flex-col transition-colors ${
        isDragging ? 'ring-1 ring-[#C6D47B]' : ''
      }`}
    >
      {/* Draggable Titlebar */}
      <div className="h-9 px-3 border-b border-[rgba(241,237,228,0.09)] bg-[#171715]/95 flex items-center justify-between gap-1.5 shrink-0">
        <button
          ref={dragHandleRef}
          type="button"
          onClick={onFocus}
          title={
            panel.locked
              ? 'Panel locked — unlock to move or resize'
              : 'Pinch & hold (or drag) to move panel'
          }
          className={`flex-1 min-w-0 flex items-center gap-2 text-left ${
            panel.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
          } ${hoveredTargetId === `drag-${panel.id}` ? 'text-[#C6D47B]' : ''}`}
        >
          <GripHorizontal
            className={`w-3.5 h-3.5 shrink-0 ${panel.locked ? 'text-[#D8A256]' : 'text-[#8B927E]'}`}
            aria-hidden="true"
          />
          <span className="font-display text-[12px] font-medium text-[#F1EDE4] truncate">
            {displayTitle}
          </span>
          {subtitleOverride ? (
            <span className="hidden sm:inline font-mono text-[9.5px] text-[#787469] truncate">
              · {subtitleOverride}
            </span>
          ) : null}
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            ref={lockRef}
            type="button"
            onClick={onToggleLock}
            aria-label={panel.locked ? `Unlock ${displayTitle}` : `Lock ${displayTitle}`}
            title={panel.locked ? 'Unlock panel' : 'Lock panel position & size'}
            className={`w-6 h-6 inline-flex items-center justify-center transition-colors cursor-pointer ${
              panel.locked
                ? 'text-[#D8A256] bg-[#D8A256]/12'
                : 'text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25]'
            } ${hoveredTargetId === `lock-${panel.id}` ? 'ring-1 ring-[#C6D47B]' : ''}`}
          >
            {panel.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
          </button>
          <button
            ref={minRef}
            type="button"
            onClick={onMinimize}
            aria-label={`Minimize ${displayTitle}`}
            title={panel.minimized ? 'Expand panel' : 'Minimize panel'}
            className={`w-6 h-6 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors cursor-pointer ${
              hoveredTargetId === `min-${panel.id}` ? 'ring-1 ring-[#C6D47B]' : ''
            }`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            ref={closeRef}
            type="button"
            onClick={onHide}
            aria-label={`Hide ${displayTitle}`}
            title="Hide panel (restore from header)"
            className={`w-6 h-6 inline-flex items-center justify-center text-[#8B927E] hover:text-[#D4624C] hover:bg-[#2C2A25] transition-colors cursor-pointer ${
              hoveredTargetId === `hide-${panel.id}` ? 'ring-1 ring-[#C6D47B]' : ''
            }`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!panel.minimized ? (
        <div className="relative flex-1 min-h-0 flex flex-col">
          <div
            ref={scrollRef}
            data-air-scroll-id={scrollId}
            className="flex-1 min-h-0 p-3.5 text-[12px] text-[#D9D3C7] space-y-2.5 overflow-y-auto"
          >
            {children(scrollId)}
          </div>

          {!panel.locked ? (
            <button
              type="button"
              aria-label={`Resize ${displayTitle}`}
              title="Drag to resize panel (or use two hands apart/together)"
              onPointerDown={startPointerResize}
              onPointerMove={movePointerResize}
              onPointerUp={endPointerResize}
              onPointerCancel={endPointerResize}
              className="hidden md:flex absolute bottom-0 right-0 w-4 h-4 items-end justify-end p-0.5 text-[#8B927E]/65 hover:text-[#C6D47B] cursor-nwse-resize"
            >
              <span className="block w-2 h-2 border-r border-b border-current" />
            </button>
          ) : null}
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

function StatusRow({
  label,
  value,
  active,
}: {
  readonly label: string;
  readonly value: string;
  readonly active: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-[rgba(241,237,228,0.06)] last:border-b-0 font-mono text-[10.5px] tabular-nums">
      <span className="text-[#8B927E]">{label}</span>
      <span className={active ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>{value}</span>
    </div>
  );
}

export function AirSpaceWorkspace({
  controller,
  snapshot,
  onStopCamera,
  onEmergencyPause,
  onResume,
  onRecalibrate,
  onClearCalibration,
  onSwitchDevice,
  onChangeResolution,
  onUpdatePreferences,
  onSetActiveSection,
  onNavigateBackSection,
  onSetNavMenuOpen,
  onToggleNavMenu,
  onSetActiveEffect,
  onSetEffectParameter,
  onResetActiveEffect,
  onSetEffectIntensity,
  onAddCanvasObject,
  onSelectCanvasObject,
  onUpdateCanvasObject,
  onDeleteCanvasObject,
  onToggleCanvasParticles,
  onEmitCanvasTrailBurst,
  onClearCanvasObjects,
  onMediaTogglePlay,
  onMediaPrev,
  onMediaNext,
  onMediaSelectTrack,
  onMediaSetVolume,
  onMediaSeek,
  onAcceptConfirmation,
  onCancelConfirmation,
  onUpdateGestureMapping,
  onResetGestureMappings,
  onFocusPanel,
  onResizePanel,
  onSetPanelVisible,
  onToggleLockPanel,
  onRestoreAllPanels,
  onToggleMinimizePanel,
  onResetLayout,
  onRecalibrateNeutralHead,
  onSetOperatingMode,
  onResetAllSettings,
  onOpenTutorial,
  onRelearnGesture,
}: AirSpaceWorkspaceProps) {
  const navigate = useNavigate();
  const registry = controller.interactionRegistry;

  const [effectCategory, setEffectCategory] =
    useState<(typeof EFFECT_CATEGORIES)[number]>('all');
  const [mappingError, setMappingError] = useState<string | null>(null);
  const [showGestureMap, setShowGestureMap] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsCategoryTab>('cursor');

  const {
    lifecycle,
    camera,
    tracking,
    headPose,
    headNavState,
    facialSignals,
    twoHandSession,
    gaze,
    hands,
    faces,
    gesture,
    cursor,
    calibration,
    panels,
    preferences,
    activeSection,
    sectionHistory,
    navMenuOpen,
    pendingConfirmation,
    activeEffectId,
    activeEffectParams,
    effectIntensity,
    canvasState,
    mediaState,
    interactionMode,
    activePriority,
    hoveredTargetId,
    draggingPanelId,
    activeSliderId,
    scrollState,
    registeredTargetCount,
  } = snapshot;

  const badge = getLifecycleLabel(lifecycle);
  const isPaused = lifecycle === 'paused';
  const interactionsLocked = lifecycle !== 'active' || preferences.interactionLocked;
  const currentRes = `${camera.width}×${camera.height}`;
  const isHovered = (id: string) => hoveredTargetId === id;
  const hiddenPanelsCount = panels.filter((p) => !p.visible).length;

  const activeSectionMeta = SECTIONS.find((s) => s.id === activeSection) ?? SECTIONS[0];
  const selectedCanvasObj =
    canvasState.objects.find((o) => o.id === canvasState.selectedObjectId) ?? null;
  const currentTrack =
    mediaState.tracks[mediaState.currentTrackIndex] ?? mediaState.tracks[0];
  const activeEffectMod = activeEffectId
    ? controller.effectManager.registry.get(activeEffectId) ?? null
    : null;

  const filteredEffects = useMemo(() => {
    if (effectCategory === 'all') return ALL_EFFECT_MODULES;
    return ALL_EFFECT_MODULES.filter((m) => m.category === effectCategory);
  }, [effectCategory]);

  return (
    <div className="relative z-20 h-[100dvh] w-full overflow-hidden flex flex-col">
      {/* Slim Top Spatial Header */}
      <header className="relative z-40 h-12 px-3 sm:px-5 border-b border-[rgba(241,237,228,0.10)] bg-[#171715]/92 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            to={ROUTES.landing}
            className="font-display text-[14.5px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors whitespace-nowrap"
          >
            PlayCam
          </Link>
          <span className="text-[rgba(241,237,228,0.18)]" aria-hidden="true">
            /
          </span>
          <span className="font-display text-[12.5px] font-medium text-[#D8794D] whitespace-nowrap">
            AirSpace
          </span>
          <span className="hidden md:inline text-[rgba(241,237,228,0.18)]" aria-hidden="true">
            /
          </span>
          <span className="hidden md:inline text-[12px] text-[#F1EDE4] truncate">
            {activeSectionMeta.label}
          </span>

          <span
            className={`px-2 py-0.5 border font-mono text-[10px] tracking-wider whitespace-nowrap ${badge.colorClass}`}
          >
            {badge.label}
          </span>

          <span className="hidden xl:inline font-mono text-[10px] tabular-nums text-[#8B927E] whitespace-nowrap">
            {interactionMode.toUpperCase()} · P{activePriority} · {registeredTargetCount} targets
            {scrollState.active ? ` · SCROLL ${scrollState.direction.toUpperCase()}` : ''}
          </span>
        </div>

        {/* Visible Operating Mode Switcher (Precision / Navigation / Creative) */}
        <div
          role="group"
          aria-label="Interaction Mode"
          className="hidden md:flex items-center border border-[rgba(241,237,228,0.14)] bg-[#1D1C19] p-0.5 shrink-0"
        >
          {OPERATING_MODES.map((mode) => {
            const profile = OPERATING_MODE_PROFILES[mode];
            const active = preferences.operatingMode === mode;
            const id = `hdr-mode-${mode}`;
            return (
              <AirButton
                key={mode}
                registry={registry}
                id={id}
                label={profile.label}
                type="tab"
                panelZIndex={45}
                hovered={isHovered(id)}
                onActivate={() => onSetOperatingMode(mode)}
                className={`h-7 px-2.5 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D8794D] text-[#171715]'
                    : 'text-[#A8A398] hover:text-[#F1EDE4]'
                }`}
                title={`${profile.label}: ${profile.purpose}`}
              >
                {profile.shortLabel}
              </AirButton>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tracking.lowLightWarning ? (
            <span className="hidden md:inline-flex items-center gap-1 px-2 h-7 border border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256] font-mono text-[10px]">
              <Sun className="w-3 h-3" aria-hidden="true" />
              Low Light
            </span>
          ) : null}

          {hiddenPanelsCount > 0 ? (
            <AirButton
              registry={registry}
              id="btn-restore-panels"
              label="Restore Panels"
              panelZIndex={45}
              hovered={isHovered('btn-restore-panels')}
              onActivate={onRestoreAllPanels}
              className="px-2.5 h-8 inline-flex items-center gap-1.5 border border-[#C6D47B]/45 bg-[#C6D47B]/10 text-[#C6D47B] text-[11px] font-medium cursor-pointer whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Restore ({hiddenPanelsCount})</span>
            </AirButton>
          ) : null}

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
                ? 'border-[#C6D47B]/55 bg-[#C6D47B]/12 text-[#C6D47B]'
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
            className={`px-2 h-8 inline-flex items-center justify-center border text-[11px] transition-colors cursor-pointer ${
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
            <span className="hidden lg:inline">Menu</span>
          </AirButton>

          <button
            type="button"
            onClick={isPaused ? onResume : onEmergencyPause}
            className="px-2.5 h-8 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] text-[11.5px] font-medium hover:border-[#D8794D] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-[#C6D47B]" aria-hidden="true" />
                <span className="hidden sm:inline">Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#D8A256]" aria-hidden="true" />
                <span className="hidden sm:inline">Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStopCamera}
            className="px-2.5 sm:px-3 h-8 inline-flex items-center gap-1.5 border border-[#D4624C]/60 bg-[#D4624C]/16 text-[#F1B4A6] text-[11.5px] font-medium hover:bg-[#D4624C]/28 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Stop Camera</span>
          </button>

          <Link
            to={ROUTES.studio}
            className="hidden sm:inline-flex items-center gap-1 px-2 h-8 text-[11.5px] text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#24231F] transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Studio</span>
          </Link>
        </div>
      </header>

      {/* Central Interactive 3D Stage (Mounted spaciously for Creative Canvas) */}
      {activeSection === 'canvas' ? (
        <div className="fixed inset-x-0 top-12 bottom-16 z-10 pointer-events-auto">
          <AirCreativeCanvas3D
            canvasState={canvasState}
            cursor={cursor}
            handsFreeActive={preferences.inputMode === 'hands_free' && lifecycle === 'active'}
            onSelectObject={onSelectCanvasObject}
            onUpdateObject={onUpdateCanvasObject}
          />
        </div>
      ) : null}

      {/* Safety Banner */}
      {interactionsLocked ? (
        <div
          role="status"
          className="relative z-30 mx-auto mt-3 w-fit max-w-[92%] px-4 py-1.5 bg-[#171715]/95 border border-[#D8A256]/55 text-[12px] text-[#F1EDE4] flex items-center gap-3"
        >
          <span>
            {preferences.interactionLocked
              ? 'Interaction Lock enabled — hands-free clicks suspended.'
              : isPaused
                ? 'AirSpace is paused (Esc to resume). Spatial interactions suspended.'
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

      {/* Subtle Gesture Feedback + Live Head Nav / Two-Hand Mode Indicators */}
      <div className="pointer-events-none fixed top-14 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5">
        {twoHandSession.active ? (
          <div className="px-3 py-1 bg-[#171715]/95 border border-[#C6D47B]/65 font-mono text-[10.5px] text-[#C6D47B] flex items-center gap-2 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
            <span className="uppercase tracking-wider font-semibold">
              {twoHandSession.mode === 'rotate'
                ? 'Two-Hand Rotate'
                : twoHandSession.mode === 'translate'
                  ? 'Two-Hand Move'
                  : 'Two-Hand Scale'}
            </span>
            <span className="text-[#F1EDE4]">
              {twoHandSession.mode === 'rotate'
                ? `${twoHandSession.rotationDeltaDeg}°`
                : twoHandSession.mode === 'scale'
                  ? `${twoHandSession.scaleRatio.toFixed(2)}×`
                  : twoHandSession.midpoint
                    ? `${twoHandSession.midpoint.x.toFixed(2)}, ${twoHandSession.midpoint.y.toFixed(2)}`
                    : ''}
            </span>
            <span className="text-[#8B927E]">
              {Math.round(twoHandSession.confidence * 100)}%
            </span>
          </div>
        ) : null}

        {preferences.enableHeadNavigation && headPose.available ? (
          <div className="px-3 py-1 bg-[#171715]/92 border border-[rgba(241,237,228,0.16)] font-mono text-[10px] text-[#D9D3C7] flex items-center gap-2">
            <span className={headNavState.direction === 'neutral' ? 'text-[#8B927E]' : 'text-[#D8794D]'}>
              HEAD:{' '}
              {headNavState.direction === 'left'
                ? '← LEFT'
                : headNavState.direction === 'right'
                  ? 'RIGHT →'
                  : headNavState.direction === 'tilt_up'
                    ? '↑ TILT UP'
                    : headNavState.direction === 'tilt_down'
                      ? '↓ TILT DOWN'
                      : 'NEUTRAL'}
            </span>
            <span className="text-[#787469]">
              Y:{headNavState.relativeYawDeg}° P:{headNavState.relativePitchDeg}°
            </span>
            {headNavState.latched ? (
              <span className="text-[#D8A256]">LATCHED</span>
            ) : headNavState.activationProgress > 0 ? (
              <span className="w-12 h-1 bg-[#24231F] overflow-hidden inline-block align-middle">
                <span
                  className="block h-full bg-[#C6D47B]"
                  style={{ width: `${Math.round(headNavState.activationProgress * 100)}%` }}
                />
              </span>
            ) : null}
          </div>
        ) : null}

        {snapshot.feedbackBanner ? (
          <div
            aria-live="polite"
            className="px-3.5 py-1 bg-[#171715]/92 border border-[#D8794D]/45 font-mono text-[10.5px] text-[#F1EDE4] shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
          >
            {snapshot.feedbackBanner.text}
          </div>
        ) : null}
      </div>

      {/* Quick Navigation Drawer */}
      {navMenuOpen ? (
        <div
          role="menu"
          className="fixed top-14 right-4 z-50 w-72 bg-[#1D1C19]/98 border border-[#D8794D]/55 shadow-[0_24px_64px_rgba(0,0,0,0.7)] p-3 space-y-2.5"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-[rgba(241,237,228,0.1)]">
            <span className="font-display text-[12.5px] font-medium text-[#F1EDE4]">
              Workspace Menu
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

          <div className="space-y-1">
            <span className="text-[10px] uppercase tracking-[0.14em] text-[#787469]">
              Sections
            </span>
            <div className="grid grid-cols-2 gap-1">
              {SECTIONS.map((sec) => (
                <AirButton
                  key={sec.id}
                  registry={registry}
                  id={`nav-sec-${sec.id}`}
                  label={sec.label}
                  type="menu_item"
                  panelZIndex={60}
                  priority={5}
                  hovered={isHovered(`nav-sec-${sec.id}`)}
                  onActivate={() => {
                    onSetActiveSection(sec.id);
                    onSetNavMenuOpen(false);
                  }}
                  className={`h-8 px-2 border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    activeSection === sec.id
                      ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                  }`}
                >
                  <SectionIcon section={sec.id} />
                  <span>{sec.shortLabel}</span>
                </AirButton>
              ))}
              <AirButton
                registry={registry}
                id="nav-back"
                label="Previous section"
                type="menu_item"
                panelZIndex={60}
                priority={5}
                disabled={sectionHistory.length === 0}
                hovered={isHovered('nav-back')}
                onActivate={() => {
                  onNavigateBackSection();
                  onSetNavMenuOpen(false);
                }}
                className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                Back
              </AirButton>
            </div>
          </div>

          <div className="space-y-1 pt-1.5 border-t border-[rgba(241,237,228,0.1)]">
            <span className="text-[10px] uppercase tracking-[0.14em] text-[#787469]">
              Interaction Mode
            </span>
            <div className="grid grid-cols-3 gap-1">
              {OPERATING_MODES.map((mode) => {
                const profile = OPERATING_MODE_PROFILES[mode];
                const active = preferences.operatingMode === mode;
                return (
                  <AirButton
                    key={mode}
                    registry={registry}
                    id={`nav-mode-${mode}`}
                    label={profile.label}
                    type="menu_item"
                    panelZIndex={60}
                    priority={5}
                    hovered={isHovered(`nav-mode-${mode}`)}
                    onActivate={() => {
                      onSetOperatingMode(mode);
                      onSetNavMenuOpen(false);
                    }}
                    className={`h-7 border text-[10px] font-medium cursor-pointer ${
                      active
                        ? 'border-[#D8794D] bg-[#D8794D]/18 text-[#F1EDE4]'
                        : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                    }`}
                  >
                    {profile.shortLabel}
                  </AirButton>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 pt-1.5 border-t border-[rgba(241,237,228,0.1)]">
            <button
              type="button"
              onClick={() => {
                onSetNavMenuOpen(false);
                onOpenTutorial();
              }}
              className="h-7 px-2 border border-[#C6D47B]/45 bg-[#C6D47B]/10 text-[10.5px] text-[#C6D47B] cursor-pointer"
            >
              Tutorial (T)
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({ reducedMotion: !preferences.reducedMotion })
              }
              className={`h-7 px-2 border text-[10.5px] cursor-pointer ${
                preferences.reducedMotion
                  ? 'border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256]'
                  : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
              }`}
            >
              Motion: {preferences.reducedMotion ? 'Reduced' : 'Full'}
            </button>
          </div>

          <div className="space-y-1 pt-1.5 border-t border-[rgba(241,237,228,0.1)]">
            <span className="text-[10px] uppercase tracking-[0.14em] text-[#787469]">
              Floating Panels
            </span>
            <div className="space-y-1">
              {panels.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSetPanelVisible(p.id, !p.visible)}
                  className="w-full h-7 px-2 border border-[rgba(241,237,228,0.09)] bg-[#171715] flex items-center justify-between text-[11px] text-[#D9D3C7] hover:border-[#D8794D]/50 cursor-pointer"
                >
                  <span className="truncate">{p.title}</span>
                  {p.visible ? (
                    <Eye className="w-3 h-3 text-[#C6D47B]" />
                  ) : (
                    <EyeOff className="w-3 h-3 text-[#787469]" />
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-[rgba(241,237,228,0.1)]">
            <AirButton
              registry={registry}
              id="nav-restore-all"
              label="Restore All Panels"
              type="menu_item"
              panelZIndex={60}
              priority={5}
              hovered={isHovered('nav-restore-all')}
              onActivate={() => {
                onRestoreAllPanels();
                onSetNavMenuOpen(false);
              }}
              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#F1EDE4] text-[11px] cursor-pointer"
            >
              Restore All
            </AirButton>
            <AirButton
              registry={registry}
              id="nav-reset-layout"
              label="Reset Layout"
              type="destructive_button"
              panelZIndex={60}
              priority={5}
              destructive
              destructiveDescription="Reset all floating panels back to their default positions and sizes."
              hovered={isHovered('nav-reset-layout')}
              onActivate={() => {
                onResetLayout();
                onSetNavMenuOpen(false);
              }}
              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D8A256] text-[11px] cursor-pointer"
            >
              Reset Layout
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
            Stop Camera
          </AirButton>
        </div>
      ) : null}

      {/* Confirmation Dialog */}
      {pendingConfirmation ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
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

      {/* Floating Spatial Panels Layer (Responsive flex stack below md) */}
      <div className="relative flex-1 min-h-0 max-md:p-3 max-md:pb-24 max-md:space-y-3 max-md:overflow-y-auto md:pointer-events-none">
        <div className="md:pointer-events-auto">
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
                  onToggleLock={() => onToggleLockPanel(panel.id)}
                  onHide={() => onSetPanelVisible(panel.id, false)}
                  onResize={(w, h) => onResizePanel(panel.id, w, h)}
                >
                  {(scrollId) => (
                    <>
                      {hands.length === 0 ? (
                        <div className="bg-[#171715] p-2.5 border border-[rgba(241,237,228,0.08)] font-mono text-[11px] text-[#8B927E]">
                          HANDS (0/2): Waiting for hand…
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
                          <span>HEAD ORIENTATION</span>
                          <span className={headPose.available ? 'text-[#C6D47B]' : 'text-[#787469]'}>
                            {headPose.available ? headPose.direction.toUpperCase() : 'SEARCHING'}
                          </span>
                        </div>
                        {headPose.available ? (
                          <div className="flex justify-between text-[#F1EDE4]">
                            <span>
                              Y:{headPose.orientation.yaw}° P:{headPose.orientation.pitch}°
                            </span>
                            <span className="text-[#A8A398]">
                              {Math.round((faces[0]?.confidence ?? 0) * 100)}%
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

                      <div className="flex gap-1.5">
                        <AirButton
                          registry={registry}
                          id="toggle-mirror"
                          label="Mirror preview"
                          type="toggle"
                          panelId={panel.id}
                          panelZIndex={panel.zIndex}
                          scrollContainerId={scrollId}
                          hovered={isHovered('toggle-mirror')}
                          onActivate={() =>
                            onUpdatePreferences({ mirrored: !preferences.mirrored })
                          }
                          className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer ${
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
                          className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer ${
                            preferences.showTrackingOverlay
                              ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                          }`}
                        >
                          <Activity className="w-3 h-3" aria-hidden="true" />
                          <span>Overlay</span>
                        </AirButton>
                      </div>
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
                  onToggleLock={() => onToggleLockPanel(panel.id)}
                  onHide={() => onSetPanelVisible(panel.id, false)}
                  onResize={(w, h) => onResizePanel(panel.id, w, h)}
                >
                  {() => (
                    <div className="space-y-1">
                      <StatusRow
                        label="Inference (cur / EMA)"
                        value={`${tracking.inferenceMs ?? '—'} / ${tracking.emaInferenceMs ?? '—'} ms`}
                        active={tracking.inferenceMs !== null}
                      />
                      <StatusRow
                        label="Processing / Cam FPS"
                        value={`${tracking.processingFps ?? '—'} / ${camera.fps ?? '—'}`}
                        active={tracking.processingFps !== null}
                      />
                      <StatusRow
                        label="Active Gesture"
                        value={`${gesture.label} (${gesture.state})`}
                        active={gesture.gestureName !== 'none'}
                      />
                      <StatusRow
                        label="Ambient Luma"
                        value={`${tracking.averageLuma ?? '—'}${tracking.lowLightWarning ? ' LOW' : ''}`}
                        active={!tracking.lowLightWarning}
                      />
                      <StatusRow
                        label="Active Effect"
                        value={activeEffectId ?? 'None'}
                        active={activeEffectId !== null}
                      />
                    </div>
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
                  onToggleLock={() => onToggleLockPanel(panel.id)}
                  onHide={() => onSetPanelVisible(panel.id, false)}
                  onResize={(w, h) => onResizePanel(panel.id, w, h)}
                  titleOverride={activeSectionMeta.label}
                  subtitleOverride={panel.locked ? 'LOCKED' : undefined}
                >
                  {(scrollId) => (
                    <>
                      {/* ── SECTION A: COMMAND CENTER ── */}
                      {activeSection === 'command' && (
                        <div className="space-y-3">
                          <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5">
                            <StatusRow
                              label="Camera"
                              value={camera.ready ? `${camera.width}×${camera.height}` : camera.status}
                              active={camera.ready}
                            />
                            <StatusRow
                              label="Hand Tracking"
                              value={
                                tracking.availability.handAvailable
                                  ? `${tracking.handsDetected}/2 (${Math.round(tracking.hand * 100)}%)`
                                  : 'Unavailable'
                              }
                              active={tracking.handsDetected > 0}
                            />
                            <StatusRow
                              label="Face Tracking"
                              value={
                                tracking.availability.faceAvailable
                                  ? `${tracking.facesDetected}/1 (${Math.round(tracking.face * 100)}%)`
                                  : 'Unavailable'
                              }
                              active={tracking.facesDetected > 0}
                            />
                            <StatusRow
                              label="Head Tracking"
                              value={
                                headPose.available
                                  ? `${headNavState.direction.toUpperCase()} (${headNavState.relativeYawDeg}°/${headNavState.relativePitchDeg}°)`
                                  : 'Idle'
                              }
                              active={headPose.available}
                            />
                            <StatusRow
                              label="Two-Hand Mode"
                              value={
                                twoHandSession.active
                                  ? `${twoHandSession.mode.toUpperCase()} (${twoHandSession.scaleRatio.toFixed(2)}×)`
                                  : 'Standby'
                              }
                              active={twoHandSession.active}
                            />
                            <StatusRow
                              label="Face Presence / Blink"
                              value={
                                facialSignals.facePresent
                                  ? preferences.enableFacialSignals
                                    ? facialSignals.blinkDetected
                                      ? 'Blink (Exp)'
                                      : `Present · Ap ${facialSignals.eyeAperture.toFixed(2)}`
                                    : 'Present'
                                  : 'None'
                              }
                              active={facialSignals.facePresent}
                            />
                            <StatusRow
                              label="Gaze (Approx)"
                              value={
                                preferences.enableGazeTracking
                                  ? gaze.available
                                    ? `${Math.round(gaze.confidence * 100)}%`
                                    : 'Searching'
                                  : 'Off'
                              }
                              active={preferences.enableGazeTracking && gaze.available}
                            />
                            <StatusRow
                              label="Interaction Mode"
                              value={`${interactionMode.toUpperCase()} · P${activePriority}`}
                              active={lifecycle === 'active'}
                            />
                            <StatusRow
                              label="Calibration"
                              value={
                                calibration.completed
                                  ? `Ready (${calibration.sampleCount} samples)`
                                  : 'Pending'
                              }
                              active={calibration.completed}
                            />
                          </div>

                          <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between font-mono text-[10.5px]">
                              <span className="text-[#8B927E]">GESTURE</span>
                              <span className="text-[#C6D47B]">
                                {gesture.label} · {gesture.state}
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#24231F] overflow-hidden">
                              <div
                                className="h-full bg-[#D8794D] transition-[width] duration-75"
                                style={{ width: `${Math.round(gesture.progress * 100)}%` }}
                              />
                            </div>
                            <p className="text-[10.5px] text-[#787469]">
                              Pinch = select · Hold = move · Two hands = expand/shrink · Open palm =
                              menu · Head turn = switch section.
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <AirButton
                              registry={registry}
                              id="cmd-recalibrate"
                              label="Recalibrate"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('cmd-recalibrate')}
                              onActivate={onRecalibrate}
                              className="h-8 border border-[#D8794D]/55 bg-[#D8794D]/14 text-[#F1EDE4] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Crosshair className="w-3.5 h-3.5" />
                              Recalibrate
                            </AirButton>
                            <AirButton
                              registry={registry}
                              id="cmd-open-canvas"
                              label="Open 3D Canvas"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('cmd-open-canvas')}
                              onActivate={() => onSetActiveSection('canvas')}
                              className="h-8 border border-[rgba(241,237,228,0.14)] bg-[#171715] text-[#C6D47B] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Box className="w-3.5 h-3.5" />
                              3D Canvas
                            </AirButton>
                            <AirButton
                              registry={registry}
                              id="cmd-open-effects"
                              label="PlayCam Effects"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('cmd-open-effects')}
                              onActivate={() => onSetActiveSection('effects')}
                              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Effects
                            </AirButton>
                            <AirButton
                              registry={registry}
                              id="cmd-restore-panels"
                              label="Restore Panels"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('cmd-restore-panels')}
                              onActivate={onRestoreAllPanels}
                              className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <LayoutGrid className="w-3.5 h-3.5" />
                              Restore UI
                            </AirButton>
                          </div>
                        </div>
                      )}

                      {/* ── SECTION B: CREATIVE CANVAS ── */}
                      {activeSection === 'canvas' && (
                        <div className="space-y-3">
                          <div className="space-y-1.5">
                            <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                              Add 3D Sculpture
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {CANVAS_OBJECT_KINDS.map((item) => {
                                const id = `canvas-add-${item.kind}`;
                                return (
                                  <AirButton
                                    key={item.kind}
                                    registry={registry}
                                    id={id}
                                    label={`Add ${item.label}`}
                                    panelId={panel.id}
                                    panelZIndex={panel.zIndex}
                                    scrollContainerId={scrollId}
                                    hovered={isHovered(id)}
                                    onActivate={() => onAddCanvasObject(item.kind)}
                                    className="h-7 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[10.5px] text-[#F1EDE4] hover:border-[#C6D47B] inline-flex items-center justify-center gap-1 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3 text-[#C6D47B]" />
                                    {item.label}
                                  </AirButton>
                                );
                              })}
                              <AirButton
                                registry={registry}
                                id="canvas-burst"
                                label="Particle Burst"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('canvas-burst')}
                                onActivate={onEmitCanvasTrailBurst}
                                className="h-7 border border-[#D8A256]/45 bg-[#D8A256]/10 text-[10.5px] text-[#D8A256] inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" />
                                Burst
                              </AirButton>
                            </div>
                          </div>

                          <div className="flex gap-1.5">
                            <AirButton
                              registry={registry}
                              id="canvas-trails-toggle"
                              label="Toggle Particle Trails"
                              type="toggle"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('canvas-trails-toggle')}
                              onActivate={onToggleCanvasParticles}
                              className={`flex-1 h-7 border text-[10.5px] font-medium cursor-pointer ${
                                canvasState.particleTrailsEnabled
                                  ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                  : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                              }`}
                            >
                              Trails: {canvasState.particleTrailsEnabled ? 'On' : 'Off'}
                            </AirButton>
                            <AirButton
                              registry={registry}
                              id="canvas-clear-all"
                              label="Clear Canvas"
                              type="destructive_button"
                              destructive
                              destructiveDescription="Remove all 3D objects from the Creative Canvas."
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('canvas-clear-all')}
                              onActivate={onClearCanvasObjects}
                              className="px-3 h-7 border border-[#D4624C]/45 bg-[#171715] text-[#F1B4A6] text-[10.5px] cursor-pointer"
                            >
                              Clear
                            </AirButton>
                          </div>

                          {canvasState.objects.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {canvasState.objects.map((obj) => (
                                <button
                                  key={obj.id}
                                  type="button"
                                  onClick={() => onSelectCanvasObject(obj.id)}
                                  className={`px-2 py-1 border text-[10px] font-mono inline-flex items-center gap-1.5 cursor-pointer ${
                                    obj.id === canvasState.selectedObjectId
                                      ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#F1EDE4]'
                                      : 'border-[rgba(241,237,228,0.10)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: obj.color }}
                                  />
                                  {obj.name}
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="p-3 border border-[rgba(241,237,228,0.08)] bg-[#171715] text-[11px] text-[#8B927E]">
                              Canvas is empty — add a 3D sculpture above.
                            </div>
                          )}

                          {selectedCanvasObj ? (
                            <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10.5px] text-[#C6D47B]">
                                  {selectedCanvasObj.name}
                                </span>
                                <AirButton
                                  registry={registry}
                                  id="canvas-delete-selected"
                                  label={`Delete ${selectedCanvasObj.name}`}
                                  type="destructive_button"
                                  destructive
                                  destructiveDescription={`Permanently remove "${selectedCanvasObj.name}" from the Creative Canvas?`}
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('canvas-delete-selected')}
                                  onActivate={() => onDeleteCanvasObject(selectedCanvasObj.id)}
                                  className="px-2 h-6 border border-[#D4624C]/55 bg-[#D4624C]/12 text-[#F1B4A6] text-[10px] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Delete
                                </AirButton>
                              </div>

                              <div className="grid grid-cols-6 gap-1">
                                {CANVAS_SWATCHES.map((sw) => (
                                  <button
                                    key={sw.hex}
                                    type="button"
                                    title={sw.label}
                                    onClick={() =>
                                      onUpdateCanvasObject(selectedCanvasObj.id, { color: sw.hex })
                                    }
                                    style={{ backgroundColor: sw.hex }}
                                    className={`h-6 border cursor-pointer ${
                                      selectedCanvasObj.color.toUpperCase() === sw.hex
                                        ? 'border-[#F1EDE4] ring-1 ring-[#C6D47B]'
                                        : 'border-[rgba(241,237,228,0.2)]'
                                    }`}
                                  />
                                ))}
                              </div>

                              <AirSliderControl
                                registry={registry}
                                id="canvas-scale"
                                label="Scale / Resize"
                                min={0.4}
                                max={2.2}
                                step={0.05}
                                value={selectedCanvasObj.scale}
                                unit="×"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('canvas-scale')}
                                active={activeSliderId === 'canvas-scale'}
                                onChange={(val) =>
                                  onUpdateCanvasObject(selectedCanvasObj.id, { scale: val })
                                }
                              />
                              <AirSliderControl
                                registry={registry}
                                id="canvas-pos-x"
                                label="Position X"
                                min={-3.0}
                                max={3.0}
                                step={0.1}
                                value={selectedCanvasObj.position[0]}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('canvas-pos-x')}
                                active={activeSliderId === 'canvas-pos-x'}
                                onChange={(val) =>
                                  onUpdateCanvasObject(selectedCanvasObj.id, {
                                    position: [
                                      val,
                                      selectedCanvasObj.position[1],
                                      selectedCanvasObj.position[2],
                                    ],
                                  })
                                }
                              />
                              <AirSliderControl
                                registry={registry}
                                id="canvas-pos-y"
                                label="Position Y"
                                min={-1.8}
                                max={2.0}
                                step={0.1}
                                value={selectedCanvasObj.position[1]}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('canvas-pos-y')}
                                active={activeSliderId === 'canvas-pos-y'}
                                onChange={(val) =>
                                  onUpdateCanvasObject(selectedCanvasObj.id, {
                                    position: [
                                      selectedCanvasObj.position[0],
                                      val,
                                      selectedCanvasObj.position[2],
                                    ],
                                  })
                                }
                              />
                              <AirSliderControl
                                registry={registry}
                                id="canvas-rot-y"
                                label="Rotate Yaw"
                                min={-3.14}
                                max={3.14}
                                step={0.1}
                                value={selectedCanvasObj.rotation[1]}
                                unit=" rad"
                                accentClass="bg-[#C6D47B]"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('canvas-rot-y')}
                                active={activeSliderId === 'canvas-rot-y'}
                                onChange={(val) =>
                                  onUpdateCanvasObject(selectedCanvasObj.id, {
                                    rotation: [
                                      selectedCanvasObj.rotation[0],
                                      val,
                                      selectedCanvasObj.rotation[2],
                                    ],
                                  })
                                }
                              />
                            </div>
                          ) : null}
                        </div>
                      )}

                      {/* ── SECTION C: MEDIA CONTROL (PlayCam Built-In Audio) ── */}
                      {activeSection === 'media' && (
                        <div className="space-y-3">
                          <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-3 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-display text-[14px] font-medium text-[#F1EDE4]">
                                  {currentTrack.title}
                                </div>
                                <div className="text-[11px] text-[#8B927E]">
                                  {currentTrack.subtitle}
                                </div>
                              </div>
                              <span
                                className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                                style={{
                                  backgroundColor: mediaState.isPlaying
                                    ? currentTrack.accent
                                    : '#4D4A43',
                                }}
                              />
                            </div>

                            <AirSliderControl
                              registry={registry}
                              id="media-seek"
                              label={`Progress (${formatClock(mediaState.progressSec)} / ${formatClock(mediaState.durationSec)})`}
                              min={0}
                              max={Math.max(1, mediaState.durationSec)}
                              step={1}
                              value={mediaState.progressSec}
                              unit="s"
                              accentClass="bg-[#D8A256]"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('media-seek')}
                              active={activeSliderId === 'media-seek'}
                              onChange={onMediaSeek}
                            />

                            <div className="grid grid-cols-3 gap-1.5 pt-1">
                              <AirButton
                                registry={registry}
                                id="media-prev"
                                label="Previous Track"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('media-prev')}
                                onActivate={onMediaPrev}
                                className="h-9 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#F1EDE4] inline-flex items-center justify-center cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </AirButton>
                              <AirButton
                                registry={registry}
                                id="media-play-pause"
                                label={mediaState.isPlaying ? 'Pause Audio' : 'Play Audio'}
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('media-play-pause')}
                                onActivate={onMediaTogglePlay}
                                className="h-9 border border-[#D8794D] bg-[#D8794D]/22 text-[#F1EDE4] inline-flex items-center justify-center cursor-pointer"
                              >
                                {mediaState.isPlaying ? (
                                  <Pause className="w-4 h-4" />
                                ) : (
                                  <Play className="w-4 h-4" />
                                )}
                              </AirButton>
                              <AirButton
                                registry={registry}
                                id="media-next"
                                label="Next Track"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('media-next')}
                                onActivate={onMediaNext}
                                className="h-9 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#F1EDE4] inline-flex items-center justify-center cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </AirButton>
                            </div>
                          </div>

                          <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-1.5">
                            <div className="flex items-center gap-1.5 text-[10.5px] text-[#8B927E]">
                              <Volume2 className="w-3.5 h-3.5 text-[#D8794D]" />
                              <span>Playback Volume</span>
                            </div>
                            <AirSliderControl
                              registry={registry}
                              id="media-volume"
                              label="Gain"
                              min={0}
                              max={1}
                              step={0.05}
                              value={mediaState.volume}
                              accentClass="bg-[#C6D47B]"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('media-volume')}
                              active={activeSliderId === 'media-volume'}
                              onChange={onMediaSetVolume}
                            />
                          </div>

                          <div className="space-y-1">
                            {mediaState.tracks.map((tr, idx) => {
                              const active = idx === mediaState.currentTrackIndex;
                              const id = `media-track-${tr.id}`;
                              return (
                                <AirButton
                                  key={tr.id}
                                  registry={registry}
                                  id={id}
                                  label={`Play ${tr.title}`}
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered(id)}
                                  onActivate={() => onMediaSelectTrack(idx)}
                                  className={`w-full px-2.5 py-2 border text-left flex items-center justify-between gap-2 cursor-pointer ${
                                    active
                                      ? 'border-[#D8794D]/65 bg-[#D8794D]/12 text-[#F1EDE4]'
                                      : 'border-[rgba(241,237,228,0.08)] bg-[#171715] text-[#A8A398] hover:text-[#F1EDE4]'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-[11.5px] font-medium truncate">
                                      {tr.title}
                                    </div>
                                    <div className="text-[10px] text-[#787469] truncate">
                                      {tr.subtitle}
                                    </div>
                                  </div>
                                  <span className="font-mono text-[10px] shrink-0">
                                    {formatClock(tr.durationSec)}
                                  </span>
                                </AirButton>
                              );
                            })}
                          </div>

                          <p className="text-[10px] text-[#787469] leading-relaxed">
                            Built-in PlayCam Web Audio soundscapes. Controls apply only inside
                            PlayCam and do not control external desktop apps.
                          </p>
                        </div>
                      )}

                      {/* ── SECTION D: PLAYCAM EFFECTS ── */}
                      {activeSection === 'effects' && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap gap-1">
                            {EFFECT_CATEGORIES.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setEffectCategory(cat)}
                                className={`px-2 h-6 border text-[10px] uppercase tracking-wider cursor-pointer ${
                                  effectCategory === cat
                                    ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                                    : 'border-[rgba(241,237,228,0.10)] bg-[#171715] text-[#8B927E]'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>

                          <div className="grid grid-cols-2 gap-1.5">
                            <AirButton
                              registry={registry}
                              id="fx-clear"
                              label="Clear Effect"
                              type="effect_card"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('fx-clear')}
                              onActivate={() => onSetActiveEffect(null)}
                              className={`h-8 border text-[10.5px] font-medium cursor-pointer ${
                                !activeEffectId
                                  ? 'border-[#C6D47B] bg-[#C6D47B]/12 text-[#C6D47B]'
                                  : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                              }`}
                            >
                              Off / Clear
                            </AirButton>
                            {filteredEffects.map((mod) => {
                              const active = activeEffectId === mod.id;
                              const id = `fx-${mod.id}`;
                              return (
                                <AirButton
                                  key={mod.id}
                                  registry={registry}
                                  id={id}
                                  label={mod.name}
                                  type="effect_card"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered(id)}
                                  onActivate={() =>
                                    onSetActiveEffect(active ? null : mod.id)
                                  }
                                  className={`h-8 px-2 border text-[10.5px] font-medium truncate cursor-pointer ${
                                    active
                                      ? 'border-[#D8794D] bg-[#D8794D]/22 text-[#F1EDE4]'
                                      : 'border-[rgba(241,237,228,0.10)] bg-[#171715] text-[#D9D3C7] hover:border-[#D8794D]/50'
                                  }`}
                                >
                                  {mod.name}
                                </AirButton>
                              );
                            })}
                          </div>

                          <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-2.5">
                            <AirSliderControl
                              registry={registry}
                              id="fx-intensity"
                              label="Effect Intensity"
                              min={0.2}
                              max={2.0}
                              step={0.1}
                              value={effectIntensity}
                              unit="×"
                              panelId={panel.id}
                              panelZIndex={panel.zIndex}
                              scrollContainerId={scrollId}
                              hovered={isHovered('fx-intensity')}
                              active={activeSliderId === 'fx-intensity'}
                              onChange={onSetEffectIntensity}
                            />

                            {activeEffectMod ? (
                              <div className="pt-2 border-t border-[rgba(241,237,228,0.08)] space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#C6D47B]">
                                    {activeEffectMod.name} Settings
                                  </span>
                                  <button
                                    type="button"
                                    onClick={onResetActiveEffect}
                                    className="text-[10px] text-[#8B927E] hover:text-[#F1EDE4] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Reset
                                  </button>
                                </div>

                                {activeEffectMod.parameters.map((param) => {
                                  const rawVal = activeEffectParams[param.key] ?? param.defaultValue;
                                  if (param.kind === 'range') {
                                    return (
                                      <AirSliderControl
                                        key={param.key}
                                        registry={registry}
                                        id={`fxp-${activeEffectMod.id}-${param.key}`}
                                        label={param.label}
                                        min={param.min}
                                        max={param.max}
                                        step={param.step}
                                        value={typeof rawVal === 'number' ? rawVal : param.defaultValue}
                                        accentClass="bg-[#8B927E]"
                                        panelId={panel.id}
                                        panelZIndex={panel.zIndex}
                                        scrollContainerId={scrollId}
                                        hovered={isHovered(`fxp-${activeEffectMod.id}-${param.key}`)}
                                        active={
                                          activeSliderId === `fxp-${activeEffectMod.id}-${param.key}`
                                        }
                                        onChange={(val) =>
                                          onSetEffectParameter(activeEffectMod.id, param.key, val)
                                        }
                                      />
                                    );
                                  }

                                  if (param.kind === 'toggle') {
                                    const on = Boolean(rawVal);
                                    return (
                                      <button
                                        key={param.key}
                                        type="button"
                                        onClick={() =>
                                          onSetEffectParameter(activeEffectMod.id, param.key, !on)
                                        }
                                        className={`w-full h-7 px-2 border flex items-center justify-between text-[11px] cursor-pointer ${
                                          on
                                            ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                            : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398]'
                                        }`}
                                      >
                                        <span>{param.label}</span>
                                        <span className="font-mono text-[10px]">
                                          {on ? 'ON' : 'OFF'}
                                        </span>
                                      </button>
                                    );
                                  }

                                  return (
                                    <label key={param.key} className="block space-y-1">
                                      <span className="font-mono text-[10px] text-[#A8A398]">
                                        {param.label}
                                      </span>
                                      <select
                                        value={String(rawVal)}
                                        onChange={(e) =>
                                          onSetEffectParameter(
                                            activeEffectMod.id,
                                            param.key,
                                            e.target.value,
                                          )
                                        }
                                        className="w-full h-7 px-2 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[11px] text-[#F1EDE4]"
                                      >
                                        {param.options.map((opt) => (
                                          <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-[10.5px] text-[#787469]">
                                Select any PlayCam effect above to adjust its live parameters.
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {/* ── SECTION E: AIRSPACE SETTINGS (Phase 8 Categorized System) ── */}
                      {activeSection === 'settings' && (
                        <div className="space-y-2.5">
                          {/* Category tabs */}
                          <div className="grid grid-cols-6 gap-0.5 bg-[#171715] border border-[rgba(241,237,228,0.1)] p-0.5">
                            {SETTINGS_TABS.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => setSettingsTab(t.id)}
                                className={`h-6 text-[9.5px] font-medium transition-colors cursor-pointer ${
                                  settingsTab === t.id
                                    ? 'bg-[#D8794D] text-[#171715]'
                                    : 'text-[#A8A398] hover:text-[#F1EDE4]'
                                }`}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>

                          {/* 1. CURSOR */}
                          {settingsTab === 'cursor' && (
                            <div className="space-y-2.5">
                              <div className="space-y-2 bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5">
                                <AirSliderControl
                                  registry={registry}
                                  id="set-hand-sens"
                                  label="Sensitivity"
                                  min={0.5}
                                  max={1.8}
                                  step={0.1}
                                  value={preferences.handSensitivity}
                                  unit="×"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-hand-sens')}
                                  active={activeSliderId === 'set-hand-sens'}
                                  onChange={(val) => onUpdatePreferences({ handSensitivity: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-cursor-speed"
                                  label="Speed"
                                  min={0.5}
                                  max={2.0}
                                  step={0.1}
                                  value={preferences.cursorSpeed}
                                  unit="×"
                                  accentClass="bg-[#C6D47B]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-cursor-speed')}
                                  active={activeSliderId === 'set-cursor-speed'}
                                  onChange={(val) => onUpdatePreferences({ cursorSpeed: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-smoothing"
                                  label="Smoothing"
                                  min={0.1}
                                  max={0.85}
                                  step={0.05}
                                  value={preferences.cursorSmoothing}
                                  accentClass="bg-[#8B927E]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-smoothing')}
                                  active={activeSliderId === 'set-smoothing'}
                                  onChange={(val) => onUpdatePreferences({ cursorSmoothing: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-deadzone"
                                  label="Dead Zone"
                                  min={0}
                                  max={0.025}
                                  step={0.001}
                                  value={preferences.deadZone}
                                  accentClass="bg-[#D8A256]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-deadzone')}
                                  active={activeSliderId === 'set-deadzone'}
                                  onChange={(val) => onUpdatePreferences({ deadZone: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-cursor-size"
                                  label="Cursor Size"
                                  min={0.75}
                                  max={1.6}
                                  step={0.05}
                                  value={preferences.cursorSize}
                                  unit="×"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-cursor-size')}
                                  active={activeSliderId === 'set-cursor-size'}
                                  onChange={(val) => onUpdatePreferences({ cursorSize: val })}
                                />
                              </div>

                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Preferred Hand
                                </span>
                                <div className="grid grid-cols-3 gap-1">
                                  {(['auto', 'Right', 'Left'] as const).map((hand) => (
                                    <button
                                      key={hand}
                                      type="button"
                                      onClick={() => onUpdatePreferences({ preferredHand: hand })}
                                      className={`h-7 border text-[10.5px] capitalize cursor-pointer ${
                                        preferences.preferredHand === hand
                                          ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                                      }`}
                                    >
                                      {hand}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Cursor Appearance
                                </span>
                                <div className="grid grid-cols-3 gap-1">
                                  {(['ring', 'crosshair', 'dot'] as AirCursorAppearance[]).map((style) => (
                                    <button
                                      key={style}
                                      type="button"
                                      onClick={() => onUpdatePreferences({ cursorAppearance: style })}
                                      className={`h-7 border text-[10.5px] capitalize cursor-pointer ${
                                        preferences.cursorAppearance === style
                                          ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                      }`}
                                    >
                                      {style}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* 2. GESTURES */}
                          {settingsTab === 'gestures' && (
                            <div className="space-y-2.5">
                              <div className="space-y-2 bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5">
                                <AirSliderControl
                                  registry={registry}
                                  id="set-gesture-sens"
                                  label="Sensitivity"
                                  min={0.6}
                                  max={1.8}
                                  step={0.1}
                                  value={preferences.gestureSensitivity}
                                  unit="×"
                                  accentClass="bg-[#C6D47B]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-gesture-sens')}
                                  active={activeSliderId === 'set-gesture-sens'}
                                  onChange={(val) => onUpdatePreferences({ gestureSensitivity: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-pinch-act"
                                  label="Activation Threshold (Pinch)"
                                  min={0.2}
                                  max={0.55}
                                  step={0.02}
                                  value={preferences.pinchThreshold}
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-pinch-act')}
                                  active={activeSliderId === 'set-pinch-act'}
                                  onChange={(val) => onUpdatePreferences({ pinchThreshold: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-pinch-rel"
                                  label="Release Threshold Offset"
                                  min={0.06}
                                  max={0.28}
                                  step={0.02}
                                  value={preferences.gestureReleaseThreshold}
                                  accentClass="bg-[#8B927E]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-pinch-rel')}
                                  active={activeSliderId === 'set-pinch-rel'}
                                  onChange={(val) =>
                                    onUpdatePreferences({ gestureReleaseThreshold: val })
                                  }
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-g-delay"
                                  label="Activation Delay Scale"
                                  min={0.5}
                                  max={2.0}
                                  step={0.1}
                                  value={preferences.gestureActivationDelayScale}
                                  unit="×"
                                  accentClass="bg-[#D8A256]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-g-delay')}
                                  active={activeSliderId === 'set-g-delay'}
                                  onChange={(val) =>
                                    onUpdatePreferences({ gestureActivationDelayScale: val })
                                  }
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-g-cool"
                                  label="Cooldown Scale"
                                  min={0.5}
                                  max={2.0}
                                  step={0.1}
                                  value={preferences.gestureCooldownScale}
                                  unit="×"
                                  accentClass="bg-[#C6D47B]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-g-cool')}
                                  active={activeSliderId === 'set-g-cool'}
                                  onChange={(val) =>
                                    onUpdatePreferences({ gestureCooldownScale: val })
                                  }
                                />
                              </div>

                              {/* Individual Gesture Enable / Disable */}
                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Enable / Disable Gestures
                                </span>
                                <div className="grid grid-cols-2 gap-1">
                                  {CUSTOMIZABLE_GESTURES.map((g) => {
                                    const enabled = preferences.enabledGestures[g] !== false;
                                    return (
                                      <button
                                        key={g}
                                        type="button"
                                        onClick={() =>
                                          onUpdatePreferences({
                                            enabledGestures: {
                                              ...preferences.enabledGestures,
                                              [g]: !enabled,
                                            },
                                          })
                                        }
                                        className={`h-7 px-2 border text-[10px] flex items-center justify-between cursor-pointer ${
                                          enabled
                                            ? 'border-[#C6D47B]/45 bg-[#C6D47B]/10 text-[#F1EDE4]'
                                            : 'border-[rgba(241,237,228,0.1)] bg-[#171715] text-[#787469]'
                                        }`}
                                      >
                                        <span className="truncate">{GESTURE_LABELS[g]}</span>
                                        <span className="font-mono text-[9px] ml-1">
                                          {enabled ? 'ON' : 'OFF'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Two-Hand Control Mode
                                </span>
                                <div className="grid grid-cols-4 gap-1">
                                  {(['auto', 'scale', 'translate', 'rotate'] as const).map((m) => (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => onUpdatePreferences({ twoHandMode: m })}
                                      className={`h-7 border text-[10px] capitalize cursor-pointer ${
                                        preferences.twoHandMode === m
                                          ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                      }`}
                                    >
                                      {m === 'translate' ? 'Move' : m}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {/* Custom Gesture Mappings */}
                              <div className="pt-1 border-t border-[rgba(241,237,228,0.08)] space-y-1.5">
                                <button
                                  type="button"
                                  onClick={() => setShowGestureMap((v) => !v)}
                                  className="w-full h-7 px-2 border border-[rgba(241,237,228,0.12)] bg-[#171715] flex items-center justify-between text-[11px] text-[#D9D3C7] cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5">
                                    <SlidersHorizontal className="w-3 h-3 text-[#D8794D]" />
                                    Custom Gesture Mappings
                                  </span>
                                  <span className="font-mono text-[10px] text-[#8B927E]">
                                    {showGestureMap ? 'Hide' : 'Edit'}
                                  </span>
                                </button>

                                {showGestureMap ? (
                                  <div className="space-y-1.5 pt-1">
                                    {mappingError ? (
                                      <div className="text-[10px] text-[#F1B4A6] bg-[#D4624C]/15 border border-[#D4624C]/40 px-2 py-1">
                                        {mappingError}
                                      </div>
                                    ) : null}
                                    {CUSTOMIZABLE_GESTURES.map((g) => (
                                      <div key={g} className="flex items-center justify-between gap-2">
                                        <span className="text-[10.5px] text-[#A8A398] truncate">
                                          {GESTURE_LABELS[g]}
                                        </span>
                                        <select
                                          value={preferences.gestureMappings[g]}
                                          onChange={(e) => {
                                            const res = onUpdateGestureMapping(
                                              g,
                                              e.target.value as AirGestureActionId,
                                            );
                                            setMappingError(res.ok ? null : res.reason ?? 'Conflict');
                                          }}
                                          className="w-36 h-6 px-1 bg-[#171715] border border-[rgba(241,237,228,0.12)] text-[10px] text-[#F1EDE4]"
                                        >
                                          {ALL_ACTION_OPTIONS.map((act) => (
                                            <option key={act} value={act}>
                                              {GESTURE_ACTION_LABELS[act]}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    ))}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onResetGestureMappings();
                                        setMappingError(null);
                                      }}
                                      className="w-full h-6 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[10px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
                                    >
                                      Reset Gesture Mappings
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          )}

                          {/* 3. HEAD TRACKING */}
                          {settingsTab === 'head' && (
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      enableHeadNavigation: !preferences.enableHeadNavigation,
                                    })
                                  }
                                  className={`flex-1 h-8 border text-[11px] font-medium cursor-pointer ${
                                    preferences.enableHeadNavigation
                                      ? 'border-[#C6D47B]/65 bg-[#C6D47B]/14 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Head Nav: {preferences.enableHeadNavigation ? 'Enabled' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRecalibrateNeutralHead()}
                                  className="px-3 h-8 border border-[#D8794D]/55 bg-[#D8794D]/12 text-[11px] text-[#F1EDE4] hover:border-[#D8794D] cursor-pointer"
                                >
                                  Set Neutral
                                </button>
                              </div>

                              <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-2">
                                <AirSliderControl
                                  registry={registry}
                                  id="set-head-sens"
                                  label="Sensitivity"
                                  min={0.5}
                                  max={1.8}
                                  step={0.1}
                                  value={preferences.headSensitivity}
                                  unit="×"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-head-sens')}
                                  active={activeSliderId === 'set-head-sens'}
                                  onChange={(val) => onUpdatePreferences({ headSensitivity: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-head-thresh"
                                  label="Activation Threshold"
                                  min={10}
                                  max={35}
                                  step={1}
                                  value={preferences.headNavThresholdDeg}
                                  unit="°"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-head-thresh')}
                                  active={activeSliderId === 'set-head-thresh'}
                                  onChange={(val) => onUpdatePreferences({ headNavThresholdDeg: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-head-deadzone"
                                  label="Neutral Dead Zone"
                                  min={3}
                                  max={16}
                                  step={1}
                                  value={preferences.headNavDeadZoneDeg}
                                  unit="°"
                                  accentClass="bg-[#8B927E]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-head-deadzone')}
                                  active={activeSliderId === 'set-head-deadzone'}
                                  onChange={(val) => onUpdatePreferences({ headNavDeadZoneDeg: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-head-delay"
                                  label="Activation Delay"
                                  min={100}
                                  max={900}
                                  step={20}
                                  value={preferences.headNavDelayMs}
                                  unit="ms"
                                  accentClass="bg-[#D8A256]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-head-delay')}
                                  active={activeSliderId === 'set-head-delay'}
                                  onChange={(val) => onUpdatePreferences({ headNavDelayMs: val })}
                                />
                                <AirSliderControl
                                  registry={registry}
                                  id="set-head-cooldown"
                                  label="Navigation Cooldown"
                                  min={350}
                                  max={2000}
                                  step={50}
                                  value={preferences.headNavCooldownMs}
                                  unit="ms"
                                  accentClass="bg-[#C6D47B]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-head-cooldown')}
                                  active={activeSliderId === 'set-head-cooldown'}
                                  onChange={(val) => onUpdatePreferences({ headNavCooldownMs: val })}
                                />
                                <label className="block space-y-1">
                                  <span className="font-mono text-[10px] text-[#A8A398]">
                                    Head Tilt Action
                                  </span>
                                  <select
                                    value={preferences.headTiltAction}
                                    onChange={(e) =>
                                      onUpdatePreferences({
                                        headTiltAction: e.target
                                          .value as AirSpaceUserPreferences['headTiltAction'],
                                      })
                                    }
                                    className="w-full h-7 px-2 bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[11px] text-[#F1EDE4]"
                                  >
                                    <option value="toggle_nav_menu">Toggle Menu</option>
                                    <option value="toggle_particles">Toggle 3D Trails</option>
                                    <option value="toggle_pause">Toggle Pause</option>
                                    <option value="scroll_step">Next Section</option>
                                    <option value="none">Disabled</option>
                                  </select>
                                </label>
                              </div>
                            </div>
                          )}

                          {/* 4. CAMERA */}
                          {settingsTab === 'camera' && (
                            <div className="space-y-2.5">
                              {camera.availableDevices.length > 0 ? (
                                <label className="block space-y-1">
                                  <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                    Camera Device
                                  </span>
                                  <select
                                    aria-label="Select camera"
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
                                </label>
                              ) : (
                                <div className="p-2 bg-[#171715] border border-[rgba(241,237,228,0.08)] text-[11px] text-[#8B927E]">
                                  No alternate camera devices detected.
                                </div>
                              )}

                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Resolution ({currentRes})
                                </span>
                                <div className="grid grid-cols-3 gap-1">
                                  {(Object.keys(CAMERA_RESOLUTION_PRESETS) as AirCameraResolutionPreset[]).map(
                                    (presetKey) => {
                                      const preset = CAMERA_RESOLUTION_PRESETS[presetKey];
                                      const active = preferences.cameraResolutionPreset === presetKey;
                                      return (
                                        <button
                                          key={presetKey}
                                          type="button"
                                          onClick={() => {
                                            onUpdatePreferences({ cameraResolutionPreset: presetKey });
                                            onChangeResolution(preset.width, preset.height);
                                          }}
                                          className={`h-7 border font-mono text-[10px] cursor-pointer ${
                                            active
                                              ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                          }`}
                                        >
                                          {presetKey}
                                        </button>
                                      );
                                    },
                                  )}
                                </div>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({ mirrored: !preferences.mirrored })
                                  }
                                  className={`h-8 border text-[11px] cursor-pointer ${
                                    preferences.mirrored
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Mirror: {preferences.mirrored ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      cameraPreviewEnabled: !preferences.cameraPreviewEnabled,
                                    })
                                  }
                                  className={`h-8 border text-[11px] cursor-pointer ${
                                    preferences.cameraPreviewEnabled
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256]'
                                  }`}
                                >
                                  Preview: {preferences.cameraPreviewEnabled ? 'Shown' : 'Hidden'}
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-[rgba(241,237,228,0.08)]">
                                <AirButton
                                  registry={registry}
                                  id="set-recalibrate"
                                  label="Recalibrate"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-recalibrate')}
                                  onActivate={onRecalibrate}
                                  className="h-8 border border-[#D8794D]/55 bg-[#D8794D]/12 text-[#F1EDE4] text-[11px] cursor-pointer"
                                >
                                  Recalibrate
                                </AirButton>
                                <AirButton
                                  registry={registry}
                                  id="set-clear-cal"
                                  label="Clear Calibration"
                                  type="destructive_button"
                                  destructive
                                  destructiveDescription="Clear saved calibration data and restart 5-point calibration?"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-clear-cal')}
                                  onActivate={onClearCalibration}
                                  className="h-8 border border-[#D4624C]/45 bg-[#171715] text-[#F1B4A6] text-[11px] cursor-pointer"
                                >
                                  Clear Cal
                                </AirButton>
                              </div>
                            </div>
                          )}

                          {/* 5. VISUAL */}
                          {settingsTab === 'visual' && (
                            <div className="space-y-2.5">
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      showTrackingOverlay: !preferences.showTrackingOverlay,
                                    })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.showTrackingOverlay
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Hand Skeleton: {preferences.showTrackingOverlay ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({ showFaceMesh: !preferences.showFaceMesh })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.showFaceMesh
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Face Landmarks: {preferences.showFaceMesh ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      showCursorTrail: !preferences.showCursorTrail,
                                    })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.showCursorTrail
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Cursor Trail: {preferences.showCursorTrail ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      showTrackingIndicators: !preferences.showTrackingIndicators,
                                    })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.showTrackingIndicators
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Indicators: {preferences.showTrackingIndicators ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({ showHeadAxes: !preferences.showHeadAxes })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.showHeadAxes
                                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Head Axes: {preferences.showHeadAxes ? 'On' : 'Off'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      lowLightCompensation: !preferences.lowLightCompensation,
                                    })
                                  }
                                  className={`h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.lowLightCompensation
                                      ? 'border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                                  }`}
                                >
                                  Low-Light: {preferences.lowLightCompensation ? 'On' : 'Off'}
                                </button>
                              </div>

                              <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 space-y-2">
                                <AirSliderControl
                                  registry={registry}
                                  id="set-motion-intensity"
                                  label="Motion Intensity"
                                  min={0}
                                  max={1}
                                  step={0.1}
                                  value={preferences.motionIntensity}
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-motion-intensity')}
                                  active={activeSliderId === 'set-motion-intensity'}
                                  onChange={(val) => onUpdatePreferences({ motionIntensity: val })}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdatePreferences({
                                      reducedMotion: !preferences.reducedMotion,
                                    })
                                  }
                                  className={`w-full h-7 border text-[10.5px] cursor-pointer ${
                                    preferences.reducedMotion
                                      ? 'border-[#D8A256]/65 bg-[#D8A256]/14 text-[#D8A256]'
                                      : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7]'
                                  }`}
                                >
                                  Reduced Motion: {preferences.reducedMotion ? 'ON (Minimal)' : 'Off'}
                                </button>
                              </div>

                              <div className="space-y-1.5 bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5">
                                <span className="block text-[10px] uppercase tracking-[0.14em] text-[#D8A256]">
                                  Optional / Experimental Signals
                                </span>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdatePreferences({
                                        enableGazeTracking: !preferences.enableGazeTracking,
                                      })
                                    }
                                    className={`h-7 border text-[10px] cursor-pointer ${
                                      preferences.enableGazeTracking
                                        ? 'border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256]'
                                        : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398]'
                                    }`}
                                  >
                                    Gaze: {preferences.enableGazeTracking ? 'On' : 'Off'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdatePreferences({
                                        enableFacialSignals: !preferences.enableFacialSignals,
                                        enableBlinkSelect: preferences.enableFacialSignals
                                          ? false
                                          : preferences.enableBlinkSelect,
                                      })
                                    }
                                    className={`h-7 border text-[10px] cursor-pointer ${
                                      preferences.enableFacialSignals
                                        ? 'border-[#D8A256]/65 bg-[#D8A256]/12 text-[#D8A256]'
                                        : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398]'
                                    }`}
                                  >
                                    Blink: {preferences.enableFacialSignals ? 'On' : 'Off'}
                                  </button>
                                </div>
                                <AirSliderControl
                                  registry={registry}
                                  id="set-gaze-dwell"
                                  label={`Gaze Dwell (${gaze.available ? `${Math.round(gaze.confidence * 100)}%` : 'approx'})`}
                                  min={650}
                                  max={2600}
                                  step={50}
                                  value={preferences.gazeDwellDurationMs}
                                  unit="ms"
                                  accentClass="bg-[#D8A256]"
                                  panelId={panel.id}
                                  panelZIndex={panel.zIndex}
                                  scrollContainerId={scrollId}
                                  hovered={isHovered('set-gaze-dwell')}
                                  active={activeSliderId === 'set-gaze-dwell'}
                                  onChange={(val) => onUpdatePreferences({ gazeDwellDurationMs: val })}
                                />
                              </div>
                            </div>
                          )}

                          {/* 6. HELP / TUTORIAL / ACCESSIBILITY / RESET */}
                          {settingsTab === 'help' && (
                            <div className="space-y-2.5">
                              <button
                                type="button"
                                onClick={onOpenTutorial}
                                className="w-full h-9 bg-[#D8794D] text-[#171715] text-[11.5px] font-semibold cursor-pointer hover:bg-[#E38C63]"
                              >
                                {preferences.tutorialCompleted
                                  ? 'Restart 10-Step Tutorial'
                                  : 'Launch 10-Step Tutorial'}
                              </button>

                              <div className="space-y-1">
                                <span className="text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Relearn Individual Gesture
                                </span>
                                <div className="grid grid-cols-2 gap-1">
                                  {(
                                    [
                                      ['move_cursor', 'Move Cursor'],
                                      ['pinch_click', 'Pinch Click'],
                                      ['drag_object', 'Pinch Drag'],
                                      ['two_finger_scroll', '2-Finger Scroll'],
                                      ['navigation', 'Navigation'],
                                      ['two_hand', 'Two-Hand'],
                                    ] as const
                                  ).map(([id, label]) => (
                                    <button
                                      key={id}
                                      type="button"
                                      onClick={() => onRelearnGesture(id)}
                                      className="h-7 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[10.5px] text-[#D9D3C7] hover:border-[#C6D47B] cursor-pointer"
                                    >
                                      {label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1.5 bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 max-h-44 overflow-y-auto">
                                <span className="block text-[10px] uppercase tracking-[0.14em] text-[#8B927E]">
                                  Gesture Instructions
                                </span>
                                {GESTURE_INSTRUCTIONS.map((item) => (
                                  <div
                                    key={item.gesture}
                                    className="pt-1.5 border-t border-[rgba(241,237,228,0.06)] first:border-t-0 first:pt-0 text-[10.5px]"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="font-medium text-[#F1EDE4]">
                                        {GESTURE_LABELS[item.gesture]}
                                      </span>
                                      <span className="font-mono text-[9px] uppercase text-[#C6D47B]">
                                        {item.recommendedMode}
                                      </span>
                                    </div>
                                    <p className="text-[#A8A398] leading-snug">{item.howTo}</p>
                                    <p className="text-[#787469] leading-snug">{item.defaultUse}</p>
                                  </div>
                                ))}
                              </div>

                              <div className="bg-[#171715] border border-[rgba(241,237,228,0.08)] p-2.5 text-[10px] font-mono text-[#8B927E] space-y-0.5">
                                <div>1 / 2 / 3 — Switch Precision / Nav / Creative</div>
                                <div>Alt + ← / → — Previous / Next Section</div>
                                <div>M — Command Menu · T — Tutorial</div>
                                <div>Space — Pause/Resume · Esc — Emergency Pause</div>
                              </div>

                              <AirButton
                                registry={registry}
                                id="set-reset-all"
                                label="Reset All Settings"
                                type="destructive_button"
                                destructive
                                destructiveDescription="Reset all cursor, gesture, head, visual, and mode settings to defaults? (No video or image data is stored.)"
                                panelId={panel.id}
                                panelZIndex={panel.zIndex}
                                scrollContainerId={scrollId}
                                hovered={isHovered('set-reset-all')}
                                onActivate={onResetAllSettings}
                                className="w-full h-8 border border-[#D4624C]/55 bg-[#D4624C]/12 text-[#F1B4A6] text-[11px] font-medium cursor-pointer"
                              >
                                Reset All Settings
                              </AirButton>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </PanelFrame>
              );
            }

            // Optional floating navigation/session panel
            return (
              <PanelFrame
                key={panel.id}
                registry={registry}
                panel={panel}
                isDragging={draggingPanelId === panel.id}
                hoveredTargetId={hoveredTargetId}
                onFocus={() => onFocusPanel(panel.id)}
                onMinimize={() => onToggleMinimizePanel(panel.id)}
                onToggleLock={() => onToggleLockPanel(panel.id)}
                onHide={() => onSetPanelVisible(panel.id, false)}
                onResize={(w, h) => onResizePanel(panel.id, w, h)}
              >
                {(scrollId) => (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      <AirButton
                        registry={registry}
                        id="sess-restore"
                        label="Restore Panels"
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('sess-restore')}
                        onActivate={onRestoreAllPanels}
                        className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#F1EDE4] text-[11px] cursor-pointer"
                      >
                        Restore All
                      </AirButton>
                      <AirButton
                        registry={registry}
                        id="sess-reset"
                        label="Reset Layout"
                        type="destructive_button"
                        destructive
                        destructiveDescription="Reset all panels to their default positions and dimensions."
                        panelId={panel.id}
                        panelZIndex={panel.zIndex}
                        scrollContainerId={scrollId}
                        hovered={isHovered('sess-reset')}
                        onActivate={onResetLayout}
                        className="h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D8A256] text-[11px] cursor-pointer"
                      >
                        Reset Layout
                      </AirButton>
                    </div>
                    <p className="text-[10.5px] text-[#787469]">
                      Two hands apart/together resize the focused panel or selected 3D object.
                    </p>
                  </div>
                )}
              </PanelFrame>
            );
          })}
        </div>
      </div>

      {/* Floating Bottom Spatial Navigation Dock */}
      <nav
        aria-label="AirSpace Sections"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[96vw] px-2 py-1.5 bg-[#171715]/95 border border-[rgba(241,237,228,0.14)] shadow-[0_18px_48px_rgba(0,0,0,0.68)] flex items-center gap-1 overflow-x-auto"
      >
        <AirButton
          registry={registry}
          id="dock-back"
          label="Previous section"
          type="button"
          panelZIndex={50}
          priority={4}
          disabled={sectionHistory.length === 0}
          hovered={isHovered('dock-back')}
          onActivate={onNavigateBackSection}
          className="h-9 px-2 border border-transparent text-[#8B927E] hover:text-[#F1EDE4] disabled:opacity-30 cursor-pointer shrink-0"
          title="Return to previous section"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </AirButton>

        {SECTIONS.map((sec) => {
          const active = activeSection === sec.id;
          const id = `dock-sec-${sec.id}`;
          return (
            <AirButton
              key={sec.id}
              registry={registry}
              id={id}
              label={sec.label}
              type="tab"
              panelZIndex={50}
              priority={4}
              hovered={isHovered(id)}
              onActivate={() => onSetActiveSection(sec.id)}
              className={`h-9 px-3 border inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'border-[#D8794D] bg-[#D8794D]/18 text-[#F1EDE4]'
                  : 'border-transparent text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#24231F]'
              }`}
            >
              <SectionIcon section={sec.id} />
              <span>{sec.shortLabel}</span>
            </AirButton>
          );
        })}

        <AirButton
          registry={registry}
          id="dock-menu"
          label="Workspace Menu"
          type="menu_item"
          panelZIndex={50}
          priority={4}
          hovered={isHovered('dock-menu')}
          onActivate={onToggleNavMenu}
          className={`h-9 px-2.5 border inline-flex items-center gap-1 text-[11px] cursor-pointer shrink-0 ${
            navMenuOpen
              ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
              : 'border-transparent text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#24231F]'
          }`}
        >
          <Menu className="w-3.5 h-3.5" />
        </AirButton>
      </nav>
    </div>
  );
}
