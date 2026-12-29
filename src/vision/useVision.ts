import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type {
  EffectParameterValue,
  GestureFrameSnapshot,
  VisionFrame,
  VisionStatusSnapshot,
  VisionTaskKind,
} from '../core/types';
import { EffectRenderer, type EffectManager } from '../effects';
import { GestureEngine } from '../gestures';
import { renderVisionOverlay } from './overlayRenderer';
import { VisionEngine } from './VisionEngine';

export interface UseVisionOptions {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  readonly cameraActive: boolean;
  readonly activeTasks: readonly VisionTaskKind[];
  readonly mirrored: boolean;
  readonly showGrid: boolean;
  readonly effectParams: Readonly<Record<string, EffectParameterValue>>;
  readonly effectManager?: EffectManager | null;
  readonly gestureEngine?: GestureEngine | null;
  readonly gesturesEnabled?: boolean;
  readonly confidenceThreshold?: number;
  readonly smoothingAlpha?: number;
}

export interface UseVisionResult {
  readonly status: VisionStatusSnapshot;
  readonly gestureSnapshot: GestureFrameSnapshot | null;
  readonly latestFrameRef: RefObject<VisionFrame | null>;
  readonly retryLoad: () => void;
}

const INITIAL_STATUS: VisionStatusSnapshot = {
  modelStates: { hand: 'idle', face: 'idle', pose: 'idle' },
  delegateUsed: null,
  handsDetected: 0,
  facesDetected: 0,
  posesDetected: 0,
  headOrientation: null,
  inferenceMs: null,
  trackingLost: false,
  errorMessage: null,
};

export function useVision({
  videoRef,
  overlayCanvasRef,
  cameraActive,
  activeTasks,
  mirrored,
  showGrid,
  effectParams,
  effectManager = null,
  gestureEngine = null,
  gesturesEnabled = true,
  confidenceThreshold,
  smoothingAlpha,
}: UseVisionOptions): UseVisionResult {
  const engineRef = useRef<VisionEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new VisionEngine();
  }
  const rendererRef = useRef<EffectRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new EffectRenderer();
  }

  const latestFrameRef = useRef<VisionFrame | null>(null);
  const optionsRef = useRef({
    activeTasks,
    mirrored,
    showGrid,
    effectParams,
    effectManager,
    gestureEngine,
    gesturesEnabled,
  });
  optionsRef.current = {
    activeTasks,
    mirrored,
    showGrid,
    effectParams,
    effectManager,
    gestureEngine,
    gesturesEnabled,
  };

  const [status, setStatus] = useState<VisionStatusSnapshot>(INITIAL_STATUS);
  const [gestureSnapshot, setGestureSnapshot] = useState<GestureFrameSnapshot | null>(null);
  const [loadNonce, setLoadNonce] = useState(0);

  const retryLoad = useCallback(() => {
    setLoadNonce((n) => n + 1);
  }, []);

  // Dispose MediaPipe WASM models cleanly on unmount
  useEffect(() => {
    const engine = engineRef.current!;
    return () => {
      engine.dispose();
    };
  }, []);

  // Update smoothing alpha live when changed
  useEffect(() => {
    if (typeof smoothingAlpha === 'number') {
      engineRef.current?.setSmoothing(smoothingAlpha);
    }
  }, [smoothingAlpha]);

  // Update confidence threshold live when changed and persist for future lazy-loaded models
  useEffect(() => {
    if (typeof confidenceThreshold !== 'number') return;
    const engine = engineRef.current;
    if (!engine) return;
    engine.setDefaultConfidence(confidenceThreshold);
    for (const task of activeTasks) {
      void engine.setConfidenceThreshold(task, confidenceThreshold);
    }
  }, [confidenceThreshold, activeTasks]);

  // Lazily load only the requested MediaPipe task model(s)
  const taskKey = activeTasks.slice().sort().join(',');
  useEffect(() => {
    if (!cameraActive || activeTasks.length === 0) return;

    const engine = engineRef.current!;
    let cancelled = false;

    const loadAll = async () => {
      for (const task of activeTasks) {
        if (cancelled) return;
        setStatus(engine.getStatus(latestFrameRef.current));
        try {
          await engine.ensureTaskLoaded(task);
        } catch {
          // Error is recorded in engine status snapshot
        }
        if (!cancelled) {
          setStatus(engine.getStatus(latestFrameRef.current));
        }
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive, taskKey, loadNonce]);

  // Inference & overlay rendering loop using requestVideoFrameCallback with rAF fallback
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!cameraActive) {
      latestFrameRef.current = null;
      engineRef.current?.resetVideoClock();
      rendererRef.current?.resetClock();
      optionsRef.current.gestureEngine?.reset();
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      setStatus(engineRef.current!.getStatus(null));
      setGestureSnapshot(null);
      return;
    }

    const video = videoRef.current as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (cb: () => void) => number;
          cancelVideoFrameCallback?: (h: number) => void;
        })
      | null;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const engine = engineRef.current!;
    const renderer = rendererRef.current!;
    let cancelled = false;
    let rafId = 0;
    let vfcId = 0;
    let lastStatusPush = 0;

    const syncCanvasSize = () => {
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.round(rect.width));
      const targetH = Math.max(1, Math.round(rect.height));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        optionsRef.current.effectManager?.resize(targetW, targetH);
      }
      return { width: targetW, height: targetH };
    };

    const runStep = () => {
      if (cancelled) return;
      const { width, height } = syncCanvasSize();
      const opts = optionsRef.current;
      const nowMs = performance.now();

      const frame = engine.processFrame(video, opts.activeTasks, nowMs);
      if (frame) {
        latestFrameRef.current = frame;
      }

      const gestures =
        opts.gesturesEnabled && opts.gestureEngine
          ? opts.gestureEngine.process(latestFrameRef.current, nowMs)
          : null;

      if (opts.effectManager) {
        renderer.renderFrame({
          ctx,
          canvasWidth: width,
          canvasHeight: height,
          manager: opts.effectManager,
          videoElement: video,
          vision: latestFrameRef.current,
          gestures,
          mirrored: opts.mirrored,
          nowMs,
        });
      } else {
        renderVisionOverlay(ctx, width, height, latestFrameRef.current, {
          mirrored: opts.mirrored,
          showHands: opts.activeTasks.includes('hand'),
          showFace: opts.activeTasks.includes('face'),
          showPose: opts.activeTasks.includes('pose'),
          showGrid: opts.showGrid,
          effectParams: opts.effectParams,
        });
      }

      if (nowMs - lastStatusPush >= 160) {
        lastStatusPush = nowMs;
        setStatus(engine.getStatus(opts.activeTasks.length > 0 ? latestFrameRef.current : null));
        setGestureSnapshot(gestures);
      }
    };

    if (typeof video.requestVideoFrameCallback === 'function') {
      const onVideoFrame = () => {
        if (cancelled) return;
        runStep();
        if (!cancelled) {
          vfcId = video.requestVideoFrameCallback!(onVideoFrame);
        }
      };
      vfcId = video.requestVideoFrameCallback(onVideoFrame);
      return () => {
        cancelled = true;
        video.cancelVideoFrameCallback?.(vfcId);
      };
    }

    const onRaf = () => {
      if (cancelled) return;
      runStep();
      if (!cancelled) {
        rafId = requestAnimationFrame(onRaf);
      }
    };
    rafId = requestAnimationFrame(onRaf);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [cameraActive, videoRef, overlayCanvasRef]);

  return { status, gestureSnapshot, latestFrameRef, retryLoad };
}
