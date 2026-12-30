import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { ScrollState } from '../types';

interface AmbientParticlesProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly count: number;
}

const AMBIENT_VERTEX = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aDepthLayer;

  uniform float uTime;
  uniform float uScroll;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;

  void main() {
    vColor = color;

    vec3 p = position;
    // Slow organic optical drift scaled by depth layer for natural parallax
    float driftRate = 0.22 + aDepthLayer * 0.28;
    p.x += sin(uTime * driftRate + aPhase * 6.2831) * (0.28 + aDepthLayer * 0.35);
    p.y += cos(uTime * (driftRate * 0.8) + aPhase * 4.7) * (0.24 + aDepthLayer * 0.3)
      + sin(uScroll * 6.2831 + aPhase * 2.0) * 0.45;
    p.z += sin(uTime * 0.14 + aPhase * 5.3) * 0.35;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mvPos.z, 0.8);

    // Subtle twinkle avoiding harsh strobing
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.75 + aDepthLayer * 1.1) + aPhase * 18.0);
    vAlpha = twinkle * (0.28 + 0.42 * (1.0 - aDepthLayer * 0.35));

    // Optical depth-of-field bokeh softening away from focal plane (~z = -8)
    float focalDelta = abs(dist - 8.5);
    vBlur = clamp(focalDelta / 16.0, 0.12, 0.92);

    float pointSize = (18.0 * aScale * (1.0 + vBlur * 0.95)) * uPixelRatio / dist;
    gl_PointSize = clamp(pointSize, 1.5, 24.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const AMBIENT_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vBlur;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    // Creamy circular bokeh disc: crisp bright core in focus, soft aperture disc out of focus
    float edgeSoftness = mix(0.22, 0.72, vBlur);
    float disc = 1.0 - smoothstep(1.0 - edgeSoftness, 1.0, d);
    float core = exp(-d * d * mix(7.5, 2.2, vBlur));
    float ringBoost = smoothstep(0.68, 0.88, d) * (1.0 - smoothstep(0.88, 1.0, d)) * vBlur * 0.28;

    float strength = mix(core, disc * 0.7 + core * 0.35 + ringBoost, vBlur);
    vec3 col = vColor * (0.85 + core * 0.55);
    gl_FragColor = vec4(col, strength * vAlpha);
  }
`;

export function AmbientParticles({ scrollRef, count }: AmbientParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const depthLayers = new Float32Array(count);

    const cIvory = new THREE.Color('#F3ECE1');
    const cCopper = new THREE.Color('#D88556');
    const cStone = new THREE.Color('#9A9585');
    const cChampagne = new THREE.Color('#DFC49C');
    const scratch = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const r2 = Math.sin(i * 78.233 + 1.9123) * 43758.5453;
      const r3 = Math.sin(i * 39.425 + 9.2173) * 43758.5453;
      const r4 = Math.sin(i * 93.173 + 2.5197) * 43758.5453;
      const u = r1 - Math.floor(r1);
      const v = r2 - Math.floor(r2);
      const w = r3 - Math.floor(r3);
      const s = r4 - Math.floor(r4);

      // Multi-shell atmospheric volume: tight drifting dust + wide distant star haze
      const radius = 3.8 + Math.pow(u, 0.85) * 23.0;
      const theta = v * Math.PI * 2;
      const y = (w - 0.5) * 19;

      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * radius - 5.0;

      scales[i] = 0.72 + Math.pow(s, 2.2) * 2.15;
      phases[i] = s;
      depthLayers[i] = u;

      const pick = i % 10;
      if (pick <= 3) scratch.copy(cIvory);
      else if (pick <= 6) scratch.copy(cCopper);
      else if (pick <= 8) scratch.copy(cChampagne);
      else scratch.copy(cStone);

      colors[i * 3] = scratch.r;
      colors[i * 3 + 1] = scratch.g;
      colors[i * 3 + 2] = scratch.b;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aDepthLayer', new THREE.BufferAttribute(depthLayers, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScroll: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: AMBIENT_VERTEX,
      fragmentShader: AMBIENT_FRAGMENT,
      vertexColors: true,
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
    const pts = pointsRef.current;
    if (!pts) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    material.uniforms.uTime.value = t;
    material.uniforms.uScroll.value = p;
    const liveDpr = state.gl.getPixelRatio();
    if (material.uniforms.uPixelRatio.value !== liveDpr) {
      material.uniforms.uPixelRatio.value = liveDpr;
    }
    pts.rotation.y = THREE.MathUtils.damp(
      pts.rotation.y,
      t * 0.018 + p * 0.95 + scrollRef.current.pointerX * 0.06,
      2.6,
      delta,
    );
    pts.rotation.x = THREE.MathUtils.damp(
      pts.rotation.x,
      (p - 0.5) * 0.22 - scrollRef.current.pointerY * 0.04,
      2.4,
      delta,
    );
    pts.position.z = THREE.MathUtils.damp(pts.position.z, p * 5.2, 2.0, delta);
  });

  return <points ref={pointsRef} geometry={geometry} material={material} frustumCulled={false} />;
}
