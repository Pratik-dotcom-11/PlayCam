import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  createAnatomicalBoneGeometry,
  createBoneMicroTexture,
  createCoordLabelResource,
  createFingernailGeometry,
  createFingertipPadGeometry,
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
const DISTAL_SEGMENTS: readonly (readonly [number, number])[] = [
  [3, 4],
  [7, 8],
  [11, 12],
  [15, 16],
  [19, 20],
];
const TENDON_TARGETS: readonly number[] = [5, 9, 13, 17];
const CARPAL_OFFSETS: readonly Vec3Tuple[] = [
  // Proximal row (scaphoid, lunate, triquetrum)
  [-0.24, 0.04, -0.01],
  [-0.02, 0.02, -0.02],
  [0.22, 0.0, -0.03],
  // Distal row (trapezium, trapezoid, capitate, hamate)
  [-0.3, 0.16, 0.03],
  [-0.14, 0.18, 0.0],
  [0.05, 0.19, -0.02],
  [0.25, 0.15, -0.03],
];
const PALM_PAD_COUNT = 3;

const _upAxis = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _palmNormal = new THREE.Vector3();
const _palmRight = new THREE.Vector3();
const _palmUp = new THREE.Vector3();
const _palmMat = new THREE.Matrix4();
const _edgeA = new THREE.Vector3();
const _edgeB = new THREE.Vector3();
const _euler = new THREE.Euler();
const _localPos = new THREE.Vector3();
const _cCoreTip = new THREE.Color('#EFE6D8');
const _cCoreJoint = new THREE.Color('#B5835B');
const _cCoreWrist = new THREE.Color('#9F8A74');
const _cScratch = new THREE.Color();

function samplePoseSequence(
  poseT: number,
  index: number,
  out: THREE.Vector3,
): void {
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
  const carpalsMeshRef = useRef<THREE.InstancedMesh>(null);
  const tendonsMeshRef = useRef<THREE.InstancedMesh>(null);
  const fingertipPadsRef = useRef<THREE.InstancedMesh>(null);
  const nailsMeshRef = useRef<THREE.InstancedMesh>(null);
  const palmPadsRef = useRef<THREE.InstancedMesh>(null);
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
    const boneMicro = createBoneMicroTexture();
    const readouts = HAND_READOUT_SPECS.map((spec) =>
      createCoordLabelResource(spec.code, spec.label),
    );
    return { reticle, wristDial, boneMicro, readouts };
  }, []);

  // Shared procedural anatomical geometries
  const geometries = useMemo(() => {
    const bone = createAnatomicalBoneGeometry();
    const envelope = createHoloLimbEnvelopeGeometry();
    const fingertipPad = createFingertipPadGeometry();
    const fingernail = createFingernailGeometry();
    const joint = new THREE.SphereGeometry(1, 22, 18);
    const carpal = new THREE.SphereGeometry(1, 18, 14);
    carpal.scale(1.18, 0.86, 0.78);
    const palmPad = new THREE.SphereGeometry(1, 24, 18);
    const tendon = new THREE.CylinderGeometry(0.016, 0.022, 1, 10, 1);
    const forearmBone = createAnatomicalBoneGeometry();
    const jointHalo = new THREE.TorusGeometry(1.42, 0.065, 8, 28);
    const dropDot = new THREE.CircleGeometry(0.05, 20);
    dropDot.rotateX(-Math.PI / 2);

    const wristDialPlane = new THREE.PlaneGeometry(1.9, 1.9);
    wristDialPlane.rotateX(-Math.PI / 2);

    const wristCuff = new THREE.CylinderGeometry(0.46, 0.39, 0.62, 36, 1, true);
    const wristRim = new THREE.TorusGeometry(0.455, 0.014, 12, 56);
    wristRim.rotateX(Math.PI / 2);
    const baseDisc = new THREE.CircleGeometry(2.65, 56);
    baseDisc.rotateX(-Math.PI / 2);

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
      fingertipPad,
      fingernail,
      joint,
      carpal,
      palmPad,
      tendon,
      forearmBone,
      jointHalo,
      dropDot,
      wristDialPlane,
      wristCuff,
      wristRim,
      baseDisc,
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

    // Realistic matte warm-ivory anatomical bone / porcelain ceramic finish
    const boneMat = new THREE.MeshStandardMaterial({
      color: '#DDD3C3',
      emissive: '#33251A',
      emissiveIntensity: 0.1,
      metalness: 0.18,
      roughness: 0.88,
      roughnessMap: textures.boneMicro.roughnessMap,
      bumpMap: textures.boneMicro.bumpMap,
      bumpScale: 0.008,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.15,
    });

    // Subtle dorsal extensor tendons (warm parchment-linen sheen)
    const tendonMat = new THREE.MeshStandardMaterial({
      color: '#C9B9A3',
      emissive: '#281E16',
      emissiveIntensity: 0.08,
      metalness: 0.12,
      roughness: 0.62,
      transparent: true,
      opacity: 0,
      envMapIntensity: 0.9,
    });

    // Refined ellipsoidal articular joint capsules (brushed bronze-champagne tint)
    const jointMat = new THREE.MeshStandardMaterial({
      color: '#EDE4D7',
      emissive: '#563622',
      emissiveIntensity: 0.14,
      roughness: 0.32,
      metalness: 0.64,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.65,
    });

    // Translucent smoked-ivory keratin fingernail plates
    const nailMat = new THREE.MeshPhysicalMaterial({
      color: '#EFE5D6',
      metalness: 0.02,
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      envMapIntensity: 1.5,
    });

    const wristRimMat = new THREE.MeshStandardMaterial({
      color: '#BA7E58',
      metalness: 0.9,
      roughness: 0.24,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.9,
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
      color: '#E0CCB0',
      transparent: true,
      opacity: 0,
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
      tendonMat,
      jointMat,
      nailMat,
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

  // Set per-landmark color accents once (ivory fingertips, warm bronze joints, taupe wrist)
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
      textures.boneMicro.roughnessMap.dispose();
      textures.boneMicro.bumpMap.dispose();
      textures.readouts.forEach((r) => r.texture.dispose());
      geometries.bone.dispose();
      geometries.envelope.dispose();
      geometries.fingertipPad.dispose();
      geometries.fingernail.dispose();
      geometries.joint.dispose();
      geometries.carpal.dispose();
      geometries.palmPad.dispose();
      geometries.tendon.dispose();
      geometries.forearmBone.dispose();
      geometries.jointHalo.dispose();
      geometries.dropDot.dispose();
      geometries.wristDialPlane.dispose();
      geometries.wristCuff.dispose();
      geometries.wristRim.dispose();
      geometries.baseDisc.dispose();
      geometries.trackLinesGeo.dispose();
      geometries.pinchLineGeo.dispose();
      geometries.dropLinesGeo.dispose();
      geometries.leaderLinesGeo.dispose();
      materials.hologramShell.dispose();
      materials.boneMat.dispose();
      materials.tendonMat.dispose();
      materials.jointMat.dispose();
      materials.nailMat.dispose();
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
    const carpalsMesh = carpalsMeshRef.current;
    const tendonsMesh = tendonsMeshRef.current;
    const fingertipPads = fingertipPadsRef.current;
    const nailsMesh = nailsMeshRef.current;
    const palmPads = palmPadsRef.current;
    const dropDotsMesh = dropDotsRef.current;
    if (
      !root ||
      !bonesMesh ||
      !envMesh ||
      !jointsMesh ||
      !haloMesh ||
      !carpalsMesh ||
      !tendonsMesh ||
      !fingertipPads ||
      !nailsMesh ||
      !palmPads ||
      !dropDotsMesh
    ) {
      return;
    }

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

    const yawTarget =
      THREE.MathUtils.lerp(-0.88, -0.36, settleIn) +
      Math.sin(poseProgress * Math.PI * 1.45) * 0.68 +
      scrollRef.current.pointerX * 0.22;
    const pitchTarget =
      THREE.MathUtils.lerp(0.22, 0.08, settleIn) +
      Math.cos(t * 0.42) * 0.05 +
      scrollRef.current.pointerY * 0.14;

    if (!wasVisibleRef.current) {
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

      const isFinger = i > 0;
      const breathCurl = isFinger ? Math.sin(t * 1.45 + i * 0.38) * 0.016 : 0;

      const x = THREE.MathUtils.lerp(scatter[0], poseScratch.x, assemble);
      const y = THREE.MathUtils.lerp(scatter[1], poseScratch.y + breathCurl * 0.4, assemble);
      const z = THREE.MathUtils.lerp(scatter[2], poseScratch.z + breathCurl, assemble);

      workingJoints[i].set(x, y, z);

      // Tightly seated ellipsoidal articular joint capsules
      const jointReady = smoothRange(assemble, i * 0.02, Math.min(1, i * 0.02 + 0.45));
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const r = HAND_JOINT_RADII[i] * (0.35 + jointReady * 0.65);

      _pos.set(x, y, z);
      _quat.identity();
      // Slightly wider laterally and flattened dorsal-palmar like true condyle knuckles
      const jScale = isTip ? r * 0.46 : r * 0.62;
      _scale.set(jScale * 1.12, jScale * 0.9, jScale * 0.86);
      _mat4.compose(_pos, _quat, _scale);
      jointsMesh.setMatrixAt(i, _mat4);

      // Subtle micro-tracking rings only on the 5 fingertips & wrist (no noisy hoops crowding knuckles)
      if (isTip || i === 0) {
        const haloScale = r * (i === 0 ? 1.05 : 1.02 + Math.sin(t * 2.0 + i * 0.7) * 0.06);
        _euler.set(t * 0.45 + i * 0.4, t * 0.65 + i * 0.3, 0);
        _quat.setFromEuler(_euler);
        _scale.set(haloScale, haloScale, haloScale);
      } else {
        _scale.set(0, 0, 0);
      }
      _mat4.compose(_pos, _quat, _scale);
      haloMesh.setMatrixAt(i, _mat4);
    }
    jointsMesh.instanceMatrix.needsUpdate = true;
    haloMesh.instanceMatrix.needsUpdate = true;

    // Derive palm orthonormal frame (right, up, normal pointing palmar +Z)
    const wrist = workingJoints[0];
    const indexMcp = workingJoints[5];
    const middleMcp = workingJoints[9];
    const pinkyMcp = workingJoints[17];

    _edgeA.subVectors(pinkyMcp, indexMcp);
    _edgeB.subVectors(middleMcp, wrist);
    _palmNormal.crossVectors(_edgeA, _edgeB).normalize();
    _palmUp.copy(_edgeB).normalize();
    _palmRight.crossVectors(_palmUp, _palmNormal).normalize();
    _palmNormal.crossVectors(_palmRight, _palmUp).normalize();
    _palmMat.makeBasis(_palmRight, _palmUp, _palmNormal);

    // 2) Update all 23 sculpted anatomical bones + sleek contoured frosted-glass envelopes
    const segVis = smoothRange(assemble, 0.2, 0.85);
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
      const isPalmBridge = b >= 20;

      // Sculpted inner anatomical bone (wider natural proportions than toothpick sticks)
      const boneW = isPalmBridge ? baseR * 0.4 : baseR * 0.68;
      _scale.set(boneW * segVis, len * (isPalmBridge ? 0.88 : 0.96), boneW * 0.92 * segVis);
      _mat4.compose(_mid, _quat, _scale);
      bonesMesh.setMatrixAt(b, _mat4);

      // Sleek frosted-glass anatomical soft-tissue envelope wrapping each individual segment
      if (isPalmBridge) {
        _scale.set(0, 0, 0);
      } else {
        const envR = baseR * 1.16 * segVis;
        _scale.set(envR, len * 1.04, envR * 0.95);
      }
      _mat4.compose(_mid, _quat, _scale);
      envMesh.setMatrixAt(b, _mat4);
    }
    bonesMesh.instanceMatrix.needsUpdate = true;
    envMesh.instanceMatrix.needsUpdate = true;

    // 3) Rounded distal fingertip pulp pads + glossy dorsal fingernails (5 each)
    for (let i = 0; i < DISTAL_SEGMENTS.length; i++) {
      const [pIdx, tIdx] = DISTAL_SEGMENTS[i];
      const jp = workingJoints[pIdx];
      const jt = workingJoints[tIdx];

      _dir.subVectors(jt, jp);
      const segLen = Math.max(0.001, _dir.length());
      _dir.normalize();
      _quat.setFromUnitVectors(_upAxis, _dir);

      const tipR = HAND_JOINT_RADII[tIdx] * 1.38 * segVis;
      _pos.copy(jt).addScaledVector(_dir, -segLen * 0.14);
      _scale.set(tipR * 1.06, segLen * 0.62 * segVis, tipR * 0.92);
      _mat4.compose(_pos, _quat, _scale);
      fingertipPads.setMatrixAt(i, _mat4);

      // Dorsal fingernail plate seated neatly opposite the palmar pulp (-Z in palm frame)
      _pos
        .copy(jt)
        .addScaledVector(_dir, -segLen * 0.08)
        .addScaledVector(_palmNormal, -tipR * 0.56);
      _scale.set(tipR * 0.85, tipR * 0.92 * segVis, tipR * 0.55);
      _mat4.compose(_pos, _quat, _scale);
      nailsMesh.setMatrixAt(i, _mat4);
    }
    fingertipPads.instanceMatrix.needsUpdate = true;
    nailsMesh.instanceMatrix.needsUpdate = true;

    // 4) 7 sculpted ovoid carpal bones nestled cleanly at the wrist arch
    _quat.setFromRotationMatrix(_palmMat);
    const carpalScale = segVis * 0.96;
    for (let i = 0; i < CARPAL_OFFSETS.length; i++) {
      const [ox, oy, oz] = CARPAL_OFFSETS[i];
      _localPos.set(ox, oy, oz).applyMatrix4(_palmMat);
      _pos.copy(wrist).add(_localPos);
      _scale.set(0.082 * carpalScale, 0.072 * carpalScale, 0.068 * carpalScale);
      _mat4.compose(_pos, _quat, _scale);
      carpalsMesh.setMatrixAt(i, _mat4);
    }
    carpalsMesh.instanceMatrix.needsUpdate = true;

    // 5) 4 subtle dorsal extensor tendon cords across the back of the palm
    for (let i = 0; i < TENDON_TARGETS.length; i++) {
      const target = workingJoints[TENDON_TARGETS[i]];
      _localPos.set((i - 1.5) * 0.14, 0.16, -0.055).applyMatrix4(_palmMat);
      _pos.copy(wrist).add(_localPos);
      _dir.subVectors(target, _pos);
      const len = Math.max(0.001, _dir.length());
      _mid.addVectors(_pos, target).multiplyScalar(0.5).addScaledVector(_palmNormal, -0.032);
      _dir.normalize();
      _quat.setFromUnitVectors(_upAxis, _dir);
      _scale.set(segVis, len * 0.96, segVis);
      _mat4.compose(_mid, _quat, _scale);
      tendonsMesh.setMatrixAt(i, _mat4);
    }
    tendonsMesh.instanceMatrix.needsUpdate = true;

    // 6) 3 subtle sculpted soft-tissue palm pads (thenar, hypothenar, central arch)
    //    Replaces the crude flat triangle fan slab with delicate organic smoked-glass contours
    _quat.setFromRotationMatrix(_palmMat);
    const padS = segVis;
    // Thenar (thumb base cushion)
    _localPos.set(-0.34, 0.42, 0.06).applyMatrix4(_palmMat);
    _pos.copy(wrist).add(_localPos);
    _scale.set(0.28 * padS, 0.48 * padS, 0.14 * padS);
    _mat4.compose(_pos, _quat, _scale);
    palmPads.setMatrixAt(0, _mat4);

    // Hypothenar (pinky edge cushion)
    _localPos.set(0.42, 0.52, 0.01).applyMatrix4(_palmMat);
    _pos.copy(wrist).add(_localPos);
    _scale.set(0.21 * padS, 0.52 * padS, 0.12 * padS);
    _mat4.compose(_pos, _quat, _scale);
    palmPads.setMatrixAt(1, _mat4);

    // Central palmar arch cushion
    _localPos.set(0.02, 0.72, -0.01).applyMatrix4(_palmMat);
    _pos.copy(wrist).add(_localPos);
    _scale.set(0.52 * padS, 0.62 * padS, 0.11 * padS);
    _mat4.compose(_pos, _quat, _scale);
    palmPads.setMatrixAt(2, _mat4);
    palmPads.instanceMatrix.needsUpdate = true;

    // 7) Fine skeletal + auxiliary tracking lines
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

    // 8) Pinch measurement vector line (thumb tip 4 <-> index tip 8)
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

    // 9) Vertical drop-lines & contact dots from fingertips to tracking plane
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
        const rSize = 0.25 + Math.sin(t * 2.4 + i) * 0.02;
        ret.scale.set(rSize, rSize, 1);
      }
    }
    materials.reticleMat.rotation = t * 0.35;
    dropAttr.needsUpdate = true;
    dropDotsMesh.instanceMatrix.needsUpdate = true;

    // 10) Floating coordinate readouts + angled leader lines (staggered 1 upload per tick)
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

    // Wrist dial & anatomical forearm cuff anchor cleanly at landmark 0
    if (wristDialRef.current) {
      wristDialRef.current.position.set(wrist.x, wrist.y - 0.14, wrist.z);
      wristDialRef.current.rotation.z = t * 0.24 + poseProgress * 2.2;
      wristDialRef.current.scale.setScalar(0.55 + settleIn * 0.47);
    }
    if (wristCuffRef.current) {
      wristCuffRef.current.position.set(wrist.x, wrist.y - 0.34, wrist.z);
    }

    // Staggered material opacity choreography: smoked-glass shell -> joints -> sculpted bones -> calibration stage
    const holoReveal = visibility * smoothRange(assemble, 0.0, 0.72);
    const coreReveal = visibility * smoothRange(assemble, 0.14, 0.84);
    const boneReveal = visibility * smoothRange(assemble, 0.22, 0.95);
    const stageReveal = visibility * smoothRange(assemble, 0.36, 1.0);

    materials.hologramShell.uniforms.uTime.value = t;
    materials.hologramShell.uniforms.uOpacity.value = holoReveal * 0.82;
    materials.hologramShell.uniforms.uScanProgress.value = poseProgress + (1 - settleIn) * 0.4;

    const boneOpacity = boneReveal * 0.98;
    materials.boneMat.opacity = boneOpacity;
    materials.boneMat.depthWrite = boneOpacity > 0.65;
    materials.boneMat.emissiveIntensity = (0.1 + Math.sin(t * 2.0) * 0.025) * boneReveal;

    const tendonOpacity = boneReveal * 0.72;
    materials.tendonMat.opacity = tendonOpacity;
    materials.tendonMat.depthWrite = tendonOpacity > 0.6;

    const jointOpacity = coreReveal * 0.96;
    materials.jointMat.opacity = jointOpacity;
    materials.jointMat.depthWrite = jointOpacity > 0.65;
    materials.jointMat.emissiveIntensity = (0.14 + Math.sin(t * 2.2) * 0.04) * coreReveal;

    materials.nailMat.opacity = boneReveal * 0.54;

    const wristOpacity = boneReveal * 0.88;
    materials.wristRimMat.opacity = wristOpacity;
    materials.wristRimMat.depthWrite = wristOpacity > 0.65;

    materials.baseDiscMat.opacity = stageReveal * 0.42;
    materials.haloMat.opacity = coreReveal * 0.22;
    materials.dropDotMat.opacity = stageReveal * 0.52;
    materials.trackLineMat.opacity = coreReveal * 0.2;
    materials.dropLineMat.opacity = stageReveal * 0.2;
    materials.leaderLineMat.opacity = isNarrow ? 0 : stageReveal * (1 - unfoldExit * 0.7) * 0.36;
    materials.wristDialMat.opacity = holoReveal * 0.58;
    materials.reticleMat.opacity = coreReveal * 0.56;

    const pinchStrength = 1 - smoothRange(pinchDist, 0.18, 1.35);
    materials.pinchLineMat.opacity = boneReveal * (0.08 + pinchStrength * 0.72);

    if (gridRef.current) {
      const targetOpacity = stageReveal * 0.26;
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
      {/* Sculpted smoked-glass anatomical palm contours (thenar, hypothenar, central arch) */}
      <instancedMesh
        ref={palmPadsRef}
        args={[geometries.palmPad, materials.hologramShell, PALM_PAD_COUNT]}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Anatomical forearm cuff with paired distal radius & ulna bones */}
      <group ref={wristCuffRef}>
        <mesh
          geometry={geometries.wristCuff}
          material={materials.hologramShell}
          renderOrder={2}
        />
        <mesh
          position={[-0.14, 0.02, 0]}
          scale={[0.14, 0.68, 0.11]}
          geometry={geometries.forearmBone}
          material={materials.boneMat}
          castShadow
          receiveShadow
          renderOrder={3}
        />
        <mesh
          position={[0.14, 0.01, -0.02]}
          scale={[0.095, 0.66, 0.09]}
          geometry={geometries.forearmBone}
          material={materials.boneMat}
          castShadow
          receiveShadow
          renderOrder={3}
        />
        <mesh
          position={[0, 0.28, 0]}
          geometry={geometries.wristRim}
          material={materials.wristRimMat}
          renderOrder={4}
        />
      </group>

      {/* Properly instanced smoked-quartz envelopes hugging all 23 finger/metacarpal segments */}
      <instancedMesh
        ref={envelopeMeshRef}
        args={[geometries.envelope, materials.hologramShell, HAND_BONE_CONNECTIONS.length]}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Rounded anatomical distal fingertip pulp pads (5 instances) */}
      <instancedMesh
        ref={fingertipPadsRef}
        args={[geometries.fingertipPad, materials.hologramShell, DISTAL_SEGMENTS.length]}
        frustumCulled={false}
        renderOrder={2}
      />

      {/* Glossy dorsal keratin fingernail plates (5 instances) */}
      <instancedMesh
        ref={nailsMeshRef}
        args={[geometries.fingernail, materials.nailMat, DISTAL_SEGMENTS.length]}
        frustumCulled={false}
        renderOrder={5}
      />

      {/* 7 sculpted ovoid carpal bones forming the wrist arch */}
      <instancedMesh
        ref={carpalsMeshRef}
        args={[geometries.carpal, materials.boneMat, CARPAL_OFFSETS.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={3}
      />

      {/* 4 subtle dorsal extensor tendon cords spanning carpal arch to knuckles */}
      <instancedMesh
        ref={tendonsMeshRef}
        args={[geometries.tendon, materials.tendonMat, TENDON_TARGETS.length]}
        frustumCulled={false}
        renderOrder={3}
      />

      {/* Connected anatomical sculpted phalanx & metacarpal bones (23 segments, 1 draw call) */}
      <instancedMesh
        ref={bonesMeshRef}
        args={[geometries.bone, materials.boneMat, HAND_BONE_CONNECTIONS.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={3}
      />

      {/* 21 tightly seated ellipsoidal articular joint capsules */}
      <instancedMesh
        ref={jointsMeshRef}
        args={[geometries.joint, materials.jointMat, OPEN_HAND_LANDMARKS.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={4}
      />

      {/* Subtle micro-precision tracking rings strictly on fingertips & wrist */}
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

      {/* Subtle fingertip reticle sprites */}
      {HAND_FINGERTIP_INDICES.map((jointIdx, i) => (
        <sprite
          key={`reticle-${jointIdx}`}
          ref={(el) => {
            reticleRefs.current[i] = el;
          }}
          material={materials.reticleMat}
          scale={[0.26, 0.26, 1]}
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
