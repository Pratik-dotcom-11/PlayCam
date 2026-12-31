import assert from 'node:assert/strict';
import test from 'node:test';
import { AirCursorController } from '../AirCursorController';
import { AirGestureRecognizer } from '../AirGestureRecognizer';
import { AirInteractionEngine } from '../AirInteractionEngine';
import { AirInteractionRegistry } from '../AirInteractionRegistry';
import { AirSpaceController } from '../AirSpaceController';
import {
  AIRSPACE_PREFS_SCHEMA_VERSION,
  AirSpaceSettings,
  CAMERA_RESOLUTION_PRESETS,
  DEFAULT_AIRSPACE_PREFERENCES,
  DEFAULT_CALIBRATION_DATA,
  DEFAULT_ENABLED_GESTURES,
  DEFAULT_GESTURE_MAPPINGS,
  GESTURE_ACTION_LABELS,
  OPERATING_MODE_PROFILES,
  sanitizeAirSpacePreferences,
  validateGestureMappingChange,
} from '../AirSpaceSettings';
import {
  AIR_TUTORIAL_STEPS,
  INITIAL_TUTORIAL_PROGRESS,
  evaluateTutorialStepProgress,
} from '../AirTutorialLogic';
import { AirWindowManager } from '../AirWindowManager';
import type {
  AirCursorCoordinates,
  AirGazeEstimate,
  AirGestureEvent,
  AirHandLandmarkFrame,
  AirHeadNavState,
  AirHeadPose,
  AirTrackingConfidence,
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

const EMPTY_GAZE: AirGazeEstimate = {
  supported: false,
  available: false,
  confidence: 0,
  horizontal: 0,
  vertical: 0,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  reason: null,
};

const IDLE_HEAD_NAV: AirHeadNavState = {
  direction: 'neutral',
  latched: false,
  activationProgress: 0,
  relativeYawDeg: 0,
  relativePitchDeg: 0,
  relativeRollDeg: 0,
  cooldownRemainingMs: 0,
};

const EMPTY_TRACKING: AirTrackingConfidence = {
  overall: 0,
  hand: 0,
  face: 0,
  gaze: 0,
  handsDetected: 0,
  facesDetected: 0,
  inferenceMs: null,
  emaInferenceMs: null,
  processingFps: null,
  rejectedOutliers: 0,
  overlappedSkips: 0,
  trackingLost: false,
  lowLightWarning: false,
  averageLuma: null,
  availability: {
    handModelState: 'idle',
    faceModelState: 'idle',
    handAvailable: false,
    faceAvailable: false,
    gazeSupported: false,
    delegateUsed: null,
  },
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

function makeHandFrame(options: {
  handedness?: 'Left' | 'Right';
  palmX?: number;
  palmY?: number;
  indexX?: number;
  indexY?: number;
  pinchRatio?: number;
  openness?: number;
  confidence?: number;
}): AirHandLandmarkFrame {
  const {
    handedness = 'Right',
    palmX = 0.5,
    palmY = 0.55,
    indexX = 0.44,
    indexY = 0.42,
    pinchRatio = 0.78,
    openness = 0.86,
    confidence = 0.92,
  } = options;
  const s = 0.14;
  const lms = [
    { x: palmX, y: palmY + s * 0.6, z: 0 },
    { x: palmX - s * 0.25, y: palmY + s * 0.4, z: 0 },
    { x: palmX - s * 0.45, y: palmY + s * 0.2, z: 0 },
    { x: palmX - s * 0.62, y: palmY + s * 0.05, z: 0 },
    { x: palmX - s * 0.78, y: palmY - s * 0.08, z: 0 },
    { x: palmX - s * 0.25, y: palmY, z: 0 },
    { x: palmX - s * 0.3, y: palmY - s * 0.35, z: 0 },
    { x: palmX - s * 0.34, y: palmY - s * 0.62, z: 0 },
    { x: indexX, y: indexY, z: 0 },
    { x: palmX - s * 0.05, y: palmY - s * 0.04, z: 0 },
    { x: palmX - s * 0.06, y: palmY - s * 0.4, z: 0 },
    { x: palmX - s * 0.07, y: palmY - s * 0.7, z: 0 },
    { x: palmX - s * 0.08, y: palmY - s * 0.96, z: 0 },
    { x: palmX + s * 0.16, y: palmY, z: 0 },
    { x: palmX + s * 0.19, y: palmY - s * 0.34, z: 0 },
    { x: palmX + s * 0.22, y: palmY - s * 0.6, z: 0 },
    { x: palmX + s * 0.25, y: palmY - s * 0.86, z: 0 },
    { x: palmX + s * 0.34, y: palmY + s * 0.08, z: 0 },
    { x: palmX + s * 0.4, y: palmY - s * 0.22, z: 0 },
    { x: palmX + s * 0.45, y: palmY - s * 0.45, z: 0 },
    { x: palmX + s * 0.5, y: palmY - s * 0.66, z: 0 },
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
    palmOrientation: { normal: { x: 0, y: 0, z: -1 }, facing: 'camera', rollDeg: 0 },
    fingerExtensions: { thumb: true, index: true, middle: true, ring: true, pinky: true },
    openness,
    pinchRatio,
    partiallyOccluded: false,
  };
}

function createMemoryStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
    dump() {
      return Object.fromEntries(store.entries());
    },
  };
}

function withMockWindow<T>(initialStorage: Record<string, string>, fn: (storage: ReturnType<typeof createMemoryStorage>) => T): T {
  const prevWindow = (globalThis as { window?: unknown }).window;
  const storage = createMemoryStorage(initialStorage);
  (globalThis as { window?: unknown }).window = {
    localStorage: storage,
    innerWidth: 1280,
    innerHeight: 720,
  };
  try {
    return fn(storage);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
}

test('Interaction mode profiles define distinct Precision, Navigation, and Creative defaults', () => {
  assert.equal(OPERATING_MODE_PROFILES.precision.defaults.enableHeadNavigation, false);
  assert.equal(OPERATING_MODE_PROFILES.navigation.defaults.enableHeadNavigation, true);
  assert.ok(
    (OPERATING_MODE_PROFILES.creative.defaults.cursorSpeed ?? 1) >
      (OPERATING_MODE_PROFILES.precision.defaults.cursorSpeed ?? 1),
  );
  assert.equal(GESTURE_ACTION_LABELS.cycle_mode, 'Cycle Interaction Mode');

  const mapped = validateGestureMappingChange(DEFAULT_GESTURE_MAPPINGS, 'thumb_up', 'cycle_mode');
  assert.equal(mapped.ok, true);
  assert.equal(mapped.next?.thumb_up, 'cycle_mode');

  assert.equal(CAMERA_RESOLUTION_PRESETS['640x480'].width, 640);
  assert.equal(CAMERA_RESOLUTION_PRESETS['1280x720'].width, 1280);
  assert.equal(CAMERA_RESOLUTION_PRESETS['1920x1080'].width, 1920);
});

test('sanitizeAirSpacePreferences clamps bad values, rejects invalid enums, and strips media payloads', () => {
  const sanitized = sanitizeAirSpacePreferences({
    operatingMode: 'bogus_mode',
    cursorAppearance: 'laser_beam',
    cameraResolutionPreset: '8k',
    cursorSpeed: 99,
    cursorSmoothing: -5,
    gestureActivationDelayScale: Number.NaN,
    gestureReleaseThreshold: 0.95,
    gestureCooldownScale: 0.01,
    motionIntensity: 4.5,
    reducedMotion: 'yes',
    soundFeedback: 'loud',
    showDeveloperDiagnostics: true,
    inferenceIntervalMs: 999,
    enabledGestures: { pinch: false, open_palm: 'not-bool' },
    gestureMappings: { thumb_up: 'cycle_mode', pinch: 'invalid_action' },
    capturedImageDataUrl: 'data:image/png;base64,secret',
  });

  assert.equal(sanitized.schemaVersion, AIRSPACE_PREFS_SCHEMA_VERSION);
  assert.equal(sanitized.operatingMode, 'precision');
  assert.equal(sanitized.cursorAppearance, 'ring');
  assert.equal(sanitized.cameraResolutionPreset, '1280x720');
  assert.equal(sanitized.cursorSpeed, 2.0);
  assert.equal(sanitized.cursorSmoothing, 0.1);
  assert.equal(sanitized.gestureActivationDelayScale, DEFAULT_AIRSPACE_PREFERENCES.gestureActivationDelayScale);
  assert.equal(sanitized.gestureReleaseThreshold, 0.28);
  assert.equal(sanitized.gestureCooldownScale, 0.5);
  assert.equal(sanitized.motionIntensity, 1);
  assert.equal(sanitized.reducedMotion, false);
  assert.equal(sanitized.soundFeedback, false);
  assert.equal(sanitized.showDeveloperDiagnostics, true);
  assert.equal(sanitized.inferenceIntervalMs, 150);
  assert.equal(sanitized.enabledGestures.pinch, false);
  assert.equal(sanitized.enabledGestures.open_palm, true);
  assert.equal(sanitized.gestureMappings.thumb_up, 'cycle_mode');
  assert.equal(sanitized.gestureMappings.pinch, 'click_or_drag');
  assert.equal('capturedImageDataUrl' in (sanitized as unknown as Record<string, unknown>), false);
});

test('AirSpaceSettings migrates legacy v4 preferences and recovers gracefully from corrupted JSON', () => {
  withMockWindow(
    {
      playcam_airspace_prefs_v4: JSON.stringify({
        cursorSize: 1.35,
        mirrored: false,
        pinchThreshold: 0.42,
      }),
    },
    (storage) => {
      const migrated = new AirSpaceSettings();
      assert.equal(migrated.didRecoverFromCorruption(), false);
      assert.equal(migrated.getPreferences().cursorSize, 1.35);
      assert.equal(migrated.getPreferences().mirrored, false);
      assert.equal(migrated.getPreferences().pinchThreshold, 0.42);
      assert.equal(migrated.getPreferences().schemaVersion, 8);

      migrated.updatePreferences({ operatingMode: 'creative' });
      const rawV8 = storage.getItem('playcam_airspace_prefs_v8');
      assert.ok(rawV8);
      assert.equal(JSON.parse(rawV8!).operatingMode, 'creative');
    },
  );

  withMockWindow({ playcam_airspace_prefs_v8: '{not valid json' }, (storage) => {
    const recovered = new AirSpaceSettings();
    assert.equal(recovered.didRecoverFromCorruption(), true);
    assert.equal(recovered.getPreferences().operatingMode, 'precision');
    assert.equal(storage.getItem('playcam_airspace_prefs_v8'), null);
  });
});

test('AirGestureRecognizer enforces enabledGestures, activationDelayScale, cooldownScale, and releaseOffset', () => {
  const pinchHand = makeHandFrame({ pinchRatio: 0.12 });
  const relaxedHand = makeHandFrame({ pinchRatio: 0.45 }); // between 0.34+0.06 and 0.34+0.26

  // 1. Disabling pinch prevents pinch activation; disabling open_palm too returns none
  const disabledRec = new AirGestureRecognizer();
  const disabledEv = disabledRec.process(
    [pinchHand],
    0.34,
    0,
    false,
    1000,
    'auto',
    0.5,
    false,
    { enabledGestures: { ...DEFAULT_ENABLED_GESTURES, pinch: false, open_palm: false } },
  );
  assert.equal(disabledEv.gestureName, 'none');
  const disabledEv2 = disabledRec.process(
    [pinchHand],
    0.34,
    0,
    false,
    1200,
    'auto',
    0.5,
    false,
    { enabledGestures: { ...DEFAULT_ENABLED_GESTURES, pinch: false, open_palm: false } },
  );
  assert.equal(disabledEv2.gestureName, 'none');

  // 2. activationDelayScale = 2.0 delays pinch activation (default 50ms -> 100ms)
  const delayRec = new AirGestureRecognizer();
  // Warm EMA so smoothedPinch < 0.34
  for (let t = 1000; t <= 1040; t += 20) {
    delayRec.process([pinchHand], 0.34, 0, false, t, 'auto', 0.5, false, {
      activationDelayScale: 2.0,
    });
  }
  const midEv = delayRec.process([pinchHand], 0.34, 0, false, 1080, 'auto', 0.5, false, {
    activationDelayScale: 2.0,
  });
  assert.equal(midEv.state, 'CANDIDATE');
  const actEv = delayRec.process([pinchHand], 0.34, 0, false, 1180, 'auto', 0.5, false, {
    activationDelayScale: 2.0,
  });
  assert.equal(actEv.state, 'ACTIVATED');
  assert.equal(actEv.gestureName, 'pinch');

  // 3. Wide releaseOffset keeps pinch HELD when ratio rises modestly (0.45 < 0.34 + 0.26 = 0.60)
  const hystRec = new AirGestureRecognizer();
  for (let t = 1000; t <= 1160; t += 20) {
    hystRec.process([pinchHand], 0.34, 0, false, t, 'auto', 0.5, false, {
      releaseOffset: 0.26,
    });
  }
  const stillHeld = hystRec.process([relaxedHand], 0.34, 0, false, 1220, 'auto', 0.5, false, {
    releaseOffset: 0.26,
  });
  assert.equal(stillHeld.isPinching, true);
  assert.equal(stillHeld.state, 'HOLDING');

  // 4. Tight releaseOffset + cooldownScale=2.0 releases promptly and holds cooldown >= 280ms
  const coolRec = new AirGestureRecognizer();
  for (let t = 1000; t <= 1160; t += 20) {
    coolRec.process([pinchHand], 0.34, 0, false, t, 'auto', 0.5, false, {
      releaseOffset: 0.06,
      cooldownScale: 2.0,
    });
  }
  const openHand = makeHandFrame({ pinchRatio: 0.85 });
  // Advance frames until released
  let releaseTs = 0;
  for (let t = 1180; t <= 1400; t += 20) {
    const ev = coolRec.process([openHand], 0.34, 0, false, t, 'auto', 0.5, false, {
      releaseOffset: 0.06,
      cooldownScale: 2.0,
    });
    if (ev.state === 'RELEASED') {
      releaseTs = t;
      break;
    }
  }
  assert.ok(releaseTs > 0, 'Expected pinch release');
  const stillCooldown = coolRec.process([pinchHand], 0.34, 0, false, releaseTs + 200, 'auto', 0.5, false, {
    releaseOffset: 0.06,
    cooldownScale: 2.0,
  });
  assert.equal(stillCooldown.state, 'COOLDOWN');
});

test('AirCursorController scales displacement with cursorSpeed and suppresses trail under reducedMotion', () => {
  const slowCtrl = new AirCursorController();
  const fastCtrl = new AirCursorController();
  const startHand = [makeHandFrame({ indexX: 0.5, indexY: 0.5 })];
  const movedHand = [makeHandFrame({ indexX: 0.65, indexY: 0.5 })];

  const basePrefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    mirrored: false,
    deadZone: 0,
    cursorSmoothing: 0.3,
    cursorAcceleration: 1.0,
    showCursorTrail: true,
    reducedMotion: false,
  };

  slowCtrl.update({
    enabled: true,
    hands: startHand,
    headPose: IDLE_HEAD,
    gaze: EMPTY_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, cursorSpeed: 0.6 },
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 1000,
  });
  const slowMoved = slowCtrl.update({
    enabled: true,
    hands: movedHand,
    headPose: IDLE_HEAD,
    gaze: EMPTY_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, cursorSpeed: 0.6 },
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 1020,
  });

  fastCtrl.update({
    enabled: true,
    hands: startHand,
    headPose: IDLE_HEAD,
    gaze: EMPTY_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, cursorSpeed: 1.8 },
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 1000,
  });
  const fastMoved = fastCtrl.update({
    enabled: true,
    hands: movedHand,
    headPose: IDLE_HEAD,
    gaze: EMPTY_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, cursorSpeed: 1.8 },
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 1020,
  });

  assert.ok(
    fastMoved.screenPoint.x > slowMoved.screenPoint.x,
    `Expected fast (${fastMoved.screenPoint.x}) > slow (${slowMoved.screenPoint.x})`,
  );
  assert.ok(fastMoved.trail.length > 0);

  const reduced = fastCtrl.update({
    enabled: true,
    hands: [makeHandFrame({ indexX: 0.72, indexY: 0.5 })],
    headPose: IDLE_HEAD,
    gaze: EMPTY_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, cursorSpeed: 1.8, reducedMotion: true },
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 1040,
  });
  assert.equal(reduced.trail.length, 0);
});

test('AirInteractionEngine emits cycle_mode when a gesture mapped to cycle_mode activates', () => {
  const engine = new AirInteractionEngine();
  const registry = new AirInteractionRegistry();
  const wm = new AirWindowManager(1280, 720);

  const res = engine.process({
    lifecycle: 'active',
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'thumb_up',
      state: 'ACTIVATED',
      activationTimeMs: 1000,
    }),
    headPose: IDLE_HEAD,
    preferences: {
      ...DEFAULT_AIRSPACE_PREFERENCES,
      gestureMappings: {
        ...DEFAULT_GESTURE_MAPPINGS,
        thumb_up: 'cycle_mode',
      },
    },
    windowManager: wm,
    registry,
    pendingConfirmation: null,
    viewportWidth: 1280,
    viewportHeight: 720,
    nowMs: 1000,
  });

  assert.ok(res.commands.some((c) => c.type === 'cycle_mode'));
});

test('evaluateTutorialStepProgress covers all 10 steps and requires real tracking/gesture signals', () => {
  assert.equal(AIR_TUTORIAL_STEPS.length, 10);

  // Informational steps satisfy immediately
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'intro',
      tracking: EMPTY_TRACKING,
      cursor: makeCursor(0, 0, false),
      gesture: makeGesture(),
      headNavState: IDLE_HEAD_NAV,
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    true,
  );

  // Step 3: detect_hand_face requires BOTH hand AND face
  const handOnly = evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
    stepId: 'detect_hand_face',
    tracking: { ...EMPTY_TRACKING, handsDetected: 1, facesDetected: 0 },
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 0,
  });
  assert.equal(handOnly.stepSatisfied, false);
  const both = evaluateTutorialStepProgress(handOnly.progress, {
    stepId: 'detect_hand_face',
    tracking: { ...EMPTY_TRACKING, handsDetected: 1, facesDetected: 1 },
    cursor: makeCursor(640, 360),
    gesture: makeGesture(),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 0,
  });
  assert.equal(both.stepSatisfied, true);

  // Step 4: move_cursor needs >= 140px of active cursor travel
  const shortMove = evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
    stepId: 'move_cursor',
    tracking: EMPTY_TRACKING,
    cursor: makeCursor(640, 360, true),
    gesture: makeGesture(),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 60,
  });
  assert.equal(shortMove.stepSatisfied, false);
  const fullMove = evaluateTutorialStepProgress(shortMove.progress, {
    stepId: 'move_cursor',
    tracking: EMPTY_TRACKING,
    cursor: makeCursor(740, 360, true),
    gesture: makeGesture(),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 95,
  });
  assert.equal(fullMove.stepSatisfied, true);

  // Step 5: pinch_click requires genuine pinch
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'pinch_click',
      tracking: EMPTY_TRACKING,
      cursor: makeCursor(640, 360),
      gesture: makeGesture(),
      headNavState: IDLE_HEAD_NAV,
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    false,
  );
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'pinch_click',
      tracking: EMPTY_TRACKING,
      cursor: makeCursor(640, 360),
      gesture: makeGesture({ gestureName: 'pinch', state: 'ACTIVATED', kind: 'pinch_select_start', isPinching: true }),
      headNavState: IDLE_HEAD_NAV,
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    true,
  );

  // Step 6: drag_object needs sustained pinch >= 260ms
  const shortHold = evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
    stepId: 'drag_object',
    tracking: EMPTY_TRACKING,
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'HOLDING',
      isPinching: true,
      movement: { ...makeGesture().movement, holdDurationMs: 120, pinchClassification: 'click' },
    }),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 0,
  });
  assert.equal(shortHold.stepSatisfied, false);
  const dragHold = evaluateTutorialStepProgress(shortHold.progress, {
    stepId: 'drag_object',
    tracking: EMPTY_TRACKING,
    cursor: makeCursor(640, 360),
    gesture: makeGesture({
      gestureName: 'pinch',
      state: 'HOLDING',
      isPinching: true,
      movement: { ...makeGesture().movement, holdDurationMs: 300, pinchClassification: 'drag' },
    }),
    headNavState: IDLE_HEAD_NAV,
    stepTravelDeltaPx: 0,
  });
  assert.equal(dragHold.stepSatisfied, true);

  // Step 7: two_finger_scroll requires genuine two_finger
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'two_finger_scroll',
      tracking: EMPTY_TRACKING,
      cursor: makeCursor(640, 360),
      gesture: makeGesture({ gestureName: 'two_finger', state: 'HOLDING' }),
      headNavState: IDLE_HEAD_NAV,
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    true,
  );

  // Step 8: navigation accepts open_palm OR head turn
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'navigation',
      tracking: EMPTY_TRACKING,
      cursor: makeCursor(640, 360),
      gesture: makeGesture(),
      headNavState: { ...IDLE_HEAD_NAV, direction: 'right' },
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    true,
  );

  // Step 9: two_hand accepts >=2 hands detected
  assert.equal(
    evaluateTutorialStepProgress(INITIAL_TUTORIAL_PROGRESS, {
      stepId: 'two_hand',
      tracking: { ...EMPTY_TRACKING, handsDetected: 2 },
      cursor: makeCursor(640, 360),
      gesture: makeGesture(),
      headNavState: IDLE_HEAD_NAV,
      stepTravelDeltaPx: 0,
    }).stepSatisfied,
    true,
  );
});

test('AirSpaceController switches/cycles modes, resets settings, and blocks switching during drag/slider/two-hand', () => {
  withMockWindow({}, () => {
    const ctrl = new AirSpaceController();
    let latest = null as import('../types').AirSpaceSnapshot | null;
    const unsub = ctrl.subscribe((snap) => {
      latest = snap;
    });
    try {
      const okNav = ctrl.setOperatingMode('navigation');
      assert.equal(okNav.ok, true);
      assert.equal(latest?.preferences.operatingMode, 'navigation');
      assert.equal(latest?.preferences.enableHeadNavigation, true);

      const okCycle = ctrl.cycleOperatingMode();
      assert.equal(okCycle.ok, true);
      assert.equal(latest?.preferences.operatingMode, 'creative');

      // Block switching while dragging a panel
      (ctrl as unknown as { draggingPanelId: string | null }).draggingPanelId = 'panel-nav';
      const blockedDrag = ctrl.setOperatingMode('precision');
      assert.equal(blockedDrag.ok, false);
      assert.equal(latest?.preferences.operatingMode, 'creative');
      (ctrl as unknown as { draggingPanelId: string | null }).draggingPanelId = null;

      // Block switching while adjusting a slider
      (ctrl as unknown as { activeSliderId: string | null }).activeSliderId = 'slider-speed';
      const blockedSlider = ctrl.setOperatingMode('precision');
      assert.equal(blockedSlider.ok, false);
      assert.equal(latest?.preferences.operatingMode, 'creative');
      (ctrl as unknown as { activeSliderId: string | null }).activeSliderId = null;

      // Block switching during active two-hand session
      (ctrl as unknown as { latestTwoHandSession: { active: boolean } }).latestTwoHandSession = {
        active: true,
      };
      const blockedTwoHand = ctrl.setOperatingMode('precision');
      assert.equal(blockedTwoHand.ok, false);
      assert.equal(latest?.preferences.operatingMode, 'creative');
      (ctrl as unknown as { latestTwoHandSession: { active: boolean } }).latestTwoHandSession = {
        active: false,
      };

      // Reset restores default Precision mode
      ctrl.resetAllSettings();
      assert.equal(latest?.preferences.operatingMode, 'precision');
      assert.equal(latest?.preferences.enableHeadNavigation, false);
    } finally {
      unsub();
      ctrl.dispose();
    }
  });
});
