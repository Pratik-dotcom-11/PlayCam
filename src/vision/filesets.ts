import { FilesetResolver } from '@mediapipe/tasks-vision';
import { VisionError } from '../core/errors/AppError';
import { MEDIAPIPE_WASM_URL } from './config';

type VisionFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;

let cachedFilesetPromise: Promise<VisionFileset> | null = null;

/**
 * Shared singleton WASM fileset loader so Hand, Face, and Pose trackers
 * initialize the MediaPipe runtime only once per session.
 */
export function getVisionFileset(): Promise<VisionFileset> {
  if (!cachedFilesetPromise) {
    cachedFilesetPromise = FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL).catch((err) => {
      cachedFilesetPromise = null;
      throw new VisionError(
        'WASM_LOAD_FAILED',
        'Could not load the MediaPipe Vision WASM runtime. Check your internet connection and retry.',
        true,
        err,
      );
    });
  }
  return cachedFilesetPromise;
}
