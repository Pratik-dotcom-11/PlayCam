import type { EffectParameterValue, VisionTaskKind } from '../core/types';
import { EffectCleanup } from './EffectCleanup';
import { EffectLifecycle } from './EffectLifecycle';
import {
  createEffectDefaults,
  isEffectSettingsModified,
  sanitizeParameterValue,
} from './EffectSettings';
import { EffectsRegistry } from './EffectsRegistry';
import type { EffectSettingsStore, PlayCamEffectModule } from './types';

/**
 * Coordinates the active visual effect, lifecycle transitions, per-effect settings,
 * required MediaPipe tracking models, and deterministic cleanup.
 */
export class EffectManager {
  public readonly registry: EffectsRegistry;
  public readonly lifecycle: EffectLifecycle;
  public readonly cleanup: EffectCleanup;

  private activeEffectId: string | null = null;
  private settingsStore: EffectSettingsStore = {};

  constructor(registry: EffectsRegistry) {
    this.registry = registry;
    this.lifecycle = new EffectLifecycle();
    this.cleanup = new EffectCleanup();

    for (const effect of this.registry.list()) {
      this.settingsStore[effect.id] = createEffectDefaults(effect);
    }
  }

  public getActiveEffect(): PlayCamEffectModule | null {
    if (!this.activeEffectId) return null;
    return this.registry.get(this.activeEffectId) ?? null;
  }

  public getActiveEffectId(): string | null {
    return this.activeEffectId;
  }

  public getRequiredModels(effectId?: string): readonly VisionTaskKind[] {
    const id = effectId ?? this.activeEffectId;
    if (!id) return [];
    return this.registry.get(id)?.requiredModels ?? [];
  }

  public getSettings(effectId: string): Record<string, EffectParameterValue> {
    if (!this.settingsStore[effectId]) {
      const effect = this.registry.get(effectId);
      this.settingsStore[effectId] = effect ? createEffectDefaults(effect) : {};
    }
    return this.settingsStore[effectId];
  }

  public setParameter(effectId: string, key: string, value: unknown): Record<string, EffectParameterValue> {
    const effect = this.registry.get(effectId);
    const current = { ...this.getSettings(effectId) };
    const schema = effect?.parameters.find((p) => p.key === key);
    current[key] = schema ? sanitizeParameterValue(schema, value) : (value as EffectParameterValue);
    this.settingsStore[effectId] = current;
    return current;
  }

  public isModified(effectId: string): boolean {
    const effect = this.registry.get(effectId);
    if (!effect) return false;
    return isEffectSettingsModified(effect, this.getSettings(effectId));
  }

  public resetEffect(effectId: string): Record<string, EffectParameterValue> {
    const effect = this.registry.get(effectId);
    if (!effect) return {};
    const defaults = createEffectDefaults(effect);
    this.settingsStore[effectId] = defaults;
    this.lifecycle.reset(effect);
    return defaults;
  }

  public activate(effectId: string, width = 1280, height = 720): PlayCamEffectModule | null {
    const next = this.registry.get(effectId);
    if (!next) return null;

    if (this.activeEffectId === effectId) {
      return next;
    }

    if (this.activeEffectId) {
      const previous = this.registry.get(this.activeEffectId);
      if (previous) {
        this.lifecycle.deactivate(previous);
        this.cleanup.runForEffect(previous.id);
      }
    }

    this.activeEffectId = next.id;
    this.lifecycle.activate(next, width, height);
    return next;
  }

  public resize(width: number, height: number): void {
    const active = this.getActiveEffect();
    if (active) {
      this.lifecycle.resize(active, width, height);
    }
  }

  public dispose(): void {
    const active = this.getActiveEffect();
    if (active) {
      this.lifecycle.deactivate(active);
    }
    this.cleanup.runAll();
    for (const effect of this.registry.list()) {
      this.lifecycle.cleanup(effect);
    }
    this.lifecycle.clear();
    this.activeEffectId = null;
  }
}
