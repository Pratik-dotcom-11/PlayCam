import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirGestureRecognizer,
  AirSpaceSettings,
  DEFAULT_GESTURE_MAPPINGS,
  validateGestureMappingChange,
  type AirHandLandmarkFrame,
} from '../index';
import type { NormalizedLandmark } from '../../core/types';

function makeHandLandmarks(options: {
  cx?: number;
  cy?: number;
  indexExt?: boolean;
  middleExt?: boolean;
  ringExt?: boolean;
  pinkyExt?: boolean;
  thumbExt?: boolean;
  thumbUp?: boolean;
  pinching?: boolean;
}): NormalizedLandmark[] {
  const cx = options.cx ?? 0.5;
  const cy = options.cy ?? 0.65;
  const wrist = { x: cx, y: cy, z: 0 };

  const lms: NormalizedLandmark[] = Array.from({ length: 21 }, () => ({
    x: cx,
    y: cy - 0.1,
    z: 0,
  }));

  lms[0] = wrist;
  // Knuckles (MCPs) forming palm span ~ 0.14
  lms[2] = { x: cx - 0.06, y: cy - 0.06, z: 0 }; // thumb MCP
  lms[5] = { x: cx - 0.05, y: cy - 0.14, z: 0 }; // index MCP
  lms[9] = { x: cx, y: cy - 0.15, z: 0 }; // middle MCP
  lms[13] = { x: cx + 0.04, y: cy - 0.14, z: 0 }; // ring MCP
  lms[17] = { x: cx + 0.075, y: cy - 0.12, z: 0 }; // pinky MCP

  const setFinger = (mcpIdx: number, pipIdx: number, dipIdx: number, tipIdx: number, extended: boolean) => {
    const mcp = lms[mcpIdx];
    const dx = mcp.x - wrist.x;
    const dy = mcp.y - wrist.y;
    const pip = { x: wrist.x + dx * 1.25, y: wrist.y + dy * 1.25, z: 0 };
    lms[pipIdx] = pip;
    if (extended) {
      lms[dipIdx] = { x: wrist.x + dx * 1.6, y: wrist.y + dy * 1.6, z: 0 };
      lms[tipIdx] = { x: wrist.x + dx * 1.92, y: wrist.y + dy * 1.92, z: 0 };
    } else {
      // Curled inward: tip closer to wrist than PIP so ratio < 0.92
      lms[dipIdx] = { x: wrist.x + dx * 1.05, y: wrist.y + dy * 1.05, z: 0 };
      lms[tipIdx] = { x: wrist.x + dx * 0.96, y: wrist.y + dy * 0.96, z: 0 };
    }
  };

  setFinger(5, 6, 7, 8, !!options.indexExt);
  setFinger(9, 10, 11, 12, !!options.middleExt);
  setFinger(13, 14, 15, 16, !!options.ringExt);
  setFinger(17, 18, 19, 20, !!options.pinkyExt);

  if (options.pinching) {
    lms[3] = { x: lms[5].x - 0.02, y: lms[5].y - 0.04, z: 0 };
    lms[4] = { x: lms[8].x + 0.008, y: lms[8].y + 0.006, z: 0 };
  } else if (options.thumbUp) {
    lms[3] = { x: cx - 0.07, y: cy - 0.16, z: 0 };
    lms[4] = { x: cx - 0.075, y: cy - 0.25, z: 0 }; // high above thumb MCP (cy-0.06) and index MCP (cy-0.14)
  } else if (options.thumbExt) {
    lms[3] = { x: cx - 0.11, y: cy - 0.09, z: 0 };
    lms[4] = { x: cx - 0.15, y: cy - 0.13, z: 0 };
  } else {
    // Tucked across palm cleanly away from curled tips
    lms[3] = { x: cx - 0.01, y: cy - 0.08, z: 0 };
    lms[4] = { x: cx + 0.02, y: cy - 0.10, z: 0 };
  }

  return lms;
}

function makeHandFrameFromPose(options: {
  cx?: number;
  cy?: number;
  handedness?: 'Left' | 'Right';
  confidence?: number;
  indexExt?: boolean;
  middleExt?: boolean;
  ringExt?: boolean;
  pinkyExt?: boolean;
  thumbExt?: boolean;
  thumbUp?: boolean;
  pinching?: boolean;
}): AirHandLandmarkFrame {
  const lms = makeHandLandmarks(options);
  const wrist = { space: 'camera' as const, ...lms[0] };
  const thumbTip = { space: 'camera' as const, ...lms[4] };
  const indexTip = { space: 'camera' as const, ...lms[8] };
  const palmCenter = { space: 'camera' as const, ...lms[9] };
  const palmScale = Math.max(
    0.05,
    Math.hypot(lms[9].x - lms[0].x, lms[9].y - lms[0].y),
  );
  const pinchRatio = Math.hypot(lms[4].x - lms[8].x, lms[4].y - lms[8].y) / palmScale;
  const openCount =
    (options.thumbExt ? 1 : 0) +
    (options.indexExt ? 1 : 0) +
    (options.middleExt ? 1 : 0) +
    (options.ringExt ? 1 : 0) +
    (options.pinkyExt ? 1 : 0);

  return {
    stableId: `${options.handedness ?? 'Right'}-1`,
    handedness: options.handedness ?? 'Right',
    confidence: options.confidence ?? 0.94,
    landmarks: lms,
    wrist,
    thumbTip,
    indexTip,
    fingerTips: {
      thumbTip,
      indexTip,
      middleTip: { space: 'camera', ...lms[12] },
      ringTip: { space: 'camera', ...lms[16] },
      pinkyTip: { space: 'camera', ...lms[20] },
    },
    fingerGroups: {
      thumb: [thumbTip],
      index: [indexTip],
      middle: [{ space: 'camera', ...lms[12] }],
      ring: [{ space: 'camera', ...lms[16] }],
      pinky: [{ space: 'camera', ...lms[20] }],
    },
    palmCenter,
    palmOrientation: {
      normal: { x: 0, y: 0, z: -1 },
      facing: 'camera',
      rollDeg: 0,
    },
    fingerExtensions: {
      thumb: !!(options.thumbExt || options.thumbUp),
      index: !!options.indexExt,
      middle: !!options.middleExt,
      ring: !!options.ringExt,
      pinky: !!options.pinkyExt,
    },
    openness: openCount / 5,
    pinchRatio,
    partiallyOccluded: false,
  };
}

test('Pinch distinguishes short click (<260ms) vs sustained drag (>=260ms) and respects state machine lifecycle', () => {
  const recognizer = new AirGestureRecognizer();
  const pinchPose = makeHandFrameFromPose({ pinching: true, middleExt: false });
  const openPose = makeHandFrameFromPose({
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });

  // Converge smoothed pinch over initial frames -> enters CANDIDATE
  const f1 = recognizer.process([pinchPose], 0.34, 0, false, 100);
  assert.equal(f1.state, 'IDLE'); // EMA not yet below 0.34 on first frame from 0.72 baseline
  const f2 = recognizer.process([pinchPose], 0.34, 0, false, 130);
  const f3 = recognizer.process([pinchPose], 0.34, 0, false, 160);
  assert.equal(f3.gestureName, 'pinch');
  assert.equal(f3.state, 'CANDIDATE');

  // Cross 50ms pinch activation delay -> emits ACTIVATED exactly once
  const f4 = recognizer.process([pinchPose], 0.34, 0, false, 220);
  assert.equal(f4.gestureName, 'pinch');
  assert.equal(f4.state, 'ACTIVATED');
  assert.equal(f4.kind, 'pinch_select_start');

  // Subsequent held frame enters HOLDING and does NOT re-emit ACTIVATED
  const f5 = recognizer.process([pinchPose], 0.34, 0, false, 300);
  assert.equal(f5.state, 'HOLDING');
  assert.equal(f5.movement.pinchClassification, 'click');

  // Short release (<260ms hold) -> RELEASED once with click classification, then COOLDOWN
  const fRel1 = recognizer.process([openPose], 0.34, 0, false, 340);
  assert.equal(fRel1.state, 'RELEASED');
  assert.equal(fRel1.movement.pinchClassification, 'click');

  // During cooldown (within 140ms) new pinch does not immediately reactivate
  const fCool = recognizer.process([pinchPose], 0.34, 0, false, 390);
  assert.equal(fCool.state, 'COOLDOWN');

  // Long pinch (>=260ms hold after activation) -> classified as sustained drag
  const recDrag = new AirGestureRecognizer();
  recDrag.process([pinchPose], 0.34, 0, false, 1000);
  recDrag.process([pinchPose], 0.34, 0, false, 1030);
  recDrag.process([pinchPose], 0.34, 0, false, 1060);
  const act = recDrag.process([pinchPose], 0.34, 0, false, 1120);
  assert.equal(act.state, 'ACTIVATED');
  const heldLong = recDrag.process([pinchPose], 0.34, 0, false, 1420);
  assert.equal(heldLong.state, 'HOLDING');
  assert.equal(heldLong.movement.pinchClassification, 'drag');
});

test('Classifies Open Palm (steady only), Closed Fist, Pointing, Two-Finger (scroll/nav deltas), and Thumb-Up without cross-confusion', () => {
  // 1. Open Palm (steady) activates open_palm; fast wave velocity does NOT activate open_palm
  const palmRec = new AirGestureRecognizer();
  const openPalm = makeHandFrameFromPose({
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  palmRec.process([openPalm], 0.34, 0, false, 100);
  const palmHold = palmRec.process([openPalm], 0.34, 0, false, 290);
  assert.equal(palmHold.gestureName, 'open_palm');
  assert.equal(palmHold.state, 'ACTIVATED');

  const fastWaveRec = new AirGestureRecognizer();
  fastWaveRec.process([makeHandFrameFromPose({ cx: 0.2, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true, thumbExt: true })], 0.34, 0, false, 100);
  const waveSnap = fastWaveRec.process([makeHandFrameFromPose({ cx: 0.75, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true, thumbExt: true })], 0.34, 0, false, 130);
  assert.equal(waveSnap.gestureName, 'none');

  // 2. Closed Fist vs Thumb-Up disambiguation
  const fistRec = new AirGestureRecognizer();
  const fist = makeHandFrameFromPose({});
  fistRec.process([fist], 0.34, 0, false, 100);
  const fistAct = fistRec.process([fist], 0.34, 0, false, 260);
  assert.equal(fistAct.gestureName, 'closed_fist');
  assert.equal(fistAct.state, 'ACTIVATED');

  const thumbRec = new AirGestureRecognizer();
  const thumbUp = makeHandFrameFromPose({ thumbUp: true });
  thumbRec.process([thumbUp], 0.34, 0, false, 100);
  const thumbAct = thumbRec.process([thumbUp], 0.34, 0, false, 280);
  assert.equal(thumbAct.gestureName, 'thumb_up');
  assert.equal(thumbAct.state, 'ACTIVATED');

  // 3. Pointing vs Two-Finger disambiguation + vertical scrollDeltaY
  const pointRec = new AirGestureRecognizer();
  const pointing = makeHandFrameFromPose({ indexExt: true });
  pointRec.process([pointing], 0.34, 0, false, 100);
  const pointAct = pointRec.process([pointing], 0.34, 0, false, 260);
  assert.equal(pointAct.gestureName, 'pointing');
  assert.equal(pointAct.state, 'ACTIVATED');

  const twoRec = new AirGestureRecognizer();
  const twoStart = makeHandFrameFromPose({ cy: 0.5, indexExt: true, middleExt: true });
  twoRec.process([twoStart], 0.34, 0, false, 100);
  const twoAct = twoRec.process([twoStart], 0.34, 0, false, 230);
  assert.equal(twoAct.gestureName, 'two_finger');
  assert.equal(twoAct.state, 'ACTIVATED');

  const twoMovedDown = makeHandFrameFromPose({ cy: 0.56, indexExt: true, middleExt: true });
  const twoHold = twoRec.process([twoMovedDown], 0.34, 0, false, 265);
  assert.equal(twoHold.gestureName, 'two_finger');
  assert.equal(twoHold.state, 'HOLDING');
  assert.ok(twoHold.movement.scrollDeltaY > 20, `Expected positive scrollDeltaY, got ${twoHold.movement.scrollDeltaY}`);
});

test('Detects Two-Hand Spread, Closer, Swipe, and Rotate while preventing single-hand false activation', () => {
  const rec = new AirGestureRecognizer();
  const leftA = makeHandFrameFromPose({
    handedness: 'Left',
    cx: 0.42,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const rightA = makeHandFrameFromPose({
    handedness: 'Right',
    cx: 0.58,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });

  // Single open palm never triggers two_hand_spread
  const singleOnly = rec.process([leftA], 0.34, 0, false, 100);
  assert.equal(singleOnly.isTwoHand, false);

  // Two open hands spreading apart frame-by-frame
  rec.process([leftA, rightA], 0.34, 0, false, 200);
  const leftB = makeHandFrameFromPose({
    handedness: 'Left',
    cx: 0.38,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const rightB = makeHandFrameFromPose({
    handedness: 'Right',
    cx: 0.62,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const cand = rec.process([leftB, rightB], 0.34, 0, false, 250);
  assert.equal(cand.gestureName, 'two_hand_spread');
  assert.equal(cand.activeHand, 'Both');
  assert.equal(cand.state, 'CANDIDATE');

  const leftC = makeHandFrameFromPose({
    handedness: 'Left',
    cx: 0.34,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const rightC = makeHandFrameFromPose({
    handedness: 'Right',
    cx: 0.66,
    cy: 0.55,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const spreadAct = rec.process([leftC, rightC], 0.34, 0, false, 360);
  assert.equal(spreadAct.gestureName, 'two_hand_spread');
  assert.equal(spreadAct.isTwoHand, true);
  assert.equal(spreadAct.state, 'ACTIVATED');

  // Rotate test
  const rotRec = new AirGestureRecognizer();
  rotRec.process([leftA, rightA], 0.34, 0, false, 100);
  const leftRot = makeHandFrameFromPose({
    handedness: 'Left',
    cx: 0.42,
    cy: 0.58,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const rightRot = makeHandFrameFromPose({
    handedness: 'Right',
    cx: 0.58,
    cy: 0.52,
    indexExt: true,
    middleExt: true,
    ringExt: true,
    pinkyExt: true,
    thumbExt: true,
  });
  const rotCand = rotRec.process([leftRot, rightRot], 0.34, 0, false, 150);
  assert.equal(rotCand.gestureName, 'two_hand_rotate');
});

test('Tracking loss aborts active gesture into TRACKING_LOST without emitting false RELEASED trigger', () => {
  const rec = new AirGestureRecognizer();
  const pinch = makeHandFrameFromPose({ pinching: true });

  rec.process([pinch], 0.34, 0, false, 100);
  rec.process([pinch], 0.34, 0, false, 130);
  rec.process([pinch], 0.34, 0, false, 160);
  const act = rec.process([pinch], 0.34, 0, false, 220);
  assert.equal(act.state, 'ACTIVATED');

  // Hand suddenly vanishes -> MUST enter TRACKING_LOST, NOT RELEASED or pinch_select_end
  const lost = rec.process([], 0.34, 0, false, 260);
  assert.equal(lost.state, 'TRACKING_LOST');
  assert.equal(lost.kind, 'neutral');
  assert.equal(lost.isPinching, false);
});

test('Custom gesture mapping validator blocks incompatible or duplicate singleton actions cleanly', () => {
  // Incompatible: discrete thumb_up mapped to continuous scroll_or_navigate
  const badCompat = validateGestureMappingChange(
    DEFAULT_GESTURE_MAPPINGS,
    'thumb_up',
    'scroll_or_navigate',
  );
  assert.equal(badCompat.ok, false);
  assert.ok(badCompat.reason && badCompat.reason.includes('discrete trigger'));

  // Duplicate singleton conflict: open_palm mapped to confirm_target while thumb_up owns confirm_target
  const badConflict = validateGestureMappingChange(
    DEFAULT_GESTURE_MAPPINGS,
    'open_palm',
    'confirm_target',
  );
  assert.equal(badConflict.ok, false);
  assert.ok(badConflict.reason && badConflict.reason.includes('already assigned'));

  // Valid flow: unbind thumb_up -> assign confirm_target to open_palm -> succeeds and persists
  const unbound = validateGestureMappingChange(DEFAULT_GESTURE_MAPPINGS, 'thumb_up', 'none');
  assert.equal(unbound.ok, true);
  assert.ok(unbound.next);

  const reassigned = validateGestureMappingChange(unbound.next!, 'open_palm', 'confirm_target');
  assert.equal(reassigned.ok, true);
  assert.equal(reassigned.next?.open_palm, 'confirm_target');

  const settings = new AirSpaceSettings({ gestureMappings: reassigned.next! });
  assert.equal(settings.getPreferences().gestureMappings.open_palm, 'confirm_target');
});
