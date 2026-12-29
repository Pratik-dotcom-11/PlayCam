import type { GestureBinding, GestureEvent, GestureListener, VisionFrame } from '../core/types';

/**
 * Decoupled gesture recognition dispatcher.
 * Converts VisionFrame landmark streams into typed GestureEvents.
 * Classification rules will be implemented in Phase 5.
 */
export class GestureEngine {
  private readonly listeners = new Set<GestureListener>();
  private readonly bindings = new Map<string, GestureBinding>();

  public subscribe(listener: GestureListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setBinding(binding: GestureBinding): void {
    this.bindings.set(binding.gesture, binding);
  }

  public getBindings(): readonly GestureBinding[] {
    return Array.from(this.bindings.values());
  }

  public process(_frame: VisionFrame): readonly GestureEvent[] {
    return [];
  }

  public emit(event: GestureEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  public dispose(): void {
    this.listeners.clear();
    this.bindings.clear();
  }
}
