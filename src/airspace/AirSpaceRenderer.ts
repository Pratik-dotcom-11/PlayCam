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
}

const TIP_INDICES = new Set([4, 8, 12, 16, 20]);

/**
 * Pure 2D canvas tracking & 6-state virtual cursor renderer for AirSpace.
 * Renders all 21 multi-hand landmarks, refined face mesh, 5-point spatial calibration targets,
 * restrained motion trails, and warm-editorial cursor states across idle/moving/hovering/selecting/dragging/tracking_lost.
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
      hoveredTargetLabel,
      interactionMode = 'idle',
      scrollState,
      activeSliderId,
      feedbackBanner,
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
      this.drawCalibrationTargets(ctx, w, h, calibration, hands, preferences);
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

    // 5. Multi-state Virtual Cursor (rendered in active & tracking_lost states, plus post-calibration check)
    if (
      lifecycle === 'active' ||
      lifecycle === 'tracking_lost' ||
      (lifecycle === 'calibrating' && calibration.step === 'complete')
    ) {
      this.drawVirtualCursor(
        ctx,
        cursor,
        preferences,
        activeSliderId ? 'ADJUST SLIDER' : (hoveredTargetLabel ?? null),
      );
    }

    // 6. Live Gesture State Machine, Interaction Mode & Action Feedback HUD
    if (
      (lifecycle === 'active' || lifecycle === 'tracking_lost') &&
      preferences.showTrackingIndicators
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
  }

  private drawCalibrationTargets(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    calibration: AirCalibrationData,
    hands: readonly AirHandLandmarkFrame[],
    preferences: AirSpaceUserPreferences,
  ): void {
    ctx.save();

    // Draw safe dashed workspace perimeter connecting the 4 corner targets
    const tl = calibration.targets.top_left;
    const br = calibration.targets.bottom_right;
    const rx = tl.screenNormX * w;
    const ry = tl.screenNormY * h;
    const rw = (br.screenNormX - tl.screenNormX) * w;
    const rh = (br.screenNormY - tl.screenNormY) * h;

    ctx.strokeStyle = 'rgba(241, 237, 228, 0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 6]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);

    const pulse = (Math.sin(performance.now() * 0.006) + 1) * 0.5;

    for (const id of CALIBRATION_TARGET_ORDER) {
      const target = calibration.targets[id];
      const tx = target.screenNormX * w;
      const ty = target.screenNormY * h;
      const isCurrent = calibration.step === id;

      if (target.completed) {
        ctx.fillStyle = 'rgba(198, 212, 123, 0.2)';
        ctx.strokeStyle = '#C6D47B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(tx, ty, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(tx - 6, ty);
        ctx.lineTo(tx - 1, ty + 5);
        ctx.lineTo(tx + 7, ty - 5);
        ctx.stroke();

        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#C6D47B';
        ctx.fillText(target.label.toUpperCase(), tx - 22, ty + 30);
      } else if (isCurrent) {
        // Active glowing warm target with steady-hold radial arc
        ctx.strokeStyle = `rgba(216, 121, 77, ${0.42 + pulse * 0.38})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 28 + pulse * 5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(241, 237, 228, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tx - 14, ty);
        ctx.lineTo(tx + 14, ty);
        ctx.moveTo(tx, ty - 14);
        ctx.lineTo(tx, ty + 14);
        ctx.stroke();

        // Dwell / steady sample progress arc
        if (calibration.activeTargetProgress > 0.02) {
          ctx.strokeStyle = '#C6D47B';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(
            tx,
            ty,
            23,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * calibration.activeTargetProgress,
          );
          ctx.stroke();
        }

        ctx.fillStyle = calibration.trackingReadyForSample ? '#C6D47B' : '#D8794D';
        ctx.beginPath();
        ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
        ctx.fill();

        const labelX = target.screenNormX > 0.7 ? tx - 78 : target.screenNormX < 0.3 ? tx - 14 : tx - 24;
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#F1EDE4';
        ctx.fillText(`TARGET: ${target.label.toUpperCase()}`, labelX, ty > h * 0.7 ? ty - 38 : ty + 46);
      } else {
        ctx.strokeStyle = 'rgba(139, 146, 126, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(tx, ty, 12, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(139, 146, 126, 0.4)';
        ctx.beginPath();
        ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Show live uncalibrated fingertip preview pointer during calibration
    const tip = hands[0]?.indexTip;
    if (tip) {
      const visX = preferences.mirrored ? 1 - tip.x : tip.x;
      const px = visX * w;
      const py = tip.y * h;
      ctx.strokeStyle = 'rgba(216, 121, 77, 0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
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

    ctx.beginPath();
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      const pa = pts[conn.start];
      const pb = pts[conn.end];
      if (!pa || !pb) continue;
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
    }
    ctx.stroke();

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

      ctx.strokeStyle = 'rgba(198, 212, 123, 0.68)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (const grp of [
        FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
        FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
        FaceLandmarker.FACE_LANDMARKS_LIPS,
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

    const topLeft = cameraPointToOverlayPixel(
      {
        space: 'camera',
        x: mirrored ? face.boundingBox.maxX : face.boundingBox.minX,
        y: face.boundingBox.minY,
        z: 0,
      },
      canvasW,
      canvasH,
      videoW,
      videoH,
      false,
    );
    const bottomRight = cameraPointToOverlayPixel(
      {
        space: 'camera',
        x: mirrored ? face.boundingBox.minX : face.boundingBox.maxX,
        y: face.boundingBox.maxY,
        z: 0,
      },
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

  /**
   * Premium 6-state virtual cursor renderer:
   * - idle: subtle circular ivory pointer with terracotta core
   * - moving: expanded ring + restrained fading warm motion trail
   * - hovering: chartreuse bracket lock highlighting target
   * - selecting: animated terracotta compression & radiating pulse ring
   * - dragging: object-attached rotated diamond lock & dual clasp
   * - tracking_lost: neutral dashed obsidian/gray disabled pointer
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

    // Movement Trail (scaled by motionIntensity and disabled when reducedMotion is ON)
    if (
      preferences.showCursorTrail &&
      motionScale > 0.02 &&
      cursor.active &&
      cursor.trail.length > 1
    ) {
      for (let i = 0; i < cursor.trail.length - 1; i++) {
        const pt = cursor.trail[i];
        const ratio = (i + 1) / cursor.trail.length;
        ctx.fillStyle = `rgba(216, 121, 77, ${ratio * 0.28 * motionScale})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(1.2, ratio * 3.4 * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (state === 'tracking_lost' || !cursor.active) {
      const r = 18 * scale;
      ctx.strokeStyle = 'rgba(168, 163, 152, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(168, 163, 152, 0.48)';
      ctx.beginPath();
      ctx.arc(x, y, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(168, 163, 152, 0.72)';
      ctx.fillText('LOCK PAUSED', x + r + 8, y + 3);
      ctx.restore();
      return;
    }

    const baseRadius = (state === 'selecting' ? 14 : state === 'dragging' ? 17 : state === 'hovering' ? 23 : 19) * scale;

    if (state === 'selecting') {
      // Terracotta selection pulse wave (suppressed cleanly in reduced motion mode)
      if (motionScale > 0.05) {
        const wave = (Math.sin(performance.now() * 0.015) + 1) * 0.5;
        ctx.strokeStyle = `rgba(216, 121, 77, ${(0.25 + (1 - wave) * 0.55) * motionScale})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, baseRadius + 6 + wave * 10 * scale * motionScale, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(216, 121, 77, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state === 'dragging') {
      // Object-attached rotated diamond clasp
      const d = baseRadius + 4 * scale;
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
      // Chartreuse corner brackets around hovered target point
      const br = baseRadius + 4 * scale;
      const arm = 7 * scale;
      ctx.strokeStyle = '#C6D47B';
      ctx.lineWidth = 1.8;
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
      ctx.stroke();
    }

    // Main pointer geometry honors user cursorAppearance (ring | crosshair | dot)
    const strokeColor =
      state === 'selecting'
        ? '#D8794D'
        : state === 'dragging' || state === 'hovering'
          ? '#C6D47B'
          : state === 'moving'
            ? 'rgba(241, 237, 228, 0.88)'
            : 'rgba(241, 237, 228, 0.68)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = state === 'selecting' || state === 'dragging' ? 2.4 : 1.6;
    const appearance = preferences.cursorAppearance ?? 'ring';

    if (appearance === 'crosshair') {
      const arm = baseRadius * 0.85;
      const gap = 5 * scale;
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
    } else if (appearance === 'dot') {
      ctx.fillStyle = strokeColor;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.arc(x, y, baseRadius * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dwell confirmation arc
    if (cursor.dwellProgress > 0.02) {
      ctx.strokeStyle = '#D8794D';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        baseRadius + 6 * scale,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, cursor.dwellProgress),
      );
      ctx.stroke();
    }

    // Precision badge or target label beside pointer
    if (cursor.precisionMode || state === 'dragging' || (state === 'hovering' && hoveredTargetLabel)) {
      const caption =
        state === 'dragging'
          ? 'HOLDING PANEL'
          : state === 'hovering' && hoveredTargetLabel
            ? hoveredTargetLabel
            : 'PRECISION';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = state === 'dragging' || state === 'hovering' ? '#C6D47B' : '#D8794D';
      ctx.fillText(caption, x + baseRadius + 10, y - baseRadius * 0.4);
    }

    // Crisp inner dot
    ctx.fillStyle =
      state === 'selecting'
        ? '#D8794D'
        : state === 'dragging' || state === 'hovering'
          ? '#C6D47B'
          : '#D8794D';
    ctx.beginPath();
    ctx.arc(x, y, (state === 'selecting' ? 5 : 3.3) * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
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
    const hudW = Math.min(480, Math.max(300, canvasW - 40));
    const hudX = Math.round((canvasW - hudW) * 0.5);
    const hudY = 58;
    const secondaryLine = feedbackBanner
      ? feedbackBanner.text
      : scrollState?.active
        ? `Scrolling ${scrollState.direction.toUpperCase()} · ${scrollState.velocityPxPerSec}px/s`
        : gesture.releaseSummary
          ? `${gesture.releaseSummary} · ${
              gesture.gestureName !== 'none'
                ? GESTURE_ACTION_LABELS[preferences.gestureMappings[gesture.gestureName]]
                : 'Ready'
            }`
          : null;
    const hudH = secondaryLine ? 52 : 34;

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

    const modeBadge =
      preferences.inputMode === 'conventional'
        ? 'MOUSE & KEYS'
        : interactionMode.replace('_', ' ').toUpperCase();

    ctx.save();
    ctx.fillStyle = 'rgba(23, 23, 21, 0.90)';
    ctx.strokeStyle =
      interactionMode === 'dragging' || interactionMode === 'slider_adjust'
        ? 'rgba(198, 212, 123, 0.65)'
        : interactionMode === 'locked' || interactionMode === 'paused'
          ? 'rgba(212, 98, 76, 0.62)'
          : gesture.state === 'CANDIDATE'
            ? 'rgba(216, 121, 77, 0.55)'
            : 'rgba(241, 237, 228, 0.16)';
    ctx.lineWidth = 1;
    ctx.fillRect(hudX, hudY, hudW, hudH);
    ctx.strokeRect(hudX, hudY, hudW, hudH);

    // Candidate activation progress bar along bottom edge of row 1
    if (gesture.progress > 0.02) {
      ctx.fillStyle = stateColor;
      ctx.fillRect(hudX, hudY + 32, Math.round(hudW * gesture.progress), 2);
    }

    ctx.font = '600 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F1EDE4';
    const pinchTag =
      gesture.gestureName === 'pinch' && gesture.movement.pinchClassification !== 'none'
        ? ` · ${gesture.movement.pinchClassification.toUpperCase()}`
        : '';
    ctx.fillText(
      `${modeBadge} · ${gesture.label.toUpperCase()}${pinchTag}`,
      hudX + 12,
      hudY + 21,
    );

    const confText =
      gesture.confidence > 0 ? `${Math.round(gesture.confidence * 100)}%` : '--%';
    const metaText = `${gesture.activeHand} · ${confText} · ${gesture.state}`;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = stateColor;
    const textWidth = ctx.measureText(metaText).width;
    ctx.fillText(metaText, hudX + hudW - textWidth - 12, hudY + 21);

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
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillStyle = subColor;
      ctx.fillText(secondaryLine, hudX + 12, hudY + 45);
    }

    ctx.restore();
  }
}
