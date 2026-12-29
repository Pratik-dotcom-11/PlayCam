import type {
  ArmGestureState,
  ArmMovementAction,
  GestureBinding,
  GestureConfig,
  GestureEvent,
  GestureFrameSnapshot,
  GestureListener,
  GesturePhase,
  GestureType,
  HandGestureState,
  HandednessLabel,
  VisionFrame,
} from '../core/types';
import {
  classifyStaticHandPose,
  computeHandRotationDeg,
  computePinchRatio,
} from './classifiers';
import { DEFAULT_GESTURE_CONFIG } from './config';

interface HandTemporalState {
  smoothedPinch: number;
  isPinching: boolean;
  smoothedPos: { x: number; y: number; z: number };
  smoothedVel: { x: number; y: number };
  smoothedRotDeg: number;
  smoothedRotSpeed: number;
  activeGesture: GestureType | null;
  candidateGesture: GestureType | null;
  candidateFrames: number;
  activeConfidence: number;
  lastSwipeMs: number;
  lastMoveEventMs: number;
  lastRotEventMs: number;
  lastTimestampMs: number;
}

interface ArmTemporalState {
  leftLift: number;
  rightLift: number;
  leftSpeed: number;
  rightSpeed: number;
  lastArmEventMs: number;
  lastTimestampMs: number;
  action: ArmMovementAction;
}

function angleDeltaDeg(next: number, prev: number): number {
  let d = next - prev;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function emptyArmState(): ArmGestureState {
  return {
    detected: false,
    leftLift: 0,
    rightLift: 0,
    leftSpeed: 0,
    rightSpeed: 0,
    confidence: 0,
    action: 'idle',
  };
}

const MAX_RECENT_EVENTS = 10;

/**
 * Stateful, framework-agnostic gesture recognition pipeline.
 * Consumes real MediaPipe VisionFrames and emits smoothed, debounced GestureEvents.
 */
export class GestureEngine {
  private readonly listeners = new Set<GestureListener>();
  private readonly bindings = new Map<string, GestureBinding>();
  private readonly handStates = new Map<string, HandTemporalState>();
  private armState: ArmTemporalState = {
    leftLift: 0,
    rightLift: 0,
    leftSpeed: 0,
    rightSpeed: 0,
    lastArmEventMs: 0,
    lastTimestampMs: 0,
    action: 'idle',
  };
  private recentEvents: GestureEvent[] = [];
  private config: GestureConfig;
  private lastSnapshot: GestureFrameSnapshot = {
    timestampMs: 0,
    hands: [],
    arms: emptyArmState(),
    activeEvents: [],
    recentEvents: [],
    primaryGesture: null,
    primaryConfidence: 0,
    isPinching: false,
  };

  constructor(initialConfig?: Partial<GestureConfig>) {
    this.config = { ...DEFAULT_GESTURE_CONFIG, ...initialConfig };
  }

  public getConfig(): GestureConfig {
    return this.config;
  }

  public updateConfig(patch: Partial<GestureConfig>): GestureConfig {
    const nextEnter =
      typeof patch.pinchEnter === 'number' ? Math.max(0.12, Math.min(0.75, patch.pinchEnter)) : this.config.pinchEnter;
    const rawExit =
      typeof patch.pinchExit === 'number' ? Math.max(0.18, Math.min(0.95, patch.pinchExit)) : this.config.pinchExit;
    // Always enforce hysteresis gap so exit > enter
    const nextExit = Math.max(nextEnter + 0.05, rawExit);

    this.config = {
      ...this.config,
      ...patch,
      pinchEnter: nextEnter,
      pinchExit: nextExit,
    };
    return this.config;
  }

  public subscribe(listener: GestureListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setBinding(binding: GestureBinding): void {
    this.bindings.set(binding.gesture, binding);
  }

  public getBindings(): readonly GestureBinding[] {
    return Array.from(this.bindings.values());
  }

  public getLatestSnapshot(): GestureFrameSnapshot {
    return this.lastSnapshot;
  }

  public reset(): void {
    this.handStates.clear();
    this.recentEvents = [];
    this.armState = {
      leftLift: 0,
      rightLift: 0,
      leftSpeed: 0,
      rightSpeed: 0,
      lastArmEventMs: 0,
      lastTimestampMs: 0,
      action: 'idle',
    };
    this.lastSnapshot = {
      timestampMs: 0,
      hands: [],
      arms: emptyArmState(),
      activeEvents: [],
      recentEvents: [],
      primaryGesture: null,
      primaryConfidence: 0,
      isPinching: false,
    };
  }

  public process(frame: VisionFrame | null, nowMs?: number): GestureFrameSnapshot {
    const ts = nowMs ?? frame?.timestampMs ?? performance.now();
    if (!frame) {
      this.handStates.clear();
      this.armState.action = 'idle';
      this.lastSnapshot = {
        timestampMs: ts,
        hands: [],
        arms: emptyArmState(),
        activeEvents: [],
        recentEvents: this.recentEvents,
        primaryGesture: null,
        primaryConfidence: 0,
        isPinching: false,
      };
      return this.lastSnapshot;
    }

    const activeEvents: GestureEvent[] = [];
    const seenHandKeys = new Set<string>();
    const handResults: HandGestureState[] = [];

    frame.hands.forEach((hand, index) => {
      const key = hand.handedness !== 'Unknown' ? hand.handedness : `hand-${index}`;
      seenHandKeys.add(key);

      const lms = hand.landmarks;
      const palm = lms[9] ?? lms[0];
      if (!palm) return;

      const rawPinch = computePinchRatio(lms);
      const rawRot = computeHandRotationDeg(lms);

      let st = this.handStates.get(key);
      if (!st) {
        st = {
          smoothedPinch: rawPinch,
          isPinching: rawPinch < this.config.pinchEnter,
          smoothedPos: { x: palm.x, y: palm.y, z: palm.z },
          smoothedVel: { x: 0, y: 0 },
          smoothedRotDeg: rawRot,
          smoothedRotSpeed: 0,
          activeGesture: null,
          candidateGesture: null,
          candidateFrames: 0,
          activeConfidence: 0,
          lastSwipeMs: 0,
          lastMoveEventMs: 0,
          lastRotEventMs: 0,
          lastTimestampMs: ts,
        };
        this.handStates.set(key, st);
      }

      const dt = Math.max(0.008, Math.min(0.12, (ts - st.lastTimestampMs) / 1000 || 1 / 60));
      st.lastTimestampMs = ts;

      // Temporal smoothing (exponential moving average)
      const pinchAlpha = 1 - Math.exp(-18 * dt);
      st.smoothedPinch += (rawPinch - st.smoothedPinch) * pinchAlpha;

      // Pinch hysteresis prevents rapid flickering near threshold
      if (st.isPinching) {
        if (st.smoothedPinch > this.config.pinchExit) {
          st.isPinching = false;
        }
      } else if (st.smoothedPinch < this.config.pinchEnter) {
        st.isPinching = true;
      }

      // Smoothed hand position & velocity (normalized screen coords/sec)
      const posAlpha = 1 - Math.exp(-16 * dt);
      const prevX = st.smoothedPos.x;
      const prevY = st.smoothedPos.y;
      st.smoothedPos.x += (palm.x - st.smoothedPos.x) * posAlpha;
      st.smoothedPos.y += (palm.y - st.smoothedPos.y) * posAlpha;
      st.smoothedPos.z += (palm.z - st.smoothedPos.z) * posAlpha;

      const instVx = (st.smoothedPos.x - prevX) / dt;
      const instVy = (st.smoothedPos.y - prevY) / dt;
      const velAlpha = 1 - Math.exp(-10 * dt);
      st.smoothedVel.x += (instVx - st.smoothedVel.x) * velAlpha;
      st.smoothedVel.y += (instVy - st.smoothedVel.y) * velAlpha;
      const speed = Math.hypot(st.smoothedVel.x, st.smoothedVel.y);

      // Smoothed hand rotation & angular velocity
      const rotDelta = angleDeltaDeg(rawRot, st.smoothedRotDeg);
      const rotAlpha = 1 - Math.exp(-12 * dt);
      const prevRot = st.smoothedRotDeg;
      st.smoothedRotDeg += rotDelta * rotAlpha;
      const instRotSpeed = angleDeltaDeg(st.smoothedRotDeg, prevRot) / dt;
      st.smoothedRotSpeed += (instRotSpeed - st.smoothedRotSpeed) * velAlpha;

      // Classify static hand gesture
      const classified = classifyStaticHandPose(lms, st.smoothedPinch, st.isPinching, this.config);
      const passesMin = classified.gesture !== null && classified.confidence >= this.config.minConfidence;
      const nextCandidate = passesMin ? classified.gesture : null;

      // Anti-accidental-trigger debounce via consecutive holdFrames
      if (nextCandidate === st.candidateGesture) {
        st.candidateFrames = Math.min(30, st.candidateFrames + 1);
      } else {
        st.candidateGesture = nextCandidate;
        st.candidateFrames = 1;
      }

      if (st.candidateFrames >= this.config.holdFrames) {
        if (st.candidateGesture !== st.activeGesture) {
          if (st.activeGesture) {
            const endEv = this.createEvent(st.activeGesture, 'end', hand.handedness, st.activeConfidence, ts, st.smoothedPos);
            activeEvents.push(endEv);
            this.recordAndEmit(endEv);
          }
          st.activeGesture = st.candidateGesture;
          st.activeConfidence = classified.confidence;
          if (st.activeGesture) {
            const startEv = this.createEvent(st.activeGesture, 'start', hand.handedness, classified.confidence, ts, st.smoothedPos);
            activeEvents.push(startEv);
            this.recordAndEmit(startEv);
          }
        } else if (st.activeGesture) {
          const confAlpha = 1 - Math.exp(-10 * dt);
          st.activeConfidence += (classified.confidence - st.activeConfidence) * confAlpha;
          const holdEv = this.createEvent(st.activeGesture, 'hold', hand.handedness, st.activeConfidence, ts, st.smoothedPos);
          activeEvents.push(holdEv);
        }
      }

      // Discrete directional swipe + continuous hand movement
      if (speed > this.config.movementThreshold && ts - st.lastSwipeMs > this.config.cooldownMs) {
        const swipeType: GestureType =
          Math.abs(st.smoothedVel.x) > Math.abs(st.smoothedVel.y)
            ? st.smoothedVel.x > 0
              ? 'swipe_right'
              : 'swipe_left'
            : st.smoothedVel.y > 0
              ? 'swipe_down'
              : 'swipe_up';
        st.lastSwipeMs = ts;
        const conf = Math.min(1, speed / (this.config.movementThreshold * 1.6));
        const ev = this.createEvent(swipeType, 'trigger', hand.handedness, conf, ts, st.smoothedPos, speed);
        activeEvents.push(ev);
        this.recordAndEmit(ev);
      } else if (speed > this.config.movementThreshold * 0.48 && ts - st.lastMoveEventMs > 280) {
        st.lastMoveEventMs = ts;
        const conf = Math.min(1, speed / (this.config.movementThreshold * 1.2));
        const ev = this.createEvent('hand_movement', 'trigger', hand.handedness, conf, ts, st.smoothedPos, speed);
        activeEvents.push(ev);
        this.recordAndEmit(ev);
      }

      // Hand rotation event
      if (
        Math.abs(st.smoothedRotSpeed) > this.config.rotationThresholdDeg &&
        ts - st.lastRotEventMs > 300
      ) {
        st.lastRotEventMs = ts;
        const conf = Math.min(1, Math.abs(st.smoothedRotSpeed) / (this.config.rotationThresholdDeg * 1.8));
        const ev = this.createEvent(
          'hand_rotation',
          'trigger',
          hand.handedness,
          conf,
          ts,
          st.smoothedPos,
          st.smoothedRotDeg,
        );
        activeEvents.push(ev);
        this.recordAndEmit(ev);
      }

      handResults.push({
        handedness: hand.handedness,
        activeGesture: st.activeGesture,
        candidateGesture: st.candidateGesture,
        confidence: st.activeGesture ? st.activeConfidence : classified.confidence,
        pinchRatio: st.smoothedPinch,
        isPinching: st.isPinching,
        fingers: classified.fingers,
        position: { ...st.smoothedPos },
        velocity: { x: st.smoothedVel.x, y: st.smoothedVel.y, speed },
        rotationDeg: st.smoothedRotDeg,
        rotationSpeedDeg: st.smoothedRotSpeed,
      });
    });

    // Cleanly emit end events for hands that left frame
    for (const [key, st] of this.handStates.entries()) {
      if (!seenHandKeys.has(key)) {
        if (st.activeGesture) {
          const endEv = this.createEvent(
            st.activeGesture,
            'end',
            (key === 'Left' || key === 'Right' ? key : 'Unknown') as HandednessLabel,
            st.activeConfidence,
            ts,
            st.smoothedPos,
          );
          activeEvents.push(endEv);
          this.recordAndEmit(endEv);
        }
        this.handStates.delete(key);
      }
    }

    // Arm movement classification from MediaPipe Pose Landmarker
    const arms = this.processArmMotion(frame, ts, activeEvents);

    // Choose primary gesture for compact UI readout
    let primaryGesture: GestureType | null = null;
    let primaryConfidence = 0;
    for (const h of handResults) {
      if (h.activeGesture && h.confidence > primaryConfidence) {
        primaryGesture = h.activeGesture;
        primaryConfidence = h.confidence;
      }
    }
    if (!primaryGesture && arms.action !== 'idle') {
      primaryGesture = 'arm_movement';
      primaryConfidence = arms.confidence;
    }

    this.lastSnapshot = {
      timestampMs: ts,
      hands: handResults,
      arms,
      activeEvents,
      recentEvents: this.recentEvents,
      primaryGesture,
      primaryConfidence,
      isPinching: handResults.some((h) => h.isPinching),
    };

    return this.lastSnapshot;
  }

  private processArmMotion(
    frame: VisionFrame,
    ts: number,
    activeEvents: GestureEvent[],
  ): ArmGestureState {
    const pose = frame.poses[0];
    if (!pose) {
      this.armState.action = 'idle';
      return emptyArmState();
    }

    const { leftShoulder, rightShoulder, leftWrist, rightWrist } = pose.arms;
    if (!leftShoulder || !rightShoulder || !leftWrist || !rightWrist) {
      this.armState.action = 'idle';
      return emptyArmState();
    }

    const shoulderSpan = Math.max(
      0.08,
      Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y),
    );
    const dt = Math.max(0.008, Math.min(0.12, (ts - this.armState.lastTimestampMs) / 1000 || 1 / 60));
    this.armState.lastTimestampMs = ts;

    // Positive lift = wrist raised above shoulder
    const rawLeftLift = (leftShoulder.y - leftWrist.y) / shoulderSpan;
    const rawRightLift = (rightShoulder.y - rightWrist.y) / shoulderSpan;

    const alpha = 1 - Math.exp(-12 * dt);
    const prevL = this.armState.leftLift;
    const prevR = this.armState.rightLift;
    this.armState.leftLift += (rawLeftLift - this.armState.leftLift) * alpha;
    this.armState.rightLift += (rawRightLift - this.armState.rightLift) * alpha;

    const instSpeedL = (prevL - this.armState.leftLift) / dt;
    const instSpeedR = (prevR - this.armState.rightLift) / dt;
    const sAlpha = 1 - Math.exp(-10 * dt);
    this.armState.leftSpeed += (instSpeedL - this.armState.leftSpeed) * sAlpha;
    this.armState.rightSpeed += (instSpeedR - this.armState.rightSpeed) * sAlpha;

    const absL = Math.abs(this.armState.leftSpeed);
    const absR = Math.abs(this.armState.rightSpeed);
    let action: ArmMovementAction = 'idle';
    let confidence = 0;

    if (
      this.armState.leftSpeed > this.config.armThreshold &&
      this.armState.rightSpeed > this.config.armThreshold
    ) {
      action = 'flap';
      confidence = Math.min(1, Math.min(absL, absR) / (this.config.armThreshold * 1.4));
    } else if (Math.max(absL, absR) > this.config.armThreshold * 1.2) {
      action = 'sweep';
      confidence = Math.min(1, Math.max(absL, absR) / (this.config.armThreshold * 1.8));
    } else if (this.armState.leftLift > 0.35 && this.armState.leftLift > this.armState.rightLift + 0.15) {
      action = 'raise_left';
      confidence = Math.min(1, this.armState.leftLift / 0.9);
    } else if (this.armState.rightLift > 0.35 && this.armState.rightLift > this.armState.leftLift + 0.15) {
      action = 'raise_right';
      confidence = Math.min(1, this.armState.rightLift / 0.9);
    }

    if ((action === 'flap' || action === 'sweep') && ts - this.armState.lastArmEventMs > this.config.cooldownMs) {
      this.armState.lastArmEventMs = ts;
      const ev = this.createEvent('arm_movement', 'trigger', 'Unknown', confidence, ts, {
        x: (leftWrist.x + rightWrist.x) * 0.5,
        y: (leftWrist.y + rightWrist.y) * 0.5,
        z: 0,
      });
      activeEvents.push(ev);
      this.recordAndEmit(ev);
    }

    this.armState.action = action;
    return {
      detected: true,
      leftLift: this.armState.leftLift,
      rightLift: this.armState.rightLift,
      leftSpeed: this.armState.leftSpeed,
      rightSpeed: this.armState.rightSpeed,
      confidence,
      action,
    };
  }

  private createEvent(
    type: GestureType,
    phase: GesturePhase,
    handedness: HandednessLabel,
    confidence: number,
    timestampMs: number,
    position: { readonly x: number; readonly y: number; readonly z: number },
    value?: number,
  ): GestureEvent {
    return {
      type,
      phase,
      handedness,
      confidence: Math.round(confidence * 100) / 100,
      timestampMs,
      position: { x: position.x, y: position.y, z: position.z },
      value,
    };
  }

  private recordAndEmit(event: GestureEvent): void {
    this.recentEvents = [event, ...this.recentEvents].slice(0, MAX_RECENT_EVENTS);
    this.emit(event);
  }

  public emit(event: GestureEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public dispose(): void {
    this.listeners.clear();
    this.bindings.clear();
    this.handStates.clear();
    this.recentEvents = [];
  }
}
