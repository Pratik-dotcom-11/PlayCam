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
  Minus,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  GESTURE_ACTION_LABELS,
  GESTURE_LABELS,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirHandLandmarkFrame,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirWorkspacePanel,
} from '../../../airspace';
import { ROUTES } from '../../../core/config/app';

interface AirSpaceWorkspaceProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onStopCamera: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onRecalibrate: () => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onChangeResolution: (width: number, height: number) => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
  readonly onSetDeckTab: (tab: AirDeckTab) => void;
  readonly onUpdateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly onResetGestureMappings: () => void;
  readonly onFocusPanel: (panelId: string) => void;
  readonly onToggleMinimizePanel: (panelId: string) => void;
  readonly onResetLayout: () => void;
}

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

function PanelFrame({
  panel,
  isDragging,
  onFocus,
  onMinimize,
  children,
}: {
  readonly panel: AirWorkspacePanel;
  readonly isDragging: boolean;
  readonly onFocus: () => void;
  readonly onMinimize: () => void;
  readonly children: ReactNode;
}) {
  const accentBorder = panel.focused
    ? 'border-[#D8794D]/65'
    : 'border-[rgba(241,237,228,0.13)]';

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
          type="button"
          data-air-interactive="true"
          data-air-target-id={`drag-${panel.id}`}
          data-air-label={`Move ${panel.title}`}
          data-air-drag-panel-id={panel.id}
          onClick={onFocus}
          title="Pinch & hold to reposition panel hands-free"
          className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-grab active:cursor-grabbing"
        >
          <GripHorizontal className="w-3.5 h-3.5 text-[#8B927E] shrink-0" aria-hidden="true" />
          <span className="font-display text-[12px] font-medium text-[#F1EDE4] truncate">
            {panel.title}
          </span>
        </button>

        <button
          type="button"
          data-air-interactive="true"
          data-air-target-id={`min-${panel.id}`}
          data-air-label={`Minimize ${panel.title}`}
          onClick={onMinimize}
          aria-label={`Toggle ${panel.title}`}
          className="w-6 h-6 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#2C2A25] transition-colors cursor-pointer shrink-0"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
      </div>

      {!panel.minimized ? (
        <div
          data-air-scroll="true"
          className="p-3.5 text-[12px] text-[#D9D3C7] space-y-2.5 max-h-[385px] overflow-y-auto"
        >
          {children}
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
  snapshot,
  onStopCamera,
  onPause,
  onResume,
  onRecalibrate,
  onSwitchDevice,
  onChangeResolution,
  onUpdatePreferences,
  onSetDeckTab,
  onUpdateGestureMapping,
  onResetGestureMappings,
  onFocusPanel,
  onToggleMinimizePanel,
  onResetLayout,
}: AirSpaceWorkspaceProps) {
  const [pulseCount, setPulseCount] = useState(0);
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
    hoveredTargetId,
    draggingPanelId,
    recentInteractions,
    interactionCount,
  } = snapshot;

  const badge = getLifecycleLabel(lifecycle);
  const isPaused = lifecycle === 'paused';
  const interactionsLocked = lifecycle !== 'active';
  const currentRes = `${camera.width}×${camera.height}`;

  const isHovered = (id: string) => hoveredTargetId === id;

  return (
    <div className="relative z-20 h-[100dvh] w-full overflow-hidden">
      {/* Top Studio Header Bar */}
      <header className="relative z-30 h-12 px-4 sm:px-5 border-b border-[rgba(241,237,228,0.10)] bg-[#171715]/94 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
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

          <span className="hidden lg:inline font-mono text-[11px] tabular-nums text-[#8B927E] whitespace-nowrap">
            Cursor {cursor.visualState.toUpperCase()} · Hands {tracking.handsDetected} ·{' '}
            {tracking.emaInferenceMs !== null ? `${tracking.emaInferenceMs}ms` : '— ms'} · Proc{' '}
            {tracking.processingFps !== null ? `${tracking.processingFps}fps` : '—'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tracking.lowLightWarning ? (
            <span className="hidden md:inline-flex items-center gap-1 px-2 h-7 border border-[#D8A256]/60 bg-[#D8A256]/12 text-[#D8A256] font-mono text-[10.5px]">
              <Sun className="w-3 h-3" aria-hidden="true" />
              Low Light
            </span>
          ) : null}

          <button
            type="button"
            data-air-interactive="true"
            data-air-target-id="btn-pause-resume"
            data-air-label={isPaused ? 'Resume tracking' : 'Pause tracking'}
            onClick={isPaused ? onResume : onPause}
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isHovered('btn-pause-resume')
                ? 'border-[#C6D47B] bg-[#2C2A25] text-[#F1EDE4]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D]'
            }`}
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

          <button
            type="button"
            data-air-interactive="true"
            data-air-target-id="btn-recalibrate"
            data-air-label="Recalibrate"
            onClick={onRecalibrate}
            className={`hidden sm:inline-flex px-2.5 h-8 items-center gap-1.5 border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              isHovered('btn-recalibrate')
                ? 'border-[#C6D47B] bg-[#2C2A25] text-[#F1EDE4]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D]'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
            <span>Calibrate</span>
          </button>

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

      {/* Safety state banner when paused or tracking lost */}
      {interactionsLocked ? (
        <div
          role="status"
          className="relative z-30 mx-auto mt-3 w-fit max-w-[92%] px-4 py-1.5 bg-[#171715]/95 border border-[#D8A256]/55 text-[12px] text-[#F1EDE4] flex items-center gap-3"
        >
          <span>
            {isPaused
              ? 'AirSpace is paused. Spatial interactions are suspended.'
              : 'Tracking lost — cursor safely locked and clicks disabled until hand/face returns.'}
          </span>
          {isPaused ? (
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

      {/* Floating Spatial Panels Layer */}
      {panels.map((panel) => {
        if (panel.kind === 'monitor') {
          return (
            <PanelFrame
              key={panel.id}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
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
                  return (
                    <button
                      key={res.label}
                      type="button"
                      onClick={() => onChangeResolution(res.width, res.height)}
                      className={`h-7 border font-mono text-[10px] cursor-pointer transition-colors ${
                        active
                          ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E] hover:text-[#F1EDE4]'
                      }`}
                    >
                      {res.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="toggle-mirror"
                  data-air-label="Mirror preview"
                  onClick={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
                  className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer transition-colors ${
                    preferences.mirrored
                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                  } ${isHovered('toggle-mirror') ? 'ring-1 ring-[#D8794D]' : ''}`}
                >
                  <FlipHorizontal2 className="w-3 h-3" aria-hidden="true" />
                  <span>Mirror</span>
                </button>

                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="toggle-overlay"
                  data-air-label="Skeleton overlay"
                  onClick={() =>
                    onUpdatePreferences({ showTrackingOverlay: !preferences.showTrackingOverlay })
                  }
                  className={`flex-1 h-7 px-2 inline-flex items-center justify-center gap-1 border text-[11px] cursor-pointer transition-colors ${
                    preferences.showTrackingOverlay
                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                  } ${isHovered('toggle-overlay') ? 'ring-1 ring-[#D8794D]' : ''}`}
                >
                  <Activity className="w-3 h-3" aria-hidden="true" />
                  <span>Overlay</span>
                </button>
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
            </PanelFrame>
          );
        }

        if (panel.kind === 'diagnostics') {
          return (
            <PanelFrame
              key={panel.id}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
              <div className="space-y-1.5 font-mono text-[10.5px] tabular-nums">
                <div className="flex justify-between text-[#A8A398]">
                  <span>Cursor state</span>
                  <span className="text-[#C6D47B]">
                    {cursor.visualState.toUpperCase()} ({cursor.preferredHandUsed ?? cursor.source})
                  </span>
                </div>
                <div className="flex justify-between text-[#A8A398]">
                  <span>Calibrated space</span>
                  <span className="text-[#F1EDE4]">
                    {cursor.calibratedPoint
                      ? `${cursor.calibratedPoint.x.toFixed(3)}, ${cursor.calibratedPoint.y.toFixed(3)}`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between text-[#A8A398]">
                  <span>Screen / Speed</span>
                  <span className="text-[#D8794D]">
                    {cursor.screenPoint.x}, {cursor.screenPoint.y}px · {cursor.velocityPxPerSec}px/s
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
                        ? `${Math.round(gaze.confidence * 100)}% (${gaze.horizontal}, ${gaze.vertical})`
                        : gaze.reason ?? 'Searching'
                      : 'Off'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[rgba(241,237,228,0.08)] space-y-2">
                <label className="block space-y-1">
                  <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                    <span>Confidence threshold</span>
                    <span className="text-[#F1EDE4]">
                      {Math.round(preferences.confidenceThreshold * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={0.85}
                    step={0.05}
                    value={preferences.confidenceThreshold}
                    onChange={(e) =>
                      onUpdatePreferences({ confidenceThreshold: parseFloat(e.target.value) })
                    }
                    className="w-full accent-[#D8794D] cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ showFaceMesh: !preferences.showFaceMesh })
                    }
                    className={`h-7 border text-[10px] cursor-pointer ${
                      preferences.showFaceMesh
                        ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                        : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                    }`}
                  >
                    Mesh
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ showHeadAxes: !preferences.showHeadAxes })
                    }
                    className={`h-7 border text-[10px] cursor-pointer ${
                      preferences.showHeadAxes
                        ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                        : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                    }`}
                  >
                    Head Axis
                  </button>
                  <button
                    type="button"
                    onClick={() =>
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
                  </button>
                </div>
              </div>
            </PanelFrame>
          );
        }

        if (panel.kind === 'controls') {
          return (
            <PanelFrame
              key={panel.id}
              panel={panel}
              isDragging={draggingPanelId === panel.id}
              onFocus={() => onFocusPanel(panel.id)}
              onMinimize={() => onToggleMinimizePanel(panel.id)}
            >
              {/* Sub-view tabs: Targets | Cursor | Gestures */}
              <div className="grid grid-cols-3 gap-1 bg-[#171715] p-1 border border-[rgba(241,237,228,0.08)]">
                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="tab-deck-targets"
                  data-air-label="Targets tab"
                  onClick={() => onSetDeckTab('targets')}
                  className={`h-7 text-[11px] font-medium cursor-pointer transition-colors ${
                    deckTab === 'targets'
                      ? 'bg-[#2C2A25] text-[#F1EDE4]'
                      : 'text-[#8B927E] hover:text-[#D9D3C7]'
                  } ${isHovered('tab-deck-targets') ? 'ring-1 ring-[#C6D47B]' : ''}`}
                >
                  Targets
                </button>
                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="tab-deck-cursor"
                  data-air-label="Cursor settings tab"
                  onClick={() => onSetDeckTab('cursor')}
                  className={`h-7 text-[11px] font-medium cursor-pointer transition-colors ${
                    deckTab === 'cursor'
                      ? 'bg-[#2C2A25] text-[#F1EDE4]'
                      : 'text-[#8B927E] hover:text-[#D9D3C7]'
                  } ${isHovered('tab-deck-cursor') ? 'ring-1 ring-[#C6D47B]' : ''}`}
                >
                  Cursor
                </button>
                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="tab-deck-gestures"
                  data-air-label="Gestures tab"
                  onClick={() => onSetDeckTab('gestures')}
                  className={`h-7 text-[11px] font-medium cursor-pointer transition-colors ${
                    deckTab === 'gestures'
                      ? 'bg-[#2C2A25] text-[#F1EDE4]'
                      : 'text-[#8B927E] hover:text-[#D9D3C7]'
                  } ${isHovered('tab-deck-gestures') ? 'ring-1 ring-[#C6D47B]' : ''}`}
                >
                  Gestures
                </button>
              </div>

              {deckTab === 'targets' ? (
                <>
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
                          <button
                            key={mode}
                            type="button"
                            data-air-interactive="true"
                            data-air-target-id={id}
                            data-air-label={`Pointer ${mode}`}
                            onClick={() =>
                              onUpdatePreferences({
                                pointerMode: mode,
                                ...(mode === 'gaze' ? { enableGazeTracking: true } : {}),
                              })
                            }
                            className={`h-8 border text-[10.5px] capitalize cursor-pointer transition-colors ${
                              active
                                ? 'border-[#D8794D] bg-[#D8794D]/18 text-[#F1EDE4]'
                                : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#A8A398]'
                            } ${isHovered(id) ? 'ring-1 ring-[#C6D47B]' : ''}`}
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
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quick Precision Mode + Dwell toggle */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-air-interactive="true"
                      data-air-target-id="btn-precision-toggle"
                      data-air-label="Precision mode"
                      onClick={() =>
                        onUpdatePreferences({ precisionMode: !preferences.precisionMode })
                      }
                      className={`h-8 px-2 border flex items-center justify-between text-[10.5px] cursor-pointer ${
                        preferences.precisionMode
                          ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                      } ${isHovered('btn-precision-toggle') ? 'ring-1 ring-[#C6D47B]' : ''}`}
                    >
                      <span>Precision</span>
                      <span className="font-mono">{preferences.precisionMode ? 'ON' : 'OFF'}</span>
                    </button>

                    <button
                      type="button"
                      data-air-interactive="true"
                      data-air-target-id="btn-dwell-toggle"
                      data-air-label="Dwell click"
                      onClick={() =>
                        onUpdatePreferences({ enableDwellSelect: !preferences.enableDwellSelect })
                      }
                      className={`h-8 px-2 border flex items-center justify-between text-[10.5px] cursor-pointer ${
                        preferences.enableDwellSelect
                          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/10 text-[#C6D47B]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                      } ${isHovered('btn-dwell-toggle') ? 'ring-1 ring-[#C6D47B]' : ''}`}
                    >
                      <span>Dwell</span>
                      <span className="font-mono">{preferences.enableDwellSelect ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#8B927E] mb-1.5">Spatial selection test targets</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Orbit', 'Grid', 'Focus'] as const).map((mode) => {
                        const id = `surface-${mode.toLowerCase()}`;
                        const selected = selectedSurface === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            data-air-interactive="true"
                            data-air-target-id={id}
                            data-air-label={`Select ${mode}`}
                            onClick={() => setSelectedSurface(mode)}
                            className={`h-8 border text-[11.5px] font-medium cursor-pointer transition-colors ${
                              selected
                                ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#C6D47B]'
                                : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                            } ${isHovered(id) ? 'ring-1 ring-[#D8794D]' : ''}`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-air-interactive="true"
                    data-air-target-id="btn-spatial-ping"
                    data-air-label="Trigger spatial pulse"
                    onClick={() => setPulseCount((c) => c + 1)}
                    className={`w-full h-9 px-3 border flex items-center justify-between text-[12px] font-medium cursor-pointer transition-colors ${
                      isHovered('btn-spatial-ping')
                        ? 'border-[#C6D47B] bg-[#D8794D] text-[#171715]'
                        : 'border-[#D8794D]/60 bg-[#D8794D]/14 text-[#F1EDE4]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      Dwell or Pinch Trigger
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">#{pulseCount}</span>
                  </button>

                  <div className="flex items-center justify-between text-[10.5px] font-mono text-[#8B927E]">
                    <span>Pinch ratio: {gesture.pinchRatio.toFixed(2)}</span>
                    <span className={gesture.isPinching ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
                      {gesture.isPinching ? 'PINCHED' : 'OPEN'} · Events {interactionCount}
                    </span>
                  </div>

                  <div className="max-h-11 overflow-hidden space-y-0.5 font-mono text-[10px] text-[#A8A398] border-t border-[rgba(241,237,228,0.08)] pt-1.5">
                    {recentInteractions.length === 0 ? (
                      <div className="text-[#787469] inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 text-[#8B927E]" aria-hidden="true" />
                        <span>Hover or pinch any target…</span>
                      </div>
                    ) : (
                      recentInteractions.slice(0, 2).map((ev) => (
                        <div key={ev.id} className="flex justify-between gap-2 truncate">
                          <span className="truncate">{ev.targetLabel ?? ev.targetId ?? ev.kind}</span>
                          <span className="text-[#C6D47B] shrink-0">{ev.triggerMethod}</span>
                        </div>
                      ))
                    )}
                  </div>
                </>
              ) : deckTab === 'cursor' ? (
                /* Full Part 6 Virtual Cursor Settings Panel */
                <div className="space-y-2.5 text-[11px]">
                  <div>
                    <div className="text-[#8B927E] mb-1">Preferred hand</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(['auto', 'Right', 'Left'] as const).map((handOpt) => (
                        <button
                          key={handOpt}
                          type="button"
                          onClick={() => onUpdatePreferences({ preferredHand: handOpt })}
                          className={`h-7 border capitalize cursor-pointer ${
                            preferences.preferredHand === handOpt
                              ? 'border-[#C6D47B] bg-[#C6D47B]/12 text-[#C6D47B]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                          }`}
                        >
                          {handOpt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Cursor sensitivity</span>
                      <span className="text-[#F1EDE4]">{preferences.handSensitivity.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1.8}
                      step={0.05}
                      value={preferences.handSensitivity}
                      onChange={(e) =>
                        onUpdatePreferences({ handSensitivity: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#D8794D] cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Filtering responsiveness (EMA)</span>
                      <span className="text-[#F1EDE4]">{preferences.cursorSmoothing.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={0.85}
                      step={0.02}
                      value={preferences.cursorSmoothing}
                      onChange={(e) =>
                        onUpdatePreferences({ cursorSmoothing: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#D8794D] cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Dead zone</span>
                      <span className="text-[#F1EDE4]">{(preferences.deadZone * 100).toFixed(2)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.025}
                      step={0.001}
                      value={preferences.deadZone}
                      onChange={(e) =>
                        onUpdatePreferences({ deadZone: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#D8794D] cursor-pointer"
                    />
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Movement range / Acceleration</span>
                      <span className="text-[#F1EDE4]">
                        {Math.round(preferences.movementRange * 100)}% / {preferences.cursorAcceleration.toFixed(2)}×
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="range"
                        aria-label="Movement range"
                        min={0.65}
                        max={1.35}
                        step={0.05}
                        value={preferences.movementRange}
                        onChange={(e) =>
                          onUpdatePreferences({ movementRange: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#D8794D] cursor-pointer"
                      />
                      <input
                        type="range"
                        aria-label="Cursor acceleration"
                        min={1.0}
                        max={2.2}
                        step={0.05}
                        value={preferences.cursorAcceleration}
                        onChange={(e) =>
                          onUpdatePreferences({ cursorAcceleration: parseFloat(e.target.value) })
                        }
                        className="w-full accent-[#C6D47B] cursor-pointer"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Cursor size</span>
                      <span className="text-[#F1EDE4]">{preferences.cursorSize.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.75}
                      max={1.6}
                      step={0.05}
                      value={preferences.cursorSize}
                      onChange={(e) =>
                        onUpdatePreferences({ cursorSize: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#D8794D] cursor-pointer"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePreferences({ showCursorTrail: !preferences.showCursorTrail })
                      }
                      className={`h-7 border text-[10.5px] cursor-pointer ${
                        preferences.showCursorTrail
                          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                      }`}
                    >
                      Trail: {preferences.showCursorTrail ? 'ON' : 'OFF'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
                      className={`h-7 border text-[10.5px] cursor-pointer ${
                        preferences.mirrored
                          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                          : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                      }`}
                    >
                      Mirror: {preferences.mirrored ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onRecalibrate}
                    className="w-full h-8 border border-[#D8794D]/60 bg-[#D8794D]/14 text-[#F1EDE4] inline-flex items-center justify-center gap-1.5 text-[11px] font-medium hover:bg-[#D8794D]/26 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                    <span>Recalibrate 5-Point Bounds</span>
                  </button>
                </div>
              ) : (
                /* Part 5 + Part 6 Live Gesture Recognition Telemetry & Custom Mappings */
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

                    {gesture.isTwoHand ? (
                      <div className="flex justify-between text-[#D8A256]">
                        <span>Spread Δ: {gesture.movement.twoHandSpreadDelta.toFixed(3)}</span>
                        <span>Rot Δ: {gesture.movement.twoHandRotationDeltaDeg}°</span>
                      </div>
                    ) : null}

                    {gesture.releaseSummary ? (
                      <div className="text-[#D8794D] truncate">{gesture.releaseSummary}</div>
                    ) : null}
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between font-mono text-[10px] text-[#A8A398]">
                      <span>Pinch proximity threshold</span>
                      <span className="text-[#F1EDE4]">
                        {preferences.pinchThreshold.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={0.55}
                      step={0.02}
                      value={preferences.pinchThreshold}
                      onChange={(e) =>
                        onUpdatePreferences({ pinchThreshold: parseFloat(e.target.value) })
                      }
                      className="w-full accent-[#D8794D] cursor-pointer"
                    />
                  </label>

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
                      <span>Gesture-to-action mappings</span>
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
                              className="max-w-[146px] h-6 px-1.5 bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[10px] text-[#F1EDE4]"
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
              )}
            </PanelFrame>
          );
        }

        // Navigation & Reset panel
        return (
          <PanelFrame
            key={panel.id}
            panel={panel}
            isDragging={draggingPanelId === panel.id}
            onFocus={() => onFocusPanel(panel.id)}
            onMinimize={() => onToggleMinimizePanel(panel.id)}
          >
            <div className="space-y-2">
              <button
                type="button"
                data-air-interactive="true"
                data-air-target-id="btn-reset-layout"
                data-air-label="Reset panel layout"
                onClick={onResetLayout}
                className={`w-full h-8 px-3 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7] text-[11.5px] inline-flex items-center justify-between hover:border-[#D8794D] cursor-pointer ${
                  isHovered('btn-reset-layout') ? 'ring-1 ring-[#C6D47B]' : ''
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <LayoutGrid className="w-3.5 h-3.5 text-[#8B927E]" aria-hidden="true" />
                  Reset Workspace Layout
                </span>
              </button>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <Link
                  to={ROUTES.studio}
                  data-air-interactive="true"
                  data-air-target-id="link-studio"
                  data-air-label="Open Studio"
                  className={`h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[11.5px] text-[#F1EDE4] inline-flex items-center justify-center hover:border-[#D8794D] ${
                    isHovered('link-studio') ? 'ring-1 ring-[#C6D47B]' : ''
                  }`}
                >
                  Open Studio
                </Link>
                <Link
                  to={ROUTES.landing}
                  data-air-interactive="true"
                  data-air-target-id="link-home"
                  data-air-label="Exit to Home"
                  className={`h-8 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[11.5px] text-[#A8A398] inline-flex items-center justify-center hover:text-[#F1EDE4] hover:border-[#D8794D] ${
                    isHovered('link-home') ? 'ring-1 ring-[#C6D47B]' : ''
                  }`}
                >
                  Home
                </Link>
              </div>
            </div>
          </PanelFrame>
        );
      })}
    </div>
  );
}
