import * as THREE from 'three';

/**
 * Procedural geometry, shaders, and dynamic HUD readout textures for the
 * holographic 3D hand tracking scene. Zero external asset dependencies.
 */

/**
 * Tapered anatomical phalanx bone geometry oriented along +Y from -0.5 to +0.5
 * so instances can be cleanly oriented along any joint-to-joint vector.
 */
export function createAnatomicalBoneGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.68, -0.46),
    new THREE.Vector2(0.92, -0.36),
    new THREE.Vector2(0.74, -0.2),
    new THREE.Vector2(0.58, 0.0),
    new THREE.Vector2(0.66, 0.22),
    new THREE.Vector2(0.84, 0.38),
    new THREE.Vector2(0.62, 0.47),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Slightly fuller outer capsule-like segment representing the translucent
 * holographic surface envelope around each bone segment.
 */
export function createHoloLimbEnvelopeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.52),
    new THREE.Vector2(1.05, -0.44),
    new THREE.Vector2(1.32, -0.24),
    new THREE.Vector2(1.18, 0.0),
    new THREE.Vector2(1.16, 0.28),
    new THREE.Vector2(0.98, 0.46),
    new THREE.Vector2(0.01, 0.54),
  ];
  const geo = new THREE.LatheGeometry(pts, 20);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Translucent holographic Fresnel + sweeping scanline shader material
 * tuned for refined optical depth without excessive neon bloom.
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
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vNormalView = normalize(normalMatrix * normal);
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
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 1.9);

        // Fine subtle optical contour scanlines
        float fineScan = 0.84 + 0.16 * sin(vWorldPos.y * 34.0 - uTime * 3.0);

        // Travelling vertical warm champagne scan band moving cleanly across hand height
        float scanY = mix(-1.8, 2.2, fract(uTime * 0.2 + uScanProgress * 0.35));
        float bandD = (vWorldPos.y - scanY) * 2.6;
        float band = exp(-(bandD * bandD));

        vec3 baseColor = vec3(0.56, 0.34, 0.21);
        vec3 rimColor = vec3(0.95, 0.90, 0.81);
        vec3 bandColor = vec3(0.88, 0.72, 0.48);

        vec3 col = mix(baseColor, rimColor, fresnel * 0.88);
        col = mix(col, bandColor, band * 0.34);
        col *= fineScan;

        float alpha = (0.055 + fresnel * 0.32 + band * 0.2) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  });
}

/**
 * Crisp radial tracking reticle sprite for fingertip & wrist landmark overlays.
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

    // Soft warm ivory & copper reticle glow
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.42);
    grad.addColorStop(0, 'rgba(244, 236, 224, 0.88)');
    grad.addColorStop(0.3, 'rgba(216, 134, 84, 0.36)');
    grad.addColorStop(1, 'rgba(216, 134, 84, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Thin outer dashed arc reticle
    ctx.strokeStyle = 'rgba(224, 198, 158, 0.82)';
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 4; i++) {
      const start = i * (Math.PI / 2) + 0.24;
      const end = (i + 1) * (Math.PI / 2) - 0.24;
      ctx.beginPath();
      ctx.arc(c, c, 44, start, end);
      ctx.stroke();
    }

    // Precision crosshair ticks
    ctx.strokeStyle = 'rgba(241, 237, 228, 0.72)';
    ctx.lineWidth = 1.6;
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

    ctx.strokeStyle = 'rgba(216, 121, 77, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(c, c, 216, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(139, 146, 126, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(c, c, 178, 0, Math.PI * 2);
    ctx.stroke();

    // Fine degree tick marks
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const major = i % 9 === 0;
      const r0 = major ? 190 : 204;
      const r1 = 216;
      ctx.strokeStyle = major ? 'rgba(241, 237, 228, 0.74)' : 'rgba(168, 163, 152, 0.32)';
      ctx.lineWidth = major ? 2.2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Highlighted warm copper arc segments
    ctx.strokeStyle = 'rgba(216, 129, 80, 0.68)';
    ctx.lineWidth = 2.8;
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

    // Subtle dark warm backing plate with minimal corner ticks
    ctx.fillStyle = 'rgba(23, 23, 21, 0.80)';
    ctx.fillRect(6, 6, width - 12, height - 12);

    ctx.strokeStyle = 'rgba(241, 237, 228, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    // Corner brackets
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

    // Label line
    ctx.font = '600 19px "JetBrains Mono", monospace';
    ctx.fillStyle = '#E0C69E';
    ctx.textBaseline = 'top';
    ctx.fillText(code, 20, 18);

    ctx.fillStyle = 'rgba(241, 237, 228, 0.94)';
    ctx.fillText(label, 56, 18);

    // Live coordinates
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
