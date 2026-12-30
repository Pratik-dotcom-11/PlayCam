import {
  Activity,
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
  SlidersHorizontal,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type {
  AirSpaceSnapshot,
  AirSpaceUserPreferences,
  AirWorkspacePanel,
} from '../../../airspace';
import { ROUTES } from '../../../core/config/app';

interface AirSpaceWorkspaceProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onStopCamera: () => void;
  readonly onPause: () => void;
  readonly onResume: () => void;
  readonly onRecalibrate: () => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
  readonly onFocusPanel: (panelId: string) => void;
  readonly onToggleMinimizePanel: (panelId: string) => void;
  readonly onResetLayout: () => void;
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
        <div className="p-3.5 text-[12px] text-[#D9D3C7] space-y-3">{children}</div>
      ) : null}
    </section>
  );
}

export function AirSpaceWorkspace({
  snapshot,
  onStopCamera,
  onPause,
  onResume,
  onRecalibrate,
  onSwitchDevice,
  onUpdatePreferences,
  onFocusPanel,
  onToggleMinimizePanel,
  onResetLayout,
}: AirSpaceWorkspaceProps) {
  const [pulseCount, setPulseCount] = useState(0);
  const [selectedSurface, setSelectedSurface] = useState<'Orbit' | 'Grid' | 'Focus'>('Orbit');

  const {
    lifecycle,
    camera,
    tracking,
    headPose,
    gesture,
    cursor,
    panels,
    preferences,
    hoveredTargetId,
    draggingPanelId,
    recentInteractions,
    interactionCount,
  } = snapshot;

  const badge = getLifecycleLabel(lifecycle);
  const isPaused = lifecycle === 'paused';
  const interactionsLocked = lifecycle !== 'active';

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

          <span className="hidden md:inline font-mono text-[11px] tabular-nums text-[#8B927E] whitespace-nowrap">
            Conf {Math.round(tracking.overall * 100)}% ·{' '}
            {tracking.inferenceMs !== null ? `${tracking.inferenceMs} ms` : '— ms'} ·{' '}
            {camera.fps !== null ? `${camera.fps} fps` : '— fps'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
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
              : 'Tracking lost — place your hand or face in view to resume spatial control.'}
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
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                <div className="bg-[#171715] p-2 border border-[rgba(241,237,228,0.08)]">
                  <div className="text-[#8B927E] text-[10px]">HAND TRACK</div>
                  <div className="mt-1 text-[#F1EDE4]">
                    {tracking.handsDetected > 0
                      ? `${Math.round(tracking.hand * 100)}% (${snapshot.hands[0]?.handedness ?? 'Hand'})`
                      : 'Searching'}
                  </div>
                </div>
                <div className="bg-[#171715] p-2 border border-[rgba(241,237,228,0.08)]">
                  <div className="text-[#8B927E] text-[10px]">FACE / HEAD</div>
                  <div className="mt-1 text-[#F1EDE4]">
                    {headPose.available
                      ? `Y ${headPose.orientation.yaw}° · P ${headPose.orientation.pitch}°`
                      : 'Searching'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#A8A398]">
                <span>Pinch ratio</span>
                <span
                  className={`font-mono tabular-nums ${
                    gesture.isPinching ? 'text-[#C6D47B]' : 'text-[#F1EDE4]'
                  }`}
                >
                  {gesture.pinchRatio.toFixed(2)} {gesture.isPinching ? '· PINCHED' : '· OPEN'}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="toggle-mirror"
                  data-air-label="Mirror preview"
                  onClick={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
                  className={`flex-1 h-8 px-2.5 inline-flex items-center justify-center gap-1.5 border text-[11px] cursor-pointer transition-colors ${
                    preferences.mirrored
                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                  } ${isHovered('toggle-mirror') ? 'ring-1 ring-[#D8794D]' : ''}`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mirror</span>
                </button>

                <button
                  type="button"
                  data-air-interactive="true"
                  data-air-target-id="toggle-overlay"
                  data-air-label="Tracking overlay"
                  onClick={() =>
                    onUpdatePreferences({ showTrackingOverlay: !preferences.showTrackingOverlay })
                  }
                  className={`flex-1 h-8 px-2.5 inline-flex items-center justify-center gap-1.5 border text-[11px] cursor-pointer transition-colors ${
                    preferences.showTrackingOverlay
                      ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#D9D3C7]'
                  } ${isHovered('toggle-overlay') ? 'ring-1 ring-[#D8794D]' : ''}`}
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Skeleton</span>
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
                  <span>Camera space</span>
                  <span className="text-[#F1EDE4]">
                    {cursor.cameraPoint
                      ? `${cursor.cameraPoint.x.toFixed(3)}, ${cursor.cameraPoint.y.toFixed(3)}`
                      : 'head-driven'}
                  </span>
                </div>
                <div className="flex justify-between text-[#A8A398]">
                  <span>Normalized space</span>
                  <span className="text-[#C6D47B]">
                    {cursor.normalizedPoint.x.toFixed(3)}, {cursor.normalizedPoint.y.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between text-[#A8A398]">
                  <span>Screen pixels</span>
                  <span className="text-[#D8794D]">
                    {cursor.screenPoint.x}px, {cursor.screenPoint.y}px
                  </span>
                </div>
                <div className="flex justify-between text-[#A8A398]">
                  <span>Source / Hover</span>
                  <span className="text-[#F1EDE4] truncate max-w-[160px]">
                    {cursor.source} · {hoveredTargetId ?? 'none'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[rgba(241,237,228,0.08)]">
                <div className="flex items-center justify-between text-[10.5px] text-[#8B927E] mb-1">
                  <span>Recent spatial events</span>
                  <span className="font-mono text-[#F1EDE4]">{interactionCount}</span>
                </div>
                <div className="max-h-14 overflow-hidden space-y-0.5 font-mono text-[10px] text-[#A8A398]">
                  {recentInteractions.length === 0 ? (
                    <div className="text-[#787469]">Hover or pinch any button…</div>
                  ) : (
                    recentInteractions.slice(0, 3).map((ev) => (
                      <div key={ev.id} className="flex justify-between gap-2 truncate">
                        <span className="truncate">{ev.targetLabel ?? ev.targetId ?? ev.kind}</span>
                        <span className="text-[#C6D47B] shrink-0">{ev.triggerMethod}</span>
                      </div>
                    ))
                  )}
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
              <div>
                <div className="flex items-center justify-between text-[11px] text-[#8B927E] mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                    Pointer input source
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['auto', 'hand', 'head'] as const).map((mode) => {
                    const active = preferences.pointerMode === mode;
                    const id = `ptr-mode-${mode}`;
                    return (
                      <button
                        key={mode}
                        type="button"
                        data-air-interactive="true"
                        data-air-target-id={id}
                        data-air-label={`Pointer ${mode}`}
                        onClick={() => onUpdatePreferences({ pointerMode: mode })}
                        className={`h-8 border text-[11px] capitalize cursor-pointer transition-colors ${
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
                        ) : mode === 'head' ? (
                          <span className="inline-flex items-center gap-1">
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            Head
                          </span>
                        ) : (
                          'Auto'
                        )}
                      </button>
                    );
                  })}
                </div>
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
                        className={`h-9 border text-[11.5px] font-medium cursor-pointer transition-colors ${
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
                className={`w-full h-10 px-3 border flex items-center justify-between text-[12px] font-medium cursor-pointer transition-colors ${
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

              <button
                type="button"
                data-air-interactive="true"
                data-air-target-id="btn-dwell-toggle"
                data-air-label="Toggle dwell selection"
                onClick={() =>
                  onUpdatePreferences({ enableDwellSelect: !preferences.enableDwellSelect })
                }
                className={`w-full h-8 px-2.5 border flex items-center justify-between text-[11px] cursor-pointer ${
                  preferences.enableDwellSelect
                    ? 'border-[#C6D47B]/50 bg-[#171715] text-[#C6D47B]'
                    : 'border-[rgba(241,237,228,0.12)] bg-[#171715] text-[#8B927E]'
                } ${isHovered('btn-dwell-toggle') ? 'ring-1 ring-[#D8794D]' : ''}`}
              >
                <span>Dwell-to-click ({preferences.dwellDurationMs}ms)</span>
                <span className="font-mono">{preferences.enableDwellSelect ? 'ON' : 'OFF'}</span>
              </button>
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
