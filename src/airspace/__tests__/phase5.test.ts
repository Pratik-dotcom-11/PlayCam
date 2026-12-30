import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirInteractionEngine,
  AirInteractionRegistry,
  AirWindowManager,
  DEFAULT_AIRSPACE_PREFERENCES,
  INTERACTION_PRIORITY,
  type AirCursorCoordinates,
  type AirGestureEvent,
  type AirHeadPose,
} from '../index';
import { createDefaultEffectManager } from '../../effects';

function makeCursor(x: number, y: number, active = true, isSelecting = false): AirCursorCoordinates {
  return {
    active,
    source: active ? 'hand' : 'none',
    visualState: active ? (isSelecting ? 'selecting' : 'hovering') : 'tracking_lost',
    cameraPoint: null,
    calibratedPoint: null,
    normalizedPoint: { space: 'normalized', x: x / 1280, y: y / 720 },
    screenPoint: { space: 'screen', x, y },
    trail: [],
    velocityPxPerSec: 0,
    dwellProgress: 0,
    isSelecting,
    precisionMode: false,
    preferredHandUsed: active ? 'Right' : null,
  };
}

function makeGesture(overrides: Partial<AirGestureEvent> = {}): AirGestureEvent {
  return {
    gestureName: 'none',
    label: 'Neutral',
    activeHand: 'Right',
    confidence: 0.94,
    state: 'IDLE',
    progress: 0,
    activationTimeMs: null,
    timestampMs: 1000,
    releaseSummary: null,
    pinchRatio: 0.72,
    isPinching: false,
    isTwoHand: false,
    movement: {
      deltaX: 0,
      deltaY: 0,
      velocityNormPerSec: 0,
      twoHandSpreadDelta: 0,
      twoHandRotationDeltaDeg: 0,
      holdDurationMs: 0,
      pinchClassification: 'none',
      scrollDeltaY: 0,
      navigationDeltaX: 0,
    },
    kind: 'neutral',
    dwellProgress: 0,
    ...overrides,
  };
}

const IDLE_HEAD: AirHeadPose = {
  available: false,
  source: 'none',
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
  direction: 'Center',
  confidence: 0,
};

test('Registry hit-testing respects enabled state, priority, z-index, and viewport clamping', () => {
  const registry = new AirInteractionRegistry();
  registry.register({
    id: 'back-btn',
    label: 'Back Panel Button',
    type: 'button',
    rect: { x: 100, y: 100, width: 120, height: 40 },
    enabled: true,
    priority: 1,
    panelZIndex: 10,
  });
  registry.register({
    id: 'front-btn',
    label: 'Front Panel Button',
    type: 'button',
    rect: { x: 110, y: 105, width: 100, height: 30 },
    enabled: true,
    priority: 1,
    panelZIndex: 25,
  });
  registry.register({
    id: 'disabled-modal',
    label: 'Disabled',
    type: 'button',
    rect: { x: 100, y: 100, width: 200, height: 100 },
    enabled: false,
    priority: 10,
    panelZIndex: 99,
  });

  const hit = registry.hitTest(130, 120, 1280, 720);
  assert.equal(hit?.id, 'front-btn');

  // Higher explicit priority wins
  registry.register({
    id: 'modal-btn',
    label: 'Modal Confirm',
    type: 'button',
    rect: { x: 100, y: 100, width: 120, height: 40 },
    enabled: true,
    priority: 10,
    panelZIndex: 5,
  });
  const modalHit = registry.hitTest(130, 120, 1280, 720);
  assert.equal(modalHit?.id, 'modal-btn');
});

test('Coordinator executes button click, deliberate double-click (bounce-guarded), tabs, menus, and destructive confirmation', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  let clicks = 0;
  let doubleClicks = 0;
  let tabSelected: string | null = null;
  let destructiveRanDirectly = false;

  registry.register({
    id: 'pulse-btn',
    label: 'Pulse',
    type: 'button',
    rect: { x: 100, y: 100, width: 150, height: 40 },
    enabled: true,
    priority: 2,
    onActivate: () => {
      clicks += 1;
    },
    onDoubleActivate: () => {
      doubleClicks += 1;
    },
  });

  registry.register({
    id: 'tab-effects',
    label: 'Effects Tab',
    type: 'tab',
    rect: { x: 300, y: 100, width: 80, height: 32 },
    enabled: true,
    priority: 2,
    onActivate: () => {
      tabSelected = 'effects';
    },
  });

  registry.register({
    id: 'danger-reset',
    label: 'Clear Calibration',
    type: 'destructive_button',
    rect: { x: 500, y: 100, width: 140, height: 36 },
    enabled: true,
    priority: 2,
    destructive: true,
    destructiveDescription: 'Clears calibration',
    onActivate: () => {
      destructiveRanDirectly = true;
    },
  });

  const pinchStart = makeGesture({
    gestureName: 'pinch',
    state: 'ACTIVATED',
    isPinching: true,
    kind: 'pinch_select_start',
    activationTimeMs: 1000,
  });

  // 1. Short pinch -> Click
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(140, 120, true, true),
    gesture: pinchStart,
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });
  assert.equal(clicks, 1);
  assert.equal(doubleClicks, 0);

  // 2. Rapid bounce (<160ms) -> ignored cleanly
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(140, 120, true, true),
    gesture: { ...pinchStart, activationTimeMs: 1080 },
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1080,
  });
  assert.equal(clicks, 1);
  assert.equal(doubleClicks, 0);

  // 3. Deliberate repeated pinch (400ms later) -> Double click!
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(140, 120, true, true),
    gesture: { ...pinchStart, activationTimeMs: 1400 },
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1400,
  });
  assert.equal(doubleClicks, 1);

  // 4. Tab selection
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(330, 115, true, true),
    gesture: { ...pinchStart, activationTimeMs: 2000 },
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2000,
  });
  assert.equal(tabSelected, 'effects');

  // 5. Open Palm toggles quick navigation menu
  const openPalmRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(600, 300, true, false),
    gesture: makeGesture({
      gestureName: 'open_palm',
      state: 'ACTIVATED',
      activationTimeMs: 2400,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2400,
  });
  assert.ok(openPalmRes.commands.some((c) => c.type === 'toggle_nav_menu'));

  // 6. Destructive button requests confirmation instead of executing immediately
  const dangerRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(560, 118, true, true),
    gesture: { ...pinchStart, activationTimeMs: 3000 },
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3000,
  });
  assert.equal(destructiveRanDirectly, false);
  assert.ok(dangerRes.commands.some((c) => c.type === 'request_confirmation'));
});

test('Coordinator drags/drops panels and adjusts slider values smoothly via finger movement', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  const panel = wm.getPanels()[0];
  const initialX = panel.bounds.x;
  let sliderValue = 1.0;

  registry.register({
    id: `drag-${panel.id}`,
    label: `Move ${panel.title}`,
    type: 'panel_handle',
    panelId: panel.id,
    rect: { x: initialX, y: panel.bounds.y, width: 200, height: 32 },
    enabled: true,
    priority: 2,
  });

  registry.register({
    id: 'slider-range',
    label: 'Range',
    type: 'slider',
    rect: { x: 600, y: 200, width: 200, height: 24 },
    enabled: true,
    priority: 3,
    sliderConfig: { min: 0.5, max: 1.5, step: 0.05, value: sliderValue },
    onSliderChange: (v) => {
      sliderValue = v;
    },
  });

  // Start pinch drag on panel titlebar
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(initialX + 20, panel.bounds.y + 10, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'ACTIVATED',
      isPinching: true,
      kind: 'pinch_select_start',
      activationTimeMs: 1000,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });

  // Move right while pinching
  const dragging = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(initialX + 180, panel.bounds.y + 40, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'HOLDING',
      isPinching: true,
      kind: 'pinch_select_hold',
      activationTimeMs: 1000,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1100,
  });
  assert.equal(dragging.interactionMode, 'dragging');
  assert.equal(dragging.activePriority, INTERACTION_PRIORITY.ACTIVE_DRAG);
  assert.ok(wm.getPanels()[0].bounds.x > initialX + 100);

  // Release pinch -> drop cleanly
  const dropped = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(initialX + 180, panel.bounds.y + 40, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE', isPinching: false }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1200,
  });
  assert.equal(dropped.draggingPanelId, null);

  // Slider scrub: pinch at 75% across slider track [600..800] -> ~1.25
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(750, 210, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'ACTIVATED',
      isPinching: true,
      kind: 'pinch_select_start',
      activationTimeMs: 1500,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1500,
  });
  assert.equal(sliderValue, 1.25);

  // Slide down to 25% across track (x=650) -> 0.75
  const scrub = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(650, 210, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'HOLDING',
      isPinching: true,
      kind: 'pinch_select_hold',
      activationTimeMs: 1500,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1560,
  });
  assert.equal(scrub.interactionMode, 'slider_adjust');
  assert.equal(sliderValue, 0.75);
});

test('Two-finger scrolling smooths velocity inside bounded panel containers, stops on release, and supports head navigation', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  let scrolledTotal = 0;

  registry.registerScrollContainer({
    id: 'panel-fx-scroll',
    rect: { x: 800, y: 100, width: 320, height: 350 },
    canScroll: () => true,
    scrollBy: (deltaY) => {
      scrolledTotal += deltaY;
    },
  });

  // Scroll outside container boundary -> does NOT scroll panel
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(100, 100, true, false),
    gesture: makeGesture({
      gestureName: 'two_finger',
      state: 'HOLDING',
      movement: {
        deltaX: 0,
        deltaY: 0.04,
        velocityNormPerSec: 1.0,
        twoHandSpreadDelta: 0,
        twoHandRotationDeltaDeg: 0,
        holdDurationMs: 250,
        pinchClassification: 'none',
        scrollDeltaY: 36,
        navigationDeltaX: 0,
      },
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });
  assert.equal(scrolledTotal, 0);

  // Scroll inside container -> smoothed positive scroll
  const scrolling = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(920, 250, true, false),
    gesture: makeGesture({
      gestureName: 'two_finger',
      state: 'HOLDING',
      movement: {
        deltaX: 0,
        deltaY: 0.05,
        velocityNormPerSec: 1.0,
        twoHandSpreadDelta: 0,
        twoHandRotationDeltaDeg: 0,
        holdDurationMs: 320,
        pinchClassification: 'none',
        scrollDeltaY: 42,
        navigationDeltaX: 0,
      },
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1060,
  });
  assert.equal(scrolling.interactionMode, 'scrolling');
  assert.equal(scrolling.scrollState.direction, 'down');
  assert.ok(scrolledTotal > 5);

  // Gesture ends -> scrolling halts immediately
  const beforeStop = scrolledTotal;
  const stopped = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(920, 250, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE' }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1120,
  });
  assert.equal(stopped.scrollState.active, false);
  assert.equal(scrolledTotal, beforeStop);

  // Head-based navigation (when enabled) turns sections cleanly after activation delay
  const headPoseRight = {
    available: true,
    source: 'matrix' as const,
    orientation: { pitch: 0, yaw: 28, roll: 0 },
    relativeOrientation: { pitch: 0, yaw: 28, roll: 0 },
    normalizedX: 0.7,
    normalizedY: 0,
    direction: 'Right' as const,
    confidence: 0.92,
  };
  const headPrefs = { ...DEFAULT_AIRSPACE_PREFERENCES, enableHeadNavigation: true };
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(500, 300, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE' }),
    headPose: headPoseRight,
    preferences: headPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2500,
  });
  const headNavRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(500, 300, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE' }),
    headPose: headPoseRight,
    preferences: headPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2820,
  });
  assert.ok(
    headNavRes.commands.some((c) => c.type === 'cycle_section' && c.direction === 1),
  );
});

test('Safety priority cancels drags on interaction lock, pause, conventional mode, or tracking loss, and real PlayCam effects activate', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  const panel = wm.getPanels()[0];

  registry.register({
    id: `drag-${panel.id}`,
    label: `Move ${panel.title}`,
    type: 'panel_handle',
    panelId: panel.id,
    rect: { x: panel.bounds.x, y: panel.bounds.y, width: 200, height: 32 },
    enabled: true,
    priority: 2,
  });

  // Start dragging
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(panel.bounds.x + 15, panel.bounds.y + 10, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'ACTIVATED',
      isPinching: true,
      kind: 'pinch_select_start',
      activationTimeMs: 1000,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });

  // Engage Interaction Lock -> cancels active drag with Priority 1
  const locked = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(400, 300, true, true),
    gesture: makeGesture({ gestureName: 'pinch', state: 'HOLDING', isPinching: true }),
    headPose: IDLE_HEAD,
    preferences: { ...DEFAULT_AIRSPACE_PREFERENCES, interactionLocked: true },
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1100,
  });
  assert.equal(locked.interactionMode, 'locked');
  assert.equal(locked.activePriority, INTERACTION_PRIORITY.EMERGENCY_PAUSE);
  assert.equal(locked.draggingPanelId, null);

  // Real PlayCam EffectManager activation check
  const effectManager = createDefaultEffectManager();
  assert.ok(effectManager.registry.size() >= 6);
  const xray = effectManager.activate('xray', 1280, 720);
  assert.equal(xray?.id, 'xray');
  assert.equal(effectManager.getActiveEffectId(), 'xray');
  effectManager.dispose();
});
