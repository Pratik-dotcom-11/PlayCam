import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirCalibrationManager,
  AirCursorController,
  DEFAULT_AIRSPACE_PREFERENCES,
  DEFAULT_CALIBRATION_DATA,
  DEFAULT_GESTURE_MAPPINGS,
  IndexFingertipTracker,
  cameraToCoverVisual,
  mapCameraPointToViewport,
  solveAffineTransform,
  type AirFaceLandmarkFrame,
  type AirGazeEstimate,
  type AirHandLandmarkFrame,
  type AirHeadPose,
} from '../index';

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

function makeHand(
  lm8X: number,
  lm8Y: number,
  options: {
    stableId?: string;
    handedness?: 'Left' | 'Right' | 'Unknown';
    confidence?: number;
    palmX?: number;
    palmY?: number;
  } = {},
): AirHandLandmarkFrame {
  const palmX = options.palmX ?? 0.5;
  const palmY = options.palmY ?? 0.5;
  const lms = Array.from({ length: 21 }, (_, idx) =>
    idx === 8 ? { x: lm8X, y: lm8Y, z: 0 } : { x: palmX, y: palmY, z: 0 },
  );
  const tip = { space: 'camera' as const, x: lm8X, y: lm8Y, z: 0 };
  const palm = { space: 'camera' as const, x: palmX, y: palmY, z: 0 };
  return {
    stableId: options.stableId ?? `${options.handedness ?? 'Right'}-1`,
    handedness: options.handedness ?? 'Right',
    confidence: options.confidence ?? 0.94,
    landmarks: lms,
    wrist: palm,
    thumbTip: palm,
    indexTip: tip,
    rawIndexTip: tip,
    fingerTips: {
      thumbTip: palm,
      indexTip: tip,
      middleTip: palm,
      ringTip: palm,
      pinkyTip: palm,
    },
    fingerGroups: {
      thumb: [palm],
      index: [tip],
      middle: [palm],
      ring: [palm],
      pinky: [palm],
    },
    palmCenter: palm,
    palmOrientation: {
      normal: { x: 0, y: 0, z: -1 },
      facing: 'camera',
      rollDeg: 0,
    },
    fingerExtensions: {
      thumb: false,
      index: true,
      middle: false,
      ring: false,
      pinky: false,
    },
    openness: 0.35,
    pinchRatio: 0.75,
    partiallyOccluded: false,
  };
}

test('IndexFingertipTracker strictly uses landmark 8 and never falls back to palm or wrist', () => {
  const tracker = new IndexFingertipTracker();
  const hand = makeHand(0.22, 0.31, { palmX: 0.78, palmY: 0.88 });
  const sample = tracker.extract([hand], {
    preferredHand: 'auto',
    timestampMs: 100,
  });
  assert.equal(sample.valid, true);
  assert.equal(sample.x, 0.22);
  assert.equal(sample.y, 0.31);

  // If landmark 8 is invalid (NaN), return invalid rather than falling back to palm center!
  const brokenHand: AirHandLandmarkFrame = {
    ...hand,
    rawIndexTip: { space: 'camera', x: Number.NaN, y: 0.5, z: 0 },
    indexTip: { space: 'camera', x: Number.NaN, y: 0.5, z: 0 },
    landmarks: hand.landmarks.map((lm, i) => (i === 8 ? { x: Number.NaN, y: 0.5, z: 0 } : lm)),
  };
  const invalid = tracker.extract([brokenHand], {
    preferredHand: 'auto',
    timestampMs: 133,
  });
  assert.equal(invalid.valid, false);
});

test('IndexFingertipTracker locks hand identity and never jumps to the opposite hand', () => {
  const tracker = new IndexFingertipTracker();
  const right = makeHand(0.3, 0.5, { stableId: 'Right-1', handedness: 'Right' });
  const left = makeHand(0.75, 0.5, { stableId: 'Left-2', handedness: 'Left' });

  // Explicit Right preference ignores Left even when Right disappears
  const r1 = tracker.extract([right, left], { preferredHand: 'Right', timestampMs: 100 });
  assert.equal(r1.valid, true);
  assert.equal(r1.stableId, 'Right-1');

  const rLost = tracker.extract([left], { preferredHand: 'Right', timestampMs: 140 });
  assert.equal(rLost.valid, false, 'must NOT jump to Left hand when preferredHand is Right');

  // Auto mode locks onto first hand even when array order swaps
  const autoTracker = new IndexFingertipTracker();
  const a1 = autoTracker.extract([right, left], { preferredHand: 'auto', timestampMs: 200 });
  assert.equal(a1.stableId, 'Right-1');

  const a2 = autoTracker.extract([left, right], { preferredHand: 'auto', timestampMs: 233 });
  assert.equal(a2.stableId, 'Right-1', 'must keep locked stableId despite swapped hand order');
});

test('cameraToCoverVisual handles 4:3 webcam cropped inside 16:9 viewport identically to object-cover preview', () => {
  // 640x480 (4:3) displayed in 1280x720 (16:9): scale = 2, drawH = 960, top/bottom 120px cropped (y = 0.125 .. 0.875 visible)
  const topVisible = cameraToCoverVisual({ x: 0.5, y: 0.125 }, true, 640, 480, 1280, 720);
  const bottomVisible = cameraToCoverVisual({ x: 0.5, y: 0.875 }, true, 640, 480, 1280, 720);
  assert.ok(Math.abs(topVisible.y - 0) < 0.002, `expected top edge y=0, got ${topVisible.y}`);
  assert.ok(Math.abs(bottomVisible.y - 1) < 0.002, `expected bottom edge y=1, got ${bottomVisible.y}`);

  // Single-pass mirroring: moving hand right decreases raw X (0.5 -> 0.25) -> increases visual X (0.5 -> 0.75)
  const rightMirrored = cameraToCoverVisual({ x: 0.25, y: 0.5 }, true, 640, 480, 1280, 720);
  assert.ok(Math.abs(rightMirrored.x - 0.75) < 0.002, `expected mirrored x=0.75, got ${rightMirrored.x}`);
});

test('5-point affine calibration maps tilted/off-center comfortable range to all 4 screen corners and rejects outliers', () => {
  const manager = new AirCalibrationManager();
  manager.beginCalibration();

  const targetVisuals = [
    { x: 0.48, y: 0.49 }, // center
    { x: 0.30, y: 0.28 }, // top_left
    { x: 0.68, y: 0.26 }, // top_right
    { x: 0.70, y: 0.72 }, // bottom_right
    { x: 0.32, y: 0.74 }, // bottom_left
  ];

  for (const pt of targetVisuals) {
    const rawX = 1 - pt.x;
    for (let f = 0; f < 16; f++) {
      // Inject a slight outlier glitch on frame 3 to verify MAD rejection
      const glitchX = f === 3 ? rawX + 0.04 : rawX;
      manager.recordSample({
        hands: [makeHand(glitchX, pt.y)],
        faces: NO_FACES,
        headPose: IDLE_HEAD,
        gaze: IDLE_GAZE,
        mirrored: true,
        confidenceThreshold: 0.52,
        preferredHand: 'auto',
        videoWidth: 1280,
        videoHeight: 720,
        viewportWidth: 1280,
        viewportHeight: 720,
      });
    }
  }

  const cal = manager.getData();
  assert.equal(cal.completed, true);
  assert.ok(cal.affineTransform, 'expected 2D least-squares affine transform to be solved');

  // Verify mapping accuracy across top-left and bottom-right targets
  const tlMapped = mapCameraPointToViewport({
    point: { space: 'camera', x: 1 - 0.30, y: 0.28, z: 0 },
    mirrored: true,
    videoWidth: 1280,
    videoHeight: 720,
    viewportWidth: 1280,
    viewportHeight: 720,
    calibration: cal,
  });
  assert.equal(tlMapped.mappingMode, 'affine');
  assert.ok(Math.abs(tlMapped.normalized.x - 0.12) < 0.04, `TL x expected ~0.12, got ${tlMapped.normalized.x}`);
  assert.ok(Math.abs(tlMapped.normalized.y - 0.14) < 0.04, `TL y expected ~0.14, got ${tlMapped.normalized.y}`);

  // Collapsed points must return null from affine solver
  const collapsed = solveAffineTransform([
    { visualX: 0.5, visualY: 0.5, screenX: 0.12, screenY: 0.14 },
    { visualX: 0.5, visualY: 0.5, screenX: 0.88, screenY: 0.14 },
    { visualX: 0.5, visualY: 0.5, screenX: 0.5, screenY: 0.5 },
  ]);
  assert.equal(collapsed, null);
});

test('AirCursorController responds cleanly to fast reversals, populates L8 debug telemetry, and glides via interpolate()', () => {
  const ctrl = new AirCursorController();
  const prefs = {
    ...DEFAULT_AIRSPACE_PREFERENCES,
    deadZone: 0,
    cursorSmoothing: 0.36,
    cursorAcceleration: 1.0,
    preferredHand: 'Right' as const,
  };

  // Start center
  ctrl.update({
    enabled: true,
    hands: [makeHand(0.5, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: prefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    videoWidth: 640,
    videoHeight: 480,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 100,
  });

  // Move right rapidly (camera X drops to 0.30)
  const rightStep = ctrl.update({
    enabled: true,
    hands: [makeHand(0.30, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: prefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    videoWidth: 640,
    videoHeight: 480,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 133,
  });
  assert.ok(
    rightStep.normalizedPoint.x > 0.65 && rightStep.normalizedPoint.x < 0.73,
    `expected 1:1 mirrored fingertip response near 0.70, got ${rightStep.normalizedPoint.x}`,
  );
  assert.equal(rightStep.debug?.rawCameraX, 0.3);
  assert.equal(rightStep.debug?.lockedHandId, 'Right-1');

  // Immediate reversal left (camera X jumps to 0.65)
  const reverseStep = ctrl.update({
    enabled: true,
    hands: [makeHand(0.65, 0.5)],
    headPose: IDLE_HEAD,
    gaze: IDLE_GAZE,
    calibration: DEFAULT_CALIBRATION_DATA,
    preferences: prefs,
    viewportWidth: 1280,
    viewportHeight: 720,
    videoWidth: 640,
    videoHeight: 480,
    isSelecting: false,
    dwellProgress: 0,
    nowMs: 166,
  });
  assert.ok(
    reverseStep.normalizedPoint.x < 0.42,
    `expected fast reversal without sluggish trailing, got ${reverseStep.normalizedPoint.x}`,
  );

  // Interpolation advances smoothly between inference frames
  const interp = ctrl.interpolate(182, false);
  assert.ok(interp.active);
  assert.ok(
    interp.normalizedPoint.x <= reverseStep.normalizedPoint.x,
    'expected interpolate() to converge toward latest left target',
  );
});

test('Uncalibrated cover_direct aligns cursor 1:1 with index fingertip and pointing never shrinks to Precision Mode', () => {
  assert.equal(DEFAULT_GESTURE_MAPPINGS.pointing, 'none');

  // 4:3 webcam in 16:9 viewport: raw (0.35, 0.30) mirrored
  const mapped = mapCameraPointToViewport({
    point: { space: 'camera', x: 0.35, y: 0.30, z: 0 },
    mirrored: true,
    videoWidth: 640,
    videoHeight: 480,
    viewportWidth: 1280,
    viewportHeight: 720,
    calibration: DEFAULT_CALIBRATION_DATA,
  });
  assert.equal(mapped.mappingMode, 'cover_direct');
  assert.ok(
    Math.abs(mapped.normalized.x - mapped.coverVisual.x) < 0.001,
    `expected exact 1:1 X alignment (${mapped.coverVisual.x}), got ${mapped.normalized.x}`,
  );
  assert.ok(
    Math.abs(mapped.normalized.y - mapped.coverVisual.y) < 0.001,
    `expected exact 1:1 Y alignment (${mapped.coverVisual.y}), got ${mapped.normalized.y}`,
  );

  // Slow continuous finger motion (0.005/frame) must NOT freeze or trail behind default deadZone
  const ctrl = new AirCursorController();
  let lastX = 0.5;
  for (let i = 0; i < 10; i++) {
    const rawX = 0.5 - i * 0.005; // mirrored moves right +0.005 per frame
    const out = ctrl.update({
      enabled: true,
      hands: [makeHand(rawX, 0.5)],
      headPose: IDLE_HEAD,
      gaze: IDLE_GAZE,
      calibration: DEFAULT_CALIBRATION_DATA,
      preferences: DEFAULT_AIRSPACE_PREFERENCES,
      viewportWidth: 1280,
      viewportHeight: 720,
      videoWidth: 640,
      videoHeight: 480,
      isSelecting: false,
      dwellProgress: 0,
      nowMs: 100 + i * 33,
    });
    lastX = out.normalizedPoint.x;
  }
  const targetX = 0.5 + 9 * 0.005; // 0.545
  assert.ok(
    Math.abs(lastX - targetX) < 0.012,
    `expected slow fingertip tracking near ${targetX.toFixed(3)}, got ${lastX.toFixed(3)}`,
  );
});

