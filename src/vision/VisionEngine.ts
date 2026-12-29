import { VisionError } from '../core/errors/AppError';
import type { VisionEngineConfig, VisionEngineStatus, VisionFrame } from '../core/types';

export const DEFAULT_VISION_CONFIG: VisionEngineConfig = {
  tasks: ['hand'],
  delegate: 'GPU',
  maxNumHands: 2,
  minDetectionConfidence: 0.6,
  minTrackingConfidence: 0.5,
};

/**
 * Decoupled computer vision pipeline interface for MediaPipe Tasks Vision.
 * Kept strictly independent from React UI and Three.js rendering.
 * Model loading and per-frame inference will be implemented in Phase 3.
 */
export class VisionEngine {
  private status: VisionEngineStatus = 'idle';
  private readonly config: VisionEngineConfig;

  constructor(config: Partial<VisionEngineConfig> = {}) {
    this.config = { ...DEFAULT_VISION_CONFIG, ...config };
  }

  public getStatus(): VisionEngineStatus {
    return this.status;
  }

  public getConfig(): VisionEngineConfig {
    return this.config;
  }

  public async initialize(): Promise<void> {
    this.status = 'error';
    throw new VisionError(
      'PHASE_NOT_IMPLEMENTED',
      'MediaPipe Tasks Vision initialization is scheduled for Phase 3.',
      true,
    );
  }

  public processFrame(_source: HTMLVideoElement, _timestampMs: number): VisionFrame | null {
    return null;
  }

  public dispose(): void {
    this.status = 'idle';
  }
}
