import { Canvas, useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AirHeadPose, AirSpaceLifecycleState } from '../../../airspace';
import { probeWebGLCapabilities } from '../../../graphics';

interface SpatialSceneProps {
  readonly targetYaw: number;
  readonly targetPitch: number;
  readonly active: boolean;
}

function SpatialHorizonScene({ targetYaw, targetPitch, active }: SpatialSceneProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const smoothed = useRef({ x: 0, y: 0 });

  const { outerRingGeo, innerRingGeo, matGold, matTerracotta, matSage } = useMemo(() => {
    const outer = new THREE.TorusGeometry(2.65, 0.012, 12, 96);
    const inner = new THREE.TorusGeometry(1.75, 0.009, 12, 80);
    const gold = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F1EDE4'),
      transparent: true,
      opacity: 0.12,
    });
    const terracotta = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#D8794D'),
      transparent: true,
      opacity: 0.24,
    });
    const sage = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#8B927E'),
      transparent: true,
      opacity: 0.14,
    });
    return {
      outerRingGeo: outer,
      innerRingGeo: inner,
      matGold: gold,
      matTerracotta: terracotta,
      matSage: sage,
    };
  }, []);

  useEffect(() => {
    return () => {
      outerRingGeo.dispose();
      innerRingGeo.dispose();
      matGold.dispose();
      matTerracotta.dispose();
      matSage.dispose();
    };
  }, [outerRingGeo, innerRingGeo, matGold, matTerracotta, matSage]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    if (!grp) return;
    const clampedDelta = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-5 * clampedDelta);
    const goalY = active ? targetYaw * 0.24 : Math.sin(performance.now() * 0.00025) * 0.08;
    const goalX = active ? targetPitch * 0.18 : 0.04;

    smoothed.current.x += (goalX - smoothed.current.x) * alpha;
    smoothed.current.y += (goalY - smoothed.current.y) * alpha;

    grp.rotation.y = smoothed.current.y;
    grp.rotation.x = smoothed.current.x;
    grp.rotation.z += clampedDelta * (active ? 0.04 : 0.02);
  });

  return (
    <group ref={groupRef}>
      <mesh geometry={outerRingGeo} material={matSage} />
      <mesh geometry={innerRingGeo} material={matTerracotta} rotation={[Math.PI * 0.14, 0, 0]} />
      <mesh
        geometry={innerRingGeo}
        material={matGold}
        scale={[1.25, 1.25, 1]}
        rotation={[-Math.PI * 0.1, Math.PI * 0.18, 0]}
      />
    </group>
  );
}

interface AirSpaceSpatialBackdropProps {
  readonly headPose: AirHeadPose;
  readonly lifecycle: AirSpaceLifecycleState;
}

function AirSpaceSpatialBackdropInner({ headPose, lifecycle }: AirSpaceSpatialBackdropProps) {
  const [capabilities] = useState(() => probeWebGLCapabilities());
  const [contextLost, setContextLost] = useState(false);

  if (!capabilities.supported || contextLost || capabilities.isSoftwareRenderer) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 playcam-ambient-field"
      />
    );
  }

  const isTrackingActive =
    headPose.available && (lifecycle === 'active' || lifecycle === 'calibrating');

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 opacity-75">
      <Canvas
        dpr={[1, Math.min(capabilities.recommendedPixelRatio, 1.25)]}
        camera={{ fov: 44, near: 0.1, far: 40, position: [0, 0, 6.2] }}
        gl={{
          antialias: capabilities.antialias,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault();
              setContextLost(true);
            },
            false,
          );
        }}
      >
        <SpatialHorizonScene
          targetYaw={headPose.normalizedX}
          targetPitch={headPose.normalizedY}
          active={isTrackingActive}
        />
      </Canvas>
    </div>
  );
}

export const AirSpaceSpatialBackdrop = memo(AirSpaceSpatialBackdropInner);
