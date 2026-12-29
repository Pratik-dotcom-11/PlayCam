import type { HandednessLabel } from './vision';

export type GestureType =
  | 'pinch'
  | 'open_palm'
  | 'closed_fist'
  | 'point'
  | 'peace'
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
}

export interface GestureBinding {
  readonly gesture: GestureType;
  readonly actionId: string;
  readonly label: string;
  readonly enabled: boolean;
}

export type GestureListener = (event: GestureEvent) => void;
