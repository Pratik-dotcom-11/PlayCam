import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  HAND_BONE_CONNECTIONS,
  HAND_BONE_RADII,
  HAND_JOINT_RADII,
  OPEN_HAND_LANDMARKS,
  PINCH_HAND_LANDMARKS,
} from './sharedHandPose';

interface GestureOrbSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const ORB_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ORB_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndv = max(dot(viewDir, vNormal), 0.0);
    float fresnel = pow(1.0 - ndv, 2.55);

    // Chromatic glass sheen + layered harmonic wave interference
    float waveA = sin(vLocalPos.y * 8.2 + uTime * 2.8) * cos(vLocalPos.x * 7.4 - uTime * 2.1);
    float waveB = sin((vLocalPos.z * 9.0 + vLocalPos.y * 5.0) - uTime * 3.4);
    float field = 0.5 + 0.5 * (waveA * 0.65 + waveB * 0.35);

    vec3 col = mix(uColorA, uColorB, clamp(field * 0.72 + uCharge * 0.35, 0.0, 1.0));
    // Subtle warm champagne-ivory & burnished copper optical rim sheen
    vec3 chromaRim = vec3(
      0.95 + 0.04 * sin(fresnel * 4.0 + uTime * 0.6),
      0.79 + 0.09 * cos(fresnel * 3.5 + uTime * 0.5),
      0.58 + 0.1 * cos(fresnel * 4.0 - uTime * 0.5)
    );
    col += chromaRim * fresnel * (0.64 + uCharge * 0.72);

    float alpha = (0.14 + fresnel * 0.74 + field * 0.12) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const BOKEH_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPinch;
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vColor = color;
    vec3 p = position;
    p.y += sin(uTime * 1.4 + aPhase * 6.2831) * 0.08 * (1.0 - uPinch * 0.5);
    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mvPos.z, 0.8);
    vAlpha = 0.55 + 0.45 * sin(uTime * 2.4 + aPhase * 12.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 200.0) / dist, 2.5, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BOKEH_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vColor;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float glow = exp(-d * d * 4.8);
    gl_FragColor = vec4(vColor * (0.9 + glow * 0.6), glow * vAlpha * uOpacity);
  }
`;

const _up = new THREE.Vector3(0, 1, 0);
const _m4 = new THREE.Matrix4();
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function createTaperedBone(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.76, -0.42),
    new THREE.Vector2(0.95, 0.0),
    new THREE.Vector2(0.84, 0.42),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

export function GestureOrbScene({ scrollRef }: GestureOrbSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const handGroupRef = useRef<THREE.Group>(null);
  const jointsRef = useRef<THREE.InstancedMesh>(null);
  const bonesRef = useRef<THREE.InstancedMesh>(null);
  const orbGroupRef = useRef<THREE.Group>(null);
  const orbOuterRef = useRef<THREE.Mesh>(null);
  const orbCoreRef = useRef<THREE.Mesh>(null);
  const gimbalARef = useRef<THREE.Mesh>(null);
  const gimbalBRef = useRef<THREE.Mesh>(null);
  const waveRingARef = useRef<THREE.Mesh>(null);
  const waveRingBRef = useRef<THREE.Mesh>(null);
  const orbitDotsRef = useRef<THREE.Points>(null);
  const tetherLineRef = useRef<THREE.Line>(null);

  const geometries = useMemo(() => {
    const joint = new THREE.SphereGeometry(0.088, 16, 16);
    const bone = createTaperedBone();
    const orbOuter = new THREE.SphereGeometry(0.92, 48, 36);
    const orbCore = new THREE.IcosahedronGeometry(0.36, 3);
    const gimbalA = new THREE.TorusGeometry(1.18, 0.014, 16, 108);
    const gimbalB = new THREE.TorusGeometry(1.32, 0.01, 14, 108);
    const waveA = new THREE.TorusGeometry(1.0, 0.028, 16, 96);
    const waveB = new THREE.TorusGeometry(0.84, 0.016, 14, 84);

    // Multi-ring soft bokeh orbital swarm
    const count = 140;
    const trail = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const cCopper = new THREE.Color('#D88352');
    const cChampagne = new THREE.Color('#DEC39A');
    const cIvory = new THREE.Color('#F4ECE0');
    const sc = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 1.24 + Math.sin(i * 5.7) * 0.34;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(i * 3.1) * 0.56;
      pos[i * 3 + 2] = Math.sin(a) * r;
      sizes[i] = 0.05 + (i % 5) * 0.022;
      phases[i] = (i * 0.6180339) % 1;
      if (i % 3 === 0) sc.copy(cCopper);
      else if (i % 3 === 1) sc.copy(cChampagne);
      else sc.copy(cIvory);
      cols[i * 3] = sc.r;
      cols[i * 3 + 1] = sc.g;
      cols[i * 3 + 2] = sc.b;
    }
    trail.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    trail.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    trail.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    trail.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    const tether = new THREE.BufferGeometry();
    tether.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));

    return { joint, bone, orbOuter, orbCore, gimbalA, gimbalB, waveA, waveB, trail, tether };
  }, []);

  const materials = useMemo(() => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    // Machined champagne-ivory & copper joints
    const jointMat = new THREE.MeshStandardMaterial({
      color: '#EBD9C1',
      emissive: '#B8643A',
      emissiveIntensity: 0.38,
      metalness: 0.85,
      roughness: 0.18,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.35,
    });

    // Brushed warm bronze bones
    const boneMat = new THREE.MeshStandardMaterial({
      color: '#5E4D3D',
      metalness: 0.92,
      roughness: 0.23,
      emissive: '#5C341D',
      emissiveIntensity: 0.08,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.2,
    });

    const orbOuterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCharge: { value: 0 },
        uOpacity: { value: 0 },
        uColorA: { value: new THREE.Color('#B86238') },
        uColorB: { value: new THREE.Color('#DEC49C') },
      },
      vertexShader: ORB_VERTEX,
      fragmentShader: ORB_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Sculpted satin-gold/ivory inner core
    const orbCoreMat = new THREE.MeshStandardMaterial({
      color: '#EFE1CC',
      emissive: '#C47345',
      emissiveIntensity: 0.58,
      metalness: 0.48,
      roughness: 0.14,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.35,
    });

    // Burnished brushed copper outer gimbal
    const gimbalAMat = new THREE.MeshStandardMaterial({
      color: '#CE8254',
      metalness: 0.96,
      roughness: 0.17,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.45,
    });

    const gimbalBMat = new THREE.MeshBasicMaterial({
      color: '#E6DAC6',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const waveAMat = new THREE.MeshBasicMaterial({
      color: '#D88352',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const waveBMat = new THREE.MeshBasicMaterial({
      color: '#E3CAA2',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const trailMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uPinch: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: BOKEH_VERTEX,
      fragmentShader: BOKEH_FRAGMENT,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const tetherMat = new THREE.LineBasicMaterial({
      color: '#F1EDE4',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return {
      jointMat,
      boneMat,
      orbOuterMat,
      orbCoreMat,
      gimbalAMat,
      gimbalBMat,
      waveAMat,
      waveBMat,
      trailMat,
      tetherMat,
    };
  }, []);

  const tetherObject = useMemo(
    () => new THREE.Line(geometries.tether, materials.tetherMat),
    [geometries.tether, materials.tetherMat],
  );

  const workingJoints = useMemo(
    () => OPEN_HAND_LANDMARKS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [],
  );

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [geometries, materials]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const jointsMesh = jointsRef.current;
    const bonesMesh = bonesRef.current;
    if (!root || !jointsMesh || !bonesMesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.69, 0.74);
    const exit = 1 - smoothRange(p, 0.87, 0.92);
    const visibility = enter * exit;
    root.visible = visibility > 0.01;
    if (!root.visible) return;

    const approach = smoothRange(p, 0.73, 0.8);
    const pinch = smoothRange(p, 0.77, 0.835);
    const energyRelease = smoothRange(p, 0.825, 0.885);

    const isNarrow = state.viewport.width < 6.5;
    root.position.x = THREE.MathUtils.damp(root.position.x, isNarrow ? 0 : -1.32, 3.0, delta);
    root.position.y = THREE.MathUtils.damp(root.position.y, isNarrow ? 0.65 : 0.05, 3.0, delta);

    const orbY = Math.sin(t * 1.25) * 0.14 + 0.12;
    if (orbGroupRef.current) {
      const targetScale = (isNarrow ? 0.78 : 1.0) * (1.0 - pinch * 0.34 + energyRelease * 0.28);
      orbGroupRef.current.scale.setScalar(
        THREE.MathUtils.damp(orbGroupRef.current.scale.x, targetScale, 5.0, delta),
      );
      orbGroupRef.current.position.set(0.36, orbY, 0.24);
    }

    if (orbOuterRef.current) {
      orbOuterRef.current.rotation.y = t * 0.4;
      materials.orbOuterMat.uniforms.uTime.value = t;
      materials.orbOuterMat.uniforms.uCharge.value = pinch;
      materials.orbOuterMat.uniforms.uOpacity.value = visibility;
    }

    if (orbCoreRef.current) {
      orbCoreRef.current.rotation.y = -t * 0.85;
      orbCoreRef.current.rotation.x = t * 0.55;
      materials.orbCoreMat.opacity = visibility * 0.9;
      materials.orbCoreMat.emissiveIntensity = 0.54 + pinch * 0.85;
    }

    if (gimbalARef.current) {
      gimbalARef.current.rotation.x = Math.PI * 0.38 + t * (0.28 + pinch * 0.4);
      gimbalARef.current.rotation.y = t * 0.18;
      gimbalARef.current.scale.setScalar(1.0 - pinch * 0.18 + energyRelease * 0.25);
      materials.gimbalAMat.opacity = visibility * 0.9;
    }

    if (gimbalBRef.current) {
      gimbalBRef.current.rotation.x = -Math.PI * 0.24 - t * 0.24;
      gimbalBRef.current.rotation.z = t * (0.34 + pinch * 0.45);
      gimbalBRef.current.scale.setScalar(1.0 - pinch * 0.22 + energyRelease * 0.38);
      materials.gimbalBMat.opacity = visibility * 0.56;
    }

    if (orbitDotsRef.current) {
      orbitDotsRef.current.position.set(0.36, orbY, 0.24);
      orbitDotsRef.current.rotation.y = -t * (0.58 + pinch * 1.4);
      orbitDotsRef.current.rotation.z = t * 0.28;
      orbitDotsRef.current.scale.setScalar(1.0 - pinch * 0.36 + energyRelease * 0.92);
      materials.trailMat.uniforms.uTime.value = t;
      materials.trailMat.uniforms.uPinch.value = pinch;
      materials.trailMat.uniforms.uOpacity.value = visibility * (0.72 + pinch * 0.25);
      const liveDpr = state.gl.getPixelRatio();
      if (materials.trailMat.uniforms.uPixelRatio.value !== liveDpr) {
        materials.trailMat.uniforms.uPixelRatio.value = liveDpr;
      }
    }

    // Dual depth-staggered expanding energy shockwaves
    if (waveRingARef.current) {
      waveRingARef.current.visible = energyRelease > 0.01;
      waveRingARef.current.position.set(0.36, orbY, 0.24);
      waveRingARef.current.scale.setScalar(0.5 + energyRelease * 5.0);
      materials.waveAMat.opacity = visibility * (1 - energyRelease) * 0.85;
    }
    if (waveRingBRef.current) {
      const staggered = smoothRange(energyRelease, 0.12, 1.0);
      waveRingBRef.current.visible = staggered > 0.01;
      waveRingBRef.current.position.set(0.36, orbY, 0.18);
      waveRingBRef.current.scale.setScalar(0.35 + staggered * 3.8);
      materials.waveBMat.opacity = visibility * (1 - staggered) * 0.72;
    }

    // Approaching sculpted hand performing pinch
    const handX = THREE.MathUtils.damp(
      handGroupRef.current?.position.x ?? -1.95,
      THREE.MathUtils.lerp(-1.95, -0.58, approach),
      4.0,
      delta,
    );
    const handY = THREE.MathUtils.lerp(-0.46, -0.24, approach);
    if (handGroupRef.current) {
      handGroupRef.current.position.set(handX, handY, 0);
      handGroupRef.current.rotation.y = 0.74;
      handGroupRef.current.rotation.z = -0.28 + pinch * 0.16;
      handGroupRef.current.scale.setScalar(isNarrow ? 0.68 : 0.86);
    }

    for (let i = 0; i < OPEN_HAND_LANDMARKS.length; i++) {
      const open = OPEN_HAND_LANDMARKS[i];
      const closed = PINCH_HAND_LANDMARKS[i];
      const x = THREE.MathUtils.lerp(open[0], closed[0], pinch);
      const y = THREE.MathUtils.lerp(open[1], closed[1], pinch);
      const z = THREE.MathUtils.lerp(open[2], closed[2], pinch);
      workingJoints[i].set(x, y, z);

      const baseR = HAND_JOINT_RADII[i] ?? 0.07;
      const tipBoost = i === 4 || i === 8 ? 1.25 + pinch * 0.2 : 1.0;
      const s = (baseR / 0.088) * tipBoost;
      _pos.set(x, y, z);
      _quat.identity();
      _scl.set(s, s, s);
      _m4.compose(_pos, _quat, _scl);
      jointsMesh.setMatrixAt(i, _m4);
    }
    jointsMesh.instanceMatrix.needsUpdate = true;

    for (let b = 0; b < HAND_BONE_CONNECTIONS.length; b++) {
      const [aIdx, bIdx] = HAND_BONE_CONNECTIONS[b];
      _va.copy(workingJoints[aIdx]);
      _vb.copy(workingJoints[bIdx]);
      _mid.addVectors(_va, _vb).multiplyScalar(0.5);
      _dir.subVectors(_vb, _va);
      const len = _dir.length();
      _dir.normalize();
      _quat.setFromUnitVectors(_up, _dir);
      const rad = (HAND_BONE_RADII[b] ?? 0.06) * 0.62;
      _scl.set(rad, len, rad);
      _m4.compose(_mid, _quat, _scl);
      bonesMesh.setMatrixAt(b, _m4);
    }
    bonesMesh.instanceMatrix.needsUpdate = true;

    // Live tether linking thumb/index pinch midpoint directly into the orb core
    if (tetherLineRef.current && handGroupRef.current) {
      const thumb = workingJoints[4];
      const index = workingJoints[8];
      _va.addVectors(thumb, index).multiplyScalar(0.5);
      handGroupRef.current.localToWorld(_va);
      root.worldToLocal(_va);

      const posAttr = geometries.tether.getAttribute('position') as THREE.BufferAttribute;
      posAttr.array[0] = _va.x;
      posAttr.array[1] = _va.y;
      posAttr.array[2] = _va.z;
      posAttr.array[3] = 0.36;
      posAttr.array[4] = orbY;
      posAttr.array[5] = 0.24;
      posAttr.needsUpdate = true;
      materials.tetherMat.opacity = visibility * pinch * 0.85 * (1 - energyRelease * 0.7);
    }

    materials.jointMat.opacity = visibility * 0.96;
    materials.boneMat.opacity = visibility * 0.92;
  });

  return (
    <group ref={rootRef} name="gesture_orb_interaction" visible={false}>
      <group ref={handGroupRef}>
        <instancedMesh
          ref={bonesRef}
          args={[geometries.bone, materials.boneMat, HAND_BONE_CONNECTIONS.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        />
        <instancedMesh
          ref={jointsRef}
          args={[geometries.joint, materials.jointMat, OPEN_HAND_LANDMARKS.length]}
          frustumCulled={false}
          castShadow
        />
      </group>

      <primitive ref={tetherLineRef} object={tetherObject} />

      <group ref={orbGroupRef}>
        <mesh ref={orbCoreRef} geometry={geometries.orbCore} material={materials.orbCoreMat} renderOrder={2} />
        <mesh ref={orbOuterRef} geometry={geometries.orbOuter} material={materials.orbOuterMat} renderOrder={3} />
        <mesh ref={gimbalARef} geometry={geometries.gimbalA} material={materials.gimbalAMat} renderOrder={3} />
        <mesh ref={gimbalBRef} geometry={geometries.gimbalB} material={materials.gimbalBMat} renderOrder={3} />
      </group>

      <points ref={orbitDotsRef} geometry={geometries.trail} material={materials.trailMat} />
      <mesh ref={waveRingARef} geometry={geometries.waveA} material={materials.waveAMat} />
      <mesh ref={waveRingBRef} geometry={geometries.waveB} material={materials.waveBMat} />
    </group>
  );
}
