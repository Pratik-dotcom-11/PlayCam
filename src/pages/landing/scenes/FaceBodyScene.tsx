import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  REALISTIC_FACE_CONTOURS,
  REALISTIC_FACE_LANDMARKS,
  createEarGeometry,
  createEyelidGeometry,
  createMuscularLimbGeometry,
  createNeckBustGeometry,
  createSculptedFootGeometry,
  createSculptedHandGeometry,
  createSculptedHeadGeometry,
  createSculptedTorsoGeometry,
  createSculptureMicroTexture,
} from './faceBodyAssets';

interface FaceBodySceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const SOFT_DOT_VERTEX = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 185.0) / max(-mvPos.z, 0.8), 2.0, 11.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SOFT_DOT_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 8.5);
    float halo = pow(1.0 - d, 2.4) * 0.28;
    gl_FragColor = vec4(mix(uColor, vec3(0.98, 0.95, 0.90), core * 0.6), (core + halo) * uOpacity);
  }
`;

// Anatomical full-body contrapposto landmarks (feet flush at y = -1.78, crown ~ +1.64)
const L_SHOULDER: readonly [number, number, number] = [-0.41, 0.9, 0.0];
const R_SHOULDER: readonly [number, number, number] = [0.41, 0.9, 0.0];
const L_ELBOW: readonly [number, number, number] = [-0.55, 0.36, 0.05];
const R_ELBOW: readonly [number, number, number] = [0.57, 0.38, 0.09];
const L_WRIST: readonly [number, number, number] = [-0.62, -0.14, 0.16];
const R_WRIST: readonly [number, number, number] = [0.66, 0.04, 0.31];
const L_HIP: readonly [number, number, number] = [-0.18, -0.15, 0.0];
const R_HIP: readonly [number, number, number] = [0.18, -0.15, 0.0];
const L_KNEE: readonly [number, number, number] = [-0.21, -0.88, 0.05];
const R_KNEE: readonly [number, number, number] = [0.22, -0.88, -0.02];
const L_ANKLE: readonly [number, number, number] = [-0.23, -1.64, 0.02];
const R_ANKLE: readonly [number, number, number] = [0.24, -1.64, 0.05];

const SCULPTED_JOINTS: readonly (readonly [readonly [number, number, number], number])[] = [
  [L_SHOULDER, 0.115], // deltoid cap L
  [R_SHOULDER, 0.115], // deltoid cap R
  [L_ELBOW, 0.072],
  [R_ELBOW, 0.072],
  [L_WRIST, 0.046],
  [R_WRIST, 0.046],
  [L_HIP, 0.13],
  [R_HIP, 0.13],
  [L_KNEE, 0.088],
  [R_KNEE, 0.088],
  [L_ANKLE, 0.056],
  [R_ANKLE, 0.056],
];

const _up = new THREE.Vector3(0, 1, 0);
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function orientBetween(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  widthX: number,
  depthZ: number,
  lenMul = 1.0,
): { position: [number, number, number]; quaternion: THREE.Quaternion; scale: [number, number, number] } {
  _va.set(a[0], a[1], a[2]);
  _vb.set(b[0], b[1], b[2]);
  _mid.addVectors(_va, _vb).multiplyScalar(0.5);
  _dir.subVectors(_vb, _va);
  const len = _dir.length();
  _dir.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_up, _dir);
  return {
    position: [_mid.x, _mid.y, _mid.z],
    quaternion: q,
    scale: [widthX, len * lenMul, depthZ],
  };
}

export function FaceBodyScene({ scrollRef }: FaceBodySceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const jointsInstRef = useRef<THREE.InstancedMesh>(null);
  const floorRingRef = useRef<THREE.Mesh>(null);
  const wasVisibleRef = useRef(false);

  const microTextures = useMemo(() => createSculptureMicroTexture(), []);

  const geometries = useMemo(() => {
    const head = createSculptedHeadGeometry(68, 54);
    const bodyHead = createSculptedHeadGeometry(36, 28);
    const ear = createEarGeometry();
    const neckBust = createNeckBustGeometry();
    const torso = createSculptedTorsoGeometry();
    const foot = createSculptedFootGeometry();
    const hand = createSculptedHandGeometry();
    const eyelid = createEyelidGeometry();
    const eyeball = new THREE.SphereGeometry(0.115, 22, 18);
    const iris = new THREE.CircleGeometry(0.056, 24);
    const pupil = new THREE.CircleGeometry(0.025, 18);

    // Muscular sculpted limb profiles along +Y [-0.5 .. +0.5]
    const upperArm = createMuscularLimbGeometry(
      [
        [0.01, -0.5],
        [0.64, -0.44],
        [0.74, -0.22],
        [0.98, 0.08], // bicep/tricep swell
        [1.0, 0.3],
        [0.86, 0.46],
        [0.01, 0.5],
      ],
      1.02,
      1.06,
    );
    const forearm = createMuscularLimbGeometry(
      [
        [0.01, -0.5],
        [0.48, -0.46], // slim wrist
        [0.56, -0.2],
        [0.78, 0.1],
        [0.96, 0.32], // brachioradialis fullness
        [0.78, 0.46],
        [0.01, 0.5],
      ],
      1.0,
      0.88,
    );
    const thigh = createMuscularLimbGeometry(
      [
        [0.01, -0.5],
        [0.66, -0.45], // knee
        [0.8, -0.18],
        [1.0, 0.18], // quadriceps fullness
        [1.04, 0.38],
        [0.9, 0.48],
        [0.01, 0.5],
      ],
      0.98,
      1.08,
    );
    const calf = createMuscularLimbGeometry(
      [
        [0.01, -0.5],
        [0.42, -0.46], // Achilles ankle
        [0.52, -0.18],
        [0.92, 0.22], // gastrocnemius calf swell
        [0.84, 0.38],
        [0.74, 0.47],
        [0.01, 0.5],
      ],
      0.92,
      1.04,
    );
    const bodyNeck = createMuscularLimbGeometry(
      [
        [0.01, -0.5],
        [0.96, -0.42],
        [0.82, -0.1],
        [0.8, 0.28],
        [0.88, 0.45],
        [0.01, 0.5],
      ],
      1.0,
      0.96,
    );

    const jointSphere = new THREE.SphereGeometry(1, 20, 16);

    // Subtle surface-conforming facial landmark dots & whisper-quiet contour lines
    const facePts = new THREE.BufferGeometry();
    const pArr = new Float32Array(REALISTIC_FACE_LANDMARKS.length * 3);
    const sArr = new Float32Array(REALISTIC_FACE_LANDMARKS.length);
    REALISTIC_FACE_LANDMARKS.forEach(([x, y, z], i) => {
      pArr[i * 3] = x;
      pArr[i * 3 + 1] = y;
      pArr[i * 3 + 2] = z;
      sArr[i] = i >= 14 && i <= 18 ? 0.085 : 0.068;
    });
    facePts.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    facePts.setAttribute('aSize', new THREE.BufferAttribute(sArr, 1));

    const faceLines = new THREE.BufferGeometry();
    const lArr = new Float32Array(REALISTIC_FACE_CONTOURS.length * 6);
    REALISTIC_FACE_CONTOURS.forEach(([a, b], i) => {
      const la = REALISTIC_FACE_LANDMARKS[a];
      const lb = REALISTIC_FACE_LANDMARKS[b];
      lArr[i * 6] = la[0];
      lArr[i * 6 + 1] = la[1];
      lArr[i * 6 + 2] = la[2];
      lArr[i * 6 + 3] = lb[0];
      lArr[i * 6 + 4] = lb[1];
      lArr[i * 6 + 5] = lb[2];
    });
    faceLines.setAttribute('position', new THREE.BufferAttribute(lArr, 3));

    // Single refined slim vertical bronze arc halo behind the bust (compact so it never touches text)
    const backHalo = new THREE.TorusGeometry(1.24, 0.0085, 12, 96);
    const floorRing = new THREE.RingGeometry(0.88, 0.92, 72);
    const shadowDisc = new THREE.CircleGeometry(1.45, 56);

    return {
      head,
      bodyHead,
      ear,
      neckBust,
      torso,
      foot,
      hand,
      eyelid,
      eyeball,
      iris,
      pupil,
      upperArm,
      forearm,
      thigh,
      calf,
      bodyNeck,
      jointSphere,
      facePts,
      faceLines,
      backHalo,
      floorRing,
      shadowDisc,
    };
  }, []);

  const materials = useMemo(() => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    // Warm honed alabaster / limestone-porcelain museum sculpture finish
    const sculptureMat = new THREE.MeshStandardMaterial({
      color: '#CFC3B3',
      metalness: 0.05,
      roughness: 0.88,
      roughnessMap: microTextures.roughnessMap,
      bumpMap: microTextures.bumpMap,
      bumpScale: 0.008,
      transparent: true,
      opacity: 0,
      envMapIntensity: 0.95,
    });

    // Subtle darker warm bronze-stone finish for recessed anatomical joint seams
    const jointSeamMat = new THREE.MeshStandardMaterial({
      color: '#8D7763',
      metalness: 0.42,
      roughness: 0.46,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.25,
    });

    // Realistic warm sclera eyeball + amber-hazel iris + obsidian pupil
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: '#E5DDD1',
      metalness: 0.0,
      roughness: 0.14,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.15,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: '#6C4A33',
      metalness: 0.1,
      roughness: 0.2,
      transparent: true,
      opacity: 0,
    });
    const pupilMat = new THREE.MeshStandardMaterial({
      color: '#12100E',
      metalness: 0.0,
      roughness: 0.1,
      transparent: true,
      opacity: 0,
    });

    const faceLinesMat = new THREE.LineBasicMaterial({
      color: '#DFC9A8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const facePtsMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color('#F5EDE0') },
      },
      vertexShader: SOFT_DOT_VERTEX,
      fragmentShader: SOFT_DOT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const backHaloMat = new THREE.MeshStandardMaterial({
      color: '#B8835C',
      metalness: 0.88,
      roughness: 0.26,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.85,
    });

    const floorRingMat = new THREE.MeshStandardMaterial({
      color: '#A6724F',
      metalness: 0.84,
      roughness: 0.34,
      transparent: true,
      opacity: 0,
      envMapIntensity: 1.5,
    });

    const shadowDiscMat = new THREE.MeshStandardMaterial({
      color: '#171512',
      metalness: 0.15,
      roughness: 0.88,
      transparent: true,
      opacity: 0,
      envMapIntensity: 0.4,
    });

    return {
      sculptureMat,
      jointSeamMat,
      scleraMat,
      irisMat,
      pupilMat,
      faceLinesMat,
      facePtsMat,
      backHaloMat,
      floorRingMat,
      shadowDiscMat,
    };
  }, [microTextures]);

  // Precompute static limb segment transforms once
  const limbTransforms = useMemo(() => {
    return {
      neck: orientBetween([0, 1.0, 0], [0, 1.28, 0.02], 0.125, 0.12, 1.08),
      lUpperArm: orientBetween(L_SHOULDER, L_ELBOW, 0.095, 0.095, 1.04),
      rUpperArm: orientBetween(R_SHOULDER, R_ELBOW, 0.095, 0.095, 1.04),
      lForearm: orientBetween(L_ELBOW, L_WRIST, 0.078, 0.074, 1.02),
      rForearm: orientBetween(R_ELBOW, R_WRIST, 0.078, 0.074, 1.02),
      lThigh: orientBetween(L_HIP, L_KNEE, 0.132, 0.136, 1.04),
      rThigh: orientBetween(R_HIP, R_KNEE, 0.132, 0.136, 1.04),
      lCalf: orientBetween(L_KNEE, L_ANKLE, 0.092, 0.096, 1.02),
      rCalf: orientBetween(R_KNEE, R_ANKLE, 0.092, 0.096, 1.02),
    };
  }, []);

  // Populate subtle anatomical joint capsules
  useEffect(() => {
    const inst = jointsInstRef.current;
    if (!inst) return;
    SCULPTED_JOINTS.forEach(([pos, r], idx) => {
      _va.set(pos[0], pos[1], pos[2]);
      _quat.identity();
      _scale.set(r, r, r);
      _mat4.compose(_va, _quat, _scale);
      inst.setMatrixAt(idx, _mat4);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  useEffect(() => {
    return () => {
      microTextures.roughnessMap.dispose();
      microTextures.bumpMap.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [microTextures, geometries, materials]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    // Enter smoothly as Hand Tracking finishes; exit cleanly BEFORE Chapter 04 left-aligned headline overlaps
    const enter = smoothRange(p, 0.34, 0.395);
    const exit = 1 - smoothRange(p, 0.488, 0.532);
    const visibility = enter * exit;
    const isNowVisible = visibility > 0.004;
    root.visible = isNowVisible;
    if (!isNowVisible) {
      wasVisibleRef.current = false;
      return;
    }

    const headToBody = smoothRange(p, 0.415, 0.468);
    const headAlpha = visibility * (1 - headToBody);
    const bodyAlpha = visibility * headToBody;

    // Position firmly in the LEFT editorial column beside Chapter 03's right-aligned essay (zero text overlap)
    const isNarrow = state.viewport.width < 6.8;
    const targetX = isNarrow ? 0 : -Math.min(2.3, Math.max(1.78, state.viewport.width * 0.26));
    const targetY = isNarrow ? 0.56 : 0.04;

    if (!wasVisibleRef.current) {
      root.position.set(targetX, targetY, 0);
      wasVisibleRef.current = true;
    } else {
      root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.6, delta);
      root.position.y = THREE.MathUtils.damp(root.position.y, targetY, 3.6, delta);
    }

    // Shared sculpture material opacity with depthWrite enabled once sufficiently opaque for crisp shadows
    const activeSculptAlpha = Math.max(headAlpha, bodyAlpha);
    materials.sculptureMat.opacity = activeSculptAlpha * 0.98;
    materials.sculptureMat.depthWrite = activeSculptAlpha > 0.45;
    materials.jointSeamMat.opacity = bodyAlpha * 0.94;
    materials.jointSeamMat.depthWrite = bodyAlpha > 0.45;
    materials.scleraMat.opacity = headAlpha * 0.98;
    materials.irisMat.opacity = headAlpha * 0.96;
    materials.pupilMat.opacity = headAlpha * 0.98;

    materials.faceLinesMat.opacity = headAlpha * 0.32;
    materials.facePtsMat.uniforms.uOpacity.value = headAlpha * 0.58;
    const liveDpr = state.gl.getPixelRatio();
    if (materials.facePtsMat.uniforms.uPixelRatio.value !== liveDpr) {
      materials.facePtsMat.uniforms.uPixelRatio.value = liveDpr;
    }
    materials.backHaloMat.opacity = headAlpha * 0.52;
    materials.floorRingMat.opacity = bodyAlpha * 0.58;
    materials.shadowDiscMat.opacity = bodyAlpha * 0.46;

    if (headGroupRef.current) {
      headGroupRef.current.visible = headAlpha > 0.01;
      headGroupRef.current.rotation.y =
        -0.22 + Math.sin(t * 0.38) * 0.28 + (p - 0.39) * 1.9 + scrollRef.current.pointerX * 0.22;
      headGroupRef.current.rotation.x = Math.cos(t * 0.26) * 0.05 + scrollRef.current.pointerY * 0.08;
      const headScale = (isNarrow ? 0.8 : 1.06) * (0.94 + enter * 0.06) * (1 + headToBody * 0.22);
      headGroupRef.current.scale.setScalar(headScale);
    }

    if (haloRef.current) {
      haloRef.current.rotation.z = t * 0.08;
    }

    if (bodyGroupRef.current) {
      bodyGroupRef.current.visible = bodyAlpha > 0.01;
      bodyGroupRef.current.rotation.y =
        -0.18 + Math.sin(t * 0.42) * 0.26 + scrollRef.current.pointerX * 0.22;
      const breathe = 1 + Math.sin(t * 1.15) * 0.01;
      const bodyScale = (isNarrow ? 0.68 : 0.94) * (0.86 + headToBody * 0.14) * breathe;
      bodyGroupRef.current.scale.setScalar(bodyScale);
    }

    if (floorRingRef.current) {
      floorRingRef.current.rotation.z = t * 0.08;
    }
  });

  return (
    <group ref={rootRef} name="face_body_tracking" visible={false}>
      {/* Classical sculpted anatomical head bust with recessed eyes, eyelids, ears & neck */}
      <group ref={headGroupRef}>
        <mesh
          geometry={geometries.head}
          material={materials.sculptureMat}
          castShadow
          receiveShadow
        />

        {/* Sculpted ears attached symmetrically along the temples */}
        <mesh
          geometry={geometries.ear}
          material={materials.sculptureMat}
          position={[-0.78, 0.04, -0.06]}
          rotation={[0, 0.14, 0.08]}
          scale={[1, 1, 1]}
          castShadow
        />
        <mesh
          geometry={geometries.ear}
          material={materials.sculptureMat}
          position={[0.78, 0.04, -0.06]}
          rotation={[0, -0.14, -0.08]}
          scale={[-1, 1, 1]}
          castShadow
        />

        {/* Classical neck & upper clavicle bust pedestal */}
        <mesh
          geometry={geometries.neckBust}
          material={materials.sculptureMat}
          position={[0, -1.04, -0.04]}
          castShadow
          receiveShadow
        />

        {/* Left recessed realistic eye & curved eyelids */}
        <group position={[-0.255, 0.165, 0.73]}>
          <mesh geometry={geometries.eyeball} material={materials.scleraMat} />
          <mesh position={[0, 0, 0.116]} geometry={geometries.iris} material={materials.irisMat} />
          <mesh position={[0, 0, 0.118]} geometry={geometries.pupil} material={materials.pupilMat} />
          <mesh
            position={[0, 0.015, 0.035]}
            rotation={[0.25, 0, 0.12]}
            geometry={geometries.eyelid}
            material={materials.sculptureMat}
          />
          <mesh
            position={[0, -0.015, 0.03]}
            rotation={[Math.PI - 0.25, 0, -0.12]}
            geometry={geometries.eyelid}
            material={materials.sculptureMat}
          />
        </group>

        {/* Right recessed realistic eye & curved eyelids */}
        <group position={[0.255, 0.165, 0.73]}>
          <mesh geometry={geometries.eyeball} material={materials.scleraMat} />
          <mesh position={[0, 0, 0.116]} geometry={geometries.iris} material={materials.irisMat} />
          <mesh position={[0, 0, 0.118]} geometry={geometries.pupil} material={materials.pupilMat} />
          <mesh
            position={[0, 0.015, 0.035]}
            rotation={[0.25, 0, 0.12]}
            geometry={geometries.eyelid}
            material={materials.sculptureMat}
          />
          <mesh
            position={[0, -0.015, 0.03]}
            rotation={[Math.PI - 0.25, 0, -0.12]}
            geometry={geometries.eyelid}
            material={materials.sculptureMat}
          />
        </group>

        {/* Whisper-quiet surface-conforming facial landmark tracking overlay */}
        <lineSegments
          geometry={geometries.faceLines}
          material={materials.faceLinesMat}
          renderOrder={2}
        />
        <points
          geometry={geometries.facePts}
          material={materials.facePtsMat}
          renderOrder={3}
        />

        {/* Single refined slim vertical bronze halo behind the bust */}
        <mesh
          ref={haloRef}
          geometry={geometries.backHalo}
          material={materials.backHaloMat}
          position={[0, -0.02, -0.32]}
        />
      </group>

      {/* Anatomically sculpted full human figure in classical contrapposto stance */}
      <group ref={bodyGroupRef}>
        {/* Lofted anatomical torso (pelvis -> hips -> waist -> ribs -> pectorals/scapulae) */}
        <mesh
          geometry={geometries.torso}
          material={materials.sculptureMat}
          castShadow
          receiveShadow
        />

        {/* Sculpted neck bridging trapezius collar cleanly into head */}
        <mesh
          geometry={geometries.bodyNeck}
          material={materials.sculptureMat}
          position={limbTransforms.neck.position}
          quaternion={limbTransforms.neck.quaternion}
          scale={limbTransforms.neck.scale}
          castShadow
          receiveShadow
        />

        {/* Proportionally scaled sculpted head with ears */}
        <group position={[0, 1.43, 0.04]} scale={0.215} rotation={[-0.04, 0.1, 0]}>
          <mesh
            geometry={geometries.bodyHead}
            material={materials.sculptureMat}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={geometries.ear}
            material={materials.sculptureMat}
            position={[-0.78, 0.04, -0.06]}
            rotation={[0, 0.14, 0.08]}
          />
          <mesh
            geometry={geometries.ear}
            material={materials.sculptureMat}
            position={[0.78, 0.04, -0.06]}
            rotation={[0, -0.14, -0.08]}
            scale={[-1, 1, 1]}
          />
        </group>

        {/* Muscular arms & sculpted hands */}
        <mesh
          geometry={geometries.upperArm}
          material={materials.sculptureMat}
          position={limbTransforms.lUpperArm.position}
          quaternion={limbTransforms.lUpperArm.quaternion}
          scale={limbTransforms.lUpperArm.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.upperArm}
          material={materials.sculptureMat}
          position={limbTransforms.rUpperArm.position}
          quaternion={limbTransforms.rUpperArm.quaternion}
          scale={limbTransforms.rUpperArm.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.forearm}
          material={materials.sculptureMat}
          position={limbTransforms.lForearm.position}
          quaternion={limbTransforms.lForearm.quaternion}
          scale={limbTransforms.lForearm.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.forearm}
          material={materials.sculptureMat}
          position={limbTransforms.rForearm.position}
          quaternion={limbTransforms.rForearm.quaternion}
          scale={limbTransforms.rForearm.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.hand}
          material={materials.sculptureMat}
          position={L_WRIST}
          rotation={[0.24, 0.2, -0.12]}
          scale={[1, 1, 1]}
          castShadow
        />
        <mesh
          geometry={geometries.hand}
          material={materials.sculptureMat}
          position={R_WRIST}
          rotation={[0.42, -0.22, 0.18]}
          scale={[-1, 1, 1]}
          castShadow
        />

        {/* Muscular thighs, sculpted calves & planted feet */}
        <mesh
          geometry={geometries.thigh}
          material={materials.sculptureMat}
          position={limbTransforms.lThigh.position}
          quaternion={limbTransforms.lThigh.quaternion}
          scale={limbTransforms.lThigh.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.thigh}
          material={materials.sculptureMat}
          position={limbTransforms.rThigh.position}
          quaternion={limbTransforms.rThigh.quaternion}
          scale={limbTransforms.rThigh.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.calf}
          material={materials.sculptureMat}
          position={limbTransforms.lCalf.position}
          quaternion={limbTransforms.lCalf.quaternion}
          scale={limbTransforms.lCalf.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.calf}
          material={materials.sculptureMat}
          position={limbTransforms.rCalf.position}
          quaternion={limbTransforms.rCalf.quaternion}
          scale={limbTransforms.rCalf.scale}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.foot}
          material={materials.sculptureMat}
          position={[-0.23, -1.78, 0.01]}
          rotation={[0, -0.1, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={geometries.foot}
          material={materials.sculptureMat}
          position={[0.24, -1.78, 0.04]}
          rotation={[0, 0.12, 0]}
          castShadow
          receiveShadow
        />

        {/* Recessed satin bronze anatomical joint capsules (deltoids, elbows, wrists, hips, knees, ankles) */}
        <instancedMesh
          ref={jointsInstRef}
          args={[geometries.jointSphere, materials.jointSeamMat, SCULPTED_JOINTS.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        />

        {/* Gallery shadow plinth & razor-thin bronze ground ring flush beneath feet */}
        <mesh
          position={[0, -1.795, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={geometries.shadowDisc}
          material={materials.shadowDiscMat}
          receiveShadow
        />
        <mesh
          ref={floorRingRef}
          position={[0, -1.782, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={geometries.floorRing}
          material={materials.floorRingMat}
        />
      </group>
    </group>
  );
}
