import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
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
    // Dark bead-blasted / satin anodized bronze-obsidian housing
    const anodizedDark = new THREE.MeshStandardMaterial({
      color: '#191714',
      metalness: 0.88,
      roughness: 0.36,
      bumpMap: textures.brushed.bumpMap,
      bumpScale: 0.007,
      roughnessMap: textures.brushed.roughnessMap,
      envMapIntensity: 1.75,
      transparent: true,
      opacity: 1,
    });

    // Satin brushed warm bronze-pewter alloy for mid-rings & stepped bezels
    const brushedGunmetal = new THREE.MeshStandardMaterial({
      color: '#54483C',
      metalness: 0.94,
      roughness: 0.24,
      bumpMap: textures.brushed.bumpMap,
      bumpScale: 0.01,
      roughnessMap: textures.brushed.roughnessMap,
      envMapIntensity: 2.25,
      transparent: true,
      opacity: 1,
    });

    // High-contrast machined champagne-ivory chamfer accents
    const satinPlatinum = new THREE.MeshStandardMaterial({
      color: '#E0D4BF',
      metalness: 0.96,
      roughness: 0.15,
      envMapIntensity: 2.55,
      transparent: true,
      opacity: 1,
    });

    // Genuine burnished machined copper detail ring & trim material
    const burnishedCopper = new THREE.MeshStandardMaterial({
      color: '#CC7E50',
      metalness: 0.96,
      roughness: 0.21,
      envMapIntensity: 2.45,
      transparent: true,
      opacity: 1,
    });

    // Tactile diamond-knurled matte espresso titanium focus ring
    const knurledMetal = new THREE.MeshStandardMaterial({
      color: '#25211C',
      metalness: 0.84,
      roughness: 0.44,
      bumpMap: textures.knurlBump,
      bumpScale: 0.032,
      envMapIntensity: 1.5,
      transparent: true,
      opacity: 1,
    });

    // Printed aperture & distance engraving barrel sleeve
    const dialSleeve = new THREE.MeshStandardMaterial({
      map: textures.dialColor,
      metalness: 0.68,
      roughness: 0.28,
      envMapIntensity: 1.55,
      transparent: true,
      opacity: 1,
    });

    // Front face etched optics nameplate ring
    const frontEngraving = new THREE.MeshStandardMaterial({
      map: textures.frontCapEngraving,
      transparent: true,
      opacity: 0.9,
      roughness: 0.36,
      metalness: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Precision matte-obsidian DLC-coated iris blades
    const irisBlade = new THREE.MeshStandardMaterial({
      color: '#221E19',
      metalness: 0.86,
      roughness: 0.30,
      envMapIntensity: 1.65,
      transparent: true,
      opacity: 1,
    });

    // Matte light-trap baffle interior
    const baffleMatte = new THREE.MeshStandardMaterial({
      color: '#11100D',
      metalness: 0.28,
      roughness: 0.88,
      envMapIntensity: 0.35,
      transparent: true,
      opacity: 1,
    });

    // Multi-coated warm reflective optical glass (single-pass PBR; thin-film sheen via chromaticCoat)
    const frontOpticalGlass = new THREE.MeshPhysicalMaterial({
      color: '#F6ECE0',
      metalness: 0.04,
      roughness: 0.03,
      transparent: true,
      opacity: transmissionEnabled ? 0.36 : 0.3,
      ior: 1.74,
      reflectivity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      envMapIntensity: 2.65,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const innerOpticalGlass = new THREE.MeshStandardMaterial({
      color: '#EFE2D1',
      metalness: 0.08,
      roughness: 0.055,
      transparent: true,
      opacity: transmissionEnabled ? 0.26 : 0.22,
      envMapIntensity: 2.15,
      depthWrite: false,
    });

    // Subtle thin-film Fresnel warm copper-ivory coating shell
    const chromaticCoat = createChromaticGlassShaderMaterial();

    // Soft volumetric light cone projecting from the opened inner chamber
    const volumetricBeam = createVolumetricBeamMaterial();

    // Restrained warm copper-amber inner aperture accent ring (physical metal + subtle internal warmth)
    const opticalAccent = new THREE.MeshStandardMaterial({
      color: '#D88254',
      emissive: '#B85D32',
      emissiveIntensity: 0.28,
      roughness: 0.20,
      metalness: 0.88,
      envMapIntensity: 2.35,
      transparent: true,
      opacity: 1,
    });

    // Illuminated silicon image sensor wafer at the heart of the lens
    const sensorCore = new THREE.MeshStandardMaterial({
      map: textures.sensorGrid,
      emissiveMap: textures.sensorGrid,
      emissive: '#DF9564',
      emissiveIntensity: 0.62,
      metalness: 0.82,
      roughness: 0.14,
      envMapIntensity: 2.25,
      transparent: true,
      opacity: 1,
    });

    // Warm sunlit dust motes outside the lens
    const outerParticlesMat = new THREE.PointsMaterial({
      size: 0.105,
      map: textures.particleBokeh,
      vertexColors: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

    // Illuminated warm micro-motes inside the inner chamber
    const innerParticlesMat = new THREE.PointsMaterial({
      size: 0.08,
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
      burnishedCopper,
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
    const cIvory = new THREE.Color('#F5ECE0');
    const cCopper = new THREE.Color('#D88352');
    const cUmberSage = new THREE.Color('#9C9786');
    const cChampagne = new THREE.Color('#DFC49C');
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
      if (pick === 0 || pick === 1 || pick === 2) scratch.copy(cIvory);
      else if (pick === 3 || pick === 4) scratch.copy(cCopper);
      else if (pick === 5) scratch.copy(cUmberSage);
      else scratch.copy(cChampagne);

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

      scratch.lerpColors(cIvory, i % 3 === 0 ? cChampagne : cCopper, v * 0.72);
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
    return () => {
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

    // Choreographed scroll timeline matching hero chapter [0.0 .. 0.17] dissolving smoothly into Hand X-Ray
    const approach = smoothRange(p, 0.0, 0.165);
    const openProgress = smoothRange(p, 0.015, 0.145);
    const dissolve = smoothRange(p, 0.105, 0.198);
    const fadeOut = 1 - dissolve;
    // Smooth eased alpha so dark metal softens into warm translucent copper before clearing
    const housingAlpha = fadeOut * fadeOut * (3 - 2 * fadeOut);
    const writeDepth = housingAlpha > 0.72;
    const envFade = 0.2 + 0.8 * housingAlpha;

    root.visible = fadeOut > 0.004;
    if (!root.visible) return;

    const isNarrow = state.viewport.width < 6.8;
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(1.58, 0.0, openProgress);
    const targetY = isNarrow ? 0.85 : THREE.MathUtils.lerp(0.02, 0.0, openProgress);
    // Gradual cinematic push straight toward & past the viewer as the aperture opens wide
    const targetZ = THREE.MathUtils.lerp(isNarrow ? -0.9 : -0.35, 2.55, approach) + dissolve * 1.85;

    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.8, delta);
    root.position.y = THREE.MathUtils.damp(
      root.position.y,
      targetY + Math.sin(t * 0.55) * 0.06,
      3.8,
      delta,
    );
    root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 3.6, delta);

    const baseScale = isNarrow ? 0.66 : 0.96;
    // Subtle radial expansion during dissolve so the lens ring parts gracefully around the viewport edges
    const targetScale = baseScale * (1 + approach * 0.26 + dissolve * 0.28);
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

    // Smoothly dissolve all solid lens housing & optical metals so the Hand X-Ray reveals seamlessly through it
    const applyFade = (mat: THREE.MeshStandardMaterial, baseEnv: number) => {
      mat.opacity = housingAlpha;
      mat.depthWrite = writeDepth;
      mat.envMapIntensity = baseEnv * envFade;
    };
    applyFade(materials.anodizedDark, 1.75);
    applyFade(materials.brushedGunmetal, 2.25);
    applyFade(materials.satinPlatinum, 2.55);
    applyFade(materials.burnishedCopper, 2.45);
    applyFade(materials.knurledMetal, 1.5);
    applyFade(materials.dialSleeve, 1.55);
    applyFade(materials.irisBlade, 1.65);
    applyFade(materials.baffleMatte, 0.35);
    applyFade(materials.opticalAccent, 2.35);
    applyFade(materials.sensorCore, 2.25);

    // Illuminated inner chamber ramps alive as the iris opens, then dissolves warmly into the hand x-ray
    const innerReveal = (0.28 + openProgress * 0.95) * fadeOut;
    materials.sensorCore.emissiveIntensity = (0.44 + openProgress * 0.92) * housingAlpha;
    materials.opticalAccent.emissiveIntensity = (0.14 + openProgress * 0.44) * housingAlpha;

    materials.chromaticCoat.uniforms.uTime.value = t;
    materials.chromaticCoat.uniforms.uOpen.value = openProgress;
    materials.chromaticCoat.uniforms.uOpacity.value = (0.28 + openProgress * 0.14) * fadeOut;

    materials.volumetricBeam.uniforms.uTime.value = t;
    materials.volumetricBeam.uniforms.uIntensity.value =
      smoothRange(openProgress, 0.12, 0.9) * fadeOut;

    materials.frontOpticalGlass.opacity = (transmissionEnabled ? 0.36 : 0.3) * housingAlpha;
    materials.frontOpticalGlass.envMapIntensity = 2.65 * envFade;
    materials.innerOpticalGlass.opacity = (transmissionEnabled ? 0.26 : 0.22) * housingAlpha;
    materials.innerOpticalGlass.envMapIntensity = 2.15 * envFade;
    materials.frontEngraving.opacity = 0.9 * housingAlpha;

    if (outerParticlesRef.current) {
      outerParticlesRef.current.rotation.z = t * 0.045 + openProgress * 0.28;
      outerParticlesRef.current.rotation.y = Math.sin(t * 0.16) * 0.12;
      materials.outerParticlesMat.opacity = 0.48 * fadeOut;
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
        castShadow
        receiveShadow
      />

      {/* Ring 1: Flared chamfered cinema hood & burnished copper front trim */}
      <group ref={hoodGroupRef} position={[0, 0, 0.58]}>
        <mesh geometry={geometries.lensHood} material={materials.anodizedDark} castShadow receiveShadow />
        <mesh position={[0, 0, 0.4]} geometry={geometries.hoodRim} material={materials.burnishedCopper} />
        <mesh position={[0, 0, 0.34]} geometry={geometries.platinumTrimFront} scale={1.06} material={materials.brushedGunmetal} />
        <mesh position={[0, 0, -0.33]} geometry={geometries.platinumTrimFront} material={materials.satinPlatinum} />
      </group>

      {/* Ring 2: Tactile diamond-knurled focus ring + 72 instanced machined grip ribs */}
      <group ref={gripGroupRef} position={[0, 0, 0.04]}>
        <mesh geometry={geometries.gripBand} material={materials.knurledMetal} receiveShadow />
        <instancedMesh
          ref={gripRibMeshRef}
          args={[geometries.gripRib, materials.brushedGunmetal, GRIP_RIB_COUNT]}
          castShadow
        />
        <mesh position={[0, 0, 0.23]} geometry={geometries.platinumTrimFront} material={materials.burnishedCopper} />
        <mesh position={[0, 0, -0.23]} geometry={geometries.platinumTrimMid} material={materials.satinPlatinum} />
      </group>

      {/* Ring 3: Engraved aperture & focal scale sleeve */}
      <group ref={dialGroupRef} position={[0, 0, -0.36]}>
        <mesh geometry={geometries.dialCylinder} material={materials.dialSleeve} receiveShadow />
        <mesh position={[0, 0, 0.16]} geometry={geometries.platinumTrimFront} material={materials.satinPlatinum} />
      </group>

      {/* Ring 4: Front bezel engraving, baffle collar & 12 recessed copper micro-screws */}
      <group ref={innerBaffleGroupRef} position={[0, 0, 0.18]}>
        <mesh position={[0, 0, 0.23]} geometry={geometries.baffleRing} material={materials.baffleMatte} receiveShadow />
        <mesh position={[0, 0, 0.29]} geometry={geometries.engravingRing} material={materials.frontEngraving} />
        <mesh position={[0, 0, 0.27]} geometry={geometries.innerTrimRing} material={materials.burnishedCopper} />
        <instancedMesh
          ref={screwMeshRef}
          args={[geometries.screwHead, materials.burnishedCopper, SCREW_COUNT]}
        />
      </group>

      {/* Front aspheric convex meniscus glass + warm thin-film Fresnel coating */}
      <group ref={frontGlassGroupRef} position={[0, 0, 0.34]}>
        <mesh geometry={geometries.frontLensSeat} material={materials.burnishedCopper} />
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
                castShadow
                receiveShadow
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
        <mesh geometry={geometries.rearLensSeat} material={materials.burnishedCopper} />
        <mesh
          geometry={geometries.rearTriplet}
          material={materials.innerOpticalGlass}
          renderOrder={2}
        />
      </group>

      {/* Ring 6: Rear bayonet mount */}
      <group ref={rearMountGroupRef} position={[0, 0, -0.84]}>
        <mesh geometry={geometries.rearMount} material={materials.brushedGunmetal} receiveShadow />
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
