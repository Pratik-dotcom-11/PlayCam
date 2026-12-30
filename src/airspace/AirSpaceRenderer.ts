import { cameraPointToOverlayPixel } from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirFaceLandmarkFrame,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirSpaceLifecycleState,
  AirSpaceUserPreferences,
} from './types';

const HAND_CONNECTIONS: readonly [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export interface AirRenderFrameParams {
  readonly canvas: HTMLCanvasElement;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly lifecycle: AirSpaceLifecycleState;
  readonly hands: readonly AirHandLandmarkFrame[];
  readonly faces: readonly AirFaceLandmarkFrame[];
  readonly headPose: AirHeadPose;
  readonly cursor: AirCursorCoordinates;
  readonly gesture: AirGestureEvent;
  readonly calibration: AirCalibrationData;
  readonly preferences: AirSpaceUserPreferences;
}

/**
 * Pure 2D canvas tracking & spatial cursor renderer for AirSpace.
 * Strictly respects PlayCam's warm palette (#F1EDE4 ivory, #D8794D terracotta, #C6D47B chartreuse).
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

    // 2. Anatomical hand landmarks & pinch tether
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

      // 3. Subtle face reticle + head pose orientation vector
      if (preferences.showHeadAxes && faces.length > 0) {
        this.drawFaceOverlay(
          ctx,
          faces[0],
          headPose,
          w,
          h,
          safeVW,
          safeVH,
          preferences.mirrored,
        );
      }
    }

    // 4. Spatial cursor ring with dwell / pinch progress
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
    ctx.strokeStyle = 'rgba(216, 121, 77, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);

    // Center alignment reticle
    const cx = w * 0.5;
    const cy = h * 0.5;
    ctx.strokeStyle =
      calibration.step === 'neutral_center'
        ? 'rgba(198, 212, 123, 0.8)'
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
    ctx.strokeStyle = isPrimary
      ? 'rgba(241, 237, 228, 0.42)'
      : 'rgba(139, 146, 126, 0.28)';
    ctx.lineWidth = isPrimary ? 1.5 : 1;

    ctx.beginPath();
    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = pts[a];
      const pb = pts[b];
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();

    // Subtle joint nodes
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle =
        i === 8
          ? '#D8794D'
          : isTip
            ? 'rgba(198, 212, 123, 0.88)'
            : 'rgba(241, 237, 228, 0.55)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, i === 8 ? 4.5 : isTip ? 3 : 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thumb-index pinch tether for Phase 1 selection feedback
    if (isPrimary) {
      const thumb = pts[4];
      const index = pts[8];
      ctx.strokeStyle = isPinching ? '#C6D47B' : 'rgba(216, 121, 77, 0.55)';
      ctx.lineWidth = isPinching ? 2.2 : 1;
      ctx.beginPath();
      ctx.moveTo(thumb.x, thumb.y);
      ctx.lineTo(index.x, index.y);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFaceOverlay(
    ctx: CanvasRenderingContext2D,
    face: AirFaceLandmarkFrame,
    headPose: AirHeadPose,
    canvasW: number,
    canvasH: number,
    videoW: number,
    videoH: number,
    mirrored: boolean,
  ): void {
    if (!face.noseBridge) return;
    const nose = cameraPointToOverlayPixel(
      face.noseBridge,
      canvasW,
      canvasH,
      videoW,
      videoH,
      mirrored,
    );

    ctx.save();
    // Eye framing dots
    if (face.leftEyeOuter && face.rightEyeOuter) {
      const le = cameraPointToOverlayPixel(
        face.leftEyeOuter,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      const re = cameraPointToOverlayPixel(
        face.rightEyeOuter,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      ctx.strokeStyle = 'rgba(139, 146, 126, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(le.x, le.y);
      ctx.lineTo(nose.x, nose.y);
      ctx.lineTo(re.x, re.y);
      ctx.stroke();
    }

    // Head pose directional steering vector from nose bridge
    const dirX = (mirrored ? -headPose.normalizedX : headPose.normalizedX) * 44;
    const dirY = headPose.normalizedY * 44;
    ctx.strokeStyle = '#C6D47B';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(nose.x, nose.y);
    ctx.lineTo(nose.x + dirX, nose.y + dirY);
    ctx.stroke();

    ctx.fillStyle = '#F1EDE4';
    ctx.beginPath();
    ctx.arc(nose.x, nose.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSpatialCursor(
    ctx: CanvasRenderingContext2D,
    cursor: AirCursorCoordinates,
  ): void {
    const { x, y } = cursor.screenPoint;
    ctx.save();

    // Outer architectural focus ring
    const radius = cursor.isSelecting ? 15 : 20;
    ctx.strokeStyle = cursor.isSelecting
      ? '#C6D47B'
      : cursor.source === 'head'
        ? 'rgba(198, 212, 123, 0.75)'
        : 'rgba(241, 237, 228, 0.65)';
    ctx.lineWidth = cursor.isSelecting ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Dwell selection arc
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

    // Center focal pip
    ctx.fillStyle = cursor.isSelecting ? '#C6D47B' : '#D8794D';
    ctx.beginPath();
    ctx.arc(x, y, cursor.isSelecting ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
