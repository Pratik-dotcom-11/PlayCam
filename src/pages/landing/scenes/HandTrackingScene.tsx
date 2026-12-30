import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  createAnatomicalBoneGeometry,
  createCoordLabelResource,
  createHoloLimbEnvelopeGeometry,
  createHologramShellMaterial,
  createLandmarkReticleTexture,
  createWristDialTexture,
} from './handTrackingAssets';
import {
  HAND_AUX_TRACKING_LINES,
  HAND_BONE_CONNECTIONS,
  HAND_BONE_RADII,
  HAND_FINGERTIP_INDICES,
  HAND_JOINT_RADII,
  HAND_PALM_TRIANGLES,
  HAND_READOUT_SPECS,
  HAND_SCATTER_OFFSETS,
  OPEN_HAND_LANDMARKS,
  PEACE_HAND_LANDMARKS,
  PINCH_HAND_LANDMARKS,
  POINT_HAND_LANDMARKS,
  RELAXED_HAND_LANDMARKS,
  type Vec3Tuple,
} from './sharedHandPose';

interface HandTrackingSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const GRID_Y = -1.78;
const _upAxis = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _normal = new THREE.Vector3();
const _edgeA = new THREE.Vector3();
const _edgeB = new THREE.Vector3();
const _euler = new THREE.Euler();
const _cCoreTip = new THREE.Color('#F2E9DA');
const _cCoreJoint = new THREE.Color('#CC7E50');
const _cCoreWrist = new THREE.Color('#B59A7B');
const _cScratch = new THREE.Color();

function samplePoseSequence(
  poseT: number,
  index: number,
  out: THREE.Vector3,
): void {
  // 0.0 -> 0.25: Open -> Relaxed
  // 0.25 -> 0.50: Relaxed -> Pinch
  // 0.50 -> 0.75: Pinch -> Point
  // 0.75 -> 1.00: Point -> Peace
  let fromPose: readonly Vec3Tuple[];
  let toPose: readonly Vec3Tuple[];
  let localT: number;

  if (poseT < 0.25) {
    fromPose = OPEN_HAND_LANDMARKS;
    toPose = RELAXED_HAND_LANDMARKS;
    localT = smoothRange(poseT, 0.0, 0.25);
  } else if (poseT < 0.5) {
    fromPose = RELAXED_HAND_LANDMARKS;
    toPose = PINCH_HAND_LANDMARKS;
    localT = smoothRange(poseT, 0.25, 0.5);
  } else if (poseT < 0.75) {
    fromPose = PINCH_HAND_LANDMARKS;
    toPose = POINT_HAND_LANDMARKS;
    localT = smoothRange(poseT, 0.5, 0.75);
  } else {
    fromPose = POINT_HAND_LANDMARKS;
    toPose = PEACE_HAND_LANDMARKS;
    localT = smoothRange(poseT, 0.75, 1.0);
  }

  const a = fromPose[index];
  const b = toPose[index];
  out.set(
    THREE.MathUtils.lerp(a[0], b[0], localT),
    THREE.MathUtils.lerp(a[1], b[1], localT),
    THREE.MathUtils.lerp(a[2], b[2], localT),
  );
}

export function HandTrackingScene({ scrollRef }: HandTrackingSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const bonesMeshRef = useRef<THREE.InstancedMesh>(null);
  const envelopeMeshRef = useRef<THREE.InstancedMesh>(null);
  const jointsMeshRef = useRef<THREE.InstancedMesh>(null);
  const jointHaloMeshRef = useRef<THREE.InstancedMesh>(null);
  const dropDotsRef = useRef<THREE.InstancedMesh>(null);
  const wristDialRef = useRef<THREE.Mesh>(null);
  const wristCuffRef = useRef<THREE.Group>(null);
  const gridRef = useRef<THREE.GridHelper>(null);
  const reticleRefs = useRef<Array<THREE.Sprite | null>>([]);
  const coordSpriteRefs = useRef<Array<THREE.Sprite | null>>([]);
  const lastReadoutUpdateRef = useRef(0);
  const readoutCursorRef = useRef(0);
  const wasVisibleRef = useRef(false);

  // Per-joint working buffers (zero per-frame allocations)
  const workingJoints = useMemo(
    () => OPEN_HAND_LANDMARKS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [],
  );
  const poseScratch = useMemo(() => new THREE.Vector3(), []);

  // Textures & dynamic floating coordinate readouts
  const textures = useMemo(() => {
    const reticle = createLandmarkReticleTexture();
    const wristDial = createWristDialTexture();
    const readouts = HAND_READOUT_SPECS.map((spec) =>
      createCoordLabelResource(spec.code, spec.label),
    );
    return { reticle, wristDial, readouts };
  }, []);

  // Shared procedural geometries
  const geometries = useMemo(() => {
    const bone = createAnatomicalBoneGeometry();
    const envelope = createHoloLimbEnvelopeGeometry();
    const joint = new THREE.SphereGeometry(1, 20, 18);
    const jointHalo = new THREE.TorusGeometry(1.65, 0.14, 10, 28);
    const dropDot = new THREE.CircleGeometry(0.055, 20);
    dropDot.rotateX(-Math.PI / 2);

    const wristDialPlane = new THREE.PlaneGeometry(1.9, 1.9);
    wristDialPlane.rotateX(-Math.PI / 2);

    const wristCuff = new THREE.CylinderGeometry(0.5, 0.42, 0.42, 32, 1, true);
    const wristRim = new THREE.TorusGeometry(0.49, 0.018, 12, 48);
    wristRim.rotateX(Math.PI / 2);
    const baseDisc = new THREE.CircleGeometry(2.65, 56);
    baseDisc.rotateX(-Math.PI / 2);

    // Dynamic sculpted translucent palm plate (front + back faces) with pre-allocated normals
    const palmGeo = new THREE.BufferGeometry();
    const palmVerts = new Float32Array(HAND_PALM_TRIANGLES.length * 2 * 3 * 3);
    const palmNorms = new Float32Array(HAND_PALM_TRIANGLES.length * 2 * 3 * 3);
    palmGeo.setAttribute('position', new THREE.BufferAttribute(palmVerts, 3));
    palmGeo.setAttribute('normal', new THREE.BufferAttribute(palmNorms, 3));

    // Fine internal skeletal + auxiliary palmar tracking lines
    const allLines = [...HAND_BONE_CONNECTIONS, ...HAND_AUX_TRACKING_LINES];
    const trackLinesGeo = new THREE.BufferGeometry();
    trackLinesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(allLines.length * 2 * 3), 3),
    );

    // Pinch measurement vector line connecting thumb tip (4) <-> index tip (8)
    const pinchLineGeo = new THREE.BufferGeometry();
    pinchLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));

    // Vertical spatial drop-lines from 5 fingertips down to reference grid
    const dropLinesGeo = new THREE.BufferGeometry();
    dropLinesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(HAND_FINGERTIP_INDICES.length * 2 * 3), 3),
    );

    // Leader lines tethering the 5 floating coordinate cards to their landmarks
    const leaderLinesGeo = new THREE.BufferGeometry();
    leaderLinesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(HAND_READOUT_SPECS.length * 2 * 3), 3),
    );

    return {
      bone,
      envelope,
      joint,
      jointHalo,
      dropDot,
      wristDialPlane,
      wristCuff,
      wristRim,
      baseDisc,
      palmGeo,
      trackLinesGeo,
      pinchLineGeo,
      dropLinesGeo,
      leaderLinesGeo,
      allLines,
    };
  }, []);

  // Materials
  const materials = useMemo(() => {
    const hologramShell = createHologramShellMaterial();

    // Brushed warm porcelain-ivory titanium inner skeletal bones
    const boneMat = new THREE.MeshStandardMaterial({
      color: '#D8C9B5',
      emissive: '#6E3E24',
      emissiveIntensity: 0.14,
      metalness: 0.78,
      roughness: 0.28,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.95,
    });

    // Burnished machined copper precision ball joints (per-instance tinted)
    const jointMat = new THREE.MeshStandardMaterial({
      color: '#F3ECE0',
      emissive: '#9B4F2A',
      emissiveIntensity: 0.26,
      roughness: 0.18,
      metalness: 0.90,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.35,
    });

    const wristRimMat = new THREE.MeshStandardMaterial({
      color: '#CC7E50',
      metalness: 0.95,
      roughness: 0.2,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.35,
    });

    const baseDiscMat = new THREE.MeshStandardMaterial({
      color: '#191714',
      metalness: 0.25,
      roughness: 0.78,
      transparent: true,
      opacity: 0,
      envMapIntensity: 0.5,
    });

    const haloMat = new THREE.MeshBasicMaterial({
      color: '#E0C69E',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const dropDotMat = new THREE.MeshBasicMaterial({
      color: '#D88352',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const trackLineMat = new THREE.LineBasicMaterial({
      color: '#9C9484',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });

    const pinchLineMat = new THREE.LineBasicMaterial({
      color: '#E5CFA8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });

    const dropLineMat = new THREE.LineBasicMaterial({
      color: '#C87A4B',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });

    const leaderLineMat = new THREE.LineBasicMaterial({
      color: '#A8A092',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });

    const wristDialMat = new THREE.MeshBasicMaterial({
      map: textures.wristDial,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const reticleMat = new THREE.SpriteMaterial({
      map: textures.reticle,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const coordMats = textures.readouts.map(
      (r) =>
        new THREE.SpriteMaterial({
          map: r.texture,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
    );

    return {
      hologramShell,
      boneMat,
      jointMat,
      wristRimMat,
      baseDiscMat,
      haloMat,
      dropDotMat,
      trackLineMat,
      pinchLineMat,
      dropLineMat,
      leaderLineMat,
      wristDialMat,
      reticleMat,
      coordMats,
    };
  }, [textures]);

  // Set per-landmark color accents once (ivory fingertips, burnished copper joints, bronze wrist)
  useEffect(() => {
    const inst = jointsMeshRef.current;
    if (!inst) return;
    for (let i = 0; i < OPEN_HAND_LANDMARKS.length; i++) {
      if (i === 0) _cScratch.copy(_cCoreWrist);
      else if (HAND_FINGERTIP_INDICES.includes(i)) _cScratch.copy(_cCoreTip);
      else _cScratch.copy(_cCoreJoint);
      inst.setColorAt(i, _cScratch);
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }, []);

  // Resource cleanup on unmount
  useEffect(() => {
    return () => {
      textures.reticle.dispose();
      textures.wristDial.dispose();
      textures.readouts.forEach((r) => r.texture.dispose());
      geometries.bone.dispose();
      geometries.envelope.dispose();
      geometries.joint.dispose();
      geometries.jointHalo.dispose();
      geometries.dropDot.dispose();
      geometries.wristDialPlane.dispose();
      geometries.wristCuff.dispose();
      geometries.wristRim.dispose();
      geometries.baseDisc.dispose();
      geometries.palmGeo.dispose();
      geometries.trackLinesGeo.dispose();
      geometries.pinchLineGeo.dispose();
      geometries.dropLinesGeo.dispose();
      geometries.leaderLinesGeo.dispose();
      materials.hologramShell.dispose();
      materials.boneMat.dispose();
      materials.jointMat.dispose();
      materials.wristRimMat.dispose();
      materials.baseDiscMat.dispose();
      materials.haloMat.dispose();
      materials.dropDotMat.dispose();
      materials.trackLineMat.dispose();
      materials.pinchLineMat.dispose();
      materials.dropLineMat.dispose();
      materials.leaderLineMat.dispose();
      materials.wristDialMat.dispose();
      materials.reticleMat.dispose();
      materials.coordMats.forEach((m) => m.dispose());
    };
  }, [textures, geometries, materials]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const bonesMesh = bonesMeshRef.current;
    const envMesh = envelopeMeshRef.current;
    const jointsMesh = jointsMeshRef.current;
    const haloMesh = jointHaloMeshRef.current;
    const dropDotsMesh = dropDotsRef.current;
    if (!root || !bonesMesh || !envMesh || !jointsMesh || !haloMesh || !dropDotsMesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.12, 0.225);
    const exit = 1 - smoothRange(p, 0.34, 0.405);
    const visibility = enter * exit;
    const isNowVisible = visibility > 0.004;
    root.visible = isNowVisible;
    if (!isNowVisible) {
      wasVisibleRef.current = false;
      return;
    }

    const assemble = smoothRange(p, 0.135, 0.26);
    const settleIn = smoothRange(p, 0.125, 0.25);
    // Smoothly articulate through Open -> Relaxed -> Pinch -> Point -> Peace as user scrolls
    const poseProgress = smoothRange(p, 0.205, 0.345);
    const unfoldExit = smoothRange(p, 0.34, 0.4);

    const isNarrow = state.viewport.width < 6.8;
    const editorialX = THREE.MathUtils.lerp(1.62, 1.15, poseProgress);
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(0.0, editorialX, settleIn);
    const targetY = isNarrow ? 0.52 : THREE.MathUtils.lerp(-0.18, 0.12, settleIn);
    const baseDepth = THREE.MathUtils.lerp(-2.15, -0.15, settleIn);
    const targetZ = baseDepth + THREE.MathUtils.lerp(0, 0.72, smoothRange(p, 0.21, 0.34));

    const baseScale = isNarrow ? 0.72 : 1.08;
    const targetScale = baseScale * THREE.MathUtils.lerp(0.5, 1.0, settleIn) * (1 - unfoldExit * 0.1);

    // Subtle heroic turntable orbit sweeping gracefully out of profile into 3/4 view as it emerges
    const yawTarget =
      THREE.MathUtils.lerp(-0.88, -0.36, settleIn) +
      Math.sin(poseProgress * Math.PI * 1.45) * 0.68 +
      scrollRef.current.pointerX * 0.22;
    const pitchTarget =
      THREE.MathUtils.lerp(0.22, 0.08, settleIn) +
      Math.cos(t * 0.42) * 0.05 +
      scrollRef.current.pointerY * 0.14;

    if (!wasVisibleRef.current) {
      // Seed transforms immediately on visibility entry so fast scrolls or nav jumps never snap awkwardly
      root.position.set(targetX, targetY, targetZ);
      root.rotation.set(pitchTarget, yawTarget, 0);
      root.scale.setScalar(targetScale);
      wasVisibleRef.current = true;
    } else {
      root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.6, delta);
      root.position.y = THREE.MathUtils.damp(
        root.position.y,
        targetY + Math.sin(t * 0.85) * 0.055 * settleIn,
        3.6,
        delta,
      );
      root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 3.2, delta);
      root.rotation.y = THREE.MathUtils.damp(root.rotation.y, yawTarget, 3.0, delta);
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, pitchTarget, 3.0, delta);
      root.rotation.z = THREE.MathUtils.damp(
        root.rotation.z,
        Math.sin(t * 0.34) * 0.04 * settleIn,
        2.8,
        delta,
      );
      root.scale.setScalar(THREE.MathUtils.damp(root.scale.x, targetScale, 3.6, delta));
    }

    // 1) Compute all 21 interpolated + breathing landmarks
    for (let i = 0; i < OPEN_HAND_LANDMARKS.length; i++) {
      samplePoseSequence(poseProgress, i, poseScratch);
      const scatter = HAND_SCATTER_OFFSETS[i];

      // Subtle living micro-articulation on fingers (wrist remains anchored)
      const isFinger = i > 0;
      const breathCurl = isFinger ? Math.sin(t * 1.45 + i * 0.38) * 0.018 : 0;

      const x = THREE.MathUtils.lerp(scatter[0], poseScratch.x, assemble);
      const y = THREE.MathUtils.lerp(scatter[1], poseScratch.y + breathCurl * 0.4, assemble);
      const z = THREE.MathUtils.lerp(scatter[2], poseScratch.z + breathCurl, assemble);

      workingJoints[i].set(x, y, z);

      // Joint node core
      const jointReady = smoothRange(assemble, i * 0.02, Math.min(1, i * 0.02 + 0.45));
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const pulse = isTip ? 0.94 + Math.sin(t * 3.1 + i * 0.6) * 0.14 : 1.0;
      const r = HAND_JOINT_RADII[i] * (0.35 + jointReady * 0.65) * pulse;

      _pos.set(x, y, z);
      _quat.identity();
      _scale.set(r * 0.64, r * 0.64, r * 0.64);
      _mat4.compose(_pos, _quat, _scale);
      jointsMesh.setMatrixAt(i, _mat4);

      // Outer landmark collar halo ring
      const haloScale = r * (1.02 + Math.sin(t * 2.2 + i * 0.7) * 0.1);
      _euler.set(t * 0.6 + i * 0.4, t * 0.8 + i * 0.3, 0);
      _quat.setFromEuler(_euler);
      _scale.set(haloScale, haloScale, haloScale);
      _mat4.compose(_pos, _quat, _scale);
      haloMesh.setMatrixAt(i, _mat4);
    }
    jointsMesh.instanceMatrix.needsUpdate = true;
    haloMesh.instanceMatrix.needsUpdate = true;

    // 2) Update all 23 internal skeletal bones + outer holographic limb envelopes
    for (let b = 0; b < HAND_BONE_CONNECTIONS.length; b++) {
      const [aIdx, bIdx] = HAND_BONE_CONNECTIONS[b];
      const ja = workingJoints[aIdx];
      const jb = workingJoints[bIdx];

      _dir.subVectors(jb, ja);
      const len = Math.max(0.001, _dir.length());
      _mid.addVectors(ja, jb).multiplyScalar(0.5);
      _dir.normalize();
      _quat.setFromUnitVectors(_upAxis, _dir);

      const baseR = HAND_BONE_RADII[b];
      const segVis = smoothRange(assemble, 0.2, 0.85);

      // Inner skeletal bone
      _scale.set(baseR * 0.42 * segVis, len * 0.94, baseR * 0.42 * segVis);
      _mat4.compose(_mid, _quat, _scale);
      bonesMesh.setMatrixAt(b, _mat4);

      // Outer translucent holographic surface volume
      _scale.set(baseR * 1.18 * segVis, len * 0.98, baseR * 0.98 * segVis);
      _mat4.compose(_mid, _quat, _scale);
      envMesh.setMatrixAt(b, _mat4);
    }
    bonesMesh.instanceMatrix.needsUpdate = true;
    envMesh.instanceMatrix.needsUpdate = true;

    // 3) Update dynamic sculpted double-sided palm plate + normals inline (zero extra pass)
    const palmAttr = geometries.palmGeo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = geometries.palmGeo.getAttribute('normal') as THREE.BufferAttribute;
    const palmArr = palmAttr.array as Float32Array;
    const normArr = normAttr.array as Float32Array;
    const thickness = 0.085;
    let pOff = 0;
    for (let ti = 0; ti < HAND_PALM_TRIANGLES.length; ti++) {
      const [i0, i1, i2] = HAND_PALM_TRIANGLES[ti];
      const v0 = workingJoints[i0];
      const v1 = workingJoints[i1];
      const v2 = workingJoints[i2];

      _edgeA.subVectors(v1, v0);
      _edgeB.subVectors(v2, v0);
      _normal.crossVectors(_edgeA, _edgeB).normalize();
      const nx = _normal.x;
      const ny = _normal.y;
      const nz = _normal.z;

      // Front palmar face
      palmArr[pOff] = v0.x + nx * thickness;
      palmArr[pOff + 1] = v0.y + ny * thickness;
      palmArr[pOff + 2] = v0.z + nz * thickness;
      palmArr[pOff + 3] = v1.x + nx * thickness;
      palmArr[pOff + 4] = v1.y + ny * thickness;
      palmArr[pOff + 5] = v1.z + nz * thickness;
      palmArr[pOff + 6] = v2.x + nx * thickness;
      palmArr[pOff + 7] = v2.y + ny * thickness;
      palmArr[pOff + 8] = v2.z + nz * thickness;
      normArr[pOff] = nx; normArr[pOff + 1] = ny; normArr[pOff + 2] = nz;
      normArr[pOff + 3] = nx; normArr[pOff + 4] = ny; normArr[pOff + 5] = nz;
      normArr[pOff + 6] = nx; normArr[pOff + 7] = ny; normArr[pOff + 8] = nz;
      pOff += 9;

      // Dorsal back face
      palmArr[pOff] = v0.x - nx * thickness;
      palmArr[pOff + 1] = v0.y - ny * thickness;
      palmArr[pOff + 2] = v0.z - nz * thickness;
      palmArr[pOff + 3] = v2.x - nx * thickness;
      palmArr[pOff + 4] = v2.y - ny * thickness;
      palmArr[pOff + 5] = v2.z - nz * thickness;
      palmArr[pOff + 6] = v1.x - nx * thickness;
      palmArr[pOff + 7] = v1.y - ny * thickness;
      palmArr[pOff + 8] = v1.z - nz * thickness;
      normArr[pOff] = -nx; normArr[pOff + 1] = -ny; normArr[pOff + 2] = -nz;
      normArr[pOff + 3] = -nx; normArr[pOff + 4] = -ny; normArr[pOff + 5] = -nz;
      normArr[pOff + 6] = -nx; normArr[pOff + 7] = -ny; normArr[pOff + 8] = -nz;
      pOff += 9;
    }
    palmAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    // 4) Fine skeletal + auxiliary tracking lines
    const lineAttr = geometries.trackLinesGeo.getAttribute('position') as THREE.BufferAttribute;
    const lineArr = lineAttr.array as Float32Array;
    for (let i = 0; i < geometries.allLines.length; i++) {
      const [aIdx, bIdx] = geometries.allLines[i];
      const ja = workingJoints[aIdx];
      const jb = workingJoints[bIdx];
      const k = i * 6;
      lineArr[k] = ja.x;
      lineArr[k + 1] = ja.y;
      lineArr[k + 2] = ja.z;
      lineArr[k + 3] = jb.x;
      lineArr[k + 4] = jb.y;
      lineArr[k + 5] = jb.z;
    }
    lineAttr.needsUpdate = true;

    // 5) Pinch measurement vector line (thumb tip 4 <-> index tip 8)
    const thumbTip = workingJoints[4];
    const indexTip = workingJoints[8];
    const pinchDist = thumbTip.distanceTo(indexTip);
    const pinchAttr = geometries.pinchLineGeo.getAttribute('position') as THREE.BufferAttribute;
    const pArr = pinchAttr.array as Float32Array;
    pArr[0] = thumbTip.x;
    pArr[1] = thumbTip.y;
    pArr[2] = thumbTip.z;
    pArr[3] = indexTip.x;
    pArr[4] = indexTip.y;
    pArr[5] = indexTip.z;
    pinchAttr.needsUpdate = true;

    // 6) Vertical drop-lines & contact dots from fingertips to tracking plane
    const dropAttr = geometries.dropLinesGeo.getAttribute('position') as THREE.BufferAttribute;
    const dArr = dropAttr.array as Float32Array;
    for (let i = 0; i < HAND_FINGERTIP_INDICES.length; i++) {
      const tip = workingJoints[HAND_FINGERTIP_INDICES[i]];
      const k = i * 6;
      dArr[k] = tip.x;
      dArr[k + 1] = tip.y;
      dArr[k + 2] = tip.z;
      dArr[k + 3] = tip.x;
      dArr[k + 4] = GRID_Y;
      dArr[k + 5] = tip.z;

      _pos.set(tip.x, GRID_Y + 0.01, tip.z);
      _quat.identity();
      const s = 0.78 + Math.sin(t * 2.8 + i * 0.9) * 0.16;
      _scale.set(s, 1, s);
      _mat4.compose(_pos, _quat, _scale);
      dropDotsMesh.setMatrixAt(i, _mat4);

      const ret = reticleRefs.current[i];
      if (ret) {
        ret.position.set(tip.x, tip.y, tip.z);
        const rSize = 0.3 + Math.sin(t * 2.4 + i) * 0.03;
        ret.scale.set(rSize, rSize, 1);
      }
    }
    materials.reticleMat.rotation = t * 0.45;
    dropAttr.needsUpdate = true;
    dropDotsMesh.instanceMatrix.needsUpdate = true;

    // 7) Floating coordinate readouts + angled leader lines (staggered 1 upload per tick so GPU never spikes)
    const leaderAttr = geometries.leaderLinesGeo.getAttribute('position') as THREE.BufferAttribute;
    const lArr = leaderAttr.array as Float32Array;
    let refreshIdx = -1;
    if (!isNarrow && t - lastReadoutUpdateRef.current > 0.065) {
      lastReadoutUpdateRef.current = t;
      refreshIdx = readoutCursorRef.current % HAND_READOUT_SPECS.length;
      readoutCursorRef.current = (refreshIdx + 1) % HAND_READOUT_SPECS.length;
    }

    for (let i = 0; i < HAND_READOUT_SPECS.length; i++) {
      const spec = HAND_READOUT_SPECS[i];
      const joint = workingJoints[spec.jointIndex];
      const lx = joint.x + spec.offset[0];
      const ly = joint.y + spec.offset[1];
      const lz = joint.z + spec.offset[2];

      const k = i * 6;
      lArr[k] = joint.x;
      lArr[k + 1] = joint.y;
      lArr[k + 2] = joint.z;
      lArr[k + 3] = lx;
      lArr[k + 4] = ly;
      lArr[k + 5] = lz;

      const sp = coordSpriteRefs.current[i];
      if (sp) {
        sp.position.set(lx, ly, lz);
        sp.material.opacity = isNarrow ? 0 : visibility * smoothRange(assemble, 0.58, 1.0) * (1 - unfoldExit * 0.7) * 0.92;
      }

      if (i === refreshIdx) {
        textures.readouts[i].update(joint.x, joint.y, joint.z);
      }
    }
    leaderAttr.needsUpdate = true;

    // Wrist dial & holographic forearm cuff anchor cleanly at landmark 0
    const wrist = workingJoints[0];
    if (wristDialRef.current) {
      wristDialRef.current.position.set(wrist.x, wrist.y - 0.14, wrist.z);
      wristDialRef.current.rotation.z = t * 0.24 + poseProgress * 2.2;
      wristDialRef.current.scale.setScalar(0.55 + settleIn * 0.47);
    }
    if (wristCuffRef.current) {
      wristCuffRef.current.position.set(wrist.x, wrist.y - 0.28, wrist.z);
    }

    // Staggered material opacity choreography: hologram shell -> copper joints -> bones -> calibration stage
    const holoReveal = visibility * smoothRange(assemble, 0.0, 0.72);
    const coreReveal = visibility * smoothRange(assemble, 0.14, 0.84);
    const boneReveal = visibility * smoothRange(assemble, 0.22, 0.95);
    const stageReveal = visibility * smoothRange(assemble, 0.36, 1.0);

    materials.hologramShell.uniforms.uTime.value = t;
    materials.hologramShell.uniforms.uOpacity.value = holoReveal * 0.82;
    materials.hologramShell.uniforms.uScanProgress.value = poseProgress + (1 - settleIn) * 0.4;

    const boneOpacity = boneReveal * 0.92;
    materials.boneMat.opacity = boneOpacity;
    materials.boneMat.depthWrite = boneOpacity > 0.65;
    materials.boneMat.emissiveIntensity = (0.14 + Math.sin(t * 2.0) * 0.04) * boneReveal;

    const jointOpacity = coreReveal * 0.98;
    materials.jointMat.opacity = jointOpacity;
    materials.jointMat.depthWrite = jointOpacity > 0.65;
    materials.jointMat.emissiveIntensity = (0.24 + Math.sin(t * 2.4) * 0.08) * coreReveal;

    const wristOpacity = boneReveal * 0.9;
    materials.wristRimMat.opacity = wristOpacity;
    materials.wristRimMat.depthWrite = wristOpacity > 0.65;

    materials.baseDiscMat.opacity = stageReveal * 0.42;
    materials.haloMat.opacity = coreReveal * 0.44;
    materials.dropDotMat.opacity = stageReveal * 0.56;
    materials.trackLineMat.opacity = coreReveal * 0.36;
    materials.dropLineMat.opacity = stageReveal * 0.24;
    materials.leaderLineMat.opacity = isNarrow ? 0 : stageReveal * (1 - unfoldExit * 0.7) * 0.4;
    materials.wristDialMat.opacity = holoReveal * 0.68;
    materials.reticleMat.opacity = coreReveal * 0.78;

    // Pinch measurement vector brightens strongly when thumb & index converge
    const pinchStrength = 1 - smoothRange(pinchDist, 0.18, 1.35);
    materials.pinchLineMat.opacity = boneReveal * (0.12 + pinchStrength * 0.78);

    if (gridRef.current) {
      const targetOpacity = stageReveal * 0.28;
      const gMat = gridRef.current.material;
      if (Array.isArray(gMat)) {
        for (let i = 0; i < gMat.length; i++) {
          if (!gMat[i].transparent) gMat[i].transparent = true;
          gMat[i].opacity = targetOpacity;
        }
      } else {
        if (!gMat.transparent) gMat.transparent = true;
        gMat.opacity = targetOpacity;
      }
    }
  });

  return (
    <group ref={rootRef} name="hand_tracking_hologram" visible={false}>
      {/* Sculpted translucent holographic palm plate */}
      <mesh geometry={geometries.palmGeo} material={materials.hologramShell} renderOrder={2} />

      {/* Holographic forearm cuff ring + burnished copper collar */}
      <group ref={wristCuffRef}>
        <mesh
          geometry={geometries.wristCuff}
          material={materials.hologramShell}
          renderOrder={2}
        />
        <mesh
          position={[0, 0.19, 0]}
          geometry={geometries.wristRim}
          material={materials.wristRimMat}
          renderOrder={3}
        />
      </group>

      {/* Translucent holographic volume envelopes around all 23 bone segments */}
      <instancedMesh
        ref={envelopeMeshRef}
        args={[geometries.envelope, materials.hologramShell, HAND_BONE_CONNECTIONS.length]}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Connected anatomical inner skeletal bones (23 segments, 1 draw call) */}
      <instancedMesh
        ref={bonesMeshRef}
        args={[geometries.bone, materials.boneMat, HAND_BONE_CONNECTIONS.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={3}
      />

      {/* 21 machined copper landmark joint cores */}
      <instancedMesh
        ref={jointsMeshRef}
        args={[geometries.joint, materials.jointMat, OPEN_HAND_LANDMARKS.length]}
        frustumCulled={false}
        castShadow
        renderOrder={4}
      />

      {/* 21 outer rotating precision halo rings */}
      <instancedMesh
        ref={jointHaloMeshRef}
        args={[geometries.jointHalo, materials.haloMat, OPEN_HAND_LANDMARKS.length]}
        frustumCulled={false}
        renderOrder={4}
      />

      {/* Fine skeletal + auxiliary tracking lines */}
      <lineSegments geometry={geometries.trackLinesGeo} material={materials.trackLineMat} />

      {/* Pinch distance measurement line between thumb (4) and index (8) */}
      <lineSegments geometry={geometries.pinchLineGeo} material={materials.pinchLineMat} />

      {/* Spatial drop-lines & contact dots to calibration plane */}
      <lineSegments geometry={geometries.dropLinesGeo} material={materials.dropLineMat} />
      <instancedMesh
        ref={dropDotsRef}
        args={[geometries.dropDot, materials.dropDotMat, HAND_FINGERTIP_INDICES.length]}
        frustumCulled={false}
      />

      {/* Leader lines connecting landmarks to floating coordinate readouts */}
      <lineSegments geometry={geometries.leaderLinesGeo} material={materials.leaderLineMat} />

      {/* Animated fingertip reticle sprites */}
      {HAND_FINGERTIP_INDICES.map((jointIdx, i) => (
        <sprite
          key={`reticle-${jointIdx}`}
          ref={(el) => {
            reticleRefs.current[i] = el;
          }}
          material={materials.reticleMat}
          scale={[0.32, 0.32, 1]}
          renderOrder={5}
        />
      ))}

      {/* Floating live coordinate readout indicators */}
      {HAND_READOUT_SPECS.map((spec, i) => (
        <sprite
          key={`coord-${spec.code}`}
          ref={(el) => {
            coordSpriteRefs.current[i] = el;
          }}
          material={materials.coordMats[i]}
          scale={[1.08, 0.28, 1]}
          renderOrder={6}
        />
      ))}

      {/* Graduated wrist telemetry ring */}
      <mesh
        ref={wristDialRef}
        geometry={geometries.wristDialPlane}
        material={materials.wristDialMat}
        renderOrder={1}
      />

      {/* Matte obsidian gallery shadow base disc beneath reference grid */}
      <mesh
        geometry={geometries.baseDisc}
        material={materials.baseDiscMat}
        position={[0, GRID_Y - 0.015, 0]}
        receiveShadow
      />

      {/* Spatial reference tracking grid beneath hand */}
      <gridHelper
        ref={gridRef}
        args={[5.6, 14, '#CC7E50', '#38332B']}
        position={[0, GRID_Y, 0]}
      />
    </group>
  );
}
