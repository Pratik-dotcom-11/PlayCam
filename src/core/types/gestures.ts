import type { HandednessLabel } from './vision';

export type GestureType =
  | 'pinch'
  | 'open_palm'
  | 'closed_fist'
  | 'point'
  | 'peace'
  | 'hand_movement'
  | 'hand_rotation'
  | 'arm_movement'
  | 'swipe_left'
  | 'swipe_right'
  | 'swipe_up'
  | 'swipe_down';

export type GesturePhase = 'start' | 'hold' | 'end' | 'trigger';

export interface GestureEvent {
  readonly type: GestureType;
  readonly phase: GesturePhase;
  readonly handedness: HandednessLabel;
  readonly confidence: number;
  readonly timestampMs: number;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly value?: number;
}

export interface GestureBinding {
  readonly gesture: GestureType;
  readonly actionId: string;
  readonly label: string;
  readonly enabled: boolean;
}

export interface GestureConfig {
  /** Normalized thumb-index ratio below which pinch engages */
  readonly pinchEnter: number;
  /** Normalized thumb-index ratio above which pinch releases (hysteresis) */
  readonly pinchExit: number;
  /** Minimum smoothed confidence required to activate a static gesture */
  readonly minConfidence: number;
  /** Consecutive frames required before confirming a gesture transition */
  readonly holdFrames: number;
  /** Minimum milliseconds between discrete trigger events */
  readonly cooldownMs: number;
  /** Normalized screen-widths/sec speed to trigger hand movement / swipe */
  readonly movementThreshold: number;
  /** Degrees/sec angular velocity to report active hand rotation */
  readonly rotationThresholdDeg: number;
  /** Normalized arm velocity threshold to trigger arm movement / flap */
  readonly armThreshold: number;
}

export interface FingerExtensionMap {
  readonly thumb: boolean;
  readonly index: boolean;
  readonly middle: boolean;
  readonly ring: boolean;
  readonly pinky: boolean;
}

export interface HandGestureState {
  readonly handedness: HandednessLabel;
  readonly activeGesture: GestureType | null;
  readonly candidateGesture: GestureType | null;
  readonly confidence: number;
  readonly pinchRatio: number;
  readonly isPinching: boolean;
  readonly fingers: FingerExtensionMap;
  readonly position: { readonly x: number; readonly y: number; readonly z: number };
  readonly velocity: { readonly x: number; readonly y: number; readonly speed: number };
  readonly rotationDeg: number;
  readonly rotationSpeedDeg: number;
}

export type ArmMovementAction = 'idle' | 'raise_left' | 'raise_right' | 'flap' | 'sweep';

export interface ArmGestureState {
  readonly detected: boolean;
  readonly leftLift: number;
  readonly rightLift: number;
  readonly leftSpeed: number;
  readonly rightSpeed: number;
  readonly confidence: number;
  readonly action: ArmMovementAction;
}

export interface GestureFrameSnapshot {
  readonly timestampMs: number;
  readonly hands: readonly HandGestureState[];
  readonly arms: ArmGestureState;
  readonly activeEvents: readonly GestureEvent[];
  readonly recentEvents: readonly GestureEvent[];
  readonly primaryGesture: GestureType | null;
  readonly primaryConfidence: number;
  readonly isPinching: boolean;
}

export type GestureListener = (event: GestureEvent) => void;
