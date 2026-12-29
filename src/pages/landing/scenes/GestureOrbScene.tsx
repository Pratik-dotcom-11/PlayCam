import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  HAND_BONE_CONNECTIONS,
  OPEN_HAND_LANDMARKS,
  PINCH_HAND_LANDMARKS,
} from './sharedHandPose';

interface GestureOrbSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const ORB_VERTEX = `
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

const ORB_FRAGMENT = `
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
    float fresnel = pow(1.0 - max(dot(viewDir, vNormal), 0.0), 2.4);
    float ripple = sin(vLocalPos.y * 8.0 + uTime * 3.4) * sin(vLocalPos.x * 7.0 - uTime * 2.5);
    vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * ripple * 0.6 + uCharge * 0.4);
    col += vec3(0.95, 0.98, 1.0) * (fresnel * (0.65 + uCharge * 0.9));
    float alpha = (0.34 + fresnel * 0.66) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const _m4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export function GestureOrbScene({ scrollRef }: GestureOrbSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const handGroupRef = useRef<THREE.Group>(null);
  const jointsRef = useRef<THREE.InstancedMesh>(null);
  const orbRef = useRef<THREE.Mesh>(null);
  const waveRingRef = useRef<THREE.Mesh>(null);
  const orbitDotsRef = useRef<THREE.Points>(null);

  const jointGeo = useMemo(() => new THREE.SphereGeometry(0.068, 14, 14), []);
  const jointMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#67E8F9',
        emissive: '#22D3EE',
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
    [],
  );

  const boneGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(HAND_BONE_CONNECTIONS.length * 6), 3),
    );
    return geo;
  }, []);
  const boneMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#A78BFA',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const orbGeo = useMemo(() => new THREE.IcosahedronGeometry(0.95, 32), []);
  const orbMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCharge: { value: 0 },
          uOpacity: { value: 0 },
          uColorA: { value: new THREE.Color('#22D3EE') },
          uColorB: { value: new THREE.Color('#8B5CF6') },
        },
        vertexShader: ORB_VERTEX,
        fragmentShader: ORB_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const waveGeo = useMemo(() => new THREE.TorusGeometry(1.0, 0.035, 16, 96), []);
  const waveMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#67E8F9',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  const trailGeo = useMemo(() => {
    const count = 90;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 1.25 + Math.sin(i * 4.1) * 0.28;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(i * 3.0) * 0.52;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return geo;
  }, []);
  const trailMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#67E8F9',
        size: 0.06,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  const workingJoints = useMemo(
    () => OPEN_HAND_LANDMARKS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [],
  );

  useEffect(() => {
    return () => {
      jointGeo.dispose();
      jointMat.dispose();
      boneGeo.dispose();
      boneMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      waveGeo.dispose();
      waveMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
    };
  }, [jointGeo, jointMat, boneGeo, boneMat, orbGeo, orbMat, waveGeo, waveMat, trailGeo, trailMat]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const jointsMesh = jointsRef.current;
    if (!root || !jointsMesh) return;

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
    root.position.x = THREE.MathUtils.damp(root.position.x, isNarrow ? 0 : -1.35, 3.0, delta);
    root.position.y = THREE.MathUtils.damp(root.position.y, isNarrow ? 0.5 : 0.05, 3.0, delta);

    // Floating luminous orb
    if (orbRef.current) {
      const orbScale =
        (isNarrow ? 0.8 : 1.0) * (1.0 - pinch * 0.42 + energyRelease * 0.25);
      orbRef.current.scale.setScalar(
        THREE.MathUtils.damp(orbRef.current.scale.x, orbScale, 5.0, delta),
      );
      orbRef.current.position.set(0.35, Math.sin(t * 1.4) * 0.14 + 0.12, 0.25);
      orbRef.current.rotation.y = t * 0.5;
      orbMat.uniforms.uTime.value = t;
      orbMat.uniforms.uCharge.value = pinch;
      orbMat.uniforms.uOpacity.value = visibility;
    }

    if (orbitDotsRef.current) {
      orbitDotsRef.current.position.set(0.35, Math.sin(t * 1.4) * 0.14 + 0.12, 0.25);
      orbitDotsRef.current.rotation.y = -t * (0.65 + pinch * 1.5);
      orbitDotsRef.current.rotation.z = t * 0.35;
      orbitDotsRef.current.scale.setScalar(1.0 - pinch * 0.35 + energyRelease * 0.85);
      trailMat.opacity = visibility * (0.65 + pinch * 0.3);
    }

    // Expanding digital energy shockwave ring
    if (waveRingRef.current) {
      waveRingRef.current.visible = energyRelease > 0.01;
      waveRingRef.current.position.set(0.35, 0.12, 0.25);
      waveRingRef.current.scale.setScalar(0.5 + energyRelease * 5.2);
      waveMat.opacity = visibility * (1 - energyRelease) * 0.9;
    }

    // Hand approaches orb and performs pinch
    if (handGroupRef.current) {
      handGroupRef.current.position.x = THREE.MathUtils.damp(
        handGroupRef.current.position.x,
        THREE.MathUtils.lerp(-1.95, -0.58, approach),
        4.0,
        delta,
      );
      handGroupRef.current.position.y = THREE.MathUtils.lerp(-0.45, -0.25, approach);
      handGroupRef.current.rotation.y = 0.72;
      handGroupRef.current.rotation.z = -0.28 + pinch * 0.16;
      handGroupRef.current.scale.setScalar(isNarrow ? 0.68 : 0.85);
    }

    for (let i = 0; i < OPEN_HAND_LANDMARKS.length; i++) {
      const open = OPEN_HAND_LANDMARKS[i];
      const closed = PINCH_HAND_LANDMARKS[i];
      const x = THREE.MathUtils.lerp(open[0], closed[0], pinch);
      const y = THREE.MathUtils.lerp(open[1], closed[1], pinch);
      const z = THREE.MathUtils.lerp(open[2], closed[2], pinch);
      workingJoints[i].set(x, y, z);

      const s = i === 4 || i === 8 ? 1.25 : 0.92;
      _pos.set(x, y, z);
      _scl.set(s, s, s);
      _m4.compose(_pos, _quat, _scl);
      jointsMesh.setMatrixAt(i, _m4);
    }
    jointsMesh.instanceMatrix.needsUpdate = true;

    const attr = boneGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let b = 0; b < HAND_BONE_CONNECTIONS.length; b++) {
      const [aIdx, bIdx] = HAND_BONE_CONNECTIONS[b];
      const ja = workingJoints[aIdx];
      const jb = workingJoints[bIdx];
      const base = b * 6;
      attr.array[base] = ja.x;
      attr.array[base + 1] = ja.y;
      attr.array[base + 2] = ja.z;
      attr.array[base + 3] = jb.x;
      attr.array[base + 4] = jb.y;
      attr.array[base + 5] = jb.z;
    }
    attr.needsUpdate = true;

    jointMat.opacity = visibility * 0.95;
    boneMat.opacity = visibility * 0.85;
  });

  return (
    <group ref={rootRef} name="gesture_orb_interaction" visible={false}>
      <group ref={handGroupRef}>
        <instancedMesh
          ref={jointsRef}
          args={[jointGeo, jointMat, OPEN_HAND_LANDMARKS.length]}
          frustumCulled={false}
        />
        <lineSegments geometry={boneGeo} material={boneMat} />
      </group>

      <mesh ref={orbRef} geometry={orbGeo} material={orbMat} />
      <points ref={orbitDotsRef} geometry={trailGeo} material={trailMat} />
      <mesh ref={waveRingRef} geometry={waveGeo} material={waveMat} />
    </group>
  );
}
