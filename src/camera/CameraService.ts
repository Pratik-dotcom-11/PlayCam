import { CameraError } from '../core/errors/AppError';
import type {
  CameraCapabilitySnapshot,
  CameraConstraintsConfig,
  CameraDeviceInfo,
  CameraState,
  CameraStatus,
} from '../core/types';

export const DEFAULT_CAMERA_CONSTRAINTS: CameraConstraintsConfig = {
  facingMode: 'user',
  idealWidth: 1280,
  idealHeight: 720,
  idealFrameRate: 30,
  mirrored: true,
};

export function probeCameraCapabilities(): CameraCapabilitySnapshot {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isSecureContext: false,
      hasMediaDevices: false,
      hasGetUserMedia: false,
      hasEnumerateDevices: false,
      supported: false,
      reason: 'Camera APIs require a browser environment.',
    };
  }

  const isSecureContext = window.isSecureContext;
  const hasMediaDevices = Boolean(navigator.mediaDevices);
  const hasGetUserMedia = typeof navigator.mediaDevices?.getUserMedia === 'function';
  const hasEnumerateDevices = typeof navigator.mediaDevices?.enumerateDevices === 'function';

  if (!isSecureContext) {
    return {
      isSecureContext,
      hasMediaDevices,
      hasGetUserMedia,
      hasEnumerateDevices,
      supported: false,
      reason: 'Webcam access requires HTTPS or localhost.',
    };
  }

  if (!hasMediaDevices || !hasGetUserMedia) {
    return {
      isSecureContext,
      hasMediaDevices,
      hasGetUserMedia,
      hasEnumerateDevices,
      supported: false,
      reason: 'This browser does not expose MediaDevices.getUserMedia.',
    };
  }

  return {
    isSecureContext,
    hasMediaDevices,
    hasGetUserMedia,
    hasEnumerateDevices,
    supported: true,
    reason: null,
  };
}

function mapMediaError(error: unknown): { status: CameraStatus; error: CameraError } {
  const domError = error instanceof DOMException ? error : null;
  const name = domError?.name ?? (error instanceof Error ? error.name : '');

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return {
        status: 'denied',
        error: new CameraError(
          'PERMISSION_DENIED',
          'Camera permission was denied. Allow camera access in your browser site settings and try again.',
          true,
          error,
        ),
      };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return {
        status: 'unavailable',
        error: new CameraError(
          'DEVICE_NOT_FOUND',
          'No camera device was detected. Connect a webcam and retry.',
          true,
          error,
        ),
      };
    case 'NotReadableError':
    case 'TrackStartError':
      return {
        status: 'error',
        error: new CameraError(
          'DEVICE_BUSY',
          'This camera is already in use by another application or tab.',
          true,
          error,
        ),
      };
    case 'OverconstrainedError':
      return {
        status: 'error',
        error: new CameraError(
          'OVERCONSTRAINED',
          'The requested resolution or camera device is not supported by your hardware.',
          true,
          error,
        ),
      };
    default:
      return {
        status: 'error',
        error: new CameraError(
          'START_FAILED',
          error instanceof Error ? error.message : 'Unable to start the camera stream.',
          true,
          error,
        ),
      };
  }
}

export type CameraStateListener = (state: CameraState) => void;

/**
 * Decoupled WebRTC camera lifecycle controller.
 * Independent of React, Three.js, and computer vision pipelines.
 */
export class CameraService {
  private stream: MediaStream | null = null;
  private startSeq = 0;
  private disposed = false;
  private listeners = new Set<CameraStateListener>();
  private state: CameraState = {
    status: 'idle',
    activeDeviceId: null,
    availableDevices: [],
    width: 0,
    height: 0,
    errorMessage: null,
  };

  public getState(): CameraState {
    return this.state;
  }

  public getStream(): MediaStream | null {
    return this.stream;
  }

  public subscribe(listener: CameraStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitState(patch: Partial<CameraState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public getCapabilities(): CameraCapabilitySnapshot {
    return probeCameraCapabilities();
  }

  public async listVideoDevices(): Promise<CameraDeviceInfo[]> {
    const capabilities = probeCameraCapabilities();
    if (!capabilities.supported || !capabilities.hasEnumerateDevices) {
      return [];
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = devices
        .filter((device): device is MediaDeviceInfo => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
          kind: 'videoinput' as const,
        }));
      this.emitState({ availableDevices: videoInputs });
      return videoInputs;
    } catch (error) {
      throw new CameraError(
        'ENUMERATE_FAILED',
        'Unable to inspect connected video input devices.',
        true,
        error,
      );
    }
  }

  public async start(config: Partial<CameraConstraintsConfig> = {}): Promise<MediaStream> {
    const capabilities = probeCameraCapabilities();
    if (!capabilities.supported) {
      const message = capabilities.reason ?? 'Camera APIs are unavailable in this browser.';
      this.emitState({ status: 'unavailable', errorMessage: message });
      throw new CameraError('UNSUPPORTED', message, false);
    }

    const reqId = ++this.startSeq;
    const merged: CameraConstraintsConfig = { ...DEFAULT_CAMERA_CONSTRAINTS, ...config };
    this.stopTracksOnly();
    this.emitState({ status: 'initializing', errorMessage: null });

    const videoConstraints: MediaTrackConstraints = {
      width: { ideal: merged.idealWidth },
      height: { ideal: merged.idealHeight },
      frameRate: { ideal: merged.idealFrameRate },
      ...(merged.deviceId
        ? { deviceId: { exact: merged.deviceId } }
        : { facingMode: { ideal: merged.facingMode } }),
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      if (this.disposed || reqId !== this.startSeq) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return stream;
      }

      this.stream = stream;
      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings();

      const devices = await this.listVideoDevices().catch(() => this.state.availableDevices);
      if (this.disposed || reqId !== this.startSeq) {
        if (this.stream === stream) {
          this.stopTracksOnly();
        } else {
          for (const t of stream.getTracks()) {
            t.stop();
          }
        }
        return stream;
      }

      this.emitState({
        status: 'active',
        activeDeviceId: settings?.deviceId ?? merged.deviceId ?? null,
        availableDevices: devices,
        width: settings?.width ?? 0,
        height: settings?.height ?? 0,
        errorMessage: null,
      });

      if (track) {
        track.addEventListener('ended', () => {
          if (this.stream === stream) {
            this.stop();
          }
        });
      }

      return stream;
    } catch (err) {
      if (this.disposed || reqId !== this.startSeq) {
        throw mapMediaError(err).error;
      }
      // If a specific deviceId caused OverconstrainedError, retry with default camera
      if (merged.deviceId && err instanceof DOMException && err.name === 'OverconstrainedError') {
        return this.start({ ...merged, deviceId: undefined });
      }
      const mapped = mapMediaError(err);
      this.emitState({ status: mapped.status, errorMessage: mapped.error.message });
      throw mapped.error;
    }
  }

  public async applyResolution(width: number, height: number): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return;

    try {
      await track.applyConstraints({
        width: { ideal: width },
        height: { ideal: height },
      });
      const settings = track.getSettings();
      this.emitState({
        width: settings.width ?? width,
        height: settings.height ?? height,
        errorMessage: null,
      });
    } catch {
      // Fallback: gracefully re-acquire with new resolution if driver rejects applyConstraints
      await this.start({
        deviceId: this.state.activeDeviceId ?? undefined,
        idealWidth: width,
        idealHeight: height,
      });
    }
  }

  private stopTracksOnly(): void {
    if (!this.stream) return;
    for (const track of this.stream.getTracks()) {
      track.stop();
    }
    this.stream = null;
  }

  public stop(): void {
    this.startSeq += 1;
    this.stopTracksOnly();
    this.emitState({
      status: 'idle',
      width: 0,
      height: 0,
      errorMessage: null,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.startSeq += 1;
    this.stopTracksOnly();
    this.listeners.clear();
  }
}
