import {
  Camera,
  CameraOff,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  FlipHorizontal2,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCw,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CaptureStatusMessage } from '../../../capture';
import type {
  CameraCapabilitySnapshot,
  CameraState,
  GestureConfig,
  GestureFrameSnapshot,
  VisionStatusSnapshot,
  VisionTaskKind,
} from '../../../core/types';
import { GESTURE_LABELS } from '../../../gestures';
import { RESOLUTION_PRESETS } from '../catalog';
import type { ResolutionPreset, StudioEffectItem } from '../types';
import { GestureDebugPanel } from './GestureDebugPanel';

interface CameraStageProps {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  readonly cameraState: CameraState;
  readonly capabilities: CameraCapabilitySnapshot;
  readonly fps: number | null;
  readonly mirrored: boolean;
  readonly brightness: number;
  readonly resolution: ResolutionPreset;
  readonly activeEffect: StudioEffectItem;
  readonly activeTasks: readonly VisionTaskKind[];
  readonly visionStatus: VisionStatusSnapshot;
  readonly gestureSnapshot: GestureFrameSnapshot | null;
  readonly gestureConfig: GestureConfig;
  readonly showGestureDebug: boolean;
  readonly isRecording: boolean;
  readonly recordingSeconds: number;
  readonly maxRecordingSeconds: number;
  readonly recordingSupported: boolean;
  readonly recordingFormatLabel: string | null;
  readonly captureMessage: CaptureStatusMessage | null;
  readonly showFirstUseGuide: boolean;
  readonly fullscreenTriggerNonce: number;
  readonly effectsOpen: boolean;
  readonly inspectorOpen: boolean;
  readonly onToggleEffects: () => void;
  readonly onToggleInspector: () => void;
  readonly onStepEffect: (delta: number) => void;
  readonly onDismissGuide: () => void;
  readonly onCloseGestureDebug: () => void;
  readonly onRetryModel: () => void;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onRestart: () => void;
  readonly onToggleMirror: () => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onChangeResolution: (preset: ResolutionPreset) => void;
  readonly onScreenshot: () => void;
  readonly onToggleRecording: () => void;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function CameraStage({
  videoRef,
  overlayCanvasRef,
  cameraState,
  capabilities,
  fps,
  mirrored,
  brightness,
  resolution,
  activeEffect,
  activeTasks,
  visionStatus,
  gestureSnapshot,
  gestureConfig,
  showGestureDebug,
  isRecording,
  recordingSeconds,
  maxRecordingSeconds,
  recordingSupported,
  recordingFormatLabel,
  captureMessage,
  showFirstUseGuide,
  fullscreenTriggerNonce,
  effectsOpen,
  inspectorOpen,
  onToggleEffects,
  onToggleInspector,
  onStepEffect,
  onDismissGuide,
  onCloseGestureDebug,
  onRetryModel,
  onStart,
  onStop,
  onRestart,
  onToggleMirror,
  onSwitchDevice,
  onChangeResolution,
  onScreenshot,
  onToggleRecording,
}: CameraStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const fsNoticeTimerRef = useRef<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsNotice, setFsNotice] = useState<string | null>(null);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
      setFsNotice(null);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (fsNoticeTimerRef.current !== null) {
        window.clearTimeout(fsNoticeTimerRef.current);
        fsNoticeTimerRef.current = null;
      }
    };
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
      if (fsNoticeTimerRef.current !== null) {
        window.clearTimeout(fsNoticeTimerRef.current);
      }
      fsNoticeTimerRef.current = window.setTimeout(() => {
        fsNoticeTimerRef.current = null;
        setFsNotice(null);
      }, 3500);
    }
  };

  useEffect(() => {
    if (fullscreenTriggerNonce > 0) {
      void toggleFullscreen();
    }
  }, [fullscreenTriggerNonce]);

  const isActive = cameraState.status === 'active';
  const isStarting = cameraState.status === 'initializing';
  const modelLoading = activeTasks.some((t) => visionStatus.modelStates[t] === 'loading');
  const activeGestureLabel = gestureSnapshot?.primaryGesture
    ? GESTURE_LABELS[gestureSnapshot.primaryGesture]
    : null;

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
      className="relative flex-1 min-h-0 bg-[#0D0D0B] overflow-hidden select-none"
    >
      {/* Full-bleed edge-to-edge camera video + tracking overlay canvas */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          filter: Math.abs(brightness - 1) > 0.01 ? `brightness(${brightness})` : undefined,
        }}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
          isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        } ${mirrored ? '-scale-x-100' : ''}`}
      />

      <canvas
        ref={overlayCanvasRef}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full pointer-events-none z-10 transition-opacity duration-200 ${
          isActive ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Restrained viewfinder corner framing brackets */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-4 sm:inset-6 z-10 transition-opacity duration-300 ${
          isActive ? 'opacity-40' : 'opacity-85'
        }`}
      >
        <span className="absolute top-0 left-0 w-4 h-4 border-t border-l border-[rgba(241,237,228,0.22)]" />
        <span className="absolute top-0 right-0 w-4 h-4 border-t border-r border-[rgba(241,237,228,0.22)]" />
        <span className="absolute bottom-0 left-0 w-4 h-4 border-b border-l border-[rgba(241,237,228,0.22)]" />
        <span className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-[rgba(241,237,228,0.22)]" />
      </div>

      {/* Ultra-quiet top-left live monitor whisper (replaces noisy top bar) */}
      {isActive ? (
        <div className="pointer-events-none absolute top-3.5 left-4 z-20 flex items-center gap-2">
          <div className="px-2.5 py-1 bg-[#141412]/80 border border-[rgba(241,237,228,0.10)] flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#D9D3C7]">
            <span className="w-1.5 h-1.5 bg-[#C6D47B]" aria-hidden="true" />
            <span>{fps !== null ? `${fps} fps` : 'Live'}</span>
            {cameraState.width > 0 ? (
              <span className="hidden sm:inline text-[#787469]">
                {cameraState.width}×{cameraState.height}
              </span>
            ) : null}
            {modelLoading ? (
              <span className="text-[#D8A256]">Loading model…</span>
            ) : null}
          </div>

          {activeGestureLabel ? (
            <div className="px-2.5 py-1 bg-[#141412]/85 border border-[#C6D47B]/45 text-[11px] font-medium text-[#C6D47B]">
              {activeGestureLabel}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Top-center status / capture / error notices */}
      {fsNotice ? (
        <div
          role="status"
          className="absolute top-3.5 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 bg-[#161513]/95 border border-[#D8A256]/55 text-[12px] text-[#F1EDE4] whitespace-nowrap"
        >
          {fsNotice}
        </div>
      ) : null}

      {captureMessage ? (
        <div
          role={captureMessage.kind === 'error' ? 'alert' : 'status'}
          className={`absolute top-3.5 left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-3.5 py-1.5 bg-[#161513]/95 border text-[12px] truncate ${
            captureMessage.kind === 'error'
              ? 'border-[#D4624C]/65 text-[#F1B4A6]'
              : captureMessage.kind === 'success'
                ? 'border-[#C6D47B]/65 text-[#C6D47B]'
                : 'border-[#D8794D]/65 text-[#F1EDE4]'
          }`}
        >
          {captureMessage.text}
        </div>
      ) : null}

      {isActive && visionStatus.errorMessage ? (
        <div
          role="alert"
          className="absolute top-14 left-1/2 -translate-x-1/2 z-30 max-w-[90%] px-4 py-2 bg-[#161513]/95 border border-[#D4624C]/65 text-[12px] text-[#F1B4A6] flex items-center gap-3"
        >
          <span className="truncate">{visionStatus.errorMessage}</span>
          <button
            type="button"
            onClick={onRetryModel}
            className="text-[#F1EDE4] underline underline-offset-2 whitespace-nowrap cursor-pointer shrink-0 hover:text-[#D8794D]"
          >
            Retry
          </button>
        </div>
      ) : null}

      {showGestureDebug ? (
        <GestureDebugPanel
          snapshot={gestureSnapshot}
          config={gestureConfig}
          onClose={onCloseGestureDebug}
        />
      ) : null}

      {/* Idle editorial prompt */}
      {!isActive ? (
        <div className="relative z-10 w-full h-full flex flex-col justify-between p-6 sm:p-10 pb-24">
          <div aria-hidden="true" />

          <div className="max-w-md mx-auto w-full text-left">
            <div className="flex items-center gap-2 text-[11.5px] text-[#8B927E] mb-3.5">
              {cameraState.status === 'denied' || cameraState.status === 'error' ? (
                <CameraOff className="w-3.5 h-3.5 text-[#D8A256]" aria-hidden="true" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
              )}
              <span>Camera monitor</span>
            </div>

            <h1 className="font-display text-[clamp(1.4rem,2.6vw,2.1rem)] font-bold tracking-[-0.035em] leading-[1.08] text-[#F1EDE4]">
              {isStarting ? (
                'Requesting camera access…'
              ) : cameraState.status === 'denied' ? (
                'Camera permission blocked'
              ) : cameraState.status === 'unavailable' ? (
                'Camera unavailable'
              ) : cameraState.status === 'error' ? (
                'Could not start camera'
              ) : (
                <>
                  Start your camera
                  <span className="block font-normal tracking-[-0.02em] text-[#D8794D]">
                    to begin tracking.
                  </span>
                </>
              )}
            </h1>

            <p className="mt-3 text-[13px] leading-[1.65] text-[#A8A398] max-w-[40ch]">
              {cameraState.errorMessage
                ? cameraState.errorMessage
                : !capabilities.supported && capabilities.reason
                  ? capabilities.reason
                  : 'Allow camera access to run real-time landmark tracking, gestures, and visual effects directly inside your browser.'}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={onStart}
                disabled={isStarting || !capabilities.supported}
                title="Start camera (Space)"
                className="px-6 h-10 inline-flex items-center gap-2 bg-[#D8794D] text-[#141412] text-[13px] font-semibold hover:bg-[#E38C63] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{isStarting ? 'Starting…' : 'Start Camera'}</span>
              </button>

              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#787469]">
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span>Local-only processing</span>
              </span>
            </div>
          </div>

          {showFirstUseGuide ? (
            <div className="max-w-3xl mx-auto w-full pt-3 border-t border-[rgba(241,237,228,0.08)] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[#787469]">
              <span>
                <kbd className="font-mono text-[#D9D3C7]">Space</kbd> camera ·{' '}
                <kbd className="font-mono text-[#D9D3C7]">[</kbd>{' '}
                <kbd className="font-mono text-[#D9D3C7]">]</kbd> effects ·{' '}
                <kbd className="font-mono text-[#D9D3C7]">E</kbd> library ·{' '}
                <kbd className="font-mono text-[#D9D3C7]">I</kbd> inspector ·{' '}
                <kbd className="font-mono text-[#D9D3C7]">S</kbd> snap ·{' '}
                <kbd className="font-mono text-[#D9D3C7]">?</kbd> help
              </span>
              <button
                type="button"
                onClick={onDismissGuide}
                className="text-[#A8A398] hover:text-[#F1EDE4] cursor-pointer whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          ) : (
            <div aria-hidden="true" />
          )}
        </div>
      ) : null}

      {/* Single unified floating studio control bar */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100%-1.5rem)] bg-[#141412]/94 border border-[rgba(241,237,228,0.14)] shadow-[0_18px_48px_rgba(0,0,0,0.65)] px-1.5 py-1.5 flex items-center gap-1 overflow-x-auto">
        {/* Camera transport */}
        {isActive ? (
          <button
            type="button"
            onClick={onStop}
            title="Stop camera (Space)"
            className="px-3 h-8 inline-flex items-center gap-1.5 bg-[#D4624C]/16 border border-[#D4624C]/50 text-[#F1B4A6] text-[11.5px] font-medium hover:bg-[#D4624C]/26 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStart}
            disabled={isStarting || !capabilities.supported}
            title="Start camera (Space)"
            className="px-3 h-8 inline-flex items-center gap-1.5 bg-[#D8794D] text-[#141412] text-[11.5px] font-semibold hover:bg-[#E38C63] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Start</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRestart}
          disabled={!isActive && cameraState.status !== 'error'}
          title="Restart camera stream"
          aria-label="Restart camera stream"
          className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        {cameraState.availableDevices.length > 1 ? (
          <button
            type="button"
            onClick={cycleDevice}
            title="Switch to next camera"
            aria-label="Switch camera"
            className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D] transition-colors cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="button"
          onClick={onToggleMirror}
          aria-pressed={mirrored}
          title="Toggle mirror preview (M)"
          aria-label="Toggle mirror preview"
          className={`px-2.5 h-8 inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            mirrored
              ? 'bg-[#C6D47B]/12 text-[#C6D47B]'
              : 'text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D]'
          }`}
        >
          <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden lg:inline">Mirror</span>
        </button>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[rgba(241,237,228,0.10)] shrink-0"
        />

        {/* Quick Effect Stepper & Browser Trigger */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onStepEffect(-1)}
            title="Previous effect ([)"
            aria-label="Previous effect"
            className="w-7 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D] transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onToggleEffects}
            aria-expanded={effectsOpen}
            title="Open effect library (E)"
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 text-[11.5px] font-medium tracking-[-0.01em] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              effectsOpen
                ? 'bg-[#D8794D]/16 text-[#F1EDE4]'
                : 'text-[#F1EDE4] hover:bg-[#22211D]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#D8794D] shrink-0" aria-hidden="true" />
            <span className="max-w-[116px] truncate">{activeEffect.name}</span>
          </button>

          <button
            type="button"
            onClick={() => onStepEffect(1)}
            title="Next effect (])"
            aria-label="Next effect"
            className="w-7 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D] transition-colors cursor-pointer shrink-0"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px bg-[rgba(241,237,228,0.10)] shrink-0"
        />

        {/* Capture, Tuning, Resolution & Fullscreen */}
        <button
          type="button"
          onClick={onScreenshot}
          disabled={!isActive}
          title="Capture PNG screenshot locally (S)"
          aria-label="Capture screenshot"
          className="px-2.5 h-8 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#D9D3C7] hover:text-[#F1EDE4] hover:bg-[#22211D] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden md:inline">Snap</span>
        </button>

        <button
          type="button"
          onClick={onToggleRecording}
          disabled={!isActive || !recordingSupported}
          aria-pressed={isRecording}
          title={
            !recordingSupported
              ? 'Video recording not supported in this browser'
              : isRecording
                ? 'Stop recording and save locally (R)'
                : `Record short ${recordingFormatLabel ?? ''} clip up to ${maxRecordingSeconds}s (R)`
          }
          className={`px-2.5 h-8 inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-30 disabled:cursor-not-allowed ${
            isRecording
              ? 'bg-[#D4624C]/22 text-[#F1B4A6]'
              : 'text-[#D9D3C7] hover:text-[#F1EDE4] hover:bg-[#22211D]'
          }`}
        >
          {isRecording ? (
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
          ) : (
            <Circle className="w-3 h-3 fill-[#D4624C] text-[#D4624C]" aria-hidden="true" />
          )}
          <span className="hidden md:inline font-mono tabular-nums">
            {isRecording ? formatSeconds(recordingSeconds) : 'Rec'}
          </span>
        </button>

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
          className="hidden sm:block h-8 px-2 bg-[#1D1C19] border border-[rgba(241,237,228,0.10)] text-[11px] text-[#D9D3C7] font-mono cursor-pointer hover:border-[#D8794D]/75 focus:border-[#D8794D] focus:outline-none shrink-0"
        >
          {RESOLUTION_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onToggleInspector}
          aria-pressed={inspectorOpen}
          title="Tune parameters & tracking (I)"
          aria-label="Toggle inspector"
          className={`w-8 h-8 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
            inspectorOpen
              ? 'bg-[#D8794D]/16 text-[#D8794D]'
              : 'text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={toggleFullscreen}
          title="Toggle fullscreen (F)"
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#22211D] transition-colors cursor-pointer shrink-0"
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </section>
  );
}
