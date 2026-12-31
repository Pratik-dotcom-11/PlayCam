import type { HeadOrientation, NormalizedLandmark, VisionModelState } from '../core/types';
import { FaceTrackerService } from '../vision/FaceTrackerService';
import { clamp01, createCameraPoint } from './coordinates';
import type {
  AirFaceBoundingBox,
  AirFaceLandmarkFrame,
  AirFacialSignals,
  AirGazeEstimate,
  AirHeadDirectionLabel,
  AirHeadPose,
} from './types';

const EMPTY_FACIAL_SIGNALS: AirFacialSignals = {
  facePresent: false,
  confidence: 0,
  eyeAperture: 0,
  leftBlink: false,
  rightBlink: false,
  blinkDetected: false,
  experimental: true,
};

export interface AirFaceTrackerConfig {
  readonly numFaces?: number;
  readonly minConfidence?: number;
  readonly smoothingAlpha?: number;
  readonly delegate?: 'GPU' | 'CPU';
}

const NEUTRAL_HEAD_POSE: AirHeadPose = {
  available: false,
  source: 'none',
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
  direction: 'Center',
  confidence: 0,
};

const EMPTY_GAZE: AirGazeEstimate = {
  supported: false,
  available: false,
  confidence: 0,
  horizontal: 0,
  vertical: 0,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  reason: 'Face landmarks not detected yet.',
};

function clampSigned(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-1, Math.min(1, val));
}

function classifyHeadDirection(normX: number, normY: number): AirHeadDirectionLabel {
  const deadzone = 0.22;
  const h = normX < -deadzone ? 'Left' : normX > deadzone ? 'Right' : '';
  const v = normY < -deadzone ? 'Up' : normY > deadzone ? 'Down' : '';
  if (v && h) return `${v}-${h}` as AirHeadDirectionLabel;
  if (v) return v as AirHeadDirectionLabel;
  if (h) return h as AirHeadDirectionLabel;
  return 'Center';
}

function computeBoundingBox(landmarks: readonly NormalizedLandmark[]): AirFaceBoundingBox {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;

  for (const lm of landmarks) {
    if (lm.x < minX) minX = lm.x;
    if (lm.y < minY) minY = lm.y;
    if (lm.x > maxX) maxX = lm.x;
    if (lm.y > maxY) maxY = lm.y;
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0.01, maxX - minX),
    height: Math.max(0.01, maxY - minY),
    center: {
      space: 'camera',
      x: (minX + maxX) * 0.5,
      y: (minY + maxY) * 0.5,
      z: landmarks[1]?.z ?? 0,
    },
  };
}

/**
 * Geometric fallback PnP-approximation from nose bridge, eyes, and chin landmarks
 * used only when a device/frame omits MediaPipe's 4x4 transformation matrix.
 */
function estimateOrientationFromLandmarks(landmarks: readonly NormalizedLandmark[]): HeadOrientation | null {
  const nose = landmarks[1];
  const leftEye = landmarks[33];
  const rightEye = landmarks[263];
  const chin = landmarks[152];
  const forehead = landmarks[10];
  if (!nose || !leftEye || !rightEye || !chin || !forehead) return null;

  const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
  const eyeMidY = (leftEye.y + rightEye.y) * 0.5;
  const eyeSpan = Math.max(0.02, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));
  const faceHeight = Math.max(0.02, Math.hypot(chin.x - forehead.x, chin.y - forehead.y));

  const rollRad = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const yawDeg = ((nose.x - eyeMidX) / eyeSpan) * 58;
  const pitchDeg = ((nose.y - (eyeMidY + faceHeight * 0.19)) / faceHeight) * 68;

  return {
    pitch: Math.round(pitchDeg),
    yaw: Math.round(yawDeg),
    roll: Math.round((rollRad * 180) / Math.PI),
  };
}

/**
 * AirSpace Face Landmarker, 3D Head-Pose Estimator, and Optional Iris Gaze Estimator.
 * Powered by MediaPipe FaceLandmarker (478 landmarks including iris centers + facial transformation matrix).
 */
export class AirFaceTracker {
  private readonly service: FaceTrackerService;
  private smoothedPose: HeadOrientation = { pitch: 0, yaw: 0, roll: 0 };
  private smoothedGaze = { h: 0, v: 0 };
  private hasPoseSample = false;
  private hasGazeSample = false;
  private poseOutlierStreak = 0;
  private outlierCount = 0;

  constructor(alpha = 0.45) {
    this.service = new FaceTrackerService(alpha, true);
  }

  public getState(): VisionModelState {
    return this.service.getState();
  }

  public getDelegate(): 'GPU' | 'CPU' | null {
    return this.service.getDelegate();
  }

  public isAvailable(): boolean {
    return this.service.getState() === 'ready';
  }

  public getRejectedOutliers(): number {
    return this.outlierCount;
  }

  public setSmoothing(alpha: number): void {
    this.service.setSmoothing(alpha);
  }

  public async setConfidenceThreshold(threshold: number): Promise<void> {
    await this.service.updateThresholds(threshold);
  }

  public async load(config: AirFaceTrackerConfig = {}): Promise<boolean> {
    const minConfidence = config.minConfidence ?? 0.55;
    try {
      await this.service.load({
        numFaces: config.numFaces ?? 1,
        minFaceDetectionConfidence: minConfidence,
        minFacePresenceConfidence: minConfidence,
        minTrackingConfidence: Math.max(0.25, minConfidence - 0.05),
        smoothingAlpha: config.smoothingAlpha ?? 0.45,
        preferredDelegate: config.delegate ?? 'GPU',
        skipSmoothing: true,
      });
      return this.service.getState() === 'ready';
    } catch {
      return false;
    }
  }

  public detect(
    video: HTMLVideoElement | HTMLCanvasElement,
    timestampMs: number,
    options: {
      readonly neutralBaseline?: HeadOrientation;
      readonly neutralGaze?: { readonly horizontal: number; readonly vertical: number };
      readonly mirrored?: boolean;
      readonly gazeSensitivity?: number;
      readonly enableGaze?: boolean;
    } = {},
  ): {
    faces: AirFaceLandmarkFrame[];
    headPose: AirHeadPose;
    gaze: AirGazeEstimate;
    facialSignals: AirFacialSignals;
  } {
    const neutralBaseline = options.neutralBaseline ?? { pitch: 0, yaw: 0, roll: 0 };
    const neutralGaze = options.neutralGaze ?? { horizontal: 0, vertical: 0 };
    const mirrored = options.mirrored ?? true;
    const gazeSensitivity = options.gazeSensitivity ?? 1.0;

    if (this.service.getState() !== 'ready') {
      return {
        faces: [],
        headPose: NEUTRAL_HEAD_POSE,
        gaze: EMPTY_GAZE,
        facialSignals: EMPTY_FACIAL_SIGNALS,
      };
    }

    const rawFaces = this.service.detect(video as HTMLVideoElement, timestampMs);
    if (rawFaces.length === 0) {
      this.hasPoseSample = false;
      this.hasGazeSample = false;
      this.poseOutlierStreak = 0;
      return {
        faces: [],
        headPose: NEUTRAL_HEAD_POSE,
        gaze: EMPTY_GAZE,
        facialSignals: EMPTY_FACIAL_SIGNALS,
      };
    }

    const faces: AirFaceLandmarkFrame[] = rawFaces.map((face) => {
      const lms = face.landmarks;
      const boundingBox = computeBoundingBox(lms);
      const noseLm = lms[1] ?? lms[4] ?? null;
      const leftEyeLm = lms[33] ?? null;
      const rightEyeLm = lms[263] ?? null;
      const leftIrisLm = lms[468] ?? null;
      const rightIrisLm = lms[473] ?? null;

      // Estimate tracking confidence from geometric visibility and bounding area
      const areaScore = Math.min(1, (boundingBox.width * boundingBox.height) / 0.045);
      const landmarkDensity = lms.length >= 468 ? 1 : lms.length / 468;
      const confidence = Math.round(Math.max(0.45, Math.min(0.99, areaScore * 0.35 + landmarkDensity * 0.65)) * 100) / 100;

      const partiallyOccluded =
        boundingBox.minX <= 0.02 ||
        boundingBox.maxX >= 0.98 ||
        boundingBox.minY <= 0.02 ||
        boundingBox.maxY >= 0.98;

      return {
        confidence,
        landmarks: lms,
        boundingBox,
        noseBridge: noseLm ? createCameraPoint(noseLm) : null,
        leftEyeOuter: leftEyeLm ? createCameraPoint(leftEyeLm) : null,
        rightEyeOuter: rightEyeLm ? createCameraPoint(rightEyeLm) : null,
        leftIrisCenter: leftIrisLm ? createCameraPoint(leftIrisLm) : null,
        rightIrisCenter: rightIrisLm ? createCameraPoint(rightIrisLm) : null,
        partiallyOccluded,
      };
    });

    const primaryRaw = rawFaces[0];
    const primaryFrame = faces[0];
    const matrixOrientation = primaryRaw.headOrientation;
    const poseSource: AirHeadPose['source'] = matrixOrientation
      ? 'matrix'
      : primaryRaw.landmarks.length >= 264
        ? 'landmarks'
        : 'none';
    const rawOrientation =
      matrixOrientation ?? estimateOrientationFromLandmarks(primaryRaw.landmarks);

    let headPose = NEUTRAL_HEAD_POSE;
    if (rawOrientation) {
      if (!this.hasPoseSample) {
        this.smoothedPose = { ...rawOrientation };
        this.hasPoseSample = true;
      } else {
        const jump = Math.max(
          Math.abs(rawOrientation.yaw - this.smoothedPose.yaw),
          Math.abs(rawOrientation.pitch - this.smoothedPose.pitch),
        );
        // Reject single-frame sudden Euler spike > 26 deg unless sustained
        if (jump > 26 && this.poseOutlierStreak < 2) {
          this.poseOutlierStreak += 1;
          this.outlierCount += 1;
        } else {
          this.poseOutlierStreak = 0;
          const speedBoost = Math.min(0.4, jump / 35);
          const alpha = Math.min(0.85, 0.28 + speedBoost);
          this.smoothedPose = {
            pitch: this.smoothedPose.pitch + (rawOrientation.pitch - this.smoothedPose.pitch) * alpha,
            yaw: this.smoothedPose.yaw + (rawOrientation.yaw - this.smoothedPose.yaw) * alpha,
            roll: this.smoothedPose.roll + (rawOrientation.roll - this.smoothedPose.roll) * alpha,
          };
        }
      }

      const deltaYaw = this.smoothedPose.yaw - neutralBaseline.yaw;
      const deltaPitch = this.smoothedPose.pitch - neutralBaseline.pitch;
      const deltaRoll = this.smoothedPose.roll - neutralBaseline.roll;
      const normX = clampSigned(deltaYaw / 18);
      const normY = clampSigned(deltaPitch / 14);
      const dirXForLabel = mirrored ? -normX : normX;

      headPose = {
        available: true,
        source: poseSource,
        orientation: {
          pitch: Math.round(this.smoothedPose.pitch),
          yaw: Math.round(this.smoothedPose.yaw),
          roll: Math.round(this.smoothedPose.roll),
        },
        relativeOrientation: {
          pitch: Math.round(deltaPitch),
          yaw: Math.round(mirrored ? -deltaYaw : deltaYaw),
          roll: Math.round(deltaRoll),
        },
        normalizedX: normX,
        normalizedY: normY,
        direction: classifyHeadDirection(dirXForLabel, normY),
        confidence: primaryFrame.confidence,
      };
    }

    const gaze = this.computeApproximateIrisGaze(
      primaryRaw.landmarks,
      primaryRaw.blendshapes,
      primaryFrame.boundingBox,
      neutralGaze,
      mirrored,
      gazeSensitivity,
      options.enableGaze ?? false,
    );

    const facialSignals = this.computeFacialSignals(
      primaryRaw.landmarks,
      primaryRaw.blendshapes,
      primaryFrame.confidence,
    );

    return { faces, headPose, gaze, facialSignals };
  }

  private computeFacialSignals(
    landmarks: readonly NormalizedLandmark[],
    blendshapes: Readonly<Record<string, number>> | undefined,
    confidence: number,
  ): AirFacialSignals {
    const lOuter = landmarks[33];
    const lInner = landmarks[133];
    const lTop = landmarks[159];
    const lBot = landmarks[145];
    const rInner = landmarks[362];
    const rOuter = landmarks[263];
    const rTop = landmarks[386];
    const rBot = landmarks[374];

    if (!lOuter || !lInner || !lTop || !lBot || !rInner || !rOuter || !rTop || !rBot) {
      return {
        facePresent: true,
        confidence,
        eyeAperture: 0,
        leftBlink: false,
        rightBlink: false,
        blinkDetected: false,
        experimental: true,
      };
    }

    const lw = Math.max(0.008, Math.abs(lInner.x - lOuter.x));
    const lh = Math.max(0.002, Math.abs(lBot.y - lTop.y));
    const rw = Math.max(0.008, Math.abs(rOuter.x - rInner.x));
    const rh = Math.max(0.002, Math.abs(rBot.y - rTop.y));
    const leftAp = lh / lw;
    const rightAp = rh / rw;
    const avgAp = (leftAp + rightAp) * 0.5;

    const bsLeft = blendshapes?.eyeBlinkLeft ?? 0;
    const bsRight = blendshapes?.eyeBlinkRight ?? 0;
    const leftBlink = leftAp < 0.145 || bsLeft > 0.62;
    const rightBlink = rightAp < 0.145 || bsRight > 0.62;

    return {
      facePresent: true,
      confidence,
      eyeAperture: Number(avgAp.toFixed(3)),
      leftBlink,
      rightBlink,
      blinkDetected: leftBlink && rightBlink,
      experimental: true,
    };
  }

  private computeApproximateIrisGaze(
    landmarks: readonly NormalizedLandmark[],
    blendshapes: Readonly<Record<string, number>> | undefined,
    bbox: AirFaceBoundingBox,
    neutralGaze: { readonly horizontal: number; readonly vertical: number },
    mirrored: boolean,
    sensitivity: number,
    enabled: boolean,
  ): AirGazeEstimate {
    const hasIris = landmarks.length >= 474 && Boolean(landmarks[468]) && Boolean(landmarks[473]);
    if (!hasIris) {
      return {
        supported: false,
        available: false,
        confidence: 0,
        horizontal: 0,
        vertical: 0,
        normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
        reason: 'Iris landmarks (468-477) not emitted by current model.',
      };
    }

    if (!enabled) {
      return {
        supported: true,
        available: false,
        confidence: 0,
        horizontal: 0,
        vertical: 0,
        normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
        reason: 'Optional iris gaze tracking is off.',
      };
    }

    // Left eye corners (33 outer, 133 inner), upper/lower lid (159, 145), iris (468)
    // Right eye corners (362 inner, 263 outer), upper/lower lid (386, 374), iris (473)
    const lOuter = landmarks[33];
    const lInner = landmarks[133];
    const lTop = landmarks[159];
    const lBot = landmarks[145];
    const lIris = landmarks[468];

    const rInner = landmarks[362];
    const rOuter = landmarks[263];
    const rTop = landmarks[386];
    const rBot = landmarks[374];
    const rIris = landmarks[473];

    if (!lOuter || !lInner || !lTop || !lBot || !rInner || !rOuter || !rTop || !rBot) {
      return EMPTY_GAZE;
    }

    const eyeRatio = (iris: NormalizedLandmark, leftPt: NormalizedLandmark, rightPt: NormalizedLandmark, topPt: NormalizedLandmark, botPt: NormalizedLandmark) => {
      const w = Math.max(0.008, rightPt.x - leftPt.x);
      const h = Math.max(0.004, botPt.y - topPt.y);
      const rx = ((iris.x - leftPt.x) / w - 0.5) * 2;
      const ry = ((iris.y - topPt.y) / h - 0.5) * 2;
      return { rx, ry, openness: h / w };
    };

    const leftG = eyeRatio(lIris, lOuter, lInner, lTop, lBot);
    const rightG = eyeRatio(rIris, rInner, rOuter, rTop, rBot);

    // Pause gaze updates cleanly during blinks when aperture ratio drops
    const avgAperture = (leftG.openness + rightG.openness) * 0.5;
    if (avgAperture < 0.16) {
      return {
        supported: true,
        available: false,
        confidence: 0.2,
        horizontal: this.smoothedGaze.h,
        vertical: this.smoothedGaze.v,
        normalizedPoint: {
          space: 'normalized',
          x: clamp01(0.5 + (mirrored ? -this.smoothedGaze.h : this.smoothedGaze.h) * 0.55 * sensitivity),
          y: clamp01(0.5 + this.smoothedGaze.v * 0.55 * sensitivity),
        },
        reason: 'Eye aperture low (blink/squint).',
      };
    }

    let rawH = (leftG.rx + rightG.rx) * 0.5;
    let rawV = (leftG.ry + rightG.ry) * 0.5;

    // Fuse optional MediaPipe eyeLook blendshapes when available for cleaner dynamic range
    if (blendshapes) {
      const lookLeft = ((blendshapes.eyeLookOutLeft ?? 0) + (blendshapes.eyeLookInRight ?? 0)) * 0.5;
      const lookRight = ((blendshapes.eyeLookInLeft ?? 0) + (blendshapes.eyeLookOutRight ?? 0)) * 0.5;
      const lookUp = ((blendshapes.eyeLookUpLeft ?? 0) + (blendshapes.eyeLookUpRight ?? 0)) * 0.5;
      const lookDown = ((blendshapes.eyeLookDownLeft ?? 0) + (blendshapes.eyeLookDownRight ?? 0)) * 0.5;
      rawH = rawH * 0.55 + (lookRight - lookLeft) * 0.45;
      rawV = rawV * 0.55 + (lookDown - lookUp) * 0.45;
    }

    const calH = clampSigned((rawH - neutralGaze.horizontal) * 1.4);
    const calV = clampSigned((rawV - neutralGaze.vertical) * 1.6);

    if (!this.hasGazeSample) {
      this.smoothedGaze = { h: calH, v: calV };
      this.hasGazeSample = true;
    } else {
      const alpha = 0.25;
      this.smoothedGaze = {
        h: this.smoothedGaze.h + (calH - this.smoothedGaze.h) * alpha,
        v: this.smoothedGaze.v + (calV - this.smoothedGaze.v) * alpha,
      };
    }

    // Gaze confidence scales honestly with face bounding size & eye openness (approx 0.45..0.82)
    const sizeQuality = Math.min(1, bbox.width / 0.22);
    const openQuality = Math.min(1, avgAperture / 0.32);
    const confidence = Math.round((0.35 + sizeQuality * 0.25 + openQuality * 0.22) * 100) / 100;

    const screenDirX = mirrored ? -this.smoothedGaze.h : this.smoothedGaze.h;

    return {
      supported: true,
      available: true,
      confidence,
      horizontal: Number(this.smoothedGaze.h.toFixed(3)),
      vertical: Number(this.smoothedGaze.v.toFixed(3)),
      normalizedPoint: {
        space: 'normalized',
        x: clamp01(0.5 + screenDirX * 0.52 * sensitivity),
        y: clamp01(0.5 + this.smoothedGaze.v * 0.52 * sensitivity),
      },
      reason: null,
    };
  }

  public dispose(): void {
    this.hasPoseSample = false;
    this.hasGazeSample = false;
    this.poseOutlierStreak = 0;
    this.outlierCount = 0;
    this.smoothedPose = { pitch: 0, yaw: 0, roll: 0 };
    this.smoothedGaze = { h: 0, v: 0 };
    this.service.dispose();
  }
}
