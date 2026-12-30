import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirCalibrationManager,
  AirCursorController,
  AirGestureRecognizer,
  AirSpaceSettings,
  DEFAULT_AIRSPACE_PREFERENCES,
  DEFAULT_CALIBRATION_DATA,
  cameraToNormalizedViewport,
  normalizedViewportToScreen,
  type AirFaceLandmarkFrame,
  type AirGazeEstimate,
  type AirHandLandmarkFrame,
  type AirHeadPose,
} from '../index';

function makeHandFrame(
  indexX: number,
  indexY: number,
  options: {
    handedness?: 'Left' | 'Right' | 'Unknown';
    confidence?: number;
    pinchRatio?: number;
  } = {},
): AirHandLandmarkFrame {
  const tip = { space: 'camera' as const, x: indexX, y: indexY, z: 0 };
  const lms = Array.from({ length: 21 }, () => ({ x: indexX, y: indexY, z: 0 }));
  return {
    stableId: `${options.handedness ?? 'Right'}-1`,
    handedness: options.handedness ?? 'Right',
    confidence: options.confidence ?? 0.92,
    landmarks: lms,
    wrist: tip,
    thumbTip: tip,
    indexTip: tip,
    fingerTips: {
      thumbTip: tip,
      indexTip: tip,
      middleTip: tip,
      ringTip: tip,
      pinkyTip: tip,
    },
    fingerGroups: {
      thumb: [tip],
      index: [tip],
      middle: [tip],
      ring: [tip],
      pinky: [tip],
    },
    palmCenter: tip,
    palmOrientation: {
      normal: { x: 0, y: 0, z: -1 },
      facing: 'camera',
      rollDeg: 0,
    },
    fingerExtensions: {
      thumb: true,
      index: true,
      middle: false,
      ring: false,
      pinky: false,
    },
    openness: 0.45,
    pinchRatio: options.pinchRatio ?? 0.72,
    partiallyOccluded: false,
  };
}

const NO_FACES: readonly AirFaceLandmarkFrame[] = [];
const IDLE_HEAD: AirHeadPose = {
  available: false,
  source: 'none',
  orientation: { pitch: 0, yaw: 0, roll: 0 },
  normalizedX: 0,
  normalizedY: 0,
  direction: 'Center',
  confidence: 0,
};
const IDLE_GAZE: AirGazeEstimate = {
  supported: false,
  available: false,
  confidence: 0,
  horizontal: 0,
  vertical: 0,
  normalizedPoint: { space: 'normalized', x: 0.5, y: 0.5 },
  reason: null,
};

test('Mirrored coordinate transform moves cursor right when physical hand moves right (camera X decreases)', () => {
  const bounds = { minX: 0.1, maxX: 0.9, minY: 0.1, maxY: 0.9 };
  const center = cameraToNormalizedViewport(
    { space: 'camera', x: 0.5, y: 0.5, z: 0 },
    true,
    bounds,
  );
  // Moving right in front of webcam shifts mirrored sensor X toward smaller value (0.3) -> visual X toward right (0.7)
  const movedRight = cameraToNormalizedViewport(
    { space: 'camera', x: 0.3, y: 0.5, z: 0 },
    true,
    bounds,
  );
  assert.ok(movedRight.x > center.x, `Expected movedRight.x (${movedRight.x}) > center.x (${center.x})`);

  // Unmirrored: increasing camera X increases viewport X
  const nonMirroredRight = cameraToNormalizedViewport(
    { space: 'camera', x: 0.7, y: 0.5, z: 0 },
    false,
    bounds,
  );
  assert.ok(nonMirroredRight.x > center.x);
});

test('5-point calibration refuses automatic completion without real tracking and maps full screen corners when captured', () => {
  const manager = new AirCalibrationManager();
  manager.beginCalibration();

  // Attempt capture without hands -> blocked cleanly
  const blocked = manager.captureCurrentTargetManual();
  assert.equal(blocked.ok, false);
  assert.equal(manager.getData().completed, false);

  // Simulate user holding hand close/far across 5 real targets (compact ergonomic box in mirrored space):
  // In mirrored coordinates: visualX = 1 - rawX -> rawX = 1 - visualX
  const targetSequence: Array<{ visualX: number; visualY: number }> = [
    { visualX: 0.52, visualY: 0.50 }, // center
    { visualX: 0.28, visualY: 0.24 }, // top_left
    { visualX: 0.74, visualY: 0.24 }, // top_right
    { visualX: 0.74, visualY: 0.76 }, // bottom_right
    { visualX: 0.28, visualY: 0.76 }, // bottom_left
  ];

  for (const pt of targetSequence) {
    const rawX = 1 - pt.visualX;
    for (let f = 0; f < 16; f++) {
      manager.recordSample({
        hands: [makeHandFrame(rawX, pt.visualY, { confidence: 0.94 })],
        faces: NO_FACES,
        headPose: IDLE_HEAD,
        gaze: IDLE_GAZE,
        mirrored: true,
        confidenceThreshold: 0.52,
        preferredHand: 'auto',
      });
    }
  }

  const done = manager.getData();
  assert.equal(done.step, 'complete');
  assert.equal(done.completed, true);

  // Reaching top-left corner visual coordinates should land right around extrapolated outer corner ~ (0.12, 0.14) -> edge reach works!
  const tlScreen = normalizedViewportToScreen(
    cameraToNormalizedViewport(
      { space: 'camera', x: 1 - 0.28, y: 0.24, z: 0 },
      true,
      done.reachBounds,
    ),
    1920,
    1080,
  );
  assert.ok(tlScreen.x < 350 && tlScreen.y < 240, `Expected near top-left, got (${tlScreen.x}, ${tlScreen.y})`);

  // Reaching slightly past captured corner hits true pixel corner (0,0) and (1919,1079)
  const extremeCorner = normalizedViewportToScreen(
    cameraToNormalizedViewport(
      { space: 'camera', x: 1 - 0.18, y: 0.12, z: 0 },
      true,
      done.reachBounds,
    ),
    1920,
    1080,
  );
  assert.equal(extremeCorner.x, 0);
  assert.equal(extremeCorner.y, 0);
});

test('Calibration enters failed state when movement span across corners is collapsed/static', () => {
  const manager = new AirCalibrationManager();
  manager.beginCalibration();

  // Keep hand frozen in center across all 5 steps
  for (let step = 0; step < 5; step++) {
    for (let f = 0; f < 16; f++) {
      manager.recordSample({
        hands: [makeHandFrame(0.5, 0.5, { confidence: 0.9 })],
        faces: NO_FACES,
        headPose: IDLE_HEAD,
        gaze: IDLE_GAZE,
        mirrored: true,
        confidenceThreshold: 0.52,
        preferredHand: 'auto',
      });
    }
  }

  const state = manager.getData();
  assert.equal(state.step, 'failed');
  assert.equal(state.completed, false);
  assert.ok(state.errorReason && state.errorReason.length > 10);
});

test('Virtual cursor dead-zone, precision mode, rapid velocity, tracking loss safety, and anti-jump recovery behave accurately', () => {
  const cursorCtrl = new AirCursorController();
  const basePrefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    deadZone: 0.008,
    cursorSmoothing: 0.36,
    showCursorTrail: true,
  };

  // Frame 1: Anchor at center
  const c1 = cursorCtrl.update({
    enabled: true,
    hands: [makeHandFrame(0.5, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: basePrefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 100,
  });
  assert.equal(c1.active, true);
  assert.equal(c1.visualState, 'idle');

  // Frame 2: Micro-tremor inside deadZone -> pointer holds steady without jitter
  const c2 = cursorCtrl.update({
    enabled: true,
    hands: [makeHandFrame(0.499, 0.501)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: basePrefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 133,
  });
  assert.equal(c2.screenPoint.x, c1.screenPoint.x);
  assert.equal(c2.screenPoint.y, c1.screenPoint.y);

  // Frame 3: Rapid sweep across screen builds velocity & enters moving state with trail
  const c3 = cursorCtrl.update({
    enabled: true,
    hands: [makeHandFrame(0.25, 0.32)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: basePrefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 166,
  });
  assert.ok(c3.velocityPxPerSec > 48);
  assert.equal(c3.visualState, 'moving');
  assert.ok(c3.trail.length >= 1);

  // Frame 4: Tracking lost freezes last safe screen position cleanly with disabled visualState
  const cLost = cursorCtrl.update({
    enabled: true,
    hands: [],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: basePrefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 200,
  });
  assert.equal(cLost.active, false);
  assert.equal(cLost.visualState, 'tracking_lost');
  assert.equal(cLost.screenPoint.x, c3.screenPoint.x);

  // Frame 5: Hand returns at far location -> reacquire blend prevents single-frame teleport jump
  const cReacquire = cursorCtrl.update({
    enabled: true,
    hands: [makeHandFrame(0.85, 0.85)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: basePrefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 233,
  });
  assert.equal(cReacquire.active, true);
  // Expect gradual glide (< 45% jump in one frame vs immediate full jump to corner)
  assert.ok(Math.abs(cReacquire.normalizedPoint.x - cLost.normalizedPoint.x) < 0.35);

  // Precision mode halves effective step displacement vs standard mode
  const cPrecision = new AirCursorController();
  cPrecision.update({
    enabled: true,
    hands: [makeHandFrame(0.5, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, precisionMode: true, deadZone: 0 },
    viewportWidth: 1000,
    viewportHeight: 1000,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 100,
  });
  const afterStep = cPrecision.update({
    enabled: true,
    hands: [makeHandFrame(0.4, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: { ...basePrefs, precisionMode: true, deadZone: 0 },
    viewportWidth: 1000,
    viewportHeight: 1000,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 133,
  });
  assert.ok(afterStep.normalizedPoint.x < 0.58, 'Precision mode keeps movement finely scaled');
});

test('Preferred hand selection filters cursor & gesture recognition cleanly', () => {
  const recognizer = new AirGestureRecognizer();
  const left = makeHandFrame(0.7, 0.5, { handedness: 'Left', pinchRatio: 0.22 });
  const right = makeHandFrame(0.3, 0.5, { handedness: 'Right', pinchRatio: 0.85 });

  // Selecting Right hand ignores Left hand pinch
  const rightGesture = recognizer.process([left, right], 0.34, 0, false, 100, 'Right');
  assert.equal(rightGesture.isPinching, false);

  // Selecting Left hand converges smoothly within 3 frames to recognize pinch without single-frame spikes
  let leftGesture = recognizer.process([left, right], 0.34, 0, false, 280, 'Left');
  leftGesture = recognizer.process([left, right], 0.34, 0, false, 313, 'Left');
  leftGesture = recognizer.process([left, right], 0.34, 0, false, 346, 'Left');
  assert.equal(leftGesture.isPinching, true);

  // Settings clamps out-of-bounds preference values cleanly
  const settings = new AirSpaceSettings();
  const updated = settings.updatePreferences({
    cursorSize: 9.0,
    deadZone: -1,
    cursorAcceleration: 5.0,
  });
  assert.equal(updated.cursorSize, 1.6);
  assert.equal(updated.deadZone, 0);
  assert.equal(updated.cursorAcceleration, 2.2);
});
