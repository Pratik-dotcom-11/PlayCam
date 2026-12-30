import { getBooleanParam, getNumberParam, getStringParam } from '../../EffectSettings';
import { drawCoverMirrored, drawMaskAligned } from '../../helpers/compositing';
import type { PlayCamEffectModule } from '../../types';

let bgPlateCanvas: HTMLCanvasElement | null = null;
let bgCaptured = false;
let prevCaptureBg = false;
let workCanvas: HTMLCanvasElement | null = null;
let edgeCanvas: HTMLCanvasElement | null = null;
let autoCaptureDelay = 0;

function ensureWork(canvas: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = canvas ?? document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function resetPlate(): void {
  bgCaptured = false;
  prevCaptureBg = false;
  autoCaptureDelay = 0;
}

function cleanupCloak(): void {
  bgPlateCanvas = null;
  workCanvas = null;
  edgeCanvas = null;
  bgCaptured = false;
  prevCaptureBg = false;
  autoCaptureDelay = 0;
}

export const cloakEffect: PlayCamEffectModule = {
  id: 'cloak',
  name: 'CLOAK',
  description: 'Real-time person segmentation invisibility & reveal cloak with shimmer distortion.',
  category: 'creative',
  group: 'additional',
  iconKey: 'cloak',
  requiredModels: ['pose'],
  renderingMethod: 'canvas2d',
  activationRequirements: 'Step back slightly for Pose segmentation; click Reset to recapture background plate.',
  designNote: 'Uses MediaPipe Pose segmentation masks to dissolve your silhouette into a captured background plate, shimmer field, or animated reveal sweep.',
  parameters: [
    {
      kind: 'select',
      key: 'mode',
      label: 'Cloak mode',
      defaultValue: 'dissolve',
      options: [
        { label: 'Invisible Dissolve', value: 'dissolve' },
        { label: 'Holo Reveal Sweep', value: 'sweep' },
        { label: 'Phantom Fade', value: 'phantom' },
      ],
    },
    { kind: 'range', key: 'strength', label: 'Cloak strength', min: 0.2, max: 1.0, step: 0.05, defaultValue: 0.88 },
    { kind: 'range', key: 'shimmer', label: 'Edge shimmer', min: 0, max: 1.6, step: 0.1, defaultValue: 1.0 },
    { kind: 'toggle', key: 'captureBg', label: 'Recapture background', defaultValue: false },
  ],
  lifecycle: {
    onActivate: resetPlate,
    onReset: resetPlate,
    onCleanup: cleanupCloak,
  },
  render(ctx, context) {
    const { videoElement, vision, projection, params, timeSeconds, deltaSeconds, canvasWidth: w, canvasHeight: h } = context;
    if (!videoElement || videoElement.readyState < 2) return;

    const mode = getStringParam(params, 'mode', 'dissolve');
    const strength = getNumberParam(params, 'strength', 0.88);
    const shimmer = getNumberParam(params, 'shimmer', 1.0);
    const captureToggle = getBooleanParam(params, 'captureBg', false);
    const triggerRecapture = captureToggle && !prevCaptureBg;
    prevCaptureBg = captureToggle;

    // Capture a clean background plate on first ready frame or once on toggle rising edge
    if (!bgCaptured || triggerRecapture) {
      autoCaptureDelay += deltaSeconds;
      if (triggerRecapture || autoCaptureDelay > 0.25) {
        bgPlateCanvas = ensureWork(bgPlateCanvas, w, h);
        const bctx = bgPlateCanvas.getContext('2d');
        if (bctx) {
          bctx.clearRect(0, 0, w, h);
          drawCoverMirrored(bctx, videoElement, videoElement.videoWidth, videoElement.videoHeight, projection);
          bgCaptured = true;
          autoCaptureDelay = 0;
        }
      }
    }

    const mask = vision?.segmentationMaskCanvas;
    if (!mask) {
      // Subtle scanning indicator while Pose segmentation warms up
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(241, 237, 228, 0.82)';
      const label = 'INITIALIZING PERSON SEGMENTATION…';
      ctx.fillText(label, w * 0.5 - ctx.measureText(label).width * 0.5, h - 48);
      return;
    }

    workCanvas = ensureWork(workCanvas, w, h);
    const wctx = workCanvas.getContext('2d');
    if (!wctx) return;

    wctx.clearRect(0, 0, w, h);

    // Build replacement layer inside the person silhouette
    wctx.save();
    wctx.globalCompositeOperation = 'source-over';
    drawMaskAligned(wctx, mask, projection);

    wctx.globalCompositeOperation = 'source-in';
    if (bgPlateCanvas && mode !== 'phantom') {
      // Fill silhouette with background plate so user dissolves cleanly into room
      wctx.drawImage(bgPlateCanvas, 0, 0, w, h);
      wctx.fillStyle = `rgba(23, 23, 21, ${0.28 * shimmer})`;
      wctx.fillRect(0, 0, w, h);
    } else {
      // Optical refraction shimmer fill
      const grad = wctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(216, 121, 77, 0.35)');
      grad.addColorStop(0.5, 'rgba(23, 23, 21, 0.85)');
      grad.addColorStop(1, 'rgba(198, 212, 123, 0.38)');
      wctx.fillStyle = grad;
      wctx.fillRect(0, 0, w, h);
    }

    // Add animated refraction scanlines inside the cloaked silhouette
    if (shimmer > 0.05) {
      wctx.fillStyle = `rgba(216, 121, 77, ${0.14 * shimmer})`;
      const stripeGap = 16;
      const drift = (timeSeconds * 42) % stripeGap;
      for (let y = -stripeGap + drift; y < h; y += stripeGap) {
        wctx.fillRect(0, y, w, 2);
      }
    }

    // Animated sweep mask reveal
    if (mode === 'sweep') {
      wctx.globalCompositeOperation = 'destination-in';
      const bandY = ((Math.sin(timeSeconds * 0.9) * 0.5 + 0.5) * h);
      const sg = wctx.createLinearGradient(0, Math.max(0, bandY - 220), 0, Math.min(h, bandY + 220));
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.35, 'rgba(255,255,255,1)');
      sg.addColorStop(0.65, 'rgba(255,255,255,1)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      wctx.fillStyle = sg;
      wctx.fillRect(0, 0, w, h);
    }
    wctx.restore();

    // Composite cloaked silhouette over live camera feed
    ctx.save();
    ctx.globalAlpha = strength;
    ctx.drawImage(workCanvas, 0, 0);
    ctx.restore();

    // Shimmering aura outline halo derived from the segmentation mask
    if (shimmer > 0.1) {
      edgeCanvas = ensureWork(edgeCanvas, w, h);
      const ectx = edgeCanvas.getContext('2d');
      if (ectx) {
        ectx.clearRect(0, 0, w, h);
        ectx.save();
        ectx.drawImage(workCanvas, 0, 0);
        ectx.globalCompositeOperation = 'source-in';
        ectx.fillStyle = `rgba(198, 212, 123, ${0.38 * shimmer})`;
        ectx.fillRect(0, 0, w, h);
        ectx.restore();

        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(edgeCanvas, Math.sin(timeSeconds * 7) * 3, 0);
        ctx.restore();
      }
    }
  },
};
