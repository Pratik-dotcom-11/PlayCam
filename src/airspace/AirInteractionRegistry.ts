import type { AirInteractionTarget, AirTargetRect } from './types';

export interface ScrollableContainerEntry {
  readonly id: string;
  readonly rect: AirTargetRect;
  readonly scrollBy: (deltaY: number) => void;
  readonly canScroll: () => boolean;
}

/**
 * Controlled registry of AirSpace interactive targets and bounded scroll regions.
 * Replaces unrestricted DOM querying with explicit typed handlers, viewport clamping,
 * enabled states, and priority/z-index hit-testing.
 */
export class AirInteractionRegistry {
  private readonly targets = new Map<string, AirInteractionTarget>();
  private readonly scrollContainers = new Map<string, ScrollableContainerEntry>();

  public register(target: AirInteractionTarget): () => void {
    this.targets.set(target.id, target);
    return () => {
      this.targets.delete(target.id);
    };
  }

  public updateRect(id: string, rect: AirTargetRect, panelZIndex?: number): void {
    const existing = this.targets.get(id);
    if (!existing) return;
    this.targets.set(id, {
      ...existing,
      rect,
      panelZIndex: panelZIndex ?? existing.panelZIndex,
    });
  }

  public unregister(id: string): boolean {
    return this.targets.delete(id);
  }

  public get(id: string): AirInteractionTarget | undefined {
    return this.targets.get(id);
  }

  public list(): readonly AirInteractionTarget[] {
    return Array.from(this.targets.values());
  }

  public size(): number {
    return this.targets.size;
  }

  public clear(): void {
    this.targets.clear();
    this.scrollContainers.clear();
  }

  public registerScrollContainer(entry: ScrollableContainerEntry): () => void {
    this.scrollContainers.set(entry.id, entry);
    return () => {
      this.scrollContainers.delete(entry.id);
    };
  }

  public updateScrollContainerRect(id: string, rect: AirTargetRect): void {
    const existing = this.scrollContainers.get(id);
    if (!existing) return;
    this.scrollContainers.set(id, { ...existing, rect });
  }

  public unregisterScrollContainer(id: string): boolean {
    return this.scrollContainers.delete(id);
  }

  public findScrollContainerAt(
    screenX: number,
    screenY: number,
    preferredContainerId?: string | null,
  ): ScrollableContainerEntry | null {
    if (preferredContainerId) {
      const preferred = this.scrollContainers.get(preferredContainerId);
      if (preferred && this.pointInRect(screenX, screenY, preferred.rect) && preferred.canScroll()) {
        return preferred;
      }
    }

    let best: ScrollableContainerEntry | null = null;
    let bestArea = Number.POSITIVE_INFINITY;
    for (const container of this.scrollContainers.values()) {
      if (!container.canScroll()) continue;
      if (!this.pointInRect(screenX, screenY, container.rect)) continue;
      const area = container.rect.width * container.rect.height;
      if (area < bestArea) {
        bestArea = area;
        best = container;
      }
    }
    return best;
  }

  /**
   * Resolves the highest-priority enabled interactive target beneath (screenX, screenY).
   * Respects viewport bounds, panel z-order, explicit priority, and innermost area tie-break.
   */
  public hitTest(
    screenX: number,
    screenY: number,
    viewportWidth = Number.POSITIVE_INFINITY,
    viewportHeight = Number.POSITIVE_INFINITY,
  ): AirInteractionTarget | null {
    const clampedX = Math.max(0, Math.min(viewportWidth, screenX));
    const clampedY = Math.max(0, Math.min(viewportHeight, screenY));

    let best: AirInteractionTarget | null = null;

    for (const target of this.targets.values()) {
      if (!target.enabled) continue;
      if (target.rect.width <= 0 || target.rect.height <= 0) continue;
      if (!this.pointInRect(clampedX, clampedY, target.rect)) continue;

      if (!best) {
        best = target;
        continue;
      }

      const bestPri = best.priority;
      const curPri = target.priority;
      if (curPri !== bestPri) {
        if (curPri > bestPri) best = target;
        continue;
      }

      const bestZ = best.panelZIndex ?? 0;
      const curZ = target.panelZIndex ?? 0;
      if (curZ !== bestZ) {
        if (curZ > bestZ) best = target;
        continue;
      }

      const bestArea = best.rect.width * best.rect.height;
      const curArea = target.rect.width * target.rect.height;
      if (curArea < bestArea) {
        best = target;
      }
    }

    return best;
  }

  private pointInRect(x: number, y: number, rect: AirTargetRect): boolean {
    return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
  }
}
