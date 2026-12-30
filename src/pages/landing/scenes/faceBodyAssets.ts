import * as THREE from 'three';

/**
 * Procedural anatomical sculpture geometries and surface micro-textures for
 * the Face & Body tracking showcase. Crafted for realistic classical human
 * proportions, smooth lighting falloff, and zero external asset dependencies.
 */

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(edge1 - edge0, 1e-5)));
  return t * t * (3 - 2 * t);
}

/**
 * Subtle honed alabaster / warm plaster-stone micro-grain roughness + bump map
 * so directional studio light sculpts facial planes and body musculature
 * softly without looking like shiny plastic or metal tubes.
 */
export function createSculptureMicroTexture(): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');

  if (rCtx && bCtx) {
    const rImg = rCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const wave =
          Math.sin(x * 0.08 + Math.sin(y * 0.06) * 2.1) * 0.25 +
          Math.cos(y * 0.09 + x * 0.04) * 0.25 +
          0.5;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const grain = hash - Math.floor(hash);
        const micro = wave * 0.45 + grain * 0.55;

        const rVal = Math.round(138 + micro * 52); // matte-satin ~0.54..0.74 linear roughness
        const bVal = Math.round(118 + micro * 24);
        const idx = (y * size + x) * 4;

        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;

        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
    }
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { roughnessMap, bumpMap };
}

/**
 * Anatomically sculpted human head geometry (centered near the cranium mid-line).
 * Models rounded occipital back-of-head, flat temporal planes, brow ridge,
 * recessed orbital eye sockets, nasal bridge/tip/nostrils, malar cheekbones,
 * angular mandibular jawline, defined chin, parted sculpted lips, and neck seat.
 */
export function createSculptedHeadGeometry(widthSegs = 68, heightSegs = 54): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, widthSegs, heightSegs);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x);

    // Base realistic cranial proportions (wider upper-back cranium, taller face)
    x *= 0.8;
    y *= 1.12;
    z *= 0.94;

    // Fuller occipital back skull (classical human head profile is deeper behind ears)
    if (z < 0) {
      const backCranium = smoothstep(-0.35, 0.55, y) * smoothstep(0.0, -0.8, z);
      z -= backCranium * 0.16;
      // Gently taper lower occiput inward toward nape of neck
      const napeTaper = smoothstep(-0.15, -0.95, y) * smoothstep(0.0, -0.75, z);
      z += napeTaper * 0.34;
    }

    // Subtle flattened temporal planes on the sides of the forehead/temples
    const temple =
      smoothstep(0.45, 0.78, ax) *
      Math.exp(-(y - 0.38) * (y - 0.38) * 6.5) *
      smoothstep(-0.25, 0.35, z);
    x -= Math.sign(x) * temple * 0.055;

    // Lower face / jawline taper — preserve distinct jaw angle (gonial corner)
    if (y < 0.05) {
      const lowerT = smoothstep(0.05, -1.06, y);
      // Keep jaw wider through y = -0.35..-0.55, then curve smoothly toward chin
      const chinNarrow = Math.pow(lowerT, 1.48);
      x *= 1.0 - chinNarrow * 0.52;
      // Flatten underside of jaw gently forward
      if (z > -0.15) {
        const jawForward = smoothstep(-0.2, 0.65, z) * Math.exp(-(y + 0.58) * (y + 0.58) * 14);
        x += Math.sign(x) * jawForward * 0.075 * (1 - smoothstep(0.18, 0.62, ax) * 0.3);
      }
      // Submental tuck under chin so jaw defines crisply against neck
      if (y < -0.78 && z < 0.45) {
        y += smoothstep(-0.78, -1.12, y) * smoothstep(0.45, -0.15, z) * 0.12;
      }
    }

    // Front facial anatomy sculpting
    if (z > 0.05) {
      const frontMask = smoothstep(0.05, 0.35, z);

      // Gentle forehead fullness curving into brow ridge
      const forehead =
        Math.exp(-x * x * 3.8) * Math.exp(-(y - 0.64) * (y - 0.64) * 7.5) * frontMask;
      z += forehead * 0.08;

      // Supraorbital brow ridge (slightly recessed glabella between brows)
      const browArc =
        Math.exp(-(ax - 0.25) * (ax - 0.25) * 14) *
        Math.exp(-(y - 0.32) * (y - 0.32) * 32) *
        frontMask;
      z += browArc * 0.085;
      const glabella =
        Math.exp(-x * x * 36) * Math.exp(-(y - 0.32) * (y - 0.32) * 34) * frontMask;
      z += glabella * 0.032;

      // Deep recessed orbital eye sockets
      const eyeSocket =
        Math.exp(-(ax - 0.28) * (ax - 0.28) * 28) *
        Math.exp(-(y - 0.15) * (y - 0.15) * 38) *
        frontMask;
      z -= eyeSocket * 0.145;

      // Cheekbones (zygomatic / malar prominence)
      const cheek =
        Math.exp(-(ax - 0.41) * (ax - 0.41) * 13) *
        Math.exp(-(y + 0.04) * (y + 0.04) * 18) *
        frontMask;
      z += cheek * 0.105;
      x += Math.sign(x) * cheek * 0.045;

      // Subtle hollow below cheekbones for lifelike planar turn
      const cheekHollow =
        Math.exp(-(ax - 0.44) * (ax - 0.44) * 18) *
        Math.exp(-(y + 0.34) * (y + 0.34) * 18) *
        frontMask;
      z -= cheekHollow * 0.035;

      // Defined nasal bridge -> straight/slightly curved projection -> tip -> alae (nostrils)
      const noseY = smoothstep(0.26, -0.18, y) * smoothstep(-0.34, -0.14, y);
      const bridgeProfile = Math.exp(-x * x * 48) * noseY * frontMask;
      const noseHeight = 0.06 + smoothstep(0.24, -0.14, y) * 0.165;
      z += bridgeProfile * noseHeight;

      const noseTip =
        Math.exp(-x * x * 52) * Math.exp(-(y + 0.16) * (y + 0.16) * 58) * frontMask;
      z += noseTip * 0.08;
      y -= noseTip * 0.015;

      const nostrils =
        Math.exp(-(ax - 0.115) * (ax - 0.115) * 115) *
        Math.exp(-(y + 0.21) * (y + 0.21) * 120) *
        frontMask;
      z += nostrils * 0.055;
      x += Math.sign(x) * nostrils * 0.025;

      // Philtrum dip under nose septum
      const philtrum =
        Math.exp(-x * x * 95) * Math.exp(-(y + 0.31) * (y + 0.31) * 85) * frontMask;
      z -= philtrum * 0.032;

      // Slight rounded muzzle curvature (maxilla & mandible arc)
      const muzzle =
        Math.exp(-x * x * 9) * Math.exp(-(y + 0.45) * (y + 0.45) * 12) * frontMask;
      z += muzzle * 0.075;

      // Upper lip with subtle Cupid's bow + fuller lower lip + parting shadow line
      const lipWidth = Math.exp(-x * x * 18);
      const upperLip =
        lipWidth * Math.exp(-(y + 0.415) * (y + 0.415) * 260) * frontMask;
      const lowerLip =
        Math.exp(-x * x * 24) * Math.exp(-(y + 0.505) * (y + 0.505) * 220) * frontMask;
      const mouthPart =
        Math.exp(-x * x * 20) * Math.exp(-(y + 0.46) * (y + 0.46) * 420) * frontMask;
      z += upperLip * 0.052 + lowerLip * 0.058 - mouthPart * 0.048;

      // Subtle labiomental crease + defined chin (mentum)
      const chinCrease =
        Math.exp(-x * x * 20) * Math.exp(-(y + 0.61) * (y + 0.61) * 75) * frontMask;
      const chin =
        Math.exp(-x * x * 22) * Math.exp(-(y + 0.78) * (y + 0.78) * 32) * frontMask;
      z -= chinCrease * 0.032;
      z += chin * 0.095;
      y -= chin * 0.025;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Subtle sculpted anatomical ear (pinna) shaped to attach along each temple side.
 */
export function createEarGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.2);
  shape.bezierCurveTo(-0.08, -0.22, -0.14, -0.1, -0.12, 0.04);
  shape.bezierCurveTo(-0.15, 0.2, -0.06, 0.31, 0.06, 0.28);
  shape.bezierCurveTo(0.14, 0.25, 0.14, 0.06, 0.1, -0.08);
  shape.bezierCurveTo(0.08, -0.17, 0.04, -0.2, 0, -0.2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.center();
  geo.rotateY(Math.PI * 0.42);
  return geo;
}

/**
 * Smooth classical sculpted neck flaring gently into upper trapezius/clavicle collar.
 */
export function createNeckBustGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.84, -0.74),
    new THREE.Vector2(0.76, -0.52),
    new THREE.Vector2(0.54, -0.3),
    new THREE.Vector2(0.36, -0.1),
    new THREE.Vector2(0.33, 0.14),
    new THREE.Vector2(0.36, 0.36),
    new THREE.Vector2(0.31, 0.5),
    new THREE.Vector2(0.01, 0.52),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // Flatten shoulder base front-to-back so collar reads cleanly like a classical bust
    const collarT = smoothstep(-0.15, -0.72, y);
    x *= 1.0 + collarT * 0.52;
    z *= 1.0 - collarT * 0.34;
    // Slight forward natural cervical tilt
    z += smoothstep(-0.3, 0.4, y) * 0.055;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted anatomical human torso loft spanning pelvis bottom (-0.30) through
 * iliac hips, tapered athletic waist, ribcage, sculpted pectorals & scapulae,
 * up to trapezius/collar base (+1.08).
 */
export function createSculptedTorsoGeometry(): THREE.BufferGeometry {
  const slices = 38;
  const radialSegs = 40;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let sy = 0; sy <= slices; sy++) {
    const v = sy / slices;
    const y = THREE.MathUtils.lerp(-0.3, 1.08, v);

    // Anatomical width (half-X) profile: pelvis -> hips -> waist -> ribs -> chest -> shoulders -> neck
    const hipW = 0.33 * Math.exp(-Math.pow((y + 0.05) / 0.24, 2));
    const waistW = 0.245;
    const ribW = 0.31 * smoothstep(0.18, 0.65, y);
    const chestW = 0.385 * Math.exp(-Math.pow((y - 0.8) / 0.28, 2));
    const neckTaper = smoothstep(0.92, 1.08, y);

    let rx = Math.max(waistW, hipW, ribW * 0.96, chestW);
    // Cap bottom pelvis smoothly & taper top cleanly into neck
    const bottomCap = Math.pow(smoothstep(-0.3, -0.14, y), 0.55);
    rx = THREE.MathUtils.lerp(rx, 0.14, neckTaper) * Math.max(0.06, bottomCap);

    // Anatomical depth (half-Z)
    const hipD = 0.205 * Math.exp(-Math.pow((y + 0.06) / 0.22, 2));
    const chestD = 0.225 * Math.exp(-Math.pow((y - 0.72) / 0.34, 2));
    let rz = Math.max(0.165, hipD, chestD);
    rz = THREE.MathUtils.lerp(rz, 0.125, neckTaper) * Math.max(0.06, bottomCap);

    for (let sx = 0; sx <= radialSegs; sx++) {
      const u = sx / radialSegs;
      const theta = u * Math.PI * 2;
      const cx = Math.cos(theta);
      const sz = Math.sin(theta); // +sz = front (+Z), -sz = back (-Z)

      let px = cx * rx;
      let pz = sz * rz;

      // Subtle anatomical surface contours
      if (sz > 0) {
        // Sculpted pectorals & sternum valley
        const pecMask = Math.exp(-Math.pow((y - 0.74) / 0.16, 2)) * sz;
        const pecLobe = Math.exp(-Math.pow((Math.abs(cx) - 0.48) / 0.34, 2));
        pz += pecMask * pecLobe * 0.055;
        // Subtle lower rib / abdominal taper
        const abLine = Math.exp(-Math.pow(cx / 0.28, 2)) * Math.exp(-Math.pow((y - 0.34) / 0.24, 2)) * sz;
        pz += abLine * 0.018;
      } else {
        // Subtle spinal furrow along the center back + glute fullness below
        const spine = Math.exp(-Math.pow(cx / 0.18, 2)) * smoothstep(-0.08, 0.92, y) * (-sz);
        pz += spine * 0.028;
        const glute =
          Math.exp(-Math.pow((y + 0.12) / 0.16, 2)) *
          Math.exp(-Math.pow((Math.abs(cx) - 0.45) / 0.36, 2)) *
          (-sz);
        pz -= glute * 0.062;
        const scapula =
          Math.exp(-Math.pow((y - 0.76) / 0.18, 2)) *
          Math.exp(-Math.pow((Math.abs(cx) - 0.48) / 0.3, 2)) *
          (-sz);
        pz -= scapula * 0.032;
      }

      // Gentle anatomical S-curve spinal posture (lumbar forward, thoracic back)
      pz += Math.sin(v * Math.PI * 1.85 - 0.5) * 0.026;

      positions.push(px, y, pz);
      uvs.push(u, v);
    }
  }

  for (let sy = 0; sy < slices; sy++) {
    for (let sx = 0; sx < radialSegs; sx++) {
      const a = sy * (radialSegs + 1) + sx;
      const b = a + radialSegs + 1;
      indices.push(a, a + 1, b);
      indices.push(b, a + 1, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Muscular anatomical limb segment oriented along +Y from -0.5 to +0.5.
 * Configured for upper arm, forearm, thigh, or calf contours via profile arrays.
 */
export function createMuscularLimbGeometry(
  profile: readonly (readonly [number, number])[],
  scaleX = 1.0,
  scaleZ = 1.0,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(scaleX, 1.0, scaleZ);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted simplified anatomical foot oriented with toes pointing forward (+Z),
 * flat sole at y = 0, rounded heel, and tapered arched instep.
 */
export function createSculptedFootGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Side profile of a human foot (+X = forward toe direction, +Y = up)
  shape.moveTo(-0.08, 0.0);
  shape.lineTo(0.24, 0.0);
  shape.quadraticCurveTo(0.27, 0.04, 0.22, 0.068);
  shape.quadraticCurveTo(0.11, 0.1, 0.04, 0.155);
  shape.lineTo(-0.045, 0.15);
  shape.quadraticCurveTo(-0.105, 0.08, -0.08, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.092,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 4,
    curveSegments: 14,
  });
  // Center width on Z, align heel/toe forward along +Z, keep sole flat near y = 0
  geo.translate(0, 0, -0.046);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted simplified mannequin hand (palm wedge + subtle thumb contour)
 * oriented along -Y so arms end organically instead of bare spherical knobs.
 */
export function createSculptedHandGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.038, 0.02);
  shape.lineTo(0.038, 0.02);
  shape.quadraticCurveTo(0.052, -0.06, 0.044, -0.14);
  shape.quadraticCurveTo(0.03, -0.225, 0.0, -0.235);
  shape.quadraticCurveTo(-0.03, -0.225, -0.046, -0.14);
  // Subtle thumb spur
  shape.lineTo(-0.072, -0.11);
  shape.quadraticCurveTo(-0.078, -0.06, -0.038, 0.02);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.014);
  geo.rotateY(Math.PI * 0.42);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Subtle curved upper/lower eyelid arc fitted into the recessed orbital socket.
 */
export function createEyelidGeometry(): THREE.BufferGeometry {
  const geo = new THREE.TorusGeometry(0.115, 0.018, 10, 22, Math.PI * 0.92);
  geo.scale(1.06, 0.56, 0.85);
  return geo;
}

/**
 * Accurate facial landmark coordinates matching our sculpted head geometry
 * (sits cleanly on the surface ~0.012 forward so lines never float awkwardly).
 */
export const REALISTIC_FACE_LANDMARKS: readonly (readonly [number, number, number])[] = [
  // Left brow (0-2) + Left eye contour (3-6)
  [-0.44, 0.36, 0.84], [-0.27, 0.41, 0.93], [-0.11, 0.35, 0.96],
  [-0.37, 0.17, 0.86], [-0.25, 0.21, 0.89], [-0.14, 0.16, 0.88], [-0.25, 0.12, 0.88],
  // Right brow (7-9) + Right eye contour (10-13)
  [0.11, 0.35, 0.96], [0.27, 0.41, 0.93], [0.44, 0.36, 0.84],
  [0.14, 0.16, 0.88], [0.25, 0.21, 0.89], [0.37, 0.17, 0.86], [0.25, 0.12, 0.88],
  // Nose bridge + tip + nostrils (14-18)
  [0, 0.26, 1.03], [0, 0.04, 1.15], [0, -0.17, 1.26], [-0.13, -0.22, 1.07], [0.13, -0.22, 1.07],
  // Sculpted lip line (19-24)
  [-0.24, -0.46, 0.91], [-0.1, -0.41, 1.0], [0, -0.43, 1.02], [0.1, -0.41, 1.0],
  [0.24, -0.46, 0.91], [0, -0.52, 0.98],
  // Cheekbone & subtle jawline trace (25-31)
  [-0.64, 0.04, 0.56], [-0.55, -0.34, 0.62], [-0.36, -0.68, 0.72], [0, -0.86, 0.86],
  [0.36, -0.68, 0.72], [0.55, -0.34, 0.62], [0.64, 0.04, 0.56],
];

export const REALISTIC_FACE_CONTOURS: readonly (readonly [number, number])[] = [
  // Brows
  [0, 1], [1, 2], [7, 8], [8, 9],
  // Eye contours
  [3, 4], [4, 5], [5, 6], [6, 3],
  [10, 11], [11, 12], [12, 13], [13, 10],
  // Nose bridge & wings
  [14, 15], [15, 16], [16, 17], [16, 18],
  // Lip trace
  [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 25], [25, 19],
  // Subtle jaw contour
  [26, 27], [27, 28], [28, 29], [29, 30], [30, 31],
];
