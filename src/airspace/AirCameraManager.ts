import { CameraService, probeCameraCapabilities } from '../camera/CameraService';
import type {
  CameraCapabilitySnapshot,
  CameraConstraintsConfig,
  CameraState,
} from '../core/types';
import type { AirCameraSnapshot } from './types';

export type AirCameraStateListener = (state: CameraState) => void;
export type AirCameraDisconnectListener = (reason: string) => void;

/**
 * AirSpace camera lifecycle wrapper around PlayCam's CameraService.
 * Handles permission gating, devicechange hot-plugging, stream disconnect detection,
 * resolution changes, FPS telemetry, and deterministic track cleanup.
 */
export class AirCameraManager {
  private readonly service = new CameraService();
  private videoElement: HTMLVideoElement | null = null;
  private fpsValue: number | null = null;
  private fpsTimerId: number | null = null;
  private lastVideoTime = -1;
  private frameCounter = 0;
  private lastWindowMs = 0;
  private disconnectListeners = new Set<AirCameraDisconnectListener>();
  private deviceChangeBound: (() => void) | null = null;
  private hadActiveStream = false;

  constructor() {
    this.service.subscribe((next) => {
      // Detect unexpected external camera disconnection (hardware unplugged / OS revoked)
      if (this.hadActiveStream && next.status === 'idle') {
        this.hadActiveStream = false;
        this.fpsValue = null;
        this.stopFpsSampling();
        for (const cb of this.disconnectListeners) {
          cb('Camera stream ended or device was disconnected.');
        }
      }
      if (next.status === 'active') {
        this.hadActiveStream = true;
      }
    });

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.addEventListener) {
      this.deviceChangeBound = () => {
        void this.refreshDevices();
      };
      navigator.mediaDevices.addEventListener('devicechange', this.deviceChangeBound);
    }
  }

  public getCapabilities(): CameraCapabilitySnapshot {
    return probeCameraCapabilities();
  }

  public getRawState(): CameraState {
    return this.service.getState();
  }

  public getSnapshot(): AirCameraSnapshot {
    const raw = this.service.getState();
    return {
      status: raw.status,
      ready: raw.status === 'active' && Boolean(this.videoElement?.srcObject),
      width: raw.width,
      height: raw.height,
      fps: this.fpsValue,
      activeDeviceId: raw.activeDeviceId,
      availableDevices: raw.availableDevices,
      errorMessage: raw.errorMessage,
    };
  }

  public subscribe(listener: AirCameraStateListener): () => void {
    return this.service.subscribe(listener);
  }

  public onUnexpectedDisconnect(listener: AirCameraDisconnectListener): () => void {
    this.disconnectListeners.add(listener);
    return () => {
      this.disconnectListeners.delete(listener);
    };
  }

  public attachVideoElement(video: HTMLVideoElement | null): void {
    this.videoElement = video;
    const stream = this.service.getStream();
    if (video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      video.play().catch(() => {
        // Ignore transient play rejections during element remounts
      });
    }
  }

  public getVideoElement(): HTMLVideoElement | null {
    return this.videoElement;
  }

  public async requestAndStart(config: Partial<CameraConstraintsConfig> = {}): Promise<MediaStream> {
    this.hadActiveStream = false;
    const stream = await this.service.start({
      idealWidth: 1280,
      idealHeight: 720,
      idealFrameRate: 30,
      ...config,
    });

    if (this.videoElement) {
      this.videoElement.srcObject = stream;
      await this.videoElement.play().catch(() => {
        // Stream remains attached even if autoplay promise rejects
      });
    }
    this.hadActiveStream = true;
    this.startFpsSampling();
    return stream;
  }

  public async switchDevice(deviceId: string): Promise<MediaStream> {
    return this.requestAndStart({ deviceId });
  }

  public async applyResolution(width: number, height: number): Promise<void> {
    await this.service.applyResolution(width, height);
    const stream = this.service.getStream();
    if (this.videoElement && stream && this.videoElement.srcObject !== stream) {
      this.videoElement.srcObject = stream;
    }
  }

  public async refreshDevices(): Promise<void> {
    await this.service.listVideoDevices().catch(() => []);
  }

  public stop(): void {
    this.hadActiveStream = false;
    this.stopFpsSampling();
    this.fpsValue = null;
    this.service.stop();
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  public dispose(): void {
    this.hadActiveStream = false;
    if (
      this.deviceChangeBound &&
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices?.removeEventListener
    ) {
      navigator.mediaDevices.removeEventListener('devicechange', this.deviceChangeBound);
      this.deviceChangeBound = null;
    }
    this.disconnectListeners.clear();
    this.stopFpsSampling();
    this.fpsValue = null;
    if (this.videoElement) {
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }
    this.service.dispose();
  }

  private startFpsSampling(): void {
    this.stopFpsSampling();
    this.lastWindowMs = performance.now();
    this.frameCounter = 0;
    this.lastVideoTime = -1;

    this.fpsTimerId = window.setInterval(() => {
      const video = this.videoElement;
      if (!video || this.service.getState().status !== 'active') {
        this.fpsValue = null;
        return;
      }
      const now = performance.now();
      const elapsed = now - windowStartFallback(this.lastWindowMs, now);
      if (elapsed >= 750) {
        this.fpsValue = Math.round((this.frameCounter * 1000) / elapsed);
        this.frameCounter = 0;
        this.lastWindowMs = now;
      }
    }, 250);
  }

  public notifyVideoTick(): void {
    const video = this.videoElement;
    if (!video) return;
    if (video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      this.frameCounter += 1;
    }
  }

  private stopFpsSampling(): void {
    if (this.fpsTimerId !== null) {
      window.clearInterval(this.fpsTimerId);
      this.fpsTimerId = null;
    }
  }
}

function windowStartFallback(start: number, now: number): number {
  return start > 0 && start <= now ? start : now;
}
