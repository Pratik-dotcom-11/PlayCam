import { FaceLandmarker, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { EffectParameterValue, VisionFrame } from '../core/types';
import { HAND_LANDMARK_INDICES, POSE_LANDMARK_INDICES } from './config';

export interface OverlayRenderOptions {
  readonly mirrored: boolean;
  readonly showHands: boolean;
  readonly showFace: boolean;
  readonly showPose: boolean;
  readonly showGrid: boolean;
  readonly effectParams: Readonly<Record<string, EffectParameterValue>>;
}

interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Computes exact object-fit: cover mapping so normalized MediaPipe landmarks align
 * pixel-perfectly over the <video class="object-cover"> preview regardless of aspect ratio.
 */
function computeCoverTransform(
  canvasWidth: number,
  canvasHeight: number,
  videoWidth: number,
  videoHeight: number,
): CoverTransform {
  if (videoWidth <= 0 || videoHeight <= 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  const scale = Math.max(canvasWidth / videoWidth, canvasHeight / videoHeight);
  const drawW = videoWidth * scale;
  const drawH = videoHeight * scale;
  return {
    scale,
    offsetX: (canvasWidth - drawW) / 2,
    offsetY: (canvasHeight - drawH) / 2,
  };
}

function projectX(
  nx: number,
  videoW: number,
  canvasW: number,
  cover: CoverTransform,
  mirrored: boolean,
): number {
  const px = nx * videoW * cover.scale + cover.offsetX;
  return mirrored ? canvasW - px : px;
}

function projectY(ny: number, videoH: number, cover: CoverTransform): number {
  return ny * videoH * cover.scale + cover.offsetY;
}

function getHandColors(palette: string): { bone: string; joint: string; tip: string } {
  if (palette === 'ice-white') {
    return { bone: '#A8A398', joint: '#F1EDE4', tip: '#C6D47B' };
  }
  if (palette === 'amber') {
    return { bone: '#D8A256', joint: '#F1EDE4', tip: '#D8794D' };
  }
  return { bone: '#8B927E', joint: '#D8794D', tip: '#C6D47B' };
}

export function renderVisionOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  frame: VisionFrame | null,
  options: OverlayRenderOptions,
): void {
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (options.showGrid) {
    const density =
      typeof options.effectParams.density === 'number' ? options.effectParams.density : 14;
    const opacity =
      typeof options.effectParams.opacity === 'number' ? options.effectParams.opacity : 0.45;
    ctx.save();
    ctx.strokeStyle = `rgba(216, 121, 77, ${opacity * 0.42})`;
    ctx.lineWidth = 1;
    const stepX = canvasWidth / density;
    const stepY = canvasHeight / Math.max(4, Math.round(density * (canvasHeight / Math.max(canvasWidth, 1))));
    ctx.beginPath();
    for (let x = 0; x <= canvasWidth; x += stepX) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvasHeight);
    }
    for (let y = 0; y <= canvasHeight; y += stepY) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvasWidth, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (!frame) return;

  const { videoWidth, videoHeight } = frame;
  const cover = computeCoverTransform(canvasWidth, canvasHeight, videoWidth, videoHeight);

  // 1. Body pose skeleton
  if (options.showPose && frame.poses.length > 0) {
    const thickness =
      typeof options.effectParams.thickness === 'number' ? options.effectParams.thickness : 3;
    const minVis =
      typeof options.effectParams.confidence === 'number' ? options.effectParams.confidence * 0.6 : 0.35;
    const armIndices = new Set<number>([
      POSE_LANDMARK_INDICES.leftShoulder,
      POSE_LANDMARK_INDICES.rightShoulder,
      POSE_LANDMARK_INDICES.leftElbow,
      POSE_LANDMARK_INDICES.rightElbow,
      POSE_LANDMARK_INDICES.leftWrist,
      POSE_LANDMARK_INDICES.rightWrist,
    ]);

    for (const pose of frame.poses) {
      const lms = pose.landmarks;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = thickness;
      ctx.strokeStyle = 'rgba(216, 121, 77, 0.85)';
      ctx.beginPath();

      for (const conn of PoseLandmarker.POSE_CONNECTIONS) {
        const a = lms[conn.start];
        const b = lms[conn.end];
        if (!a || !b) continue;
        if ((a.visibility ?? 1) < minVis || (b.visibility ?? 1) < minVis) continue;
        ctx.moveTo(
          projectX(a.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(a.y, videoHeight, cover),
        );
        ctx.lineTo(
          projectX(b.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(b.y, videoHeight, cover),
        );
      }
      ctx.stroke();

      for (let i = 0; i < lms.length; i++) {
        const lm = lms[i];
        if ((lm.visibility ?? 1) < minVis) continue;
        const x = projectX(lm.x, videoWidth, canvasWidth, cover, options.mirrored);
        const y = projectY(lm.y, videoHeight, cover);
        const isArm = armIndices.has(i);
        ctx.fillStyle = isArm ? '#C6D47B' : '#D8794D';
        ctx.beginPath();
        ctx.arc(x, y, isArm ? thickness + 3 : thickness + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 2. Face mesh wireframe + contours
  if (options.showFace && frame.faces.length > 0) {
    const meshOpacity =
      typeof options.effectParams.opacity === 'number' ? options.effectParams.opacity : 0.7;
    const eyesHighlight = options.effectParams.eyesHighlight !== false;
    const showJawline = options.effectParams.jawline !== false;

    for (const face of frame.faces) {
      const lms = face.landmarks;
      ctx.save();

      // Subtle tesselation wireframe
      ctx.strokeStyle = `rgba(241, 237, 228, ${meshOpacity * 0.30})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (const conn of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
        const a = lms[conn.start];
        const b = lms[conn.end];
        if (!a || !b) continue;
        ctx.moveTo(
          projectX(a.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(a.y, videoHeight, cover),
        );
        ctx.lineTo(
          projectX(b.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(b.y, videoHeight, cover),
        );
      }
      ctx.stroke();

      // Jawline & face oval
      if (showJawline) {
        ctx.strokeStyle = `rgba(216, 121, 77, ${meshOpacity * 0.92})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (const conn of FaceLandmarker.FACE_LANDMARKS_FACE_OVAL) {
          const a = lms[conn.start];
          const b = lms[conn.end];
          if (!a || !b) continue;
          ctx.moveTo(
            projectX(a.x, videoWidth, canvasWidth, cover, options.mirrored),
            projectY(a.y, videoHeight, cover),
          );
          ctx.lineTo(
            projectX(b.x, videoWidth, canvasWidth, cover, options.mirrored),
            projectY(b.y, videoHeight, cover),
          );
        }
        ctx.stroke();
      }

      // Highlighted eyes & lips
      if (eyesHighlight) {
        const groups = [
          FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
          FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
          FaceLandmarker.FACE_LANDMARKS_LIPS,
        ];
        ctx.strokeStyle = `rgba(198, 212, 123, ${meshOpacity})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (const group of groups) {
          for (const conn of group) {
            const a = lms[conn.start];
            const b = lms[conn.end];
            if (!a || !b) continue;
            ctx.moveTo(
              projectX(a.x, videoWidth, canvasWidth, cover, options.mirrored),
              projectY(a.y, videoHeight, cover),
            );
            ctx.lineTo(
              projectX(b.x, videoWidth, canvasWidth, cover, options.mirrored),
              projectY(b.y, videoHeight, cover),
            );
          }
        }
        ctx.stroke();
      }

      // Subtle head orientation readout near nose tip
      if (face.headOrientation && lms[1]) {
        const nx = projectX(lms[1].x, videoWidth, canvasWidth, cover, options.mirrored);
        const ny = projectY(lms[1].y, videoHeight, cover);
        const { yaw, pitch, roll } = face.headOrientation;
        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(241, 237, 228, 0.92)';
        ctx.fillText(`Y:${yaw}° P:${pitch}° R:${roll}°`, nx + 14, ny - 10);
      }

      ctx.restore();
    }
  }

  // 3. Hand skeleton (21 landmarks + bones + handedness label)
  if (options.showHands && frame.hands.length > 0) {
    const jointRadius =
      typeof options.effectParams.jointRadius === 'number' ? options.effectParams.jointRadius : 6;
    const boneOpacity =
      typeof options.effectParams.lineOpacity === 'number' ? options.effectParams.lineOpacity : 0.85;
    const showLabels = options.effectParams.showLabels === true;
    const palette =
      typeof options.effectParams.palette === 'string'
        ? options.effectParams.palette
        : 'cyan-violet';
    const colors = getHandColors(palette);
    const tipIndices = new Set<number>([
      HAND_LANDMARK_INDICES.thumbTip,
      HAND_LANDMARK_INDICES.indexTip,
      HAND_LANDMARK_INDICES.middleTip,
      HAND_LANDMARK_INDICES.ringTip,
      HAND_LANDMARK_INDICES.pinkyTip,
    ]);

    for (const hand of frame.hands) {
      const lms = hand.landmarks;
      ctx.save();
      ctx.globalAlpha = boneOpacity;
      ctx.strokeStyle = colors.bone;
      ctx.lineWidth = Math.max(2, jointRadius * 0.45);
      ctx.lineCap = 'round';
      ctx.beginPath();

      for (const conn of HandLandmarker.HAND_CONNECTIONS) {
        const a = lms[conn.start];
        const b = lms[conn.end];
        if (!a || !b) continue;
        ctx.moveTo(
          projectX(a.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(a.y, videoHeight, cover),
        );
        ctx.lineTo(
          projectX(b.x, videoWidth, canvasWidth, cover, options.mirrored),
          projectY(b.y, videoHeight, cover),
        );
      }
      ctx.stroke();

      ctx.globalAlpha = 1;
      for (let i = 0; i < lms.length; i++) {
        const lm = lms[i];
        const x = projectX(lm.x, videoWidth, canvasWidth, cover, options.mirrored);
        const y = projectY(lm.y, videoHeight, cover);
        const isTip = tipIndices.has(i);
        ctx.fillStyle = isTip ? colors.tip : colors.joint;
        ctx.beginPath();
        ctx.arc(x, y, isTip ? jointRadius * 1.15 : jointRadius * 0.8, 0, Math.PI * 2);
        ctx.fill();

        if (showLabels) {
          ctx.font = '500 10px "JetBrains Mono", monospace';
          ctx.fillStyle = '#F1EDE4';
          ctx.fillText(String(i), x + jointRadius + 2, y + 3);
        }
      }

      if (hand.wrist) {
        const wx = projectX(hand.wrist.x, videoWidth, canvasWidth, cover, options.mirrored);
        const wy = projectY(hand.wrist.y, videoHeight, cover);
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = colors.tip;
        ctx.fillText(
          `${hand.handedness} (${Math.round(hand.confidence * 100)}%)`,
          wx + 12,
          wy + 18,
        );
      }
      ctx.restore();
    }
  }
}
