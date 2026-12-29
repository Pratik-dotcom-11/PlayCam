export type CameraStatus =
  | 'idle'
  | 'initializing'
  | 'active'
  | 'paused'
  | 'denied'
  | 'unavailable'
  | 'error';

export type CameraFacingMode = 'user' | 'environment';

export interface CameraDeviceInfo {
  readonly deviceId: string;
  readonly label: string;
  readonly kind: 'videoinput';
}

export interface CameraConstraintsConfig {
  readonly deviceId?: string;
  readonly facingMode: CameraFacingMode;
  readonly idealWidth: number;
  readonly idealHeight: number;
  readonly idealFrameRate: number;
  readonly mirrored: boolean;
}

export interface CameraCapabilitySnapshot {
  readonly isSecureContext: boolean;
  readonly hasMediaDevices: boolean;
  readonly hasGetUserMedia: boolean;
  readonly hasEnumerateDevices: boolean;
  readonly supported: boolean;
  readonly reason: string | null;
}

export interface CameraState {
  readonly status: CameraStatus;
  readonly activeDeviceId: string | null;
  readonly availableDevices: readonly CameraDeviceInfo[];
  readonly width: number;
  readonly height: number;
  readonly errorMessage: string | null;
}
