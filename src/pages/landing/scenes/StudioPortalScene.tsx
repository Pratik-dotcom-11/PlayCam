import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  createPortalAttractionParticlesMaterial,
  createPortalChassisGeometry,
  createPortalCoreDistortionMaterial,
  createPortalDialTexture,
  createPortalVaneGeometry,
  createPortalVolumetricMaterial,
} from './portalAssets';

interface StudioPortalSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const VANE_COUNT = 24;
const LUG_COUNT = 16;
const PARTICLE_COUNT = 560;

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler();

function seededRand(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function StudioPortalScene({ scrollRef }: StudioPortalSceneProps) {
  const { gl } = useThree();

  const rootRef = useRef<THREE.Group>(null);
  const vanesMeshRef = useRef<THREE.InstancedMesh>(null);
  const lugsMeshRef = useRef<THREE.InstancedMesh>(null);
  const chassisRef = useRef<THREE.Mesh>(null);
  const dialRingRef = useRef<THREE.Mesh>(null);
  const innerRingARef = useRef<THREE.Mesh>(null);
  const innerRingBRef = useRef<THREE.Mesh>(null);
  const innerRingCRef = useRef<THREE.Mesh>(null);
  const innerRingDRef = useRef<THREE.Mesh>(null);

  const dialTexture = useMemo(() => {
    const tex = createPortalDialTexture();
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return tex;
  }, [gl]);

  const geometries = useMemo(() => {
    const chassis = createPortalChassisGeometry();
    const vane = createPortalVaneGeometry();
    const dialPlane = new THREE.RingGeometry(1.75, 2.52, 96);
    const outerCopperTrim = new THREE.TorusGeometry(2.74, 0.032, 16, 108);
    const lugBlock = new THREE.BoxGeometry(0.16, 0.08, 0.44);

    const energyRingA = new THREE.TorusGeometry(2.26, 0.028, 16, 108);
    const energyRingB = new THREE.TorusGeometry(1.94, 0.024, 16, 96);
    const energyRingC = new THREE.TorusGeometry(1.58, 0.022, 14, 96);
    const energyRingD = new THREE.TorusGeometry(1.24, 0.018, 14, 84);

    // Depth-distorted horizon disc positioned inside the portal recess
    const coreDisc = new THREE.CircleGeometry(2.42, 56);

    // Layered volumetric light shafts (forward cone + deep inward tunnel)
    const frontShaft = new THREE.CylinderGeometry(2.15, 3.6, 4.4, 48, 1, true);
    frontShaft.rotateX(Math.PI / 2);

    const rearTunnel = new THREE.CylinderGeometry(1.15, 2.28, 3.8, 48, 1, true);
    rearTunnel.rotateX(Math.PI / 2);

    // GPU inward-attracting spiral particles
    const swarmGeo = new THREE.BufferGeometry();
    const basePos = new Float32Array(PARTICLE_COUNT * 3);
    const aAngle = new Float32Array(PARTICLE_COUNT);
    const aPhase = new Float32Array(PARTICLE_COUNT);
    const aSpeed = new Float32Array(PARTICLE_COUNT);
    const aZOffset = new Float32Array(PARTICLE_COUNT);
    const aColorMix = new Float32Array(PARTICLE_COUNT);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      aAngle[i] = seededRand(i + 1.1) * Math.PI * 2;
      aPhase[i] = seededRand(i + 73.7);
      aSpeed[i] = 0.08 + seededRand(i + 193.3) * 0.14;
      aZOffset[i] = (seededRand(i + 411.9) - 0.5) * 2.2;
      aColorMix[i] = seededRand(i + 701.5);
    }

    swarmGeo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
    swarmGeo.setAttribute('aAngle', new THREE.BufferAttribute(aAngle, 1));
    swarmGeo.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
    swarmGeo.setAttribute('aSpeed', new THREE.BufferAttribute(aSpeed, 1));
    swarmGeo.setAttribute('aZOffset', new THREE.BufferAttribute(aZOffset, 1));
    swarmGeo.setAttribute('aColorMix', new THREE.BufferAttribute(aColorMix, 1));

    return {
      chassis,
      vane,
      dialPlane,
      outerCopperTrim,
      lugBlock,
      energyRingA,
      energyRingB,
      energyRingC,
      energyRingD,
      coreDisc,
      frontShaft,
      rearTunnel,
      swarmGeo,
    };
  }, []);

  const materials = useMemo(() => {
    // Deep matte-satin bead-blasted obsidian-bronze chassis
    const chassisMat = new THREE.MeshStandardMaterial({
      color: '#1C1814',
      metalness: 0.9,
      roughness: 0.34,
      envMapIntensity: 1.95,
      transparent: true,
      opacity: 0,
    });

    // Brushed antique bronze flaring vanes
    const vaneMat = new THREE.MeshStandardMaterial({
      color: '#6B523F',
      metalness: 0.95,
      roughness: 0.22,
      envMapIntensity: 2.35,
      transparent: true,
      opacity: 0,
    });

    const dialMat = new THREE.MeshBasicMaterial({
      map: dialTexture,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Machined burnished copper bezel & inner energy rings
    const copperRingMat = new THREE.MeshStandardMaterial({
      color: '#D28252',
      emissive: '#A84E27',
      emissiveIntensity: 0.36,
      metalness: 0.92,
      roughness: 0.2,
      envMapIntensity: 2.45,
      transparent: true,
      opacity: 0,
    });

    // Warm brushed champagne-brass inner ring
    const champagneRingMat = new THREE.MeshStandardMaterial({
      color: '#E2CAA2',
      emissive: '#9B7042',
      emissiveIntensity: 0.26,
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 2.45,
      transparent: true,
      opacity: 0,
    });

    // High-contrast champagne-ivory brushed outer tunnel ring
    const ivoryRingMat = new THREE.MeshStandardMaterial({
      color: '#E6DAC6',
      metalness: 0.96,
      roughness: 0.14,
      envMapIntensity: 2.6,
      transparent: true,
      opacity: 0,
    });

    const coreMat = createPortalCoreDistortionMaterial();
    const shaftMat = createPortalVolumetricMaterial();
    const particleMat = createPortalAttractionParticlesMaterial();

    return {
      chassisMat,
      vaneMat,
      dialMat,
      copperRingMat,
      champagneRingMat,
      ivoryRingMat,
      coreMat,
      shaftMat,
      particleMat,
    };
  }, [dialTexture]);

  // Populate 16 radial architectural mounting lugs around the outer chassis (1 draw call)
  useEffect(() => {
    const inst = lugsMeshRef.current;
    if (!inst) return;
    for (let i = 0; i < LUG_COUNT; i++) {
      const a = (i / LUG_COUNT) * Math.PI * 2;
      _pos.set(Math.cos(a) * 2.86, Math.sin(a) * 2.86, 0);
      _euler.set(0, 0, a);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  useEffect(() => {
    return () => {
      dialTexture.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [dialTexture, geometries, materials]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    const vanesMesh = vanesMeshRef.current;
    if (!root || !vanesMesh) return;

    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.82, 0.905);
    const openProgress = smoothRange(p, 0.885, 0.995);
    root.visible = enter > 0.01;
    if (!root.visible) return;

    const isNarrow = state.viewport.width < 6.8;
    const baseScale = isNarrow ? 0.66 : 1.02;
    const scale = baseScale * (0.64 + enter * 0.36 + openProgress * 0.28);
    root.scale.setScalar(THREE.MathUtils.damp(root.scale.x, scale, 3.0, delta));

    // Portal glides cleanly toward viewer framing the center viewport
    root.position.z = THREE.MathUtils.damp(root.position.z, -2.4 + openProgress * 1.45, 2.8, delta);
    root.rotation.y = THREE.MathUtils.damp(
      root.rotation.y,
      scrollRef.current.pointerX * 0.08 * (1 - openProgress * 0.55),
      2.6,
      delta,
    );
    root.rotation.x = THREE.MathUtils.damp(
      root.rotation.x,
      -scrollRef.current.pointerY * 0.06 * (1 - openProgress * 0.55),
      2.6,
      delta,
    );

    // 24 mechanical iris vanes flare outward & open like a monumental gateway
    const vaneTilt = THREE.MathUtils.lerp(0.68, 0.05, openProgress);
    const vaneRadius = THREE.MathUtils.lerp(2.06, 2.38, openProgress);
    for (let i = 0; i < VANE_COUNT; i++) {
      const a = (i / VANE_COUNT) * Math.PI * 2 + t * 0.06;
      _pos.set(Math.cos(a) * vaneRadius, Math.sin(a) * vaneRadius, 0.08);
      _euler.set(0, 0, a - Math.PI / 2 - vaneTilt);
      _quat.setFromEuler(_euler);
      _scale.set(1, 0.92 + openProgress * 0.14, 1);
      _mat4.compose(_pos, _quat, _scale);
      vanesMesh.setMatrixAt(i, _mat4);
    }
    vanesMesh.instanceMatrix.needsUpdate = true;

    if (chassisRef.current) {
      chassisRef.current.rotation.z = -t * 0.03;
    }

    if (dialRingRef.current) {
      dialRingRef.current.rotation.z = t * 0.14 + openProgress * 0.8;
      dialRingRef.current.position.z = 0.24 + openProgress * 0.16;
    }

    // Staggered counter-rotating energy & platinum tunnel rings
    if (innerRingARef.current) {
      innerRingARef.current.rotation.z = t * 0.2 + openProgress * 1.1;
      innerRingARef.current.position.z = 0.08 - openProgress * 0.1;
      innerRingARef.current.scale.setScalar(1.0 + openProgress * 0.12);
    }
    if (innerRingBRef.current) {
      innerRingBRef.current.rotation.z = -t * 0.26 - openProgress * 1.4;
      innerRingBRef.current.rotation.x = Math.sin(t * 0.45) * 0.08 * (1 - openProgress * 0.6);
      innerRingBRef.current.position.z = -0.45 - openProgress * 0.25;
      innerRingBRef.current.scale.setScalar(0.98 + openProgress * 0.16);
    }
    if (innerRingCRef.current) {
      innerRingCRef.current.rotation.z = t * 0.34 + openProgress * 1.65;
      innerRingCRef.current.rotation.y = Math.cos(t * 0.35) * 0.07 * (1 - openProgress * 0.6);
      innerRingCRef.current.position.z = -1.05 - openProgress * 0.35;
      innerRingCRef.current.scale.setScalar(0.96 + openProgress * 0.22);
    }
    if (innerRingDRef.current) {
      innerRingDRef.current.rotation.z = -t * 0.42 - openProgress * 1.9;
      innerRingDRef.current.position.z = -1.68 - openProgress * 0.45;
      innerRingDRef.current.scale.setScalar(0.94 + openProgress * 0.26);
    }

    // Material & shader choreography
    materials.chassisMat.opacity = enter;
    materials.vaneMat.opacity = enter * 0.98;
    materials.dialMat.opacity = enter * (0.46 + openProgress * 0.34);
    materials.ivoryRingMat.opacity = enter * 0.96;

    materials.copperRingMat.opacity = enter * (0.86 + openProgress * 0.14);
    materials.copperRingMat.emissiveIntensity = 0.28 + openProgress * 0.68;

    materials.champagneRingMat.opacity = enter * (0.84 + openProgress * 0.16);
    materials.champagneRingMat.emissiveIntensity = 0.2 + openProgress * 0.52;

    materials.coreMat.uniforms.uTime.value = t;
    materials.coreMat.uniforms.uOpacity.value = enter * 0.94;
    materials.coreMat.uniforms.uOpen.value = openProgress;

    materials.shaftMat.uniforms.uTime.value = t;
    materials.shaftMat.uniforms.uIntensity.value = enter * (0.42 + openProgress * 0.88);

    materials.particleMat.uniforms.uTime.value = t;
    materials.particleMat.uniforms.uOpacity.value = enter * 0.86;
    materials.particleMat.uniforms.uOpen.value = openProgress;
  });

  return (
    <group ref={rootRef} name="studio_reveal_portal" visible={false}>
      {/* Depth-distorted swirling optical core */}
      <mesh position={[0, 0, -0.45]} geometry={geometries.coreDisc} material={materials.coreMat} renderOrder={0} />

      {/* Deep receding & forward volumetric light tunnel shafts */}
      <mesh position={[0, 0, -1.9]} geometry={geometries.rearTunnel} material={materials.shaftMat} renderOrder={1} />
      <mesh position={[0, 0, 2.05]} geometry={geometries.frontShaft} material={materials.shaftMat} renderOrder={4} />

      {/* Outer machined architectural obsidian-bronze chassis + burnished copper bezel & lugs */}
      <mesh
        ref={chassisRef}
        geometry={geometries.chassis}
        material={materials.chassisMat}
        castShadow
        receiveShadow
        renderOrder={2}
      />
      <mesh
        position={[0, 0, 0.28]}
        geometry={geometries.outerCopperTrim}
        material={materials.copperRingMat}
        renderOrder={3}
      />
      <mesh
        position={[0, 0, -0.28]}
        geometry={geometries.outerCopperTrim}
        material={materials.ivoryRingMat}
        scale={0.96}
        renderOrder={2}
      />
      <instancedMesh
        ref={lugsMeshRef}
        args={[geometries.lugBlock, materials.vaneMat, LUG_COUNT]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={2}
      />

      {/* 24 instanced flaring antique bronze mechanical iris vanes */}
      <instancedMesh
        ref={vanesMeshRef}
        args={[geometries.vane, materials.vaneMat, VANE_COUNT]}
        frustumCulled={false}
        castShadow
        receiveShadow
        renderOrder={2}
      />

      {/* Precision radial engraved optical telemetry collar */}
      <mesh ref={dialRingRef} geometry={geometries.dialPlane} material={materials.dialMat} renderOrder={3} />

      {/* Staggered counter-rotating brushed ivory, burnished copper, and champagne tunnel rings */}
      <mesh ref={innerRingARef} geometry={geometries.energyRingA} material={materials.ivoryRingMat} renderOrder={3} />
      <mesh ref={innerRingBRef} geometry={geometries.energyRingB} material={materials.copperRingMat} renderOrder={3} />
      <mesh ref={innerRingCRef} geometry={geometries.energyRingC} material={materials.champagneRingMat} renderOrder={3} />
      <mesh ref={innerRingDRef} geometry={geometries.energyRingD} material={materials.copperRingMat} renderOrder={3} />

      {/* Continuous GPU inward particle attraction swarm */}
      <points geometry={geometries.swarmGeo} material={materials.particleMat} frustumCulled={false} renderOrder={5} />
    </group>
  );
}
