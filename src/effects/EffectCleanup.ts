/**
 * Tracks ad-hoc cleanup callbacks allocated by active effects (timers, offscreen canvases,
 * audio nodes) and guarantees deterministic teardown on deactivate or unmount.
 */
export class EffectCleanup {
  private readonly callbacks = new Map<string, Set<() => void>>();

  public register(effectId: string, callback: () => void): void {
    let set = this.callbacks.get(effectId);
    if (!set) {
      set = new Set();
      this.callbacks.set(effectId, set);
    }
    set.add(callback);
  }

  public runForEffect(effectId: string): void {
    const set = this.callbacks.get(effectId);
    if (!set) return;
    for (const cb of set) {
      try {
        cb();
      } catch (error) {
        console.error(`[EffectCleanup] cleanup error for "${effectId}"`, error);
      }
    }
    set.clear();
    this.callbacks.delete(effectId);
  }

  public runAll(): void {
    for (const effectId of Array.from(this.callbacks.keys())) {
      this.runForEffect(effectId);
    }
  }
}
