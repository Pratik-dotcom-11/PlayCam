import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CameraOff,
  Check,
  Crosshair,
  Eye,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type { AirSpaceSnapshot, AirSpaceUserPreferences } from '../../../airspace';

interface AirSpaceSetupStageProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onRetryLaunch: () => void;
  readonly onStopCamera: () => void;
  readonly onAdvanceCalibration: () => void;
  readonly onCompleteCalibration: () => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
}

const CALIBRATION_COPY = {
  neutral_center: {
    stepNum: '01 / 03',
    title: 'Hold neutral posture',
    instruction:
      'Keep your face centered looking forward and hold your active hand near the center reticle while AirSpace samples neutral hand, head-direction, and optional iris-gaze baselines.',
    actionLabel: 'Set Neutral & Next',
  },
  reach_bounds: {
    stepNum: '02 / 03',
    title: 'Sweep your reach zone',
    instruction:
      'Move your index finger gently toward top-left and bottom-right within comfortable view so AirSpace maps your workspace boundaries.',
    actionLabel: 'Lock Reach Zone',
  },
  select_check: {
    stepNum: '03 / 03',
    title: 'Verify thumb-index pinch',
    instruction:
      'Bring your thumb and index finger together briefly or keep your hand open to confirm baseline pinch ratio before entering the workspace.',
    actionLabel: 'Open AirSpace Workspace',
  },
  complete: {
    stepNum: '03 / 03',
    title: 'Calibration locked',
    instruction: 'Your spatial coordinates are ready.',
    actionLabel: 'Enter Workspace',
  },
} as const;

export function AirSpaceSetupStage({
  snapshot,
  onRetryLaunch,
  onStopCamera,
  onAdvanceCalibration,
  onCompleteCalibration,
  onUpdatePreferences,
}: AirSpaceSetupStageProps) {
  const {
    lifecycle,
    camera,
    tracking,
    calibration,
    errorMessage,
    headPose,
    gaze,
    preferences,
  } = snapshot;

  if (lifecycle === 'error') {
    return (
      <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg bg-[#24231F]/95 border border-[#D4624C]/55 p-7 space-y-5"
        >
          <div className="flex items-center gap-2.5 text-[#D4624C] text-[12px] font-mono uppercase tracking-wider">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>AirSpace Initialization Error</span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-[#F1EDE4]">
            Could not start spatial tracking.
          </h2>

          <p className="text-[13.5px] leading-relaxed text-[#A8A398]">
            {errorMessage ?? 'Camera access or model initialization was interrupted.'}
          </p>

          <div className="pt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetryLaunch}
              className="px-5 h-10 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[13px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Retry Launch</span>
            </button>
            <button
              type="button"
              onClick={onStopCamera}
              className="px-5 h-10 border border-[rgba(241,237,228,0.16)] bg-[#171715] text-[#D9D3C7] text-[13px] hover:border-[#D8794D] hover:text-[#F1EDE4] transition-colors cursor-pointer"
            >
              Return to Intro
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (lifecycle === 'calibrating') {
    const info = CALIBRATION_COPY[calibration.step];
    const handDetected = tracking.handsDetected > 0;
    const faceDetected = tracking.facesDetected > 0;

    return (
      <div className="relative z-20 min-h-[100dvh] flex flex-col justify-between p-5 sm:p-8 pointer-events-none">
        {/* Top bar */}
        <div className="pointer-events-auto mx-auto w-full max-w-5xl flex items-center justify-between gap-4 bg-[#171715]/88 border border-[rgba(241,237,228,0.14)] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Crosshair className="w-4 h-4 text-[#D8794D]" aria-hidden="true" />
            <span className="font-display text-[13px] font-medium text-[#F1EDE4]">
              AirSpace Calibration
            </span>
            <span className="font-mono text-[11px] text-[#C6D47B]">{info.stepNum}</span>
            {tracking.availability.delegateUsed ? (
              <span className="hidden sm:inline font-mono text-[10.5px] text-[#8B927E]">
                Delegate: {tracking.availability.delegateUsed}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onStopCamera}
            className="px-3 h-8 inline-flex items-center gap-1.5 border border-[#D4624C]/50 bg-[#D4624C]/12 text-[#F1B4A6] text-[11.5px] font-medium hover:bg-[#D4624C]/22 transition-colors cursor-pointer"
          >
            <CameraOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Stop Camera</span>
          </button>
        </div>

        {/* Bottom calibration guide card keeping center live camera & reticle clear */}
        <motion.div
          key={calibration.step}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="pointer-events-auto mx-auto w-full max-w-3xl bg-[#171715]/92 border border-[rgba(241,237,228,0.16)] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-[-0.03em] text-[#F1EDE4]">
                {info.title}
              </h2>
              <p className="text-[12.5px] leading-relaxed text-[#A8A398]">{info.instruction}</p>
            </div>

            <div className="flex flex-col items-end gap-1 font-mono text-[11px] tabular-nums">
              <span className={handDetected ? 'text-[#C6D47B]' : 'text-[#8B927E]'}>
                Hands: {handDetected ? `${tracking.handsDetected} LOCKED` : tracking.availability.handAvailable ? 'SEARCHING' : 'UNAVAILABLE'}
              </span>
              <span className={faceDetected ? 'text-[#C6D47B]' : 'text-[#8B927E]'}>
                Head: {faceDetected ? `${headPose.direction} (Y ${headPose.orientation.yaw}° P ${headPose.orientation.pitch}°)` : tracking.availability.faceAvailable ? 'SEARCHING' : 'UNAVAILABLE'}
              </span>
              <span className="text-[#A8A398]">Samples: {calibration.sampleCount}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-[rgba(241,237,228,0.10)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] text-[#787469]">
                Bounds [{calibration.reachBounds.minX.toFixed(2)}..{calibration.reachBounds.maxX.toFixed(2)},{' '}
                {calibration.reachBounds.minY.toFixed(2)}..{calibration.reachBounds.maxY.toFixed(2)}]
              </span>

              {tracking.availability.gazeSupported ? (
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({ enableGazeTracking: !preferences.enableGazeTracking })
                  }
                  className={`px-2.5 h-7 inline-flex items-center gap-1.5 border font-mono text-[10.5px] cursor-pointer transition-colors ${
                    preferences.enableGazeTracking
                      ? 'border-[#D8A256]/70 bg-[#D8A256]/14 text-[#D8A256]'
                      : 'border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#A8A398]'
                  }`}
                >
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  <span>
                    Iris Gaze (Approx): {preferences.enableGazeTracking ? (gaze.available ? `ON ${Math.round(gaze.confidence * 100)}%` : 'ON') : 'OFF'}
                  </span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onCompleteCalibration}
                className="px-3.5 h-9 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#D9D3C7] text-[12px] hover:border-[#D8794D] hover:text-[#F1EDE4] transition-colors cursor-pointer"
              >
                Skip to Workspace
              </button>
              <button
                type="button"
                onClick={onAdvanceCalibration}
                className="px-5 h-9 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
              >
                <span>{info.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Initialization & model loading progress ledger
  const steps = [
    {
      label: 'Camera permission & WebRTC stream',
      done: camera.ready,
      active: lifecycle === 'initializing' || lifecycle === 'camera_permission_requested',
    },
    {
      label: 'Hand Landmarker availability (21 × 2 hands)',
      done: tracking.availability.handAvailable,
      active: lifecycle === 'loading_models' || tracking.availability.handModelState === 'loading',
    },
    {
      label: 'Face Mesh, Head Pose & Iris Landmarks',
      done: tracking.availability.faceAvailable,
      active: lifecycle === 'loading_models' || tracking.availability.faceModelState === 'loading',
    },
  ];

  return (
    <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#24231F]/94 border border-[rgba(241,237,228,0.14)] p-6 sm:p-7 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#D8794D]">
              {lifecycle.replace(/_/g, ' ')}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-[-0.03em] text-[#F1EDE4]">
              Preparing AirSpace
            </h2>
          </div>
          <Loader2 className="w-5 h-5 text-[#D8794D] animate-spin shrink-0" aria-hidden="true" />
        </div>

        <ul className="divide-y divide-[rgba(241,237,228,0.08)]">
          {steps.map((step) => (
            <li key={step.label} className="py-3 flex items-center justify-between gap-3 text-[12.5px]">
              <span className={step.done ? 'text-[#F1EDE4]' : 'text-[#A8A398]'}>{step.label}</span>
              {step.done ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#C6D47B]">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Ready
                </span>
              ) : step.active ? (
                <span className="font-mono text-[11px] text-[#D8794D]">Running…</span>
              ) : (
                <span className="font-mono text-[11px] text-[#787469]">Pending</span>
              )}
            </li>
          ))}
        </ul>

        <div className="pt-2 flex items-center justify-between gap-4 text-[11.5px] text-[#8B927E]">
          <span>Local MediaPipe WASM inference</span>
          <button
            type="button"
            onClick={onStopCamera}
            className="text-[#F1B4A6] hover:underline cursor-pointer"
          >
            Cancel &amp; Stop
          </button>
        </div>
      </div>
    </div>
  );
}
