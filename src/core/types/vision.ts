export type VisionTaskKind = 'hand' | 'face' | 'pose';

export type VisionEngineStatus = 'idle' | 'loading' | 'ready' | 'running' | 'error';

export type VisionModelState = 'idle' | 'loading' | 'ready' | 'error';

export interface NormalizedLandmark {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly visibility?: number;
}

export type HandednessLabel = 'Left' | 'Right' | 'Unknown';

export interface HandFingerPositions {
  readonly thumbTip: NormalizedLandmark | null;
  readonly indexTip: NormalizedLandmark | null;
  readonly middleTip: NormalizedLandmark | null;
  readonly ringTip: NormalizedLandmark | null;
  readonly pinkyTip: NormalizedLandmark | null;
}

export interface HandDetectionResult {
  readonly handedness: HandednessLabel;
  readonly confidence: number;
  readonly landmarks: readonly NormalizedLandmark[];
  readonly worldLandmarks: readonly NormalizedLandmark[];
  readonly wrist: NormalizedLandmark | null;
  readonly fingerTips: HandFingerPositions;
}

export interface HeadOrientation {
  /** Up/down nod in degrees */
  readonly pitch: number;
  /** Left/right turn in degrees */
  readonly yaw: number;
  /** Side tilt in degrees */
  readonly roll: number;
}

export interface FaceDetectionResult {
  readonly landmarks: readonly NormalizedLandmark[];
  readonly blendshapes?: Readonly<Record<string, number>>;
  readonly headOrientation: HeadOrientation | null;
  readonly transformationMatrix?: readonly number[];
}

export interface PoseArmLandmarks {
  readonly leftShoulder: NormalizedLandmark | null;
  readonly leftElbow: NormalizedLandmark | null;
  readonly leftWrist: NormalizedLandmark | null;
  readonly rightShoulder: NormalizedLandmark | null;
  readonly rightElbow: NormalizedLandmark | null;
  readonly rightWrist: NormalizedLandmark | null;
}

export interface PoseDetectionResult {
  readonly landmarks: readonly NormalizedLandmark[];
  readonly worldLandmarks: readonly NormalizedLandmark[];
  readonly arms: PoseArmLandmarks;
}

export interface VisionFrame {
  readonly timestampMs: number;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly hands: readonly HandDetectionResult[];
  readonly faces: readonly FaceDetectionResult[];
  readonly poses: readonly PoseDetectionResult[];
  readonly segmentationMaskCanvas?: HTMLCanvasElement | null;
  readonly inferenceMs: number;
}

export interface VisionEngineConfig {
  readonly tasks: readonly VisionTaskKind[];
  readonly delegate: 'GPU' | 'CPU';
  readonly maxNumHands: number;
  readonly maxNumFaces: number;
  readonly minDetectionConfidence: number;
  readonly minPresenceConfidence: number;
  readonly minTrackingConfidence: number;
  readonly smoothingAlpha: number;
}

export interface VisionStatusSnapshot {
  readonly modelStates: Readonly<Record<VisionTaskKind, VisionModelState>>;
  readonly delegateUsed: 'GPU' | 'CPU' | null;
  readonly handsDetected: number;
  readonly facesDetected: number;
  readonly posesDetected: number;
  readonly headOrientation: HeadOrientation | null;
  readonly inferenceMs: number | null;
  readonly trackingLost: boolean;
  readonly errorMessage: string | null;
}
