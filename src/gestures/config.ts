import type { GestureConfig, GestureType } from '../core/types';

export const DEFAULT_GESTURE_CONFIG: GestureConfig = {
  pinchEnter: 0.34,
  pinchExit: 0.46,
  minConfidence: 0.62,
  holdFrames: 3,
  cooldownMs: 380,
  movementThreshold: 1.35,
  rotationThresholdDeg: 55,
  armThreshold: 1.4,
};

export const GESTURE_LABELS: Readonly<Record<GestureType, string>> = {
  open_palm: 'Open palm',
  closed_fist: 'Closed fist',
  pinch: 'Pinch',
  peace: 'Two-finger',
  point: 'Finger point',
  hand_movement: 'Hand movement',
  hand_rotation: 'Hand rotation',
  arm_movement: 'Arm movement',
  swipe_left: 'Swipe left',
  swipe_right: 'Swipe right',
  swipe_up: 'Swipe up',
  swipe_down: 'Swipe down',
};
