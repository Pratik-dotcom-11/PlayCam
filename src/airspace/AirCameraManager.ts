import { CameraService, probeCameraCapabilities } from '../camera/CameraService';
import type {
  CameraCapabilitySnapshot,
  CameraConstraintsConfig,
  CameraState,
} from '../core/types';
import type { AirCameraSnapshot } from './types';

export type AirCameraStateListener = (state: CameraState) => void;

/**
 * AirSpace camera lifecycle wrapper around PlayCam's CameraService.
 * Strictly handles permission gating, device switching, FPS pacing telemetry,
 * and deterministic hardware track cleanup on stop/exit.
 */
export class AirCameraManager {
  private readonly service = new CameraService();
  private videoElement: HTMLVideoElement | null = null;
  private fpsValue: number | null = null;
  private fpsTimerId: number | null = null;
  private lastVideoTime = -1;
  private frameCounter = 0;
  private lastWindowMs = 0;

  public getCapabilities(): CameraCapabilitySnapshot {
    return probeCameraCapabilities();
  }

  public getRawState(): CameraState {
    return this.service.getState();
  }

  public getSnapshot(): AirCameraSnapshot {
    const raw = this.service.getState();
    return {
      ready: raw.status === 'active' && Boolean(this.videoElement?.srcObject),
      width: raw.width,
      height: raw.height,
      fps: this.fpsValue,
      activeDeviceId: raw.activeDeviceId,
      availableDevices: raw.availableDevices,
    };
  }

  public subscribe(listener: AirCameraStateListener): () => void {
    return this.service.subscribe(listener);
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
    this.startFpsSampling();
    return stream;
  }

  public async switchDevice(deviceId: string): Promise<MediaStream> {
    return this.requestAndStart({ deviceId });
  }

  public async refreshDevices(): Promise<void> {
    await this.service.listVideoDevices().catch(() => []);
  }

  public stop(): void {
    this.stopFpsSampling();
    this.fpsValue = null;
    this.service.stop();
    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }
  }

  public dispose(): void {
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
      const elapsed = now - this.lastWindowMs;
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
