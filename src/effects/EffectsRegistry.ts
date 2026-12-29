import type { PlayCamEffectModule } from './types';

/**
 * Central registry storing independent PlayCam visual effect modules.
 */
export class EffectsRegistry {
  private readonly modules = new Map<string, PlayCamEffectModule>();

  public register(effect: PlayCamEffectModule): void {
    this.modules.set(effect.id, effect);
  }

  public registerMany(effects: readonly PlayCamEffectModule[]): void {
    for (const effect of effects) {
      this.register(effect);
    }
  }

  public unregister(id: string): boolean {
    const existing = this.modules.get(id);
    if (!existing) return false;
    existing.lifecycle?.onCleanup?.();
    return this.modules.delete(id);
  }

  public get(id: string): PlayCamEffectModule | undefined {
    return this.modules.get(id);
  }

  public list(category?: PlayCamEffectModule['category']): readonly PlayCamEffectModule[] {
    const all = Array.from(this.modules.values());
    if (!category) return all;
    return all.filter((fx) => fx.category === category);
  }

  public listByGroup(group: PlayCamEffectModule['group']): readonly PlayCamEffectModule[] {
    return Array.from(this.modules.values()).filter((fx) => fx.group === group);
  }

  public size(): number {
    return this.modules.size;
  }

  public clear(): void {
    for (const fx of this.modules.values()) {
      fx.lifecycle?.onCleanup?.();
    }
    this.modules.clear();
  }
}
