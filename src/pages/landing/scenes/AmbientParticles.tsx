import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ScrollState } from '../types';

interface AmbientParticlesProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly count: number;
}

export function AmbientParticles({ scrollRef, count }: AmbientParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const cCyan = new THREE.Color('#22D3EE');
    const cViolet = new THREE.Color('#8B5CF6');
    const cIce = new THREE.Color('#E2E8F0');
    const scratch = new THREE.Color();

    for (let i = 0; i < count; i++) {
      // Deterministic pseudo-random distribution for consistent visuals
      const r1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const r2 = Math.sin(i * 78.233 + 1.9123) * 43758.5453;
      const r3 = Math.sin(i * 39.425 + 9.2173) * 43758.5453;
      const u = r1 - Math.floor(r1);
      const v = r2 - Math.floor(r2);
      const w = r3 - Math.floor(r3);

      const radius = 5 + u * 22;
      const theta = v * Math.PI * 2;
      const y = (w - 0.5) * 18;

      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * radius - 4;

      const mixPick = i % 3;
      if (mixPick === 0) scratch.copy(cCyan);
      else if (mixPick === 1) scratch.copy(cViolet);
      else scratch.copy(cIce);

      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    return { geometry: geo, material: mat };
  }, [count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state, rawDelta) => {
    const pts = pointsRef.current;
    if (!pts) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;
    pts.rotation.y = THREE.MathUtils.damp(pts.rotation.y, t * 0.025 + p * 1.1, 3.0, delta);
    pts.rotation.x = THREE.MathUtils.damp(pts.rotation.x, (p - 0.5) * 0.25, 2.5, delta);
    pts.position.z = THREE.MathUtils.damp(pts.position.z, p * 4.5, 2.0, delta);
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} />;
}
