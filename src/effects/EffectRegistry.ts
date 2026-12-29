import type { EffectCategory, EffectDefinition } from '../core/types';

/**
 * Central registry for PlayCam real-time visual effects.
 * Effect implementations will be registered during Phase 4 and Phase 6.
 */
export class EffectRegistry {
  private readonly effects = new Map<string, EffectDefinition>();

  public register(effect: EffectDefinition): void {
    this.effects.set(effect.id, effect);
  }

  public unregister(id: string): boolean {
    const existing = this.effects.get(id);
    if (!existing) {
      return false;
    }
    existing.dispose?.();
    return this.effects.delete(id);
  }

  public get(id: string): EffectDefinition | undefined {
    return this.effects.get(id);
  }

  public list(category?: EffectCategory): readonly EffectDefinition[] {
    const all = Array.from(this.effects.values());
    if (!category) {
      return all;
    }
    return all.filter((effect) => effect.category === category);
  }

  public clear(): void {
    for (const effect of this.effects.values()) {
      effect.dispose?.();
    }
    this.effects.clear();
  }
}
