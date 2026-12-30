import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CameraOff,
  Check,
  Crosshair,
  FlipHorizontal2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import {
  CALIBRATION_TARGET_ORDER,
  type AirCalibrationTargetId,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
} from '../../../airspace';

interface AirSpaceSetupStageProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onRetryLaunch: () => void;
  readonly onStopCamera: () => void;
  readonly onCaptureTarget: () => { readonly ok: boolean; readonly reason?: string };
  readonly onRestartCalibration: () => void;
  readonly onEnterWorkspace: () => void;
  readonly onSkipCalibration: () => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
}

const TARGET_INSTRUCTIONS: Record<
  AirCalibrationTargetId,
  { readonly title: string; readonly instruction: string }
> = {
  center: {
    title: 'Point at the Centre target',
    instruction:
      'Hold your hand 40–70 cm from the lens with palm open. Point your index finger toward the Centre reticle and hold steady (~0.8s) or pinch to lock.',
  },
  top_left: {
    title: 'Point toward Top-Left corner',
    instruction:
      'Reach comfortably toward the Top-Left target with your index fingertip and hold steady or pinch to capture your top-left bound.',
  },
  top_right: {
    title: 'Point toward Top-Right corner',
    instruction:
      'Sweep your index fingertip across to the Top-Right target and hold steady or pinch to capture your horizontal span.',
  },
  bottom_right: {
    title: 'Point toward Bottom-Right corner',
    instruction:
      'Lower your index finger smoothly to the Bottom-Right target and hold steady or pinch to capture the lower corner.',
  },
  bottom_left: {
    title: 'Point toward Bottom-Left corner',
    instruction:
      'Move your index finger across to the Bottom-Left target and hold steady or pinch to finalize your movement bounds.',
  },
};

export function AirSpaceSetupStage({
  snapshot,
  onRetryLaunch,
  onStopCamera,
  onCaptureTarget,
  onRestartCalibration,
  onEnterWorkspace,
  onSkipCalibration,
  onUpdatePreferences,
}: AirSpaceSetupStageProps) {
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
  const { lifecycle, camera, tracking, calibration, errorMessage, preferences } = snapshot;

  if (lifecycle === 'error') {
    return (
      <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6">
        <motion.div
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="airspace-panel-chrome w-full max-w-lg border border-[#D4624C]/50 p-7 space-y-5"
        >
          <div className="flex items-center gap-2 text-[#D4624C] text-[11.5px] font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Initialization interrupted</span>
          </div>

          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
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
              className="px-5 h-10 border border-[rgba(241,237,228,0.14)] bg-[#171715] text-[#D9D3C7] text-[13px] hover:border-[#D8794D] hover:text-[#F1EDE4] transition-colors cursor-pointer"
            >
              Return to Intro
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (lifecycle === 'calibrating') {
    const completedCount = CALIBRATION_TARGET_ORDER.filter(
      (id) => calibration.targets[id].completed,
    ).length;

    const isSuccess = calibration.step === 'complete';
    const isFailed = calibration.step === 'failed';
    const activeTargetId =
      !isSuccess && !isFailed ? (calibration.step as AirCalibrationTargetId) : null;
    const copy = activeTargetId ? TARGET_INSTRUCTIONS[activeTargetId] : null;
    const handConfidencePct = Math.round(tracking.hand * 100);

    return (
      <div className="relative z-20 min-h-[100dvh] flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
        {/* Top bar centered comfortably away from corner targets */}
        <div className="pointer-events-auto mx-auto w-full max-w-xl flex items-center justify-between gap-3 bg-[#171715]/90 border border-[rgba(241,237,228,0.14)] px-4 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Crosshair className="w-4 h-4 text-[#D8794D] shrink-0" aria-hidden="true" />
            <span className="font-display text-[13px] font-medium text-[#F1EDE4] whitespace-nowrap">
              5-Point Calibration
            </span>
            <span className="font-mono text-[11px] text-[#C6D47B] tabular-nums whitespace-nowrap">
              {completedCount} / {CALIBRATION_TARGET_ORDER.length}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
              title="Toggle webcam mirror orientation"
              className={`px-2.5 h-7 inline-flex items-center gap-1 border text-[11px] cursor-pointer ${
                preferences.mirrored
                  ? 'border-[#C6D47B]/60 bg-[#C6D47B]/12 text-[#C6D47B]'
                  : 'border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#A8A398]'
              }`}
            >
              <FlipHorizontal2 className="w-3 h-3" aria-hidden="true" />
              <span>Mirror</span>
            </button>

            <button
              type="button"
              onClick={onStopCamera}
              className="px-2.5 h-7 inline-flex items-center gap-1.5 border border-[#D4624C]/50 bg-[#D4624C]/12 text-[#F1B4A6] text-[11px] font-medium hover:bg-[#D4624C]/22 transition-colors cursor-pointer"
            >
              <CameraOff className="w-3 h-3" aria-hidden="true" />
              <span>Stop Camera</span>
            </button>
          </div>
        </div>

        {/* Bottom-center compact calibration guide keeping all 5 targets + center open */}
        <motion.div
          key={calibration.step}
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="airspace-panel-chrome pointer-events-auto mx-auto w-full max-w-[540px] border border-[rgba(241,237,228,0.14)] p-4 sm:p-5 space-y-3.5"
        >
          {/* Progress segments across all 5 targets */}
          <div className="grid grid-cols-5 gap-1.5">
            {CALIBRATION_TARGET_ORDER.map((id) => {
              const t = calibration.targets[id];
              const isCur = calibration.step === id;
              return (
                <div
                  key={id}
                  className={`h-1.5 transition-colors ${
                    t.completed
                      ? 'bg-[#C6D47B]'
                      : isCur
                        ? 'bg-[#D8794D]'
                        : 'bg-[rgba(241,237,228,0.14)]'
                  }`}
                />
              );
            })}
          </div>

          {isSuccess ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#C6D47B]">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>CALIBRATION COMPLETE</span>
                  </div>
                  <h2 className="font-display text-lg font-bold tracking-[-0.03em] text-[#F1EDE4]">
                    Movement range mapped across all 5 targets.
                  </h2>
                  <p className="text-[12.5px] leading-relaxed text-[#A8A398]">
                    Your index fingertip cursor is ready. Move your hand across the frame to preview pointer tracking before entering the workspace.
                  </p>
                </div>
              </div>

              <div className="bg-[#24231F] p-2.5 border border-[rgba(241,237,228,0.08)] flex flex-wrap justify-between gap-2 font-mono text-[10.5px] tabular-nums text-[#A8A398]">
                <span>
                  X Range: [{calibration.reachBounds.minX.toFixed(2)} ..{' '}
                  {calibration.reachBounds.maxX.toFixed(2)}]
                </span>
                <span>
                  Y Range: [{calibration.reachBounds.minY.toFixed(2)} ..{' '}
                  {calibration.reachBounds.maxY.toFixed(2)}]
                </span>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCaptureNotice(null);
                    onRestartCalibration();
                  }}
                  className="px-3.5 h-9 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.16)] bg-[#24231F] text-[#D9D3C7] text-[12px] hover:border-[#D8794D] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Recalibrate</span>
                </button>

                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="px-5 h-9 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
                >
                  <span>Open AirSpace Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </>
          ) : isFailed ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 font-mono text-[11px] text-[#D4624C]">
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>CALIBRATION FAILED</span>
                </div>
                <h2 className="font-display text-lg font-bold tracking-[-0.03em] text-[#F1EDE4]">
                  Could not build usable movement bounds.
                </h2>
                <p className="text-[12.5px] leading-relaxed text-[#A8A398]">
                  {calibration.errorReason ??
                    'Point steadily at the centre and each outer corner target, then retry.'}
                </p>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={onSkipCalibration}
                  className="px-3.5 h-9 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#A8A398] text-[12px] hover:text-[#F1EDE4] cursor-pointer"
                >
                  Continue with Defaults
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureNotice(null);
                    onRestartCalibration();
                  }}
                  className="px-5 h-9 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restart Calibration</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 max-w-sm">
                  <h2 className="font-display text-[17px] font-bold tracking-[-0.03em] text-[#F1EDE4]">
                    {copy?.title}
                  </h2>
                  <p className="text-[12px] leading-relaxed text-[#A8A398]">{copy?.instruction}</p>
                </div>

                <div className="text-right font-mono text-[10.5px] tabular-nums shrink-0 space-y-1">
                  <div className={calibration.trackingReadyForSample ? 'text-[#C6D47B]' : 'text-[#D4624C]'}>
                    {calibration.trackingReadyForSample ? 'INDEX LOCKED' : 'NO HAND LOCK'}
                  </div>
                  <div className="text-[#A8A398]">Conf {handConfidencePct}%</div>
                  <div className="text-[#D8794D]">
                    Hold {Math.round(calibration.activeTargetProgress * 100)}%
                  </div>
                </div>
              </div>

              {captureNotice ? (
                <p className="font-mono text-[11px] text-[#D8A256]">{captureNotice}</p>
              ) : null}

              <div className="pt-2 border-t border-[rgba(241,237,228,0.10)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCaptureNotice(null);
                      onRestartCalibration();
                    }}
                    className="px-2.5 h-8 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398] text-[11px] hover:text-[#F1EDE4] cursor-pointer"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={onSkipCalibration}
                    className="px-2.5 h-8 border border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398] text-[11px] hover:text-[#F1EDE4] cursor-pointer"
                  >
                    Use Default Bounds
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const res = onCaptureTarget();
                    setCaptureNotice(res.ok ? null : (res.reason ?? 'Point steadily at target first.'));
                  }}
                  className="px-4 h-8 inline-flex items-center gap-1.5 bg-[#D8794D] text-[#171715] text-[12px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
                >
                  <span>Capture Target</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </>
          )}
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
      <div className="airspace-panel-chrome w-full max-w-md border border-[rgba(241,237,228,0.12)] p-6 sm:p-7 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-medium text-[#D8794D] capitalize">
              {lifecycle.replace(/_/g, ' ')}
            </p>
            <h2 className="mt-1 font-display text-xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
              Preparing AirSpace
            </h2>
          </div>
          <Loader2
            className={`w-5 h-5 text-[#D8794D] shrink-0 ${preferences.reducedMotion ? '' : 'animate-spin'}`}
            aria-hidden="true"
          />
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
