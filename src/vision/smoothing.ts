import type { HeadOrientation, NormalizedLandmark } from '../core/types';

/**
 * Exponential Moving Average (EMA) smoother for landmark arrays.
 * Automatically resets cleanly when a subject disappears or changes count
 * so stale coordinates never linger across the viewport.
 */
export class LandmarkSmoother {
  private prev: NormalizedLandmark[][] = [];
  private missingFrames = 0;
  private alpha: number;
  private readonly maxMissingFrames: number;

  constructor(alpha = 0.42, maxMissingFrames = 6) {
    this.alpha = Math.max(0.05, Math.min(1, alpha));
    this.maxMissingFrames = maxMissingFrames;
  }

  public setAlpha(alpha: number): void {
    this.alpha = Math.max(0.05, Math.min(1, alpha));
  }

  public smoothBatch(current: NormalizedLandmark[][]): NormalizedLandmark[][] {
    if (current.length === 0) {
      this.missingFrames += 1;
      if (this.missingFrames >= this.maxMissingFrames) {
        this.prev = [];
      }
      return [];
    }

    this.missingFrames = 0;
    const output: NormalizedLandmark[][] = [];

    for (let i = 0; i < current.length; i++) {
      const nextList = current[i];
      const prevList = this.prev[i];

      if (!prevList || prevList.length !== nextList.length) {
        output.push(nextList.map((lm) => ({ ...lm })));
        continue;
      }

      const smoothed: NormalizedLandmark[] = new Array(nextList.length);
      const a = this.alpha;
      const inv = 1 - a;

      for (let j = 0; j < nextList.length; j++) {
        const cur = nextList[j];
        const old = prevList[j];
        smoothed[j] = {
          x: old.x * inv + cur.x * a,
          y: old.y * inv + cur.y * a,
          z: old.z * inv + cur.z * a,
          visibility: cur.visibility,
        };
      }
      output.push(smoothed);
    }

    this.prev = output;
    return output;
  }

  public reset(): void {
    this.prev = [];
    this.missingFrames = 0;
  }
}

/**
 * Extracts approximate Euler head orientation (pitch, yaw, roll in degrees)
 * from MediaPipe's column-major 4x4 facial transformation matrix.
 */
export function extractHeadOrientation(matrixData: readonly number[] | Float32Array | undefined): HeadOrientation | null {
  if (!matrixData || matrixData.length < 16) return null;

  // Column-major 3x3 rotation block
  const r00 = matrixData[0];
  const r10 = matrixData[1];
  const r20 = matrixData[2];
  const r21 = matrixData[6];
  const r22 = matrixData[10];

  const sy = Math.sqrt(r00 * r00 + r10 * r10);
  const singular = sy < 1e-6;

  const radToDeg = 180 / Math.PI;
  let pitchRad: number;
  let yawRad: number;
  let rollRad: number;

  if (!singular) {
    pitchRad = Math.atan2(r21, r22);
    yawRad = Math.atan2(-r20, sy);
    rollRad = Math.atan2(r10, r00);
  } else {
    pitchRad = Math.atan2(-matrixData[9], matrixData[5]);
    yawRad = Math.atan2(-r20, sy);
    rollRad = 0;
  }

  return {
    pitch: Math.round(pitchRad * radToDeg),
    yaw: Math.round(yawRad * radToDeg),
    roll: Math.round(rollRad * radToDeg),
  };
}
