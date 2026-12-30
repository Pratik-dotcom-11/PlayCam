import type {
  AirCursorCoordinates,
  AirGestureEvent,
  AirHeadNavState,
  AirTrackingConfidence,
  AirTutorialStepId,
} from './types';

export interface AirTutorialStepMeta {
  readonly id: AirTutorialStepId;
  readonly index: number;
  readonly title: string;
  readonly optional: boolean;
  readonly practical: boolean;
  readonly summary: string;
  readonly instruction: string;
  readonly tip: string;
}

export const AIR_TUTORIAL_STEPS: readonly AirTutorialStepMeta[] = [
  {
    id: 'intro',
    index: 1,
    title: 'Welcome to AirSpace',
    optional: false,
    practical: false,
    summary: 'Control PlayCam hands-free using natural hand, head, and optional gaze inputs.',
    instruction:
      'AirSpace runs 100% locally inside your browser. No webcam video or facial images are ever uploaded or stored. Press Esc at any time to pause.',
    tip: 'You can always switch between Mouse & Keys and Hands-Free mode from the top header.',
  },
  {
    id: 'camera_setup',
    index: 2,
    title: 'Camera & Lighting Setup',
    optional: false,
    practical: false,
    summary: 'Frame your head and upper torso with even front lighting.',
    instruction:
      'Sit about an arm’s length from your webcam with your shoulders visible and a light source in front of you rather than behind you.',
    tip: 'Turn on Low-Light Boost in Settings if your room is dim.',
  },
  {
    id: 'detect_hand_face',
    index: 3,
    title: 'Verify Hand & Face Detection',
    optional: false,
    practical: true,
    summary: 'Confirm the live vision engine sees both your hand and face.',
    instruction: 'Hold one open hand comfortably inside the camera frame while looking toward the screen.',
    tip: 'Keep fingers separated so all 21 landmarks track cleanly.',
  },
  {
    id: 'move_cursor',
    index: 4,
    title: 'Move the Virtual Cursor',
    optional: false,
    practical: true,
    summary: 'Your index fingertip smoothly steers the spatial cursor.',
    instruction: 'Point naturally and sweep your hand across at least a few inches of screen space.',
    tip: 'Lower smoothing for snappier tracking, or raise it to reduce jitter.',
  },
  {
    id: 'pinch_click',
    index: 5,
    title: 'Pinch to Click',
    optional: false,
    practical: true,
    summary: 'A quick thumb-to-index pinch performs a primary click.',
    instruction: 'Bring your thumb tip and index fingertip gently together, then release.',
    tip: 'You can also tap the practice button below to test targeting directly.',
  },
  {
    id: 'drag_object',
    index: 6,
    title: 'Pinch & Hold to Drag',
    optional: false,
    practical: true,
    summary: 'A sustained pinch grabs panels, sliders, and 3D objects.',
    instruction: 'Pinch and hold for at least 260 ms while moving your hand slightly sideways.',
    tip: 'Release your pinch to drop smoothly in place.',
  },
  {
    id: 'two_finger_scroll',
    index: 7,
    title: 'Two-Finger Scrolling',
    optional: true,
    practical: true,
    summary: 'Scroll inside floating panels without touching a wheel or trackpad.',
    instruction: 'Extend your index and middle fingers together (peace sign) and glide vertically.',
    tip: 'Optional lesson — skip if you prefer Precision Mode or keyboard scrolling.',
  },
  {
    id: 'navigation',
    index: 8,
    title: 'Navigation Control',
    optional: true,
    practical: true,
    summary: 'Reveal the quick menu or switch sections hands-free.',
    instruction: 'Show a steady open palm facing the camera, OR gently turn your head left/right.',
    tip: 'Head navigation latches after each turn until you return to neutral.',
  },
  {
    id: 'two_hand',
    index: 9,
    title: 'Two-Hand Interactions',
    optional: true,
    practical: true,
    summary: 'Scale, move, and rotate 3D objects or panels using both hands.',
    instruction: 'Raise both hands into view simultaneously and move them gently apart or closer.',
    tip: 'Optional advanced lesson — great for Creative Mode on the 3D Canvas.',
  },
  {
    id: 'complete',
    index: 10,
    title: 'Ready to Enter AirSpace',
    optional: false,
    practical: false,
    summary: 'Pick your starting interaction mode and dive in.',
    instruction:
      'You can restart this tutorial, relearn individual gestures, or reset all settings anytime inside Settings → Help.',
    tip: 'Keyboard fallback: 1/2/3 switches modes, M opens Menu, Space pauses, Esc stops safely.',
  },
];

export interface AirTutorialLiveProgress {
  readonly cursorTravelPx: number;
  readonly dragHeldMs: number;
  readonly sawHandAndFace: boolean;
  readonly sawPinchClick: boolean;
  readonly sawDrag: boolean;
  readonly sawScroll: boolean;
  readonly sawNavigation: boolean;
  readonly sawTwoHand: boolean;
}

export const INITIAL_TUTORIAL_PROGRESS: AirTutorialLiveProgress = {
  cursorTravelPx: 0,
  dragHeldMs: 0,
  sawHandAndFace: false,
  sawPinchClick: false,
  sawDrag: false,
  sawScroll: false,
  sawNavigation: false,
  sawTwoHand: false,
};

export interface AirTutorialSignalInput {
  readonly stepId: AirTutorialStepId;
  readonly tracking: AirTrackingConfidence;
  readonly cursor: AirCursorCoordinates;
  readonly gesture: AirGestureEvent;
  readonly headNavState: AirHeadNavState;
  readonly stepTravelDeltaPx: number;
}

/**
 * Pure real-tracking evaluator for onboarding lessons.
 * Never fakes completion — every practical step requires genuine vision/gesture signals.
 */
export function evaluateTutorialStepProgress(
  prev: AirTutorialLiveProgress,
  input: AirTutorialSignalInput,
): { readonly progress: AirTutorialLiveProgress; readonly stepSatisfied: boolean } {
  const { stepId, tracking, cursor, gesture, headNavState, stepTravelDeltaPx } = input;

  const sawHandAndFace =
    prev.sawHandAndFace || (tracking.handsDetected >= 1 && tracking.facesDetected >= 1);

  const cursorTravelPx =
    stepId === 'move_cursor' && cursor.active
      ? prev.cursorTravelPx + Math.max(0, stepTravelDeltaPx)
      : prev.cursorTravelPx;

  const sawPinchClick =
    prev.sawPinchClick ||
    (stepId === 'pinch_click' &&
      (gesture.kind === 'pinch_select_start' ||
        (gesture.gestureName === 'pinch' &&
          (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING' || gesture.state === 'RELEASED'))));

  const dragHeldMs =
    stepId === 'drag_object' && gesture.isPinching
      ? Math.max(prev.dragHeldMs, gesture.movement.holdDurationMs)
      : prev.dragHeldMs;

  const sawDrag =
    prev.sawDrag ||
    (stepId === 'drag_object' &&
      ((gesture.isPinching && gesture.movement.holdDurationMs >= 260) ||
        gesture.movement.pinchClassification === 'drag'));

  const sawScroll =
    prev.sawScroll ||
    (stepId === 'two_finger_scroll' &&
      gesture.gestureName === 'two_finger' &&
      (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING'));

  const sawNavigation =
    prev.sawNavigation ||
    (stepId === 'navigation' &&
      ((gesture.gestureName === 'open_palm' &&
        (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING')) ||
        headNavState.direction === 'left' ||
        headNavState.direction === 'right'));

  const sawTwoHand =
    prev.sawTwoHand ||
    (stepId === 'two_hand' &&
      (tracking.handsDetected >= 2 ||
        (gesture.isTwoHand && (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING'))));

  const next: AirTutorialLiveProgress = {
    cursorTravelPx: Math.round(cursorTravelPx),
    dragHeldMs: Math.round(dragHeldMs),
    sawHandAndFace,
    sawPinchClick,
    sawDrag,
    sawScroll,
    sawNavigation,
    sawTwoHand,
  };

  let stepSatisfied = true;
  switch (stepId) {
    case 'detect_hand_face':
      stepSatisfied = next.sawHandAndFace;
      break;
    case 'move_cursor':
      stepSatisfied = next.cursorTravelPx >= 140;
      break;
    case 'pinch_click':
      stepSatisfied = next.sawPinchClick;
      break;
    case 'drag_object':
      stepSatisfied = next.sawDrag;
      break;
    case 'two_finger_scroll':
      stepSatisfied = next.sawScroll;
      break;
    case 'navigation':
      stepSatisfied = next.sawNavigation;
      break;
    case 'two_hand':
      stepSatisfied = next.sawTwoHand;
      break;
    default:
      stepSatisfied = true;
      break;
  }

  return { progress: next, stepSatisfied };
}
