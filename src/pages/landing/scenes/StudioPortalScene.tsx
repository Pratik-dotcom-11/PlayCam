import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';

interface StudioPortalSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const RING_COUNT = 5;

export function StudioPortalScene({ scrollRef }: StudioPortalSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const ringsRef = useRef<Array<THREE.Mesh | null>>([]);
  const particlesRef = useRef<THREE.Points>(null);

  const ringGeometries = useMemo(
    () =>
      Array.from({ length: RING_COUNT }, (_, i) => {
        const radius = 1.15 + i * 0.42;
        const tube = 0.022 + (RING_COUNT - i) * 0.006;
        return new THREE.TorusGeometry(radius, tube, 18, 96);
      }),
    [],
  );

  const ringMaterials = useMemo(
    () =>
      Array.from({ length: RING_COUNT }, (_, i) => {
        const isCyan = i % 2 === 0;
        return new THREE.MeshStandardMaterial({
          color: isCyan ? '#22D3EE' : '#8B5CF6',
          emissive: isCyan ? '#22D3EE' : '#8B5CF6',
          emissiveIntensity: 1.5,
          metalness: 0.5,
          roughness: 0.2,
          transparent: true,
          opacity: 0,
          toneMapped: false,
        });
      }),
    [],
  );

  const coreGeo = useMemo(() => new THREE.CircleGeometry(1.12, 64), []);
  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#0C1C2E',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      }),
    [],
  );

  const swarmGeo = useMemo(() => {
    const count = 320;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = 1.2 + ((i * 19) % 17) * 0.22;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = Math.sin(a) * r;
      positions[i * 3 + 2] = Math.sin(i * 2.3) * 0.8;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  const swarmMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#67E8F9',
        size: 0.055,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      ringGeometries.forEach((g) => g.dispose());
      ringMaterials.forEach((m) => m.dispose());
      coreGeo.dispose();
      coreMat.dispose();
      swarmGeo.dispose();
      swarmMat.dispose();
    };
  }, [ringGeometries, ringMaterials, coreGeo, coreMat, swarmGeo, swarmMat]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.85, 0.92);
    const expand = smoothRange(p, 0.91, 1.0);
    root.visible = enter > 0.01;
    if (!root.visible) return;

    const scale = 0.55 + enter * 0.72 + expand * 1.65;
    root.scale.setScalar(THREE.MathUtils.damp(root.scale.x, scale, 3.2, delta));
    root.position.z = THREE.MathUtils.damp(root.position.z, -1.6 + expand * 3.8, 2.8, delta);

    ringsRef.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const dir = idx % 2 === 0 ? 1 : -1;
      mesh.rotation.z = t * (0.22 + idx * 0.06) * dir + expand * 1.4 * dir;
      mesh.rotation.x = Math.sin(t * 0.4 + idx) * (0.14 * (1 - expand));
      mesh.position.z = -idx * 0.28 + expand * idx * 0.14;
      ringMaterials[idx].opacity = enter * (0.88 - idx * 0.1);
      ringMaterials[idx].emissiveIntensity = 1.4 + expand * 1.1;
    });

    coreMat.opacity = enter * 0.55 * (1 - expand * 0.45);

    if (particlesRef.current) {
      particlesRef.current.rotation.z = -t * 0.35;
      particlesRef.current.scale.setScalar(1.3 - enter * 0.3 + expand * 0.65);
      swarmMat.opacity = enter * 0.82;
    }
  });

  return (
    <group ref={rootRef} name="studio_reveal_portal" visible={false}>
      <mesh geometry={coreGeo} material={coreMat} position={[0, 0, -0.4]} />
      {ringGeometries.map((geo, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            ringsRef.current[idx] = el;
          }}
          geometry={geo}
          material={ringMaterials[idx]}
        />
      ))}
      <points ref={particlesRef} geometry={swarmGeo} material={swarmMat} />
    </group>
  );
}
