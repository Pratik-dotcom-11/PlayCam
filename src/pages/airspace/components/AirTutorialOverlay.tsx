import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Hand,
  MousePointer2,
  Play,
  RotateCcw,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AIR_TUTORIAL_STEPS,
  GESTURE_LABELS,
  INITIAL_TUTORIAL_PROGRESS,
  OPERATING_MODE_PROFILES,
  evaluateTutorialStepProgress,
  type AirOperatingMode,
  type AirSpaceSnapshot,
  type AirTutorialLiveProgress,
  type AirTutorialStepId,
} from '../../../airspace';

interface AirTutorialOverlayProps {
  readonly open: boolean;
  readonly snapshot: AirSpaceSnapshot;
  readonly initialStepId?: AirTutorialStepId | null;
  readonly singleLessonMode?: boolean;
  readonly onSelectMode: (mode: AirOperatingMode) => void;
  readonly onComplete: (completedAll: boolean) => void;
  readonly onDismiss: () => void;
}

export function AirTutorialOverlay({
  open,
  snapshot,
  initialStepId = null,
  singleLessonMode = false,
  onSelectMode,
  onComplete,
  onDismiss,
}: AirTutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState<AirTutorialLiveProgress>(INITIAL_TUTORIAL_PROGRESS);
  const [stepSatisfied, setStepSatisfied] = useState(false);
  const [pinchPracticeCount, setPinchPracticeCount] = useState(0);
  const prevCursorRef = useRef<{ x: number; y: number } | null>(null);

  const { tracking, cursor, gesture, headNavState, preferences } = snapshot;

  // Reset cleanly whenever tutorial opens or jumps to a single-gesture lesson
  useEffect(() => {
    if (!open) return;
    const foundIdx = initialStepId
      ? AIR_TUTORIAL_STEPS.findIndex((s) => s.id === initialStepId)
      : 0;
    setStepIndex(foundIdx >= 0 ? foundIdx : 0);
    setProgress(INITIAL_TUTORIAL_PROGRESS);
    setStepSatisfied(false);
    setPinchPracticeCount(0);
    prevCursorRef.current = cursor.active
      ? { x: cursor.screenPoint.x, y: cursor.screenPoint.y }
      : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialStepId]);

  const currentStep = AIR_TUTORIAL_STEPS[stepIndex] ?? AIR_TUTORIAL_STEPS[0];

  // Live real-tracking progression evaluator (never fakes gestures)
  useEffect(() => {
    if (!open) return;
    let deltaPx = 0;
    if (cursor.active) {
      if (prevCursorRef.current) {
        deltaPx = Math.hypot(
          cursor.screenPoint.x - prevCursorRef.current.x,
          cursor.screenPoint.y - prevCursorRef.current.y,
        );
      }
      prevCursorRef.current = { x: cursor.screenPoint.x, y: cursor.screenPoint.y };
    } else {
      prevCursorRef.current = null;
    }

    const res = evaluateTutorialStepProgress(progress, {
      stepId: currentStep.id,
      tracking,
      cursor,
      gesture,
      headNavState,
      stepTravelDeltaPx: deltaPx,
    });

    if (
      res.progress.cursorTravelPx !== progress.cursorTravelPx ||
      res.progress.dragHeldMs !== progress.dragHeldMs ||
      res.progress.sawHandAndFace !== progress.sawHandAndFace ||
      res.progress.sawPinchClick !== progress.sawPinchClick ||
      res.progress.sawDrag !== progress.sawDrag ||
      res.progress.sawScroll !== progress.sawScroll ||
      res.progress.sawNavigation !== progress.sawNavigation ||
      res.progress.sawTwoHand !== progress.sawTwoHand
    ) {
      setProgress(res.progress);
    }
    setStepSatisfied(res.stepSatisfied);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    open,
    currentStep.id,
    tracking.handsDetected,
    tracking.facesDetected,
    cursor.active,
    cursor.screenPoint.x,
    cursor.screenPoint.y,
    gesture.gestureName,
    gesture.state,
    gesture.kind,
    gesture.isPinching,
    gesture.isTwoHand,
    gesture.movement.holdDurationMs,
    gesture.movement.pinchClassification,
    headNavState.direction,
  ]);

  if (!open) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === AIR_TUTORIAL_STEPS.length - 1;
  const pct = Math.round(((stepIndex + 1) / AIR_TUTORIAL_STEPS.length) * 100);
  const canContinue = !currentStep.practical || stepSatisfied;

  const goNext = () => {
    if (singleLessonMode || isLast) {
      onComplete(!singleLessonMode);
      return;
    }
    setStepIndex((i) => Math.min(AIR_TUTORIAL_STEPS.length - 1, i + 1));
    setStepSatisfied(false);
  };

  const goPrev = () => {
    setStepIndex((i) => Math.max(0, i - 1));
    setStepSatisfied(false);
  };

  const dragPct = Math.min(100, Math.round((progress.dragHeldMs / 260) * 100));
  const movePct = Math.min(100, Math.round((progress.cursorTravelPx / 140) * 100));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AirSpace Interactive Tutorial"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#171715]/78"
    >
      <div className="w-full max-w-xl bg-[#1D1C19]/98 border border-[#D8794D]/55 shadow-[0_28px_80px_rgba(0,0,0,0.78)] flex flex-col overflow-hidden">
        {/* Top bar */}
        <div className="px-5 py-3.5 border-b border-[rgba(241,237,228,0.1)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#D8794D]">
              {singleLessonMode
                ? 'Gesture Practice'
                : `Lesson ${currentStep.index} / ${AIR_TUTORIAL_STEPS.length}`}
            </span>
            {currentStep.optional ? (
              <span className="px-1.5 py-0.5 border border-[rgba(241,237,228,0.16)] font-mono text-[9.5px] uppercase text-[#A8A398]">
                Optional
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close tutorial"
            className="w-7 h-7 inline-flex items-center justify-center border border-[rgba(241,237,228,0.12)] text-[#A8A398] hover:text-[#F1EDE4] hover:border-[#D8794D] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress bar */}
        {!singleLessonMode ? (
          <div className="h-1 bg-[#171715] w-full">
            <div
              className={`h-full bg-[#C6D47B] ${preferences.reducedMotion ? '' : 'transition-all duration-300'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        ) : null}

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1.5">
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.025em] text-[#F1EDE4]">
              {currentStep.title}
            </h2>
            <p className="text-[13.5px] text-[#C6D47B]">{currentStep.summary}</p>
            <p className="text-[13px] leading-[1.6] text-[#A8A398]">{currentStep.instruction}</p>
          </div>

          {/* Live tracking status & practical interactive widget */}
          <div className="bg-[#171715] border border-[rgba(241,237,228,0.1)] p-3.5 space-y-3">
            {currentStep.id === 'camera_setup' ? (
              <div className="grid grid-cols-2 gap-2.5 text-[11.5px]">
                <div className="p-2.5 border border-[rgba(241,237,228,0.08)] space-y-1">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#8B927E]">
                    <Sun className="w-3 h-3 text-[#D8A256]" />
                    Lighting
                  </span>
                  <div className={tracking.lowLightWarning ? 'text-[#D8A256]' : 'text-[#C6D47B]'}>
                    {tracking.lowLightWarning
                      ? 'Dim — add front light or enable boost'
                      : 'Balanced for tracking'}
                  </div>
                </div>
                <div className="p-2.5 border border-[rgba(241,237,228,0.08)] space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#8B927E]">
                    Framing
                  </span>
                  <div className="text-[#F1EDE4]">
                    {tracking.facesDetected > 0 ? 'Face centered in frame' : 'Step back ~1 arm’s length'}
                  </div>
                </div>
              </div>
            ) : currentStep.id === 'detect_hand_face' ? (
              <div className="grid grid-cols-2 gap-2.5 text-[11.5px]">
                <StatusChip
                  label="Hand Detection"
                  ok={tracking.handsDetected >= 1 || progress.sawHandAndFace}
                  value={tracking.handsDetected >= 1 ? `${tracking.handsDetected} detected` : 'Waiting...'}
                />
                <StatusChip
                  label="Face Detection"
                  ok={tracking.facesDetected >= 1 || progress.sawHandAndFace}
                  value={tracking.facesDetected >= 1 ? 'Detected' : 'Waiting...'}
                />
              </div>
            ) : currentStep.id === 'move_cursor' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[#A8A398]">Cursor travel measured</span>
                  <span className={stepSatisfied ? 'text-[#C6D47B]' : 'text-[#D8794D]'}>
                    {Math.min(140, progress.cursorTravelPx)} / 140 px
                  </span>
                </div>
                <div className="h-2 bg-[#24231F] overflow-hidden">
                  <div
                    className={`h-full bg-[#C6D47B] ${preferences.reducedMotion ? '' : 'transition-all duration-150'}`}
                    style={{ width: `${movePct}%` }}
                  />
                </div>
              </div>
            ) : currentStep.id === 'pinch_click' ? (
              <div className="flex items-center justify-between gap-3">
                <div className="text-[11.5px] text-[#A8A398]">
                  Pinch ratio:{' '}
                  <span className="font-mono text-[#F1EDE4]">
                    {gesture.pinchRatio.toFixed(2)}
                  </span>{' '}
                  (trigger below{' '}
                  <span className="font-mono text-[#D8794D]">
                    {preferences.pinchThreshold.toFixed(2)}
                  </span>
                  )
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPinchPracticeCount((c) => c + 1);
                  }}
                  className="px-3 h-8 border border-[#D8794D]/55 bg-[#D8794D]/14 text-[11px] text-[#F1EDE4] cursor-pointer"
                >
                  Practice Target ({pinchPracticeCount})
                </button>
              </div>
            ) : currentStep.id === 'drag_object' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[#A8A398]">Sustained pinch hold</span>
                  <span className={stepSatisfied ? 'text-[#C6D47B]' : 'text-[#D8794D]'}>
                    {Math.min(260, progress.dragHeldMs)} / 260 ms
                  </span>
                </div>
                <div className="relative h-6 bg-[#24231F] border border-[rgba(241,237,228,0.08)] overflow-hidden">
                  <div
                    className={`h-full bg-[#D8794D]/40 border-r-2 border-[#C6D47B] ${preferences.reducedMotion ? '' : 'transition-all duration-100'}`}
                    style={{ width: `${dragPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-[#F1EDE4]">
                    {stepSatisfied ? 'Drag recognized!' : 'Hold pinch to slide bar across'}
                  </span>
                </div>
              </div>
            ) : currentStep.id === 'complete' ? (
              <div className="space-y-2.5">
                <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#8B927E]">
                  Choose Starting Interaction Mode
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['precision', 'navigation', 'creative'] as const).map((mode) => {
                    const profile = OPERATING_MODE_PROFILES[mode];
                    const active = preferences.operatingMode === mode;
                    const Icon =
                      mode === 'precision'
                        ? MousePointer2
                        : mode === 'navigation'
                          ? Compass
                          : Sparkles;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onSelectMode(mode)}
                        className={`p-2.5 border text-left space-y-1 cursor-pointer transition-colors ${
                          active
                            ? 'border-[#C6D47B] bg-[#C6D47B]/14 text-[#F1EDE4]'
                            : 'border-[rgba(241,237,228,0.12)] bg-[#1D1C19] text-[#A8A398] hover:border-[#D8794D]/60'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 text-[#D8794D]" />
                        <div className="text-[11.5px] font-medium">{profile.shortLabel}</div>
                        <div className="text-[10px] text-[#8B927E] leading-snug">
                          {profile.purpose}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 text-[#A8A398]">
                  <Hand className="w-3.5 h-3.5 text-[#D8794D]" />
                  Live gesture:
                  <strong className="font-mono text-[#F1EDE4]">
                    {GESTURE_LABELS[gesture.gestureName]}
                  </strong>
                </span>
                <span className="font-mono text-[10.5px] text-[#8B927E]">
                  {gesture.state} · {Math.round(gesture.confidence * 100)}%
                </span>
              </div>
            )}

            {/* Practical completion banner */}
            {currentStep.practical ? (
              <div
                className={`flex items-center justify-between gap-2 pt-2 border-t border-[rgba(241,237,228,0.08)] font-mono text-[10.5px] ${
                  stepSatisfied ? 'text-[#C6D47B]' : 'text-[#8B927E]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {stepSatisfied ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#C6D47B]" />
                      Recognized with real webcam tracking
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-[#D8794D]" />
                      Waiting for real {currentStep.id.replace(/_/g, ' ')} input...
                    </>
                  )}
                </span>
                {stepSatisfied ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProgress(INITIAL_TUTORIAL_PROGRESS);
                      setStepSatisfied(false);
                    }}
                    className="inline-flex items-center gap-1 text-[#A8A398] hover:text-[#F1EDE4] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Retry
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <p className="text-[11.5px] text-[#787469]">Tip: {currentStep.tip}</p>
        </div>

        {/* Footer navigation */}
        <div className="px-5 py-3.5 border-t border-[rgba(241,237,228,0.1)] bg-[#171715]/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!singleLessonMode && !isFirst ? (
              <button
                type="button"
                onClick={goPrev}
                className="h-9 px-3 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12px] text-[#D9D3C7] inline-flex items-center gap-1 hover:border-[#D8794D] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => (singleLessonMode ? onDismiss() : onComplete(false))}
              className="h-9 px-3 text-[11.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
            >
              {singleLessonMode ? 'Close' : 'Skip Tutorial'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {currentStep.practical && !canContinue ? (
              <button
                type="button"
                onClick={goNext}
                className="h-9 px-3 border border-[rgba(241,237,228,0.14)] bg-[#1D1C19] text-[11.5px] text-[#A8A398] hover:text-[#F1EDE4] cursor-pointer"
              >
                {currentStep.optional ? 'Skip Lesson' : 'Skip for Now'}
              </button>
            ) : null}

            <button
              type="button"
              onClick={goNext}
              className={`h-9 px-4 text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                canContinue
                  ? 'bg-[#D8794D] text-[#171715] hover:bg-[#E38C63]'
                  : 'border border-[#D8794D]/45 bg-[#D8794D]/14 text-[#F1EDE4] hover:bg-[#D8794D]/24'
              }`}
            >
              <span>
                {singleLessonMode
                  ? 'Done'
                  : isLast
                    ? 'Enter AirSpace'
                    : canContinue
                      ? 'Next Step'
                      : 'Continue'}
              </span>
              {!isLast && !singleLessonMode ? <ChevronRight className="w-3.5 h-3.5" /> : null}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusChip({
  label,
  ok,
  value,
}: {
  readonly label: string;
  readonly ok: boolean;
  readonly value: string;
}) {
  return (
    <div
      className={`p-2.5 border space-y-1 ${
        ok
          ? 'border-[#C6D47B]/60 bg-[#C6D47B]/10'
          : 'border-[rgba(241,237,228,0.1)] bg-[#1D1C19]'
      }`}
    >
      <span className="font-mono text-[10px] uppercase text-[#8B927E]">{label}</span>
      <div className={`text-[12px] font-medium ${ok ? 'text-[#C6D47B]' : 'text-[#F1EDE4]'}`}>
        {value}
      </div>
    </div>
  );
}
