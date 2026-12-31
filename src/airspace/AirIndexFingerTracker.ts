import { HAND_LANDMARK_INDICES } from '../vision/config';
import type { AirHandLandmarkFrame } from './types';

export interface IndexFingertipSample {
  readonly valid: boolean;
  /** Raw normalized MediaPipe camera X coordinate [0..1] for landmark 8. */
  readonly x: number;
  /** Raw normalized MediaPipe camera Y coordinate [0..1] for landmark 8. */
  readonly y: number;
  /** Raw normalized MediaPipe camera Z coordinate for landmark 8. */
  readonly z: number;
  readonly confidence: number;
  readonly stableId: string | null;
  readonly handedness: 'Left' | 'Right' | 'Unknown' | null;
  readonly timestampMs: number;
  readonly reason: string | null;
  /** True during the brief validation window immediately after reacquiring a hand. */
  readonly validatingReacquire: boolean;
}

const INVALID_SAMPLE = (timestampMs: number, reason: string): IndexFingertipSample => ({
  valid: false,
  x: 0.5,
  y: 0.5,
  z: 0,
  confidence: 0,
  stableId: null,
  handedness: null,
  timestampMs,
  reason,
  validatingReacquire: false,
});

function isValidCoord(v: number): boolean {
  return Number.isFinite(v) && v >= -0.05 && v <= 1.05;
}

/**
 * Explicit MediaPipe landmark ID 8 (index fingertip) extractor with sticky hand locking.
 *
 * Guarantees:
 *   - Strictly uses landmark 8 (never falls back to wrist, palm center, bbox center, or middle tip).
 *   - When preferredHand is 'Right' or 'Left', never silently switches to the opposite hand.
 *   - When preferredHand is 'auto' and both hands are visible, locks onto one stableId so
 *     MediaPipe ordering swaps never teleport the cursor between hands.
 *   - Releases lock cleanly after a short tracking-loss grace period without stale reuse.
 */
export class IndexFingertipTracker {
  private lockedStableId: string | null = null;
  private lockedHandedness: 'Left' | 'Right' | 'Unknown' | null = null;
  private lastSeenMs = -1;
  private consecutiveValidFrames = 0;

  private readonly lockReleaseGraceMs = 240;
  private readonly reacquireValidationFrames = 2;

  public reset(): void {
    this.lockedStableId = null;
    this.lockedHandedness = null;
    this.lastSeenMs = -1;
    this.consecutiveValidFrames = 0;
  }

  public getLockedHandId(): string | null {
    return this.lockedStableId;
  }

  public getLockedHandedness(): 'Left' | 'Right' | 'Unknown' | null {
    return this.lockedHandedness;
  }

  public extract(
    hands: readonly AirHandLandmarkFrame[],
    options: {
      readonly preferredHand: 'auto' | 'Right' | 'Left';
      readonly minConfidence?: number;
      readonly timestampMs: number;
    },
  ): IndexFingertipSample {
    const { preferredHand, minConfidence = 0.25, timestampMs } = options;

    if (hands.length === 0) {
      if (this.lastSeenMs >= 0 && timestampMs - this.lastSeenMs > this.lockReleaseGraceMs) {
        this.lockedStableId = null;
        this.lockedHandedness = null;
      }
      this.consecutiveValidFrames = 0;
      return INVALID_SAMPLE(timestampMs, 'No hand detected');
    }

    let selected: AirHandLandmarkFrame | null = null;

    if (preferredHand !== 'auto') {
      // Strictly honour explicit handedness preference — NEVER switch to the opposite hand.
      const matching = hands.filter((h) => h.handedness === preferredHand);
      if (matching.length === 0) {
        if (this.lastSeenMs >= 0 && timestampMs - this.lastSeenMs > this.lockReleaseGraceMs) {
          this.lockedStableId = null;
          this.lockedHandedness = null;
        }
        this.consecutiveValidFrames = 0;
        return INVALID_SAMPLE(timestampMs, `Waiting for ${preferredHand} hand`);
      }
      selected =
        (this.lockedStableId
          ? matching.find((h) => h.stableId === this.lockedStableId)
          : undefined) ?? matching[0];
    } else {
      // Auto mode: keep lock on current stableId even if another hand appears or array swaps.
      if (this.lockedStableId) {
        const stillHere = hands.find((h) => h.stableId === this.lockedStableId);
        if (stillHere) {
          selected = stillHere;
        } else if (
          this.lockedHandedness &&
          this.lockedHandedness !== 'Unknown' &&
          this.lastSeenMs >= 0 &&
          timestampMs - this.lastSeenMs <= this.lockReleaseGraceMs
        ) {
          // Wait briefly for the locked hand before jumping to a different hand
          const sameHandedness = hands.find((h) => h.handedness === this.lockedHandedness);
          if (sameHandedness) {
            selected = sameHandedness;
          } else {
            this.consecutiveValidFrames = 0;
            return INVALID_SAMPLE(timestampMs, 'Hold steady — tracking locked hand');
          }
        }
      }

      if (!selected) {
        // Choose highest-confidence visible hand cleanly when acquiring a new lock
        selected = hands.reduce((best, cur) => (cur.confidence > best.confidence ? cur : best));
      }
    }

    // Confidence validation
    if (selected.confidence < minConfidence) {
      this.consecutiveValidFrames = 0;
      return INVALID_SAMPLE(timestampMs, 'Tracking confidence too low');
    }

    // Strictly extract landmark ID 8 (MediaPipe INDEX_FINGER_TIP).
    // Prefer unsmoothed rawIndexTip so the cursor uses a single One Euro filter without double lag.
    const lm8 =
      selected.rawIndexTip ??
      selected.landmarks[HAND_LANDMARK_INDICES.indexTip] ??
      selected.indexTip ??
      null;

    if (!lm8 || !isValidCoord(lm8.x) || !isValidCoord(lm8.y)) {
      this.consecutiveValidFrames = 0;
      return INVALID_SAMPLE(timestampMs, 'Index fingertip (landmark 8) unavailable');
    }

    const isNewLock =
      this.lockedStableId === null || this.lockedStableId !== selected.stableId;
    if (isNewLock) {
      this.consecutiveValidFrames = 1;
    } else {
      this.consecutiveValidFrames += 1;
    }

    this.lockedStableId = selected.stableId;
    this.lockedHandedness = selected.handedness;
    this.lastSeenMs = timestampMs;

    return {
      valid: true,
      x: lm8.x,
      y: lm8.y,
      z: Number.isFinite(lm8.z) ? lm8.z : 0,
      confidence: selected.confidence,
      stableId: selected.stableId,
      handedness: selected.handedness,
      timestampMs,
      reason: null,
      validatingReacquire: this.consecutiveValidFrames < this.reacquireValidationFrames,
    };
  }
}

/**
 * Pure stateless helper to read exact MediaPipe landmark 8 from a hand frame.
 */
export function extractRawIndexFingertip(
  hand: AirHandLandmarkFrame,
): { readonly x: number; readonly y: number; readonly z: number } | null {
  const lm = hand.rawIndexTip ?? hand.landmarks[HAND_LANDMARK_INDICES.indexTip] ?? null;
  if (!lm || !isValidCoord(lm.x) || !isValidCoord(lm.y)) return null;
  return { x: lm.x, y: lm.y, z: Number.isFinite(lm.z) ? lm.z : 0 };
}
