/**
 * Pure browser-local composite capture & MediaRecorder service.
 * Never uploads footage; all screenshots and video blobs are saved directly to disk.
 */

export interface CompositeSource {
  readonly video: HTMLVideoElement;
  readonly overlayCanvas: HTMLCanvasElement;
  readonly mirrored: boolean;
  readonly brightness: number; // 0.5 .. 1.6 (1 = normal)
}

export interface SupportedVideoFormat {
  readonly mimeType: string;
  readonly extension: 'webm' | 'mp4';
}

const PREFERRED_FORMATS: readonly SupportedVideoFormat[] = [
  { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
  { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
  { mimeType: 'video/webm', extension: 'webm' },
  { mimeType: 'video/mp4', extension: 'mp4' },
];

export function detectSupportedVideoFormat(): SupportedVideoFormat | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }
  for (const fmt of PREFERRED_FORMATS) {
    try {
      if (MediaRecorder.isTypeSupported(fmt.mimeType)) {
        return fmt;
      }
    } catch {
      // Ignore individual MIME probe errors
    }
  }
  return null;
}

/**
 * Draws the live <video> with object-fit: cover + mirror + brightness,
 * then composites the live effect overlay canvas cleanly on top.
 */
export function drawCompositeFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  source: CompositeSource,
): void {
  const { video, overlayCanvas, mirrored, brightness } = source;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#04060B';
  ctx.fillRect(0, 0, width, height);

  if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const scale = Math.max(width / video.videoWidth, height / video.videoHeight);
    const drawW = video.videoWidth * scale;
    const drawH = video.videoHeight * scale;
    const offsetX = (width - drawW) * 0.5;
    const offsetY = (height - drawH) * 0.5;

    ctx.save();
    ctx.filter = Math.abs(brightness - 1) > 0.01 ? `brightness(${brightness})` : 'none';
    if (mirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
      const mx = width - (offsetX + drawW);
      ctx.drawImage(video, mx, offsetY, drawW, drawH);
    } else {
      ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
    }
    ctx.restore();
  }

  if (overlayCanvas.width > 0 && overlayCanvas.height > 0) {
    ctx.drawImage(overlayCanvas, 0, 0, width, height);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function buildCaptureFilename(effectId: string, extension: string): string {
  const cleanEffect = effectId.replace(/[^a-z0-9-_]/gi, '-').toLowerCase() || 'studio';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `playcam-${cleanEffect}-${stamp}.${extension}`;
}

export async function captureScreenshotBlob(source: CompositeSource): Promise<Blob> {
  const width = Math.max(1, source.overlayCanvas.width || source.video.videoWidth || 1280);
  const height = Math.max(1, source.overlayCanvas.height || source.video.videoHeight || 720);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image export canvas.');
  }

  drawCompositeFrame(ctx, width, height, source);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode screenshot image.'));
    }, 'image/png');
  });
}
