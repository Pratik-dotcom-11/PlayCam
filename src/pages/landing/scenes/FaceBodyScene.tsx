import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { smoothRange } from '../sections';
import type { ScrollState } from '../types';

interface FaceBodySceneProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
}

const HEAD_HOLO_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HEAD_HOLO_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uBaseColor;
  uniform vec3 uRimColor;

  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float ndv = max(dot(viewDir, vNormal), 0.0);
    float fresnel = pow(1.0 - ndv, 2.35);

    // Restrained optical elevation contours + traveling vertical scan band
    float contours = smoothstep(0.92, 0.99, abs(sin(vLocalPos.y * 14.0)));
    float meridians = smoothstep(0.95, 0.995, abs(sin(atan(vLocalPos.x, vLocalPos.z) * 10.0)));
    float scanBand = smoothstep(0.24, 0.0, abs(vLocalPos.y - (fract(uTime * 0.19) * 2.9 - 1.45)));

    vec3 col = mix(uBaseColor, uRimColor, fresnel * 0.85 + scanBand * 0.35);
    col += vec3(0.95, 0.91, 0.84) * (contours * 0.22 + meridians * 0.14 + scanBand * 0.42);

    float alpha = (0.08 + fresnel * 0.56 + contours * 0.12 + meridians * 0.06 + scanBand * 0.28) * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const SOFT_DOT_VERTEX = /* glsl */ `
  uniform float uPixelRatio;
  attribute float aSize;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp((aSize * uPixelRatio * 240.0) / max(-mvPos.z, 0.8), 2.5, 22.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SOFT_DOT_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uColor;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 7.0);
    float halo = pow(1.0 - d, 2.2) * 0.42;
    gl_FragColor = vec4(mix(uColor, vec3(0.98, 0.95, 0.90), core * 0.65), (core + halo) * uOpacity);
  }
`;

// Sculpted facial feature landmarks (relative to head origin)
const FACE_LANDMARKS: readonly (readonly [number, number, number])[] = [
  // Left brow (0-2) + Left eye (3-6)
  [-0.56, 0.42, 0.87], [-0.36, 0.49, 0.97], [-0.18, 0.42, 1.0],
  [-0.5, 0.24, 0.95], [-0.36, 0.29, 0.99], [-0.22, 0.23, 0.98], [-0.36, 0.19, 0.98],
  // Right brow (7-9) + Right eye (10-13)
  [0.18, 0.42, 1.0], [0.36, 0.49, 0.97], [0.56, 0.42, 0.87],
  [0.22, 0.23, 0.98], [0.36, 0.29, 0.99], [0.5, 0.24, 0.95], [0.36, 0.19, 0.98],
  // Nose bridge + tip + alae (14-18)
  [0, 0.36, 1.07], [0, 0.1, 1.15], [0, -0.14, 1.24], [-0.16, -0.18, 1.07], [0.16, -0.18, 1.07],
  // Mouth contour (19-24)
  [-0.32, -0.46, 0.96], [-0.14, -0.39, 1.05], [0, -0.41, 1.08], [0.14, -0.39, 1.05],
  [0.32, -0.46, 0.96], [0, -0.54, 1.03],
  // Jawline & cheekbones (25-31)
  [-0.84, 0.12, 0.44], [-0.74, -0.34, 0.57], [-0.5, -0.74, 0.72], [0, -0.98, 0.88],
  [0.5, -0.74, 0.72], [0.74, -0.34, 0.57], [0.84, 0.12, 0.44],
  // Forehead crown (32-34)
  [0, 0.79, 0.83], [-0.46, 0.73, 0.69], [0.46, 0.73, 0.69],
  // Cheekbone anchors (35-36)
  [-0.58, 0.0, 0.84], [0.58, 0.0, 0.84],
];

// Clean anatomical facial tracking spline connections (zero noisy sphere wireframe)
const FACE_CONTOURS: readonly (readonly [number, number])[] = [
  // Brows
  [0, 1], [1, 2], [7, 8], [8, 9],
  // Eyes
  [3, 4], [4, 5], [5, 6], [6, 3],
  [10, 11], [11, 12], [12, 13], [13, 10],
  // Nose bridge & wings
  [14, 15], [15, 16], [16, 17], [16, 18], [17, 18], [14, 2], [14, 7],
  // Mouth
  [19, 20], [20, 21], [21, 22], [22, 23], [23, 24], [24, 19],
  // Jawline
  [25, 26], [26, 27], [27, 28], [28, 29], [29, 30], [30, 31],
  // Forehead & cheek triangulation
  [33, 32], [32, 34], [33, 0], [34, 9], [32, 14],
  [25, 35], [35, 3], [35, 17], [35, 19], [35, 27],
  [31, 36], [36, 12], [36, 18], [36, 23], [36, 29],
  [19, 27], [23, 29], [24, 28], [16, 21],
];

const BODY_JOINTS: readonly (readonly [number, number, number])[] = [
  [0, 1.56, 0],        // 0 head
  [0, 1.15, 0],        // 1 neck
  [-0.56, 0.96, 0],    // 2 L shoulder
  [0.56, 0.96, 0],     // 3 R shoulder
  [-0.92, 0.34, 0.1],  // 4 L elbow
  [0.92, 0.34, 0.12],  // 5 R elbow
  [-1.12, -0.22, 0.25], // 6 L wrist
  [1.18, 0.14, 0.38],   // 7 R wrist (raised expressive pose)
  [0, 0.48, 0],        // 8 chest/sternum
  [0, -0.06, 0],       // 9 pelvis center
  [-0.34, -0.14, 0],   // 10 L hip
  [0.34, -0.14, 0],    // 11 R hip
  [-0.4, -0.92, 0.1],  // 12 L knee
  [0.42, -0.9, -0.05], // 13 R knee
  [-0.45, -1.68, 0.04], // 14 L ankle
  [0.48, -1.66, 0.06],  // 15 R ankle
];

const BODY_BONES: readonly (readonly [number, number, number])[] = [
  [0, 1, 0.055],
  [1, 2, 0.065], [1, 3, 0.065], [2, 3, 0.058],
  [2, 4, 0.068], [4, 6, 0.052], [3, 5, 0.068], [5, 7, 0.052],
  [1, 8, 0.072], [8, 9, 0.078], [9, 10, 0.062], [9, 11, 0.062], [10, 11, 0.065],
  [10, 12, 0.082], [12, 14, 0.062], [11, 13, 0.082], [13, 15, 0.062],
];

const _up = new THREE.Vector3(0, 1, 0);
const _va = new THREE.Vector3();
const _vb = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1.0, 48, 36);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    y *= 1.24;
    if (y < 0) {
      const jawT = Math.min(1, Math.abs(y) / 1.24);
      x *= 1 - jawT * 0.36;
      z *= 1 - jawT * 0.16;
    }
    z *= 1.05;
    if (z > 0.25) {
      const noseFactor = Math.exp(-x * x * 24) * Math.exp(-(y + 0.04) * (y + 0.04) * 10);
      z += noseFactor * 0.17;
      const browFactor = Math.exp(-x * x * 6) * Math.exp(-(y - 0.42) * (y - 0.42) * 30);
      z += browFactor * 0.065;
      const leftEye = Math.exp(-(x + 0.34) * (x + 0.34) * 26) * Math.exp(-(y - 0.22) * (y - 0.22) * 32);
      const rightEye = Math.exp(-(x - 0.34) * (x - 0.34) * 26) * Math.exp(-(y - 0.22) * (y - 0.22) * 32);
      z -= (leftEye + rightEye) * 0.095;
      const lipFactor = Math.exp(-x * x * 18) * Math.exp(-(y + 0.42) * (y + 0.42) * 38);
      z += lipFactor * 0.055;
    }
    x *= 0.87;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createTaperedLimbGeometry(): THREE.BufferGeometry {
  // Smooth anatomical tapered capsule along +Y axis, unit length
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.5),
    new THREE.Vector2(0.75, -0.44),
    new THREE.Vector2(0.95, -0.18),
    new THREE.Vector2(1.0, 0.12),
    new THREE.Vector2(0.84, 0.42),
    new THREE.Vector2(0.01, 0.5),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.computeVertexNormals();
  return geo;
}

export function FaceBodyScene({ scrollRef }: FaceBodySceneProps) {
  const rootRef = useRef<THREE.Group>(null);
  const headGroupRef = useRef<THREE.Group>(null);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const outerHaloRef = useRef<THREE.Mesh>(null);
  const innerHaloRef = useRef<THREE.Mesh>(null);
  const bodyJointInstRef = useRef<THREE.InstancedMesh>(null);
  const bodyBoneInstRef = useRef<THREE.InstancedMesh>(null);
  const jointHaloInstRef = useRef<THREE.InstancedMesh>(null);
  const floorRingRef = useRef<THREE.Mesh>(null);
  const wasVisibleRef = useRef(false);

  const geometries = useMemo(() => {
    const head = createSculptedHeadGeometry();
    const miniHead = createSculptedHeadGeometry();
    miniHead.scale(0.24, 0.24, 0.24);

    const facePts = new THREE.BufferGeometry();
    const pArr = new Float32Array(FACE_LANDMARKS.length * 3);
    const sArr = new Float32Array(FACE_LANDMARKS.length);
    FACE_LANDMARKS.forEach(([x, y, z], i) => {
      pArr[i * 3] = x;
      pArr[i * 3 + 1] = y;
      pArr[i * 3 + 2] = z;
      // Emphasize eye/nose/lip anchor points
      sArr[i] = i >= 14 && i <= 18 ? 0.13 : i <= 13 ? 0.1 : 0.088;
    });
    facePts.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    facePts.setAttribute('aSize', new THREE.BufferAttribute(sArr, 1));

    const faceLines = new THREE.BufferGeometry();
    const lArr = new Float32Array(FACE_CONTOURS.length * 6);
    FACE_CONTOURS.forEach(([a, b], i) => {
      const la = FACE_LANDMARKS[a];
      const lb = FACE_LANDMARKS[b];
      lArr[i * 6] = la[0];
      lArr[i * 6 + 1] = la[1];
      lArr[i * 6 + 2] = la[2];
      lArr[i * 6 + 3] = lb[0];
      lArr[i * 6 + 4] = lb[1];
      lArr[i * 6 + 5] = lb[2];
    });
    faceLines.setAttribute('position', new THREE.BufferAttribute(lArr, 3));

    const outerHalo = new THREE.TorusGeometry(1.62, 0.014, 16, 108);
    const innerHalo = new THREE.TorusGeometry(1.42, 0.008, 12, 96);
    const bodyJoint = new THREE.SphereGeometry(0.072, 18, 18);
    const jointHalo = new THREE.RingGeometry(0.11, 0.128, 32);
    const limb = createTaperedLimbGeometry();
    const chestRing = new THREE.TorusGeometry(0.46, 0.014, 12, 64);
    const pelvisRing = new THREE.TorusGeometry(0.36, 0.012, 12, 56);
    const floorRing = new THREE.RingGeometry(1.05, 1.11, 72);
    const shadowDisc = new THREE.CircleGeometry(1.85, 56);

    return {
      head,
      miniHead,
      facePts,
      faceLines,
      outerHalo,
      innerHalo,
      bodyJoint,
      jointHalo,
      limb,
      chestRing,
      pelvisRing,
      floorRing,
      shadowDisc,
    };
  }, []);

  const materials = useMemo(() => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    const headHolo = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uBaseColor: { value: new THREE.Color('#3D2B20') },
        uRimColor: { value: new THREE.Color('#CC7E50') },
      },
      vertexShader: HEAD_HOLO_VERTEX,
      fragmentShader: HEAD_HOLO_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const faceLinesMat = new THREE.LineBasicMaterial({
      color: '#DFC59D',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const facePtsMat = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: pixelRatio },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color('#F5EDE0') },
      },
      vertexShader: SOFT_DOT_VERTEX,
      fragmentShader: SOFT_DOT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const outerHaloMat = new THREE.MeshStandardMaterial({
      color: '#CC8255',
      metalness: 0.96,
      roughness: 0.18,
      emissive: '#6E381D',
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.35,
    });

    const innerHaloMat = new THREE.MeshBasicMaterial({
      color: '#E6DAC6',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    // Satin brushed antique bronze limbs
    const limbMat = new THREE.MeshStandardMaterial({
      color: '#5C4A3A',
      metalness: 0.92,
      roughness: 0.24,
      emissive: '#7E4526',
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.2,
    });

    // Sculpted champagne-ivory ceramic/metal joint spheres
    const bodyJointMat = new THREE.MeshStandardMaterial({
      color: '#F1E6D6',
      emissive: '#B8643A',
      emissiveIntensity: 0.34,
      metalness: 0.65,
      roughness: 0.2,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.1,
    });

    const jointHaloMat = new THREE.MeshBasicMaterial({
      color: '#DFC59D',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const guideRingMat = new THREE.MeshStandardMaterial({
      color: '#B9784E',
      metalness: 0.92,
      roughness: 0.26,
      transparent: true,
      opacity: 0,
      envMapIntensity: 2.0,
    });

    const shadowDiscMat = new THREE.MeshStandardMaterial({
      color: '#191714',
      metalness: 0.2,
      roughness: 0.82,
      transparent: true,
      opacity: 0,
      envMapIntensity: 0.45,
    });

    return {
      headHolo,
      faceLinesMat,
      facePtsMat,
      outerHaloMat,
      innerHaloMat,
      limbMat,
      bodyJointMat,
      jointHaloMat,
      guideRingMat,
      shadowDiscMat,
    };
  }, []);

  useEffect(() => {
    const jointInst = bodyJointInstRef.current;
    const boneInst = bodyBoneInstRef.current;
    const haloInst = jointHaloInstRef.current;

    if (jointInst) {
      BODY_JOINTS.forEach(([x, y, z], idx) => {
        const s = idx === 2 || idx === 3 || idx === 8 || idx === 9 ? 1.2 : 0.96;
        _va.set(x, y, z);
        _quat.identity();
        _scale.set(s, s, s);
        _mat4.compose(_va, _quat, _scale);
        jointInst.setMatrixAt(idx, _mat4);
      });
      jointInst.instanceMatrix.needsUpdate = true;
      jointInst.computeBoundingSphere();
    }

    if (haloInst) {
      BODY_JOINTS.forEach(([x, y, z], idx) => {
        const s = idx === 0 ? 0.0 : idx === 6 || idx === 7 ? 1.25 : 0.95;
        _va.set(x, y, z);
        _quat.identity();
        _scale.set(s, s, s);
        _mat4.compose(_va, _quat, _scale);
        haloInst.setMatrixAt(idx, _mat4);
      });
      haloInst.instanceMatrix.needsUpdate = true;
      haloInst.computeBoundingSphere();
    }

    if (boneInst) {
      BODY_BONES.forEach(([aIdx, bIdx, radius], idx) => {
        const a = BODY_JOINTS[aIdx];
        const b = BODY_JOINTS[bIdx];
        _va.set(a[0], a[1], a[2]);
        _vb.set(b[0], b[1], b[2]);
        _mid.addVectors(_va, _vb).multiplyScalar(0.5);
        _dir.subVectors(_vb, _va);
        const len = _dir.length();
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);
        _scale.set(radius, len, radius);
        _mat4.compose(_mid, _quat, _scale);
        boneInst.setMatrixAt(idx, _mat4);
      });
      boneInst.instanceMatrix.needsUpdate = true;
      boneInst.computeBoundingSphere();
    }
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [geometries, materials]);

  useFrame((state, rawDelta) => {
    const root = rootRef.current;
    if (!root) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = scrollRef.current.progress;
    const t = state.clock.elapsedTime;

    // Fade out cleanly before Chapter 04 left-aligned headline enters so the body never overlaps text
    const enter = smoothRange(p, 0.34, 0.395);
    const exit = 1 - smoothRange(p, 0.488, 0.532);
    const visibility = enter * exit;
    const isNowVisible = visibility > 0.004;
    root.visible = isNowVisible;
    if (!isNowVisible) {
      wasVisibleRef.current = false;
      return;
    }

    const headToBody = smoothRange(p, 0.425, 0.478);
    const headAlpha = visibility * (1 - headToBody);
    const bodyAlpha = visibility * headToBody;

    // Keep head & body cleanly positioned beside Chapter 03's right-aligned essay
    const isNarrow = state.viewport.width < 6.8;
    const targetX = isNarrow ? 0 : -Math.min(2.28, Math.max(1.78, state.viewport.width * 0.258));
    const targetY = isNarrow ? 0.65 : 0.05;

    if (!wasVisibleRef.current) {
      root.position.set(targetX, targetY, 0);
      wasVisibleRef.current = true;
    } else {
      root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 3.6, delta);
      root.position.y = THREE.MathUtils.damp(root.position.y, targetY, 3.6, delta);
    }

    materials.headHolo.uniforms.uTime.value = t;
    materials.headHolo.uniforms.uOpacity.value = Math.max(headAlpha, bodyAlpha * 0.88);
    materials.faceLinesMat.opacity = headAlpha * 0.72;
    materials.facePtsMat.uniforms.uOpacity.value = headAlpha * 0.96;
    const liveDpr = state.gl.getPixelRatio();
    if (materials.facePtsMat.uniforms.uPixelRatio.value !== liveDpr) {
      materials.facePtsMat.uniforms.uPixelRatio.value = liveDpr;
    }
    materials.outerHaloMat.opacity = headAlpha * 0.86;
    materials.innerHaloMat.opacity = headAlpha * 0.46;

    if (headGroupRef.current) {
      headGroupRef.current.visible = headAlpha > 0.01;
      headGroupRef.current.rotation.y =
        Math.sin(t * 0.42) * 0.36 + (p - 0.39) * 4.8 + scrollRef.current.pointerX * 0.22;
      headGroupRef.current.rotation.x = Math.cos(t * 0.28) * 0.08 + scrollRef.current.pointerY * 0.1;
      const headScale = (isNarrow ? 0.78 : 0.98) * (1 + headToBody * 0.65);
      headGroupRef.current.scale.setScalar(headScale);
    }

    if (outerHaloRef.current) {
      outerHaloRef.current.rotation.z = t * 0.14;
      outerHaloRef.current.rotation.x = Math.PI * 0.44 + Math.sin(t * 0.32) * 0.08;
    }
    if (innerHaloRef.current) {
      innerHaloRef.current.rotation.z = -t * 0.22;
      innerHaloRef.current.rotation.y = Math.cos(t * 0.36) * 0.26;
    }

    if (bodyGroupRef.current) {
      bodyGroupRef.current.visible = bodyAlpha > 0.01;
      bodyGroupRef.current.rotation.y =
        -0.26 + Math.sin(t * 0.5) * 0.34 + scrollRef.current.pointerX * 0.24;
      const breathe = 1 + Math.sin(t * 1.2) * 0.015;
      const bodyScale = (isNarrow ? 0.7 : 0.92) * (0.78 + headToBody * 0.24) * breathe;
      bodyGroupRef.current.scale.setScalar(bodyScale);

      materials.limbMat.opacity = bodyAlpha * 0.96;
      materials.bodyJointMat.opacity = bodyAlpha * 0.98;
      materials.jointHaloMat.opacity = bodyAlpha * 0.46;
      materials.guideRingMat.opacity = bodyAlpha * 0.72;
      materials.shadowDiscMat.opacity = bodyAlpha * 0.44;
    }

    if (floorRingRef.current) {
      floorRingRef.current.rotation.z = t * 0.1;
    }
  });

  return (
    <group ref={rootRef} name="face_body_tracking" visible={false}>
      <group ref={headGroupRef}>
        <mesh geometry={geometries.head} material={materials.headHolo} renderOrder={1} />
        <lineSegments geometry={geometries.faceLines} material={materials.faceLinesMat} renderOrder={2} />
        <points geometry={geometries.facePts} material={materials.facePtsMat} renderOrder={3} />
        <mesh
          ref={outerHaloRef}
          geometry={geometries.outerHalo}
          material={materials.outerHaloMat}
          position={[0, 0.05, 0]}
        />
        <mesh
          ref={innerHaloRef}
          geometry={geometries.innerHalo}
          material={materials.innerHaloMat}
          rotation={[Math.PI * 0.16, 0.2, 0]}
          position={[0, 0.06, 0]}
        />
      </group>

      <group ref={bodyGroupRef}>
        <instancedMesh
          ref={bodyBoneInstRef}
          args={[geometries.limb, materials.limbMat, BODY_BONES.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
        />
        <instancedMesh
          ref={bodyJointInstRef}
          args={[geometries.bodyJoint, materials.bodyJointMat, BODY_JOINTS.length]}
          frustumCulled={false}
          castShadow
        />
        <instancedMesh
          ref={jointHaloInstRef}
          args={[geometries.jointHalo, materials.jointHaloMat, BODY_JOINTS.length]}
          frustumCulled={false}
        />
        <mesh
          position={[0, 1.56, 0]}
          geometry={geometries.miniHead}
          material={materials.headHolo}
          renderOrder={2}
        />
        <mesh
          position={[0, 0.52, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1.15, 0.62, 1]}
          geometry={geometries.chestRing}
          material={materials.guideRingMat}
        />
        <mesh
          position={[0, -0.06, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1.1, 0.62, 1]}
          geometry={geometries.pelvisRing}
          material={materials.guideRingMat}
        />
        <mesh
          position={[0, -1.795, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={geometries.shadowDisc}
          material={materials.shadowDiscMat}
          receiveShadow
        />
        <mesh
          ref={floorRingRef}
          position={[0, -1.78, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          geometry={geometries.floorRing}
          material={materials.guideRingMat}
        />
      </group>
    </group>
  );
}
