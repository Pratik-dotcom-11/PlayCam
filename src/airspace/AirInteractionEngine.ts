import type { AirWindowManager } from './AirWindowManager';
import { screenToInteractionPoint } from './coordinates';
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
 * grab-drag workspace movement, two-finger scroll, and gesture action logging.
 * Strictly blocks all interaction execution unless lifecycle === 'active' and cursor.active.
 */
export class AirInteractionEngine {
  private hoveredId: string | null = null;
  private hoveredLabel: string | null = null;
  private hoverStartedMs = 0;
  private dwellTriggeredForHover = false;

  private draggingPanelId: string | null = null;
  private dragMethod: 'pinch' | 'gesture' | null = null;
  private dragOffset = { x: 0, y: 0 };

  private interactionCount = 0;
  private recentInteractions: AirInteractionEvent[] = [];

  public reset(): void {
    this.hoveredId = null;
    this.hoveredLabel = null;
    this.hoverStartedMs = 0;
    this.dwellTriggeredForHover = false;
    this.draggingPanelId = null;
    this.dragMethod = null;
    this.dragOffset = { x: 0, y: 0 };
  }

  public recordGestureAction(
    actionLabel: string,
    targetId: string | null,
    cursor: AirCursorCoordinates,
    nowMs: number,
  ): {
    readonly recentInteractions: readonly AirInteractionEvent[];
    readonly interactionCount: number;
  } {
    this.interactionCount += 1;
    this.recordEvent('gesture_action', targetId, actionLabel, cursor.screenPoint, 'gesture', nowMs);
    return {
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  public clickTargetById(targetId: string): boolean {
    if (typeof document === 'undefined') return false;
    const el = document.querySelector(`[data-air-target-id="${CSS.escape(targetId)}"]`);
    if (el instanceof HTMLElement) {
      el.click();
      return true;
    }
    return false;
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

    if (lifecycle !== 'active' || !cursor.active) {
      if (this.draggingPanelId) {
        this.recordEvent(
          'drag_end',
          this.draggingPanelId,
          this.draggingPanelId,
          cursor.screenPoint,
          this.dragMethod ?? 'pointer',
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

    const { x: sx, y: sy } = screenToInteractionPoint(cursor.screenPoint);
    const mappedAction =
      gesture.gestureName !== 'none' ? preferences.gestureMappings[gesture.gestureName] : 'none';

    // Continue active panel drag (from either Pinch-drag OR Closed-Fist Grab-drag)
    if (this.draggingPanelId) {
      const keepPinchDrag = this.dragMethod === 'pinch' && gesture.isPinching;
      const keepGrabDrag =
        this.dragMethod === 'gesture' &&
        mappedAction === 'grab_workspace_drag' &&
        (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING');

      if (keepPinchDrag || keepGrabDrag) {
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
      }

      this.recordEvent(
        'drag_end',
        this.draggingPanelId,
        this.draggingPanelId,
        cursor.screenPoint,
        this.dragMethod ?? 'pinch',
        nowMs,
      );
      this.draggingPanelId = null;
      this.dragMethod = null;
    }

    // Grab Workspace Panel Drag initiation via mapped gesture (e.g., Closed Fist)
    if (mappedAction === 'grab_workspace_drag' && gesture.state === 'ACTIVATED') {
      const panels = windowManager.getPanels();
      const targetPanelEl = this.findPanelOwnerAtPoint(sx, sy);
      const panelIdUnderCursor = targetPanelEl?.dataset.airPanelId ?? null;
      const chosenPanel =
        (panelIdUnderCursor ? panels.find((p) => p.id === panelIdUnderCursor) : null) ??
        panels.find((p) => p.focused) ??
        panels[0];

      if (chosenPanel) {
        windowManager.focusPanel(chosenPanel.id);
        this.draggingPanelId = chosenPanel.id;
        this.dragMethod = 'gesture';
        this.dragOffset = {
          x: sx - chosenPanel.bounds.x,
          y: sy - chosenPanel.bounds.y,
        };
        this.interactionCount += 1;
        this.recordEvent(
          'drag_start',
          chosenPanel.id,
          `Grab ${chosenPanel.title}`,
          cursor.screenPoint,
          'gesture',
          nowMs,
        );
        return {
          hoveredTargetId: this.hoveredId,
          draggingPanelId: this.draggingPanelId,
          dwellProgress: 0,
          dwellConfirmed: false,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
        };
      }
    }

    // Two-finger / mapped continuous scroll inside scrollable panels under cursor
    if (
      mappedAction === 'scroll_or_navigate' &&
      gesture.state === 'HOLDING' &&
      Math.abs(gesture.movement.scrollDeltaY) >= 2
    ) {
      const scrollEl = this.findScrollableAtPoint(sx, sy);
      if (scrollEl) {
        scrollEl.scrollBy({ top: gesture.movement.scrollDeltaY, behavior: 'auto' });
      }
    }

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

    // Pinch confirmation or panel titlebar drag initiation (only when pinch is mapped to click_or_drag)
    if (
      mappedAction === 'click_or_drag' &&
      gesture.kind === 'pinch_select_start' &&
      targetEl
    ) {
      if (dragPanelId) {
        const panel = windowManager.getPanels().find((p) => p.id === dragPanelId);
        if (panel) {
          windowManager.focusPanel(dragPanelId);
          this.draggingPanelId = dragPanelId;
          this.dragMethod = 'pinch';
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

  private findPanelOwnerAtPoint(screenX: number, screenY: number): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    const stack = document.elementsFromPoint(screenX, screenY);
    for (const el of stack) {
      if (!(el instanceof HTMLElement)) continue;
      const panelEl = el.closest('[data-air-panel-id]');
      if (panelEl instanceof HTMLElement) {
        return panelEl;
      }
    }
    return null;
  }

  private findScrollableAtPoint(screenX: number, screenY: number): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    const stack = document.elementsFromPoint(screenX, screenY);
    for (const el of stack) {
      if (!(el instanceof HTMLElement)) continue;
      const scrollContainer = el.closest('[data-air-scroll="true"]');
      if (
        scrollContainer instanceof HTMLElement &&
        scrollContainer.scrollHeight > scrollContainer.clientHeight + 2
      ) {
        return scrollContainer;
      }
      if (el.scrollHeight > el.clientHeight + 4) {
        return el;
      }
    }
    return null;
  }

  private activateDomElement(el: HTMLElement | null): void {
    if (!el) return;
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
