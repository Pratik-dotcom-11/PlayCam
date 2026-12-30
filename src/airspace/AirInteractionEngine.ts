import { AirInteractionRegistry } from './AirInteractionRegistry';
import type { AirWindowManager } from './AirWindowManager';
import { screenToInteractionPoint } from './coordinates';
import {
  INTERACTION_PRIORITY,
  type AirCursorCoordinates,
  type AirFeedbackBanner,
  type AirFeedbackKind,
  type AirGestureActionId,
  type AirGestureEvent,
  type AirHeadPose,
  type AirInteractionEvent,
  type AirInteractionMode,
  type AirInteractionPriority,
  type AirInteractionTarget,
  type AirPendingConfirmation,
  type AirScrollState,
  type AirSpaceLifecycleState,
  type AirSpaceUserPreferences,
} from './types';

const MAX_INTERACTION_LOG = 16;
const DOUBLE_CLICK_MIN_MS = 180;
const DOUBLE_CLICK_MAX_MS = 780;
const CLICK_COOLDOWN_MS = 160;
const HEAD_NAV_COOLDOWN_MS = 950;
const SCROLL_EMA_ALPHA = 0.34;
const FEEDBACK_TTL_MS = 1700;

export type CoordinatorCommand =
  | { readonly type: 'toggle_controls' }
  | { readonly type: 'toggle_nav_menu' }
  | { readonly type: 'cycle_tab'; readonly direction: 1 | -1 }
  | { readonly type: 'cycle_section'; readonly direction: 1 | -1 }
  | { readonly type: 'navigate_back' }
  | { readonly type: 'adjust_range'; readonly delta: number }
  | { readonly type: 'adjust_effect_intensity'; readonly delta: number }
  | { readonly type: 'scale_active_or_panel'; readonly spreadDelta: number }
  | { readonly type: 'rotate_active_or_effect'; readonly rotationDeltaDeg: number }
  | { readonly type: 'confirm_target'; readonly targetId: string | null }
  | { readonly type: 'request_confirmation'; readonly confirmation: AirPendingConfirmation }
  | { readonly type: 'emergency_pause' };

export interface AirInteractionTickResult {
  readonly interactionMode: AirInteractionMode;
  readonly activePriority: AirInteractionPriority;
  readonly hoveredTargetId: string | null;
  readonly hoveredTargetLabel: string | null;
  readonly selectedTargetId: string | null;
  readonly draggingPanelId: string | null;
  readonly activeSliderId: string | null;
  readonly scrollState: AirScrollState;
  readonly dwellProgress: number;
  readonly dwellConfirmed: boolean;
  readonly feedbackBanner: AirFeedbackBanner | null;
  readonly recentInteractions: readonly AirInteractionEvent[];
  readonly interactionCount: number;
  readonly commands: readonly CoordinatorCommand[];
}

const IDLE_SCROLL: AirScrollState = {
  active: false,
  direction: 'none',
  velocityPxPerSec: 0,
  containerId: null,
};

/**
 * Phase 5 Central Hands-Free Interaction Coordinator.
 * Single authoritative gatekeeper deciding what actions are permitted based on the
 * strict 7-level priority stack:
 *   1. Emergency pause / interaction lock / conventional mode / tracking loss
 *   2. Active drag operation (panel move OR slider value scrub)
 *   3. Pinch selection (click, double-click, drag start, slider start, destructive confirm)
 *   4. Two-hand manipulation (spread, closer, swipe, rotate)
 *   5. Two-finger scrolling (smoothed vertical velocity inside bounded panel containers)
 *   6. Navigation (open palm toggle, two-finger horizontal swipe, optional head yaw/pitch)
 *   7. Normal cursor movement & hover dwell
 */
export class AirInteractionEngine {
  private hoveredId: string | null = null;
  private hoveredLabel: string | null = null;
  private selectedTargetId: string | null = null;
  private hoverStartedMs = 0;
  private dwellTriggeredForHover = false;

  private draggingPanelId: string | null = null;
  private dragMethod: 'pinch' | 'gesture' | null = null;
  private dragOffset = { x: 0, y: 0 };

  private activeSliderId: string | null = null;
  private lastSliderValue: number | null = null;

  private lastClickTargetId: string | null = null;
  private lastClickAtMs = -1000;
  private lastHandledActivationMs = -1;
  private lastTwoFingerNavMs = -1000;
  private lastHeadNavMs = -1000;

  private smoothedScrollDelta = 0;
  private scrollState: AirScrollState = IDLE_SCROLL;
  private feedbackBanner: AirFeedbackBanner | null = null;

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
    this.activeSliderId = null;
    this.lastSliderValue = null;
    this.smoothedScrollDelta = 0;
    this.scrollState = IDLE_SCROLL;
  }

  public clearFeedback(): void {
    this.feedbackBanner = null;
  }

  public showFeedback(kind: AirFeedbackKind, text: string, nowMs: number): AirFeedbackBanner {
    const banner: AirFeedbackBanner = {
      id: `${Math.round(nowMs)}-${Math.random().toString(36).slice(2, 6)}`,
      kind,
      text,
      timestampMs: nowMs,
    };
    this.feedbackBanner = banner;
    return banner;
  }

  public recordExternalEvent(
    kind: AirInteractionEvent['kind'],
    targetId: string | null,
    targetLabel: string | null,
    cursor: AirCursorCoordinates,
    triggerMethod: AirInteractionEvent['triggerMethod'],
    nowMs: number,
    detail?: string,
  ): {
    readonly recentInteractions: readonly AirInteractionEvent[];
    readonly interactionCount: number;
  } {
    if (
      kind === 'select_confirm' ||
      kind === 'double_click' ||
      kind === 'gesture_action' ||
      kind === 'navigation' ||
      kind === 'confirmation_accepted' ||
      kind === 'emergency_pause'
    ) {
      this.interactionCount += 1;
    }
    this.recordEvent(kind, targetId, targetLabel, cursor.screenPoint, triggerMethod, nowMs, detail);
    return {
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
    };
  }

  public process(options: {
    readonly lifecycle: AirSpaceLifecycleState;
    readonly cursor: AirCursorCoordinates;
    readonly gesture: AirGestureEvent;
    readonly headPose: AirHeadPose;
    readonly preferences: AirSpaceUserPreferences;
    readonly windowManager: AirWindowManager;
    readonly registry: AirInteractionRegistry;
    readonly pendingConfirmation: AirPendingConfirmation | null;
    readonly viewportWidth: number;
    readonly viewportHeight: number;
    readonly nowMs: number;
  }): AirInteractionTickResult {
    const {
      lifecycle,
      cursor,
      gesture,
      headPose,
      preferences,
      windowManager,
      registry,
      pendingConfirmation,
      viewportWidth,
      viewportHeight,
      nowMs,
    } = options;

    const commands: CoordinatorCommand[] = [];

    if (this.feedbackBanner && nowMs - this.feedbackBanner.timestampMs > FEEDBACK_TTL_MS) {
      this.feedbackBanner = null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 1: Emergency Pause / Interaction Lock / Conventional Mode / Tracking Loss
    // ─────────────────────────────────────────────────────────────────────────
    const blockedReason: AirInteractionMode | null =
      lifecycle === 'paused'
        ? 'paused'
        : preferences.interactionLocked
          ? 'locked'
          : preferences.inputMode === 'conventional'
            ? 'idle'
            : lifecycle !== 'active' || !cursor.active
              ? 'paused'
              : null;

    if (blockedReason) {
      if (this.draggingPanelId) {
        this.recordEvent(
          'drag_end',
          this.draggingPanelId,
          this.draggingPanelId,
          cursor.screenPoint,
          this.dragMethod ?? 'pointer',
          nowMs,
          'Cancelled safely',
        );
        this.showFeedback('safety', 'Drag suspended safely', nowMs);
      }
      if (this.activeSliderId) {
        this.activeSliderId = null;
        this.lastSliderValue = null;
        this.showFeedback('safety', 'Slider release suspended', nowMs);
      }
      this.reset();
      return {
        interactionMode:
          preferences.interactionLocked
            ? 'locked'
            : lifecycle === 'paused'
              ? 'paused'
              : 'idle',
        activePriority: INTERACTION_PRIORITY.EMERGENCY_PAUSE,
        hoveredTargetId: null,
        hoveredTargetLabel: null,
        selectedTargetId: this.selectedTargetId,
        draggingPanelId: null,
        activeSliderId: null,
        scrollState: IDLE_SCROLL,
        dwellProgress: 0,
        dwellConfirmed: false,
        feedbackBanner: this.feedbackBanner,
        recentInteractions: this.recentInteractions,
        interactionCount: this.interactionCount,
        commands,
      };
    }

    const { x: sx, y: sy } = screenToInteractionPoint(cursor.screenPoint);
    const mappedAction: AirGestureActionId =
      gesture.gestureName !== 'none'
        ? preferences.gestureMappings[gesture.gestureName]
        : 'none';

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 2: Active Drag Operation (Panel Drag OR Slider Adjustment)
    // ─────────────────────────────────────────────────────────────────────────
    if (this.activeSliderId) {
      const sliderTarget = registry.get(this.activeSliderId);
      const keepAdjust =
        sliderTarget &&
        sliderTarget.enabled &&
        sliderTarget.sliderConfig &&
        gesture.isPinching;

      if (keepAdjust && sliderTarget.sliderConfig) {
        const cfg = sliderTarget.sliderConfig;
        const norm = Math.max(
          0,
          Math.min(1, (sx - sliderTarget.rect.x) / Math.max(1, sliderTarget.rect.width)),
        );
        const rawVal = cfg.min + norm * (cfg.max - cfg.min);
        const stepped = Math.round(rawVal / cfg.step) * cfg.step;
        const clamped = Math.max(cfg.min, Math.min(cfg.max, Number(stepped.toFixed(4))));

        if (clamped !== this.lastSliderValue) {
          this.lastSliderValue = clamped;
          sliderTarget.onSliderChange?.(clamped);
          this.recordEvent(
            'slider_change',
            sliderTarget.id,
            sliderTarget.label,
            cursor.screenPoint,
            'pinch',
            nowMs,
            `${clamped}${cfg.unit ?? ''}`,
          );
          this.showFeedback('slider', `${sliderTarget.label}: ${clamped}${cfg.unit ?? ''}`, nowMs);
        }

        return {
          interactionMode: 'slider_adjust',
          activePriority: INTERACTION_PRIORITY.ACTIVE_DRAG,
          hoveredTargetId: sliderTarget.id,
          hoveredTargetLabel: sliderTarget.label,
          selectedTargetId: sliderTarget.id,
          draggingPanelId: null,
          activeSliderId: this.activeSliderId,
          scrollState: IDLE_SCROLL,
          dwellProgress: 0,
          dwellConfirmed: false,
          feedbackBanner: this.feedbackBanner,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
          commands,
        };
      }

      // Slider released
      this.showFeedback('drop', `Set ${sliderTarget?.label ?? 'slider'}`, nowMs);
      this.activeSliderId = null;
      this.lastSliderValue = null;
    }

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
          interactionMode: 'dragging',
          activePriority: INTERACTION_PRIORITY.ACTIVE_DRAG,
          hoveredTargetId: this.hoveredId,
          hoveredTargetLabel: this.hoveredLabel,
          selectedTargetId: this.draggingPanelId,
          draggingPanelId: this.draggingPanelId,
          activeSliderId: null,
          scrollState: IDLE_SCROLL,
          dwellProgress: 0,
          dwellConfirmed: false,
          feedbackBanner: this.feedbackBanner,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
          commands,
        };
      }

      const panelTitle =
        windowManager.getPanels().find((p) => p.id === this.draggingPanelId)?.title ??
        this.draggingPanelId;
      this.recordEvent(
        'drag_end',
        this.draggingPanelId,
        panelTitle,
        cursor.screenPoint,
        this.dragMethod ?? 'pinch',
        nowMs,
        'Dropped panel',
      );
      this.showFeedback('drop', `Dropped ${panelTitle}`, nowMs);
      this.draggingPanelId = null;
      this.dragMethod = null;
    }

    // Check hovered interactive target from the controlled registry
    const hitTarget = registry.hitTest(sx, sy, viewportWidth, viewportHeight);
    const nextId = hitTarget?.id ?? null;
    const nextLabel = hitTarget?.label ?? null;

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

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 3: Pinch Selection & Grab-Drag Initiation
    // ─────────────────────────────────────────────────────────────────────────
    if (mappedAction === 'grab_workspace_drag' && gesture.state === 'ACTIVATED' && !pendingConfirmation) {
      const panels = windowManager.getPanels();
      const targetPanel =
        (hitTarget?.panelId ? panels.find((p) => p.id === hitTarget.panelId) : null) ??
        panels.find((p) => p.focused) ??
        panels[0];

      if (targetPanel && !targetPanel.locked) {
        windowManager.focusPanel(targetPanel.id);
        this.draggingPanelId = targetPanel.id;
        this.dragMethod = 'gesture';
        this.dragOffset = { x: sx - targetPanel.bounds.x, y: sy - targetPanel.bounds.y };
        this.selectedTargetId = targetPanel.id;
        this.interactionCount += 1;
        this.recordEvent(
          'drag_start',
          targetPanel.id,
          `Grab ${targetPanel.title}`,
          cursor.screenPoint,
          'gesture',
          nowMs,
        );
        this.showFeedback('drag', `Dragging ${targetPanel.title}`, nowMs);
        return {
          interactionMode: 'dragging',
          activePriority: INTERACTION_PRIORITY.ACTIVE_DRAG,
          hoveredTargetId: this.hoveredId,
          hoveredTargetLabel: this.hoveredLabel,
          selectedTargetId: this.selectedTargetId,
          draggingPanelId: this.draggingPanelId,
          activeSliderId: null,
          scrollState: IDLE_SCROLL,
          dwellProgress: 0,
          dwellConfirmed: false,
          feedbackBanner: this.feedbackBanner,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
          commands,
        };
      } else if (targetPanel?.locked) {
        this.showFeedback('safety', `${targetPanel.title} is locked`, nowMs);
      }
    }

    if (
      mappedAction === 'click_or_drag' &&
      gesture.kind === 'pinch_select_start' &&
      hitTarget
    ) {
      // Accidental bounce guard
      if (nowMs - this.lastClickAtMs >= CLICK_COOLDOWN_MS) {
        const result = this.handleTargetActivation(
          hitTarget,
          sx,
          sy,
          cursor,
          windowManager,
          nowMs,
          'pinch',
          commands,
        );
        return {
          interactionMode: result.mode,
          activePriority:
            result.mode === 'dragging' || result.mode === 'slider_adjust'
              ? INTERACTION_PRIORITY.ACTIVE_DRAG
              : INTERACTION_PRIORITY.PINCH_SELECTION,
          hoveredTargetId: this.hoveredId,
          hoveredTargetLabel: this.hoveredLabel,
          selectedTargetId: this.selectedTargetId,
          draggingPanelId: this.draggingPanelId,
          activeSliderId: this.activeSliderId,
          scrollState: IDLE_SCROLL,
          dwellProgress: 0,
          dwellConfirmed: false,
          feedbackBanner: this.feedbackBanner,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
          commands,
        };
      }
    }

    // Discrete mapped single-shot gesture triggers (executed strictly ONCE per ACTIVATED edge)
    const isFreshActivatedEdge =
      gesture.state === 'ACTIVATED' &&
      gesture.activationTimeMs !== null &&
      gesture.activationTimeMs !== this.lastHandledActivationMs;

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 4: Two-Hand Manipulation (Expand / Shrink / Rotate / Switch Section)
    // ─────────────────────────────────────────────────────────────────────────
    const sensitivity = preferences.gestureSensitivity ?? 1;
    const isTwoHandHeld =
      gesture.isTwoHand && (gesture.state === 'ACTIVATED' || gesture.state === 'HOLDING');

    if (isTwoHandHeld) {
      const spreadDelta = gesture.movement.twoHandSpreadDelta * sensitivity;
      const rotDelta = gesture.movement.twoHandRotationDeltaDeg * sensitivity;

      if (isFreshActivatedEdge) {
        this.lastHandledActivationMs = gesture.activationTimeMs!;
        if (
          gesture.gestureName === 'two_hand_spread' ||
          gesture.gestureName === 'two_hand_pinch_zoom'
        ) {
          const fallbackSpread =
            Math.abs(spreadDelta) > 0.002
              ? spreadDelta
              : gesture.gestureName === 'two_hand_spread'
                ? 0.05 * sensitivity
                : -0.05 * sensitivity;
          commands.push({ type: 'scale_active_or_panel', spreadDelta: fallbackSpread });
          this.showFeedback(
            'nav',
            fallbackSpread >= 0 ? 'Expanding active view' : 'Shrinking active view',
            nowMs,
          );
        } else if (mappedAction === 'adjust_cursor_range_up') {
          commands.push({ type: 'adjust_range', delta: 0.08 * sensitivity });
          this.showFeedback('nav', 'Expanded reach range', nowMs);
        } else if (mappedAction === 'adjust_cursor_range_down') {
          commands.push({ type: 'adjust_range', delta: -0.08 * sensitivity });
          this.showFeedback('nav', 'Tightened reach range', nowMs);
        } else if (mappedAction === 'switch_panel_tab') {
          commands.push({ type: 'cycle_section', direction: 1 });
          this.showFeedback('nav', 'Switched section', nowMs);
        } else if (gesture.gestureName === 'two_hand_rotate') {
          const rotationDeg = Math.abs(rotDelta) > 0.5 ? rotDelta : 12 * sensitivity;
          commands.push({ type: 'rotate_active_or_effect', rotationDeltaDeg: rotationDeg });
          this.showFeedback('effect', 'Rotated active target', nowMs);
        } else if (mappedAction === 'pause_toggle') {
          commands.push({ type: 'emergency_pause' });
        }
        this.interactionCount += 1;
        this.recordEvent(
          'gesture_action',
          null,
          gesture.label,
          cursor.screenPoint,
          'gesture',
          nowMs,
        );
        return this.buildQuietResult(
          'navigating',
          INTERACTION_PRIORITY.TWO_HAND_MANIPULATION,
          0,
          false,
          commands,
        );
      }

      // Continuous live two-hand resizing & rotation driven by real tracking deltas
      if (
        (gesture.gestureName === 'two_hand_spread' ||
          gesture.gestureName === 'two_hand_pinch_zoom') &&
        Math.abs(spreadDelta) > 0.004
      ) {
        commands.push({ type: 'scale_active_or_panel', spreadDelta });
        this.showFeedback(
          'nav',
          spreadDelta >= 0 ? 'Expanding panel / object' : 'Shrinking panel / object',
          nowMs,
        );
        return this.buildQuietResult(
          'navigating',
          INTERACTION_PRIORITY.TWO_HAND_MANIPULATION,
          0,
          false,
          commands,
        );
      }

      if (gesture.gestureName === 'two_hand_rotate' && Math.abs(rotDelta) > 1.2) {
        commands.push({ type: 'rotate_active_or_effect', rotationDeltaDeg: rotDelta });
        this.showFeedback('effect', 'Rotating active target', nowMs);
        return this.buildQuietResult(
          'navigating',
          INTERACTION_PRIORITY.TWO_HAND_MANIPULATION,
          0,
          false,
          commands,
        );
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 5: Two-Finger Scrolling (smoothed, bounded to registered panel container)
    // ─────────────────────────────────────────────────────────────────────────
    if (mappedAction === 'scroll_or_navigate' && gesture.state === 'HOLDING') {
      const rawScrollY = gesture.movement.scrollDeltaY * preferences.scrollSensitivity;
      this.smoothedScrollDelta =
        this.smoothedScrollDelta * (1 - SCROLL_EMA_ALPHA) + rawScrollY * SCROLL_EMA_ALPHA;

      if (Math.abs(gesture.movement.navigationDeltaX) > 0.036 && nowMs - this.lastTwoFingerNavMs > 600) {
        this.lastTwoFingerNavMs = nowMs;
        const dir: 1 | -1 = gesture.movement.navigationDeltaX > 0 ? 1 : -1;
        commands.push({ type: 'cycle_tab', direction: dir });
        this.recordEvent(
          'navigation',
          null,
          dir > 0 ? 'Next Section' : 'Previous Section',
          cursor.screenPoint,
          'gesture',
          nowMs,
        );
        this.showFeedback('nav', dir > 0 ? 'Next tab' : 'Previous tab', nowMs);
        return {
          interactionMode: 'navigating',
          activePriority: INTERACTION_PRIORITY.NAVIGATION,
          hoveredTargetId: this.hoveredId,
          hoveredTargetLabel: this.hoveredLabel,
          selectedTargetId: this.selectedTargetId,
          draggingPanelId: null,
          activeSliderId: null,
          scrollState: IDLE_SCROLL,
          dwellProgress: 0,
          dwellConfirmed: false,
          feedbackBanner: this.feedbackBanner,
          recentInteractions: this.recentInteractions,
          interactionCount: this.interactionCount,
          commands,
        };
      }

      if (Math.abs(this.smoothedScrollDelta) >= 1.2) {
        const container = registry.findScrollContainerAt(sx, sy, hitTarget?.scrollContainerId);
        if (container) {
          container.scrollBy(this.smoothedScrollDelta);
          const velocityPxPerSec = Math.round(Math.abs(this.smoothedScrollDelta) * 60);
          const direction: 'up' | 'down' = this.smoothedScrollDelta > 0 ? 'down' : 'up';
          this.scrollState = {
            active: true,
            direction,
            velocityPxPerSec,
            containerId: container.id,
          };
          this.showFeedback(
            'scroll',
            `Scrolling ${direction} (${velocityPxPerSec}px/s)`,
            nowMs,
          );
          return {
            interactionMode: 'scrolling',
            activePriority: INTERACTION_PRIORITY.SCROLLING,
            hoveredTargetId: this.hoveredId,
            hoveredTargetLabel: this.hoveredLabel,
            selectedTargetId: this.selectedTargetId,
            draggingPanelId: null,
            activeSliderId: null,
            scrollState: this.scrollState,
            dwellProgress: 0,
            dwellConfirmed: false,
            feedbackBanner: this.feedbackBanner,
            recentInteractions: this.recentInteractions,
            interactionCount: this.interactionCount,
            commands,
          };
        }
      }
    } else {
      // Stop scrolling immediately when gesture ends
      this.smoothedScrollDelta = 0;
      this.scrollState = IDLE_SCROLL;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 6: Navigation (Discrete single-hand actions + optional Head Navigation)
    // ─────────────────────────────────────────────────────────────────────────
    if (isFreshActivatedEdge && !gesture.isTwoHand) {
      if (mappedAction === 'toggle_controls') {
        this.lastHandledActivationMs = gesture.activationTimeMs!;
        commands.push({ type: 'toggle_nav_menu' });
        this.interactionCount += 1;
        this.recordEvent(
          'navigation',
          null,
          'Toggle Quick Navigation',
          cursor.screenPoint,
          'gesture',
          nowMs,
        );
        this.showFeedback('nav', 'Toggled Navigation', nowMs);
        return this.buildQuietResult('navigating', INTERACTION_PRIORITY.NAVIGATION, 0, false, commands);
      }

      if (mappedAction === 'confirm_target') {
        this.lastHandledActivationMs = gesture.activationTimeMs!;
        if (hitTarget) {
          this.handleTargetActivation(
            hitTarget,
            sx,
            sy,
            cursor,
            windowManager,
            nowMs,
            'gesture',
            commands,
          );
        } else {
          commands.push({ type: 'confirm_target', targetId: this.selectedTargetId });
        }
        return this.buildQuietResult('selecting', INTERACTION_PRIORITY.PINCH_SELECTION, 0, false, commands);
      }

      if (mappedAction === 'pause_toggle') {
        this.lastHandledActivationMs = gesture.activationTimeMs!;
        commands.push({ type: 'emergency_pause' });
        this.showFeedback('safety', 'Emergency Pause Engaged', nowMs);
        return this.buildQuietResult('paused', INTERACTION_PRIORITY.EMERGENCY_PAUSE, 0, false, commands);
      }
    }

    if (
      preferences.enableHeadNavigation &&
      headPose.available &&
      !pendingConfirmation &&
      nowMs - this.lastHeadNavMs > HEAD_NAV_COOLDOWN_MS
    ) {
      const yaw = headPose.orientation.yaw;
      const pitch = headPose.orientation.pitch;
      if (Math.abs(yaw) > 22) {
        this.lastHeadNavMs = nowMs;
        const dir: 1 | -1 = yaw > 0 ? 1 : -1;
        commands.push({ type: 'cycle_section', direction: dir });
        this.interactionCount += 1;
        this.recordEvent(
          'navigation',
          null,
          dir > 0 ? 'Head Right → Next Section' : 'Head Left → Prev Section',
          cursor.screenPoint,
          'head',
          nowMs,
        );
        this.showFeedback('nav', dir > 0 ? 'Head Turn → Next Section' : 'Head Turn → Prev Section', nowMs);
        return this.buildQuietResult('navigating', INTERACTION_PRIORITY.NAVIGATION, 0, false, commands);
      }
      if (pitch > 20) {
        this.lastHeadNavMs = nowMs;
        commands.push({ type: 'toggle_nav_menu' });
        this.interactionCount += 1;
        this.recordEvent(
          'navigation',
          null,
          'Head Tilt → Quick Nav',
          cursor.screenPoint,
          'head',
          nowMs,
        );
        this.showFeedback('nav', 'Head Navigation Menu', nowMs);
        return this.buildQuietResult('navigating', INTERACTION_PRIORITY.NAVIGATION, 0, false, commands);
      }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PRIORITY 7: Normal Cursor Movement & Hover Dwell Confirmation
    // ─────────────────────────────────────────────────────────────────────────
    let dwellProgress = 0;
    let dwellConfirmed = false;

    if (
      hitTarget &&
      preferences.enableDwellSelect &&
      !gesture.isPinching &&
      hitTarget.type !== 'panel_handle' &&
      hitTarget.type !== 'slider'
    ) {
      const elapsed = Math.max(0, nowMs - this.hoverStartedMs);
      dwellProgress = Math.min(1, elapsed / Math.max(500, preferences.dwellDurationMs));

      if (dwellProgress >= 1 && !this.dwellTriggeredForHover) {
        this.dwellTriggeredForHover = true;
        dwellConfirmed = true;
        this.handleTargetActivation(
          hitTarget,
          sx,
          sy,
          cursor,
          windowManager,
          nowMs,
          'dwell',
          commands,
        );
      }
    }

    const mode: AirInteractionMode = gesture.isPinching
      ? 'selecting'
      : hitTarget
        ? 'hovering'
        : 'idle';

    return this.buildQuietResult(
      mode,
      INTERACTION_PRIORITY.CURSOR_MOVE,
      dwellProgress,
      dwellConfirmed,
      commands,
    );
  }

  private handleTargetActivation(
    target: AirInteractionTarget,
    sx: number,
    sy: number,
    cursor: AirCursorCoordinates,
    windowManager: AirWindowManager,
    nowMs: number,
    triggerMethod: 'pinch' | 'dwell' | 'gesture',
    commands: CoordinatorCommand[],
  ): { mode: AirInteractionMode } {
    this.selectedTargetId = target.id;
    this.dwellTriggeredForHover = true;

    // 1. Panel Drag Handle -> Start dragging panel (unless locked)
    if (target.type === 'panel_handle' && target.panelId) {
      const panel = windowManager.getPanels().find((p) => p.id === target.panelId);
      if (panel) {
        if (panel.locked) {
          this.showFeedback('safety', `${panel.title} is locked`, nowMs);
          return { mode: 'locked' };
        }
        windowManager.focusPanel(panel.id);
        this.draggingPanelId = panel.id;
        this.dragMethod = 'pinch';
        this.dragOffset = { x: sx - panel.bounds.x, y: sy - panel.bounds.y };
        this.recordEvent('drag_start', panel.id, panel.title, cursor.screenPoint, triggerMethod, nowMs);
        this.showFeedback('drag', `Dragging ${panel.title}`, nowMs);
        return { mode: 'dragging' };
      }
    }

    // 2. Slider Control -> Start continuous finger-tracking slider scrub
    if (target.type === 'slider' && target.sliderConfig) {
      this.activeSliderId = target.id;
      const cfg = target.sliderConfig;
      const norm = Math.max(0, Math.min(1, (sx - target.rect.x) / Math.max(1, target.rect.width)));
      const rawVal = cfg.min + norm * (cfg.max - cfg.min);
      const stepped = Math.round(rawVal / cfg.step) * cfg.step;
      const clamped = Math.max(cfg.min, Math.min(cfg.max, Number(stepped.toFixed(4))));
      this.lastSliderValue = clamped;
      target.onSliderChange?.(clamped);
      this.recordEvent(
        'slider_change',
        target.id,
        target.label,
        cursor.screenPoint,
        triggerMethod,
        nowMs,
        `${clamped}${cfg.unit ?? ''}`,
      );
      this.showFeedback('slider', `${target.label}: ${clamped}${cfg.unit ?? ''}`, nowMs);
      return { mode: 'slider_adjust' };
    }

    // 3. Destructive Action -> Route to confirmation dialog instead of firing immediately
    if (target.destructive) {
      const confirmation: AirPendingConfirmation = {
        id: `confirm-${Math.round(nowMs)}`,
        targetId: target.id,
        label: target.label,
        description:
          target.destructiveDescription ??
          `Confirm "${target.label}" before applying this action.`,
        requestedAtMs: nowMs,
      };
      commands.push({ type: 'request_confirmation', confirmation });
      this.recordEvent(
        'confirmation_requested',
        target.id,
        target.label,
        cursor.screenPoint,
        triggerMethod,
        nowMs,
      );
      this.showFeedback('safety', `Confirm: ${target.label}`, nowMs);
      return { mode: 'selecting' };
    }

    // 4. Deliberate Double-Click check vs Standard Single-Click
    const elapsedSinceLast = nowMs - this.lastClickAtMs;
    const isDoubleClick =
      target.id === this.lastClickTargetId &&
      elapsedSinceLast >= DOUBLE_CLICK_MIN_MS &&
      elapsedSinceLast <= DOUBLE_CLICK_MAX_MS &&
      typeof target.onDoubleActivate === 'function';

    this.lastClickTargetId = target.id;
    this.lastClickAtMs = nowMs;
    this.interactionCount += 1;

    if (isDoubleClick) {
      target.onDoubleActivate?.();
      this.recordEvent(
        'double_click',
        target.id,
        target.label,
        cursor.screenPoint,
        triggerMethod,
        nowMs,
      );
      this.showFeedback('double_click', `Double-clicked ${target.label}`, nowMs);
      return { mode: 'selecting' };
    }

    target.onActivate?.();
    this.recordEvent(
      'select_confirm',
      target.id,
      target.label,
      cursor.screenPoint,
      triggerMethod,
      nowMs,
    );
    this.showFeedback(
      target.type === 'effect_card' ? 'effect' : 'click',
      target.type === 'effect_card' ? `Effect: ${target.label}` : `Selected ${target.label}`,
      nowMs,
    );
    return { mode: 'selecting' };
  }

  private buildQuietResult(
    interactionMode: AirInteractionMode,
    activePriority: AirInteractionPriority,
    dwellProgress: number,
    dwellConfirmed: boolean,
    commands: readonly CoordinatorCommand[],
  ): AirInteractionTickResult {
    return {
      interactionMode,
      activePriority,
      hoveredTargetId: this.hoveredId,
      hoveredTargetLabel: this.hoveredLabel,
      selectedTargetId: this.selectedTargetId,
      draggingPanelId: this.draggingPanelId,
      activeSliderId: this.activeSliderId,
      scrollState: this.scrollState,
      dwellProgress,
      dwellConfirmed,
      feedbackBanner: this.feedbackBanner,
      recentInteractions: this.recentInteractions,
      interactionCount: this.interactionCount,
      commands,
    };
  }

  private recordEvent(
    kind: AirInteractionEvent['kind'],
    targetId: string | null,
    targetLabel: string | null,
    screenPoint: AirCursorCoordinates['screenPoint'],
    triggerMethod: AirInteractionEvent['triggerMethod'],
    timestampMs: number,
    detail?: string,
  ): void {
    const ev: AirInteractionEvent = {
      id: `${Math.round(timestampMs)}-${Math.random().toString(36).slice(2, 7)}`,
      kind,
      targetId,
      targetLabel,
      screenPoint,
      triggerMethod,
      timestampMs,
      detail,
    };
    this.recentInteractions = [ev, ...this.recentInteractions].slice(0, MAX_INTERACTION_LOG);
  }
}
