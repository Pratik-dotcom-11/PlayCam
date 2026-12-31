import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  FlipHorizontal2,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CALIBRATION_TARGET_ORDER,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
} from '../../../airspace';
import { GestureIllustration } from './AirGestureIcons';

interface AirSetupWizardProps {
  readonly snapshot: AirSpaceSnapshot;
  readonly onRetryLaunch: () => void;
  readonly onStopCamera: () => void;
  readonly onCaptureTarget: () => { readonly ok: boolean; readonly reason?: string };
  readonly onRestartCalibration: () => void;
  readonly onEnterWorkspace: () => void;
  readonly onSkipCalibration: () => void;
  readonly onOpenAdvancedTutorial: () => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
}

type WizardPhase = 'camera_check' | 'calibrate' | 'learn_controls' | 'ready';

const TOTAL_STEPS = 5; // 1 = Welcome (AirSpaceIntro), 2 = Camera, 3 = Calibrate, 4 = Learn 3 controls, 5 = Ready

function StepProgress({ current }: { readonly current: number }) {
  return (
    <div className="flex items-center gap-2" aria-label={`Step ${current} of ${TOTAL_STEPS}`}>
      {Array.from({ length: TOTAL_STEPS }).map((_, i) => {
        const step = i + 1;
        return (
          <div
            key={step}
            className={`h-1 flex-1 transition-colors ${
              step < current
                ? 'bg-[#C6D47B]'
                : step === current
                  ? 'bg-[#D8794D]'
                  : 'bg-[rgba(241,237,228,0.14)]'
            }`}
          />
        );
      })}
    </div>
  );
}

/**
 * Simple 5-step first-time setup wizard:
 *   Step 1: Welcome (rendered by AirSpaceIntro before camera launches)
 *   Step 2: Camera setup (preview, hand/face visibility, 4 simple tips)
 *   Step 3: Hand calibration (one large target at a time, zero coordinates)
 *   Step 4: Learn 3 essential gestures (Point, Pinch, Pinch & hold) with live recognition
 *   Step 5: Ready ("You're ready!" -> Enter AirSpace, plus optional advanced lessons)
 */
export function AirSetupWizard({
  snapshot,
  onRetryLaunch,
  onStopCamera,
  onCaptureTarget,
  onRestartCalibration,
  onEnterWorkspace,
  onSkipCalibration,
  onOpenAdvancedTutorial,
  onUpdatePreferences,
}: AirSetupWizardProps) {
  const { lifecycle, camera, tracking, calibration, gesture, cursor, errorMessage, preferences } =
    snapshot;

  const [phase, setPhase] = useState<WizardPhase>('camera_check');
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  // Live recognition state for the 3 essential controls in Step 4
  const [sawMove, setSawMove] = useState(false);
  const [sawPinch, setSawPinch] = useState(false);
  const [sawDrag, setSawDrag] = useState(false);
  const [prevCursorPos, setPrevCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [travelAccum, setTravelAccum] = useState(0);

  // Advance calibration view cleanly when user completes or fails calibration
  useEffect(() => {
    if (phase === 'calibrate' && calibration.step === 'complete') {
      const timer = window.setTimeout(() => setPhase('learn_controls'), 650);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase, calibration.step]);

  // Track real live recognition during Step 4 (never simulated)
  useEffect(() => {
    if (phase !== 'learn_controls') return;

    if (cursor.active) {
      const { x, y } = cursor.screenPoint;
      if (prevCursorPos) {
        const dist = Math.hypot(x - prevCursorPos.x, y - prevCursorPos.y);
        if (dist > 2 && dist < 240) {
          const next = travelAccum + dist;
          setTravelAccum(next);
          if (next >= 90) setSawMove(true);
        }
      }
      setPrevCursorPos({ x, y });
    }

    if (
      gesture.kind === 'pinch_select_start' ||
      (gesture.gestureName === 'pinch' &&
        (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING' || gesture.state === 'RELEASED'))
    ) {
      setSawPinch(true);
    }

    if (
      (gesture.isPinching && gesture.movement.holdDurationMs >= 260) ||
      gesture.movement.pinchClassification === 'drag'
    ) {
      setSawDrag(true);
    }
  }, [phase, cursor.active, cursor.screenPoint.x, cursor.screenPoint.y, gesture, prevCursorPos, travelAccum]);

  // Error recovery state
  if (lifecycle === 'error') {
    return (
      <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6">
        <motion.div
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md bg-[#171715]/96 border border-[#D4624C]/50 p-7 space-y-5"
        >
          <div className="flex items-center gap-2 text-[#F1B4A6] text-[12px] font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Camera couldn&apos;t start</span>
          </div>

          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
            Please check your camera access.
          </h2>

          <p className="text-[13.5px] leading-relaxed text-[#A8A398]">
            {errorMessage ?? 'We could not connect to your webcam. Allow camera permission and try again.'}
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetryLaunch}
              className="px-5 h-10 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[13px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Try again</span>
            </button>
            <button
              type="button"
              onClick={onStopCamera}
              className="px-5 h-10 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#D9D3C7] text-[13px] hover:border-[#D8794D] cursor-pointer"
            >
              Back
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Friendly loading screen while camera permission & models start
  if (lifecycle !== 'calibrating') {
    return (
      <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[#171715]/96 border border-[rgba(241,237,228,0.14)] p-7 space-y-6">
          <StepProgress current={2} />
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-[12px] text-[#D8794D]">Step 2 of 5</p>
              <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
                Starting your camera
              </h2>
              <p className="text-[13.5px] leading-relaxed text-[#A8A398]">
                {lifecycle === 'camera_permission_requested'
                  ? 'Click Allow in your browser when asked for camera access.'
                  : 'Preparing hand and face tracking right inside your browser.'}
              </p>
            </div>
            <Loader2
              className={`w-5 h-5 text-[#D8794D] shrink-0 mt-1 ${
                preferences.reducedMotion ? '' : 'animate-spin'
              }`}
              aria-hidden="true"
            />
          </div>

          <div className="pt-2 flex items-center justify-between text-[12px] text-[#8B927E]">
            <span>Nothing is uploaded or recorded</span>
            <button
              type="button"
              onClick={onStopCamera}
              className="text-[#F1B4A6] hover:underline cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── STEP 2: Camera Setup ───────────────────────────────────────────────────
  if (phase === 'camera_check') {
    const handSeen = tracking.handsDetected > 0;
    const faceSeen = tracking.facesDetected > 0;

    return (
      <div className="relative z-20 min-h-[100dvh] flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
        <div className="pointer-events-auto mx-auto w-full max-w-lg bg-[#171715]/92 border border-[rgba(241,237,228,0.14)] px-4 py-2.5 flex items-center justify-between gap-4">
          <span className="font-display text-[13px] font-medium text-[#F1EDE4]">
            Camera setup
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdatePreferences({ mirrored: !preferences.mirrored })}
              className="px-2.5 h-7 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#D9D3C7] text-[11.5px] hover:border-[#D8794D] cursor-pointer"
            >
              <FlipHorizontal2 className="w-3 h-3" aria-hidden="true" />
              <span>Mirror</span>
            </button>
            <button
              type="button"
              onClick={onStopCamera}
              className="px-2.5 h-7 inline-flex items-center gap-1.5 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#F1B4A6] text-[11.5px] hover:border-[#D4624C] cursor-pointer"
            >
              <CameraOff className="w-3 h-3" aria-hidden="true" />
              <span>Stop</span>
            </button>
          </div>
        </div>

        <motion.div
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto mx-auto w-full max-w-lg bg-[#171715]/96 border border-[rgba(241,237,228,0.14)] p-6 space-y-5"
        >
          <StepProgress current={2} />

          <div className="space-y-1.5">
            <p className="text-[12px] text-[#D8794D]">Step 2 of 5</p>
            <h2 className="font-display text-xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
              Check your camera view
            </h2>
            <p className="text-[13px] text-[#A8A398]">
              Raise one hand so AirSpace can see you clearly before we calibrate.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 border-y border-[rgba(241,237,228,0.08)] text-[13px]">
            <span className="inline-flex items-center gap-2 text-[#D9D3C7]">
              <Camera className="w-4 h-4 text-[#C6D47B]" aria-hidden="true" />
              <span>Camera ready</span>
            </span>
            <span className={handSeen ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
              {handSeen ? 'Hand detected' : 'Raise your hand'}
            </span>
            <span className={faceSeen ? 'text-[#C6D47B]' : 'text-[#A8A398]'}>
              {faceSeen ? 'Face detected' : 'Face not visible'}
            </span>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-[12.5px] text-[#A8A398]">
            <li>Sit comfortably facing the screen</li>
            <li>Keep one hand inside the frame</li>
            <li>Use even lighting in front of you</li>
            <li>Avoid sitting too close to the lens</li>
          </ul>

          <div className="pt-1 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onSkipCalibration}
              className="text-[12.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
            >
              Skip setup
            </button>
            <button
              type="button"
              onClick={() => {
                setCaptureNotice(null);
                onRestartCalibration();
                setPhase('calibrate');
              }}
              className="px-5 h-10 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[13px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
            >
              <span>Start calibration</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── STEP 3: Hand Calibration (ONE large target at a time) ──────────────────
  if (phase === 'calibrate') {
    const completedCount = CALIBRATION_TARGET_ORDER.filter(
      (id) => calibration.targets[id].completed,
    ).length;
    const isFailed = calibration.step === 'failed';
    const isDone = calibration.step === 'complete';

    return (
      <div className="relative z-20 min-h-[100dvh] flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
        <div className="pointer-events-auto mx-auto w-full max-w-md bg-[#171715]/92 border border-[rgba(241,237,228,0.14)] px-4 py-2.5 flex items-center justify-between gap-4">
          <span className="text-[12.5px] font-medium text-[#F1EDE4]">
            Step 3 of 5 · Calibrate cursor
          </span>
          <span className="text-[12px] text-[#C6D47B] tabular-nums">
            {isDone ? '5 / 5' : `${completedCount} / 5`}
          </span>
        </div>

        <motion.div
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-auto mx-auto w-full max-w-md bg-[#171715]/95 border border-[rgba(241,237,228,0.14)] p-5 space-y-4"
        >
          <StepProgress current={3} />

          {isDone ? (
            <div className="flex items-center gap-3 text-[#C6D47B]">
              <Check className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="text-[14px] font-medium text-[#F1EDE4]">
                Calibration complete. Moving to practice…
              </p>
            </div>
          ) : isFailed ? (
            <>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[#F1EDE4]">
                  Let&apos;s try that again
                </h3>
                <p className="text-[13px] text-[#A8A398]">
                  Move your finger calmly to each glowing circle as it appears.
                </p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setPhase('learn_controls')}
                  className="text-[12.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCaptureNotice(null);
                    onRestartCalibration();
                  }}
                  className="px-4 h-9 inline-flex items-center gap-2 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restart</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[#F1EDE4]">
                  Point at the circle
                </h3>
                <p className="text-[13px] text-[#A8A398]">
                  {calibration.trackingReadyForSample
                    ? 'Hold steady for a moment to save this spot.'
                    : 'Extend your index finger and move your hand into view.'}
                </p>
              </div>

              {captureNotice ? (
                <p className="text-[12px] text-[#D8A256]">{captureNotice}</p>
              ) : null}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPhase('learn_controls')}
                  className="text-[12.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
                >
                  Skip calibration
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = onCaptureTarget();
                    setCaptureNotice(res.ok ? null : 'Move your hand into view first.');
                  }}
                  className="px-4 h-9 bg-[#D8794D] text-[#171715] text-[12.5px] font-semibold hover:bg-[#E38C63] cursor-pointer"
                >
                  Save spot
                </button>
              </div>
            </>
          )}
        </motion.div>
      </div>
    );
  }

  // ── STEP 4: Learn the 3 Essential Controls ─────────────────────────────────
  if (phase === 'learn_controls') {
    const lessons = [
      {
        id: 'point' as const,
        title: 'Point to move',
        desc: 'Move your index finger across the air to glide the cursor.',
        done: sawMove,
      },
      {
        id: 'pinch' as const,
        title: 'Pinch to click',
        desc: 'Gently tap your thumb and index fingertips together.',
        done: sawPinch,
      },
      {
        id: 'pinch_hold' as const,
        title: 'Pinch & hold to drag',
        desc: 'Keep pinching for a moment to grab and move items.',
        done: sawDrag,
      },
    ];
    const allDone = sawMove && sawPinch && sawDrag;

    return (
      <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6 pointer-events-auto">
        <motion.div
          initial={preferences.reducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-xl bg-[#171715]/96 border border-[rgba(241,237,228,0.14)] p-7 space-y-6"
        >
          <StepProgress current={4} />

          <div className="space-y-1.5">
            <p className="text-[12px] text-[#D8794D]">Step 4 of 5</p>
            <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
              Learn the 3 essentials
            </h2>
            <p className="text-[13.5px] text-[#A8A398]">
              Try each movement in front of the camera. We&apos;ll check it off automatically.
            </p>
          </div>

          <div className="divide-y divide-[rgba(241,237,228,0.08)]">
            {lessons.map((item) => (
              <div key={item.id} className="py-3.5 flex items-center gap-4">
                <div className="shrink-0 w-14 h-14 bg-[#24231F] border border-[rgba(241,237,228,0.08)] flex items-center justify-center">
                  <GestureIllustration kind={item.id} className="w-11 h-11" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-[15px] font-semibold text-[#F1EDE4]">
                    {item.title}
                  </h3>
                  <p className="text-[12.5px] text-[#A8A398]">{item.desc}</p>
                </div>
                <div
                  className={`shrink-0 w-7 h-7 flex items-center justify-center border ${
                    item.done
                      ? 'border-[#C6D47B] bg-[#C6D47B]/16 text-[#C6D47B]'
                      : 'border-[rgba(241,237,228,0.14)] text-[#787469]'
                  }`}
                >
                  {item.done ? <Check className="w-4 h-4" aria-hidden="true" /> : null}
                </div>
              </div>
            ))}
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPhase('ready')}
              className="text-[12.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
            >
              Skip practice
            </button>
            <button
              type="button"
              onClick={() => setPhase('ready')}
              className={`px-5 h-10 inline-flex items-center gap-2 text-[13px] font-semibold transition-colors cursor-pointer ${
                allDone
                  ? 'bg-[#C6D47B] text-[#171715] hover:bg-[#D4DF92]'
                  : 'bg-[#D8794D] text-[#171715] hover:bg-[#E38C63]'
              }`}
            >
              <span>{allDone ? 'Continue' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // ── STEP 5: Ready ──────────────────────────────────────────────────────────
  return (
    <div className="relative z-20 min-h-[100dvh] flex items-center justify-center p-6 pointer-events-auto">
      <motion.div
        initial={preferences.reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md bg-[#171715]/96 border border-[rgba(241,237,228,0.14)] p-8 text-center space-y-6"
      >
        <StepProgress current={5} />

        <div className="mx-auto w-12 h-12 bg-[#C6D47B]/16 border border-[#C6D47B]/60 flex items-center justify-center">
          <Check className="w-6 h-6 text-[#C6D47B]" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-3xl font-semibold tracking-[-0.03em] text-[#F1EDE4]">
            You&apos;re ready!
          </h2>
          <p className="text-[14px] leading-relaxed text-[#A8A398]">
            You can pause controls, recalibrate, or open gesture help anytime from the workspace.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onUpdatePreferences({ tutorialCompleted: true, tutorialDismissed: true });
              if (calibration.completed) onEnterWorkspace();
              else onSkipCalibration();
            }}
            className="w-full h-11 inline-flex items-center justify-center gap-2 bg-[#D8794D] text-[#171715] text-[13.5px] font-semibold hover:bg-[#E38C63] transition-colors cursor-pointer"
          >
            <span>Enter AirSpace</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              onUpdatePreferences({ tutorialDismissed: true });
              if (calibration.completed) onEnterWorkspace();
              else onSkipCalibration();
              onOpenAdvancedTutorial();
            }}
            className="text-[12.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
          >
            Explore extra gestures later or now
          </button>
        </div>
      </motion.div>
    </div>
  );
}
