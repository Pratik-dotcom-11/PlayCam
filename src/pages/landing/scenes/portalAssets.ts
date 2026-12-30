import * as THREE from 'three';

/**
 * Procedural geometries, textures, and custom GLSL shaders for the final
 * PlayCam cinematic 3D portal. Zero external asset dependencies.
 */

/**
 * Stepped architectural obsidian-bronze outer ring housing giving the portal
 * real physical mass and catching warm studio reflections.
 */
export function createPortalChassisGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(2.38, -0.36),
    new THREE.Vector2(2.68, -0.36),
    new THREE.Vector2(2.78, -0.26),
    new THREE.Vector2(2.84, 0.0),
    new THREE.Vector2(2.78, 0.26),
    new THREE.Vector2(2.64, 0.34),
    new THREE.Vector2(2.44, 0.34),
    new THREE.Vector2(2.32, 0.18),
    new THREE.Vector2(2.26, 0.0),
    new THREE.Vector2(2.32, -0.2),
    new THREE.Vector2(2.38, -0.36),
  ];
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled curved mechanical fin/vane used inside the portal frame (24 instances)
 * that flares smoothly outward as the portal opens on scroll.
 */
export function createPortalVaneGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.08, 0.0);
  shape.lineTo(0.08, 0.0);
  shape.lineTo(0.04, 0.48);
  shape.lineTo(-0.14, 0.36);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.02);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Precision radial optical dial texture for the subtle rotating glass collar ring.
 */
export function createPortalDialTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    // Outer & inner hairline arcs
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(c, c, 456, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(139, 146, 126, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(c, c, 412, 0, Math.PI * 2);
    ctx.stroke();

    // Fine radial calibration ticks
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const major = i % 10 === 0;
      const mid = i % 5 === 0;
      const r0 = major ? 420 : mid ? 434 : 444;
      const r1 = 456;
      ctx.strokeStyle = major
        ? 'rgba(241, 237, 228, 0.74)'
        : mid
          ? 'rgba(216, 121, 77, 0.52)'
          : 'rgba(168, 163, 152, 0.24)';
      ctx.lineWidth = major ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Highlighted segmented energy arcs
    ctx.strokeStyle = 'rgba(216, 121, 77, 0.78)';
    ctx.lineWidth = 3.5;
    for (let k = 0; k < 3; k++) {
      const start = (k * Math.PI * 2) / 3 + 0.18;
      ctx.beginPath();
      ctx.arc(c, c, 474, start, start + 0.72);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Depth-distorted swirling event-horizon shader for the portal interior core.
 * Keeps the central zone darker for crisp headline/CTA legibility while delivering
 * chromatic radial lensing around the horizon rim.
 */
export function createPortalCoreDistortionMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uOpen: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uOpen;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - vec2(0.5)) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);

        // Gravitational depth swirl distortion growing stronger as portal opens
        float warp = 1.0 / (r + 0.24);
        float swirl = angle + warp * (1.35 + uOpen * 0.85) - uTime * (0.48 + uOpen * 0.28);

        // Concentric depth tunnel rings pulling inward
        float tunnel = sin(warp * 5.2 - uTime * 2.2) * 0.5 + 0.5;
        float rays = pow(abs(sin(swirl * 3.0 + tunnel * 1.4)), 2.8);
        float caustics = sin(swirl * 6.0 - warp * 3.5 + uTime * 1.1) * 0.5 + 0.5;

        // Subtle chromatic dispersion split along the outer event horizon ring
        float dO = (r - 0.86) * 11.0;
        float dI = (r - 0.72) * 9.0;
        float dD = (r - 0.54) * 8.0;
        float horizonOuter = exp(-(dO * dO));
        float horizonInner = exp(-(dI * dI));
        float horizonDeep = exp(-(dD * dD));

        vec3 voidCol = vec3(0.072, 0.066, 0.058);
        vec3 deepUmber = vec3(0.23, 0.16, 0.12);
        vec3 copperGlow = vec3(0.83, 0.48, 0.29);
        vec3 bronzeGlow = vec3(0.64, 0.52, 0.38);
        vec3 ivoryRim = vec3(0.96, 0.92, 0.86);

        // Keep center calm & dark-obsidian for effortless headline/CTA contrast
        float centerMask = smoothstep(0.12, 0.78, r);
        vec3 col = mix(voidCol, deepUmber, tunnel * 0.46 * centerMask);
        col += mix(copperGlow, bronzeGlow, caustics) * rays * 0.34 * centerMask;
        col += copperGlow * horizonInner * (0.4 + uOpen * 0.3);
        col += bronzeGlow * horizonDeep * (0.28 + uOpen * 0.24);
        col += mix(copperGlow, ivoryRim, 0.48) * horizonOuter * (0.56 + uOpen * 0.42);

        // Subtle inner warm ivory pinch at the vanishing point
        float corePin = exp(-r * 6.5) * (0.2 + uOpen * 0.24);
        col += ivoryRim * corePin;

        float edgeFade = smoothstep(1.0, 0.88, r);
        float alpha = (0.74 + 0.26 * centerMask) * edgeFade * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * Soft layered volumetric light tunnel projecting outward from the portal aperture.
 */
export function createPortalVolumetricMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.55);
        float axial = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.65);

        // Slow rotating volumetric god-ray bands
        float shafts = 0.68 + 0.32 * sin(vUv.x * 25.1327 + uTime * 0.42 + vUv.y * 3.0);
        float secondary = 0.82 + 0.18 * cos(vUv.x * 12.5663 - uTime * 0.28);

        vec3 cInner = vec3(0.96, 0.91, 0.82);
        vec3 cOuter = vec3(0.80, 0.47, 0.29);
        vec3 col = mix(cOuter, cInner, vUv.y * 0.4 + 0.3);

        float alpha = fresnel * axial * shafts * secondary * uIntensity * 0.21;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * Pure GPU inward-spiraling particle attraction shader. Particles accelerate
 * from the outer void toward the portal horizon continuously with zero CPU work.
 */
export function createPortalAttractionParticlesMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uOpen: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    },
    vertexShader: /* glsl */ `
      attribute float aAngle;
      attribute float aPhase;
      attribute float aSpeed;
      attribute float aZOffset;
      attribute float aColorMix;

      uniform float uTime;
      uniform float uOpacity;
      uniform float uOpen;
      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vColorMix;
      varying float vProximity;

      void main() {
        // 0 = far outer ring, 1 = pulled into portal center horizon
        float life = fract(aPhase + uTime * aSpeed * (0.65 + uOpen * 0.6));
        float easedIn = pow(life, 1.65);

        float radius = mix(4.6 + aZOffset * 0.45, 0.55, easedIn);
        float theta = aAngle + easedIn * (2.15 + uOpen * 0.85) + uTime * 0.12;
        float z = mix(1.4 + aZOffset, -1.65, easedIn);

        vec3 pos = vec3(cos(theta) * radius, sin(theta) * radius, z);
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float fadeInOut = smoothstep(0.0, 0.16, life) * smoothstep(1.0, 0.78, life);
        vAlpha = fadeInOut * uOpacity;
        vColorMix = aColorMix;
        vProximity = easedIn;

        float size = mix(14.0, 26.0, aColorMix) * (0.8 + 0.5 * fadeInOut);
        gl_PointSize = clamp((size * uPixelRatio) / max(-mvPos.z, 1.2), 1.5, 13.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vColorMix;
      varying float vProximity;

      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float dist = length(d);
        if (dist > 0.5) discard;

        float radial = pow(1.0 - dist * 2.0, 1.9);
        vec3 cCopper = vec3(0.84, 0.49, 0.30);
        vec3 cChampagne = vec3(0.87, 0.76, 0.56);
        vec3 cIvory = vec3(0.96, 0.93, 0.88);

        vec3 col = mix(cCopper, cChampagne, vColorMix);
        col = mix(col, cIvory, smoothstep(0.55, 1.0, vProximity) * 0.58 + smoothstep(0.75, 1.0, radial) * 0.36);
        gl_FragColor = vec4(col, radial * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
