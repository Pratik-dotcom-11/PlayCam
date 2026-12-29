import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  HAND_BONE_CONNECTIONS,
  HAND_SCATTER_OFFSETS,
  OPEN_HAND_LANDMARKS,
} from './sharedHandPose';

interface HandTrackingSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const _tempMatrix = new THREE.Matrix4();
const _tempPos = new THREE.Vector3();
const _tempScale = new THREE.Vector3();
const _tempQuat = new THREE.Quaternion();

export function HandTrackingScene({ scrollRef }: HandTrackingSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const jointMeshRef = useRef<THREE.InstancedMesh>(null);
  const lineSegmentsRef = useRef<THREE.LineSegments>(null);
  const ringARef = useRef<THREE.Mesh>(null);
  const ringBRef = useRef<THREE.Mesh>(null);
  const gridRef = useRef<THREE.GridHelper>(null);

  const jointGeo = useMemo(() => new THREE.SphereGeometry(0.082, 18, 18), []);
  const jointMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#67E8F9',
        emissive: '#22D3EE',
        emissiveIntensity: 1.5,
        roughness: 0.15,
        metalness: 0.1,
        transparent: true,
        opacity: 0,
        toneMapped: false,
      }),
    [],
  );

  const lineGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(HAND_BONE_CONNECTIONS.length * 2 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  const lineMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#8B5CF6',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const ringGeo = useMemo(() => new THREE.TorusGeometry(2.1, 0.015, 12, 96), []);
  const ringAMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const ringBMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8B5CF6',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  // Per-joint current interpolated positions cached without GC
  const workingJoints = useMemo(
    () => OPEN_HAND_LANDMARKS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    [],
  );

  useEffect(() => {
    return () => {
      jointGeo.dispose();
      jointMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      ringGeo.dispose();
      ringAMat.dispose();
      ringBMat.dispose();
    };
  }, [jointGeo, jointMat, lineGeo, lineMat, ringGeo, ringAMat, ringBMat]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const jointMesh = jointMeshRef.current;
    if (!root || !jointMesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.14, 0.22);
    const exit = 1 - smoothRange(p, 0.33, 0.4);
    const visibility = enter * exit;
    root.visible = visibility > 0.01;
    if (!root.visible) return;

    const assemble = smoothRange(p, 0.15, 0.25);
    const flattenToGrid = smoothRange(p, 0.29, 0.37);

    const isNarrow = state.viewport.width < 6.5;
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(1.55, 0.4, flattenToGrid);
    const targetY = isNarrow ? 0.5 : 0.1;

    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.2, delta);
    root.position.y = THREE.MathUtils.damp(root.position.y, targetY + Math.sin(t * 0.9) * 0.06, 3.2, delta);
    root.rotation.y = THREE.MathUtils.damp(
      root.rotation.y,
      -0.3 + (p - 0.24) * 4.5 + scrollRef.current.pointerX * 0.24,
      2.6,
      delta,
    );
    root.rotation.x = THREE.MathUtils.damp(
      root.rotation.x,
      0.12 + flattenToGrid * 0.92 + scrollRef.current.pointerY * 0.12,
      2.6,
      delta,
    );
    root.scale.setScalar(isNarrow ? 0.78 : 1.08);

    // Update all 21 joints: emerge from scatter → assemble hand → flatten to grid
    for (let i = 0; i < OPEN_HAND_LANDMARKS.length; i++) {
      const target = OPEN_HAND_LANDMARKS[i];
      const scatter = HAND_SCATTER_OFFSETS[i];

      const gx = ((i % 5) - 2) * 0.95;
      const gz = (Math.floor(i / 5) - 2) * 0.85;

      const x0 = THREE.MathUtils.lerp(scatter[0], target[0], assemble);
      const y0 = THREE.MathUtils.lerp(scatter[1], target[1], assemble);
      const z0 = THREE.MathUtils.lerp(scatter[2], target[2], assemble);

      const x = THREE.MathUtils.lerp(x0, gx, flattenToGrid);
      const y = THREE.MathUtils.lerp(y0, -0.35 + Math.sin(t * 2 + i * 0.4) * 0.08, flattenToGrid);
      const z = THREE.MathUtils.lerp(z0, gz, flattenToGrid);

      workingJoints[i].set(x, y, z);

      // Progressive illumination wave across joints
      const jointReady = smoothRange(assemble, i * 0.02, Math.min(1, i * 0.02 + 0.45));
      const tipBoost = i === 4 || i === 8 || i === 12 || i === 16 || i === 20 ? 1.28 : 1.0;
      const pulse = 0.92 + Math.sin(t * 3.0 + i * 0.55) * 0.14;
      const s = (0.35 + jointReady * 0.65) * tipBoost * pulse;

      _tempPos.set(x, y, z);
      _tempScale.set(s, s, s);
      _tempMatrix.compose(_tempPos, _tempQuat, _tempScale);
      jointMesh.setMatrixAt(i, _tempMatrix);
    }
    jointMesh.instanceMatrix.needsUpdate = true;

    // Update bone lines from interpolated joint positions
    const posAttr = lineGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let b = 0; b < HAND_BONE_CONNECTIONS.length; b++) {
      const [aIdx, bIdx] = HAND_BONE_CONNECTIONS[b];
      const ja = workingJoints[aIdx];
      const jb = workingJoints[bIdx];
      const base = b * 6;
      posAttr.array[base] = ja.x;
      posAttr.array[base + 1] = ja.y;
      posAttr.array[base + 2] = ja.z;
      posAttr.array[base + 3] = jb.x;
      posAttr.array[base + 4] = jb.y;
      posAttr.array[base + 5] = jb.z;
    }
    posAttr.needsUpdate = true;

    jointMat.opacity = visibility * 0.95;
    jointMat.emissiveIntensity = (1.2 + Math.sin(t * 2.2) * 0.25) * visibility;
    lineMat.opacity = visibility * smoothRange(assemble, 0.25, 0.85) * (1 - flattenToGrid * 0.55) * 0.88;

    if (ringARef.current) {
      ringARef.current.rotation.z = t * 0.35;
      ringARef.current.rotation.x = Math.PI * 0.36;
      ringARef.current.scale.setScalar(0.88 + assemble * 0.22);
      ringAMat.opacity = visibility * 0.48;
    }
    if (ringBRef.current) {
      ringBRef.current.rotation.z = -t * 0.26;
      ringBRef.current.rotation.y = Math.PI * 0.25;
      ringBRef.current.scale.setScalar(1.06 + flattenToGrid * 0.35);
      ringBMat.opacity = visibility * 0.38;
    }

    if (gridRef.current) {
      gridRef.current.position.y = -1.6 + flattenToGrid * 1.1;
      const targetOpacity = visibility * (0.18 + flattenToGrid * 0.52);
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
      <instancedMesh
        ref={jointMeshRef}
        args={[jointGeo, jointMat, OPEN_HAND_LANDMARKS.length]}
        frustumCulled={false}
      />
      <lineSegments ref={lineSegmentsRef} geometry={lineGeo} material={lineMat} />
      <mesh ref={ringARef} geometry={ringGeo} material={ringAMat} />
      <mesh ref={ringBRef} geometry={ringGeo} material={ringBMat} />
      <gridHelper
        ref={gridRef}
        args={[7, 16, '#22D3EE', '#312E81']}
        position={[0, -1.6, 0]}
      />
    </group>
  );
}
