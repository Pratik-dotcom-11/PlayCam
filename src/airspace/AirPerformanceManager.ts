export type AirPerfTier = 'high' | 'balanced' | 'lite';

export interface AirPerformanceMetrics {
  readonly handInferenceMs: number | null;
  readonly faceInferenceMs: number | null;
  readonly emaHandInferenceMs: number | null;
  readonly emaFaceInferenceMs: number | null;
  readonly combinedInferenceMs: number | null;
  readonly emaCombinedInferenceMs: number | null;
  readonly handInferenceFps: number | null;
  readonly faceInferenceFps: number | null;
  readonly renderFps: number | null;
  readonly perfTier: AirPerfTier;
  readonly faceEveryNFrames: number;
}

/**
 * Lightweight adaptive performance & hand-priority scheduler.
 * Tracks real measured hand/face inference timings, rolling FPS windows,
 * and hysteresis-stabilized performance tier so hand tracking stays responsive
 * even on slower hardware while face tracking scales gracefully.
 */
export class AirPerformanceManager {
  private handMs: number | null = null;
  private faceMs: number | null = null;
  private emaHandMs: number | null = null;
  private emaFaceMs: number | null = null;
  private combinedMs: number | null = null;
  private emaCombinedMs: number | null = null;

  private handCount = 0;
  private handWindowStartMs = -1;
  private handFps: number | null = null;

  private faceCount = 0;
  private faceWindowStartMs = -1;
  private faceFps: number | null = null;

  private renderCount = 0;
  private renderWindowStartMs = -1;
  private renderFps: number | null = null;

  private tier: AirPerfTier = 'high';
  private tierHoldFrames = 0;
  private inferenceSeq = 0;

  public reset(): void {
    this.handMs = null;
    this.faceMs = null;
    this.emaHandMs = null;
    this.emaFaceMs = null;
    this.combinedMs = null;
    this.emaCombinedMs = null;
    this.handCount = 0;
    this.handWindowStartMs = -1;
    this.handFps = null;
    this.faceCount = 0;
    this.faceWindowStartMs = -1;
    this.faceFps = null;
    this.renderCount = 0;
    this.renderWindowStartMs = -1;
    this.renderFps = null;
    this.tier = 'high';
    this.tierHoldFrames = 0;
    this.inferenceSeq = 0;
  }

  public recordRenderFrame(nowMs: number): void {
    if (this.renderWindowStartMs < 0) {
      this.renderWindowStartMs = nowMs;
      this.renderCount = 1;
      return;
    }
    this.renderCount += 1;
    const elapsed = nowMs - this.renderWindowStartMs;
    if (elapsed >= 750) {
      this.renderFps = Math.round((this.renderCount * 1000) / elapsed);
      this.renderCount = 0;
      this.renderWindowStartMs = nowMs;
    }
  }

  public nextInferenceSeq(): number {
    this.inferenceSeq += 1;
    return this.inferenceSeq;
  }

  public recordHandInference(durationMs: number, nowMs: number): void {
    const d = Math.max(0.1, durationMs);
    this.handMs = Math.round(d * 10) / 10;
    this.emaHandMs =
      this.emaHandMs === null ? this.handMs : Math.round((this.emaHandMs * 0.8 + d * 0.2) * 10) / 10;

    if (this.handWindowStartMs < 0) {
      this.handWindowStartMs = nowMs;
      this.handCount = 1;
    } else {
      this.handCount += 1;
      const elapsed = nowMs - this.handWindowStartMs;
      if (elapsed >= 750) {
        this.handFps = Math.round((this.handCount * 1000) / elapsed);
        this.handCount = 0;
        this.handWindowStartMs = nowMs;
      }
    }
  }

  public recordFaceInference(durationMs: number, nowMs: number): void {
    const d = Math.max(0.1, durationMs);
    this.faceMs = Math.round(d * 10) / 10;
    this.emaFaceMs =
      this.emaFaceMs === null ? this.faceMs : Math.round((this.emaFaceMs * 0.8 + d * 0.2) * 10) / 10;

    if (this.faceWindowStartMs < 0) {
      this.faceWindowStartMs = nowMs;
      this.faceCount = 1;
    } else {
      this.faceCount += 1;
      const elapsed = nowMs - this.faceWindowStartMs;
      if (elapsed >= 750) {
        this.faceFps = Math.round((this.faceCount * 1000) / elapsed);
        this.faceCount = 0;
        this.faceWindowStartMs = nowMs;
      }
    }
  }

  public recordCombinedFrame(totalDurationMs: number): void {
    const total = Math.max(0.5, totalDurationMs);
    this.combinedMs = Math.round(total);
    this.emaCombinedMs =
      this.emaCombinedMs === null
        ? this.combinedMs
        : Math.round(this.emaCombinedMs * 0.8 + total * 0.2);

    this.evaluateTier();
  }

  private evaluateTier(): void {
    const handRef = this.emaHandMs ?? 0;
    const combinedRef = (this.emaCombinedMs ?? 0) * 0.72;
    const refMs = Math.max(handRef, combinedRef);
    const target: AirPerfTier =
      refMs > 28 ? 'lite' : refMs > 16 ? 'balanced' : 'high';

    if (target === this.tier) {
      this.tierHoldFrames = 0;
      return;
    }

    // Hysteresis prevents rapid flapping between tiers on transient GC pauses
    const requiredFrames = target === 'high' ? 18 : 6;
    this.tierHoldFrames += 1;
    if (this.tierHoldFrames >= requiredFrames) {
      this.tier = target;
      this.tierHoldFrames = 0;
    }
  }

  public getFaceEveryNFrames(needHighRateFace: boolean): number {
    if (needHighRateFace) {
      return this.tier === 'high' ? 1 : 2;
    }
    if (this.tier === 'high') return 3;
    if (this.tier === 'balanced') return 5;
    return 8;
  }

  public shouldRunFace(seq: number, needHighRateFace: boolean): boolean {
    const cadence = this.getFaceEveryNFrames(needHighRateFace);
    return seq <= 1 || seq % cadence === 0;
  }

  public shouldDownscaleInput(videoWidth: number): boolean {
    return this.tier === 'lite' && videoWidth > 960;
  }

  public getMetrics(needHighRateFace = false): AirPerformanceMetrics {
    return {
      handInferenceMs: this.handMs,
      faceInferenceMs: this.faceMs,
      emaHandInferenceMs: this.emaHandMs,
      emaFaceInferenceMs: this.emaFaceMs,
      combinedInferenceMs: this.combinedMs,
      emaCombinedInferenceMs: this.emaCombinedMs,
      handInferenceFps: this.handFps,
      faceInferenceFps: this.faceFps,
      renderFps: this.renderFps,
      perfTier: this.tier,
      faceEveryNFrames: this.getFaceEveryNFrames(needHighRateFace),
    };
  }
}
