import { selectPreferredHand } from './AirCalibrationManager';
import type { AirGestureEvent, AirHandLandmarkFrame } from './types';

/**
 * AirSpace gesture recognizer.
 * Implements smoothed thumb-index pinch selection with hysteresis using the active preferred hand.
 */
export class AirGestureRecognizer {
  private smoothedPinch = 0.72;
  private isPinching = false;
  private lastPinchStartMs = 0;

  public reset(): void {
    this.smoothedPinch = 0.72;
    this.isPinching = false;
    this.lastPinchStartMs = 0;
  }

  public process(
    hands: readonly AirHandLandmarkFrame[],
    pinchThreshold: number,
    dwellProgress: number,
    dwellConfirmedThisFrame: boolean,
    nowMs: number,
    preferredHand: 'auto' | 'Right' | 'Left' = 'auto',
  ): AirGestureEvent {
    const primaryHand = selectPreferredHand(hands, preferredHand);

    if (!primaryHand) {
      if (this.isPinching) {
        this.isPinching = false;
        return {
          kind: 'pinch_select_end',
          confidence: 0.75,
          pinchRatio: this.smoothedPinch,
          isPinching: false,
          dwellProgress,
          timestampMs: nowMs,
        };
      }
      return {
        kind: dwellConfirmedThisFrame ? 'dwell_confirm' : 'neutral',
        confidence: dwellConfirmedThisFrame ? 0.9 : 0,
        pinchRatio: this.smoothedPinch,
        isPinching: false,
        dwellProgress,
        timestampMs: nowMs,
      };
    }

    const alpha = 0.42;
    this.smoothedPinch += (primaryHand.pinchRatio - this.smoothedPinch) * alpha;

    const enterThreshold = Math.max(0.18, Math.min(0.55, pinchThreshold));
    const exitThreshold = Math.min(0.85, enterThreshold + 0.12);

    const wasPinching = this.isPinching;
    if (wasPinching) {
      if (this.smoothedPinch > exitThreshold) {
        this.isPinching = false;
      }
    } else if (this.smoothedPinch < enterThreshold && nowMs - this.lastPinchStartMs > 160) {
      this.isPinching = true;
      this.lastPinchStartMs = nowMs;
    }

    let kind: AirGestureEvent['kind'] = 'neutral';
    if (!wasPinching && this.isPinching) {
      kind = 'pinch_select_start';
    } else if (wasPinching && this.isPinching) {
      kind = 'pinch_select_hold';
    } else if (wasPinching && !this.isPinching) {
      kind = 'pinch_select_end';
    } else if (dwellConfirmedThisFrame) {
      kind = 'dwell_confirm';
    }

    return {
      kind,
      confidence: Math.round(Math.min(1, primaryHand.confidence || 0.85) * 100) / 100,
      pinchRatio: Math.round(this.smoothedPinch * 100) / 100,
      isPinching: this.isPinching,
      dwellProgress,
      timestampMs: nowMs,
    };
  }
}
