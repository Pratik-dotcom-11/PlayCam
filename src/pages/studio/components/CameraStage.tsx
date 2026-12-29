import {
  Camera,
  CameraOff,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CameraCapabilitySnapshot, CameraState } from '../../../core/types';
import { RESOLUTION_PRESETS } from '../catalog';
import type { ResolutionPreset, StudioEffectItem } from '../types';

interface CameraStageProps {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly cameraState: CameraState;
  readonly capabilities: CameraCapabilitySnapshot;
  readonly fps: number | null;
  readonly mirrored: boolean;
  readonly resolution: ResolutionPreset;
  readonly activeEffect: StudioEffectItem;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onToggleMirror: () => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onChangeResolution: (preset: ResolutionPreset) => void;
}

function getCameraStatusLabel(status: CameraState['status']): string {
  switch (status) {
    case 'active':
      return 'Live';
    case 'initializing':
      return 'Starting';
    case 'paused':
      return 'Paused';
    case 'denied':
      return 'Permission denied';
    case 'unavailable':
      return 'Unavailable';
    case 'error':
      return 'Error';
    default:
      return 'Stopped';
  }
}

export function CameraStage({
  videoRef,
  cameraState,
  capabilities,
  fps,
  mirrored,
  resolution,
  activeEffect,
  onStart,
  onStop,
  onToggleMirror,
  onSwitchDevice,
  onChangeResolution,
}: CameraStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsNotice, setFsNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
      setFsNotice(null);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    setFsNotice(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      setFsNotice('Fullscreen is blocked by this browser or frame.');
      window.setTimeout(() => setFsNotice(null), 3500);
    }
  };

  const isActive = cameraState.status === 'active';
  const isStarting = cameraState.status === 'initializing';
  const statusLabel = getCameraStatusLabel(cameraState.status);

  const cycleDevice = () => {
    const devices = cameraState.availableDevices;
    if (devices.length < 2) return;
    const currentIndex = devices.findIndex((d) => d.deviceId === cameraState.activeDeviceId);
    const next = devices[(currentIndex + 1) % devices.length];
    onSwitchDevice(next.deviceId);
  };

  return (
    <section
      ref={stageRef}
      aria-label="Live camera workspace"
      className="relative flex-1 min-h-[360px] rounded-2xl border border-white/[0.08] bg-[#04060B] overflow-hidden flex flex-col"
    >
      {/* Floating status indicators along top edge */}
      <div className="relative z-20 p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-[#04060B]/92 via-[#04060B]/60 to-transparent">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-medium text-[#F4F6FA]">
            Camera:{' '}
            <span className={isActive ? 'text-[#34D399]' : 'text-[#9BA5B7]'}>
              {statusLabel}
            </span>
          </span>
          <span className="text-[#475569]" aria-hidden="true">·</span>
          <span className="text-[#9BA5B7]">
            FPS:{' '}
            <span className="font-mono tabular-nums text-[#F4F6FA]">
              {isActive && fps !== null ? fps : '—'}
            </span>
          </span>
          <span className="text-[#475569]" aria-hidden="true">·</span>
          <span className="text-[#9BA5B7]">
            Resolution:{' '}
            <span className="font-mono tabular-nums text-[#F4F6FA]">
              {isActive && cameraState.width > 0
                ? `${cameraState.width}×${cameraState.height}`
                : '—'}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9BA5B7]">
          <span>
            Tracking: <span className="text-[#CBD5E1]">Off (Phase 3)</span>
          </span>
          <span className="text-[#475569]" aria-hidden="true">·</span>
          <span>
            Model: <span className="text-[#CBD5E1]">Not loaded</span>
          </span>
        </div>
      </div>

      {/* Central live webcam canvas area */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${mirrored ? '-scale-x-100' : ''}`}
        />

        {fsNotice ? (
          <div
            role="status"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-lg bg-[#090B12]/90 border border-[#FBBF24]/40 text-xs text-[#FDE68A] whitespace-nowrap"
          >
            {fsNotice}
          </div>
        ) : null}

        {isActive ? (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3.5 py-1.5 rounded-lg bg-[#06070B]/80 border border-white/10 text-xs text-[#CBD5E1] whitespace-nowrap max-w-[92%] truncate">
            Active effect:{' '}
            <span className="text-[#22D3EE] font-medium">{activeEffect.name}</span>
            <span className="mx-2 text-[#475569]" aria-hidden="true">·</span>
            <span>Rendering scheduled for {activeEffect.targetPhase}</span>
          </div>
        ) : (
          <div className="relative z-10 max-w-md px-6 text-center">
            <div className="mx-auto w-14 h-14 rounded-2xl border border-white/10 bg-[#0C1018] flex items-center justify-center text-[#9BA5B7] mb-5">
              {cameraState.status === 'denied' || cameraState.status === 'error' ? (
                <CameraOff className="w-6 h-6 text-[#FBBF24]" aria-hidden="true" />
              ) : (
                <Camera className="w-6 h-6 text-[#22D3EE]" aria-hidden="true" />
              )}
            </div>

            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#F4F6FA]">
              {isStarting
                ? 'Requesting camera access…'
                : cameraState.status === 'denied'
                  ? 'Camera permission blocked'
                  : cameraState.status === 'unavailable'
                    ? 'Camera unavailable'
                    : cameraState.status === 'error'
                      ? 'Could not start camera'
                      : 'Ready to connect your camera'}
            </h1>

            <p className="mt-2.5 text-sm leading-relaxed text-[#9BA5B7]">
              {cameraState.errorMessage
                ? cameraState.errorMessage
                : !capabilities.supported && capabilities.reason
                  ? capabilities.reason
                  : 'Click Start Camera to preview your real webcam feed. Computer vision tracking and real-time effect rendering will be integrated starting in Phase 3.'}
            </p>

            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStart}
                disabled={isStarting || !capabilities.supported}
                className="px-5 py-2.5 min-h-[42px] inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] text-[#06070B] text-sm font-semibold hover:bg-[#67E8F9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{isStarting ? 'Starting…' : 'Start Camera'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom floating camera controls bar */}
      <div className="relative z-20 p-3 sm:p-4 border-t border-white/[0.08] bg-[#080B12]/95 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {isActive ? (
            <button
              type="button"
              onClick={onStop}
              className="px-4 py-2 min-h-[38px] inline-flex items-center gap-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5] text-xs font-semibold hover:bg-[#EF4444]/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Stop Camera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStart}
              disabled={isStarting || !capabilities.supported}
              className="px-4 py-2 min-h-[38px] inline-flex items-center gap-2 rounded-lg bg-[#22D3EE] text-[#06070B] text-xs font-semibold hover:bg-[#67E8F9] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Camera</span>
            </button>
          )}

          <button
            type="button"
            onClick={cycleDevice}
            disabled={cameraState.availableDevices.length < 2}
            title={
              cameraState.availableDevices.length < 2
                ? 'Connect a second camera to switch devices'
                : 'Switch to next camera'
            }
            className="px-3 py-2 min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1119] text-xs font-medium text-[#F4F6FA] hover:border-[#22D3EE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch</span>
          </button>

          <button
            type="button"
            onClick={onToggleMirror}
            aria-pressed={mirrored}
            className={`px-3 py-2 min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mirrored
                ? 'border-[#22D3EE]/60 bg-[#22D3EE]/12 text-[#22D3EE]'
                : 'border-white/10 bg-[#0E1119] text-[#F4F6FA] hover:border-white/25'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mirror</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="studio-resolution-select" className="sr-only">
            Camera resolution
          </label>
          <select
            id="studio-resolution-select"
            value={resolution.id}
            onChange={(e) => {
              const found = RESOLUTION_PRESETS.find((r) => r.id === e.target.value);
              if (found) onChangeResolution(found);
            }}
            className="px-2.5 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs text-[#F4F6FA] font-mono cursor-pointer"
          >
            {RESOLUTION_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#0E1119] text-[#F4F6FA] hover:border-[#22D3EE] transition-colors cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
