import * as THREE from 'three';

/**
 * Procedural PBR textures, machined optical geometries, and restrained GLSL shaders
 * for the PlayCam hero cinema lens. Zero external asset dependencies.
 */

export interface BrushedMetalMaps {
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
}

export interface OpticalTextures {
  readonly brushed: BrushedMetalMaps;
  readonly knurlBump: THREE.CanvasTexture;
  readonly dialColor: THREE.CanvasTexture;
  readonly frontCapEngraving: THREE.CanvasTexture;
  readonly sensorGrid: THREE.CanvasTexture;
  readonly particleBokeh: THREE.CanvasTexture;
  readonly all: readonly THREE.Texture[];
}

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function makeBrushedMetalMaps(): BrushedMetalMaps {
  const width = 512;
  const height = 128;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, width, height);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 0, width, height);

    for (let y = 0; y < height; y++) {
      const band = deterministicRand(y * 1.73 + 9.2);
      const bumpVal = Math.floor(96 + band * 68);
      const roughVal = Math.floor(46 + band * 48);
      bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      bCtx.fillRect(0, y, width, 1);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(0, y, width, 1);
    }

    // Subtle micro-scratches along lathe turning direction
    for (let i = 0; i < 180; i++) {
      const y = Math.floor(deterministicRand(i * 3.1) * height);
      const x = Math.floor(deterministicRand(i * 7.4) * width);
      const len = 40 + Math.floor(deterministicRand(i * 11.2) * 140);
      const bright = deterministicRand(i * 19.7) > 0.5 ? 200 : 70;
      bCtx.fillStyle = `rgba(${bright},${bright},${bright},0.22)`;
      bCtx.fillRect(x, y, len, 1);
      rCtx.fillStyle = `rgba(${bright},${bright},${bright},0.16)`;
      rCtx.fillRect(x, y, len, 1);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 1);

  return { bumpMap, roughnessMap };
}

function makeKnurlBumpMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = '#363636';
    ctx.fillRect(0, 0, size, size);

    const step = 16;
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 4;

    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }

    // Slight bevel softening via translucent overlay
    ctx.fillStyle = 'rgba(20,20,20,0.18)';
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 2);
  return tex;
}

function makeBarrelDialTexture(): THREE.CanvasTexture {
  const width = 2048;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep warm obsidian anodized base
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1A1916');
    grad.addColorStop(0.5, '#25231E');
    grad.addColorStop(1, '#161512');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle hairline horizontal lathe grooves
    ctx.strokeStyle = 'rgba(241,237,228,0.045)';
    ctx.lineWidth = 1;
    for (let y = 8; y < height; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Precision upper & lower trim hairlines
    ctx.fillStyle = 'rgba(241, 237, 228, 0.28)';
    ctx.fillRect(0, 14, width, 2);
    ctx.fillRect(0, height - 16, width, 2);

    // Fine degree tick marks around the entire barrel
    const totalTicks = 128;
    for (let i = 0; i < totalTicks; i++) {
      const x = (i / totalTicks) * width;
      const isMajor = i % 8 === 0;
      const isMid = i % 4 === 0;
      const tickH = isMajor ? 34 : isMid ? 22 : 12;

      ctx.fillStyle = isMajor
        ? 'rgba(241, 237, 228, 0.88)'
        : isMid
          ? 'rgba(205, 196, 178, 0.52)'
          : 'rgba(139, 146, 126, 0.38)';
      ctx.fillRect(x, 128 - tickH * 0.5, isMajor ? 3 : 1.5, tickH);
    }

    // Aperture & focal engravings
    ctx.font = '600 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const apertureStops = ['1.2', '1.4', '2', '2.8', '4', '5.6', '8', '11', '16'];
    apertureStops.forEach((stop, i) => {
      const x = ((i + 0.5) / apertureStops.length) * (width * 0.48) + width * 0.02;
      ctx.fillStyle = i === 0 ? '#D8794D' : '#F1EDE4';
      ctx.fillText(stop, x, 64);
    });

    const distances = ['0.4m', '0.6', '1.0', '1.5', '2.5', '5m', '10m', '∞'];
    ctx.font = '500 24px "JetBrains Mono", monospace';
    distances.forEach((d, i) => {
      const x = ((i + 0.5) / distances.length) * (width * 0.44) + width * 0.53;
      ctx.fillStyle = '#D9D3C7';
      ctx.fillText(d, x, 194);
    });

    // Subtle burnished copper & champagne index diamonds
    ctx.fillStyle = '#D8794D';
    ctx.fillRect(width * 0.06, 178, 10, 10);
    ctx.fillStyle = '#E4C89E';
    ctx.fillRect(width * 0.51, 56, 8, 8);

    // Clean brand optical signature
    ctx.font = '600 22px "Space Grotesk", sans-serif';
    ctx.fillStyle = 'rgba(241, 237, 228, 0.78)';
    ctx.fillText('PLAYCAM  ·  50MM  ƒ/1.2  ASPHERICAL', width * 0.27, 194);
    ctx.fillText('OPTICAL  ·  MULTI-COATED  ED', width * 0.75, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function makeFrontBezelEngravingTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.43;

    // Fine circular inner ticks
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const major = i % 12 === 0;
      const r0 = r - (major ? 14 : 7);
      const r1 = r + 2;
      ctx.strokeStyle = major ? 'rgba(241, 237, 228, 0.68)' : 'rgba(168, 163, 152, 0.28)';
      ctx.lineWidth = major ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Arc text along top and bottom bezel
    const drawArcText = (text: string, radius: number, startAngle: number, step: number) => {
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(241, 237, 228, 0.72)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < text.length; i++) {
        const angle = startAngle + i * step;
        ctx.save();
        ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
        ctx.rotate(angle + Math.PI / 2);
        ctx.fillText(text[i], 0, 0);
        ctx.restore();
      }
    };

    drawArcText('PLAYCAM  OPTICAL  1:1.2 / 50  ASPHERICAL', size * 0.465, -Math.PI * 0.76, 0.044);
    drawArcText('Ø 77MM  ·  MULTI-COATED  ·  CHROMATIC ED', size * 0.465, Math.PI * 0.24, 0.042);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSensorGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Deep warm illuminated silicon wafer core gradient
    const rg = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.52);
    rg.addColorStop(0, '#FFF6E8');
    rg.addColorStop(0.18, '#E6A073');
    rg.addColorStop(0.45, '#7A4329');
    rg.addColorStop(0.75, '#2E2A22');
    rg.addColorStop(1, '#141310');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, size, size);

    // Subtle precision micro-pixel lattice
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.14)';
    ctx.lineWidth = 1;
    const step = 16;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Concentric optical alignment rings etched into the sensor chamber
    const cx = size / 2;
    const cy = size / 2;
    [64, 118, 174, 224].forEach((radius, idx) => {
      ctx.strokeStyle =
        idx % 2 === 0 ? 'rgba(241, 237, 228, 0.44)' : 'rgba(216, 134, 86, 0.34)';
      ctx.lineWidth = idx === 0 ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Subtle crosshair hairlines
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 210, cy);
    ctx.lineTo(cx - 48, cy);
    ctx.moveTo(cx + 48, cy);
    ctx.lineTo(cx + 210, cy);
    ctx.moveTo(cx, cy - 210);
    ctx.lineTo(cx, cy - 48);
    ctx.moveTo(cx, cy + 48);
    ctx.lineTo(cx, cy + 210);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBokehParticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const c = size / 2;
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0.0, 'rgba(255,248,236,1.0)');
    g.addColorStop(0.28, 'rgba(241,226,204,0.82)');
    g.addColorStop(0.58, 'rgba(216,158,118,0.22)');
    g.addColorStop(0.84, 'rgba(198,176,142,0.06)');
    g.addColorStop(1.0, 'rgba(255,248,236,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createOpticalTextures(): OpticalTextures {
  const brushed = makeBrushedMetalMaps();
  const knurlBump = makeKnurlBumpMap();
  const dialColor = makeBarrelDialTexture();
  const frontCapEngraving = makeFrontBezelEngravingTexture();
  const sensorGrid = makeSensorGridTexture();
  const particleBokeh = makeBokehParticleTexture();

  return {
    brushed,
    knurlBump,
    dialColor,
    frontCapEngraving,
    sensorGrid,
    particleBokeh,
    all: [
      brushed.bumpMap,
      brushed.roughnessMap,
      knurlBump,
      dialColor,
      frontCapEngraving,
      sensorGrid,
      particleBokeh,
    ],
  };
}

/**
 * Stepped cinema lens hood with flared chamfered outer shell and recessed inner light-trap baffle.
 */
export function createLensHoodGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(1.66, -0.34),
    new THREE.Vector2(1.92, -0.34),
    new THREE.Vector2(1.98, -0.26),
    new THREE.Vector2(2.04, 0.22),
    new THREE.Vector2(2.12, 0.36),
    new THREE.Vector2(2.08, 0.42),
    new THREE.Vector2(1.96, 0.42),
    new THREE.Vector2(1.90, 0.30),
    new THREE.Vector2(1.86, 0.14),
    new THREE.Vector2(1.82, 0.04),
    new THREE.Vector2(1.74, -0.10),
    new THREE.Vector2(1.66, -0.24),
    new THREE.Vector2(1.66, -0.34),
  ];
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-stepped machined outer barrel housing with recessed trim channels.
 */
export function createSteppedBarrelGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(1.36, -0.78),
    new THREE.Vector2(1.58, -0.78),
    new THREE.Vector2(1.66, -0.68),
    new THREE.Vector2(1.66, -0.44),
    new THREE.Vector2(1.72, -0.38),
    new THREE.Vector2(1.86, -0.38),
    new THREE.Vector2(1.90, -0.32),
    new THREE.Vector2(1.90, 0.22),
    new THREE.Vector2(1.84, 0.30),
    new THREE.Vector2(1.76, 0.30),
    new THREE.Vector2(1.70, 0.22),
    new THREE.Vector2(1.64, 0.22),
    new THREE.Vector2(1.56, 0.10),
    new THREE.Vector2(1.48, -0.12),
    new THREE.Vector2(1.38, -0.36),
    new THREE.Vector2(1.32, -0.58),
    new THREE.Vector2(1.36, -0.78),
  ];
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rear bayonet mount flange housing seen as the lens rotates and telescopes apart.
 */
export function createRearMountGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.98, -0.34),
    new THREE.Vector2(1.48, -0.34),
    new THREE.Vector2(1.54, -0.26),
    new THREE.Vector2(1.54, 0.04),
    new THREE.Vector2(1.62, 0.12),
    new THREE.Vector2(1.62, 0.26),
    new THREE.Vector2(1.42, 0.28),
    new THREE.Vector2(1.24, 0.18),
    new THREE.Vector2(1.02, 0.04),
    new THREE.Vector2(0.98, -0.34),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Double-curved convex aspheric front meniscus optical element (actual 3D volume).
 */
export function createMeniscusLensGeometry(
  radius: number,
  frontBulge: number,
  backDepth: number,
  thickness: number,
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const segs = 22;

  // Front convex curve (axis -> outer rim)
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = Math.max(0.004, t * radius);
    const z = frontBulge * Math.sqrt(Math.max(0, 1 - t * t * 0.92)) + thickness * 0.5;
    pts.push(new THREE.Vector2(r, z));
  }

  // Ground chamfered glass rim edge
  pts.push(new THREE.Vector2(radius, -thickness * 0.45));

  // Rear concave/flatter meniscus surface (outer rim -> axis)
  for (let i = segs; i >= 0; i--) {
    const t = i / segs;
    const r = Math.max(0.004, t * radius);
    const z = backDepth * Math.sqrt(Math.max(0, 1 - t * t * 0.9)) - thickness * 0.5;
    pts.push(new THREE.Vector2(r, z));
  }

  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Beveled curved cinema iris blade pivoted at its outer hinge pin (0, 0)
 * so rotating each blade around Z genuinely dilates and contracts the aperture.
 */
export function createApertureBladeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.0, 0.0);
  shape.quadraticCurveTo(-0.48, -0.06, -1.06, 0.14);
  shape.quadraticCurveTo(-1.14, 0.36, -0.82, 0.56);
  shape.quadraticCurveTo(-0.32, 0.46, 0.08, 0.22);
  shape.quadraticCurveTo(0.14, 0.10, 0.0, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.011);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom Fresnel thin-film warm coating overlay shader for optical glass elements.
 * Produces restrained burnished-copper, amber, and champagne-ivory grazing reflections.
 */
export function createChromaticGlassShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.28 },
      uOpen: { value: 0.2 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uOpen;

      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec2 vUv;

      void main() {
        float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.45);

        // Delicate warm anti-reflective thin-film interference shift across viewing angle
        float phase = ndotv * 4.0 + uTime * 0.2 + uOpen * 1.0;
        vec3 copperTint = vec3(0.86, 0.50, 0.30);
        vec3 champagneTint = vec3(0.88, 0.77, 0.60);
        vec3 ivoryTint = vec3(0.96, 0.93, 0.87);

        vec3 coat = mix(champagneTint, copperTint, smoothstep(-0.6, 0.6, sin(phase)));
        coat = mix(coat, ivoryTint, smoothstep(0.62, 1.0, fresnel) * 0.52);

        // Subtle sweeping studio reflection arc across the front curve
        float sheen = smoothstep(0.87, 0.995, sin((vUv.x * 6.28318) + uTime * 0.26 - vUv.y * 2.1));
        vec3 col = coat * (0.58 + fresnel * 0.95) + ivoryTint * sheen * 0.28;

        float alpha = (fresnel * 0.82 + 0.035 + sheen * 0.12) * uOpacity;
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
 * Restrained soft volumetric light cone emitted from the illuminated inner optical chamber
 * as the iris opens during scroll.
 */
export function createVolumetricBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uIntensity: { value: 0.0 },
      uTime: { value: 0.0 },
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
      uniform float uIntensity;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        // Soft edge falloff so cone silhouette disappears gracefully
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.85);
        // Smooth axial falloff from bright inner chamber outward into space
        float axial = smoothstep(0.0, 0.22, vUv.y) * pow(1.0 - vUv.y, 1.9);
        float shimmer = 0.9 + 0.1 * sin(vUv.x * 18.84 + uTime * 0.35);

        vec3 inner = vec3(0.97, 0.92, 0.84);
        vec3 outer = vec3(0.82, 0.48, 0.30);
        vec3 col = mix(outer, inner, vUv.y * 0.35 + (1.0 - vUv.y) * 0.55);

        float alpha = edge * axial * shimmer * uIntensity * 0.19;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
