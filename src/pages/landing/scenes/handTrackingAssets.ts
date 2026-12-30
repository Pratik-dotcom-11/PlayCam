import * as THREE from 'three';

/**
 * Procedural anatomical geometry, smoked-glass x-ray shaders, organic surface
 * textures, and dynamic HUD readout textures for the 3D hand tracking scene.
 * Zero external asset dependencies.
 */

/**
 * Sculpted anatomical phalanx / metacarpal bone geometry oriented along +Y
 * from -0.5 to +0.5 with flared bicondylar epiphyses (knuckle heads), a
 * gently tapered oval diaphysis shaft, and smooth rounded articular caps.
 */
export function createAnatomicalBoneGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.46, -0.49),
    new THREE.Vector2(0.82, -0.44),
    new THREE.Vector2(0.96, -0.36),
    new THREE.Vector2(0.84, -0.26),
    new THREE.Vector2(0.62, -0.14),
    new THREE.Vector2(0.54, 0.0),
    new THREE.Vector2(0.58, 0.16),
    new THREE.Vector2(0.74, 0.29),
    new THREE.Vector2(0.88, 0.39),
    new THREE.Vector2(0.72, 0.46),
    new THREE.Vector2(0.36, 0.495),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  // Subtle anatomical dorsal-palmar flattening so bones read organically rather than cylindrical rods
  geo.scale(1.06, 1.0, 0.8);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sleek contoured soft-tissue envelope wrapping tightly around each bone
 * segment (oriented along +Y from -0.5 to +0.5) for a subtle frosted x-ray
 * silhouette without bulky bloating.
 */
export function createHoloLimbEnvelopeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.54),
    new THREE.Vector2(0.72, -0.49),
    new THREE.Vector2(0.96, -0.36),
    new THREE.Vector2(1.02, -0.12),
    new THREE.Vector2(0.98, 0.14),
    new THREE.Vector2(0.92, 0.38),
    new THREE.Vector2(0.7, 0.5),
    new THREE.Vector2(0.01, 0.55),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.scale(1.05, 1.0, 0.84);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rounded anatomical distal fingertip pad oriented along +Y, slightly fuller
 * on the palmar (+Z) pulp face so fingertips read naturally at close range.
 */
export function createFingertipPadGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.35),
    new THREE.Vector2(0.78, -0.32),
    new THREE.Vector2(0.98, -0.14),
    new THREE.Vector2(0.96, 0.12),
    new THREE.Vector2(0.84, 0.36),
    new THREE.Vector2(0.58, 0.54),
    new THREE.Vector2(0.01, 0.62),
  ];
  const geo = new THREE.LatheGeometry(pts, 22);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    // Flatten dorsal side (-Z) slightly for fingernail seat; round palmar pulp (+Z)
    pos.setZ(i, z < 0 ? z * 0.64 : z * 0.92);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently curved anatomical fingernail plate seated on the dorsal tip face (-Z).
 */
export function createFingernailGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.68, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42);
  geo.rotateX(-Math.PI / 2);
  geo.scale(0.82, 1.15, 0.24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic subtle micro-grain bone/ceramic roughness + bump texture so sculpted
 * phalanges catch warm studio softboxes with lifelike tactile subtlety.
 */
export function createBoneMicroTexture(): {
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d');

  if (rCtx && bCtx) {
    const rImg = rCtx.createImageData(size, size);
    const bImg = bCtx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Subtle longitudinal trabecular/striation pattern matching real bone grain
        const fine = Math.sin(x * 0.62 + Math.sin(y * 0.08) * 1.4) * 0.5 + 0.5;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const noise = hash - Math.floor(hash);
        const micro = fine * 0.45 + noise * 0.55;

        const rVal = Math.round(108 + micro * 58); // linear roughness ~0.42..0.65
        const bVal = Math.round(112 + micro * 36);
        const idx = (y * size + x) * 4;

        rImg.data[idx] = rVal;
        rImg.data[idx + 1] = rVal;
        rImg.data[idx + 2] = rVal;
        rImg.data[idx + 3] = 255;

        bImg.data[idx] = bVal;
        bImg.data[idx + 1] = bVal;
        bImg.data[idx + 2] = bVal;
        bImg.data[idx + 3] = 255;
      }
    }
    rCtx.putImageData(rImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 2);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 2);

  return { roughnessMap, bumpMap };
}

/**
 * Refined smoked-quartz anatomical Fresnel shell shader.
 * Properly supports THREE.InstancedMesh via #ifdef USE_INSTANCING so envelopes
 * wrap each exact finger/palm segment instead of collapsing at the origin, and
 * uses NormalBlending with whisper-quiet ivory rims so overlapping layers never
 * blow out into harsh orange or white panels.
 */
export function createHologramShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uScanProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      void main() {
        vec4 localPos = vec4(position, 1.0);
        vec3 localNormal = normal;

        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNormal = mat3(instanceMatrix) * localNormal;
        #endif

        vec4 worldPos = modelMatrix * localPos;
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vNormalView = normalize(normalMatrix * localNormal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uScanProgress;

      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.35);

        // Delicate travelling ivory x-ray contour pulse (no loud orange banding)
        float scanY = mix(-1.8, 2.2, fract(uTime * 0.14 + uScanProgress * 0.25));
        float bandD = (vWorldPos.y - scanY) * 3.1;
        float band = exp(-(bandD * bandD));

        vec3 coreTint = vec3(0.24, 0.20, 0.17);
        vec3 rimTint = vec3(0.92, 0.88, 0.81);
        vec3 scanTint = vec3(0.84, 0.72, 0.56);

        vec3 col = mix(coreTint, rimTint, fresnel * 0.9);
        col = mix(col, scanTint, band * 0.26 * (0.35 + fresnel * 0.65));

        float alpha = (0.03 + fresnel * 0.26 + band * fresnel * 0.14) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.48));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Crisp radial tracking reticle sprite for fingertip landmark overlays.
 */
export function createLandmarkReticleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.36);
    grad.addColorStop(0, 'rgba(244, 236, 224, 0.68)');
    grad.addColorStop(0.35, 'rgba(216, 152, 108, 0.22)');
    grad.addColorStop(1, 'rgba(216, 152, 108, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Thin outer dashed arc reticle
    ctx.strokeStyle = 'rgba(224, 206, 178, 0.62)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const start = i * (Math.PI / 2) + 0.28;
      const end = (i + 1) * (Math.PI / 2) - 0.28;
      ctx.beginPath();
      ctx.arc(c, c, 44, start, end);
      ctx.stroke();
    }

    // Precision crosshair ticks
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.56)';
    ctx.lineWidth = 1.4;
    const t0 = 49;
    const t1 = 58;
    ctx.beginPath();
    ctx.moveTo(c - t1, c);
    ctx.lineTo(c - t0, c);
    ctx.moveTo(c + t0, c);
    ctx.lineTo(c + t1, c);
    ctx.moveTo(c, c - t1);
    ctx.lineTo(c, c - t0);
    ctx.moveTo(c, c + t0);
    ctx.lineTo(c, c + t1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Precision graduated wrist calibration ring texture hovering beneath landmark 0.
 */
export function createWristDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const c = size / 2;
    ctx.clearRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(216, 121, 77, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(c, c, 216, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(139, 146, 126, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(c, c, 178, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 9 === 0;
      const r0 = major ? 190 : 204;
      const r1 = 216;
      ctx.strokeStyle = major ? 'rgba(241, 237, 228, 0.68)' : 'rgba(168, 163, 152, 0.28)';
      ctx.lineWidth = major ? 2.0 : 1.1;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(216, 129, 80, 0.54)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(c, c, 232, -0.45, 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c, c, 232, Math.PI - 0.55, Math.PI + 0.45);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CoordLabelResource {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D | null;
  readonly texture: THREE.CanvasTexture;
  readonly code: string;
  readonly label: string;
  update: (x: number, y: number, z: number) => void;
}

/**
 * Dynamic crisp coordinate readout sprite texture showing live tracked (x, y, z)
 * landmark coordinates in a minimal technical micro-layout.
 */
export function createCoordLabelResource(code: string, label: string): CoordLabelResource {
  const width = 320;
  const height = 84;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  let lastText = '';

  const draw = (x: number, y: number, z: number) => {
    if (!ctx) return;
    const fmt = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`;
    const nextText = `X ${fmt(x)}  Y ${fmt(y)}  Z ${fmt(z)}`;
    if (nextText === lastText) return;
    lastText = nextText;
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(23, 23, 21, 0.80)';
    ctx.fillRect(6, 6, width - 12, height - 12);

    ctx.strokeStyle = 'rgba(241, 237, 228, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    ctx.strokeStyle = 'rgba(216, 121, 77, 0.9)';
    ctx.lineWidth = 2.5;
    const b = 12;
    ctx.beginPath();
    ctx.moveTo(6, 6 + b);
    ctx.lineTo(6, 6);
    ctx.lineTo(6 + b, 6);
    ctx.moveTo(width - 6 - b, height - 6);
    ctx.lineTo(width - 6, height - 6);
    ctx.lineTo(width - 6, height - 6 - b);
    ctx.stroke();

    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.fillStyle = '#E0C69E';
    ctx.textBaseline = 'top';
    ctx.fillText(code, 20, 18);

    ctx.fillStyle = 'rgba(241, 237, 228, 0.94)';
    ctx.fillText(label, 56, 18);

    ctx.font = '500 17px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(168, 163, 152, 0.94)';
    ctx.fillText(nextText, 20, 48);

    texture.needsUpdate = true;
  };

  draw(0, 0, 0);

  return {
    canvas,
    ctx,
    texture,
    code,
    label,
    update: draw,
  };
}
