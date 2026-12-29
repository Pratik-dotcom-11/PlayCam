import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';

interface FaceBodySceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

// Sculpted facial feature landmarks (relative to head origin)
const FACE_LANDMARKS: readonly (readonly [number, number, number])[] = [
  // Left brow + eye
  [-0.56, 0.42, 0.88], [-0.36, 0.48, 0.98], [-0.18, 0.42, 1.01],
  [-0.5, 0.24, 0.95], [-0.36, 0.28, 0.99], [-0.22, 0.23, 0.98], [-0.36, 0.19, 0.98],
  // Right brow + eye
  [0.18, 0.42, 1.01], [0.36, 0.48, 0.98], [0.56, 0.42, 0.88],
  [0.22, 0.23, 0.98], [0.36, 0.28, 0.99], [0.5, 0.24, 0.95], [0.36, 0.19, 0.98],
  // Nose bridge + tip + alae
  [0, 0.36, 1.08], [0, 0.1, 1.15], [0, -0.14, 1.23], [-0.16, -0.18, 1.07], [0.16, -0.18, 1.07],
  // Mouth contour
  [-0.32, -0.46, 0.96], [-0.14, -0.39, 1.05], [0, -0.41, 1.08], [0.14, -0.39, 1.05],
  [0.32, -0.46, 0.96], [0, -0.54, 1.03],
  // Jawline & cheekbones
  [-0.86, 0.1, 0.42], [-0.76, -0.34, 0.56], [-0.52, -0.74, 0.72], [0, -0.98, 0.88],
  [0.52, -0.74, 0.72], [0.76, -0.34, 0.56], [0.86, 0.1, 0.42],
  // Forehead crown
  [0, 0.78, 0.84], [-0.46, 0.74, 0.7], [0.46, 0.74, 0.7],
];

const BODY_JOINTS: readonly (readonly [number, number, number])[] = [
  [0, 1.55, 0],     // 0 head
  [0, 1.15, 0],     // 1 neck
  [-0.58, 0.96, 0], // 2 L shoulder
  [0.58, 0.96, 0],  // 3 R shoulder
  [-0.92, 0.32, 0.1], // 4 L elbow
  [0.92, 0.32, 0.12], // 5 R elbow
  [-1.12, -0.22, 0.25], // 6 L wrist
  [1.16, 0.08, 0.34],   // 7 R wrist (raised dynamic pose)
  [0, 0.46, 0],     // 8 chest/spine
  [0, -0.08, 0],    // 9 pelvis center
  [-0.36, -0.14, 0], // 10 L hip
  [0.36, -0.14, 0],  // 11 R hip
  [-0.42, -0.92, 0.08], // 12 L knee
  [0.42, -0.92, -0.04], // 13 R knee
  [-0.46, -1.68, 0.04], // 14 L ankle
  [0.46, -1.68, 0.06],  // 15 R ankle
];

const BODY_BONES: readonly (readonly [number, number])[] = [
  [0, 1], [1, 2], [1, 3], [2, 3],
  [2, 4], [4, 6], [3, 5], [5, 7],
  [1, 8], [8, 9], [9, 10], [9, 11], [10, 11],
  [10, 12], [12, 14], [11, 13], [13, 15],
];

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 26, 22);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate cranially and narrow jaw to form a stylized human silhouette
    y *= 1.24;
    if (y < 0) {
      const jawT = Math.min(1, Math.abs(y) / 1.24);
      x *= 1 - jawT * 0.34;
      z *= 1 - jawT * 0.14;
    }
    // Slight cranial depth & face flattening at front
    z *= 1.06;
    if (z > 0.25) {
      // Subtle nose ridge protrusion
      const noseFactor = Math.exp(-x * x * 24) * Math.exp(-(y + 0.05) * (y + 0.05) * 10);
      z += noseFactor * 0.16;
      // Subtle eye socket recess
      const leftEye = Math.exp(-(x + 0.34) * (x + 0.34) * 26) * Math.exp(-(y - 0.22) * (y - 0.22) * 32);
      const rightEye = Math.exp(-(x - 0.34) * (x - 0.34) * 26) * Math.exp(-(y - 0.22) * (y - 0.22) * 32);
      z -= (leftEye + rightEye) * 0.08;
    }
    // Slightly flatten sides around temples
    x *= 0.88;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function FaceBodyScene({ scrollRef }: FaceBodySceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);

  const headGeo = useMemo(() => createSculptedHeadGeometry(), []);
  const headWireMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  const facePointsGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(FACE_LANDMARKS.length * 3);
    FACE_LANDMARKS.forEach(([x, y, z], i) => {
      arr[i * 3] = x;
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = z;
    });
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return geo;
  }, []);

  const facePointsMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#F4F6FA',
        size: 0.095,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  const faceRingGeo = useMemo(() => new THREE.TorusGeometry(1.55, 0.012, 10, 72), []);
  const faceRingMat = useMemo(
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

  const bodyLinesGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(BODY_BONES.length * 2 * 3);
    BODY_BONES.forEach(([a, b], i) => {
      const ja = BODY_JOINTS[a];
      const jb = BODY_JOINTS[b];
      arr[i * 6] = ja[0];
      arr[i * 6 + 1] = ja[1];
      arr[i * 6 + 2] = ja[2];
      arr[i * 6 + 3] = jb[0];
      arr[i * 6 + 4] = jb[1];
      arr[i * 6 + 5] = jb[2];
    });
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return geo;
  }, []);

  const bodyLinesMat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#22D3EE',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const bodyJointGeo = useMemo(() => new THREE.SphereGeometry(0.072, 14, 14), []);
  const bodyJointMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#C4B5FD',
        emissive: '#8B5CF6',
        emissiveIntensity: 1.6,
        transparent: true,
        opacity: 0,
        roughness: 0.2,
        toneMapped: false,
      }),
    [],
  );

  const bodyHeadGeo = useMemo(() => new THREE.SphereGeometry(0.24, 18, 16), []);
  const bodyHeadMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#22D3EE',
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      headGeo.dispose();
      headWireMat.dispose();
      facePointsGeo.dispose();
      facePointsMat.dispose();
      faceRingGeo.dispose();
      faceRingMat.dispose();
      bodyLinesGeo.dispose();
      bodyLinesMat.dispose();
      bodyJointGeo.dispose();
      bodyJointMat.dispose();
      bodyHeadGeo.dispose();
      bodyHeadMat.dispose();
    };
  }, [
    headGeo,
    headWireMat,
    facePointsGeo,
    facePointsMat,
    faceRingGeo,
    faceRingMat,
    bodyLinesGeo,
    bodyLinesMat,
    bodyJointGeo,
    bodyJointMat,
    bodyHeadGeo,
    bodyHeadMat,
  ]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.33, 0.39);
    const exit = 1 - smoothRange(p, 0.51, 0.57);
    const visibility = enter * exit;
    root.visible = visibility > 0.01;
    if (!root.visible) return;

    // Head phase transitions smoothly into full-body skeleton
    const headToBody = smoothRange(p, 0.425, 0.485);
    const headAlpha = visibility * (1 - headToBody);
    const bodyAlpha = visibility * headToBody;

    const isNarrow = state.viewport.width < 6.5;
    const targetX = isNarrow ? 0 : -1.55;
    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.0, delta);
    root.position.y = THREE.MathUtils.damp(root.position.y, isNarrow ? 0.55 : 0.05, 3.0, delta);

    if (headGroupRef.current) {
      headGroupRef.current.visible = headAlpha > 0.01;
      headGroupRef.current.rotation.y =
        Math.sin(t * 0.45) * 0.38 + (p - 0.39) * 5.2 + scrollRef.current.pointerX * 0.2;
      headGroupRef.current.rotation.x = Math.cos(t * 0.3) * 0.08 + scrollRef.current.pointerY * 0.1;
      // Camera appears to pass straight into the mesh as head transitions
      const headScale = (isNarrow ? 0.85 : 1.18) * (1 + headToBody * 1.45);
      headGroupRef.current.scale.setScalar(headScale);
      headWireMat.opacity = headAlpha * 0.46;
      facePointsMat.opacity = headAlpha * 0.96;
      faceRingMat.opacity = headAlpha * 0.42;
    }

    if (bodyGroupRef.current) {
      bodyGroupRef.current.visible = bodyAlpha > 0.01;
      bodyGroupRef.current.rotation.y =
        -0.28 + Math.sin(t * 0.55) * 0.35 + scrollRef.current.pointerX * 0.22;
      const bodyScale = (isNarrow ? 0.72 : 1.0) * (0.76 + headToBody * 0.28);
      bodyGroupRef.current.scale.setScalar(bodyScale);
      bodyLinesMat.opacity = bodyAlpha * 0.92;
      bodyJointMat.opacity = bodyAlpha * 0.95;
      bodyHeadMat.opacity = bodyAlpha * 0.65;
    }
  });

  const bodyJointInstRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const inst = bodyJointInstRef.current;
    if (!inst) return;
    const mat4 = new THREE.Matrix4();
    BODY_JOINTS.forEach(([x, y, z], idx) => {
      mat4.makeTranslation(x, y, z);
      inst.setMatrixAt(idx, mat4);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  return (
    <group ref={rootRef} name="face_body_tracking" visible={false}>
      <group ref={headGroupRef}>
        <mesh geometry={headGeo} material={headWireMat} />
        <points geometry={facePointsGeo} material={facePointsMat} />
        <mesh
          geometry={faceRingGeo}
          material={faceRingMat}
          rotation={[Math.PI * 0.48, 0, 0]}
          position={[0, 0.05, 0]}
        />
      </group>

      <group ref={bodyGroupRef}>
        <lineSegments geometry={bodyLinesGeo} material={bodyLinesMat} />
        <instancedMesh
          ref={bodyJointInstRef}
          args={[bodyJointGeo, bodyJointMat, BODY_JOINTS.length]}
        />
        <mesh position={[0, 1.55, 0]} geometry={bodyHeadGeo} material={bodyHeadMat} />
      </group>
    </group>
  );
}
