import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AirHandStabilityFilter,
  AirPerformanceManager,
  OneEuroScalar,
} from '../index';
import type { NormalizedLandmark } from '../../core/types';

function makeHandLandmarks(baseX: number, baseY: number): NormalizedLandmark[] {
  const out: NormalizedLandmark[] = [];
  for (let i = 0; i < 21; i++) {
    out.push({
      x: baseX + (i % 5) * 0.01,
      y: baseY + Math.floor(i / 5) * 0.01,
      z: 0,
      visibility: 0.99,
    });
  }
  return out;
}

test('OneEuroScalar damps stationary jitter while tracking rapid steps with low lag', () => {
  const jitterFilter = new OneEuroScalar();
  const rawJitter = [0.5, 0.506, 0.495, 0.505, 0.494, 0.504, 0.496, 0.503];
  const filteredJitter = rawJitter.map((v) => jitterFilter.filter(v, 1 / 30, 1.85, 40));

  const variance = (arr: number[]) => {
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    return arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length;
  };
  assert.ok(
    variance(filteredJitter) < variance(rawJitter) * 0.35,
    `expected stationary jitter variance to drop substantially: raw=${variance(rawJitter)}, filtered=${variance(filteredJitter)}`,
  );

  // Compare single-stage One Euro step response against legacy double EMA (alpha = 0.36 x 2)
  const stepFilter = new OneEuroScalar();
  stepFilter.filter(0.2, 1 / 30, 1.85, 40);
  const euroAfter1 = stepFilter.filter(0.55, 1 / 30, 1.85, 40);

  let ema1 = 0.2;
  let ema2 = 0.2;
  ema1 = ema1 * 0.64 + 0.55 * 0.36;
  ema2 = ema2 * 0.64 + ema1 * 0.36;

  assert.ok(
    euroAfter1 > 0.48,
    `expected One Euro step to follow closely on first fast frame, got ${euroAfter1}`,
  );
  assert.ok(
    euroAfter1 - ema2 > 0.22,
    `expected dramatically lower lag than legacy double EMA (euro=${euroAfter1}, doubleEMA=${ema2})`,
  );
});

test('AirHandStabilityFilter passes rapid sweeps without dropping frames and rejects single-frame impossible teleports', () => {
  const filter = new AirHandStabilityFilter();

  // Frame 1: initialize hand
  const f1 = filter.stabilizeHands(
    [{ handedness: 'Right', wrist: { x: 0.25, y: 0.5, z: 0 }, landmarks: makeHandLandmarks(0.25, 0.5) }],
    0.36,
    0,
  );
  assert.equal(f1.length, 1);

  // Frame 2: fast real sweep of 0.30 (previously dropped by jumpDist > 0.24!)
  const f2 = filter.stabilizeHands(
    [{ handedness: 'Right', wrist: { x: 0.55, y: 0.5, z: 0 }, landmarks: makeHandLandmarks(0.55, 0.5) }],
    0.36,
    33,
  );
  assert.equal(filter.getRejectedOutlierCount(), 0, 'rapid 0.30 sweep must NOT be dropped as an outlier');
  assert.ok(
    f2[0].smoothedLandmarks[8].x > 0.45,
    `expected fingertip to jump forward during fast sweep, got ${f2[0].smoothedLandmarks[8].x}`,
  );

  // Frame 3: impossible single-frame teleport (> 0.38) should be rejected once
  filter.stabilizeHands(
    [{ handedness: 'Right', wrist: { x: 0.96, y: 0.5, z: 0 }, landmarks: makeHandLandmarks(0.96, 0.5) }],
    0.36,
    66,
  );
  assert.equal(filter.getRejectedOutlierCount(), 1, 'single-frame 0.41 teleport should be rejected');

  // If sustained on Frame 4, it must recover immediately
  const f4 = filter.stabilizeHands(
    [{ handedness: 'Right', wrist: { x: 0.96, y: 0.5, z: 0 }, landmarks: makeHandLandmarks(0.96, 0.5) }],
    0.36,
    99,
  );
  assert.ok(
    f4[0].smoothedLandmarks[0].x > 0.85,
    `expected sustained hand relocation to be accepted, got ${f4[0].smoothedLandmarks[0].x}`,
  );
});

test('AirPerformanceManager adapts face cadence and tier with hysteresis under load', () => {
  const perf = new AirPerformanceManager();

  // Default high tier: face runs every 3 frames when hand is driving, every frame when face is needed
  assert.equal(perf.getFaceEveryNFrames(false), 3);
  assert.equal(perf.getFaceEveryNFrames(true), 1);
  assert.equal(perf.shouldRunFace(1, false), true);
  assert.equal(perf.shouldRunFace(2, false), false);
  assert.equal(perf.shouldRunFace(3, false), true);
  assert.equal(perf.shouldRunFace(4, false), false);

  // Record 20 slow hand frames (~34ms) -> transitions to 'lite' tier after hysteresis
  for (let i = 0; i < 20; i++) {
    perf.recordHandInference(34, i * 40);
    perf.recordCombinedFrame(38);
  }
  const liteMetrics = perf.getMetrics(false);
  assert.equal(liteMetrics.perfTier, 'lite');
  assert.equal(liteMetrics.faceEveryNFrames, 8);
  assert.equal(perf.shouldDownscaleInput(1280), true);
  assert.equal(perf.shouldDownscaleInput(640), false);

  // Rolling FPS measurement should report sensible real value
  assert.ok(
    liteMetrics.handInferenceFps !== null && liteMetrics.handInferenceFps >= 20 && liteMetrics.handInferenceFps <= 30,
    `expected measured hand FPS near 25fps for 40ms spacing, got ${liteMetrics.handInferenceFps}`,
  );

  // Render FPS tracker
  for (let i = 0; i < 60; i++) {
    perf.recordRenderFrame(i * 16.67);
  }
  const withRender = perf.getMetrics(false);
  assert.ok(
    withRender.renderFps !== null && withRender.renderFps >= 55 && withRender.renderFps <= 65,
    `expected render FPS near 60fps, got ${withRender.renderFps}`,
  );
});

test('AirHandStabilityFilter cleans up departed hands and resets cleanly without stale state', () => {
  const filter = new AirHandStabilityFilter();
  const initial = filter.stabilizeHands(
    [{ handedness: 'Left', wrist: { x: 0.3, y: 0.4, z: 0 }, landmarks: makeHandLandmarks(0.3, 0.4) }],
    0.36,
    0,
  );
  const firstId = initial[0].stableId;

  // Missing for 9 frames clears slot cleanly
  for (let i = 1; i <= 9; i++) {
    filter.stabilizeHands([], 0.36, i * 33);
  }
  const reacquired = filter.stabilizeHands(
    [{ handedness: 'Left', wrist: { x: 0.3, y: 0.4, z: 0 }, landmarks: makeHandLandmarks(0.3, 0.4) }],
    0.36,
    330,
  );
  assert.notEqual(reacquired[0].stableId, firstId, 'departed hand slot must be purged cleanly');

  filter.reset();
  assert.equal(filter.getRejectedOutlierCount(), 0);
});
