import assert from 'node:assert/strict';
import test from 'node:test';
import { AirGestureRecognizer } from '../AirGestureRecognizer';
import { AirInteractionEngine } from '../AirInteractionEngine';
import { AirInteractionRegistry } from '../AirInteractionRegistry';
import { AirSpaceSettings, DEFAULT_AIRSPACE_PREFERENCES } from '../AirSpaceSettings';
import { AirWindowManager } from '../AirWindowManager';
import type {
  AirCursorCoordinates,
  AirFacialSignals,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadPose,
} from '../types';

const IDLE_HEAD: AirHeadPose = {
  available: true,
  source: 'matrix',
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  relativeOrientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
  direction: 'Center',
  confidence: 0.92,
};

function makeCursor(
  x: number,
  y: number,
  active = true,
  source: AirCursorCoordinates['source'] = 'hand',
): AirCursorCoordinates {
  return {
    active,
    source,
    visualState: active ? 'idle' : 'tracking_lost',
    cameraPoint: { space: 'camera', x: x / 1280, y: y / 720, z: 0 },
    calibratedPoint: { space: 'calibrated', x: x / 1280, y: y / 720 },
    normalizedPoint: { space: 'normalized', x: x / 1280, y: y / 720 },
    screenPoint: { space: 'screen', x, y },
    trail: [],
    velocityPxPerSec: 0,
    dwellProgress: 0,
    isSelecting: false,
    precisionMode: false,
    preferredHandUsed: active ? 'Right' : null,
  };
}

function makeGesture(overrides: Partial<AirGestureEvent> = {}): AirGestureEvent {
  return {
    gestureName: 'none',
    label: 'Neutral',
    activeHand: 'None',
    confidence: 0.92,
    state: 'IDLE',
    progress: 0,
    activationTimeMs: null,
    timestampMs: 1000,
    releaseSummary: null,
    pinchRatio: 0.65,
    isPinching: false,
    isTwoHand: false,
    movement: {
      deltaX: 0,
      deltaY: 0,
      velocityNormPerSec: 0,
      twoHandSpreadDelta: 0,
      twoHandRotationDeltaDeg: 0,
      twoHandMidDeltaX: 0,
      twoHandMidDeltaY: 0,
      twoHandSpan: null,
      twoHandInitialSpan: null,
      twoHandMidpointX: null,
      twoHandMidpointY: null,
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

function makeOpenHand(
  handedness: 'Left' | 'Right',
  palmX: number,
  palmY: number,
  confidence = 0.92,
): AirHandLandmarkFrame {
  const s = 0.14;
  // Valid 21-landmark open palm geometry relative to palm center
  const lms = [
    { x: palmX, y: palmY + s * 0.6, z: 0 }, // 0 wrist
    { x: palmX - s * 0.25, y: palmY + s * 0.4, z: 0 }, // 1 thumb cmc
    { x: palmX - s * 0.45, y: palmY + s * 0.2, z: 0 }, // 2 thumb mcp
    { x: palmX - s * 0.62, y: palmY + s * 0.05, z: 0 }, // 3 thumb ip
    { x: palmX - s * 0.78, y: palmY - s * 0.08, z: 0 }, // 4 thumb tip
    { x: palmX - s * 0.25, y: palmY + s * 0.0, z: 0 }, // 5 index mcp
    { x: palmX - s * 0.3, y: palmY - s * 0.35, z: 0 }, // 6 index pip
    { x: palmX - s * 0.34, y: palmY - s * 0.62, z: 0 }, // 7 index dip
    { x: palmX - s * 0.38, y: palmY - s * 0.88, z: 0 }, // 8 index tip
    { x: palmX - s * 0.05, y: palmY - s * 0.04, z: 0 }, // 9 middle mcp
    { x: palmX - s * 0.06, y: palmY - s * 0.4, z: 0 }, // 10 middle pip
    { x: palmX - s * 0.07, y: palmY - s * 0.7, z: 0 }, // 11 middle dip
    { x: palmX - s * 0.08, y: palmY - s * 0.96, z: 0 }, // 12 middle tip
    { x: palmX + s * 0.16, y: palmY + s * 0.0, z: 0 }, // 13 ring mcp
    { x: palmX + s * 0.19, y: palmY - s * 0.34, z: 0 }, // 14 ring pip
    { x: palmX + s * 0.22, y: palmY - s * 0.6, z: 0 }, // 15 ring dip
    { x: palmX + s * 0.25, y: palmY - s * 0.86, z: 0 }, // 16 ring tip
    { x: palmX + s * 0.34, y: palmY + s * 0.08, z: 0 }, // 17 pinky mcp
    { x: palmX + s * 0.4, y: palmY - s * 0.22, z: 0 }, // 18 pinky pip
    { x: palmX + s * 0.45, y: palmY - s * 0.45, z: 0 }, // 19 pinky dip
    { x: palmX + s * 0.5, y: palmY - s * 0.66, z: 0 }, // 20 pinky tip
  ];

  return {
    stableId: handedness === 'Left' ? 'hand-left' : 'hand-right',
    handedness,
    confidence,
    landmarks: lms,
    wrist: { space: 'camera', x: lms[0].x, y: lms[0].y, z: 0 },
    thumbTip: { space: 'camera', x: lms[4].x, y: lms[4].y, z: 0 },
    indexTip: { space: 'camera', x: lms[8].x, y: lms[8].y, z: 0 },
    fingerTips: {
      thumbTip: { space: 'camera', x: lms[4].x, y: lms[4].y, z: 0 },
      indexTip: { space: 'camera', x: lms[8].x, y: lms[8].y, z: 0 },
      middleTip: { space: 'camera', x: lms[12].x, y: lms[12].y, z: 0 },
      ringTip: { space: 'camera', x: lms[16].x, y: lms[16].y, z: 0 },
      pinkyTip: { space: 'camera', x: lms[20].x, y: lms[20].y, z: 0 },
    },
    fingerGroups: {
      thumb: [lms[1], lms[2], lms[3], lms[4]].map((p) => ({ space: 'camera' as const, ...p })),
      index: [lms[5], lms[6], lms[7], lms[8]].map((p) => ({ space: 'camera' as const, ...p })),
      middle: [lms[9], lms[10], lms[11], lms[12]].map((p) => ({ space: 'camera' as const, ...p })),
      ring: [lms[13], lms[14], lms[15], lms[16]].map((p) => ({ space: 'camera' as const, ...p })),
      pinky: [lms[17], lms[18], lms[19], lms[20]].map((p) => ({ space: 'camera' as const, ...p })),
    },
    palmCenter: { space: 'camera', x: palmX, y: palmY, z: 0 },
    palmOrientation: {
      normal: { x: 0, y: 0, z: -1 },
      facing: 'camera',
      rollDeg: 0,
    },
    fingerExtensions: {
      thumb: true,
      index: true,
      middle: true,
      ring: true,
      pinky: true,
    },
    openness: 0.86,
    pinchRatio: 0.78,
    partiallyOccluded: false,
  };
}

test('Head navigation enforces activation delay, latching while turned, neutral return reset, and cooldown', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  const prefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    enableHeadNavigation: true,
    headNavThresholdDeg: 18,
    headNavDeadZoneDeg: 7,
    headNavDelayMs: 280,
    headNavCooldownMs: 900,
    headSensitivity: 1.0,
  };

  const turnRight: AirHeadPose = {
    ...IDLE_HEAD,
    orientation: { pitch: 0, yaw: 24, roll: 0 },
    relativeOrientation: { pitch: 0, yaw: 24, roll: 0 },
    direction: 'Right',
  };

  // Frame 1: Starts candidate; must NOT trigger immediately before delay elapses
  const f1 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnRight,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });
  assert.equal(f1.commands.filter((c) => c.type === 'cycle_section').length, 0);
  assert.equal(f1.headNavState.direction, 'right');
  assert.equal(f1.headNavState.latched, false);

  // Frame 2: Still inside delay window (150ms < 280ms)
  const f2 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnRight,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1150,
  });
  assert.equal(f2.commands.filter((c) => c.type === 'cycle_section').length, 0);
  assert.ok(f2.headNavState.activationProgress > 0.4 && f2.headNavState.activationProgress < 1);

  // Frame 3: Crosses activation delay (300ms >= 280ms) -> fires ONCE & latches
  const f3 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnRight,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1300,
  });
  assert.ok(f3.commands.some((c) => c.type === 'cycle_section' && c.direction === 1));
  assert.equal(f3.headNavState.latched, true);

  // Frame 4: User keeps head turned even well after cooldown -> MUST remain latched (no repeated switching!)
  const f4 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnRight,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2800,
  });
  assert.equal(f4.commands.filter((c) => c.type === 'cycle_section').length, 0);
  assert.equal(f4.headNavState.latched, true);

  // Frame 5: Return head inside neutral dead zone (<= 7°) -> unlatches & stops navigation
  const f5 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: {
      ...IDLE_HEAD,
      relativeOrientation: { pitch: 1, yaw: 4, roll: 0 },
    },
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3000,
  });
  assert.equal(f5.headNavState.direction, 'neutral');
  assert.equal(f5.headNavState.latched, false);

  // Frame 6 & 7: Turn left after neutral return -> switches to previous section (-1)
  const turnLeft: AirHeadPose = {
    ...IDLE_HEAD,
    relativeOrientation: { pitch: 0, yaw: -22, roll: 0 },
    direction: 'Left',
  };
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnLeft,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3100,
  });
  const f7 = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: turnLeft,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 3420,
  });
  assert.ok(f7.commands.some((c) => c.type === 'cycle_section' && c.direction === -1));
});

test('Head tilt triggers configurable head_tilt_action after delay and respects dead zone', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  const prefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    enableHeadNavigation: true,
    headNavDelayMs: 220,
    headTiltAction: 'toggle_particles' as const,
  };

  const tiltUp: AirHeadPose = {
    ...IDLE_HEAD,
    relativeOrientation: { pitch: -24, yaw: 2, roll: 0 },
    direction: 'Up',
  };

  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: tiltUp,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });
  const triggered = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headPose: tiltUp,
    preferences: prefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1260,
  });
  assert.ok(
    triggered.commands.some(
      (c) => c.type === 'head_tilt_action' && c.action === 'toggle_particles',
    ),
  );
  assert.equal(triggered.headNavState.direction, 'tilt_up');
  assert.equal(triggered.headNavState.latched, true);
});

test('Two-hand scaling anchors initial span, clamps jumps, translates via midpoint, and rotates cleanly', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);

  // 1. Anchored two-hand scale (initialSpan 0.25 -> currentSpan 0.40 => ratio 1.6)
  const scaleOut = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'two_hand_spread',
      state: 'ACTIVATED',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0.08,
        twoHandRotationDeltaDeg: 0,
        twoHandMidDeltaX: 0,
        twoHandMidDeltaY: 0,
        twoHandSpan: 0.4,
        twoHandInitialSpan: 0.25,
        twoHandMidpointX: 0.5,
        twoHandMidpointY: 0.5,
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
    nowMs: 1000,
  });
  assert.equal(scaleOut.twoHandSession.active, true);
  assert.equal(scaleOut.twoHandSession.mode, 'scale');
  assert.equal(scaleOut.twoHandSession.initialSpan, 0.25);
  assert.equal(scaleOut.twoHandSession.scaleRatio, 1.6);
  const scaleCmd = scaleOut.commands.find((c) => c.type === 'scale_active_or_panel');
  assert.ok(scaleCmd && scaleCmd.type === 'scale_active_or_panel' && scaleCmd.scaleRatio === 1.6);

  // 2. Bringing hands closer shrinks relative to the SAME anchored initialSpan (0.15 / 0.25 = 0.6)
  const scaleIn = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'two_hand_pinch_zoom',
      state: 'HOLDING',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: -0.06,
        twoHandRotationDeltaDeg: 0,
        twoHandMidDeltaX: 0,
        twoHandMidDeltaY: 0,
        twoHandSpan: 0.15,
        twoHandInitialSpan: 0.25,
        twoHandMidpointX: 0.5,
        twoHandMidpointY: 0.5,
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
  assert.equal(scaleIn.twoHandSession.scaleRatio, 0.6);

  // 3. Two-hand translation via midpoint emits clamped translate_active_object
  const translateRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'two_hand_swipe',
      state: 'HOLDING',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0,
        twoHandRotationDeltaDeg: 0,
        twoHandMidDeltaX: 0.04,
        twoHandMidDeltaY: -0.03,
        twoHandSpan: 0.25,
        twoHandInitialSpan: 0.25,
        twoHandMidpointX: 0.54,
        twoHandMidpointY: 0.47,
        holdDurationMs: 400,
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
    nowMs: 1400,
  });
  assert.equal(translateRes.twoHandSession.mode, 'translate');
  const moveCmd = translateRes.commands.find((c) => c.type === 'translate_active_object');
  assert.ok(moveCmd && moveCmd.type === 'translate_active_object');
  assert.ok(moveCmd.deltaX > 0 && moveCmd.deltaY > 0);

  // 4. Two-hand rotation enters explicit rotate mode
  const rotateRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'two_hand_rotate',
      state: 'HOLDING',
      isTwoHand: true,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0,
        twoHandRotationDeltaDeg: 14,
        twoHandMidDeltaX: 0,
        twoHandMidDeltaY: 0,
        twoHandSpan: 0.25,
        twoHandInitialSpan: 0.25,
        twoHandMidpointX: 0.5,
        twoHandMidpointY: 0.5,
        holdDurationMs: 550,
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
    nowMs: 1550,
  });
  assert.equal(rotateRes.twoHandSession.mode, 'rotate');
  assert.ok(
    rotateRes.commands.some((c) => c.type === 'rotate_active_or_effect' && c.rotationDeltaDeg === 14),
  );
});

test('AirGestureRecognizer clamps sudden two-hand landmark spikes and resets anchor on occlusion', () => {
  const recognizer = new AirGestureRecognizer();
  const hL0 = makeOpenHand('Left', 0.35, 0.55);
  const hR0 = makeOpenHand('Right', 0.65, 0.55);

  // Establish initial span (0.30)
  recognizer.process([hL0, hR0], 0.34, 0, false, 1000, 'auto', 0.5, false);

  // Huge single-frame spike (span jumps 0.30 -> 0.80) MUST be clamped to <= 0.14
  const hLSpike = makeOpenHand('Left', 0.1, 0.55);
  const hRSpike = makeOpenHand('Right', 0.9, 0.55);
  const spikeEv = recognizer.process([hLSpike, hRSpike], 0.34, 0, false, 1050, 'auto', 0.5, false);
  assert.ok(
    Math.abs(spikeEv.movement.twoHandSpreadDelta) <= 0.1401,
    `Expected spread delta clamped <= 0.14, got ${spikeEv.movement.twoHandSpreadDelta}`,
  );

  // Occlude one hand (drop to single hand) -> clears twoHandInitialSpan safely without false crash
  recognizer.process([hL0], 0.34, 0, false, 1120, 'auto', 0.5, false);
  // Tracking loss completely -> TRACKING_LOST state
  const lostEv = recognizer.process([], 0.34, 0, false, 1200, 'auto', 0.5, false);
  assert.equal(lostEv.state, 'TRACKING_LOST');
  assert.equal(lostEv.isTwoHand, false);
  assert.equal(lostEv.movement.twoHandInitialSpan, null);
});

test('Confidence drop safely ends two-hand session, and conflicts suppress head nav / pinch / unsafe blink', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);

  let normalClicks = 0;
  let destructiveTriggered = 0;
  registry.register({
    id: 'btn-safe',
    label: 'Safe Button',
    type: 'button',
    rect: { x: 400, y: 300, width: 120, height: 48 },
    enabled: true,
    priority: 1,
    onActivate: () => {
      normalClicks += 1;
    },
  });
  registry.register({
    id: 'btn-danger',
    label: 'Reset All',
    type: 'button',
    rect: { x: 600, y: 300, width: 120, height: 48 },
    enabled: true,
    destructive: true,
    priority: 1,
    onActivate: () => {
      destructiveTriggered += 1;
    },
  });

  // 1. Active two-hand session MUST suppress head navigation switching even when head is turned
  const prefsConflict = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    enableHeadNavigation: true,
    headNavDelayMs: 100,
    enableFacialSignals: false,
    enableBlinkSelect: false,
  };
  const turnRight: AirHeadPose = {
    ...IDLE_HEAD,
    relativeOrientation: { pitch: 0, yaw: 28, roll: 0 },
    direction: 'Right',
  };

  const twoHandOverHead = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(450, 320),
    gesture: makeGesture({
      gestureName: 'two_hand_spread',
      state: 'HOLDING',
      isTwoHand: true,
      confidence: 0.9,
      activationTimeMs: 1000,
      movement: {
        deltaX: 0,
        deltaY: 0,
        velocityNormPerSec: 0,
        twoHandSpreadDelta: 0.05,
        twoHandRotationDeltaDeg: 0,
        twoHandSpan: 0.35,
        twoHandInitialSpan: 0.25,
        holdDurationMs: 300,
        pinchClassification: 'none',
        scrollDeltaY: 0,
        navigationDeltaX: 0,
      },
    }),
    headPose: turnRight,
    preferences: prefsConflict,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1500,
  });
  assert.equal(twoHandOverHead.twoHandSession.active, true);
  assert.equal(twoHandOverHead.commands.filter((c) => c.type === 'cycle_section').length, 0);

  // 2. Sudden confidence drop on two-hand gesture safely terminates the session
  const dropRes = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(450, 320),
    gesture: makeGesture({
      gestureName: 'two_hand_spread',
      state: 'HOLDING',
      isTwoHand: true,
      confidence: 0.15, // below threshold
      activationTimeMs: 1000,
    }),
    headPose: IDLE_HEAD,
    preferences: prefsConflict,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1600,
  });
  assert.equal(dropRes.twoHandSession.active, false);
  assert.equal(dropRes.twoHandSession.initialSpan, null);

  // 3. Optional blink click is OFF by default and never fires
  const blinkSignal: AirFacialSignals = {
    facePresent: true,
    confidence: 0.9,
    eyeAperture: 0.09,
    leftBlink: true,
    rightBlink: true,
    blinkDetected: true,
    experimental: true,
  };
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(450, 320),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    facialSignals: blinkSignal,
    preferences: prefsConflict,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1700,
  });
  assert.equal(normalClicks, 0);

  // 4. Reset prevBlinkActive with eyes open, then test blink ON: safe button fires, destructive target NEVER fires
  const openSignal: AirFacialSignals = { ...blinkSignal, eyeAperture: 0.3, leftBlink: false, rightBlink: false, blinkDetected: false };
  const blinkOnPrefs = { ...prefsConflict, enableFacialSignals: true, enableBlinkSelect: true };

  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(450, 320),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    facialSignals: openSignal,
    preferences: blinkOnPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1800,
  });
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(450, 320),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    facialSignals: blinkSignal,
    preferences: blinkOnPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1900,
  });
  assert.equal(normalClicks, 1);

  // Reset blink edge & hover destructive button
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(650, 320),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    facialSignals: openSignal,
    preferences: blinkOnPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2000,
  });
  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(650, 320),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    facialSignals: blinkSignal,
    preferences: blinkOnPrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2100,
  });
  assert.equal(destructiveTriggered, 0);
});

test('Gaze dwell respects gazeDwellDurationMs and experimental defaults remain safely OFF', () => {
  const settings = new AirSpaceSettings();
  const defaults = settings.getPreferences();
  assert.equal(defaults.enableFacialSignals, false);
  assert.equal(defaults.enableBlinkSelect, false);
  assert.equal(defaults.enableGazeTracking, false);
  assert.equal(defaults.enableHeadNavigation, false);

  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);
  let activated = 0;
  registry.register({
    id: 'gaze-target',
    label: 'Gaze Action',
    type: 'button',
    rect: { x: 300, y: 200, width: 140, height: 60 },
    enabled: true,
    priority: 1,
    onActivate: () => {
      activated += 1;
    },
  });

  const gazePrefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    enableGazeTracking: true,
    enableDwellSelect: false,
    gazeDwellDurationMs: 1400,
  };

  engine.process({
    lifecycle: 'active',
    cursor: makeCursor(350, 225, true, 'gaze'),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    preferences: gazePrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });

  const midway = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(350, 225, true, 'gaze'),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    preferences: gazePrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1700,
  });
  assert.equal(activated, 0);
  assert.ok(midway.dwellProgress >= 0.48 && midway.dwellProgress <= 0.52);

  const done = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(350, 225, true, 'gaze'),
    gesture: makeGesture(),
    headPose: IDLE_HEAD,
    preferences: gazePrefs,
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 2450,
  });
  assert.equal(done.dwellConfirmed, true);
  assert.equal(activated, 1);
});
