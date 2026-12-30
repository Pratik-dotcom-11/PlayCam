import {
  Camera,
  CameraOff,
  Circle,
  Download,
  FlipHorizontal2,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCw,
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

function getCameraStatusLabel(status: CameraState['status']): string {
  switch (status) {
    case 'active':
      return 'Live';
    case 'initializing':
      return 'Starting';
    case 'paused':
      return 'Paused';
    case 'denied':
      return 'Denied';
    case 'unavailable':
      return 'Unavailable';
    case 'error':
      return 'Error';
    default:
      return 'Standby';
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getModelSummary(
  activeTasks: readonly VisionTaskKind[],
  visionStatus: VisionStatusSnapshot,
): { label: string; colorClass: string } {
  if (activeTasks.length === 0) {
    return { label: 'Bypass', colorClass: 'text-[#8B927E]' };
  }
  const states = activeTasks.map((t) => visionStatus.modelStates[t]);
  if (states.some((s) => s === 'loading')) {
    return { label: 'Loading…', colorClass: 'text-[#D8A256]' };
  }
  if (states.some((s) => s === 'error')) {
    return { label: 'Error', colorClass: 'text-[#D4624C]' };
  }
  if (states.every((s) => s === 'ready')) {
    const delegate = visionStatus.delegateUsed ? ` (${visionStatus.delegateUsed})` : '';
    return { label: `Ready${delegate}`, colorClass: 'text-[#C6D47B]' };
  }
  return { label: 'Standby', colorClass: 'text-[#8B927E]' };
}

function getTrackingSummary(
  cameraActive: boolean,
  activeTasks: readonly VisionTaskKind[],
  visionStatus: VisionStatusSnapshot,
): { label: string; colorClass: string } {
  if (!cameraActive || activeTasks.length === 0) {
    return { label: 'Off', colorClass: 'text-[#8B927E]' };
  }
  const states = activeTasks.map((t) => visionStatus.modelStates[t]);
  if (states.some((s) => s === 'loading')) {
    return { label: 'Initializing', colorClass: 'text-[#D8A256]' };
  }
  if (states.some((s) => s === 'error')) {
    return { label: 'Error', colorClass: 'text-[#D4624C]' };
  }
  const found: string[] = [];
  if (visionStatus.handsDetected > 0) found.push(`${visionStatus.handsDetected} hand`);
  if (visionStatus.facesDetected > 0) found.push(`${visionStatus.facesDetected} face`);
  if (visionStatus.posesDetected > 0) found.push(`${visionStatus.posesDetected} body`);

  if (found.length > 0) {
    return { label: found.join(', '), colorClass: 'text-[#C6D47B]' };
  }
  if (visionStatus.trackingLost) {
    return { label: 'Searching…', colorClass: 'text-[#D9D3C7]' };
  }
  return { label: 'Active', colorClass: 'text-[#C6D47B]' };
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
  const statusLabel = getCameraStatusLabel(cameraState.status);
  const modelInfo = getModelSummary(activeTasks, visionStatus);
  const trackingInfo = getTrackingSummary(isActive, activeTasks, visionStatus);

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
      className="relative flex-1 min-h-[340px] bg-[#121210] overflow-hidden flex flex-col"
    >
      {/* Slim unboxed status readout bar */}
      <div className="relative z-20 min-h-[36px] px-3.5 sm:px-4 border-b border-[rgba(241,237,228,0.08)] bg-[#171715] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px]">
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 text-[#A8A398]">
            {isActive ? (
              <span className="w-1.5 h-1.5 rounded-full bg-[#C6D47B]" aria-hidden="true" />
            ) : null}
            <span className={isActive ? 'text-[#C6D47B] font-medium' : 'text-[#F1EDE4]'}>
              {statusLabel}
            </span>
          </span>
          <span className="text-[rgba(241,237,228,0.16)]" aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#F1EDE4]">
            {isActive && fps !== null ? `${fps} fps` : '— fps'}
          </span>
          <span className="hidden sm:inline text-[rgba(241,237,228,0.16)]" aria-hidden="true">·</span>
          <span className="hidden sm:inline font-mono tabular-nums text-[#A8A398]">
            {isActive && cameraState.width > 0
              ? `${cameraState.width}×${cameraState.height}`
              : resolution.label}
          </span>
          {isRecording ? (
            <>
              <span className="text-[rgba(241,237,228,0.16)]" aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-[#D4624C]">
                REC {formatSeconds(recordingSeconds)} / {formatSeconds(maxRecordingSeconds)}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex items-center gap-2.5 text-[#8B927E] whitespace-nowrap">
          <span>
            Track <span className={trackingInfo.colorClass}>{trackingInfo.label}</span>
          </span>
          <span className="text-[rgba(241,237,228,0.16)]" aria-hidden="true">·</span>
          <span>
            Model <span className={modelInfo.colorClass}>{modelInfo.label}</span>
          </span>
          {isActive && visionStatus.inferenceMs !== null ? (
            <>
              <span className="hidden sm:inline text-[rgba(241,237,228,0.16)]" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-mono tabular-nums text-[#A8A398]">
                {visionStatus.inferenceMs} ms
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Central edge-to-edge live webcam + overlay monitor */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden bg-[#0F0F0D]">
        {/* Restrained optical framing hairlines when idle */}
        {!isActive ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-4 sm:inset-6">
            <span className="absolute top-0 left-0 w-4 h-4 border-t border-l border-[rgba(241,237,228,0.18)]" />
            <span className="absolute top-0 right-0 w-4 h-4 border-t border-r border-[rgba(241,237,228,0.18)]" />
            <span className="absolute bottom-0 left-0 w-4 h-4 border-b border-l border-[rgba(241,237,228,0.18)]" />
            <span className="absolute bottom-0 right-0 w-4 h-4 border-b border-r border-[rgba(241,237,228,0.18)]" />
          </div>
        ) : null}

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

        {/* Status / Capture / Fullscreen feedback notices */}
        {fsNotice ? (
          <div
            role="status"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 bg-[#1C1B18]/95 border border-[#D8A256]/55 text-[12px] text-[#F1EDE4] whitespace-nowrap"
          >
            {fsNotice}
          </div>
        ) : null}

        {captureMessage ? (
          <div
            role={captureMessage.kind === 'error' ? 'alert' : 'status'}
            className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] px-3.5 py-1.5 bg-[#1C1B18]/95 border text-[12px] truncate ${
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
            className="absolute top-12 left-1/2 -translate-x-1/2 z-30 max-w-[92%] px-4 py-2 bg-[#1C1B18]/95 border border-[#D4624C]/65 text-[12px] text-[#F1B4A6] flex items-center gap-3"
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

        {!isActive ? (
          <div className="relative z-10 w-full h-full flex flex-col justify-between p-6 sm:p-10">
            <div aria-hidden="true" />

            <div className="max-w-md mx-auto w-full text-left">
              <div className="flex items-center gap-2.5 text-[11.5px] text-[#8B927E] mb-4">
                {cameraState.status === 'denied' || cameraState.status === 'error' ? (
                  <CameraOff className="w-3.5 h-3.5 text-[#D8A256]" aria-hidden="true" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[#D8794D]" aria-hidden="true" />
                )}
                <span>Camera monitor</span>
              </div>

              <h1 className="font-display text-[clamp(1.85rem,3.2vw,2.65rem)] font-semibold tracking-[-0.032em] leading-[1.04] text-[#F1EDE4]">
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
                    <span className="block font-editorial italic font-normal text-[1.15em] tracking-[-0.015em] text-[#D8794D]">
                      to begin tracking.
                    </span>
                  </>
                )}
              </h1>

              <p className="mt-3 text-[13.5px] leading-[1.65] text-[#A8A398] max-w-[40ch]">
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
                  className="px-6 h-10 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[13px] font-semibold hover:bg-[#E38C63] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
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
              <div className="pt-3 border-t border-[rgba(241,237,228,0.08)] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11.5px] text-[#8B927E]">
                <span>
                  Press <kbd className="font-mono text-[#F1EDE4]">Space</kbd> to start camera ·{' '}
                  <kbd className="font-mono text-[#F1EDE4]">[</kbd>{' '}
                  <kbd className="font-mono text-[#F1EDE4]">]</kbd> to switch effects ·{' '}
                  <kbd className="font-mono text-[#F1EDE4]">S</kbd> snap ·{' '}
                  <kbd className="font-mono text-[#F1EDE4]">R</kbd> record ·{' '}
                  <kbd className="font-mono text-[#F1EDE4]">?</kbd> shortcuts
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
      </div>

      {/* Slim 3-zone camera transport & capture bar */}
      <div className="relative z-20 min-h-[48px] px-3 sm:px-4 py-1.5 border-t border-[rgba(241,237,228,0.10)] bg-[#1C1B18] flex flex-wrap items-center justify-between gap-2">
        {/* Left: camera transport */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {isActive ? (
            <button
              type="button"
              onClick={onStop}
              title="Stop camera (Space)"
              className="px-3.5 h-8 inline-flex items-center gap-1.5 bg-[#D4624C]/18 border border-[#D4624C]/55 text-[#F1B4A6] text-[12px] font-medium hover:bg-[#D4624C]/28 transition-colors cursor-pointer whitespace-nowrap"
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
              className="px-3.5 h-8 inline-flex items-center gap-1.5 bg-[#D8794D] text-[#171715] text-[12px] font-semibold hover:bg-[#E38C63] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Camera</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRestart}
            disabled={!isActive && cameraState.status !== 'error'}
            title="Restart camera stream"
            aria-label="Restart camera stream"
            className="w-8 h-8 inline-flex items-center justify-center border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={cycleDevice}
            disabled={cameraState.availableDevices.length < 2}
            title={
              cameraState.availableDevices.length < 2
                ? 'Connect a second camera to switch devices'
                : 'Switch to next camera'
            }
            className="px-2.5 h-8 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] font-medium text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Switch</span>
          </button>

          <button
            type="button"
            onClick={onToggleMirror}
            aria-pressed={mirrored}
            title="Toggle mirror preview (M)"
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mirrored
                ? 'border-[#C6D47B]/65 bg-[#C6D47B]/12 text-[#C6D47B]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[rgba(241,237,228,0.28)]'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Mirror</span>
          </button>
        </div>

        {/* Center: live effect & gesture readout (keeps video completely unobstructed) */}
        <div className="hidden xl:flex items-center gap-2 text-[11.5px] text-[#8B927E] truncate max-w-[34%]">
          <span className="text-[#F1EDE4] font-medium truncate">{activeEffect.name}</span>
          <span className="text-[rgba(241,237,228,0.18)]" aria-hidden="true">·</span>
          <span className="font-mono text-[10.5px] shrink-0">{activeEffect.renderingMethod}</span>
          {gestureSnapshot?.primaryGesture ? (
            <>
              <span className="text-[rgba(241,237,228,0.18)]" aria-hidden="true">·</span>
              <span className="text-[#C6D47B] font-medium shrink-0">
                {GESTURE_LABELS[gestureSnapshot.primaryGesture]}
              </span>
            </>
          ) : null}
        </div>

        {/* Right: capture & display */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onScreenshot}
            disabled={!isActive}
            title="Capture PNG screenshot locally (S)"
            aria-label="Capture screenshot"
            className="px-2.5 h-8 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[12px] font-medium text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Snap</span>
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
            className={`px-2.5 h-8 inline-flex items-center gap-1.5 border text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-35 disabled:cursor-not-allowed ${
              isRecording
                ? 'border-[#D4624C]/70 bg-[#D4624C]/22 text-[#F1B4A6]'
                : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4]'
            }`}
          >
            {isRecording ? (
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            ) : (
              <Circle className="w-3 h-3 fill-[#D4624C] text-[#D4624C]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isRecording ? 'Stop' : 'Record'}</span>
          </button>

          <span
            aria-hidden="true"
            className="hidden sm:inline-block mx-0.5 h-4 w-px bg-[rgba(241,237,228,0.12)]"
          />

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
            className="hidden md:block h-8 px-2 border border-[rgba(241,237,228,0.12)] bg-[#171715] text-[11px] text-[#F1EDE4] font-mono cursor-pointer hover:border-[#D8794D]/75 focus:border-[#D8794D] focus:outline-none"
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
            title="Toggle fullscreen (F)"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="w-8 h-8 inline-flex items-center justify-center border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] transition-colors cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
}
