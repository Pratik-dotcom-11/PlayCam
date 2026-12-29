import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';

interface VisualEffectsFieldProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly count: number;
}

const VERTEX_SHADER = `
  attribute vec3 aSmoke;
  attribute vec3 aTrails;
  attribute vec3 aSwarm;
  attribute vec3 aClones;
  attribute vec3 aWaves;
  attribute vec3 aRibbons;
  attribute float aSeed;

  uniform float uTime;
  uniform float uMorph;
  uniform float uOpacity;
  uniform float uPixelRatio;

  varying float vMixColor;
  varying float vAlpha;

  vec3 sampleFormation(float m) {
    float seg = clamp(m, 0.0, 5.0);
    if (seg < 1.0) return mix(aSmoke, aTrails, smoothstep(0.0, 1.0, seg));
    if (seg < 2.0) return mix(aTrails, aSwarm, smoothstep(0.0, 1.0, seg - 1.0));
    if (seg < 3.0) return mix(aSwarm, aClones, smoothstep(0.0, 1.0, seg - 2.0));
    if (seg < 4.0) return mix(aClones, aWaves, smoothstep(0.0, 1.0, seg - 3.0));
    return mix(aWaves, aRibbons, smoothstep(0.0, 1.0, seg - 4.0));
  }

  void main() {
    vec3 pos = sampleFormation(uMorph);

    // Subtle GPU-side harmonic flow unique to each particle seed
    float wave = sin(uTime * 1.15 + aSeed * 12.56 + pos.x * 0.65);
    float drift = cos(uTime * 0.85 + aSeed * 9.42 + pos.z * 0.55);
    pos.y += wave * 0.14;
    pos.x += drift * 0.08;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float baseSize = 16.0 + sin(aSeed * 43.1 + uTime * 2.0) * 4.5;
    gl_PointSize = clamp((baseSize * uPixelRatio) / max(-mvPosition.z, 1.2), 1.5, 11.0);

    vMixColor = fract(aSeed * 1.7 + uMorph * 0.18 + pos.y * 0.12);
    vAlpha = uOpacity * (0.55 + 0.45 * sin(aSeed * 19.0 + uTime * 1.6));
  }
`;

const FRAGMENT_SHADER = `
  uniform vec3 uColorCyan;
  uniform vec3 uColorViolet;
  uniform vec3 uColorHighlight;

  varying float vMixColor;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - vec2(0.5);
    float dist = length(centered);
    if (dist > 0.5) discard;

    float glow = pow(1.0 - dist * 2.0, 1.85);
    vec3 col = mix(uColorCyan, uColorViolet, smoothstep(0.1, 0.78, vMixColor));
    col = mix(col, uColorHighlight, smoothstep(0.75, 1.0, glow));
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

function pseudoRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function VisualEffectsField({ scrollRef, count }: VisualEffectsFieldProps) {
  const rootRef = useRef<THREE.Group>(null);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const basePos = new Float32Array(count * 3);
    const aSmoke = new Float32Array(count * 3);
    const aTrails = new Float32Array(count * 3);
    const aSwarm = new Float32Array(count * 3);
    const aClones = new Float32Array(count * 3);
    const aWaves = new Float32Array(count * 3);
    const aRibbons = new Float32Array(count * 3);
    const aSeed = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const u = pseudoRand(i + 1);
      const v = pseudoRand(i + 101);
      const w = pseudoRand(i + 201);
      aSeed[i] = u;

      // 0: Smoke clouds (layered organic billowing clusters)
      const sAngle = u * Math.PI * 2;
      const sRad = Math.pow(v, 0.55) * 3.1;
      aSmoke[i3] = Math.cos(sAngle) * sRad * 1.15;
      aSmoke[i3 + 1] = (w - 0.5) * 2.5 + Math.sin(sRad * 1.6) * 0.45;
      aSmoke[i3 + 2] = Math.sin(sAngle) * sRad * 0.85;

      // 1: Neon trails (triple helical velocity streams)
      const arm = i % 3;
      const tProg = (i / count) * Math.PI * 8;
      const tRad = 1.45 + arm * 0.45 + (u - 0.5) * 0.16;
      aTrails[i3] = Math.cos(tProg + (arm * Math.PI * 2) / 3) * tRad;
      aTrails[i3 + 1] = ((i / count) - 0.5) * 4.4;
      aTrails[i3 + 2] = Math.sin(tProg + (arm * Math.PI * 2) / 3) * tRad;

      // 2: Glowing particles (spherical exploded bokeh shell)
      const phi = Math.acos(1 - 2 * u);
      const theta = v * Math.PI * 2;
      const rSwarm = 1.8 + w * 2.2;
      aSwarm[i3] = Math.sin(phi) * Math.cos(theta) * rSwarm;
      aSwarm[i3 + 1] = Math.cos(phi) * rSwarm * 0.85;
      aSwarm[i3 + 2] = Math.sin(phi) * Math.sin(theta) * rSwarm;

      // 3: Digital clones (three offset stylized humanoid echo columns)
      const cloneIndex = i % 3;
      const xOffset = (cloneIndex - 1) * 1.85;
      const bodyY = (u - 0.5) * 3.4;
      const bodyWidth = bodyY > 1.0 ? 0.28 : bodyY > 0.2 ? 0.56 : 0.36;
      aClones[i3] = xOffset + (v - 0.5) * bodyWidth * 1.6;
      aClones[i3 + 1] = bodyY;
      aClones[i3 + 2] = (w - 0.5) * 0.32 - cloneIndex * 0.35;

      // 4: Distortion waves (radial standing-wave surface grid)
      const side = Math.ceil(Math.sqrt(count));
      const gx = (i % side) / side - 0.5;
      const gz = Math.floor(i / side) / side - 0.5;
      const dist = Math.hypot(gx, gz);
      aWaves[i3] = gx * 6.4;
      aWaves[i3 + 1] = Math.sin(dist * 18.0) * 0.65 * Math.exp(-dist * 1.4);
      aWaves[i3 + 2] = gz * 6.4;

      // 5: Light ribbons (Lissajous floating orbital ribbons)
      const rt = (i / count) * Math.PI * 2;
      const ribbonBand = (i % 4) * 0.38;
      aRibbons[i3] = Math.sin(rt * 2.0 + ribbonBand) * 3.1;
      aRibbons[i3 + 1] = Math.sin(rt * 3.0) * 1.45 + (v - 0.5) * 0.14;
      aRibbons[i3 + 2] = Math.cos(rt * 2.0 + ribbonBand) * 1.9;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(basePos, 3));
    geo.setAttribute('aSmoke', new THREE.BufferAttribute(aSmoke, 3));
    geo.setAttribute('aTrails', new THREE.BufferAttribute(aTrails, 3));
    geo.setAttribute('aSwarm', new THREE.BufferAttribute(aSwarm, 3));
    geo.setAttribute('aClones', new THREE.BufferAttribute(aClones, 3));
    geo.setAttribute('aWaves', new THREE.BufferAttribute(aWaves, 3));
    geo.setAttribute('aRibbons', new THREE.BufferAttribute(aRibbons, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
        uColorCyan: { value: new THREE.Color('#22D3EE') },
        uColorViolet: { value: new THREE.Color('#8B5CF6') },
        uColorHighlight: { value: new THREE.Color('#F4F6FA') },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    const enter = smoothRange(p, 0.5, 0.56);
    const exit = 1 - smoothRange(p, 0.71, 0.76);
    const visibility = enter * exit;
    root.visible = visibility > 0.01;
    if (!root.visible) return;

    const localProgress = THREE.MathUtils.clamp((p - 0.53) / 0.19, 0, 1);
    const targetMorph = localProgress * 5.0;

    material.uniforms.uTime.value = t;
    material.uniforms.uMorph.value = THREE.MathUtils.damp(
      material.uniforms.uMorph.value,
      targetMorph,
      4.0,
      delta,
    );
    material.uniforms.uOpacity.value = visibility * 0.92;

    const isNarrow = state.viewport.width < 6.5;
    root.position.x = THREE.MathUtils.damp(
      root.position.x,
      isNarrow ? 0 : 1.05,
      3.0,
      delta,
    );
    root.rotation.y = THREE.MathUtils.damp(
      root.rotation.y,
      t * 0.14 + scrollRef.current.pointerX * 0.25,
      2.2,
      delta,
    );
    root.rotation.x = THREE.MathUtils.damp(
      root.rotation.x,
      0.16 + Math.sin(t * 0.22) * 0.08 + scrollRef.current.pointerY * 0.12,
      2.2,
      delta,
    );
  });

  return (
    <group ref={rootRef} name="visual_effects_particle_field" visible={false}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}
