import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { disposeObject3D } from '../../../graphics';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import {
  createApertureBladeGeometry,
  createChromaticGlassShaderMaterial,
  createLensHoodGeometry,
  createMeniscusLensGeometry,
  createOpticalTextures,
  createRearMountGeometry,
  createSteppedBarrelGeometry,
  createVolumetricBeamMaterial,
} from './heroLensAssets';

interface HeroLensSceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly transmissionEnabled: boolean;
  readonly orbitCount: number;
}

const IRIS_BLADE_COUNT = 10;
const GRIP_RIB_COUNT = 72;
const SCREW_COUNT = 12;

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();

export function HeroLensScene({
  scrollRef,
  transmissionEnabled,
  orbitCount,
}: HeroLensSceneProps) {
  const { gl } = useThree();

  const rootRef = useRef<THREE.Group>(null);
  const hoodGroupRef = useRef<THREE.Group>(null);
  const gripGroupRef = useRef<THREE.Group>(null);
  const dialGroupRef = useRef<THREE.Group>(null);
  const frontGlassGroupRef = useRef<THREE.Group>(null);
  const innerBaffleGroupRef = useRef<THREE.Group>(null);
  const irisGroupRef = useRef<THREE.Group>(null);
  const midLensGroupRef = useRef<THREE.Group>(null);
  const rearLensGroupRef = useRef<THREE.Group>(null);
  const rearMountGroupRef = useRef<THREE.Group>(null);
  const chamberGroupRef = useRef<THREE.Group>(null);
  const chamberLightRef = useRef<THREE.PointLight>(null);
  const outerParticlesRef = useRef<THREE.Points>(null);
  const innerParticlesRef = useRef<THREE.Points>(null);

  const gripRibMeshRef = useRef<THREE.InstancedMesh>(null);
  const screwMeshRef = useRef<THREE.InstancedMesh>(null);
  const bladePivotRefs = useRef<Array<THREE.Mesh | null>>([]);

  const textures = useMemo(() => {
    const set = createOpticalTextures();
    const maxAniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    set.dialColor.anisotropy = maxAniso;
    set.frontCapEngraving.anisotropy = maxAniso;
    set.brushed.bumpMap.anisotropy = Math.min(4, maxAniso);
    set.sensorGrid.anisotropy = Math.min(4, maxAniso);
    return set;
  }, [gl]);

  const materials = useMemo(() => {
    // Dark bead-blasted / satin anodized titanium housing
    const anodizedDark = new THREE.MeshPhysicalMaterial({
      color: '#131720',
      metalness: 0.88,
      roughness: 0.34,
      bumpMap: textures.brushed.bumpMap,
      bumpScale: 0.006,
      roughnessMap: textures.brushed.roughnessMap,
      clearcoat: 0.18,
      clearcoatRoughness: 0.45,
      envMapIntensity: 1.45,
    });

    // Satin brushed gunmetal alloy for mid-rings & stepped bezels
    const brushedGunmetal = new THREE.MeshPhysicalMaterial({
      color: '#343D4F',
      metalness: 0.94,
      roughness: 0.22,
      bumpMap: textures.brushed.bumpMap,
      bumpScale: 0.009,
      roughnessMap: textures.brushed.roughnessMap,
      envMapIntensity: 1.9,
    });

    // High-contrast machined platinum/silver chamfer accents
    const satinPlatinum = new THREE.MeshPhysicalMaterial({
      color: '#A8B3C5',
      metalness: 0.98,
      roughness: 0.14,
      envMapIntensity: 2.35,
    });

    // Tactile diamond-knurled matte titanium focus ring
    const knurledMetal = new THREE.MeshStandardMaterial({
      color: '#1B212D',
      metalness: 0.82,
      roughness: 0.46,
      bumpMap: textures.knurlBump,
      bumpScale: 0.028,
      envMapIntensity: 1.35,
    });

    // Printed aperture & distance engraving barrel sleeve
    const dialSleeve = new THREE.MeshPhysicalMaterial({
      map: textures.dialColor,
      metalness: 0.65,
      roughness: 0.32,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
      envMapIntensity: 1.3,
    });

    // Front face etched optics nameplate ring
    const frontEngraving = new THREE.MeshStandardMaterial({
      map: textures.frontCapEngraving,
      transparent: true,
      opacity: 0.88,
      roughness: 0.38,
      metalness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Precision matte-black DLC-coated iris blades
    const irisBlade = new THREE.MeshPhysicalMaterial({
      color: '#12161F',
      metalness: 0.82,
      roughness: 0.32,
      clearcoat: 0.2,
      clearcoatRoughness: 0.5,
      envMapIntensity: 1.25,
    });

    // Matte light-trap baffle interior
    const baffleMatte = new THREE.MeshStandardMaterial({
      color: '#0A0D13',
      metalness: 0.35,
      roughness: 0.82,
      envMapIntensity: 0.45,
    });

    // Multi-coated sapphire optical glass (single-pass PBR with iridescence — zero lag)
    const frontOpticalGlass = new THREE.MeshPhysicalMaterial({
      color: '#D8EEFB',
      metalness: 0.05,
      roughness: 0.035,
      transparent: true,
      opacity: transmissionEnabled ? 0.32 : 0.26,
      ior: 1.72,
      reflectivity: 1.0,
      iridescence: 0.92,
      iridescenceIOR: 1.44,
      iridescenceThicknessRange: [180, 520],
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.5,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const innerOpticalGlass = new THREE.MeshPhysicalMaterial({
      color: '#C7E7FA',
      metalness: 0.06,
      roughness: 0.05,
      transparent: true,
      opacity: transmissionEnabled ? 0.26 : 0.22,
      ior: 1.64,
      iridescence: 0.78,
      iridescenceIOR: 1.38,
      iridescenceThicknessRange: [220, 480],
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.15,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Subtle thin-film Fresnel chromatic coating shell
    const chromaticCoat = createChromaticGlassShaderMaterial();

    // Soft volumetric light cone projecting from the opened inner chamber
    const volumetricBeam = createVolumetricBeamMaterial();

    // Restrained optical trim ring inside the aperture recess
    const opticalAccent = new THREE.MeshStandardMaterial({
      color: '#A5E3F5',
      emissive: '#67D3EE',
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.4,
    });

    // Illuminated silicon image sensor wafer at the heart of the lens
    const sensorCore = new THREE.MeshPhysicalMaterial({
      map: textures.sensorGrid,
      emissiveMap: textures.sensorGrid,
      emissive: '#8ED8F5',
      emissiveIntensity: 0.75,
      metalness: 0.78,
      roughness: 0.14,
      iridescence: 0.85,
      iridescenceIOR: 1.5,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 2.0,
    });

    // Warm/cool bokeh dust motes outside the lens
    const outerParticlesMat = new THREE.PointsMaterial({
      size: 0.11,
      map: textures.particleBokeh,
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    // Illuminated micro-motes inside the inner chamber
    const innerParticlesMat = new THREE.PointsMaterial({
      size: 0.085,
      map: textures.particleBokeh,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    return {
      anodizedDark,
      brushedGunmetal,
      satinPlatinum,
      knurledMetal,
      dialSleeve,
      frontEngraving,
      irisBlade,
      baffleMatte,
      frontOpticalGlass,
      innerOpticalGlass,
      chromaticCoat,
      volumetricBeam,
      opticalAccent,
      sensorCore,
      outerParticlesMat,
      innerParticlesMat,
    };
  }, [textures, transmissionEnabled]);

  const geometries = useMemo(() => {
    const lensHood = createLensHoodGeometry();
    const steppedBarrel = createSteppedBarrelGeometry();
    const rearMount = createRearMountGeometry();

    // Knurled focus grip cylinder band
    const gripBand = new THREE.CylinderGeometry(1.94, 1.94, 0.44, 72, 1, true);
    gripBand.rotateX(Math.PI / 2);

    // Individual machined grip rib for instanced focus ring (72 ribs = 1 draw call)
    const gripRib = new THREE.BoxGeometry(0.032, 0.044, 0.38);

    // Engraved aperture/focal scale cylinder sleeve
    const dialCylinder = new THREE.CylinderGeometry(1.912, 1.912, 0.3, 84, 1, true);
    dialCylinder.rotateX(Math.PI / 2);

    // Machined chamfered trim & retention rings
    const hoodRim = new THREE.TorusGeometry(2.02, 0.022, 16, 84);
    const platinumTrimFront = new THREE.TorusGeometry(1.88, 0.026, 16, 84);
    const platinumTrimMid = new THREE.TorusGeometry(1.76, 0.016, 14, 72);
    const innerTrimRing = new THREE.TorusGeometry(1.38, 0.018, 14, 72);
    const rearMountRing = new THREE.TorusGeometry(1.52, 0.03, 14, 64);

    // Front etched nameplate face disc (ring)
    const engravingRing = new THREE.RingGeometry(1.42, 1.84, 84);

    // Recessed stepped optical baffle ring
    const baffleRing = new THREE.TorusGeometry(1.48, 0.075, 16, 72);

    // Tiny hex socket screw head (12 instances = 1 draw call)
    const screwHead = new THREE.CylinderGeometry(0.028, 0.028, 0.035, 6);
    screwHead.rotateX(Math.PI / 2);

    // Optical glass elements with genuine meniscus/biconvex curvature
    const frontMeniscus = createMeniscusLensGeometry(1.42, 0.34, 0.14, 0.16);
    const midDoublet = createMeniscusLensGeometry(1.18, 0.16, -0.1, 0.14);
    const rearTriplet = createMeniscusLensGeometry(0.98, 0.12, -0.06, 0.14);

    // Subtle brass/gunmetal glass spacer rings
    const frontLensSeat = new THREE.TorusGeometry(1.42, 0.032, 14, 72);
    const midLensSeat = new THREE.TorusGeometry(1.19, 0.028, 14, 64);
    const rearLensSeat = new THREE.TorusGeometry(0.99, 0.028, 14, 64);

    // Beveled curved aperture iris blade (10 instances sharing 1 geometry)
    const apertureBlade = createApertureBladeGeometry();

    // Inner silicon sensor chamber backing & glass prism wafer
    const chamberWall = new THREE.CylinderGeometry(1.06, 0.92, 0.68, 48, 1, true);
    chamberWall.rotateX(Math.PI / 2);
    const sensorPlane = new THREE.CircleGeometry(0.88, 64);
    const sensorBezel = new THREE.TorusGeometry(0.88, 0.035, 14, 64);

    // Soft open volumetric light shaft cone projecting forward from inner chamber
    const lightCone = new THREE.CylinderGeometry(0.55, 1.82, 3.6, 48, 1, true);
    lightCone.rotateX(Math.PI / 2);

    // Outer optical dust & bokeh motes
    const outerGeo = new THREE.BufferGeometry();
    const oPos = new Float32Array(orbitCount * 3);
    const oCol = new Float32Array(orbitCount * 3);
    const cSilver = new THREE.Color('#DCEAF8');
    const cCyan = new THREE.Color('#7DD3FC');
    const cViolet = new THREE.Color('#A79AF5');
    const cWarm = new THREE.Color('#F5E6CC');
    const scratch = new THREE.Color();

    for (let i = 0; i < orbitCount; i++) {
      const rSeed1 = Math.sin(i * 12.9898 + 1.37) * 43758.5453;
      const rSeed2 = Math.sin(i * 78.233 + 5.19) * 43758.5453;
      const rSeed3 = Math.sin(i * 45.164 + 9.41) * 43758.5453;
      const u = rSeed1 - Math.floor(rSeed1);
      const v = rSeed2 - Math.floor(rSeed2);
      const w = rSeed3 - Math.floor(rSeed3);

      const angle = u * Math.PI * 2;
      const radius = 2.25 + v * 2.1;
      oPos[i * 3] = Math.cos(angle) * radius;
      oPos[i * 3 + 1] = Math.sin(angle) * radius * 0.85;
      oPos[i * 3 + 2] = (w - 0.5) * 3.4;

      const pick = i % 7;
      if (pick === 0 || pick === 1 || pick === 2) scratch.copy(cSilver);
      else if (pick === 3 || pick === 4) scratch.copy(cCyan);
      else if (pick === 5) scratch.copy(cViolet);
      else scratch.copy(cWarm);

      oCol[i * 3] = scratch.r;
      oCol[i * 3 + 1] = scratch.g;
      oCol[i * 3 + 2] = scratch.b;
    }
    outerGeo.setAttribute('position', new THREE.BufferAttribute(oPos, 3));
    outerGeo.setAttribute('color', new THREE.BufferAttribute(oCol, 3));

    // Inner illuminated chamber motes revealed when iris opens
    const innerCount = Math.max(36, Math.round(orbitCount * 0.45));
    const innerGeo = new THREE.BufferGeometry();
    const iPos = new Float32Array(innerCount * 3);
    const iCol = new Float32Array(innerCount * 3);
    for (let i = 0; i < innerCount; i++) {
      const s1 = Math.sin(i * 31.71 + 2.4) * 43758.5453;
      const s2 = Math.sin(i * 91.13 + 7.2) * 43758.5453;
      const s3 = Math.sin(i * 19.37 + 3.8) * 43758.5453;
      const u = s1 - Math.floor(s1);
      const v = s2 - Math.floor(s2);
      const w = s3 - Math.floor(s3);

      const angle = u * Math.PI * 2;
      const radius = 0.14 + Math.sqrt(v) * 0.78;
      iPos[i * 3] = Math.cos(angle) * radius;
      iPos[i * 3 + 1] = Math.sin(angle) * radius;
      iPos[i * 3 + 2] = -0.35 + w * 1.45;

      scratch.lerpColors(cSilver, i % 3 === 0 ? cViolet : cCyan, v * 0.75);
      iCol[i * 3] = scratch.r;
      iCol[i * 3 + 1] = scratch.g;
      iCol[i * 3 + 2] = scratch.b;
    }
    innerGeo.setAttribute('position', new THREE.BufferAttribute(iPos, 3));
    innerGeo.setAttribute('color', new THREE.BufferAttribute(iCol, 3));

    return {
      lensHood,
      steppedBarrel,
      rearMount,
      gripBand,
      gripRib,
      dialCylinder,
      hoodRim,
      platinumTrimFront,
      platinumTrimMid,
      innerTrimRing,
      rearMountRing,
      engravingRing,
      baffleRing,
      screwHead,
      frontMeniscus,
      midDoublet,
      rearTriplet,
      frontLensSeat,
      midLensSeat,
      rearLensSeat,
      apertureBlade,
      chamberWall,
      sensorPlane,
      sensorBezel,
      lightCone,
      outerGeo,
      innerGeo,
    };
  }, [orbitCount]);

  // Populate 72 machined grip ribs around the focus ring (1 draw call)
  useEffect(() => {
    const inst = gripRibMeshRef.current;
    if (!inst) return;
    for (let i = 0; i < GRIP_RIB_COUNT; i++) {
      const angle = (i / GRIP_RIB_COUNT) * Math.PI * 2;
      _pos.set(Math.cos(angle) * 1.945, Math.sin(angle) * 1.945, 0);
      _quat.setFromAxisAngle(_zAxis, angle);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  // Populate 12 recessed hex socket screws on the front bezel flange (1 draw call)
  useEffect(() => {
    const inst = screwMeshRef.current;
    if (!inst) return;
    for (let i = 0; i < SCREW_COUNT; i++) {
      const angle = (i / SCREW_COUNT) * Math.PI * 2;
      _pos.set(Math.cos(angle) * 1.62, Math.sin(angle) * 1.62, 0.255);
      _euler.set(0, 0, angle);
      _quat.setFromEuler(_euler);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
  }, []);

  // Cleanly dispose textures, materials, and geometries on unmount
  useEffect(() => {
    const root = rootRef.current;
    return () => {
      if (root) disposeObject3D(root);
      textures.all.forEach((t) => t.dispose());
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(geometries).forEach((g) => g.dispose());
    };
  }, [textures, materials, geometries]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;

    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    // Choreographed scroll timeline matching hero chapter range [0.0 .. 0.21]
    const approach = smoothRange(p, 0.0, 0.165);
    const openProgress = smoothRange(p, 0.015, 0.145);
    const fadeOut = 1 - smoothRange(p, 0.155, 0.215);

    root.visible = fadeOut > 0.008;
    if (!root.visible) return;

    const isNarrow = state.viewport.width < 6.8;
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(1.58, 0.0, openProgress);
    const targetY = isNarrow ? 0.85 : THREE.MathUtils.lerp(0.02, 0.0, openProgress);
    // Gradual cinematic push straight toward the viewer
    const targetZ = THREE.MathUtils.lerp(isNarrow ? -0.9 : -0.35, 3.05, approach);

    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.8, delta);
    root.position.y = THREE.MathUtils.damp(
      root.position.y,
      targetY + Math.sin(t * 0.55) * 0.06,
      3.8,
      delta,
    );
    root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 3.6, delta);

    const baseScale = isNarrow ? 0.66 : 0.96;
    const targetScale = baseScale * (1 + approach * 0.34) * (0.78 + fadeOut * 0.22);
    root.scale.setScalar(THREE.MathUtils.damp(root.scale.x, targetScale, 3.8, delta));

    // Slow cinematic 3/4 rotation turning head-on as the lens opens toward the viewer
    const pointerTiltY = scrollRef.current.pointerX * 0.18;
    const pointerTiltX = scrollRef.current.pointerY * 0.14;
    const baseYaw = THREE.MathUtils.lerp(-0.46, 0.0, openProgress);
    const basePitch = THREE.MathUtils.lerp(0.14, 0.0, openProgress);

    root.rotation.y = THREE.MathUtils.damp(
      root.rotation.y,
      baseYaw + Math.sin(t * 0.26) * 0.08 + pointerTiltY * (1 - openProgress * 0.45),
      3.2,
      delta,
    );
    root.rotation.x = THREE.MathUtils.damp(
      root.rotation.x,
      basePitch + Math.cos(t * 0.22) * 0.04 + pointerTiltX * (1 - openProgress * 0.45),
      3.2,
      delta,
    );
    root.rotation.z = THREE.MathUtils.damp(
      root.rotation.z,
      Math.sin(t * 0.18) * 0.025,
      3.0,
      delta,
    );

    // Telescope optical groups apart along Z while counter-rotating rings mechanically
    if (hoodGroupRef.current) {
      hoodGroupRef.current.position.z = THREE.MathUtils.damp(
        hoodGroupRef.current.position.z,
        0.58 + openProgress * 1.15,
        4.6,
        delta,
      );
      hoodGroupRef.current.rotation.z = t * 0.04 - openProgress * 0.48;
    }

    if (frontGlassGroupRef.current) {
      frontGlassGroupRef.current.position.z = THREE.MathUtils.damp(
        frontGlassGroupRef.current.position.z,
        0.34 + openProgress * 0.85,
        4.8,
        delta,
      );
      frontGlassGroupRef.current.rotation.z = -t * 0.03 + openProgress * 0.22;
    }

    if (gripGroupRef.current) {
      gripGroupRef.current.position.z = THREE.MathUtils.damp(
        gripGroupRef.current.position.z,
        0.04 + openProgress * 0.34,
        4.6,
        delta,
      );
      gripGroupRef.current.rotation.z = -t * 0.09 + openProgress * 1.05;
    }

    if (dialGroupRef.current) {
      dialGroupRef.current.position.z = THREE.MathUtils.damp(
        dialGroupRef.current.position.z,
        -0.36 + openProgress * 0.08,
        4.6,
        delta,
      );
      dialGroupRef.current.rotation.z = t * 0.05 - openProgress * 0.82;
    }

    if (innerBaffleGroupRef.current) {
      innerBaffleGroupRef.current.position.z = THREE.MathUtils.damp(
        innerBaffleGroupRef.current.position.z,
        0.18 + openProgress * 0.24,
        4.8,
        delta,
      );
      innerBaffleGroupRef.current.rotation.z = t * 0.07 + openProgress * 0.65;
    }

    // 10-blade hinged cinema iris genuinely dilating open as scroll progresses
    if (irisGroupRef.current) {
      irisGroupRef.current.position.z = THREE.MathUtils.damp(
        irisGroupRef.current.position.z,
        0.02 - openProgress * 0.12,
        4.8,
        delta,
      );
      irisGroupRef.current.rotation.z = -t * 0.08 + openProgress * 0.55;

      // Subtle breathing idle aperture around ~22% open, smoothly dilating to 100% open
      const idleBreath = Math.sin(t * 0.9) * 0.035;
      const openFactor = THREE.MathUtils.clamp(0.14 + idleBreath + openProgress * 0.86, 0, 1);
      const bladeAngle = THREE.MathUtils.lerp(-0.1, -0.82, openFactor);
      const pivots = bladePivotRefs.current;
      for (let i = 0; i < pivots.length; i++) {
        const blade = pivots[i];
        if (blade) {
          blade.rotation.z = THREE.MathUtils.damp(blade.rotation.z, bladeAngle, 6.2, delta);
        }
      }
    }

    if (midLensGroupRef.current) {
      midLensGroupRef.current.position.z = THREE.MathUtils.damp(
        midLensGroupRef.current.position.z,
        -0.28 - openProgress * 0.42,
        4.8,
        delta,
      );
    }

    if (rearLensGroupRef.current) {
      rearLensGroupRef.current.position.z = THREE.MathUtils.damp(
        rearLensGroupRef.current.position.z,
        -0.56 - openProgress * 0.82,
        4.8,
        delta,
      );
    }

    if (rearMountGroupRef.current) {
      rearMountGroupRef.current.position.z = THREE.MathUtils.damp(
        rearMountGroupRef.current.position.z,
        -0.84 - openProgress * 1.12,
        4.6,
        delta,
      );
      rearMountGroupRef.current.rotation.z = -openProgress * 0.35;
    }

    if (chamberGroupRef.current) {
      chamberGroupRef.current.position.z = THREE.MathUtils.damp(
        chamberGroupRef.current.position.z,
        -0.68 - openProgress * 0.34,
        4.5,
        delta,
      );
    }

    // Illuminated inner chamber ramps alive as the iris opens
    const innerReveal = (0.28 + openProgress * 0.95) * fadeOut;
    materials.sensorCore.emissiveIntensity = (0.52 + openProgress * 1.15) * fadeOut;
    materials.opticalAccent.emissiveIntensity = (0.28 + openProgress * 0.82) * fadeOut;

    if (chamberLightRef.current) {
      chamberLightRef.current.intensity = (1.6 + openProgress * 7.5) * fadeOut;
    }

    materials.chromaticCoat.uniforms.uTime.value = t;
    materials.chromaticCoat.uniforms.uOpen.value = openProgress;
    materials.chromaticCoat.uniforms.uOpacity.value = (0.3 + openProgress * 0.14) * fadeOut;

    materials.volumetricBeam.uniforms.uTime.value = t;
    materials.volumetricBeam.uniforms.uIntensity.value =
      smoothRange(openProgress, 0.12, 0.9) * fadeOut;

    materials.frontOpticalGlass.opacity = (transmissionEnabled ? 0.32 : 0.26) * fadeOut;
    materials.innerOpticalGlass.opacity = (transmissionEnabled ? 0.26 : 0.22) * fadeOut;
    materials.frontEngraving.opacity = 0.88 * fadeOut;

    if (outerParticlesRef.current) {
      outerParticlesRef.current.rotation.z = t * 0.045 + openProgress * 0.28;
      outerParticlesRef.current.rotation.y = Math.sin(t * 0.16) * 0.12;
      materials.outerParticlesMat.opacity = 0.54 * fadeOut;
    }

    if (innerParticlesRef.current) {
      innerParticlesRef.current.rotation.z = -t * 0.16 - openProgress * 0.7;
      innerParticlesRef.current.position.z = -0.35 + openProgress * 0.9;
      materials.innerParticlesMat.opacity = Math.min(0.85, innerReveal * 0.75);
    }
  });

  return (
    <group ref={rootRef} name="hero_cinema_lens">
      {/* Main machined stepped anodized barrel */}
      <mesh
        geometry={geometries.steppedBarrel}
        material={materials.anodizedDark}
        castShadow={false}
        receiveShadow={false}
      />

      {/* Ring 1: Flared chamfered cinema hood & front trim */}
      <group ref={hoodGroupRef} position={[0, 0, 0.58]}>
        <mesh geometry={geometries.lensHood} material={materials.anodizedDark} />
        <mesh position={[0, 0, 0.4]} geometry={geometries.hoodRim} material={materials.brushedGunmetal} />
        <mesh position={[0, 0, -0.33]} geometry={geometries.platinumTrimFront} material={materials.satinPlatinum} />
      </group>

      {/* Ring 2: Tactile diamond-knurled focus ring + 72 instanced machined grip ribs */}
      <group ref={gripGroupRef} position={[0, 0, 0.04]}>
        <mesh geometry={geometries.gripBand} material={materials.knurledMetal} />
        <instancedMesh
          ref={gripRibMeshRef}
          args={[geometries.gripRib, materials.brushedGunmetal, GRIP_RIB_COUNT]}
        />
        <mesh position={[0, 0, 0.23]} geometry={geometries.platinumTrimFront} material={materials.satinPlatinum} />
        <mesh position={[0, 0, -0.23]} geometry={geometries.platinumTrimMid} material={materials.brushedGunmetal} />
      </group>

      {/* Ring 3: Engraved aperture & focal scale sleeve */}
      <group ref={dialGroupRef} position={[0, 0, -0.36]}>
        <mesh geometry={geometries.dialCylinder} material={materials.dialSleeve} />
        <mesh position={[0, 0, 0.16]} geometry={geometries.platinumTrimFront} material={materials.satinPlatinum} />
      </group>

      {/* Ring 4: Front bezel engraving, baffle collar & 12 recessed hex micro-screws */}
      <group ref={innerBaffleGroupRef} position={[0, 0, 0.18]}>
        <mesh position={[0, 0, 0.23]} geometry={geometries.baffleRing} material={materials.baffleMatte} />
        <mesh position={[0, 0, 0.29]} geometry={geometries.engravingRing} material={materials.frontEngraving} />
        <mesh position={[0, 0, 0.27]} geometry={geometries.innerTrimRing} material={materials.opticalAccent} />
        <instancedMesh
          ref={screwMeshRef}
          args={[geometries.screwHead, materials.satinPlatinum, SCREW_COUNT]}
        />
      </group>

      {/* Front aspheric convex meniscus glass + restrained Fresnel chromatic coating */}
      <group ref={frontGlassGroupRef} position={[0, 0, 0.34]}>
        <mesh geometry={geometries.frontLensSeat} material={materials.brushedGunmetal} />
        <mesh
          geometry={geometries.frontMeniscus}
          material={materials.frontOpticalGlass}
          renderOrder={4}
        />
        <mesh
          geometry={geometries.frontMeniscus}
          material={materials.chromaticCoat}
          scale={[1.005, 1.005, 1.005]}
          renderOrder={5}
        />
      </group>

      {/* Ring 5: 10-blade hinged cinema iris diaphragm */}
      <group ref={irisGroupRef} position={[0, 0, 0.02]}>
        {Array.from({ length: IRIS_BLADE_COUNT }, (_, idx) => {
          const angle = (idx / IRIS_BLADE_COUNT) * Math.PI * 2;
          return (
            <group key={idx} rotation={[0, 0, angle]}>
              <mesh
                ref={(el) => {
                  bladePivotRefs.current[idx] = el;
                }}
                position={[1.18, 0, idx * 0.002]}
                rotation={[0, 0, -0.22]}
                geometry={geometries.apertureBlade}
                material={materials.irisBlade}
              />
            </group>
          );
        })}
      </group>

      {/* Inner doublet glass group */}
      <group ref={midLensGroupRef} position={[0, 0, -0.28]}>
        <mesh geometry={geometries.midLensSeat} material={materials.brushedGunmetal} />
        <mesh
          geometry={geometries.midDoublet}
          material={materials.innerOpticalGlass}
          renderOrder={3}
        />
      </group>

      {/* Rear triplet glass group */}
      <group ref={rearLensGroupRef} position={[0, 0, -0.56]}>
        <mesh geometry={geometries.rearLensSeat} material={materials.satinPlatinum} />
        <mesh
          geometry={geometries.rearTriplet}
          material={materials.innerOpticalGlass}
          renderOrder={2}
        />
      </group>

      {/* Ring 6: Rear bayonet mount */}
      <group ref={rearMountGroupRef} position={[0, 0, -0.84]}>
        <mesh geometry={geometries.rearMount} material={materials.brushedGunmetal} />
        <mesh position={[0, 0, -0.34]} geometry={geometries.rearMountRing} material={materials.satinPlatinum} />
      </group>

      {/* Illuminated inner optical environment revealed as the iris opens */}
      <group ref={chamberGroupRef} position={[0, 0, -0.68]}>
        <mesh geometry={geometries.chamberWall} material={materials.baffleMatte} />
        <mesh position={[0, 0, -0.28]} geometry={geometries.sensorPlane} material={materials.sensorCore} />
        <mesh position={[0, 0, -0.26]} geometry={geometries.sensorBezel} material={materials.satinPlatinum} />
        <mesh position={[0, 0, 0.02]} geometry={geometries.sensorBezel} scale={0.72} material={materials.opticalAccent} />
        <mesh
          position={[0, 0, 1.42]}
          geometry={geometries.lightCone}
          material={materials.volumetricBeam}
          renderOrder={6}
        />
        <pointLight
          ref={chamberLightRef}
          position={[0, 0, 0.1]}
          color="#BAE6FD"
          intensity={1.8}
          distance={7}
          decay={2}
        />
      </group>

      {/* Floating bokeh dust motes (outer atmosphere + illuminated inner chamber) */}
      <points
        ref={outerParticlesRef}
        geometry={geometries.outerGeo}
        material={materials.outerParticlesMat}
      />
      <points
        ref={innerParticlesRef}
        geometry={geometries.innerGeo}
        material={materials.innerParticlesMat}
      />
    </group>
  );
}
