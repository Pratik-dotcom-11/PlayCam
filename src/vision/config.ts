import type { VisionEngineConfig } from '../core/types';

export const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';

export const MEDIAPIPE_MODEL_URLS = {
  hand: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  pose: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
} as const;

export const DEFAULT_VISION_CONFIG: VisionEngineConfig = {
  tasks: ['hand'],
  delegate: 'GPU',
  maxNumHands: 2,
  maxNumFaces: 1,
  minDetectionConfidence: 0.55,
  minPresenceConfidence: 0.55,
  minTrackingConfidence: 0.5,
  smoothingAlpha: 0.42,
};

export const HAND_LANDMARK_INDICES = {
  wrist: 0,
  thumbTip: 4,
  indexTip: 8,
  middleTip: 12,
  ringTip: 16,
  pinkyTip: 20,
} as const;

export const POSE_LANDMARK_INDICES = {
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
} as const;

export const LOST_TRACKING_GRACE_FRAMES = 6;
