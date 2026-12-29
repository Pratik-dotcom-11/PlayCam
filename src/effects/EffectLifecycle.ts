import type { PlayCamEffectModule } from './types';

/**
 * Safely executes effect lifecycle transitions so a fault in one module
 * cannot disrupt camera playback or sibling studio controls.
 */
export class EffectLifecycle {
  private readonly initialized = new Set<string>();

  public initIfNeeded(effect: PlayCamEffectModule): void {
    if (this.initialized.has(effect.id)) return;
    try {
      effect.lifecycle?.onInit?.();
      this.initialized.add(effect.id);
    } catch (error) {
      console.error(`[EffectLifecycle] init failed for "${effect.id}"`, error);
    }
  }

  public activate(effect: PlayCamEffectModule, width: number, height: number): void {
    this.initIfNeeded(effect);
    try {
      effect.lifecycle?.onActivate?.(width, height);
    } catch (error) {
      console.error(`[EffectLifecycle] activate failed for "${effect.id}"`, error);
    }
  }

  public deactivate(effect: PlayCamEffectModule): void {
    try {
      effect.lifecycle?.onDeactivate?.();
    } catch (error) {
      console.error(`[EffectLifecycle] deactivate failed for "${effect.id}"`, error);
    }
  }

  public resize(effect: PlayCamEffectModule, width: number, height: number): void {
    try {
      effect.lifecycle?.onResize?.(width, height);
    } catch (error) {
      console.error(`[EffectLifecycle] resize failed for "${effect.id}"`, error);
    }
  }

  public reset(effect: PlayCamEffectModule): void {
    try {
      effect.lifecycle?.onReset?.();
    } catch (error) {
      console.error(`[EffectLifecycle] reset failed for "${effect.id}"`, error);
    }
  }

  public cleanup(effect: PlayCamEffectModule): void {
    try {
      effect.lifecycle?.onCleanup?.();
    } catch (error) {
      console.error(`[EffectLifecycle] cleanup failed for "${effect.id}"`, error);
    } finally {
      this.initialized.delete(effect.id);
    }
  }

  public clear(): void {
    this.initialized.clear();
  }
}
