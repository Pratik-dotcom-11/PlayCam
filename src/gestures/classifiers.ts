import type {
  FingerExtensionMap,
  GestureConfig,
  GestureType,
  NormalizedLandmark,
} from '../core/types';

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Computes palm-scale-invariant normalized distance between thumb tip (4)
 * and index fingertip (8). Typical range: ~0.12 (touching) to ~1.4+ (spread).
 */
export function computePinchRatio(landmarks: readonly NormalizedLandmark[]): number {
  const wrist = landmarks[0];
  const midMcp = landmarks[9];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];
  if (!wrist || !midMcp || !thumbTip || !indexTip) return 1.5;

  const palmScale = Math.max(0.05, dist2D(wrist, midMcp));
  return dist2D(thumbTip, indexTip) / palmScale;
}

/**
 * Scale-invariant finger extension ratios based on tip-to-wrist vs PIP-to-wrist distance.
 */
export function computeFingerExtensions(
  landmarks: readonly NormalizedLandmark[],
): { map: FingerExtensionMap; ratios: { thumb: number; index: number; middle: number; ring: number; pinky: number } } {
  const wrist = landmarks[0];
  const pinkyMcp = landmarks[17];
  const thumbMcp = landmarks[2];
  const thumbTip = landmarks[4];

  if (!wrist || !pinkyMcp || !thumbMcp || !thumbTip) {
    return {
      map: { thumb: false, index: false, middle: false, ring: false, pinky: false },
      ratios: { thumb: 0, index: 0, middle: 0, ring: 0, pinky: 0 },
    };
  }

  const ratio = (tipIdx: number, pipIdx: number) => {
    const tip = landmarks[tipIdx];
    const pip = landmarks[pipIdx];
    if (!tip || !pip) return 0;
    const base = Math.max(0.02, dist2D(pip, wrist));
    return dist2D(tip, wrist) / base;
  };

  const thumbRatio = dist2D(thumbTip, pinkyMcp) / Math.max(0.02, dist2D(thumbMcp, pinkyMcp));
  const indexRatio = ratio(8, 6);
  const middleRatio = ratio(12, 10);
  const ringRatio = ratio(16, 14);
  const pinkyRatio = ratio(20, 18);

  return {
    map: {
      thumb: thumbRatio > 1.18,
      index: indexRatio > 1.12,
      middle: middleRatio > 1.12,
      ring: ringRatio > 1.12,
      pinky: pinkyRatio > 1.12,
    },
    ratios: {
      thumb: thumbRatio,
      index: indexRatio,
      middle: middleRatio,
      ring: ringRatio,
      pinky: pinkyRatio,
    },
  };
}

/**
 * Estimates in-plane hand roll angle in degrees from wrist (0) to middle MCP (9).
 * 0° = pointing straight up; positive = tilted clockwise.
 */
export function computeHandRotationDeg(landmarks: readonly NormalizedLandmark[]): number {
  const wrist = landmarks[0];
  const midMcp = landmarks[9];
  if (!wrist || !midMcp) return 0;
  const rad = Math.atan2(midMcp.x - wrist.x, wrist.y - midMcp.y);
  return (rad * 180) / Math.PI;
}

export interface StaticPoseResult {
  readonly gesture: GestureType | null;
  readonly confidence: number;
  readonly fingers: FingerExtensionMap;
}

function clamp01(val: number): number {
  return Math.max(0, Math.min(1, val));
}

/**
 * Classifies static hand gestures from MediaPipe landmarks with continuous confidence.
 * Pinch always incorporates upstream hysteresis state (isPinching).
 */
export function classifyStaticHandPose(
  landmarks: readonly NormalizedLandmark[],
  smoothedPinchRatio: number,
  isPinching: boolean,
  config: GestureConfig,
): StaticPoseResult {
  const { map: fingers, ratios } = computeFingerExtensions(landmarks);
  const extendedCount =
    (fingers.index ? 1 : 0) +
    (fingers.middle ? 1 : 0) +
    (fingers.ring ? 1 : 0) +
    (fingers.pinky ? 1 : 0);

  // 1. Pinch (highest priority when hysteresis-latched)
  if (isPinching) {
    const tightness = clamp01(1 - smoothedPinchRatio / Math.max(0.05, config.pinchExit));
    return {
      gesture: 'pinch',
      confidence: clamp01(0.7 + tightness * 0.3),
      fingers,
    };
  }

  // 2. Closed fist (all four main fingers curled tightly)
  if (extendedCount === 0) {
    const avgCurl = (ratios.index + ratios.middle + ratios.ring + ratios.pinky) / 4;
    const fistScore = clamp01((1.22 - avgCurl) / 0.34);
    return {
      gesture: 'closed_fist',
      confidence: clamp01(0.62 + fistScore * 0.36),
      fingers,
    };
  }

  // 3. Finger pointing (index extended, middle/ring/pinky curled)
  if (fingers.index && !fingers.middle && !fingers.ring && !fingers.pinky) {
    const idxStrength = clamp01((ratios.index - 1.05) / 0.38);
    const otherCurl = clamp01((1.18 - (ratios.middle + ratios.ring + ratios.pinky) / 3) / 0.25);
    return {
      gesture: 'point',
      confidence: clamp01(0.58 + idxStrength * 0.24 + otherCurl * 0.16),
      fingers,
    };
  }

  // 4. Two-finger gesture / Peace (index + middle extended, ring + pinky curled)
  if (fingers.index && fingers.middle && !fingers.ring && !fingers.pinky) {
    const extAvg = (ratios.index + ratios.middle) / 2;
    const curlAvg = (ratios.ring + ratios.pinky) / 2;
    const score = clamp01((extAvg - 1.06) / 0.35) * 0.5 + clamp01((1.2 - curlAvg) / 0.25) * 0.5;
    return {
      gesture: 'peace',
      confidence: clamp01(0.6 + score * 0.38),
      fingers,
    };
  }

  // 5. Open palm (all 4 main fingers extended, thumb reasonably spread)
  if (extendedCount === 4 && (fingers.thumb || ratios.thumb > 1.05)) {
    const extAvg = (ratios.index + ratios.middle + ratios.ring + ratios.pinky) / 4;
    const openScore = clamp01((extAvg - 1.08) / 0.38);
    return {
      gesture: 'open_palm',
      confidence: clamp01(0.64 + openScore * 0.34),
      fingers,
    };
  }

  return { gesture: null, confidence: 0, fingers };
}
