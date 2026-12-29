import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CameraConstraintsConfig, CameraState } from '../core/types';
import { CameraService, probeCameraCapabilities } from './CameraService';

export interface UseCameraResult {
  readonly state: CameraState;
  readonly capabilities: ReturnType<typeof probeCameraCapabilities>;
  readonly videoRef: React.RefObject<HTMLVideoElement | null>;
  readonly fps: number | null;
  readonly startCamera: (config?: Partial<CameraConstraintsConfig>) => Promise<void>;
  readonly stopCamera: () => void;
  readonly restartCamera: (config?: Partial<CameraConstraintsConfig>) => Promise<void>;
  readonly switchDevice: (deviceId: string, config?: Partial<CameraConstraintsConfig>) => Promise<void>;
  readonly applyResolution: (width: number, height: number) => Promise<void>;
  readonly refreshDevices: () => Promise<void>;
}

/**
 * Thin React hook bridging the UI to the decoupled CameraService.
 * Measures real rendered video frame rate while the stream is active.
 */
export function useCamera(): UseCameraResult {
  const serviceRef = useRef<CameraService | null>(null);
  if (!serviceRef.current) {
    serviceRef.current = new CameraService();
  }

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const capabilities = useMemo(() => probeCameraCapabilities(), []);
  const [state, setState] = useState<CameraState>(() => serviceRef.current!.getState());
  const [fps, setFps] = useState<number | null>(null);

  useEffect(() => {
    const service = serviceRef.current!;
    const unsubscribe = service.subscribe(setState);

    const handleDeviceChange = () => {
      service.listVideoDevices().catch(() => {
        // Ignore silent refresh failures while permission is ungranted
      });
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      unsubscribe();
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      service.dispose();
    };
  }, []);

  // Measure actual delivered video frame rate with minimal CPU overhead
  useEffect(() => {
    if (state.status !== 'active') {
      setFps(null);
      return;
    }

    const video = videoRef.current as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (callback: () => void) => number;
          cancelVideoFrameCallback?: (handle: number) => void;
        })
      | null;
    if (!video) return;

    let cancelled = false;
    let frames = 0;
    let windowStart = performance.now();
    let vfcHandle = 0;
    let rafHandle = 0;

    const flush = (now: number) => {
      const elapsed = now - windowStart;
      if (elapsed >= 800) {
        setFps(Math.round((frames * 1000) / elapsed));
        frames = 0;
        windowStart = now;
      }
    };

    if (typeof video.requestVideoFrameCallback === 'function') {
      const onFrame = () => {
        if (cancelled) return;
        frames += 1;
        flush(performance.now());
        if (!cancelled) {
          vfcHandle = video.requestVideoFrameCallback!(onFrame);
        }
      };
      vfcHandle = video.requestVideoFrameCallback(onFrame);
      return () => {
        cancelled = true;
        video.cancelVideoFrameCallback?.(vfcHandle);
      };
    }

    let lastTime = video.currentTime;
    const measureRaf = (now: number) => {
      if (cancelled) return;
      if (video.currentTime !== lastTime) {
        frames += 1;
        lastTime = video.currentTime;
      }
      flush(now);
      if (!cancelled) {
        rafHandle = requestAnimationFrame(measureRaf);
      }
    };

    rafHandle = requestAnimationFrame(measureRaf);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafHandle);
    };
  }, [state.status]);

  const attachStream = useCallback((stream: MediaStream | null) => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    if (stream) {
      video.play().catch(() => {
        // Autoplay might be blocked until user interaction; stream remains attached
      });
    }
  }, []);

  const startCamera = useCallback(
    async (config?: Partial<CameraConstraintsConfig>) => {
      try {
        const stream = await serviceRef.current!.start(config);
        attachStream(stream);
      } catch {
        attachStream(null);
      }
    },
    [attachStream],
  );

  const stopCamera = useCallback(() => {
    serviceRef.current!.stop();
    attachStream(null);
    setFps(null);
  }, [attachStream]);

  const restartCamera = useCallback(
    async (config?: Partial<CameraConstraintsConfig>) => {
      serviceRef.current!.stop();
      attachStream(null);
      setFps(null);
      try {
        const stream = await serviceRef.current!.start(config);
        attachStream(stream);
      } catch {
        attachStream(null);
      }
    },
    [attachStream],
  );

  const switchDevice = useCallback(
    async (deviceId: string, config?: Partial<CameraConstraintsConfig>) => {
      try {
        const stream = await serviceRef.current!.start({ ...config, deviceId });
        attachStream(stream);
      } catch {
        attachStream(null);
      }
    },
    [attachStream],
  );

  const applyResolution = useCallback(
    async (width: number, height: number) => {
      try {
        await serviceRef.current!.applyResolution(width, height);
        attachStream(serviceRef.current!.getStream());
      } catch {
        attachStream(serviceRef.current!.getStream());
      }
    },
    [attachStream],
  );

  const refreshDevices = useCallback(async () => {
    try {
      await serviceRef.current!.listVideoDevices();
    } catch {
      // Ignore ungranted enumeration errors
    }
  }, []);

  return {
    state,
    capabilities,
    videoRef,
    fps,
    startCamera,
    stopCamera,
    restartCamera,
    switchDevice,
    applyResolution,
    refreshDevices,
  };
}
