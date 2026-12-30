import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { cameraPointToOverlayPixel, normalizedViewportToScreen } from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirFaceLandmarkFrame,
  AirGazeEstimate,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirSpaceLifecycleState,
  AirSpaceUserPreferences,
} from './types';

export interface AirRenderFrameParams {
  readonly canvas: HTMLCanvasElement;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly lifecycle: AirSpaceLifecycleState;
  readonly hands: readonly AirHandLandmarkFrame[];
  readonly faces: readonly AirFaceLandmarkFrame[];
  readonly headPose: AirHeadPose;
  readonly gaze: AirGazeEstimate;
  readonly cursor: AirCursorCoordinates;
  readonly gesture: AirGestureEvent;
  readonly calibration: AirCalibrationData;
  readonly preferences: AirSpaceUserPreferences;
}

const TIP_INDICES = new Set([4, 8, 12, 16, 20]);

/**
 * Pure 2D canvas tracking & spatial cursor renderer for AirSpace.
 * Renders all 21 multi-hand landmarks, palm center, fingertip highlights,
 * refined face mesh + contours + iris rings, head direction vector,
 * optional gaze reticle, and live confidence readouts in PlayCam's warm palette.
 */
export class AirSpaceRenderer {
  public clear(canvas: HTMLCanvasElement | null): void {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  }

  public render(params: AirRenderFrameParams): void {
    const {
      canvas,
      videoWidth,
      videoHeight,
      lifecycle,
      hands,
      faces,
      headPose,
      gaze,
      cursor,
      gesture,
      calibration,
      preferences,
    } = params;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (
      lifecycle === 'inactive' ||
      lifecycle === 'error' ||
      lifecycle === 'exiting' ||
      w <= 1 ||
      h <= 1
    ) {
      return;
    }

    const safeVW = videoWidth > 0 ? videoWidth : w;
    const safeVH = videoHeight > 0 ? videoHeight : h;

    // 1. Calibration guide region & target crosshair
    if (lifecycle === 'calibrating') {
      this.drawCalibrationGuide(ctx, w, h, calibration);
    }

    // 2. Refined face mesh, bounding box, iris rings, and head-direction vector
    if (preferences.showTrackingOverlay && faces.length > 0) {
      this.drawFace(
        ctx,
        faces[0],
        headPose,
        gaze,
        w,
        h,
        safeVW,
        safeVH,
        preferences,
      );
    }

    // 3. Multi-hand skeletal tracking (all 21 landmarks per hand)
    if (preferences.showTrackingOverlay) {
      for (let idx = 0; idx < hands.length; idx++) {
        this.drawHand(
          ctx,
          hands[idx],
          idx === 0,
          w,
          h,
          safeVW,
          safeVH,
          preferences.mirrored,
          gesture.isPinching,
        );
      }
    }

    // 4. Optional approximate iris gaze reticle (only when active & distinct from cursor)
    if (
      preferences.showTrackingOverlay &&
      preferences.enableGazeTracking &&
      gaze.available &&
      cursor.source !== 'gaze'
    ) {
      const gazePx = normalizedViewportToScreen(gaze.normalizedPoint, w, h);
      this.drawGazeReticle(ctx, gazePx.x, gazePx.y, gaze.confidence);
    }

    // 5. Spatial cursor ring with dwell / pinch progress
    if (cursor.active && (lifecycle === 'active' || lifecycle === 'calibrating')) {
      this.drawSpatialCursor(ctx, cursor);
    }
  }

  private drawCalibrationGuide(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    calibration: AirCalibrationData,
  ): void {
    const b = calibration.reachBounds;
    const rx = b.minX * w;
    const ry = b.minY * h;
    const rw = (b.maxX - b.minX) * w;
    const rh = (b.maxY - b.minY) * h;

    ctx.save();
    ctx.strokeStyle = 'rgba(216, 121, 77, 0.48)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);

    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle =
      calibration.step === 'neutral_center'
        ? 'rgba(198, 212, 123, 0.85)'
        : 'rgba(241, 237, 228, 0.25)';
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy);
    ctx.lineTo(cx + 18, cy);
    ctx.moveTo(cx, cy - 18);
    ctx.lineTo(cx, cy + 18);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawHand(
    ctx: CanvasRenderingContext2D,
    hand: AirHandLandmarkFrame,
    isPrimary: boolean,
    canvasW: number,
    canvasH: number,
    videoW: number,
    videoH: number,
    mirrored: boolean,
    isPinching: boolean,
  ): void {
    const lms = hand.landmarks;
    if (lms.length < 21) return;

    const pts = lms.map((lm) =>
      cameraPointToOverlayPixel(
        { space: 'camera', x: lm.x, y: lm.y, z: lm.z },
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      ),
    );

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = isPrimary
      ? 'rgba(241, 237, 228, 0.56)'
      : 'rgba(139, 146, 126, 0.42)';
    ctx.lineWidth = isPrimary ? 1.8 : 1.3;

    // Skeletal connections via canonical MediaPipe HAND_CONNECTIONS
    ctx.beginPath();
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      const pa = pts[conn.start];
      const pb = pts[conn.end];
      if (!pa || !pb) continue;
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();

    // All 21 joints with distinct fingertip highlights
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const isTip = TIP_INDICES.has(i);
      const isIndexTip = i === 8;
      ctx.fillStyle = isIndexTip
        ? '#D8794D'
        : isTip
          ? '#C6D47B'
          : isPrimary
            ? 'rgba(241, 237, 228, 0.78)'
            : 'rgba(168, 163, 152, 0.65)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isIndexTip ? 5 : isTip ? 3.8 : 2.3, 0, Math.PI * 2);
      ctx.fill();

      if (isTip) {
        ctx.strokeStyle = isIndexTip ? 'rgba(216, 121, 77, 0.45)' : 'rgba(198, 212, 123, 0.32)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isIndexTip ? 8.5 : 6.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Palm center crosshair
    if (hand.palmCenter) {
      const palm = cameraPointToOverlayPixel(
        hand.palmCenter,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      ctx.strokeStyle = '#D8794D';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(palm.x, palm.y, 7, 0, Math.PI * 2);
      ctx.moveTo(palm.x - 10, palm.y);
      ctx.lineTo(palm.x + 10, palm.y);
      ctx.moveTo(palm.x, palm.y - 10);
      ctx.lineTo(palm.x, palm.y + 10);
      ctx.stroke();
    }

    // Thumb-index pinch tether for Phase 1/2 selection feedback
    if (isPrimary) {
      const thumb = pts[4];
      const index = pts[8];
      ctx.strokeStyle = isPinching ? '#C6D47B' : 'rgba(216, 121, 77, 0.55)';
      ctx.lineWidth = isPinching ? 2.4 : 1.1;
      ctx.beginPath();
      ctx.moveTo(thumb.x, thumb.y);
      ctx.lineTo(index.x, index.y);
      ctx.stroke();
    }

    // Stable hand identity + confidence + openness readout near wrist
    const wrist = pts[0];
    if (wrist) {
      const confPct = Math.round(hand.confidence * 100);
      const openPct = Math.round(hand.openness * 100);
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isPrimary ? '#C6D47B' : '#A8A398';
      ctx.fillText(
        `${hand.stableId} · ${confPct}% · OPEN ${openPct}%`,
        wrist.x + 12,
        wrist.y + 18,
      );
    }

    ctx.restore();
  }

  private drawFace(
    ctx: CanvasRenderingContext2D,
    face: AirFaceLandmarkFrame,
    headPose: AirHeadPose,
    gaze: AirGazeEstimate,
    canvasW: number,
    canvasH: number,
    videoW: number,
    videoH: number,
    preferences: AirSpaceUserPreferences,
  ): void {
    const lms = face.landmarks;
    if (lms.length < 264) return;
    const mirrored = preferences.mirrored;

    const project = (idx: number) => {
      const lm = lms[idx];
      if (!lm) return null;
      return cameraPointToOverlayPixel(
        { space: 'camera', x: lm.x, y: lm.y, z: lm.z },
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
    };

    ctx.save();

    // Refined facial tesselation wireframe (light editorial stroke)
    if (preferences.showFaceMesh) {
      ctx.strokeStyle = 'rgba(241, 237, 228, 0.14)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (const conn of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
        const a = project(conn.start);
        const b = project(conn.end);
        if (!a || !b) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Jawline & face oval in burnt terracotta
      ctx.strokeStyle = 'rgba(216, 121, 77, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const conn of FaceLandmarker.FACE_LANDMARKS_FACE_OVAL) {
        const a = project(conn.start);
        const b = project(conn.end);
        if (!a || !b) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      // Eyes, iris rings, and lips in chartreuse & warm ivory
      ctx.strokeStyle = 'rgba(198, 212, 123, 0.68)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      const contourGroups = [
        FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
        FaceLandmarker.FACE_LANDMARKS_LIPS,
      ];
      for (const grp of contourGroups) {
        for (const conn of grp) {
          const a = project(conn.start);
          const b = project(conn.end);
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();

      if (lms.length >= 478) {
        ctx.strokeStyle = gaze.available ? '#C6D47B' : 'rgba(216, 162, 86, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const grp of [
          FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
          FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
        ]) {
          for (const conn of grp) {
            const a = project(conn.start);
            const b = project(conn.end);
            if (!a || !b) continue;
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        }
        ctx.stroke();
      }
    }

    // Face bounding region corner brackets
    const topLeft = cameraPointToOverlayPixel(
      { space: 'camera', x: mirrored ? face.boundingBox.maxX : face.boundingBox.minX, y: face.boundingBox.minY, z: 0 },
      canvasW,
      canvasH,
      videoW,
      videoH,
      false,
    );
    const bottomRight = cameraPointToOverlayPixel(
      { space: 'camera', x: mirrored ? face.boundingBox.minX : face.boundingBox.maxX, y: face.boundingBox.maxY, z: 0 },
      canvasW,
      canvasH,
      videoW,
      videoH,
      false,
    );

    const minX = Math.min(topLeft.x, bottomRight.x);
    const maxX = Math.max(topLeft.x, bottomRight.x);
    const minY = Math.min(topLeft.y, bottomRight.y);
    const maxY = Math.max(topLeft.y, bottomRight.y);
    const br = 12;

    ctx.strokeStyle = 'rgba(139, 146, 126, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(minX, minY + br);
    ctx.lineTo(minX, minY);
    ctx.lineTo(minX + br, minY);
    // Top-right
    ctx.moveTo(maxX - br, minY);
    ctx.lineTo(maxX, minY);
    ctx.lineTo(maxX, minY + br);
    // Bottom-left
    ctx.moveTo(minX, maxY - br);
    ctx.lineTo(minX, maxY);
    ctx.lineTo(minX + br, maxY);
    // Bottom-right
    ctx.moveTo(maxX - br, maxY);
    ctx.lineTo(maxX, maxY);
    ctx.lineTo(maxX, maxY - br);
    ctx.stroke();

    // Head direction vector & orientation telemetry near nose bridge
    if (preferences.showHeadAxes && face.noseBridge) {
      const nose = cameraPointToOverlayPixel(
        face.noseBridge,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      const dirX = (mirrored ? -headPose.normalizedX : headPose.normalizedX) * 54;
      const dirY = headPose.normalizedY * 54;

      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(nose.x + dirX, nose.y + dirY);
      ctx.stroke();

      ctx.fillStyle = '#D8794D';
      ctx.beginPath();
      ctx.arc(nose.x + dirX, nose.y + dirY, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F1EDE4';
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(241, 237, 228, 0.92)';
      ctx.fillText(
        `HEAD ${headPose.direction.toUpperCase()} · Y:${headPose.orientation.yaw}° P:${headPose.orientation.pitch}° R:${headPose.orientation.roll}° (${Math.round(face.confidence * 100)}%)`,
        minX,
        Math.max(18, minY - 8),
      );
    }

    ctx.restore();
  }

  private drawGazeReticle(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    confidence: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(216, 162, 86, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#D8A256';
    ctx.fillText(`GAZE ${Math.round(confidence * 100)}%`, x + 17, y + 3);
    ctx.restore();
  }

  private drawSpatialCursor(
    ctx: CanvasRenderingContext2D,
    cursor: AirCursorCoordinates,
  ): void {
    const { x, y } = cursor.screenPoint;
    ctx.save();

    const radius = cursor.isSelecting ? 15 : 20;
    ctx.strokeStyle = cursor.isSelecting
      ? '#C6D47B'
      : cursor.source === 'head'
        ? 'rgba(198, 212, 123, 0.8)'
        : cursor.source === 'gaze'
          ? 'rgba(216, 162, 86, 0.85)'
          : 'rgba(241, 237, 228, 0.72)';
    ctx.lineWidth = cursor.isSelecting ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();

    if (cursor.dwellProgress > 0.02) {
      ctx.strokeStyle = '#D8794D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        radius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, cursor.dwellProgress),
      );
      ctx.stroke();
    }

    ctx.fillStyle = cursor.isSelecting ? '#C6D47B' : '#D8794D';
    ctx.beginPath();
    ctx.arc(x, y, cursor.isSelecting ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
