import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { getBooleanParam, getNumberParam } from '../../EffectSettings';
import type { PlayCamEffectModule } from '../../types';

export const faceEffect: PlayCamEffectModule = {
  id: 'face',
  name: 'FACE',
  description: 'Full 478-point MediaPipe face mesh wireframe, luminous contours, and 3D head orientation triad.',
  category: 'face',
  group: 'initial',
  iconKey: 'face',
  requiredModels: ['face'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Look toward the camera to lock facial landmarks and head pose.',
  parameters: [
    { kind: 'range', key: 'opacity', label: 'Mesh opacity', min: 0.15, max: 1, step: 0.05, defaultValue: 0.75 },
    { kind: 'toggle', key: 'showMesh', label: 'Tesselation mesh', defaultValue: true },
    { kind: 'toggle', key: 'eyesHighlight', label: 'Highlight eyes & lips', defaultValue: true },
    { kind: 'toggle', key: 'jawline', label: 'Show jawline contour', defaultValue: true },
    { kind: 'toggle', key: 'showAxes', label: 'Head pose axes', defaultValue: true },
  ],
  render(ctx, context) {
    const { vision, projection, params, timeSeconds } = context;
    if (!vision || vision.faces.length === 0) return;

    const meshOpacity = getNumberParam(params, 'opacity', 0.75);
    const showMesh = getBooleanParam(params, 'showMesh', true);
    const eyesHighlight = getBooleanParam(params, 'eyesHighlight', true);
    const showJawline = getBooleanParam(params, 'jawline', true);
    const showAxes = getBooleanParam(params, 'showAxes', true);

    for (const face of vision.faces) {
      const lms = face.landmarks;
      const pts = lms.map((lm) => projection.project(lm.x, lm.y));

      // Subtle holographic tesselation
      if (showMesh) {
        ctx.strokeStyle = `rgba(241, 237, 228, ${meshOpacity * 0.32})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (const conn of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
          const a = pts[conn.start];
          const b = pts[conn.end];
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }

      // Face oval / jawline contour
      if (showJawline) {
        ctx.strokeStyle = `rgba(216, 121, 77, ${meshOpacity * 0.94})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const conn of FaceLandmarker.FACE_LANDMARKS_FACE_OVAL) {
          const a = pts[conn.start];
          const b = pts[conn.end];
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }

      // Highlighted eyes & lips contours
      if (eyesHighlight) {
        const groups = [
          FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
          FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
          FaceLandmarker.FACE_LANDMARKS_LIPS,
        ];
        ctx.strokeStyle = `rgba(198, 212, 123, ${meshOpacity})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (const group of groups) {
          for (const conn of group) {
            const a = pts[conn.start];
            const b = pts[conn.end];
            if (!a || !b) continue;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        }
        ctx.stroke();

        // Optional iris centers (MediaPipe refined landmarks 468 & 473)
        for (const irisIdx of [468, 473]) {
          const iris = pts[irisIdx];
          if (!iris) continue;
          const pulse = 5 + Math.sin(timeSeconds * 3.4) * 1.1;
          ctx.strokeStyle = 'rgba(198, 212, 123, 0.9)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(iris.x, iris.y, pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#F1EDE4';
          ctx.beginPath();
          ctx.arc(iris.x, iris.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3D Head orientation compass triad projected from nose tip
      const nose = pts[1];
      if (showAxes && nose && face.headOrientation) {
        const { yaw, pitch, roll } = face.headOrientation;
        const yawRad = (yaw * Math.PI) / 180 * (projection.mirrored ? -1 : 1);
        const pitchRad = (pitch * Math.PI) / 180;
        const rollRad = (roll * Math.PI) / 180 * (projection.mirrored ? -1 : 1);
        const len = 54;

        const axes: { x: number; y: number; color: string; label: string }[] = [
          {
            x: Math.cos(yawRad) * Math.cos(rollRad) * len,
            y: Math.sin(rollRad) * len,
            color: '#D4624C',
            label: 'X',
          },
          {
            x: -Math.sin(rollRad) * len * 0.85,
            y: -Math.cos(pitchRad) * Math.cos(rollRad) * len,
            color: '#C6D47B',
            label: 'Y',
          },
          {
            x: Math.sin(yawRad) * len * 1.05,
            y: Math.sin(pitchRad) * len * 1.05,
            color: '#D8A256',
            label: 'Z',
          },
        ];

        for (const axis of axes) {
          ctx.strokeStyle = axis.color;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(nose.x, nose.y);
          ctx.lineTo(nose.x + axis.x, nose.y + axis.y);
          ctx.stroke();
        }

        ctx.font = '500 11px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(241, 237, 228, 0.92)';
        ctx.fillText(`Y:${yaw}°  P:${pitch}°  R:${roll}°`, nose.x + 14, nose.y - 16);
      }
    }
  },
};
