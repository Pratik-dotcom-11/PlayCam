import { Canvas, useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { AirHeadPose, AirSpaceLifecycleState } from '../../../airspace';
import { probeWebGLCapabilities } from '../../../graphics';

interface SpatialSceneProps {
  readonly targetYawRef: React.RefObject<number>;
  readonly targetPitchRef: React.RefObject<number>;
  readonly active: boolean;
  readonly reducedMotion: boolean;
}

function SpatialHorizonScene({
  targetYawRef,
  targetPitchRef,
  active,
  reducedMotion,
}: SpatialSceneProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const smoothed = useRef({ x: 0, y: 0 });

  const { outerRingGeo, innerRingGeo, matGold, matTerracotta, matSage } = useMemo(() => {
    const outer = new THREE.TorusGeometry(2.65, 0.011, 10, 88);
    const inner = new THREE.TorusGeometry(1.75, 0.009, 10, 72);
    const gold = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F1EDE4'),
      transparent: true,
      opacity: 0.1,
    });
    const terracotta = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#D8794D'),
      transparent: true,
      opacity: 0.2,
    });
    const sage = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#8B927E'),
      transparent: true,
      opacity: 0.12,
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
    if (reducedMotion) {
      grp.rotation.set(0.04, 0, 0);
      return;
    }
    const clampedDelta = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-4.8 * clampedDelta);
    const goalY = active ? targetYawRef.current * 0.22 : Math.sin(performance.now() * 0.00024) * 0.07;
    const goalX = active ? targetPitchRef.current * 0.16 : 0.04;

    smoothed.current.x += (goalX - smoothed.current.x) * alpha;
    smoothed.current.y += (goalY - smoothed.current.y) * alpha;

    grp.rotation.y = smoothed.current.y;
    grp.rotation.x = smoothed.current.x;
    grp.rotation.z += clampedDelta * (active ? 0.032 : 0.014);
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
  readonly reducedMotion?: boolean;
  readonly suppressed?: boolean;
}

function AirSpaceSpatialBackdropInner({
  headPose,
  lifecycle,
  reducedMotion = false,
  suppressed = false,
}: AirSpaceSpatialBackdropProps) {
  const [capabilities] = useState(() => probeWebGLCapabilities());
  const [contextLost, setContextLost] = useState(false);
  const yawRef = useRef(headPose.normalizedX);
  const pitchRef = useRef(headPose.normalizedY);
  yawRef.current = headPose.normalizedX;
  pitchRef.current = headPose.normalizedY;
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  // Avoid competing dual WebGL contexts when Creative Canvas 3D is active or motion is reduced
  if (
    suppressed ||
    reducedMotion ||
    !capabilities.supported ||
    contextLost ||
    capabilities.isSoftwareRenderer
  ) {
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
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 opacity-70">
      <Canvas
        dpr={[1, Math.min(capabilities.recommendedPixelRatio, 1.25)]}
        camera={{ fov: 44, near: 0.1, far: 40, position: [0, 0, 6.2] }}
        gl={{
          antialias: capabilities.antialias,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onCreated={({ gl }) => {
          const onLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
          };
          gl.domElement.addEventListener('webglcontextlost', onLost, false);
          cleanupRef.current?.();
          cleanupRef.current = () => {
            gl.domElement.removeEventListener('webglcontextlost', onLost, false);
          };
        }}
      >
        <SpatialHorizonScene
          targetYawRef={yawRef}
          targetPitchRef={pitchRef}
          active={isTrackingActive}
          reducedMotion={reducedMotion}
        />
      </Canvas>
    </div>
  );
}

export const AirSpaceSpatialBackdrop = memo(AirSpaceSpatialBackdropInner);
