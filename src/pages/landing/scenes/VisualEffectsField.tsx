import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';
import { buildParticleFormations } from './visualEffectsFormations';

interface VisualEffectsFieldProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly count: number;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSphere;
  attribute vec3 aSmoke;
  attribute vec3 aTrails;
  attribute vec3 aSilhouette;
  attribute vec3 aDissolve;
  attribute float aSeed;
  attribute float aCloneIndex;
  attribute float aHeightNorm;
  attribute float aTrailPhase;

  uniform float uTime;
  uniform float uMorph;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  // Lightweight GPU curl-like organic displacement for fluid smoke & drift
  vec3 turbulence(vec3 p, float t) {
    return vec3(
      sin(p.y * 1.45 + t * 0.9 + p.z * 0.9) * 0.34 + cos(p.z * 2.1 - t * 0.55) * 0.14,
      cos(p.x * 1.25 + t * 0.72) * 0.24 + sin(p.z * 1.7 + t * 1.1) * 0.16,
      sin(p.x * 1.35 - t * 0.68 + p.y * 1.05) * 0.28
    );
  }

  float bell(float m, float center, float width) {
    return exp(-pow((m - center) / width, 2.0));
  }

  void main() {
    float seg = clamp(uMorph, 0.0, 5.0);

    // Weight factors for continuous stage-aware shading, motion, and sizing
    float wSphere = bell(seg, 0.0, 0.72);
    float wSmoke = bell(seg, 1.0, 0.68);
    float wTrails = bell(seg, 2.0, 0.65);
    float wSilhouette = bell(seg, 3.0, 0.62);
    float wClones = bell(seg, 4.0, 0.66);
    float wDissolve = smoothstep(4.0, 5.0, seg);

    // Compute live clone pose smoothly from silhouette without any jump
    float cloneSep = smoothstep(3.0, 4.0, seg);
    float absClone = abs(aCloneIndex);
    vec3 clonesPos = aSilhouette;
    float sway = sin(uTime * 1.35 - absClone * 0.55) * 0.05;
    clonesPos.x += aCloneIndex * 1.08 * cloneSep + sway;
    clonesPos.y += absClone * 0.08 * cloneSep + sin(uTime * 0.95 - aCloneIndex * 0.7) * 0.03 * cloneSep;
    clonesPos.z -= absClone * 0.52 * cloneSep;

    // Gentle living swirl on sphere, turbulence on smoke, velocity flow on trails
    vec3 spherePos = aSphere;
    float spRot = uTime * 0.18 + aSeed * 0.4;
    spherePos.xz = mat2(cos(spRot), -sin(spRot), sin(spRot), cos(spRot)) * spherePos.xz;
    spherePos *= 1.0 + sin(uTime * 1.15 + aSeed * 6.28) * 0.045;

    vec3 smokePos = aSmoke + turbulence(aSmoke, uTime) * 1.25;
    smokePos.y += fract(uTime * 0.14 + aSeed) * 0.65 - 0.32;

    vec3 trailPos = aTrails;
    float trSpin = uTime * 0.55;
    trailPos.xz = mat2(cos(trSpin), -sin(trSpin), sin(trSpin), cos(trSpin)) * trailPos.xz;
    trailPos.y += sin(aTrailPhase * 12.56 - uTime * 3.1) * 0.12;

    // Subtle organic breathing on hero silhouette
    vec3 silPos = aSilhouette;
    silPos.x += sin(uTime * 0.95) * 0.03 * aHeightNorm;
    silPos.z += cos(uTime * 1.1 + aHeightNorm * 2.5) * 0.025;

    // Staggered dissolve: outer clones & upper edge detach slightly ahead of core
    float dissolveMask = smoothstep(4.0, 5.0, seg);
    float particleDelay = aSeed * 0.32 + (1.0 - aHeightNorm) * 0.18 - absClone * 0.08;
    float localDissolve = clamp((dissolveMask - particleDelay * 0.48) / 0.62, 0.0, 1.0);
    localDissolve = localDissolve * localDissolve * (3.0 - 2.0 * localDissolve);

    vec3 dissolvePos = aDissolve + turbulence(aDissolve * 0.65, uTime * 0.85) * 0.95;
    float dSwirl = uTime * 0.24 + aSeed * 1.4;
    dissolvePos.xz = mat2(cos(dSwirl), -sin(dSwirl), sin(dSwirl), cos(dSwirl)) * dissolvePos.xz;
    dissolvePos.y += sin(uTime * 0.65 + aSeed * 6.28) * 0.24;

    // Continuous piecewise smoothstep interpolation across all 6 stages
    vec3 pos;
    if (seg < 1.0) {
      float k = smoothstep(0.0, 1.0, seg);
      // Slight spiral arc keeps sphere -> smoke transition deeply volumetric
      float arc = sin(k * 3.14159) * 0.38;
      pos = mix(spherePos, smokePos, k) + vec3(cos(aSeed * 6.28) * arc, arc * 0.45, sin(aSeed * 6.28) * arc);
    } else if (seg < 2.0) {
      float k = smoothstep(0.0, 1.0, seg - 1.0);
      pos = mix(smokePos, trailPos, k);
    } else if (seg < 3.0) {
      float k = smoothstep(0.0, 1.0, seg - 2.0);
      // Trails sweep gracefully inward onto the human silhouette contour
      float curl = sin(k * 3.14159) * 0.42;
      pos = mix(trailPos, silPos, k);
      pos.xz = mat2(cos(curl), -sin(curl), sin(curl), cos(curl)) * pos.xz;
    } else if (seg < 4.0) {
      pos = clonesPos;
    } else {
      pos = mix(clonesPos, dissolvePos, localDissolve);
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Dynamic stage-aware particle size: large billowing smoke puffs, crisp silhouette points, lush dissolve bokeh
    float pulse = 1.0 + 0.18 * sin(uTime * 2.1 + aSeed * 25.0);
    float trailPulse = 1.0 + 0.55 * smoothstep(0.4, 1.0, sin(aTrailPhase * 18.84 - uTime * 4.2));
    float sizeFactor =
      wSphere * 16.0 +
      wSmoke * 44.0 +
      wTrails * (19.0 * trailPulse) +
      wSilhouette * 13.5 +
      wClones * 12.8 +
      wDissolve * (22.0 + aSeed * 14.0);

    float baseSize = max(11.0, sizeFactor) * pulse;
    float maxPt = wSmoke > 0.35 ? 20.0 : 14.0;
    gl_PointSize = clamp((baseSize * uPixelRatio) / max(-mvPosition.z, 1.25), 1.6, maxPt);

    // Stage-aware warm gallery color choreography + directional ivory rim lighting on silhouette
    vec3 cIvory = vec3(0.96, 0.93, 0.88);
    vec3 cCopper = vec3(0.84, 0.49, 0.30);
    vec3 cSmokeTint = vec3(0.62, 0.57, 0.49);
    vec3 cUmber = vec3(0.56, 0.49, 0.41);
    vec3 cChampagne = vec3(0.88, 0.76, 0.56);

    // Simulated rim highlight along left/top contours of the human figure
    float rim = smoothstep(-0.35, 0.45, -aSilhouette.x + aHeightNorm * 0.45);
    vec3 silCol = mix(cUmber, cCopper, rim * 0.82);
    silCol = mix(silCol, cIvory, smoothstep(0.72, 1.0, rim) * 0.48);

    // Distinct warm tonal tint per separated clone echo
    vec3 cloneTint = absClone < 0.5
      ? mix(cCopper, cIvory, 0.48)
      : (aCloneIndex < 0.0
          ? mix(cCopper, cUmber, absClone * 0.46)
          : mix(cUmber, cChampagne, absClone * 0.5));

    vec3 sphereCol = mix(cCopper, cIvory, smoothstep(0.42, 1.0, aSeed));
    vec3 smokeCol = mix(cSmokeTint, cUmber, smoothstep(0.2, 0.9, aSeed) * 0.48);
    vec3 trailCol = mix(cCopper, cChampagne, smoothstep(0.15, 0.85, fract(aTrailPhase + aSeed * 0.3)));
    trailCol = mix(trailCol, cIvory, smoothstep(0.75, 1.0, sin(aTrailPhase * 18.84 - uTime * 4.2)) * 0.62);
    vec3 dissolveCol = mix(mix(cCopper, cChampagne, aSeed), cIvory, smoothstep(0.78, 1.0, sin(uTime * 2.2 + aSeed * 31.0)));

    vec3 blendedCol =
      sphereCol * wSphere +
      smokeCol * wSmoke +
      trailCol * wTrails +
      silCol * wSilhouette +
      cloneTint * wClones +
      dissolveCol * wDissolve;
    float wSum = max(0.001, wSphere + wSmoke + wTrails + wSilhouette + wClones + wDissolve);
    vColor = blendedCol / wSum;

    // Lower alpha during billowing smoke so additive overlaps stay velvety & atmospheric, never harsh white
    float cloneFade = mix(1.0, 1.0 - absClone * 0.24, cloneSep * (1.0 - dissolveMask * 0.5));
    float stageAlpha =
      wSphere * 0.82 +
      wSmoke * 0.26 +
      wTrails * 0.84 +
      wSilhouette * 0.92 +
      wClones * 0.82 +
      wDissolve * (0.68 - 0.16 * localDissolve);
    stageAlpha /= wSum;

    float twinkle = 0.72 + 0.28 * sin(aSeed * 29.0 + uTime * 2.0);
    vAlpha = uOpacity * stageAlpha * cloneFade * twinkle;
    vSoftness = mix(1.0, 0.0, wSmoke);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vSoftness;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float radial = clamp(1.0 - dist * 2.0, 0.0, 1.0);
    float falloff = mix(radial, radial * radial, vSoftness);
    vec3 col = mix(vColor, vec3(0.96, 0.93, 0.88), smoothstep(0.72, 1.0, radial) * 0.42);
    gl_FragColor = vec4(col, falloff * vAlpha);
  }
`;

const AURA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURA_FRAGMENT = /* glsl */ `
  uniform float uMorph;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 d = vUv - vec2(0.5);
    float r = length(d) * 2.0;
    float glow = pow(clamp(1.0 - r, 0.0, 1.0), 2.4);

    vec3 cSphere = vec3(0.52, 0.30, 0.18);
    vec3 cSmoke = vec3(0.34, 0.30, 0.24);
    vec3 cTrails = vec3(0.54, 0.42, 0.28);
    vec3 cSil = vec3(0.58, 0.34, 0.21);
    vec3 cClones = vec3(0.44, 0.38, 0.31);

    float m = clamp(uMorph, 0.0, 5.0);
    vec3 col = m < 1.0
      ? mix(cSphere, cSmoke, m)
      : m < 2.0
        ? mix(cSmoke, cTrails, m - 1.0)
        : m < 3.0
          ? mix(cTrails, cSil, m - 2.0)
          : mix(cSil, cClones, clamp((m - 3.0) * 0.6, 0.0, 1.0));

    float breathe = 0.88 + 0.12 * sin(uTime * 0.9);
    gl_FragColor = vec4(col * breathe, glow * uOpacity * 0.26);
  }
`;

const FLOOR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLOOR_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uSpread;
  varying vec2 vUv;

  void main() {
    vec2 d = (vUv - vec2(0.5)) * 2.0;
    d.x /= max(0.8, 1.0 + uSpread * 0.85);
    float dist = length(d);
    float ringD = (dist - 0.52) * 14.0;
    float ring = exp(-(ringD * ringD)) * 0.46;
    float fill = pow(clamp(1.0 - dist, 0.0, 1.0), 2.6) * 0.28;
    vec3 col = mix(vec3(0.84, 0.49, 0.30), vec3(0.76, 0.66, 0.50), smoothstep(0.25, 0.8, dist));
    gl_FragColor = vec4(col, (ring + fill) * uOpacity);
  }
`;

export function VisualEffectsField({ scrollRef, count }: VisualEffectsFieldProps) {
  const rootRef = useRef<THREE.Group>(null);
  const ribbonsRef = useRef<THREE.Group>(null);

  const { geometry, material, auraGeo, auraMat, floorGeo, floorMat, ribbonGeo, ribbonMat } =
    useMemo(() => {
      const data = buildParticleFormations(count);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
      geo.setAttribute('aSphere', new THREE.BufferAttribute(data.aSphere, 3));
      geo.setAttribute('aSmoke', new THREE.BufferAttribute(data.aSmoke, 3));
      geo.setAttribute('aTrails', new THREE.BufferAttribute(data.aTrails, 3));
      geo.setAttribute('aSilhouette', new THREE.BufferAttribute(data.aSilhouette, 3));
      geo.setAttribute('aDissolve', new THREE.BufferAttribute(data.aDissolve, 3));
      geo.setAttribute('aSeed', new THREE.BufferAttribute(data.aSeed, 1));
      geo.setAttribute('aCloneIndex', new THREE.BufferAttribute(data.aCloneIndex, 1));
      geo.setAttribute('aHeightNorm', new THREE.BufferAttribute(data.aHeightNorm, 1));
      geo.setAttribute('aTrailPhase', new THREE.BufferAttribute(data.aTrailPhase, 1));

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uMorph: { value: 0 },
          uOpacity: { value: 0 },
          uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
        },
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const aGeo = new THREE.PlaneGeometry(7.2, 6.2);
      const aMat = new THREE.ShaderMaterial({
        uniforms: {
          uMorph: { value: 0 },
          uOpacity: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: AURA_VERTEX,
        fragmentShader: AURA_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const fGeo = new THREE.PlaneGeometry(6.8, 3.6);
      fGeo.rotateX(-Math.PI / 2);
      const fMat = new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uSpread: { value: 0 },
        },
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      // Flowing translucent kinetic trail helix accent lines synchronized with Stage 2 (Neon Trails)
      const rVerts: number[] = [];
      const streamCount = 4;
      const segs = 72;
      for (let s = 0; s < streamCount; s++) {
        for (let k = 0; k < segs; k++) {
          const p0 = k / segs;
          const p1 = (k + 1) / segs;
          const a0 = p0 * Math.PI * 5.2 + (s * Math.PI) / 2;
          const a1 = p1 * Math.PI * 5.2 + (s * Math.PI) / 2;
          const r0 = 1.08 + s * 0.28 + Math.sin(p0 * Math.PI * 4 + s) * 0.22;
          const r1 = 1.08 + s * 0.28 + Math.sin(p1 * Math.PI * 4 + s) * 0.22;
          rVerts.push(
            Math.cos(a0) * r0,
            (p0 - 0.5) * 3.85 + Math.cos(a0 * 1.5) * 0.18,
            Math.sin(a0) * r0 * 0.88,
            Math.cos(a1) * r1,
            (p1 - 0.5) * 3.85 + Math.cos(a1 * 1.5) * 0.18,
            Math.sin(a1) * r1 * 0.88,
          );
        }
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
      const rMat = new THREE.LineBasicMaterial({
        color: '#D8794D',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });

      return {
        geometry: geo,
        material: mat,
        auraGeo: aGeo,
        auraMat: aMat,
        floorGeo: fGeo,
        floorMat: fMat,
        ribbonGeo: rGeo,
        ribbonMat: rMat,
      };
    }, [count]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
      auraGeo.dispose();
      auraMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      ribbonGeo.dispose();
      ribbonMat.dispose();
    };
  }, [geometry, material, auraGeo, auraMat, floorGeo, floorMat, ribbonGeo, ribbonMat]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.49, 0.545);
    const exit = 1 - smoothRange(p, 0.715, 0.77);
    const visibility = enter * exit;
    root.visible = visibility > 0.01;
    if (!root.visible) return;

    const localProgress = THREE.MathUtils.clamp((p - 0.53) / 0.19, 0, 1);
    const targetMorph = localProgress * 5.0;

    const mVal = THREE.MathUtils.damp(material.uniforms.uMorph.value, targetMorph, 4.2, delta);
    material.uniforms.uTime.value = t;
    material.uniforms.uMorph.value = mVal;
    material.uniforms.uOpacity.value = visibility * 0.96;
    const liveDpr = state.gl.getPixelRatio();
    if (material.uniforms.uPixelRatio.value !== liveDpr) {
      material.uniforms.uPixelRatio.value = liveDpr;
    }

    // Backlit volumetric core halo shifts hue across the 6 continuous stages
    auraMat.uniforms.uTime.value = t;
    auraMat.uniforms.uMorph.value = mVal;
    auraMat.uniforms.uOpacity.value = visibility;

    // Subtle ground reflection ring fades in cleanly under the human silhouette & clones
    const figurePresence = smoothRange(mVal, 2.35, 3.1) * (1 - smoothRange(mVal, 4.35, 5.0));
    const cloneSpread = smoothRange(mVal, 3.0, 4.0);
    floorMat.uniforms.uOpacity.value = visibility * figurePresence * 0.72;
    floorMat.uniforms.uSpread.value = cloneSpread;

    // Delicate glowing kinetic trail helices peak during Stage 2 (Neon Trails)
    const ribbonPresence = Math.exp(-Math.pow((mVal - 2.0) / 0.62, 2.0));
    ribbonMat.opacity = visibility * ribbonPresence * 0.34;
    if (ribbonsRef.current) {
      ribbonsRef.current.visible = ribbonMat.opacity > 0.01;
      ribbonsRef.current.rotation.y = t * 0.55;
    }

    // Center slightly during Clones/Dissolve so wide 5-figure fan breathes cleanly across frame
    const isNarrow = state.viewport.width < 6.8;
    const widenFactor = smoothRange(mVal, 2.8, 4.3);
    const targetX = isNarrow ? 0 : THREE.MathUtils.lerp(1.25, 0.35, widenFactor);
    const targetZ = THREE.MathUtils.lerp(-0.2, 0.35, smoothRange(mVal, 1.8, 3.4));

    root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.0, delta);
    root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 3.0, delta);
    root.scale.setScalar(isNarrow ? 0.68 : 1.0);

    // Slow dignified rotation for volumetric depth, calming head-on when clones separate
    const rotCalm = 1 - figurePresence * 0.72;
    const targetRotY =
      (t * 0.14 * rotCalm) +
      Math.sin(t * 0.32) * 0.18 * figurePresence +
      scrollRef.current.pointerX * 0.24;
    const targetRotX = 0.08 * rotCalm + scrollRef.current.pointerY * 0.1;

    root.rotation.y = THREE.MathUtils.damp(root.rotation.y, targetRotY, 2.4, delta);
    root.rotation.x = THREE.MathUtils.damp(root.rotation.x, targetRotX, 2.4, delta);
  });

  return (
    <group ref={rootRef} name="visual_effects_particle_field" visible={false}>
      {/* Soft backlit atmospheric aura tying all 6 morph stages into one environment */}
      <mesh position={[0, 0, -1.6]} geometry={auraGeo} material={auraMat} renderOrder={0} />

      {/* Grounding floor light ring appearing under the human silhouette and clones */}
      <mesh position={[0, -1.72, 0]} geometry={floorGeo} material={floorMat} renderOrder={1} />

      {/* Kinetic neon helix streams echoing the particle trails during Stage 2 */}
      <group ref={ribbonsRef} visible={false}>
        <lineSegments geometry={ribbonGeo} material={ribbonMat} />
      </group>

      {/* Primary single-draw-call GPU morphing particle environment */}
      <points
        geometry={geometry}
        material={material}
        frustumCulled={false}
        renderOrder={2}
      />
    </group>
  );
}
