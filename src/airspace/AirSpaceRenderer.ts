import { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision';
import { CALIBRATION_TARGET_ORDER, GESTURE_ACTION_LABELS } from './AirSpaceSettings';
import { cameraPointToOverlayPixel, normalizedViewportToScreen } from './coordinates';
import type {
  AirCalibrationData,
  AirCursorCoordinates,
  AirFaceLandmarkFrame,
  AirFeedbackBanner,
  AirGazeEstimate,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
  AirInteractionMode,
  AirScrollState,
  AirSpaceLifecycleState,
  AirSpaceUserPreferences,
} from './types';

export interface AirPerfOverlayData {
  readonly cameraFps: number | null;
  readonly handFps: number | null;
  readonly faceFps: number | null;
  readonly renderFps: number | null;
  readonly handMs: number | null;
  readonly faceMs: number | null;
  readonly emaHandMs: number | null;
  readonly pending: number;
  readonly skips: number;
  readonly tier: 'high' | 'balanced' | 'lite';
  readonly faceEveryN: number;
}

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
  readonly hoveredTargetLabel?: string | null;
  readonly interactionMode?: AirInteractionMode;
  readonly scrollState?: AirScrollState;
  readonly activeSliderId?: string | null;
  readonly feedbackBanner?: AirFeedbackBanner | null;
  readonly landmarkAgeMs?: number | null;
  readonly perfOverlay?: AirPerfOverlayData;
}

const TIP_INDICES = new Set([4, 8, 12, 16, 20]);
const PALM_CONN_INDICES = new Set([0, 1, 5, 9, 13, 17]);

/**
 * Pure 2D canvas tracking & 6-state virtual cursor renderer for AirSpace.
 * Zero-allocation landmark projection buffers keep 60 fps smooth even during full 478-point face mesh drawing.
 */
export class AirSpaceRenderer {
  // Reusable projection buffers to eliminate per-frame heap allocations
  private readonly handPxX = new Float32Array(21);
  private readonly handPxY = new Float32Array(21);
  private readonly facePxX = new Float32Array(478);
  private readonly facePxY = new Float32Array(478);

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
      hoveredTargetLabel,
      interactionMode = 'idle',
      scrollState,
      activeSliderId,
      feedbackBanner,
      landmarkAgeMs = null,
      perfOverlay,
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

    // 1. 5-Target Interactive Calibration Layer (Centre + 4 Corners)
    if (lifecycle === 'calibrating') {
      this.drawCalibrationTargets(ctx, w, h, safeVW, safeVH, calibration, hands, preferences);
    }

    // 2. Refined face mesh, bounding brackets, iris rings, and projected 3D head-orientation triad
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

    // 3. Multi-hand skeletal tracking (fade/hide stale frames so skeleton never freezes behind hand)
    const hideStaleHand = landmarkAgeMs !== null && landmarkAgeMs > 260;
    const staleAlpha =
      landmarkAgeMs !== null && landmarkAgeMs > 110
        ? Math.max(0.32, 1 - (landmarkAgeMs - 110) / 210)
        : 1;
    if (preferences.showTrackingOverlay && !hideStaleHand && hands.length > 0) {
      if (staleAlpha < 0.99) {
        ctx.save();
        ctx.globalAlpha = staleAlpha;
      }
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
          gesture.gestureName,
          preferences.showDeveloperDiagnostics,
        );
      }
      if (staleAlpha < 0.99) {
        ctx.restore();
      }
    }

    // 4. Optional approximate iris gaze reticle
    if (
      preferences.showTrackingOverlay &&
      preferences.enableGazeTracking &&
      gaze.available &&
      cursor.source !== 'gaze'
    ) {
      const gazePx = normalizedViewportToScreen(gaze.normalizedPoint, w, h);
      this.drawGazeReticle(ctx, gazePx.x, gazePx.y, gaze.confidence);
    }

    // 5. Multi-state Virtual Cursor with obsidian contrast halo & tapered trail
    if (
      lifecycle === 'active' ||
      lifecycle === 'tracking_lost' ||
      (lifecycle === 'calibrating' && calibration.step === 'complete')
    ) {
      this.drawVirtualCursor(
        ctx,
        cursor,
        preferences,
        activeSliderId ? 'Adjust slider' : (hoveredTargetLabel ?? null),
      );
    }

    // 6. Live Feedback HUD (plain-language by default, full technical HUD only in Developer Diagnostics)
    if (
      (lifecycle === 'active' || lifecycle === 'tracking_lost') &&
      (preferences.showDeveloperDiagnostics ||
        Boolean(feedbackBanner) ||
        Boolean(scrollState?.active) ||
        interactionMode === 'dragging')
    ) {
      this.drawGestureHud(
        ctx,
        w,
        gesture,
        preferences,
        interactionMode,
        scrollState ?? null,
        feedbackBanner ?? null,
      );
    }

    // 7. Developer-only real performance telemetry strip (never shown in normal UX)
    if (preferences.showDeveloperDiagnostics && perfOverlay) {
      this.drawPerfOverlay(ctx, w, h, perfOverlay, landmarkAgeMs);
    }

    // 8. Developer-only Cursor Test Mode (shows L8 -> cursor alignment tether & raw/calibrated coords)
    if (preferences.cursorTestMode) {
      this.drawCursorTestOverlay(ctx, w, h, safeVW, safeVH, cursor, preferences.mirrored);
    }
  }

  /**
   * Computes cover-fit projection math matching cameraPointToOverlayPixel without allocating objects.
   */
  private computeCoverTransform(
    canvasW: number,
    canvasH: number,
    videoW: number,
    videoH: number,
  ): { readonly scale: number; readonly offsetX: number; readonly offsetY: number } {
    const safeVW = videoW > 0 ? videoW : canvasW;
    const safeVH = videoH > 0 ? videoH : canvasH;
    const scale = Math.max(canvasW / safeVW, canvasH / safeVH);
    const drawW = safeVW * scale;
    const drawH = safeVH * scale;
    return {
      scale,
      offsetX: (canvasW - drawW) * 0.5,
      offsetY: (canvasH - drawH) * 0.5,
    };
  }

  private drawCalibrationTargets(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    videoW: number,
    videoH: number,
    calibration: AirCalibrationData,
    hands: readonly AirHandLandmarkFrame[],
    preferences: AirSpaceUserPreferences,
  ): void {
    ctx.save();

    const showDiag = preferences.showDeveloperDiagnostics;
    if (showDiag) {
      const tl = calibration.targets.top_left;
      const br = calibration.targets.bottom_right;
      ctx.strokeStyle = 'rgba(241, 237, 228, 0.12)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.strokeRect(
        tl.screenNormX * w,
        tl.screenNormY * h,
        (br.screenNormX - tl.screenNormX) * w,
        (br.screenNormY - tl.screenNormY) * h,
      );
      ctx.setLineDash([]);
    }

    const motionScale = preferences.reducedMotion
      ? 0
      : Math.max(0, Math.min(1, preferences.motionIntensity ?? 1));
    const pulse = motionScale > 0.05 ? (Math.sin(performance.now() * 0.0055) + 1) * 0.5 : 0.4;

    // Show ONLY the active large target at a time in normal mode (no cluttering all 5 targets)
    for (const id of CALIBRATION_TARGET_ORDER) {
      const target = calibration.targets[id];
      const tx = target.screenNormX * w;
      const ty = target.screenNormY * h;
      const isCurrent = calibration.step === id;

      if (isCurrent) {
        const outerR = 46 + pulse * 6 * motionScale;
        ctx.fillStyle = calibration.trackingReadyForSample
          ? 'rgba(198, 212, 123, 0.10)'
          : 'rgba(216, 121, 77, 0.10)';
        ctx.beginPath();
        ctx.arc(tx, ty, outerR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = calibration.trackingReadyForSample
          ? `rgba(198, 212, 123, ${0.58 + pulse * 0.3})`
          : `rgba(216, 121, 77, ${0.58 + pulse * 0.32})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, outerR, 0, Math.PI * 2);
        ctx.stroke();

        // Progress arc when holding steady on the target
        if (calibration.activeTargetProgress > 0.02) {
          ctx.strokeStyle = '#C6D47B';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(
            tx,
            ty,
            outerR - 8,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * calibration.activeTargetProgress,
          );
          ctx.stroke();
        }

        // Crisp center reticle dot
        ctx.fillStyle = 'rgba(23, 23, 21, 0.72)';
        ctx.beginPath();
        ctx.arc(tx, ty, 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = calibration.trackingReadyForSample ? '#C6D47B' : '#D8794D';
        ctx.beginPath();
        ctx.arc(tx, ty, 8, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '600 13px "Space Grotesk", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#F1EDE4';
        ctx.fillText(
          calibration.trackingReadyForSample ? 'Hold steady' : 'Point here',
          tx,
          ty > h * 0.7 ? ty - outerR - 14 : ty + outerR + 22,
        );
        ctx.textAlign = 'left';
      } else if (showDiag && target.completed) {
        ctx.fillStyle = 'rgba(198, 212, 123, 0.14)';
        ctx.strokeStyle = '#C6D47B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    const tip = hands[0]?.rawIndexTip ?? hands[0]?.indexTip;
    if (tip) {
      // Exact object-cover projection matching the <video> preview regardless of aspect ratio
      const tipPx = cameraPointToOverlayPixel(tip, w, h, videoW, videoH, preferences.mirrored);
      const px = tipPx.x;
      const py = tipPx.y;
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#F1EDE4';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.stroke();
    }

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
    gestureName: AirGestureEvent['gestureName'],
    showDiagnostics: boolean,
  ): void {
    const lms = hand.landmarks;
    if (lms.length < 21) return;

    const { scale, offsetX, offsetY } = this.computeCoverTransform(canvasW, canvasH, videoW, videoH);
    const drawW = (videoW > 0 ? videoW : canvasW) * scale;
    const drawH = (videoH > 0 ? videoH : canvasH) * scale;

    for (let i = 0; i < 21; i++) {
      const lm = lms[i];
      this.handPxX[i] = offsetX + (mirrored ? 1 - lm.x : lm.x) * drawW;
      this.handPxY[i] = offsetY + lm.y * drawH;
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Depth-tiered palm bones (subtle muted sage) vs finger bones (warm ivory)
    ctx.strokeStyle = isPrimary ? 'rgba(139, 146, 126, 0.42)' : 'rgba(139, 146, 126, 0.28)';
    ctx.lineWidth = isPrimary ? 1.5 : 1.1;
    ctx.beginPath();
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      if (!PALM_CONN_INDICES.has(conn.start) || !PALM_CONN_INDICES.has(conn.end)) continue;
      ctx.moveTo(this.handPxX[conn.start], this.handPxY[conn.start]);
      ctx.lineTo(this.handPxX[conn.end], this.handPxY[conn.end]);
    }
    ctx.stroke();

    ctx.strokeStyle =
      gestureName === 'open_palm' && isPrimary
        ? 'rgba(198, 212, 123, 0.72)'
        : isPrimary
          ? 'rgba(241, 237, 228, 0.56)'
          : 'rgba(168, 163, 152, 0.36)';
    ctx.lineWidth = isPrimary ? 1.65 : 1.15;
    ctx.beginPath();
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      if (PALM_CONN_INDICES.has(conn.start) && PALM_CONN_INDICES.has(conn.end)) continue;
      ctx.moveTo(this.handPxX[conn.start], this.handPxY[conn.start]);
      ctx.lineTo(this.handPxX[conn.end], this.handPxY[conn.end]);
    }
    ctx.stroke();

    // Active pinch bridge between thumb tip (4) and index tip (8)
    if (isPrimary) {
      const tx = this.handPxX[4];
      const ty = this.handPxY[4];
      const ix = this.handPxX[8];
      const iy = this.handPxY[8];
      if (isPinching) {
        ctx.strokeStyle = 'rgba(23, 23, 21, 0.65)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(ix, iy);
        ctx.stroke();

        ctx.strokeStyle = '#C6D47B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(ix, iy);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(216, 121, 77, 0.46)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(ix, iy);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Joints & fingertip highlights with subtle dark rim for contrast over bright rooms
    for (let i = 0; i < 21; i++) {
      const px = this.handPxX[i];
      const py = this.handPxY[i];
      const isTip = TIP_INDICES.has(i);
      const isIndexTip = i === 8;
      const isThumbTip = i === 4;
      const radius = isIndexTip ? 4.8 : isTip ? 3.5 : 2.1;

      if (isTip) {
        ctx.fillStyle = 'rgba(23, 23, 21, 0.6)';
        ctx.beginPath();
        ctx.arc(px, py, radius + 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isIndexTip
        ? isPinching
          ? '#C6D47B'
          : '#D8794D'
        : isThumbTip && isPinching
          ? '#C6D47B'
          : isTip
            ? '#C6D47B'
            : isPrimary
              ? 'rgba(241, 237, 228, 0.78)'
              : 'rgba(168, 163, 152, 0.56)';
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();

      if (isIndexTip && isPrimary) {
        ctx.strokeStyle = isPinching ? 'rgba(198, 212, 123, 0.58)' : 'rgba(216, 121, 77, 0.48)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, isPinching ? 10 : 8.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Palm centroid & orientation indicator
    if (hand.palmCenter) {
      const palm = cameraPointToOverlayPixel(
        hand.palmCenter,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      const rollRad = (hand.palmOrientation.rollDeg * Math.PI) / 180;
      const rx = Math.cos(rollRad) * 9;
      const ry = Math.sin(rollRad) * 9;

      ctx.strokeStyle = 'rgba(23, 23, 21, 0.62)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(palm.x, palm.y, 6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle =
        hand.palmOrientation.facing === 'camera' ? '#D8794D' : 'rgba(168, 163, 152, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(palm.x, palm.y, 6, 0, Math.PI * 2);
      ctx.moveTo(palm.x - rx, palm.y - ry);
      ctx.lineTo(palm.x + rx, palm.y + ry);
      ctx.stroke();
    }

    // Technical hand confidence tag shown ONLY in Developer Diagnostics
    if (showDiagnostics) {
      const wx = this.handPxX[0];
      const wy = this.handPxY[0];
      const confPct = Math.round(hand.confidence * 100);
      const label = hand.handedness === 'Left' || hand.handedness === 'Right' ? hand.handedness : 'Hand';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(23, 23, 21, 0.72)';
      ctx.fillRect(wx + 10, wy + 7, 82, 16);
      ctx.fillStyle = isPrimary ? '#C6D47B' : '#A8A398';
      ctx.fillText(`${label} · ${confPct}%`, wx + 15, wy + 18);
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
    const count = Math.min(lms.length, 478);
    if (count < 264) return;
    const mirrored = preferences.mirrored;

    // Single-pass projection for all landmarks (eliminates ~2,000+ redundant projections/frame)
    const { scale, offsetX, offsetY } = this.computeCoverTransform(canvasW, canvasH, videoW, videoH);
    const drawW = (videoW > 0 ? videoW : canvasW) * scale;
    const drawH = (videoH > 0 ? videoH : canvasH) * scale;
    for (let i = 0; i < count; i++) {
      const lm = lms[i];
      this.facePxX[i] = offsetX + (mirrored ? 1 - lm.x : lm.x) * drawW;
      this.facePxY[i] = offsetY + lm.y * drawH;
    }

    ctx.save();

    if (preferences.showFaceMesh) {
      // Skip expensive ~2,556-segment full tessellation during normal rendering to preserve 60fps.
      // Draw lightweight contour, eyes, lips, and iris rings; full mesh only in Developer Diagnostics.
      if (preferences.showDeveloperDiagnostics) {
        ctx.strokeStyle = 'rgba(241, 237, 228, 0.08)';
        ctx.lineWidth = 0.65;
        ctx.beginPath();
        for (const conn of FaceLandmarker.FACE_LANDMARKS_TESSELATION) {
          if (conn.start >= count || conn.end >= count) continue;
          ctx.moveTo(this.facePxX[conn.start], this.facePxY[conn.start]);
          ctx.lineTo(this.facePxX[conn.end], this.facePxY[conn.end]);
        }
        ctx.stroke();
      }

      // Warm terracotta face contour
      ctx.strokeStyle = 'rgba(216, 121, 77, 0.44)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const conn of FaceLandmarker.FACE_LANDMARKS_FACE_OVAL) {
        if (conn.start >= count || conn.end >= count) continue;
        ctx.moveTo(this.facePxX[conn.start], this.facePxY[conn.start]);
        ctx.lineTo(this.facePxX[conn.end], this.facePxY[conn.end]);
      }
      ctx.stroke();

      // Subtle chartreuse eyes & lips
      ctx.strokeStyle = 'rgba(198, 212, 123, 0.56)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const grp of [
        FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
        FaceLandmarker.FACE_LANDMARKS_LIPS,
      ]) {
        for (const conn of grp) {
          if (conn.start >= count || conn.end >= count) continue;
          ctx.moveTo(this.facePxX[conn.start], this.facePxY[conn.start]);
          ctx.lineTo(this.facePxX[conn.end], this.facePxY[conn.end]);
        }
      }
      ctx.stroke();

      // Iris ring highlights when 478 iris landmarks are present
      if (count >= 478) {
        ctx.strokeStyle = gaze.available ? '#C6D47B' : 'rgba(216, 162, 86, 0.55)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (const grp of [
          FaceLandmarker.FACE_LANDMARKS_LEFT_IRIS,
          FaceLandmarker.FACE_LANDMARKS_RIGHT_IRIS,
        ]) {
          for (const conn of grp) {
            if (conn.start >= count || conn.end >= count) continue;
            ctx.moveTo(this.facePxX[conn.start], this.facePxY[conn.start]);
            ctx.lineTo(this.facePxX[conn.end], this.facePxY[conn.end]);
          }
        }
        ctx.stroke();
      }
    }

    // Minimal corner brackets around face bounds
    const bx1 = offsetX + (mirrored ? 1 - face.boundingBox.maxX : face.boundingBox.minX) * drawW;
    const bx2 = offsetX + (mirrored ? 1 - face.boundingBox.minX : face.boundingBox.maxX) * drawW;
    const by1 = offsetY + face.boundingBox.minY * drawH;
    const by2 = offsetY + face.boundingBox.maxY * drawH;
    const minX = Math.min(bx1, bx2);
    const maxX = Math.max(bx1, bx2);
    const minY = Math.min(by1, by2);
    const maxY = Math.max(by1, by2);
    const br = 11;

    ctx.strokeStyle = 'rgba(139, 146, 126, 0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(minX, minY + br);
    ctx.lineTo(minX, minY);
    ctx.lineTo(minX + br, minY);
    ctx.moveTo(maxX - br, minY);
    ctx.lineTo(maxX, minY);
    ctx.lineTo(maxX, minY + br);
    ctx.moveTo(minX, maxY - br);
    ctx.lineTo(minX, maxY);
    ctx.lineTo(minX + br, maxY);
    ctx.moveTo(maxX - br, maxY);
    ctx.lineTo(maxX, maxY);
    ctx.lineTo(maxX, maxY - br);
    ctx.stroke();

    // Projected 3D head orientation triad (Yaw, Pitch, Roll) from nose bridge
    if (preferences.showHeadAxes && face.noseBridge) {
      const nose = cameraPointToOverlayPixel(
        face.noseBridge,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );
      const yawRad = ((mirrored ? -headPose.orientation.yaw : headPose.orientation.yaw) * Math.PI) / 180;
      const pitchRad = (headPose.orientation.pitch * Math.PI) / 180;
      const rollRad = ((mirrored ? -headPose.orientation.roll : headPose.orientation.roll) * Math.PI) / 180;
      const axisLen = 38;

      // Forward direction ray (chartreuse)
      const fwdX = Math.sin(yawRad) * axisLen * 1.4;
      const fwdY = Math.sin(pitchRad) * axisLen * 1.4;
      // Right/roll lateral axis (terracotta)
      const latX = Math.cos(rollRad) * Math.cos(yawRad) * axisLen * 0.72;
      const latY = Math.sin(rollRad) * axisLen * 0.72;
      // Vertical up axis (ivory)
      const upX = -Math.sin(rollRad) * axisLen * 0.72;
      const upY = -Math.cos(rollRad) * Math.cos(pitchRad) * axisLen * 0.72;

      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(241, 237, 228, 0.58)';
      ctx.beginPath();
      ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(nose.x + upX, nose.y + upY);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(216, 121, 77, 0.8)';
      ctx.beginPath();
      ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(nose.x + latX, nose.y + latY);
      ctx.stroke();

      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nose.x, nose.y);
      ctx.lineTo(nose.x + fwdX, nose.y + fwdY);
      ctx.stroke();

      ctx.fillStyle = '#C6D47B';
      ctx.beginPath();
      ctx.arc(nose.x + fwdX, nose.y + fwdY, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F1EDE4';
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (preferences.showDeveloperDiagnostics) {
        const labelY = Math.max(20, minY - 9);
        const text = `Head ${headPose.direction} · Y ${headPose.orientation.yaw}° P ${headPose.orientation.pitch}° R ${headPose.orientation.roll}°`;
        ctx.font = '500 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = 'rgba(23, 23, 21, 0.72)';
        ctx.fillRect(minX - 2, labelY - 11, tw + 10, 15);
        ctx.fillStyle = 'rgba(241, 237, 228, 0.9)';
        ctx.fillText(text, minX + 3, labelY);
      }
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
    ctx.strokeStyle = 'rgba(216, 162, 86, 0.78)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#D8A256';
    ctx.fillText(`Gaze ${Math.round(confidence * 100)}%`, x + 16, y + 3);
    ctx.restore();
  }

  /**
   * High-contrast 6-state virtual cursor with obsidian halo for legibility on bright & dark scenes.
   */
  private drawVirtualCursor(
    ctx: CanvasRenderingContext2D,
    cursor: AirCursorCoordinates,
    preferences: AirSpaceUserPreferences,
    hoveredTargetLabel: string | null,
  ): void {
    const { x, y } = cursor.screenPoint;
    const scale = preferences.cursorSize;
    const state = cursor.visualState;

    ctx.save();

    const motionScale = preferences.reducedMotion
      ? 0
      : Math.max(0, Math.min(1, preferences.motionIntensity ?? 1));

    // Tapered smooth motion ribbon trail (disabled under reduced motion)
    if (
      preferences.showCursorTrail &&
      motionScale > 0.02 &&
      cursor.active &&
      cursor.trail.length > 1
    ) {
      ctx.lineCap = 'round';
      for (let i = 1; i < cursor.trail.length; i++) {
        const prev = cursor.trail[i - 1];
        const curr = cursor.trail[i];
        const ratio = i / cursor.trail.length;
        ctx.strokeStyle = `rgba(216, 121, 77, ${ratio * 0.36 * motionScale})`;
        ctx.lineWidth = Math.max(1, ratio * 3.8 * scale);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }

    if (state === 'tracking_lost' || !cursor.active) {
      const r = 17 * scale;
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.72)';
      ctx.lineWidth = 3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(168, 163, 152, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(168, 163, 152, 0.55)';
      ctx.beginPath();
      ctx.arc(x, y, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '500 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(23, 23, 21, 0.78)';
      ctx.fillRect(x + r + 5, y - 8, 72, 16);
      ctx.fillStyle = 'rgba(168, 163, 152, 0.9)';
      ctx.fillText('Signal lost', x + r + 10, y + 3);
      ctx.restore();
      return;
    }

    const baseRadius =
      (state === 'selecting' ? 13 : state === 'dragging' ? 16 : state === 'hovering' ? 21 : 17) *
      scale;

    if (state === 'selecting') {
      if (motionScale > 0.05) {
        const wave = (Math.sin(performance.now() * 0.015) + 1) * 0.5;
        ctx.strokeStyle = `rgba(216, 121, 77, ${(0.22 + (1 - wave) * 0.52) * motionScale})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(x, y, baseRadius + 5 + wave * 9 * scale * motionScale, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(216, 121, 77, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state === 'dragging') {
      const d = baseRadius + 4 * scale;
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.75)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.stroke();
    }

    if (state === 'hovering') {
      const br = baseRadius + 4 * scale;
      const arm = 7 * scale;
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.7)';
      ctx.lineWidth = 3.4;
      this.traceCornerBrackets(ctx, x, y, br, arm);
      ctx.stroke();

      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 1.7;
      this.traceCornerBrackets(ctx, x, y, br, arm);
      ctx.stroke();
    }

    const strokeColor =
      state === 'selecting'
        ? '#D8794D'
        : state === 'dragging' || state === 'hovering'
          ? '#C6D47B'
          : state === 'moving'
            ? '#F1EDE4'
            : 'rgba(241, 237, 228, 0.85)';
    const primaryWidth = state === 'selecting' || state === 'dragging' ? 2.2 : 1.5;
    const appearance = preferences.cursorAppearance ?? 'ring';

    if (appearance === 'crosshair') {
      const arm = baseRadius * 0.88;
      const gap = 5 * scale;
      const drawCross = () => {
        ctx.beginPath();
        ctx.moveTo(x - arm, y);
        ctx.lineTo(x - gap, y);
        ctx.moveTo(x + gap, y);
        ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm);
        ctx.lineTo(x, y - gap);
        ctx.moveTo(x, y + gap);
        ctx.lineTo(x, y + arm);
        ctx.stroke();
      };
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.78)';
      ctx.lineWidth = primaryWidth + 2;
      drawCross();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = primaryWidth;
      drawCross();
    } else if (appearance === 'dot') {
      ctx.fillStyle = strokeColor;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(x, y, baseRadius * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      // Dark obsidian halo guarantees crisp visibility over bright backgrounds
      ctx.strokeStyle = 'rgba(23, 23, 21, 0.76)';
      ctx.lineWidth = primaryWidth + 2;
      ctx.beginPath();
      ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = primaryWidth;
      ctx.beginPath();
      ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (cursor.dwellProgress > 0.02) {
      ctx.strokeStyle = '#D8794D';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        baseRadius + 5.5 * scale,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, cursor.dwellProgress),
      );
      ctx.stroke();
    }

    if (cursor.precisionMode || state === 'dragging' || (state === 'hovering' && hoveredTargetLabel)) {
      const caption =
        state === 'dragging'
          ? 'Dragging'
          : state === 'hovering' && hoveredTargetLabel
            ? hoveredTargetLabel
            : 'Precision';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      const tw = ctx.measureText(caption).width;
      const lx = x + baseRadius + 9;
      const ly = y - baseRadius * 0.35;
      ctx.fillStyle = 'rgba(23, 23, 21, 0.84)';
      ctx.fillRect(lx - 4, ly - 10, tw + 8, 15);
      ctx.fillStyle = state === 'dragging' || state === 'hovering' ? '#C6D47B' : '#D8794D';
      ctx.fillText(caption, lx, ly + 1);
    }

    // Crisp center dot with subtle obsidian rim
    ctx.fillStyle = 'rgba(23, 23, 21, 0.82)';
    ctx.beginPath();
    ctx.arc(x, y, (state === 'selecting' ? 6.2 : 4.5) * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = state === 'dragging' || state === 'hovering' ? '#C6D47B' : '#D8794D';
    ctx.beginPath();
    ctx.arc(x, y, (state === 'selecting' ? 4.4 : 3.0) * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private traceCornerBrackets(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    br: number,
    arm: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x - br, y - br + arm);
    ctx.lineTo(x - br, y - br);
    ctx.lineTo(x - br + arm, y - br);
    ctx.moveTo(x + br - arm, y - br);
    ctx.lineTo(x + br, y - br);
    ctx.lineTo(x + br, y - br + arm);
    ctx.moveTo(x - br, y + br - arm);
    ctx.lineTo(x - br, y + br);
    ctx.lineTo(x - br + arm, y + br);
    ctx.moveTo(x + br - arm, y + br);
    ctx.lineTo(x + br, y + br);
    ctx.lineTo(x + br, y + br - arm);
  }

  private drawGestureHud(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    gesture: AirGestureEvent,
    preferences: AirSpaceUserPreferences,
    interactionMode: AirInteractionMode,
    scrollState: AirScrollState | null,
    feedbackBanner: AirFeedbackBanner | null,
  ): void {
    // Simple plain-language indicator by default (no FPS, conf %, or state-machine jargon)
    if (!preferences.showDeveloperDiagnostics) {
      const simpleText = feedbackBanner
        ? feedbackBanner.text
        : scrollState?.active
          ? `Scrolling ${scrollState.direction}`
          : interactionMode === 'dragging'
            ? 'Dragging'
            : null;
      if (!simpleText) return;

      ctx.save();
      ctx.font = '500 12.5px "Inter", sans-serif';
      const tw = ctx.measureText(simpleText).width;
      const pillW = Math.min(canvasW - 40, tw + 32);
      const pillX = Math.round((canvasW - pillW) * 0.5);
      const pillY = 66;
      const pillH = 34;

      ctx.fillStyle = 'rgba(23, 23, 21, 0.92)';
      ctx.strokeStyle =
        feedbackBanner?.kind === 'safety'
          ? 'rgba(216, 121, 77, 0.55)'
          : 'rgba(241, 237, 228, 0.16)';
      ctx.lineWidth = 1;
      ctx.fillRect(pillX, pillY, pillW, pillH);
      ctx.strokeRect(pillX, pillY, pillW, pillH);

      ctx.fillStyle =
        feedbackBanner?.kind === 'safety'
          ? '#F1B4A6'
          : scrollState?.active || interactionMode === 'dragging'
            ? '#C6D47B'
            : '#F1EDE4';
      ctx.textAlign = 'center';
      ctx.fillText(simpleText, pillX + pillW * 0.5, pillY + 21);
      ctx.textAlign = 'left';
      ctx.restore();
      return;
    }

    // Full Developer Diagnostics overlay (only when explicitly enabled in Advanced Settings)
    const hudW = Math.min(450, Math.max(270, canvasW - 32));
    const hudX = Math.round((canvasW - hudW) * 0.5);
    const hudY = 64;
    const secondaryLine = feedbackBanner
      ? feedbackBanner.text
      : scrollState?.active
        ? `Scrolling ${scrollState.direction} · ${scrollState.velocityPxPerSec}px/s`
        : gesture.releaseSummary
          ? `${gesture.releaseSummary} · ${
              gesture.gestureName !== 'none'
                ? GESTURE_ACTION_LABELS[preferences.gestureMappings[gesture.gestureName]]
                : 'Ready'
            }`
          : null;
    const hudH = secondaryLine ? 49 : 32;

    const stateColor =
      gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING'
        ? '#C6D47B'
        : gesture.state === 'CANDIDATE'
          ? '#D8794D'
          : gesture.state === 'RELEASED'
            ? '#D8A256'
            : gesture.state === 'TRACKING_LOST'
              ? '#D4624C'
              : '#8B927E';

    const modeText =
      preferences.inputMode === 'conventional'
        ? 'Mouse & Keys'
        : interactionMode.replace(/_/g, ' ');

    ctx.save();
    ctx.fillStyle = 'rgba(23, 23, 21, 0.92)';
    ctx.strokeStyle =
      interactionMode === 'dragging' || interactionMode === 'slider_adjust'
        ? 'rgba(198, 212, 123, 0.6)'
        : interactionMode === 'locked' || interactionMode === 'paused'
          ? 'rgba(212, 98, 76, 0.55)'
          : gesture.state === 'CANDIDATE'
            ? 'rgba(216, 121, 77, 0.5)'
            : 'rgba(241, 237, 228, 0.14)';
    ctx.lineWidth = 1;
    ctx.fillRect(hudX, hudY, hudW, hudH);
    ctx.strokeRect(hudX, hudY, hudW, hudH);

    if (gesture.progress > 0.02) {
      ctx.fillStyle = stateColor;
      ctx.fillRect(hudX, hudY + 30, Math.round(hudW * gesture.progress), 2);
    }

    ctx.font = '500 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F1EDE4';
    const pinchTag =
      gesture.gestureName === 'pinch' && gesture.movement.pinchClassification !== 'none'
        ? ` · ${gesture.movement.pinchClassification}`
        : '';
    ctx.fillText(
      `${modeText} · ${gesture.label}${pinchTag}`,
      hudX + 12,
      hudY + 20,
    );

    const confText = gesture.confidence > 0 ? `${Math.round(gesture.confidence * 100)}%` : '—';
    const metaText = `${gesture.activeHand} · ${confText} · ${gesture.state.toLowerCase()}`;
    ctx.font = '400 10px "JetBrains Mono", monospace';
    ctx.fillStyle = stateColor;
    const textWidth = ctx.measureText(metaText).width;
    ctx.fillText(metaText, hudX + hudW - textWidth - 12, hudY + 20);

    if (secondaryLine) {
      const subColor =
        feedbackBanner?.kind === 'safety'
          ? '#F1B4A6'
          : feedbackBanner?.kind === 'click' ||
              feedbackBanner?.kind === 'double_click' ||
              feedbackBanner?.kind === 'effect' ||
              scrollState?.active
            ? '#C6D47B'
            : '#D8A256';
      ctx.font = '400 10px "JetBrains Mono", monospace';
      ctx.fillStyle = subColor;
      ctx.fillText(secondaryLine, hudX + 12, hudY + 42);
    }

    ctx.restore();
  }

  private drawPerfOverlay(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    perf: AirPerfOverlayData,
    landmarkAgeMs: number | null,
  ): void {
    const lines = [
      `CAM ${perf.cameraFps ?? '—'} fps · HAND ${perf.handFps ?? '—'} fps · FACE ${perf.faceFps ?? '—'} fps · REND ${perf.renderFps ?? '—'} fps`,
      `INF hand ${perf.handMs ?? '—'}ms (ema ${perf.emaHandMs ?? '—'}) · face ${perf.faceMs ?? '—'}ms · age ${landmarkAgeMs ?? '—'}ms`,
      `TIER ${perf.tier.toUpperCase()} · face 1/${perf.faceEveryN} · pending ${perf.pending} · skips ${perf.skips}`,
    ];
    const boxW = Math.min(canvasW - 24, 396);
    const boxH = 54;
    const x = Math.max(12, canvasW - boxW - 14);
    const y = Math.max(12, canvasH - boxH - 14);

    ctx.save();
    ctx.fillStyle = 'rgba(23, 23, 21, 0.88)';
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.14)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeRect(x, y, boxW, boxH);

    ctx.font = '500 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#C6D47B';
    ctx.fillText(lines[0], x + 10, y + 16);
    ctx.fillStyle = '#F1EDE4';
    ctx.fillText(lines[1], x + 10, y + 31);
    ctx.fillStyle = '#8B927E';
    ctx.fillText(lines[2], x + 10, y + 46);
    ctx.restore();
  }

  private drawCursorTestOverlay(
    ctx: CanvasRenderingContext2D,
    canvasW: number,
    canvasH: number,
    videoW: number,
    videoH: number,
    cursor: AirCursorCoordinates,
    mirrored: boolean,
  ): void {
    const dbg = cursor.debug;
    ctx.save();

    // Draw L8 raw fingertip marker + dashed alignment line to displayed cursor dot
    if (cursor.cameraPoint) {
      const rawPx = cameraPointToOverlayPixel(
        cursor.cameraPoint,
        canvasW,
        canvasH,
        videoW,
        videoH,
        mirrored,
      );

      // Dashed tether line showing exact offset between L8 and displayed cursor
      if (cursor.active) {
        ctx.strokeStyle = 'rgba(216, 121, 77, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(rawPx.x, rawPx.y);
        ctx.lineTo(cursor.screenPoint.x, cursor.screenPoint.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Highlighted MediaPipe Landmark 8 ring
      ctx.strokeStyle = '#171715';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(rawPx.x, rawPx.y, 7, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(rawPx.x, rawPx.y, 7, 0, Math.PI * 2);
      ctx.stroke();

      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#171715';
      ctx.fillRect(rawPx.x + 10, rawPx.y - 8, 26, 14);
      ctx.fillStyle = '#C6D47B';
      ctx.fillText('L8', rawPx.x + 14, rawPx.y + 2);
    }

    // Compact Cursor Test Mode readout (top-left corner below workspace bar)
    const boxW = Math.min(canvasW - 24, 340);
    const boxH = 82;
    const x = 14;
    const y = Math.max(76, canvasH - boxH - 14);

    ctx.fillStyle = 'rgba(23, 23, 21, 0.90)';
    ctx.strokeStyle = 'rgba(198, 212, 123, 0.45)';
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeRect(x, y, boxW, boxH);

    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#C6D47B';
    ctx.fillText(
      `CURSOR TEST MODE · ${dbg?.trackingStatus ?? 'idle'} · ${dbg?.updateHz ?? 0} Hz`,
      x + 10,
      y + 16,
    );

    ctx.font = '400 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F1EDE4';
    const rawStr =
      dbg && dbg.rawCameraX !== null && dbg.rawCameraY !== null
        ? `${dbg.rawCameraX.toFixed(3)}, ${dbg.rawCameraY.toFixed(3)}`
        : '—';
    ctx.fillText(`RAW L8   : ${rawStr} (${mirrored ? 'mirrored' : 'raw'})`, x + 10, y + 32);

    const calStr = cursor.calibratedPoint
      ? `${cursor.calibratedPoint.x.toFixed(3)}, ${cursor.calibratedPoint.y.toFixed(3)}`
      : '—';
    ctx.fillText(`CAL      : ${calStr} [${dbg?.mappingMode ?? 'none'}]`, x + 10, y + 48);

    ctx.fillText(
      `DISPLAY  : ${cursor.screenPoint.x}px, ${cursor.screenPoint.y}px`,
      x + 10,
      y + 62,
    );

    ctx.fillStyle = '#8B927E';
    ctx.fillText(
      `HAND LOCK: ${dbg?.lockedHandId ?? 'none'} (${cursor.preferredHandUsed ?? '—'})`,
      x + 10,
      y + 75,
    );
    ctx.restore();
  }
}
