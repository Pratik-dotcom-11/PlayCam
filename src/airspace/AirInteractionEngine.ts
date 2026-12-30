import type { AirWindowManager } from './AirWindowManager';
import type {
  AirCursorCoordinates,
  AirGestureEvent,
  AirInteractionEvent,
  AirSpaceLifecycleState,
  AirSpaceUserPreferences,
} from './types';

const MAX_INTERACTION_LOG = 14;

export interface AirInteractionTickResult {
  readonly hoveredTargetId: string | null;
  readonly draggingPanelId: string | null;
  readonly dwellProgress: number;
  readonly dwellConfirmed: boolean;
  readonly recentInteractions: readonly AirInteractionEvent[];
  readonly interactionCount: number;
}

/**
 * Coordinates hover hit-testing, dwell confirmation, pinch activation,
 * and spatial window drag operations inside AirSpace.
 * Strictly blocks all interaction execution unless lifecycle === 'active'.
 */
export class AirInteractionEngine {
  private hoveredId: string | null = null;
  private hoveredLabel: string | null = null;
  private hoverStartedMs = 0;
  private dwellTriggeredForHover = false;

  private draggingPanelId: string | null = null;
  private dragOffset = { x: 0, y: 0 };

  private interactionCount = 0;
  private recentInteractions: AirInteractionEvent[] = [];

  public reset(): void {
    this.hoveredId = null;
    this.hoveredLabel = null;
    this.hoverStartedMs = 0;
    this.dwellTriggeredForHover = false;
    this.draggingPanelId = null;
    this.dragOffset = { x: 0, y: 0 };
  }

  public process(options: {
    readonly lifecycle: AirSpaceLifecycleState;
    readonly cursor: AirCursorCoordinates;
    readonly gesture: AirGestureEvent;
    readonly preferences: AirSpaceUserPreferences;
    readonly windowManager: AirWindowManager;
    readonly nowMs: number;
  }): AirInteractionTickResult {
    const { lifecycle, cursor, gesture, preferences, windowManager, nowMs } = options;

    // Prevent ANY spatial UI interaction when system is not fully active
    if (lifecycle !== 'active' || !cursor.active) {
      if (this.draggingPanelId) {
        this.recordEvent(
          'drag_end',
          this.draggingPanelId,
          this.draggingPanelId,
          cursor.screenPoint,
          'pointer',
          nowMs,
        );
      }
      this.reset();
      return {
        hoveredTargetId: null,
        draggingPanelId: null,
        dwellProgress: 0,
        dwellConfirmed: false,
        recentInteractions: this.recentInteractions,
        interactionCount: this.interactionCount,
      };
    }

    const sx = cursor.screenPoint.x;
    const sy = cursor.screenPoint.y;

    // Continue active window drag while pinch is held
    if (this.draggingPanelId) {
      if (gesture.isPinching) {
        windowManager.movePanel(
          this.draggingPanelId,
          sx - this.dragOffset.x,
          sy - this.dragOffset.y,
        );
        return {
          hoveredTargetId: this.hoveredId,
          draggingPanelId: this.draggingPanelId,
          dwellProgress: 0,
          dwellConfirmed: false,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
        };
      } else {
        this.recordEvent(
          'drag_end',
          this.draggingPanelId,
          this.draggingPanelId,
          cursor.screenPoint,
          'pinch',
          nowMs,
        );
        this.draggingPanelId = null;
      }
    }

    // Hit-test DOM elements tagged explicitly as AirSpace spatial targets
    const targetEl = this.findInteractiveTarget(sx, sy);
    const nextId = targetEl?.dataset.airTargetId ?? null;
    const nextLabel = targetEl?.dataset.airLabel ?? nextId;
    const dragPanelId = targetEl?.dataset.airDragPanelId ?? null;

    if (nextId !== this.hoveredId) {
      if (this.hoveredId) {
        this.recordEvent(
          'hover_exit',
          this.hoveredId,
          this.hoveredLabel,
          cursor.screenPoint,
          'pointer',
          nowMs,
        );
      }
      this.hoveredId = nextId;
      this.hoveredLabel = nextLabel;
      this.hoverStartedMs = nextId ? nowMs : 0;
      this.dwellTriggeredForHover = false;

      if (nextId) {
        this.recordEvent(
          'hover_enter',
          nextId,
          nextLabel,
          cursor.screenPoint,
          'pointer',
          nowMs,
        );
      }
    }

    let dwellProgress = 0;
    let dwellConfirmed = false;

    if (this.hoveredId && preferences.enableDwellSelect && !gesture.isPinching) {
      const elapsed = Math.max(0, nowMs - this.hoverStartedMs);
      dwellProgress = Math.min(1, elapsed / Math.max(450, preferences.dwellDurationMs));

      if (dwellProgress >= 1 && !this.dwellTriggeredForHover && !dragPanelId) {
        this.dwellTriggeredForHover = true;
        dwellConfirmed = true;
        this.interactionCount += 1;
        this.recordEvent(
          'select_confirm',
          this.hoveredId,
          this.hoveredLabel,
          cursor.screenPoint,
          'dwell',
          nowMs,
        );
        this.activateDomElement(targetEl);
      }
    }

    // Pinch confirmation or panel drag initiation
    if (gesture.kind === 'pinch_select_start' && targetEl) {
      if (dragPanelId) {
        const panel = windowManager.getPanels().find((p) => p.id === dragPanelId);
        if (panel) {
          windowManager.focusPanel(dragPanelId);
          this.draggingPanelId = dragPanelId;
          this.dragOffset = {
            x: sx - panel.bounds.x,
            y: sy - panel.bounds.y,
          };
          this.recordEvent(
            'drag_start',
            dragPanelId,
            panel.title,
            cursor.screenPoint,
            'pinch',
            nowMs,
          );
        }
      } else if (this.hoveredId) {
        this.dwellTriggeredForHover = true;
        this.interactionCount += 1;
        this.recordEvent(
          'select_confirm',
          this.hoveredId,
          this.hoveredLabel,
          cursor.screenPoint,
          'pinch',
          nowMs,
        );
        this.activateDomElement(targetEl);
      }
    }

    return {
      hoveredTargetId: this.hoveredId,
      draggingPanelId: this.draggingPanelId,
      dwellProgress,
      dwellConfirmed,
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  private findInteractiveTarget(screenX: number, screenY: number): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    const stack = document.elementsFromPoint(screenX, screenY);
    for (const el of stack) {
      if (!(el instanceof HTMLElement)) continue;
      const interactive = el.closest('[data-air-interactive="true"]');
      if (interactive instanceof HTMLElement) {
        return interactive;
      }
    }
    return null;
  }

  private activateDomElement(el: HTMLElement | null): void {
    if (!el) return;
    const panelOwner = el.closest('[data-air-panel-id]');
    if (panelOwner instanceof HTMLElement) {
      // Focus click triggers natively alongside button click
      el.click();
      return;
    }
    el.click();
  }

  private recordEvent(
    kind: AirInteractionEvent['kind'],
    targetId: string | null,
    targetLabel: string | null,
    screenPoint: AirCursorCoordinates['screenPoint'],
    triggerMethod: AirInteractionEvent['triggerMethod'],
    timestampMs: number,
  ): void {
    const ev: AirInteractionEvent = {
      id: `${Math.round(timestampMs)}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      targetId,
      targetLabel,
      screenPoint,
      triggerMethod,
      timestampMs,
    };
    this.recentInteractions = [ev, ...this.recentInteractions].slice(0, MAX_INTERACTION_LOG);
  }
}
