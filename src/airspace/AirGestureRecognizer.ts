import { computeFingerExtensions } from '../gestures/classifiers';
import { selectPreferredHand } from './AirCalibrationManager';
import { GESTURE_LABELS } from './AirSpaceSettings';
import type {
  AirGestureEnabledMap,
  AirGestureEvent,
  AirGestureKind,
  AirGestureMovementInfo,
  AirGestureName,
  AirGestureState,
  AirHandLandmarkFrame,
} from './types';

export interface AirGestureRecognizerOptions {
  readonly releaseOffset?: number;
  readonly activationDelayScale?: number;
  readonly cooldownScale?: number;
  readonly enabledGestures?: AirGestureEnabledMap;
}

interface CandidatePose {
  readonly name: AirGestureName;
  readonly confidence: number;
  readonly activeHand: 'Left' | 'Right' | 'Both' | 'None';
  readonly activationDelayMs: number;
  readonly releaseGraceMs: number;
  readonly cooldownMs: number;
  readonly isTwoHand: boolean;
}

const ZERO_MOVEMENT: AirGestureMovementInfo = {
  deltaX: 0,
  deltaY: 0,
  velocityNormPerSec: 0,
  twoHandSpreadDelta: 0,
  twoHandRotationDeltaDeg: 0,
  twoHandMidDeltaX: 0,
  twoHandMidDeltaY: 0,
  twoHandSpan: null,
  twoHandInitialSpan: null,
  twoHandMidpointX: null,
  twoHandMidpointY: null,
  holdDurationMs: 0,
  pinchClassification: 'none',
  scrollDeltaY: 0,
  navigationDeltaX: 0,
};

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

function normalizeAngleDeltaDeg(deltaDeg: number): number {
  let d = deltaDeg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/**
 * Phase 4 Gesture Recognition & Temporal State Machine Engine.
 * Receives real 21-landmark frames, finger extensions, palm orientation, distances, velocity,
 * and confidence; disambiguates 7 gesture classes (single & two-hand); enforces
 * IDLE -> CANDIDATE -> ACTIVATED -> HOLDING -> RELEASED -> COOLDOWN -> TRACKING_LOST
 * transitions; prevents repeated firing and tracking-loss false releases.
 */
export class AirGestureRecognizer {
  private state: AirGestureState = 'IDLE';
  private currentGesture: AirGestureName = 'none';
  private candidateGesture: AirGestureName = 'none';
  private activeHand: 'Left' | 'Right' | 'Both' | 'None' = 'None';

  private candidateStartMs = 0;
  private activationTimeMs = 0;
  private lastMatchingFrameMs = 0;
  private cooldownUntilMs = 0;
  private lastReleaseSummary: string | null = null;
  private lastReleaseShowUntilMs = 0;

  private smoothedPinch = 0.72;
  private isPinching = false;
  private prevSingleAnchor: { x: number; y: number; ts: number } | null = null;
  private prevTwoHandState: {
    span: number;
    midX: number;
    midY: number;
    angleDeg: number;
    ts: number;
  } | null = null;
  private initialTwoHandSpan: number | null = null;

  public reset(): void {
    this.state = 'IDLE';
    this.currentGesture = 'none';
    this.candidateGesture = 'none';
    this.activeHand = 'None';
    this.candidateStartMs = 0;
    this.activationTimeMs = 0;
    this.lastMatchingFrameMs = 0;
    this.cooldownUntilMs = 0;
    this.lastReleaseSummary = null;
    this.lastReleaseShowUntilMs = 0;
    this.smoothedPinch = 0.72;
    this.isPinching = false;
    this.prevSingleAnchor = null;
    this.prevTwoHandState = null;
    this.initialTwoHandSpan = null;
  }

  public process(
    hands: readonly AirHandLandmarkFrame[],
    pinchThreshold: number,
    dwellProgress: number,
    dwellConfirmedThisFrame: boolean,
    nowMs: number,
    preferredHand: 'auto' | 'Right' | 'Left' = 'auto',
    minConfidenceThreshold = 0.52,
    mirrored = true,
    options: AirGestureRecognizerOptions = {},
  ): AirGestureEvent {
    const primaryHand = selectPreferredHand(hands, preferredHand);
    const releaseOffset = Math.max(0.06, Math.min(0.28, options.releaseOffset ?? 0.14));
    const activationDelayScale = Math.max(0.5, Math.min(2.0, options.activationDelayScale ?? 1.0));
    const cooldownScale = Math.max(0.5, Math.min(2.0, options.cooldownScale ?? 1.0));
    const enabledGestures = options.enabledGestures;

    // Clear expired release feedback banner (~1.2s visibility)
    if (this.lastReleaseSummary && nowMs > this.lastReleaseShowUntilMs) {
      this.lastReleaseSummary = null;
    }

    // Tracking Loss Guard: NEVER trigger a false RELEASED event when hands leave frame
    const usableMinConf = Math.max(0.25, minConfidenceThreshold * 0.72);
    if (!primaryHand || primaryHand.confidence < usableMinConf) {
      this.isPinching = false;
      this.smoothedPinch = 0.72;
      this.prevSingleAnchor = null;
      this.prevTwoHandState = null;
      this.initialTwoHandSpan = null;
      this.candidateGesture = 'none';

      if (hands.length === 0) {
        this.state = 'TRACKING_LOST';
        this.currentGesture = 'none';
        this.activeHand = 'None';
      } else {
        this.state = 'IDLE';
        this.currentGesture = 'none';
        this.activeHand = 'None';
      }

      return {
        gestureName: 'none',
        label: this.state === 'TRACKING_LOST' ? 'Tracking Lost' : 'Neutral',
        activeHand: 'None',
        confidence: 0,
        state: this.state,
        progress: 0,
        activationTimeMs: null,
        timestampMs: nowMs,
        releaseSummary: this.lastReleaseSummary,
        pinchRatio: this.smoothedPinch,
        isPinching: false,
        isTwoHand: false,
        movement: ZERO_MOVEMENT,
        kind: dwellConfirmedThisFrame ? 'dwell_confirm' : 'neutral',
        dwellProgress,
      };
    }

    if (this.state === 'TRACKING_LOST') {
      this.state = 'IDLE';
    }

    // Compute hand movement kinematics in mirror-consistent visual coords
    const anchorRaw = primaryHand.indexTip ?? primaryHand.palmCenter ?? primaryHand.wrist;
    const anchorX = anchorRaw ? (mirrored ? 1 - anchorRaw.x : anchorRaw.x) : 0.5;
    const anchorY = anchorRaw ? anchorRaw.y : 0.5;

    let deltaX = 0;
    let deltaY = 0;
    let velocityNormPerSec = 0;
    if (this.prevSingleAnchor) {
      const dtSec = Math.max(0.01, (nowMs - this.prevSingleAnchor.ts) / 1000);
      deltaX = anchorX - this.prevSingleAnchor.x;
      deltaY = anchorY - this.prevSingleAnchor.y;
      velocityNormPerSec = Math.hypot(deltaX, deltaY) / dtSec;
    }
    this.prevSingleAnchor = { x: anchorX, y: anchorY, ts: nowMs };

    // Smooth thumb-index pinch ratio for hysteresis evaluation
    this.smoothedPinch += (primaryHand.pinchRatio - this.smoothedPinch) * 0.42;
    const pinchEnter = Math.max(0.18, Math.min(0.55, pinchThreshold));
    const pinchExit = Math.min(0.88, pinchEnter + releaseOffset);

    if (this.isPinching) {
      if (this.smoothedPinch > pinchExit) {
        this.isPinching = false;
      }
    } else if (this.smoothedPinch < pinchEnter) {
      this.isPinching = true;
    }

    // Two-hand kinematics (strictly evaluated ONLY when two reliable distinct hands are present)
    let twoHandSpreadDelta = 0;
    let twoHandRotationDeltaDeg = 0;
    let twoHandMidDeltaX = 0;
    let twoHandMidDeltaY = 0;
    let currentTwoHandSpan: number | null = null;
    let currentTwoHandMidX: number | null = null;
    let currentTwoHandMidY: number | null = null;
    const twoHandsValid =
      hands.length >= 2 &&
      hands[0].confidence >= usableMinConf &&
      hands[1].confidence >= usableMinConf &&
      hands[0].stableId !== hands[1].stableId;

    if (twoHandsValid) {
      const hA = hands[0].palmCenter ?? hands[0].wrist;
      const hB = hands[1].palmCenter ?? hands[1].wrist;
      if (hA && hB) {
        const ax = mirrored ? 1 - hA.x : hA.x;
        const bx = mirrored ? 1 - hB.x : hB.x;
        const ay = hA.y;
        const by = hB.y;
        const span = Math.max(0.04, Math.hypot(bx - ax, by - ay));
        const midX = (ax + bx) * 0.5;
        const midY = (ay + by) * 0.5;
        // Left-to-right ordered vector prevents 180° flips if list order alternates
        const orderedDx = ax <= bx ? bx - ax : ax - bx;
        const orderedDy = ax <= bx ? by - ay : ay - by;
        const angleDeg = (Math.atan2(orderedDy, orderedDx) * 180) / Math.PI;

        currentTwoHandSpan = Number(span.toFixed(4));
        currentTwoHandMidX = Number(midX.toFixed(4));
        currentTwoHandMidY = Number(midY.toFixed(4));

        if (this.initialTwoHandSpan === null) {
          this.initialTwoHandSpan = currentTwoHandSpan;
        }

        if (this.prevTwoHandState) {
          // Clamp sudden per-frame landmark spikes to prevent visual jumps
          const rawSpread = span - this.prevTwoHandState.span;
          const rawRot = normalizeAngleDeltaDeg(angleDeg - this.prevTwoHandState.angleDeg);
          const rawMidX = midX - this.prevTwoHandState.midX;
          const rawMidY = midY - this.prevTwoHandState.midY;

          twoHandSpreadDelta = Math.max(-0.14, Math.min(0.14, rawSpread));
          twoHandRotationDeltaDeg = Math.max(-22, Math.min(22, rawRot));
          twoHandMidDeltaX = Math.max(-0.12, Math.min(0.12, rawMidX));
          twoHandMidDeltaY = Math.max(-0.12, Math.min(0.12, rawMidY));
        }

        this.prevTwoHandState = {
          span: this.prevTwoHandState
            ? this.prevTwoHandState.span + twoHandSpreadDelta * 0.72
            : span,
          midX: this.prevTwoHandState
            ? this.prevTwoHandState.midX + twoHandMidDeltaX * 0.65
            : midX,
          midY: this.prevTwoHandState
            ? this.prevTwoHandState.midY + twoHandMidDeltaY * 0.65
            : midY,
          angleDeg: this.prevTwoHandState
            ? this.prevTwoHandState.angleDeg + twoHandRotationDeltaDeg * 0.72
            : angleDeg,
          ts: nowMs,
        };
      }
    } else {
      this.prevTwoHandState = null;
      this.initialTwoHandSpan = null;
    }

    // Classify highest-priority unambiguous candidate gesture from real landmark geometry
    const rawCandidate = this.classifyCandidate({
      hands,
      primaryHand,
      twoHandsValid,
      twoHandSpreadDelta,
      twoHandRotationDeltaDeg,
      twoHandMidDeltaX,
      velocityNormPerSec,
      pinchExit,
    });

    // Enforce individual gesture enable/disable toggles from Settings
    const candidate: CandidatePose =
      rawCandidate.name !== 'none' && enabledGestures && enabledGestures[rawCandidate.name] === false
        ? {
            name: 'none',
            confidence: 0,
            activeHand: 'None',
            activationDelayMs: 0,
            releaseGraceMs: 0,
            cooldownMs: 0,
            isTwoHand: false,
          }
        : rawCandidate;

    // Respect post-release cooldown window before accepting any new gesture activation
    if (this.state === 'COOLDOWN') {
      if (nowMs >= this.cooldownUntilMs) {
        this.state = 'IDLE';
        this.currentGesture = 'none';
      } else {
        return this.buildEvent(
          'none',
          'None',
          0,
          'COOLDOWN',
          0,
          null,
          nowMs,
          {
            ...ZERO_MOVEMENT,
            deltaX,
            deltaY,
            velocityNormPerSec,
          },
          'neutral',
          dwellProgress,
        );
      }
    }

    const isActivelyHeld = this.state === 'ACTIVATED' || this.state === 'HOLDING';
    let emitKind: AirGestureKind = dwellConfirmedThisFrame ? 'dwell_confirm' : 'neutral';

    if (isActivelyHeld) {
      // Hysteresis: Allow currently active gesture slightly softer keep-alive criteria
      const sameAsHeld =
        candidate.name === this.currentGesture ||
        (this.currentGesture === 'pinch' && this.isPinching);

      if (sameAsHeld) {
        this.lastMatchingFrameMs = nowMs;
        this.state = 'HOLDING';
        const holdDurationMs = Math.max(0, Math.round(nowMs - this.activationTimeMs));

        if (this.currentGesture === 'pinch') {
          emitKind = 'pinch_select_hold';
        }

        const movement: AirGestureMovementInfo = {
          deltaX: Number(deltaX.toFixed(4)),
          deltaY: Number(deltaY.toFixed(4)),
          velocityNormPerSec: Number(velocityNormPerSec.toFixed(2)),
          twoHandSpreadDelta: Number(twoHandSpreadDelta.toFixed(4)),
          twoHandRotationDeltaDeg: Number(twoHandRotationDeltaDeg.toFixed(1)),
          twoHandMidDeltaX: Number(twoHandMidDeltaX.toFixed(4)),
          twoHandMidDeltaY: Number(twoHandMidDeltaY.toFixed(4)),
          twoHandSpan: currentTwoHandSpan,
          twoHandInitialSpan: this.initialTwoHandSpan,
          twoHandMidpointX: currentTwoHandMidX,
          twoHandMidpointY: currentTwoHandMidY,
          holdDurationMs,
          pinchClassification:
            this.currentGesture === 'pinch'
              ? holdDurationMs >= 260
                ? 'drag'
                : 'click'
              : 'none',
          scrollDeltaY:
            this.currentGesture === 'two_finger' ? Math.round(deltaY * 720) : 0,
          navigationDeltaX:
            this.currentGesture === 'two_finger' ? Number(deltaX.toFixed(4)) : 0,
        };

        return this.buildEvent(
          this.currentGesture,
          this.activeHand,
          candidate.confidence || primaryHand.confidence,
          'HOLDING',
          1,
          this.activationTimeMs,
          nowMs,
          movement,
          emitKind,
          dwellProgress,
        );
      }

      // Release grace delay: require sustained mismatch beyond hysteresis window to release
      const heldSpecDelay = this.currentGesture === 'pinch' ? 35 : 95;
      if (nowMs - this.lastMatchingFrameMs < heldSpecDelay) {
        this.state = 'HOLDING';
        const holdDurationMs = Math.max(0, Math.round(nowMs - this.activationTimeMs));
        return this.buildEvent(
          this.currentGesture,
          this.activeHand,
          primaryHand.confidence * 0.85,
          'HOLDING',
          1,
          this.activationTimeMs,
          nowMs,
          { ...ZERO_MOVEMENT, holdDurationMs },
          this.currentGesture === 'pinch' ? 'pinch_select_hold' : emitKind,
          dwellProgress,
        );
      }

      // Clean Intentional Release -> RELEASED for one frame, then COOLDOWN
      const releasedName = this.currentGesture;
      const releasedHand = this.activeHand;
      const holdDurationMs = Math.max(0, Math.round(nowMs - this.activationTimeMs));
      const pinchClass =
        releasedName === 'pinch' ? (holdDurationMs >= 260 ? 'drag' : 'click') : 'none';

      this.lastReleaseSummary =
        releasedName === 'pinch'
          ? `${pinchClass === 'drag' ? 'Pinch Drag End' : 'Pinch Click'} (${holdDurationMs}ms)`
          : `${GESTURE_LABELS[releasedName]} Released (${holdDurationMs}ms)`;
      this.lastReleaseShowUntilMs = nowMs + 1200;

      this.state = 'COOLDOWN';
      this.cooldownUntilMs =
        nowMs + Math.round((releasedName === 'pinch' ? 140 : 240) * cooldownScale);
      this.currentGesture = 'none';
      this.activeHand = 'None';
      this.candidateGesture = 'none';

      if (releasedName === 'pinch') {
        emitKind = 'pinch_select_end';
      }

      return this.buildEvent(
        releasedName,
        releasedHand,
        primaryHand.confidence,
        'RELEASED',
        0,
        this.activationTimeMs,
        nowMs,
        {
          ...ZERO_MOVEMENT,
          holdDurationMs,
          pinchClassification: pinchClass,
        },
        emitKind,
        dwellProgress,
      );
    }

    // IDLE or CANDIDATE phase
    if (candidate.name === 'none') {
      this.state = 'IDLE';
      this.candidateGesture = 'none';
      this.activeHand = 'None';
      return this.buildEvent(
        'none',
        'None',
        0,
        'IDLE',
        0,
        null,
        nowMs,
        { ...ZERO_MOVEMENT, deltaX, deltaY, velocityNormPerSec },
        emitKind,
        dwellProgress,
      );
    }

    if (this.candidateGesture !== candidate.name) {
      this.candidateGesture = candidate.name;
      this.candidateStartMs = nowMs;
      this.state = 'CANDIDATE';
      return this.buildEvent(
        candidate.name,
        candidate.activeHand,
        candidate.confidence,
        'CANDIDATE',
        0.08,
        null,
        nowMs,
        { ...ZERO_MOVEMENT, deltaX, deltaY, velocityNormPerSec },
        emitKind,
        dwellProgress,
      );
    }

    const scaledActivationDelay = Math.max(25, Math.round(candidate.activationDelayMs * activationDelayScale));
    const elapsedCand = nowMs - this.candidateStartMs;
    const progress = clamp01(elapsedCand / Math.max(1, scaledActivationDelay));

    if (elapsedCand < scaledActivationDelay) {
      this.state = 'CANDIDATE';
      return this.buildEvent(
        candidate.name,
        candidate.activeHand,
        candidate.confidence,
        'CANDIDATE',
        progress,
        null,
        nowMs,
        { ...ZERO_MOVEMENT, deltaX, deltaY, velocityNormPerSec },
        emitKind,
        dwellProgress,
      );
    }

    // Crossed Temporal Activation Threshold -> Emit ACTIVATED once!
    this.state = 'ACTIVATED';
    this.currentGesture = candidate.name;
    this.activeHand = candidate.activeHand;
    this.activationTimeMs = nowMs;
    this.lastMatchingFrameMs = nowMs;
    this.candidateGesture = 'none';

    if (candidate.name === 'pinch') {
      emitKind = 'pinch_select_start';
    }

    return this.buildEvent(
      candidate.name,
      candidate.activeHand,
      candidate.confidence,
      'ACTIVATED',
      1,
      this.activationTimeMs,
      nowMs,
      {
        ...ZERO_MOVEMENT,
        deltaX: Number(deltaX.toFixed(4)),
        deltaY: Number(deltaY.toFixed(4)),
        velocityNormPerSec: Number(velocityNormPerSec.toFixed(2)),
        twoHandSpreadDelta: Number(twoHandSpreadDelta.toFixed(4)),
        twoHandRotationDeltaDeg: Number(twoHandRotationDeltaDeg.toFixed(1)),
        twoHandMidDeltaX: Number(twoHandMidDeltaX.toFixed(4)),
        twoHandMidDeltaY: Number(twoHandMidDeltaY.toFixed(4)),
        twoHandSpan: currentTwoHandSpan,
        twoHandInitialSpan: this.initialTwoHandSpan,
        twoHandMidpointX: currentTwoHandMidX,
        twoHandMidpointY: currentTwoHandMidY,
        holdDurationMs: 0,
        pinchClassification: candidate.name === 'pinch' ? 'click' : 'none',
      },
      emitKind,
      dwellProgress,
    );
  }

  private classifyCandidate(input: {
    readonly hands: readonly AirHandLandmarkFrame[];
    readonly primaryHand: AirHandLandmarkFrame;
    readonly twoHandsValid: boolean;
    readonly twoHandSpreadDelta: number;
    readonly twoHandRotationDeltaDeg: number;
    readonly twoHandMidDeltaX: number;
    readonly velocityNormPerSec: number;
    readonly pinchExit: number;
  }): CandidatePose {
    const {
      hands,
      primaryHand,
      twoHandsValid,
      twoHandSpreadDelta,
      twoHandRotationDeltaDeg,
      twoHandMidDeltaX,
      velocityNormPerSec,
      pinchExit,
    } = input;

    // 1. PRIORITY 1: Two-Hand Gestures (never triggered by 1 open palm)
    if (twoHandsValid && hands[0].openness > 0.32 && hands[1].openness > 0.32) {
      const conf = Math.min(hands[0].confidence, hands[1].confidence);

      if (Math.abs(twoHandRotationDeltaDeg) > 4.2 && Math.abs(twoHandSpreadDelta) < 0.025) {
        return {
          name: 'two_hand_rotate',
          confidence: clamp01(conf * 0.9),
          activeHand: 'Both',
          activationDelayMs: 110,
          releaseGraceMs: 130,
          cooldownMs: 280,
          isTwoHand: true,
        };
      }

      if (twoHandSpreadDelta > 0.011) {
        return {
          name: 'two_hand_spread',
          confidence: clamp01(conf * 0.94),
          activeHand: 'Both',
          activationDelayMs: 90,
          releaseGraceMs: 120,
          cooldownMs: 260,
          isTwoHand: true,
        };
      }

      if (twoHandSpreadDelta < -0.011) {
        return {
          name: 'two_hand_pinch_zoom',
          confidence: clamp01(conf * 0.94),
          activeHand: 'Both',
          activationDelayMs: 90,
          releaseGraceMs: 120,
          cooldownMs: 260,
          isTwoHand: true,
        };
      }

      if (Math.abs(twoHandMidDeltaX) > 0.014 && Math.abs(twoHandSpreadDelta) < 0.009) {
        return {
          name: 'two_hand_swipe',
          confidence: clamp01(conf * 0.92),
          activeHand: 'Both',
          activationDelayMs: 95,
          releaseGraceMs: 110,
          cooldownMs: 320,
          isTwoHand: true,
        };
      }
    }

    const activeHandLabel =
      primaryHand.handedness === 'Left' || primaryHand.handedness === 'Right'
        ? primaryHand.handedness
        : 'Right';

    // 2. PRIORITY 2: Pinch (explicitly takes priority over Closed Fist to prevent confusion)
    if (this.isPinching) {
      const tightness = clamp01(1 - this.smoothedPinch / Math.max(0.05, pinchExit));
      const conf = clamp01(primaryHand.confidence * (0.76 + tightness * 0.24));
      return {
        name: 'pinch',
        confidence: conf,
        activeHand: activeHandLabel,
        activationDelayMs: 50,
        releaseGraceMs: 45,
        cooldownMs: 140,
        isTwoHand: false,
      };
    }

    const lms = primaryHand.landmarks;
    const { map: ext, ratios } = computeFingerExtensions(lms);
    const mainExtended =
      (ext.index ? 1 : 0) + (ext.middle ? 1 : 0) + (ext.ring ? 1 : 0) + (ext.pinky ? 1 : 0);

    // 3. PRIORITY 3: Thumb-Up (checked BEFORE Closed Fist so upright extended thumb never collides with fist)
    const wrist = lms[0];
    const thumbMcp = lms[2];
    const thumbTip = lms[4];
    const indexMcp = lms[5];
    if (wrist && thumbMcp && thumbTip && indexMcp) {
      const palmScale = Math.max(0.04, Math.hypot(indexMcp.x - wrist.x, indexMcp.y - wrist.y));
      const thumbRaised = thumbMcp.y - thumbTip.y > palmScale * 0.34;
      const thumbAboveKnuckle = thumbTip.y < indexMcp.y - palmScale * 0.16;

      if (mainExtended === 0 && ratios.thumb > 1.2 && thumbRaised && thumbAboveKnuckle) {
        const score = clamp01((ratios.thumb - 1.15) / 0.35);
        return {
          name: 'thumb_up',
          confidence: clamp01(primaryHand.confidence * (0.72 + score * 0.28)),
          activeHand: activeHandLabel,
          activationDelayMs: 165,
          releaseGraceMs: 100,
          cooldownMs: 320,
          isTwoHand: false,
        };
      }
    }

    // 4. PRIORITY 4: Closed Fist (strictly requires non-pinching AND thumb NOT raised as thumb-up)
    if (mainExtended === 0 && primaryHand.pinchRatio >= pinchExit * 0.72) {
      const avgCurl = (ratios.index + ratios.middle + ratios.ring + ratios.pinky) / 4;
      if (avgCurl < 1.13) {
        const fistTightness = clamp01((1.18 - avgCurl) / 0.32);
        return {
          name: 'closed_fist',
          confidence: clamp01(primaryHand.confidence * (0.72 + fistTightness * 0.26)),
          activeHand: activeHandLabel,
          activationDelayMs: 140,
          releaseGraceMs: 100,
          cooldownMs: 240,
          isTwoHand: false,
        };
      }
    }

    // 5. PRIORITY 5: Two-Finger Gesture (checked BEFORE Pointing so two-finger scroll doesn't leak into pointing)
    if (ext.index && ext.middle && !ext.ring && !ext.pinky && ratios.index > 1.14 && ratios.middle > 1.14) {
      const score = clamp01(((ratios.index + ratios.middle) * 0.5 - 1.08) / 0.36);
      return {
        name: 'two_finger',
        confidence: clamp01(primaryHand.confidence * (0.72 + score * 0.26)),
        activeHand: activeHandLabel,
        activationDelayMs: 115,
        releaseGraceMs: 110,
        cooldownMs: 200,
        isTwoHand: false,
      };
    }

    // 6. PRIORITY 6: Single-Finger Pointing (index clearly extended; middle/ring/pinky folded)
    if (
      ext.index &&
      !ext.middle &&
      !ext.ring &&
      !ext.pinky &&
      ratios.index > 1.16 &&
      ratios.middle < 1.06
    ) {
      const idxScore = clamp01((ratios.index - 1.1) / 0.38);
      return {
        name: 'pointing',
        confidence: clamp01(primaryHand.confidence * (0.74 + idxScore * 0.24)),
        activeHand: activeHandLabel,
        activationDelayMs: 140,
        releaseGraceMs: 100,
        cooldownMs: 180,
        isTwoHand: false,
      };
    }

    // 7. PRIORITY 7: Open Palm (all 4 fingers spread, thumb abducted, steady hold, velocity-guarded)
    if (
      mainExtended === 4 &&
      ratios.thumb > 1.05 &&
      primaryHand.openness >= 0.58 &&
      velocityNormPerSec < 1.8
    ) {
      const extAvg = (ratios.index + ratios.middle + ratios.ring + ratios.pinky) / 4;
      const openScore = clamp01((extAvg - 1.1) / 0.35);
      return {
        name: 'open_palm',
        confidence: clamp01(primaryHand.confidence * (0.74 + openScore * 0.25)),
        activeHand: activeHandLabel,
        activationDelayMs: 165,
        releaseGraceMs: 110,
        cooldownMs: 260,
        isTwoHand: false,
      };
    }

    return {
      name: 'none',
      confidence: 0,
      activeHand: 'None',
      activationDelayMs: 0,
      releaseGraceMs: 0,
      cooldownMs: 0,
      isTwoHand: false,
    };
  }

  private buildEvent(
    gestureName: AirGestureName,
    activeHand: 'Left' | 'Right' | 'Both' | 'None',
    confidence: number,
    state: AirGestureState,
    progress: number,
    activationTimeMs: number | null,
    timestampMs: number,
    movement: AirGestureMovementInfo,
    kind: AirGestureKind,
    dwellProgress: number,
  ): AirGestureEvent {
    return {
      gestureName,
      label: GESTURE_LABELS[gestureName],
      activeHand,
      confidence: Math.round(clamp01(confidence) * 100) / 100,
      state,
      progress: Math.round(clamp01(progress) * 100) / 100,
      activationTimeMs,
      timestampMs,
      releaseSummary: this.lastReleaseSummary,
      pinchRatio: Math.round(this.smoothedPinch * 100) / 100,
      isPinching: this.isPinching,
      isTwoHand: gestureName.startsWith('two_hand_'),
      movement,
      kind,
      dwellProgress,
    };
  }
}
