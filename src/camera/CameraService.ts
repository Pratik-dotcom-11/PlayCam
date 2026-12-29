import { CameraError } from '../core/errors/AppError';
import type {
  CameraCapabilitySnapshot,
  CameraConstraintsConfig,
  CameraDeviceInfo,
  CameraState,
} from '../core/types';

export const DEFAULT_CAMERA_CONSTRAINTS: CameraConstraintsConfig = {
  facingMode: 'user',
  idealWidth: 1280,
  idealHeight: 720,
  idealFrameRate: 30,
  mirrored: true,
};

/**
 * Inspects browser support for webcam acquisition without prompting the user.
 */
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

/**
 * Decoupled camera service contract.
 * Live stream acquisition and device switching will be implemented in Phase 2.
 */
export class CameraService {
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
      return devices
        .filter((device): device is MediaDeviceInfo => device.kind === 'videoinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Camera ${index + 1}`,
          kind: 'videoinput' as const,
        }));
    } catch (error) {
      throw new CameraError(
        'ENUMERATE_FAILED',
        'Unable to inspect connected video input devices.',
        true,
        error,
      );
    }
  }

  public async start(_config: Partial<CameraConstraintsConfig> = {}): Promise<MediaStream> {
    throw new CameraError(
      'PHASE_NOT_IMPLEMENTED',
      'Live camera acquisition is scheduled for Phase 2.',
      true,
    );
  }

  public stop(): void {
    this.state = {
      ...this.state,
      status: 'idle',
      width: 0,
      height: 0,
      errorMessage: null,
    };
  }
}
