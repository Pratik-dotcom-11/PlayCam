import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  buildCaptureFilename,
  captureScreenshotBlob,
  detectSupportedVideoFormat,
  drawCompositeFrame,
  triggerBlobDownload,
} from './CaptureService';

export const MAX_RECORDING_SECONDS = 30;

export interface CaptureStatusMessage {
  readonly kind: 'success' | 'error' | 'info';
  readonly text: string;
}

export interface UseCaptureOptions {
  readonly videoRef: RefObject<HTMLVideoElement | null>;
  readonly overlayCanvasRef: RefObject<HTMLCanvasElement | null>;
  readonly mirrored: boolean;
  readonly brightness: number;
  readonly activeEffectId: string;
  readonly cameraActive: boolean;
}

export interface UseCaptureResult {
  readonly isRecording: boolean;
  readonly recordingSeconds: number;
  readonly maxRecordingSeconds: number;
  readonly recordingSupported: boolean;
  readonly formatLabel: string | null;
  readonly statusMessage: CaptureStatusMessage | null;
  readonly takeScreenshot: () => Promise<void>;
  readonly toggleRecording: () => void;
  readonly stopRecording: () => void;
  readonly clearMessage: () => void;
}

export function useCapture({
  videoRef,
  overlayCanvasRef,
  mirrored,
  brightness,
  activeEffectId,
  cameraActive,
}: UseCaptureOptions): UseCaptureResult {
  const supportedFormat = useMemo(() => detectSupportedVideoFormat(), []);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [statusMessage, setStatusMessage] = useState<CaptureStatusMessage | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const rafRef = useRef<number>(0);
  const timerRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const messageTimerRef = useRef<number>(0);
  const latestOptionsRef = useRef({ mirrored, brightness, activeEffectId });
  latestOptionsRef.current = { mirrored, brightness, activeEffectId };

  const flashMessage = useCallback((msg: CaptureStatusMessage, durationMs = 3600) => {
    setStatusMessage(msg);
    window.clearTimeout(messageTimerRef.current);
    messageTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
    }, durationMs);
  }, []);

  const clearMessage = useCallback(() => {
    window.clearTimeout(messageTimerRef.current);
    setStatusMessage(null);
  }, []);

  const stopRecording = useCallback(() => {
    window.cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);

    const recorder = recorderRef.current;
    const activeStream = streamRef.current;
    recorderRef.current = null;
    streamRef.current = null;

    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        if (activeStream) {
          for (const track of activeStream.getTracks()) {
            track.stop();
          }
        }
      }
    } else if (activeStream) {
      for (const track of activeStream.getTracks()) {
        track.stop();
      }
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  // Automatically end recording if camera stops or user exits Studio
  useEffect(() => {
    if (!cameraActive && isRecording) {
      stopRecording();
    }
  }, [cameraActive, isRecording, stopRecording]);

  useEffect(() => {
    return () => {
      stopRecording();
      window.clearTimeout(messageTimerRef.current);
    };
  }, [stopRecording]);

  const takeScreenshot = useCallback(async () => {
    const video = videoRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!cameraActive || !video || !overlayCanvas) {
      flashMessage({ kind: 'error', text: 'Start the camera before capturing a screenshot.' });
      return;
    }

    try {
      const opts = latestOptionsRef.current;
      const blob = await captureScreenshotBlob({
        video,
        overlayCanvas,
        mirrored: opts.mirrored,
        brightness: opts.brightness,
      });
      const filename = buildCaptureFilename(opts.activeEffectId, 'png');
      triggerBlobDownload(blob, filename);
      flashMessage({ kind: 'success', text: `Saved ${filename} locally.` });
    } catch (error) {
      flashMessage({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Screenshot export failed.',
      });
    }
  }, [cameraActive, videoRef, overlayCanvasRef, flashMessage]);

  const startRecording = useCallback(() => {
    const video = videoRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!cameraActive || !video || !overlayCanvas) {
      flashMessage({ kind: 'error', text: 'Start the camera before recording.' });
      return;
    }
    if (!supportedFormat) {
      flashMessage({
        kind: 'error',
        text: 'Video recording is not supported by this browser.',
      });
      return;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      return;
    }

    const width = Math.max(2, overlayCanvas.width || video.videoWidth || 1280);
    const height = Math.max(2, overlayCanvas.height || video.videoHeight || 720);
    const recCanvas = document.createElement('canvas');
    recCanvas.width = width;
    recCanvas.height = height;
    const recCtx = recCanvas.getContext('2d');
    if (!recCtx || typeof recCanvas.captureStream !== 'function') {
      flashMessage({
        kind: 'error',
        text: 'Canvas video capture is unavailable in this browser.',
      });
      return;
    }

    const drawLoop = () => {
      const opts = latestOptionsRef.current;
      drawCompositeFrame(recCtx, width, height, {
        video,
        overlayCanvas,
        mirrored: opts.mirrored,
        brightness: opts.brightness,
      });
      rafRef.current = window.requestAnimationFrame(drawLoop);
    };
    drawLoop();

    try {
      const stream = recCanvas.captureStream(30);
      streamRef.current = stream;
      chunksRef.current = [];
      const effectIdAtStart = latestOptionsRef.current.activeEffectId;
      const recorder = new MediaRecorder(stream, {
        mimeType: supportedFormat.mimeType,
        videoBitsPerSecond: 3_500_000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        stopRecording();
        flashMessage({ kind: 'error', text: 'Video recording encountered an error.' });
      };

      recorder.onstop = () => {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        if (chunksRef.current.length === 0) {
          flashMessage({ kind: 'error', text: 'No video frames were captured.' });
          return;
        }
        const blob = new Blob(chunksRef.current, { type: supportedFormat.mimeType });
        chunksRef.current = [];
        const filename = buildCaptureFilename(effectIdAtStart, supportedFormat.extension);
        triggerBlobDownload(blob, filename);
        flashMessage({ kind: 'success', text: `Saved ${filename} locally.` }, 4200);
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      flashMessage({
        kind: 'info',
        text: `Recording (${supportedFormat.extension.toUpperCase()}, max ${MAX_RECORDING_SECONDS}s)…`,
      });

      const startMs = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startMs) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_RECORDING_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch (error) {
      stopRecording();
      flashMessage({
        kind: 'error',
        text: error instanceof Error ? error.message : 'Could not start video recording.',
      });
    }
  }, [cameraActive, videoRef, overlayCanvasRef, supportedFormat, flashMessage, stopRecording]);

  const toggleRecording = useCallback(() => {
    if (isRecording) stopRecording();
    else startRecording();
  }, [isRecording, startRecording, stopRecording]);

  return {
    isRecording,
    recordingSeconds,
    maxRecordingSeconds: MAX_RECORDING_SECONDS,
    recordingSupported: supportedFormat !== null,
    formatLabel: supportedFormat ? supportedFormat.extension.toUpperCase() : null,
    statusMessage,
    takeScreenshot,
    toggleRecording,
    stopRecording,
    clearMessage,
  };
}
