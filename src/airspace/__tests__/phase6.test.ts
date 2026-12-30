import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirInteractionEngine,
  AirInteractionRegistry,
  AirWindowManager,
  DEFAULT_AIRSPACE_PREFERENCES,
  INTERACTION_PRIORITY,
  PlayCamMediaPlayer,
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
    activeHand: 'Both',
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

test('AirWindowManager supports resize, scaleFocusedPanel, locking, visibility, selection, z-order, and restoreAllPanels', () => {
  const wm = new AirWindowManager(1440, 900);
  const initial = wm.getPanels();
  assert.equal(initial.length, 4);

  const controls = wm.getPanel('panel-controls')!;
  assert.equal(controls.visible, true);
  assert.equal(controls.focused, true);
  assert.equal(controls.selected, true);

  // Navigation panel starts hidden for a clean spacious workspace
  assert.equal(wm.getPanel('panel-navigation')!.visible, false);

  // Resize & clamp bounds
  wm.resizePanel('panel-controls', 440, 540);
  assert.equal(wm.getPanel('panel-controls')!.bounds.width, 440);
  assert.equal(wm.getPanel('panel-controls')!.bounds.height, 540);

  // Scale focused panel
  wm.scaleFocusedPanel(40, -20);
  assert.equal(wm.getPanel('panel-controls')!.bounds.width, 480);
  assert.equal(wm.getPanel('panel-controls')!.bounds.height, 520);

  // Extreme resize clamps safely
  wm.resizePanel('panel-controls', 9999, 10);
  assert.equal(wm.getPanel('panel-controls')!.bounds.width, 560);
  assert.equal(wm.getPanel('panel-controls')!.bounds.height, 120);

  // Lock blocks both move and resize
  wm.toggleLockPanel('panel-controls');
  const beforeLock = wm.getPanel('panel-controls')!.bounds;
  wm.movePanel('panel-controls', 50, 80);
  wm.resizePanel('panel-controls', 320, 300);
  wm.scaleFocusedPanel(50, 50);
  const afterLock = wm.getPanel('panel-controls')!.bounds;
  assert.deepEqual(afterLock, beforeLock);

  // Visibility & restoreAllPanels
  wm.setPanelVisible('panel-monitor', false);
  assert.equal(wm.getPanel('panel-monitor')!.visible, false);
  wm.restoreAllPanels();
  assert.ok(wm.getPanels().every((p) => p.visible && !p.minimized));

  // Focus elevates z-index above siblings
  wm.focusPanel('panel-diagnostics');
  const diag = wm.getPanel('panel-diagnostics')!;
  const maxOtherZ = Math.max(
    ...wm
      .getPanels()
      .filter((p) => p.id !== 'panel-diagnostics')
      .map((p) => p.zIndex),
  );
  assert.ok(diag.zIndex > maxOtherZ);
  assert.equal(diag.selected, true);
});

test('PlayCamMediaPlayer handles play/pause, tick progress, auto-advance, seek, prev/next wrap, and volume clamp in Node', () => {
  const player = new PlayCamMediaPlayer();
  const s0 = player.getState();
  assert.equal(s0.tracks.length, 4);
  assert.equal(s0.isPlaying, false);
  assert.equal(s0.currentTrackIndex, 0);

  player.play();
  assert.equal(player.getState().isPlaying, true);

  player.tick(2.5);
  assert.equal(player.getState().progressSec, 2.5);

  // Volume clamping
  player.setVolume(1.8);
  assert.equal(player.getState().volume, 1);
  player.setVolume(-0.4);
  assert.equal(player.getState().volume, 0);

  // Seek clamping
  player.seek(9999);
  assert.equal(player.getState().progressSec, s0.durationSec);
  player.seek(10);
  assert.equal(player.getState().progressSec, 10);

  // Previous when >4s rewinds to 0; when <=4s wraps to last track
  player.previous();
  assert.equal(player.getState().progressSec, 0);
  assert.equal(player.getState().currentTrackIndex, 0);
  player.previous();
  assert.equal(player.getState().currentTrackIndex, 3);

  // Next wraps back to 0
  player.next();
  assert.equal(player.getState().currentTrackIndex, 0);

  // Auto-advance at end of track
  player.seek(s0.durationSec - 1);
  player.tick(2);
  assert.equal(player.getState().currentTrackIndex, 1);

  player.pause();
  assert.equal(player.getState().isPlaying, false);
  player.dispose();
});

test('Coordinator emits real two-hand expand/shrink/rotate commands and blocks dragging locked panels', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);

  // 1. Two-hand spread emits scale_active_or_panel using real spread delta
  const spreadRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360, true, false),
    gesture: makeGesture({
      gestureName: 'two_hand_spread',
      state: 'ACTIVATED',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0.12,
        twoHandRotationDeltaDeg: 0,
        holdDurationMs: 0,
        pinchClassification: 'none',
        scrollDeltaY: 0,
        navigationDeltaX: 0,
      },
    }),
    headPose: IDLE_HEAD,
    preferences: { ...DEFAULT_AIRSPACE_PREFERENCES, gestureSensitivity: 1.5 },
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });
  assert.equal(spreadRes.activePriority, INTERACTION_PRIORITY.TWO_HAND_MANIPULATION);
  const scaleCmd = spreadRes.commands.find((c) => c.type === 'scale_active_or_panel');
  assert.ok(scaleCmd && scaleCmd.type === 'scale_active_or_panel');
  assert.ok(Math.abs(scaleCmd.spreadDelta - 0.18) < 0.001);

  // 2. Sustained two-hand shrink (HOLDING) emits negative scale delta
  const shrinkRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360, true, false),
    gesture: makeGesture({
      gestureName: 'two_hand_pinch_zoom',
      state: 'HOLDING',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: -0.08,
        twoHandRotationDeltaDeg: 0,
        holdDurationMs: 250,
        pinchClassification: 'none',
        scrollDeltaY: 0,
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
    nowMs: 1250,
  });
  const shrinkCmd = shrinkRes.commands.find((c) => c.type === 'scale_active_or_panel');
  assert.ok(shrinkCmd && shrinkCmd.type === 'scale_active_or_panel' && shrinkCmd.spreadDelta < 0);

  // 3. Two-hand rotate emits rotate_active_or_effect
  const rotateRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360, true, false),
    gesture: makeGesture({
      gestureName: 'two_hand_rotate',
      state: 'ACTIVATED',
      isTwoHand: true,
      activationTimeMs: 1500,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0,
        twoHandRotationDeltaDeg: 18,
        holdDurationMs: 0,
        pinchClassification: 'none',
        scrollDeltaY: 0,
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
    nowMs: 1500,
  });
  const rotCmd = rotateRes.commands.find((c) => c.type === 'rotate_active_or_effect');
  assert.ok(rotCmd && rotCmd.type === 'rotate_active_or_effect' && rotCmd.rotationDeltaDeg === 18);

  // 4. Head navigation switches sections after activation delay
  const headPoseLeft = {
    available: true,
    source: 'matrix' as const,
    orientation: { pitch: 0, yaw: -26, roll: 0 },
    relativeOrientation: { pitch: 0, yaw: -26, roll: 0 },
    normalizedX: -0.65,
    normalizedY: 0,
    direction: 'Left' as const,
    confidence: 0.9,
  };
  const headPrefs = { ...DEFAULT_AIRSPACE_PREFERENCES, enableHeadNavigation: true };
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE' }),
    headPose: headPoseLeft,
    preferences: headPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3000,
  });
  const headRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360, true, false),
    gesture: makeGesture({ gestureName: 'none', state: 'IDLE' }),
    headPose: headPoseLeft,
    preferences: headPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3320,
  });
  assert.ok(headRes.commands.some((c) => c.type === 'cycle_section' && c.direction === -1));

  // 5. Locked panel cannot be dragged by panel_handle pinch OR closed-fist grab_workspace_drag
  const panel = wm.getPanel('panel-controls')!;
  wm.toggleLockPanel('panel-controls');
  registry.register({
    id: 'drag-panel-controls',
    label: 'Move Active Workspace',
    type: 'panel_handle',
    panelId: 'panel-controls',
    rect: { x: panel.bounds.x, y: panel.bounds.y, width: 200, height: 32 },
    enabled: true,
    priority: 2,
  });

  const pinchLocked = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(panel.bounds.x + 20, panel.bounds.y + 12, true, true),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'ACTIVATED',
      isPinching: true,
      kind: 'pinch_select_start',
      activationTimeMs: 4000,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 4000,
  });
  assert.equal(pinchLocked.interactionMode, 'locked');
  assert.equal(pinchLocked.draggingPanelId, null);

  const grabLocked = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(panel.bounds.x + 20, panel.bounds.y + 12, true, false),
    gesture: makeGesture({
      gestureName: 'closed_fist',
      state: 'ACTIVATED',
      activationTimeMs: 4500,
    }),
    headPose: IDLE_HEAD,
    preferences: DEFAULT_AIRSPACE_PREFERENCES,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 4500,
  });
  assert.equal(grabLocked.draggingPanelId, null);
});

test('EffectManager updates range, toggle, and select parameters dynamically', () => {
  const manager = createDefaultEffectManager();
  const xray = manager.activate('xray', 1280, 720);
  assert.ok(xray);

  const rangeParam = xray.parameters.find((p) => p.kind === 'range');
  const toggleParam = xray.parameters.find((p) => p.kind === 'toggle');
  const selectParam = xray.parameters.find((p) => p.kind === 'select');

  if (rangeParam) {
    manager.setParameter('xray', rangeParam.key, rangeParam.max);
    assert.equal(manager.getSettings('xray')?.[rangeParam.key], rangeParam.max);
  }
  if (toggleParam) {
    const next = !toggleParam.defaultValue;
    manager.setParameter('xray', toggleParam.key, next);
    assert.equal(manager.getSettings('xray')?.[toggleParam.key], next);
  }
  if (selectParam && selectParam.options.length > 1) {
    const nextOpt = selectParam.options[1].value;
    manager.setParameter('xray', selectParam.key, nextOpt);
    assert.equal(manager.getSettings('xray')?.[selectParam.key], nextOpt);
  }

  manager.dispose();
});
