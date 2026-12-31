import {
  Box,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  HelpCircle,
  Menu,
  Minus,
  Move,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  RotateCw,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  GESTURE_LABELS,
  OPERATING_MODE_PROFILES,
  type AirCanvasObject,
  type AirCanvasObjectKind,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirInteractionRegistry,
  type AirOperatingMode,
  type AirSpaceController,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirTutorialStepId,
  type AirWorkspaceSection,
} from '../../../airspace';
import { ROUTES } from '../../../core/config/app';
import { ALL_EFFECT_MODULES } from '../../../effects';
import { AirCreativeCanvas3D } from './AirCreativeCanvas3D';
import { AirGestureHelpModal } from './AirGestureHelpModal';
import { AirQuickMenu } from './AirQuickMenu';
import { AirSettingsDrawer } from './AirSettingsDrawer';
import { useRegisterAirTarget } from './AirTargetBinding';

interface AirSpaceWorkspaceProps {
  readonly controller: AirSpaceController;
  readonly snapshot: AirSpaceSnapshot;
  readonly helpOpen: boolean;
  readonly settingsOpen: boolean;
  readonly onSetHelpOpen: (open: boolean) => void;
  readonly onSetSettingsOpen: (open: boolean) => void;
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

const MODE_ORDER: readonly AirOperatingMode[] = ['precision', 'navigation', 'creative'];

const CANVAS_ADD_KINDS: readonly { readonly kind: AirCanvasObjectKind; readonly label: string }[] = [
  { kind: 'orbital', label: 'Orbital' },
  { kind: 'monolith', label: 'Monolith' },
  { kind: 'prism', label: 'Prism' },
  { kind: 'beacon', label: 'Beacon' },
  { kind: 'helix', label: 'Helix' },
];

function RegisterButton({
  registry,
  id,
  label,
  hoveredTargetId,
  onClick,
  className = '',
  active = false,
  children,
  ariaLabel,
}: {
  readonly registry: AirInteractionRegistry;
  readonly id: string;
  readonly label: string;
  readonly hoveredTargetId?: string | null;
  readonly onClick: () => void;
  readonly className?: string;
  readonly active?: boolean;
  readonly children: React.ReactNode;
  readonly ariaLabel?: string;
}) {
  const ref = useRegisterAirTarget<HTMLButtonElement>({
    registry,
    id,
    label,
    type: 'button',
    enabled: true,
    priority: 60,
    onActivate: onClick,
  });
  const isHovered = hoveredTargetId === id;

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      aria-pressed={active || undefined}
      className={`${className} ${isHovered ? 'ring-1 ring-[#C6D47B] border-[#C6D47B]' : ''}`}
    >
      {children}
    </button>
  );
}

/**
 * Simplified PlayCam AirSpace Workspace built around 4 primary controls:
 *   A. Camera        — preview toggle, connection, hand & face detection, start/stop
 *   B. Mode          — Precision, Navigation, Creative (with 1-line descriptions)
 *   C. Quick Actions — Recalibrate, Pause/Resume, Help, Settings
 *   D. Activity      — Current gesture, mode, tracking status, selected object
 *
 * Technical diagnostics (coordinates, confidence %, inference ms, FPS) are intentionally
 * hidden from normal view and live exclusively inside Advanced Settings → Developer Diagnostics.
 */
export function AirSpaceWorkspace({
  controller,
  snapshot,
  helpOpen,
  settingsOpen,
  onSetHelpOpen,
  onSetSettingsOpen,
  onStopCamera,
  onPause,
  onResume,
  onRecalibrate,
  onClearCalibration,
  onSwitchDevice,
  onChangeResolution,
  onUpdatePreferences,
  onSetOperatingMode,
  onResetAllSettings,
  onOpenTutorial,
  onSetActiveSection,
  onSetNavMenuOpen,
  onToggleNavMenu,
  onSetActiveEffect,
  onResetActiveEffect,
  onSetEffectIntensity,
  onAddCanvasObject,
  onSelectCanvasObject,
  onUpdateCanvasObject,
  onDeleteCanvasObject,
  onAcceptConfirmation,
  onCancelConfirmation,
  onUpdateGestureMapping,
  onResetGestureMappings,
  onRecalibrateNeutralHead,
}: AirSpaceWorkspaceProps) {
  const {
    lifecycle,
    camera,
    tracking,
    gesture,
    cursor,
    preferences,
    activeSection,
    navMenuOpen,
    pendingConfirmation,
    activeEffectId,
    effectIntensity,
    canvasState,
    hoveredTargetId,
  } = snapshot;

  const registry = controller.interactionRegistry;
  const isPaused = lifecycle === 'paused';
  const isTrackingLost = lifecycle === 'tracking_lost';
  const handDetected = tracking.handsDetected > 0;
  const faceDetected = tracking.facesDetected > 0;

  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [canvasTool, setCanvasTool] = useState<'select' | 'move' | 'resize' | 'rotate'>('select');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedObj = canvasState.objects.find((o) => o.id === canvasState.selectedObjectId) ?? null;

  useEffect(() => {
    if (!selectedObj) {
      setConfirmDeleteId(null);
    }
  }, [selectedObj]);

  // If the user switches to the 'settings' section via keyboard or head turn, open the Settings drawer
  useEffect(() => {
    if (activeSection === 'settings') {
      onSetSettingsOpen(true);
      onSetActiveSection('command');
    }
  }, [activeSection, onSetSettingsOpen, onSetActiveSection]);

  const currentGestureText =
    gesture.gestureName === 'none'
      ? handDetected
        ? 'Ready'
        : 'None'
      : GESTURE_LABELS[gesture.gestureName];

  const trackingStatusText = isPaused
    ? 'Paused'
    : isTrackingLost || !handDetected
      ? 'Looking for hand'
      : 'Tracking hand';

  const selectedObjectText =
    activeSection === 'canvas' && selectedObj
      ? selectedObj.name
      : activeSection === 'effects' && activeEffectId
        ? ALL_EFFECT_MODULES.find((m) => m.id === activeEffectId)?.name ?? 'Active effect'
        : 'None';

  return (
    <div className="relative z-20 min-h-[100dvh] w-full flex flex-col justify-between pointer-events-none">
      {/* ── Quiet Three-Zone Top Bar ─────────────────────────────────────────── */}
      <header className="pointer-events-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#171715]/88 border-b border-[rgba(241,237,228,0.10)]">
        {/* Zone 1: Wordmark */}
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Link
            to={ROUTES.landing}
            className="font-display text-[15px] font-semibold tracking-[-0.025em] text-[#F1EDE4] hover:text-[#D8794D] transition-colors"
          >
            PlayCam
          </Link>
          <span className="text-[rgba(241,237,228,0.22)]" aria-hidden="true">
            /
          </span>
          <span className="font-display text-[14px] font-medium text-[#D8794D]">AirSpace</span>
        </div>

        {/* Zone 2: Minimal Navigation Trigger */}
        <div className="flex items-center gap-3">
          <RegisterButton
            registry={registry}
            hoveredTargetId={hoveredTargetId}
            id="topbar-quick-menu"
            label="Menu"
            onClick={onToggleNavMenu}
            active={navMenuOpen}
            className={`h-9 px-4 inline-flex items-center gap-2 border text-[12.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              navMenuOpen
                ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                : 'border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.3)] hover:text-[#F1EDE4]'
            }`}
          >
            <Menu className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Quick Menu</span>
          </RegisterButton>
        </div>

        {/* Zone 3: Prominent Pause / Resume Control */}
        <div className="flex items-center gap-2 shrink-0">
          <RegisterButton
            registry={registry}
            hoveredTargetId={hoveredTargetId}
            id="topbar-pause-toggle"
            label={isPaused ? 'Resume Controls' : 'Pause Controls'}
            onClick={isPaused ? onResume : onPause}
            className={`h-9 px-4 inline-flex items-center gap-2 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isPaused
                ? 'bg-[#C6D47B] text-[#171715] hover:bg-[#D4DF92]'
                : 'bg-[#D8794D] text-[#171715] hover:bg-[#E38C63]'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume Controls</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause Controls</span>
              </>
            )}
          </RegisterButton>
        </div>
      </header>

      {/* ── Main Open Canvas Stage ───────────────────────────────────────────── */}
      {activeSection === 'canvas' ? (
        <div className="fixed inset-0 z-[12] pointer-events-auto">
          <AirCreativeCanvas3D
            canvasState={canvasState}
            cursor={cursor}
            handsFreeActive={lifecycle === 'active' && preferences.inputMode === 'hands_free'}
            reducedMotion={preferences.reducedMotion}
            onSelectObject={onSelectCanvasObject}
            onUpdateObject={onUpdateCanvasObject}
          />
        </div>
      ) : null}

      {/* ── Redesigned Minimal Control Panel (4 Primary Controls) ────────────── */}
      <div className="relative z-20 flex-1 flex items-start justify-between p-4 sm:p-5 pointer-events-none">
        {panelCollapsed ? (
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            aria-label="Show controls"
            className="pointer-events-auto h-10 px-3.5 inline-flex items-center gap-2 bg-[#171715]/92 border border-[rgba(241,237,228,0.14)] text-[12.5px] font-medium text-[#F1EDE4] hover:border-[#D8794D] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4 text-[#D8794D]" aria-hidden="true" />
            <span>Controls</span>
          </button>
        ) : (
          <aside
            aria-label="AirSpace controls"
            className="pointer-events-auto w-[280px] sm:w-[296px] max-h-[calc(100dvh-116px)] overflow-y-auto bg-[#171715]/92 border border-[rgba(241,237,228,0.12)] divide-y divide-[rgba(241,237,228,0.08)]"
          >
            {/* A. CAMERA */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[13px] font-semibold text-[#F1EDE4]">Camera</h2>
                <button
                  type="button"
                  onClick={() => setPanelCollapsed(true)}
                  aria-label="Collapse controls"
                  className="w-7 h-7 inline-flex items-center justify-center text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#8B927E]">Connection</span>
                  <span className={camera.ready ? 'text-[#C6D47B]' : 'text-[#F1B4A6]'}>
                    {camera.ready ? 'Connected' : 'Off'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8B927E]">Hand</span>
                  <span className={handDetected ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
                    {handDetected ? 'Detected' : 'Not seen'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#8B927E]">Face</span>
                  <span className={faceDetected ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
                    {faceDetected ? 'Detected' : 'Not seen'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <RegisterButton
                  registry={registry}
                  hoveredTargetId={hoveredTargetId}
                  id="cam-preview-toggle"
                  label={preferences.cameraPreviewEnabled ? 'Hide preview' : 'Show preview'}
                  onClick={() =>
                    onUpdatePreferences({
                      cameraPreviewEnabled: !preferences.cameraPreviewEnabled,
                    })
                  }
                  className="h-8 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[11.5px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer whitespace-nowrap"
                >
                  {preferences.cameraPreviewEnabled ? (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{preferences.cameraPreviewEnabled ? 'Hide view' : 'Show view'}</span>
                </RegisterButton>

                <RegisterButton
                  registry={registry}
                  hoveredTargetId={hoveredTargetId}
                  id="cam-stop"
                  label="Stop camera"
                  onClick={onStopCamera}
                  className="h-8 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[11.5px] text-[#F1B4A6] hover:border-[#D4624C] cursor-pointer whitespace-nowrap"
                >
                  <CameraOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Stop</span>
                </RegisterButton>
              </div>
            </section>

            {/* B. INTERACTION MODE */}
            <section className="p-4 space-y-2.5">
              <h2 className="font-display text-[13px] font-semibold text-[#F1EDE4]">
                Interaction mode
              </h2>
              <div className="space-y-1.5">
                {MODE_ORDER.map((mode) => {
                  const profile = OPERATING_MODE_PROFILES[mode];
                  const active = preferences.operatingMode === mode;
                  return (
                    <RegisterButton
                      key={mode}
                      registry={registry}
                      hoveredTargetId={hoveredTargetId}
                      id={`mode-select-${mode}`}
                      label={profile.label}
                      active={active}
                      onClick={() => onSetOperatingMode(mode)}
                      className={`w-full px-3 py-2.5 border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                          : 'border-[rgba(241,237,228,0.08)] bg-[#24231F] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.26)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[13px] font-semibold">
                          {profile.label}
                        </span>
                        {active ? (
                          <span className="text-[11px] font-medium text-[#D8794D]">Active</span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-[#8B927E]">{profile.purpose}</p>
                    </RegisterButton>
                  );
                })}
              </div>
            </section>

            {/* C. QUICK ACTIONS */}
            <section className="p-4 space-y-2.5">
              <h2 className="font-display text-[13px] font-semibold text-[#F1EDE4]">
                Quick actions
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <RegisterButton
                  registry={registry}
                  id="quick-recalibrate"
                  label="Recalibrate"
                  onClick={onRecalibrate}
                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                  <span>Recalibrate</span>
                </RegisterButton>

                <RegisterButton
                  registry={registry}
                  hoveredTargetId={hoveredTargetId}
                  id="quick-pause"
                  label={isPaused ? 'Resume' : 'Pause'}
                  onClick={isPaused ? onResume : onPause}
                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer whitespace-nowrap"
                >
                  {isPaused ? (
                    <Play className="w-3.5 h-3.5 text-[#C6D47B]" aria-hidden="true" />
                  ) : (
                    <Pause className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                  )}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </RegisterButton>

                <RegisterButton
                  registry={registry}
                  hoveredTargetId={hoveredTargetId}
                  id="quick-help"
                  label="Help"
                  onClick={() => onSetHelpOpen(true)}
                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer whitespace-nowrap"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#C6D47B]" aria-hidden="true" />
                  <span>Help</span>
                </RegisterButton>

                <RegisterButton
                  registry={registry}
                  hoveredTargetId={hoveredTargetId}
                  id="quick-settings"
                  label="Settings"
                  onClick={() => onSetSettingsOpen(true)}
                  className="h-9 px-2.5 inline-flex items-center justify-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer whitespace-nowrap"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#8B927E]" aria-hidden="true" />
                  <span>Settings</span>
                </RegisterButton>
              </div>
            </section>

            {/* D. CURRENT ACTIVITY */}
            <section className="p-4 space-y-2">
              <h2 className="font-display text-[13px] font-semibold text-[#F1EDE4]">
                Current activity
              </h2>
              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8B927E]">Gesture</span>
                  <span className="text-[#F1EDE4] truncate">{currentGestureText}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8B927E]">Mode</span>
                  <span className="text-[#F1EDE4]">
                    {OPERATING_MODE_PROFILES[preferences.operatingMode].label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8B927E]">Tracking</span>
                  <span
                    className={
                      isPaused
                        ? 'text-[#D8A256]'
                        : isTrackingLost || !handDetected
                          ? 'text-[#A8A398]'
                          : 'text-[#C6D47B]'
                    }
                  >
                    {trackingStatusText}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[#8B927E]">Selected</span>
                  <span className="text-[#D9D3C7] truncate">{selectedObjectText}</span>
                </div>
              </div>
            </section>
          </aside>
        )}

        {/* Right Contextual Effects Panel (only visible when Effects view is active) */}
        {activeSection === 'effects' ? (
          <aside
            aria-label="PlayCam effects"
            className="pointer-events-auto w-[280px] sm:w-[300px] max-h-[calc(100dvh-116px)] overflow-y-auto bg-[#171715]/94 border border-[rgba(241,237,228,0.12)] p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[rgba(241,237,228,0.08)]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#D8794D]" aria-hidden="true" />
                <h2 className="font-display text-[14px] font-semibold text-[#F1EDE4]">
                  PlayCam Effects
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSetActiveSection('command')}
                className="text-[11.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
              >
                Done
              </button>
            </div>

            {activeEffectId ? (
              <div className="space-y-2 pb-3 border-b border-[rgba(241,237,228,0.08)]">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[#A8A398]">Intensity</span>
                  <span className="font-mono text-[#D9D3C7] tabular-nums">
                    {Math.round(effectIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.05}
                  value={effectIntensity}
                  onChange={(e) => onSetEffectIntensity(parseFloat(e.target.value))}
                  className="w-full accent-[#D8794D] cursor-pointer"
                />
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onResetActiveEffect}
                    className="flex-1 h-8 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[11.5px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetActiveEffect(null)}
                    className="flex-1 h-8 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[11.5px] text-[#F1B4A6] hover:border-[#D4624C] cursor-pointer"
                  >
                    Turn off
                  </button>
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              {ALL_EFFECT_MODULES.map((mod) => {
                const isActive = activeEffectId === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onSetActiveEffect(isActive ? null : mod.id)}
                    className={`w-full px-3 py-2.5 border text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                        : 'border-[rgba(241,237,228,0.08)] bg-[#24231F] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.26)]'
                    }`}
                  >
                    <div className="text-[12.5px] font-medium">{mod.name}</div>
                    <div className="text-[11px] text-[#8B927E] line-clamp-1">{mod.description}</div>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}
      </div>

      {/* ── Contextual Creative Workspace Bar (only on Creative Canvas) ──────── */}
      {activeSection === 'canvas' ? (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2">
          {addMenuOpen ? (
            <div className="bg-[#171715]/96 border border-[rgba(241,237,228,0.16)] p-2 flex flex-wrap justify-center gap-1.5">
              {CANVAS_ADD_KINDS.map((item) => (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => {
                    onAddCanvasObject(item.kind);
                    setAddMenuOpen(false);
                  }}
                  className="px-3 h-8 bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[12px] text-[#F1EDE4] hover:border-[#D8794D] cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}

          {selectedObj ? (
            <div className="bg-[#171715]/96 border border-[rgba(241,237,228,0.16)] p-2 flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const idx = canvasState.objects.findIndex((o) => o.id === selectedObj.id);
                  const next = canvasState.objects[(idx + 1) % canvasState.objects.length];
                  if (next) onSelectCanvasObject(next.id);
                  setCanvasTool('select');
                }}
                className={`h-9 px-3 inline-flex items-center gap-1.5 border text-[12px] cursor-pointer ${
                  canvasTool === 'select'
                    ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                    : 'border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[#D9D3C7]'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Select</span>
              </button>

              <button
                type="button"
                onClick={() => setCanvasTool('move')}
                className={`h-9 px-3 inline-flex items-center gap-1.5 border text-[12px] cursor-pointer ${
                  canvasTool === 'move'
                    ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                    : 'border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[#D9D3C7]'
                }`}
              >
                <Move className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Move</span>
              </button>

              {canvasTool === 'move' ? (
                <div className="flex items-center gap-1 px-1">
                  <button
                    type="button"
                    aria-label="Move left"
                    onClick={() =>
                      onUpdateCanvasObject(selectedObj.id, {
                        position: [
                          selectedObj.position[0] - 0.35,
                          selectedObj.position[1],
                          selectedObj.position[2],
                        ],
                      })
                    }
                    className="w-8 h-8 inline-flex items-center justify-center bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[#F1EDE4] hover:border-[#C6D47B] cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Move right"
                    onClick={() =>
                      onUpdateCanvasObject(selectedObj.id, {
                        position: [
                          selectedObj.position[0] + 0.35,
                          selectedObj.position[1],
                          selectedObj.position[2],
                        ],
                      })
                    }
                    className="w-8 h-8 inline-flex items-center justify-center bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[#F1EDE4] hover:border-[#C6D47B] cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setCanvasTool('resize')}
                className={`h-9 px-3 inline-flex items-center gap-1.5 border text-[12px] cursor-pointer ${
                  canvasTool === 'resize'
                    ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                    : 'border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[#D9D3C7]'
                }`}
              >
                <Box className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resize</span>
              </button>

              {canvasTool === 'resize' ? (
                <div className="flex items-center gap-1 px-1">
                  <button
                    type="button"
                    aria-label="Shrink object"
                    onClick={() =>
                      onUpdateCanvasObject(selectedObj.id, { scale: selectedObj.scale - 0.15 })
                    }
                    className="w-8 h-8 inline-flex items-center justify-center bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[#F1EDE4] hover:border-[#C6D47B] cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Enlarge object"
                    onClick={() =>
                      onUpdateCanvasObject(selectedObj.id, { scale: selectedObj.scale + 0.15 })
                    }
                    className="w-8 h-8 inline-flex items-center justify-center bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[#F1EDE4] hover:border-[#C6D47B] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setCanvasTool('rotate');
                  onUpdateCanvasObject(selectedObj.id, {
                    rotation: [
                      selectedObj.rotation[0],
                      selectedObj.rotation[1] + 0.45,
                      selectedObj.rotation[2],
                    ],
                  });
                }}
                className={`h-9 px-3 inline-flex items-center gap-1.5 border text-[12px] cursor-pointer ${
                  canvasTool === 'rotate'
                    ? 'border-[#D8794D] bg-[#D8794D]/14 text-[#F1EDE4]'
                    : 'border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[#D9D3C7]'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rotate</span>
              </button>

              {confirmDeleteId === selectedObj.id ? (
                <div className="flex items-center gap-1 pl-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCanvasObject(selectedObj.id);
                      setConfirmDeleteId(null);
                    }}
                    className="h-9 px-3 bg-[#D4624C] text-[#171715] text-[12px] font-semibold cursor-pointer"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-9 px-2.5 bg-[#24231F] border border-[rgba(241,237,228,0.12)] text-[12px] text-[#A8A398] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedObj.id)}
                  className="h-9 px-3 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.10)] bg-[#24231F] text-[12px] text-[#F1B4A6] hover:border-[#D4624C] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setAddMenuOpen((v) => !v)}
                className="h-9 px-3 inline-flex items-center gap-1.5 bg-[#D8794D] text-[#171715] text-[12px] font-semibold hover:bg-[#E38C63] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className="h-10 px-5 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[13px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add object</span>
            </button>
          )}
        </div>
      ) : null}

      {/* ── Gentle Tracking-Loss Banner (plain language, auto-clears) ────────── */}
      {isTrackingLost && !isPaused ? (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="px-5 py-2.5 bg-[#171715]/95 border border-[#D8794D]/55 text-[13px] text-[#F1EDE4]">
            Hand not detected. Move your hand into the camera view.
          </div>
        </div>
      ) : null}

      {/* ── Quiet Bottom Hint (hidden while Quick Menu or Canvas toolbar open) ── */}
      {!navMenuOpen && activeSection !== 'canvas' && !isTrackingLost && !isPaused ? (
        <footer className="pointer-events-none h-10 px-6 flex items-center justify-between text-[12px] text-[#8B927E]">
          <span>Show open palm for Quick Menu · Press H for help</span>
          <span>Mouse &amp; keyboard always active</span>
        </footer>
      ) : null}

      {/* ── Calm Paused Overlay ──────────────────────────────────────────────── */}
      {isPaused ? (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#171715]/58 pointer-events-auto">
          <div className="bg-[#171715]/96 border border-[rgba(241,237,228,0.16)] px-8 py-7 text-center space-y-4 max-w-sm">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
              Controls paused
            </h2>
            <p className="text-[13.5px] text-[#A8A398]">
              Hand and gesture actions are paused. You can still use your mouse or keyboard.
            </p>
            <div className="pt-1 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onResume}
                className="h-10 px-5 inline-flex items-center gap-2 bg-[#C6D47B] text-[#171715] text-[13px] font-semibold hover:bg-[#D4DF92] cursor-pointer"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                <span>Resume Controls</span>
              </button>
              <button
                type="button"
                onClick={onStopCamera}
                className="h-10 px-4 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12.5px] text-[#D9D3C7] hover:border-[#D4624C] cursor-pointer"
              >
                Stop camera
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Pending Destructive Action Confirmation ──────────────────────────── */}
      {pendingConfirmation ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#171715]/74 p-4 pointer-events-auto">
          <div className="w-full max-w-sm bg-[#171715] border border-[#D8794D]/60 p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-[#F1EDE4]">
              {pendingConfirmation.label}
            </h3>
            <p className="text-[13px] text-[#A8A398]">{pendingConfirmation.description}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCancelConfirmation}
                className="h-9 px-4 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12.5px] text-[#D9D3C7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onAcceptConfirmation}
                className="h-9 px-4 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold cursor-pointer"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ── Predictable Floating Quick Menu (5 items only) ───────────────────── */}
      <AirQuickMenu
        open={navMenuOpen}
        isPaused={isPaused}
        activeSection={activeSection}
        settingsOpen={settingsOpen}
        registry={registry}
        hoveredTargetId={hoveredTargetId}
        reducedMotion={preferences.reducedMotion}
        onSelectHome={() => {
          onSetSettingsOpen(false);
          onSetActiveSection('command');
        }}
        onSelectCreative={() => {
          onSetSettingsOpen(false);
          onSetActiveSection('canvas');
        }}
        onSelectEffects={() => {
          onSetSettingsOpen(false);
          onSetActiveSection('effects');
        }}
        onSelectSettings={() => onSetSettingsOpen(true)}
        onTogglePause={() => {
          if (isPaused) onResume();
          else onPause();
        }}
        onClose={() => onSetNavMenuOpen(false)}
      />

      {/* ── Visual Gesture Help Modal (with SVG hand illustrations) ─────────── */}
      <AirGestureHelpModal
        open={helpOpen}
        registry={registry}
        hoveredTargetId={hoveredTargetId}
        reducedMotion={preferences.reducedMotion}
        onClose={() => onSetHelpOpen(false)}
        onOpenGuidedPractice={onOpenTutorial}
      />

      {/* ── Two-Level Settings Drawer (Basic + Advanced + Diagnostics) ──────── */}
      <AirSettingsDrawer
        open={settingsOpen}
        snapshot={snapshot}
        onClose={() => onSetSettingsOpen(false)}
        onUpdatePreferences={onUpdatePreferences}
        onSwitchDevice={onSwitchDevice}
        onChangeResolution={onChangeResolution}
        onRecalibrate={onRecalibrate}
        onRecalibrateNeutralHead={onRecalibrateNeutralHead}
        onClearCalibration={onClearCalibration}
        onResetAllSettings={onResetAllSettings}
        onUpdateGestureMapping={onUpdateGestureMapping}
        onResetGestureMappings={onResetGestureMappings}
      />
    </div>
  );
}
