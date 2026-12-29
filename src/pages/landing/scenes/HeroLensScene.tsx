import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { disposeObject3D } from '../../../graphics';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';

interface HeroLensSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly transmissionEnabled: boolean;
  readonly orbitCount: number;
}

const IRIS_BLADE_COUNT = 8;
const GRIP_TICK_COUNT = 24;

const _tickMat4 = new THREE.Matrix4();
const _tickPos = new THREE.Vector3();
const _tickQuat = new THREE.Quaternion();
const _tickScale = new THREE.Vector3(1, 1, 1);
const _zAxis = new THREE.Vector3(0, 0, 1);

export function HeroLensScene({
  scrollRef,
  transmissionEnabled,
  orbitCount,
}: HeroLensSceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const frontGlassRef = useRef<THREE.Mesh>(null);
  const outerBarrelRef = useRef<THREE.Mesh>(null);
  const gripRingRef = useRef<THREE.InstancedMesh>(null);
  const irisGroupRef = useRef<THREE.Group>(null);
  const midLensRef = useRef<THREE.Mesh>(null);
  const rearLensRef = useRef<THREE.Mesh>(null);
  const coreRingRef = useRef<THREE.Mesh>(null);
  const innerPulseRef = useRef<THREE.Mesh>(null);
  const rearBarrelRef = useRef<THREE.Mesh>(null);
  const orbitRef = useRef<THREE.Points>(null);

  const materials = useMemo(() => {
    const titanium = new THREE.MeshStandardMaterial({
      color: '#171C28',
      metalness: 0.92,
      roughness: 0.24,
      envMapIntensity: 1.35,
    });

    const brushedAlloy = new THREE.MeshStandardMaterial({
      color: '#2A3347',
      metalness: 0.95,
      roughness: 0.16,
      envMapIntensity: 1.65,
    });

    const irisBlade = new THREE.MeshStandardMaterial({
      color: '#111520',
      metalness: 0.85,
      roughness: 0.34,
      side: THREE.DoubleSide,
    });

    // Single-pass physical optical glass: delivers crisp sapphire reflections &
    // iridescence without triggering 3 expensive full-scene transmission passes per frame.
    const opticalGlass = new THREE.MeshPhysicalMaterial({
      color: '#9EE6FF',
      metalness: 0.08,
      roughness: 0.04,
      transparent: true,
      opacity: transmissionEnabled ? 0.34 : 0.28,
      ior: 1.68,
      reflectivity: 1.0,
      iridescence: 0.65,
      iridescenceIOR: 1.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.1,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const cyanEmissive = new THREE.MeshStandardMaterial({
      color: '#22D3EE',
      emissive: '#22D3EE',
      emissiveIntensity: 1.55,
      roughness: 0.2,
      metalness: 0.2,
      toneMapped: false,
    });

    const violetEmissive = new THREE.MeshStandardMaterial({
      color: '#8B5CF6',
      emissive: '#8B5CF6',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.2,
      toneMapped: false,
    });

    const pulseCore = new THREE.MeshBasicMaterial({
      color: '#67E8F9',
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return {
      titanium,
      brushedAlloy,
      irisBlade,
      opticalGlass,
      cyanEmissive,
      violetEmissive,
      pulseCore,
    };
  }, [transmissionEnabled]);

  const geometries = useMemo(() => {
    const outerBarrel = new THREE.CylinderGeometry(1.78, 1.84, 1.35, 48, 1, true);
    outerBarrel.rotateX(Math.PI / 2);

    const rearBarrel = new THREE.CylinderGeometry(1.62, 1.48, 0.9, 48, 1, true);
    rearBarrel.rotateX(Math.PI / 2);

    const bezelRing = new THREE.TorusGeometry(1.72, 0.095, 18, 72);
    const cyanRing = new THREE.TorusGeometry(1.56, 0.028, 14, 72);
    const violetRing = new THREE.TorusGeometry(1.18, 0.024, 14, 64);
    const gripTick = new THREE.BoxGeometry(0.06, 0.14, 0.56);

    const frontGlass = new THREE.SphereGeometry(1.42, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.42);
    frontGlass.rotateX(Math.PI / 2);

    const midGlass = new THREE.CylinderGeometry(1.12, 1.12, 0.14, 36);
    midGlass.rotateX(Math.PI / 2);

    const rearGlass = new THREE.CylinderGeometry(0.92, 0.92, 0.16, 36);
    rearGlass.rotateX(Math.PI / 2);

    const pulseGeo = new THREE.SphereGeometry(0.28, 18, 16);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, 0);
    bladeShape.lineTo(0.88, 0.14);
    bladeShape.lineTo(0.76, 0.58);
    bladeShape.lineTo(0.18, 0.34);
    bladeShape.closePath();
    const bladeGeo = new THREE.ShapeGeometry(bladeShape);

    const orbitGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(orbitCount * 3);
    const colors = new Float32Array(orbitCount * 3);
    const c1 = new THREE.Color('#22D3EE');
    const c2 = new THREE.Color('#8B5CF6');
    const scratch = new THREE.Color();

    for (let i = 0; i < orbitCount; i++) {
      const angle = (i / orbitCount) * Math.PI * 2;
      const radius = 2.15 + Math.sin(i * 7.3) * 0.55;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.sin(angle) * radius;
      positions[i * 3 + 2] = Math.cos(i * 3.17) * 0.95;

      scratch.lerpColors(c1, c2, (Math.sin(i * 2.1) + 1) * 0.5);
      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;
    }

    orbitGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    orbitGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const orbitMat = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      outerBarrel,
      rearBarrel,
      bezelRing,
      cyanRing,
      violetRing,
      gripTick,
      frontGlass,
      midGlass,
      rearGlass,
      pulseGeo,
      bladeGeo,
      orbitGeo,
      orbitMat,
    };
  }, [orbitCount]);

  // Populate single instanced mesh for all 24 knurled grip ticks (1 draw call instead of 24)
  useEffect(() => {
    const inst = gripRingRef.current;
    if (!inst) return;
    for (let idx = 0; idx < GRIP_TICK_COUNT; idx++) {
      const angle = (idx / GRIP_TICK_COUNT) * Math.PI * 2;
      _tickPos.set(Math.cos(angle) * 1.84, Math.sin(angle) * 1.84, 0);
      _tickQuat.setFromAxisAngle(_zAxis, angle);
      _tickMat4.compose(_tickPos, _tickQuat, _tickScale);
      inst.setMatrixAt(idx, _tickMat4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    return () => {
      if (root) disposeObject3D(root);
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(geometries).forEach((g) => {
        if ('dispose' in g && typeof g.dispose === 'function') {
          g.dispose();
        }
      });
    };
  }, [materials, geometries]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const fadeOut = 1 - smoothRange(p, 0.145, 0.21);
    const explode = smoothRange(p, 0.02, 0.16);
    const pushForward = smoothRange(p, 0.0, 0.19);

    root.visible = fadeOut > 0.01;
    if (!root.visible) return;

    const isNarrow = state.viewport.width < 6.5;
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(1.65, 0.0, explode);
    const targetY = isNarrow ? 0.55 : THREE.MathUtils.lerp(0.05, 0.0, explode);
    const targetZ = THREE.MathUtils.lerp(-0.4, 2.75, pushForward);

    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 4.5, delta);
    root.position.y = THREE.MathUtils.damp(
      root.position.y,
      targetY + Math.sin(t * 0.65) * 0.08,
      4.5,
      delta,
    );
    root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 4.2, delta);

    const targetScale = (isNarrow ? 0.72 : 1.0) * (1 + explode * 0.35) * (0.7 + fadeOut * 0.3);
    root.scale.setScalar(THREE.MathUtils.damp(root.scale.x, targetScale, 4.5, delta));

    const pointerTiltX = scrollRef.current.pointerY * 0.16;
    const pointerTiltY = scrollRef.current.pointerX * 0.22;
    root.rotation.y = THREE.MathUtils.damp(
      root.rotation.y,
      -0.38 + Math.sin(t * 0.35) * 0.14 + explode * 0.45 + pointerTiltY,
      3.5,
      delta,
    );
    root.rotation.x = THREE.MathUtils.damp(
      root.rotation.x,
      0.14 + Math.cos(t * 0.28) * 0.06 - explode * 0.18 + pointerTiltX,
      3.5,
      delta,
    );

    if (frontGlassRef.current) {
      frontGlassRef.current.position.z = THREE.MathUtils.damp(
        frontGlassRef.current.position.z,
        -0.42 + explode * 1.45,
        5.5,
        delta,
      );
    }
    if (outerBarrelRef.current) {
      outerBarrelRef.current.position.z = THREE.MathUtils.damp(
        outerBarrelRef.current.position.z,
        0.15 + explode * 0.3,
        5.5,
        delta,
      );
    }
    if (gripRingRef.current) {
      gripRingRef.current.rotation.z = t * 0.14 + explode * 0.9;
      gripRingRef.current.position.z = THREE.MathUtils.damp(
        gripRingRef.current.position.z,
        0.15 + explode * 0.38,
        5.5,
        delta,
      );
    }
    if (irisGroupRef.current) {
      irisGroupRef.current.position.z = THREE.MathUtils.damp(
        irisGroupRef.current.position.z,
        0.02 - explode * 0.12,
        5.5,
        delta,
      );
      irisGroupRef.current.rotation.z = -t * 0.22 + explode * 1.2;
      const irisScale = 0.95 + Math.sin(t * 1.1) * 0.04 + explode * 0.16;
      irisGroupRef.current.scale.setScalar(irisScale);
    }
    if (midLensRef.current) {
      midLensRef.current.position.z = THREE.MathUtils.damp(
        midLensRef.current.position.z,
        -0.24 - explode * 0.65,
        5.5,
        delta,
      );
    }
    if (coreRingRef.current) {
      coreRingRef.current.position.z = THREE.MathUtils.damp(
        coreRingRef.current.position.z,
        -0.08 - explode * 0.35,
        5.5,
        delta,
      );
    }
    if (rearLensRef.current) {
      rearLensRef.current.position.z = THREE.MathUtils.damp(
        rearLensRef.current.position.z,
        -0.65 - explode * 1.18,
        5.5,
        delta,
      );
    }
    if (rearBarrelRef.current) {
      rearBarrelRef.current.position.z = THREE.MathUtils.damp(
        rearBarrelRef.current.position.z,
        -0.85 - explode * 1.55,
        5.5,
        delta,
      );
    }

    if (innerPulseRef.current) {
      innerPulseRef.current.position.z = Math.sin(t * 1.7) * (0.95 + explode * 0.8);
      const pulseScale = 0.72 + (Math.cos(t * 2.4) + 1) * 0.28 + explode * 0.4;
      innerPulseRef.current.scale.setScalar(pulseScale);
    }

    if (orbitRef.current) {
      orbitRef.current.rotation.z = t * 0.18 + explode * 0.75;
      orbitRef.current.rotation.x = Math.sin(t * 0.22) * 0.12;
      geometries.orbitMat.opacity = 0.75 * fadeOut;
    }

    materials.cyanEmissive.emissiveIntensity = (1.35 + Math.sin(t * 1.8) * 0.25) * fadeOut;
    materials.violetEmissive.emissiveIntensity = (1.2 + Math.cos(t * 1.4) * 0.25) * fadeOut;
    materials.pulseCore.opacity = 0.6 * fadeOut;
    materials.opticalGlass.opacity = (transmissionEnabled ? 0.34 : 0.28) * fadeOut;
  });

  return (
    <group ref={rootRef} name="hero_optical_lens">
      <mesh ref={outerBarrelRef} geometry={geometries.outerBarrel} material={materials.titanium} />

      <mesh position={[0, 0, 0.82]} geometry={geometries.bezelRing} material={materials.brushedAlloy} />
      <mesh position={[0, 0, 0.86]} geometry={geometries.cyanRing} material={materials.cyanEmissive} />

      <instancedMesh
        ref={gripRingRef}
        args={[geometries.gripTick, materials.brushedAlloy, GRIP_TICK_COUNT]}
      />

      <mesh ref={rearBarrelRef} geometry={geometries.rearBarrel} material={materials.titanium} />
      <mesh ref={coreRingRef} geometry={geometries.violetRing} material={materials.violetEmissive} />

      <group ref={irisGroupRef}>
        {Array.from({ length: IRIS_BLADE_COUNT }, (_, idx) => {
          const angle = (idx / IRIS_BLADE_COUNT) * Math.PI * 2;
          return (
            <group key={idx} rotation={[0, 0, angle]}>
              <mesh
                position={[0.42, -0.1, 0]}
                rotation={[0, 0, 0.42]}
                geometry={geometries.bladeGeo}
                material={materials.irisBlade}
              />
            </group>
          );
        })}
      </group>

      <mesh
        ref={rearLensRef}
        geometry={geometries.rearGlass}
        material={materials.opticalGlass}
        renderOrder={1}
      />
      <mesh
        ref={midLensRef}
        geometry={geometries.midGlass}
        material={materials.opticalGlass}
        renderOrder={2}
      />
      <mesh
        ref={frontGlassRef}
        geometry={geometries.frontGlass}
        material={materials.opticalGlass}
        renderOrder={3}
      />

      <mesh ref={innerPulseRef} geometry={geometries.pulseGeo} material={materials.pulseCore} />
      <points ref={orbitRef} geometry={geometries.orbitGeo} material={geometries.orbitMat} />
    </group>
  );
}
