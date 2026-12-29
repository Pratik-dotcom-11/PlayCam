/**
 * Deterministic 3D formation attribute builders for the continuous GPU particle
 * morph sequence:
 *   0: Spherical Cloud
 *   1: Volumetric Smoke
 *   2: Neon Trails
 *   3: Human Silhouette (anatomical contrapposto figure)
 *   4: Multiple Echo Clones (computed smoothly from Silhouette + aCloneIndex on GPU)
 *   5: Luminous Particle Dissolve
 *
 * All heavy motion, turbulence, clone peeling, and dissolve happen 100% in GLSL.
 */

export interface ParticleFormationBuffers {
  readonly position: Float32Array;
  readonly aSphere: Float32Array;
  readonly aSmoke: Float32Array;
  readonly aTrails: Float32Array;
  readonly aSilhouette: Float32Array;
  readonly aDissolve: Float32Array;
  readonly aSeed: Float32Array;
  readonly aCloneIndex: Float32Array; // -2, -1, 0, +1, +2
  readonly aHeightNorm: Float32Array; // 0 (feet) .. 1 (crown)
  readonly aTrailPhase: Float32Array; // 0 .. 1 along trail stream
}

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface LimbSegment {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly r0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z1: number;
  readonly r1: number;
  readonly weight: number;
  readonly depthScale?: number;
}

/**
 * Anatomically proportioned standing human figure in a poised slight contrapposto
 * stance, centered near origin (~3.45 units tall from -1.72 feet to +1.73 crown).
 */
const HUMAN_LIMBS: readonly LimbSegment[] = [
  // Head (cranial dome + slightly narrower jaw)
  { x0: 0.0, y0: 1.36, z0: 0.03, r0: 0.145, x1: 0.0, y1: 1.66, z1: -0.02, r1: 0.175, weight: 0.12, depthScale: 1.08 },
  // Neck
  { x0: 0.0, y0: 1.12, z0: -0.02, r0: 0.105, x1: 0.0, y1: 1.34, z1: 0.01, r1: 0.085, weight: 0.03 },
  // Upper torso / shoulders / chest
  { x0: 0.0, y0: 0.62, z0: 0.0, r0: 0.28, x1: 0.0, y1: 1.1, z1: -0.02, r1: 0.34, weight: 0.17, depthScale: 0.62 },
  // Lower torso / waist to pelvis
  { x0: 0.0, y0: 0.05, z0: 0.0, r0: 0.27, x1: 0.0, y1: 0.62, z1: 0.02, r1: 0.22, weight: 0.12, depthScale: 0.64 },
  // Shoulder cap ridge (left & right for crisp silhouette width)
  { x0: -0.42, y0: 1.02, z0: -0.02, r0: 0.105, x1: -0.18, y1: 1.1, z1: -0.01, r1: 0.11, weight: 0.04 },
  { x0: 0.18, y0: 1.1, z0: -0.01, r0: 0.11, x1: 0.42, y1: 1.02, z1: -0.02, r1: 0.105, weight: 0.04 },
  // Left upper arm & forearm (graceful slight outward reach)
  { x0: -0.42, y0: 1.0, z0: -0.02, r0: 0.092, x1: -0.62, y1: 0.44, z1: 0.05, r1: 0.078, weight: 0.055 },
  { x0: -0.62, y0: 0.44, z0: 0.05, r0: 0.074, x1: -0.82, y1: -0.04, z1: 0.22, r1: 0.054, weight: 0.05 },
  // Left hand
  { x0: -0.82, y0: -0.04, z0: 0.22, r0: 0.06, x1: -0.92, y1: -0.2, z1: 0.3, r1: 0.036, weight: 0.018 },
  // Right upper arm & forearm (raised gently in expressive pose)
  { x0: 0.42, y0: 1.0, z0: -0.02, r0: 0.092, x1: 0.66, y1: 0.56, z1: 0.08, r1: 0.078, weight: 0.055 },
  { x0: 0.66, y0: 0.56, z0: 0.08, r0: 0.074, x1: 0.9, y1: 0.24, z1: 0.32, r1: 0.054, weight: 0.05 },
  // Right hand
  { x0: 0.9, y0: 0.24, z0: 0.32, r0: 0.06, x1: 1.02, y1: 0.14, z1: 0.42, r1: 0.036, weight: 0.018 },
  // Left thigh & shin
  { x0: -0.17, y0: 0.04, z0: 0.01, r0: 0.145, x1: -0.22, y1: -0.78, z1: 0.06, r1: 0.105, weight: 0.075 },
  { x0: -0.22, y0: -0.78, z0: 0.06, r0: 0.1, x1: -0.28, y1: -1.62, z1: -0.02, r1: 0.066, weight: 0.065 },
  // Left foot
  { x0: -0.28, y0: -1.62, z0: -0.04, r0: 0.068, x1: -0.32, y1: -1.66, z1: 0.18, r1: 0.05, weight: 0.015 },
  // Right thigh & shin (subtle step forward)
  { x0: 0.17, y0: 0.04, z0: 0.02, r0: 0.145, x1: 0.25, y1: -0.76, z1: 0.14, r1: 0.105, weight: 0.075 },
  { x0: 0.25, y0: -0.76, z0: 0.14, r0: 0.1, x1: 0.31, y1: -1.62, z1: 0.05, r1: 0.066, weight: 0.065 },
  // Right foot
  { x0: 0.31, y0: -1.62, z0: 0.03, r0: 0.068, x1: 0.36, y1: -1.66, z1: 0.24, r1: 0.05, weight: 0.015 },
];

const CUMULATIVE_WEIGHTS: number[] = [];
let totalWeight = 0;
for (let i = 0; i < HUMAN_LIMBS.length; i++) {
  totalWeight += HUMAN_LIMBS[i].weight;
  CUMULATIVE_WEIGHTS.push(totalWeight);
}

function sampleHumanSilhouettePoint(seedA: number, seedB: number, seedC: number): [number, number, number] {
  const pick = seedA * totalWeight;
  let seg = HUMAN_LIMBS[HUMAN_LIMBS.length - 1];
  for (let i = 0; i < CUMULATIVE_WEIGHTS.length; i++) {
    if (pick <= CUMULATIVE_WEIGHTS[i]) {
      seg = HUMAN_LIMBS[i];
      break;
    }
  }

  const t = seedB;
  const angle = seedC * Math.PI * 2;
  // Bias sampling toward the outer surface shell so contour reads razor-sharp in 3D
  const radialBias = 0.72 + Math.pow(hash(seedA * 913.7 + seedB * 317.3), 0.35) * 0.32;
  const cx = seg.x0 + (seg.x1 - seg.x0) * t;
  const cy = seg.y0 + (seg.y1 - seg.y0) * t;
  const cz = seg.z0 + (seg.z1 - seg.z0) * t;
  const r = (seg.r0 + (seg.r1 - seg.r0) * t) * radialBias;
  const dScale = seg.depthScale ?? 0.92;

  return [
    cx + Math.cos(angle) * r,
    cy + Math.sin(angle) * r * 0.06,
    cz + Math.sin(angle) * r * dScale,
  ];
}

export function buildParticleFormations(count: number): ParticleFormationBuffers {
  const position = new Float32Array(count * 3);
  const aSphere = new Float32Array(count * 3);
  const aSmoke = new Float32Array(count * 3);
  const aTrails = new Float32Array(count * 3);
  const aSilhouette = new Float32Array(count * 3);
  const aDissolve = new Float32Array(count * 3);
  const aSeed = new Float32Array(count);
  const aCloneIndex = new Float32Array(count);
  const aHeightNorm = new Float32Array(count);
  const aTrailPhase = new Float32Array(count);

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const cloneSlots = [-2, -1, 0, 1, 2];

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const u = hash(i + 1.13);
    const v = hash(i + 107.41);
    const w = hash(i + 313.79);
    const q = hash(i + 619.23);

    aSeed[i] = u;

    // 0: Spherical Cloud — crisp Fibonacci core shell + airy secondary atmospheric shell
    const yNorm = 1 - (i / Math.max(1, count - 1)) * 2;
    const radAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
    const thetaFib = goldenAngle * i;
    const isOuterHalo = i % 5 === 0;
    const sphereR = isOuterHalo ? 2.15 + w * 0.85 : 1.48 + (v - 0.5) * 0.28;
    aSphere[i3] = Math.cos(thetaFib) * radAtY * sphereR;
    aSphere[i3 + 1] = yNorm * sphereR * 0.94;
    aSphere[i3 + 2] = Math.sin(thetaFib) * radAtY * sphereR;

    // 1: Volumetric Smoke — multi-lobe billowing rising cloud volume
    const lobe = i % 4;
    const lobeAngle = (lobe / 4) * Math.PI * 2;
    const sAngle = u * Math.PI * 2;
    const sRad = Math.pow(v, 0.48) * 1.95;
    const sx = Math.cos(lobeAngle) * 0.72 + Math.cos(sAngle) * sRad;
    const sy = -0.9 + w * 2.55 + Math.sin(lobe * 2.1) * 0.28;
    const sz = Math.sin(lobeAngle) * 0.55 + Math.sin(sAngle) * sRad * 0.72;
    aSmoke[i3] = sx * (0.72 + (sy + 1.0) * 0.19);
    aSmoke[i3 + 1] = sy;
    aSmoke[i3 + 2] = sz * 0.85;

    // 2: Neon Trails — 4 interlocking high-velocity kinetic light streams
    const stream = i % 4;
    const phase = (Math.floor(i / 4) / Math.max(1, Math.floor(count / 4)));
    const streamAngle = phase * Math.PI * 5.2 + (stream * Math.PI) / 2;
    const ribbonSpread = (w - 0.5) * 0.14;
    const ribbonR = 1.08 + stream * 0.28 + Math.sin(phase * Math.PI * 4 + stream) * 0.22;
    aTrails[i3] = Math.cos(streamAngle) * (ribbonR + ribbonSpread);
    aTrails[i3 + 1] = (phase - 0.5) * 3.85 + Math.cos(streamAngle * 1.5) * 0.18;
    aTrails[i3 + 2] = Math.sin(streamAngle) * (ribbonR + ribbonSpread) * 0.88;
    aTrailPhase[i] = phase;

    // 3: Anatomically proportioned Human Silhouette
    const [hx, hy, hz] = sampleHumanSilhouettePoint(u, v, w);
    aSilhouette[i3] = hx;
    aSilhouette[i3 + 1] = hy;
    aSilhouette[i3 + 2] = hz;
    aHeightNorm[i] = Math.max(0, Math.min(1, (hy + 1.72) / 3.45));

    // Deterministic clone bucket for Stage 4 (more density in the center hero figure)
    const bucketRoll = q;
    let cSlot = 0;
    if (bucketRoll < 0.34) cSlot = 0;
    else if (bucketRoll < 0.54) cSlot = -1;
    else if (bucketRoll < 0.74) cSlot = 1;
    else if (bucketRoll < 0.87) cSlot = -2;
    else cSlot = 2;
    aCloneIndex[i] = cloneSlots[cSlot + 2];

    // 5: Luminous Particle Dissolve — expansive upward sweeping galaxy bokeh field
    const dAngle = u * Math.PI * 2 + w * 2.2;
    const dRad = 1.4 + Math.pow(v, 0.65) * 4.4;
    aDissolve[i3] = Math.cos(dAngle) * dRad + hx * 0.45;
    aDissolve[i3 + 1] = hy * 0.75 + 0.35 + (w - 0.28) * 3.1;
    aDissolve[i3 + 2] = Math.sin(dAngle) * dRad * 0.78 - Math.abs(cSlot) * 0.6;

    // Base position mirrors sphere for initial bounding
    position[i3] = aSphere[i3];
    position[i3 + 1] = aSphere[i3 + 1];
    position[i3 + 2] = aSphere[i3 + 2];
  }

  return {
    position,
    aSphere,
    aSmoke,
    aTrails,
    aSilhouette,
    aDissolve,
    aSeed,
    aCloneIndex,
    aHeightNorm,
    aTrailPhase,
  };
}
