export type VisionTaskKind = 'hand' | 'face' | 'pose';

export type VisionEngineStatus = 'idle' | 'loading' | 'ready' | 'running' | 'error';

export interface NormalizedLandmark {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly visibility?: number;
}

export type HandednessLabel = 'Left' | 'Right' | 'Unknown';

export interface HandDetectionResult {
  readonly handedness: HandednessLabel;
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly worldLandmarks: readonly NormalizedLandmark[];
}

export interface FaceDetectionResult {
  readonly landmarks: readonly NormalizedLandmark[];
  readonly blendshapes?: Readonly<Record<string, number>>;
}

export interface PoseDetectionResult {
  readonly landmarks: readonly NormalizedLandmark[];
  readonly worldLandmarks: readonly NormalizedLandmark[];
}

export interface VisionFrame {
  readonly timestampMs: number;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly hands: readonly HandDetectionResult[];
  readonly faces: readonly FaceDetectionResult[];
  readonly poses: readonly PoseDetectionResult[];
}

export interface VisionEngineConfig {
  readonly tasks: readonly VisionTaskKind[];
  readonly delegate: 'GPU' | 'CPU';
  readonly maxNumHands: number;
  readonly minDetectionConfidence: number;
  readonly minTrackingConfidence: number;
}
