import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  AirCanvasObject,
  AirCreativeCanvasState,
  AirCursorCoordinates,
} from '../../../airspace';
import { probeWebGLCapabilities } from '../../../graphics';

interface AirCreativeCanvas3DProps {
  readonly canvasState: AirCreativeCanvasState;
  readonly cursor: AirCursorCoordinates;
  readonly handsFreeActive: boolean;
  readonly reducedMotion?: boolean;
  readonly onSelectObject: (id: string | null) => void;
  readonly onUpdateObject: (
    id: string,
    patch: Partial<Pick<AirCanvasObject, 'color' | 'position' | 'rotation' | 'scale'>>,
  ) => void;
}

const TRAIL_COUNT = 96;

interface SharedAssets {
  readonly darkMat: THREE.MeshStandardMaterial;
  readonly ivoryMat: THREE.MeshStandardMaterial;
  readonly selectRingMat: THREE.MeshBasicMaterial;
  readonly sphereCoreGeo: THREE.SphereGeometry;
  readonly torusOuterGeo: THREE.TorusGeometry;
  readonly torusInnerGeo: THREE.TorusGeometry;
  readonly satelliteGeo: THREE.SphereGeometry;
  readonly selectRingGeo: THREE.TorusGeometry;
  dispose: () => void;
}

function createSharedAssets(): SharedAssets {
  const darkMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#24231F'),
    roughness: 0.54,
    metalness: 0.68,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F1EDE4'),
    roughness: 0.44,
    metalness: 0.18,
  });
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#C6D47B'),
    transparent: true,
    opacity: 0.88,
  });
  const sphereCoreGeo = new THREE.SphereGeometry(0.38, 24, 20);
  const torusOuterGeo = new THREE.TorusGeometry(0.72, 0.04, 14, 56);
  const torusInnerGeo = new THREE.TorusGeometry(0.56, 0.022, 10, 48);
  const satelliteGeo = new THREE.SphereGeometry(0.085, 14, 14);
  const selectRingGeo = new THREE.TorusGeometry(0.84, 0.016, 8, 56);

  return {
    darkMat,
    ivoryMat,
    selectRingMat,
    sphereCoreGeo,
    torusOuterGeo,
    torusInnerGeo,
    satelliteGeo,
    selectRingGeo,
    dispose: () => {
      darkMat.dispose();
      ivoryMat.dispose();
      selectRingMat.dispose();
      sphereCoreGeo.dispose();
      torusOuterGeo.dispose();
      torusInnerGeo.dispose();
      satelliteGeo.dispose();
      selectRingGeo.dispose();
    },
  };
}

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    room.dispose();
    pmrem.dispose();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget.dispose();
    };
  }, [gl, scene]);

  return null;
}

const SculptureModel = memo(function SculptureModel({
  obj,
  selected,
  reducedMotion,
  shared,
  onSelect,
}: {
  readonly obj: AirCanvasObject;
  readonly selected: boolean;
  readonly reducedMotion: boolean;
  readonly shared: SharedAssets;
  readonly onSelect: (id: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const accentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color),
        roughness: 0.3,
        metalness: 0.52,
      }),
    [obj.color],
  );

  useEffect(() => {
    return () => {
      accentMat.dispose();
    };
  }, [accentMat]);

  useFrame((state, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const clamped = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const bob = reducedMotion ? 0 : Math.sin(t * 1.05 + obj.position[0] * 1.7) * 0.042;
    const yawSway = !reducedMotion && selected ? Math.sin(t * 0.75) * 0.07 : 0;

    g.position.set(obj.position[0], obj.position[1] + bob, obj.position[2]);
    g.rotation.set(obj.rotation[0], obj.rotation[1] + yawSway, obj.rotation[2]);

    const s = obj.scale;
    const k = reducedMotion ? 1 : 1 - Math.exp(-9 * clamped);
    g.scale.set(
      g.scale.x + (s - g.scale.x) * k,
      g.scale.y + (s - g.scale.y) * k,
      g.scale.z + (s - g.scale.z) * k,
    );
  });

  const handleClick = (e: { stopPropagation: () => void }) => {
    e.stopPropagation();
    onSelect(obj.id);
  };

  return (
    <group
      ref={groupRef}
      position={[obj.position[0], obj.position[1], obj.position[2]]}
      onClick={handleClick}
    >
      {obj.kind === 'orbital' && (
        <>
          <mesh geometry={shared.sphereCoreGeo} material={shared.darkMat} />
          <mesh
            geometry={shared.torusOuterGeo}
            material={accentMat}
            rotation={[Math.PI * 0.32, 0.2, 0]}
          />
          <mesh
            geometry={shared.torusInnerGeo}
            material={shared.ivoryMat}
            rotation={[-Math.PI * 0.26, Math.PI * 0.35, 0]}
          />
          <mesh geometry={shared.satelliteGeo} material={accentMat} position={[0.72, 0, 0]} />
        </>
      )}

      {obj.kind === 'monolith' && (
        <>
          <mesh material={shared.darkMat} position={[0, -0.48, 0]}>
            <cylinderGeometry args={[0.52, 0.62, 0.14, 24]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.08, 0]}>
            <boxGeometry args={[0.56, 1.02, 0.34]} />
          </mesh>
          <mesh material={shared.ivoryMat} position={[0, 0.16, 0.19]}>
            <boxGeometry args={[0.14, 0.68, 0.05]} />
          </mesh>
          <mesh material={shared.darkMat} position={[0, 0.64, 0]}>
            <boxGeometry args={[0.42, 0.1, 0.26]} />
          </mesh>
        </>
      )}

      {obj.kind === 'prism' && (
        <>
          <mesh material={accentMat} position={[0, 0.05, 0]}>
            <octahedronGeometry args={[0.58, 0]} />
          </mesh>
          <mesh
            geometry={shared.torusInnerGeo}
            material={shared.ivoryMat}
            scale={[1.32, 1.32, 1]}
            rotation={[Math.PI / 2, 0, 0]}
          />
          <mesh material={shared.darkMat} position={[0, -0.62, 0]}>
            <cylinderGeometry args={[0.26, 0.38, 0.12, 6]} />
          </mesh>
        </>
      )}

      {obj.kind === 'beacon' && (
        <>
          <mesh material={shared.darkMat} position={[0, -0.44, 0]}>
            <cylinderGeometry args={[0.46, 0.56, 0.18, 24]} />
          </mesh>
          <mesh material={shared.ivoryMat} position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.16, 0.24, 0.72, 20]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.26, 20, 16]} />
          </mesh>
          <mesh
            geometry={shared.torusInnerGeo}
            material={accentMat}
            position={[0, 0.44, 0]}
            scale={[0.82, 0.82, 1]}
            rotation={[Math.PI / 2, 0, 0]}
          />
        </>
      )}

      {obj.kind === 'helix' && (
        <>
          <mesh material={shared.darkMat} position={[0, -0.42, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.96, 16]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.3, 0]} rotation={[0.4, 0, 0.25]}>
            <torusGeometry args={[0.46, 0.05, 12, 40]} />
          </mesh>
          <mesh material={shared.ivoryMat} position={[0, 0, 0]} rotation={[-0.35, 0.6, -0.2]}>
            <torusGeometry args={[0.42, 0.038, 12, 40]} />
          </mesh>
          <mesh material={accentMat} position={[0, -0.28, 0]} rotation={[0.45, -0.5, 0.2]}>
            <torusGeometry args={[0.38, 0.032, 12, 40]} />
          </mesh>
        </>
      )}

      {selected && (
        <mesh
          geometry={shared.selectRingGeo}
          material={shared.selectRingMat}
          position={[0, -0.72, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
      )}
    </group>
  );
});

function ParticleTrails({
  enabled,
  reducedMotion,
  cursorRef,
  activeObjectRef,
  burstCount,
}: {
  readonly enabled: boolean;
  readonly reducedMotion: boolean;
  readonly cursorRef: React.RefObject<AirCursorCoordinates>;
  readonly activeObjectRef: React.RefObject<AirCanvasObject | undefined>;
  readonly burstCount: number;
}) {
  const pointsRef = useRef<THREE.Points | null>(null);
  const headRef = useRef(0);
  const lastBurstRef = useRef(burstCount);

  const { geometry, material, velocities } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(TRAIL_COUNT * 3);
    const vels = new Float32Array(TRAIL_COUNT * 3);
    for (let i = 0; i < TRAIL_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 4;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 2.2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
      vels[i * 3] = (Math.random() - 0.5) * 0.22;
      vels[i * 3 + 1] = Math.random() * 0.18 + 0.04;
      vels[i * 3 + 2] = (Math.random() - 0.5) * 0.22;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color('#D8A256'),
      size: 0.055,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: geo, material: mat, velocities: vels };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    if (!enabled || reducedMotion || !pointsRef.current) return;
    const clamped = Math.min(delta, 0.05);
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const cursor = cursorRef.current;
    const activeObject = activeObjectRef.current;

    const anchorX = cursor.active
      ? (cursor.normalizedPoint.x - 0.5) * 5.2
      : activeObject
        ? activeObject.position[0]
        : 0;
    const anchorY = cursor.active
      ? (0.5 - cursor.normalizedPoint.y) * 3.1
      : activeObject
        ? activeObject.position[1]
        : 0;
    const anchorZ = activeObject ? activeObject.position[2] : 0;

    const emitCount = lastBurstRef.current !== burstCount ? 18 : cursor.active ? 2 : 1;
    lastBurstRef.current = burstCount;
    for (let k = 0; k < emitCount; k++) {
      const idx = headRef.current % TRAIL_COUNT;
      headRef.current += 1;
      arr[idx * 3] = anchorX + (Math.random() - 0.5) * (emitCount > 4 ? 0.5 : 0.2);
      arr[idx * 3 + 1] = anchorY + (Math.random() - 0.5) * (emitCount > 4 ? 0.5 : 0.2);
      arr[idx * 3 + 2] = anchorZ + (Math.random() - 0.5) * 0.24;
      velocities[idx * 3] = (Math.random() - 0.5) * (emitCount > 4 ? 1.25 : 0.3);
      velocities[idx * 3 + 1] = (Math.random() - 0.2) * (emitCount > 4 ? 1.15 : 0.28);
      velocities[idx * 3 + 2] = (Math.random() - 0.5) * 0.3;
    }

    for (let i = 0; i < TRAIL_COUNT; i++) {
      arr[i * 3] += velocities[i * 3] * clamped;
      arr[i * 3 + 1] += velocities[i * 3 + 1] * clamped;
      arr[i * 3 + 2] += velocities[i * 3 + 2] * clamped;
      velocities[i * 3] *= 0.96;
      velocities[i * 3 + 1] *= 0.96;
      velocities[i * 3 + 2] *= 0.96;
    }

    attr.needsUpdate = true;
  });

  if (!enabled || reducedMotion) return null;
  return <points ref={pointsRef} geometry={geometry} material={material} />;
}

function StageFloor() {
  const resources = useMemo(() => {
    const ringGeo = new THREE.TorusGeometry(2.1, 0.011, 8, 84);
    const outerGeo = new THREE.TorusGeometry(3.35, 0.009, 8, 108);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#8B927E'),
      transparent: true,
      opacity: 0.24,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#D8794D'),
      transparent: true,
      opacity: 0.14,
    });
    const grid = new THREE.GridHelper(9, 18, '#8B927E', '#3A3832');
    grid.position.set(0, -0.02, 0);
    return { ringGeo, outerGeo, ringMat, outerMat, grid };
  }, []);

  useEffect(() => {
    return () => {
      resources.ringGeo.dispose();
      resources.outerGeo.dispose();
      resources.ringMat.dispose();
      resources.outerMat.dispose();
      resources.grid.geometry.dispose();
      const mat = resources.grid.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat.dispose();
    };
  }, [resources]);

  return (
    <group position={[0, -1.25, 0]}>
      <mesh geometry={resources.ringGeo} material={resources.ringMat} rotation={[Math.PI / 2, 0, 0]} />
      <mesh geometry={resources.outerGeo} material={resources.outerMat} rotation={[Math.PI / 2, 0, 0]} />
      <primitive object={resources.grid} />
    </group>
  );
}

function SceneContent({
  canvasState,
  cursorRef,
  reducedMotion,
  onSelectObject,
}: {
  readonly canvasState: AirCreativeCanvasState;
  readonly cursorRef: React.RefObject<AirCursorCoordinates>;
  readonly reducedMotion: boolean;
  readonly onSelectObject: (id: string | null) => void;
}) {
  const shared = useMemo(() => createSharedAssets(), []);
  const activeObjectRef = useRef<AirCanvasObject | undefined>(undefined);
  activeObjectRef.current = canvasState.objects.find((o) => o.id === canvasState.selectedObjectId);

  useEffect(() => {
    return () => {
      shared.dispose();
    };
  }, [shared]);

  return (
    <>
      <StudioEnvironment />
      <fog attach="fog" args={['#171715', 8, 22]} />
      <hemisphereLight args={['#F1EDE4', '#24231F', 0.72]} />
      <directionalLight position={[4.5, 5.5, 4.5]} intensity={1.35} color="#FFF4E4" />
      <directionalLight position={[-4.5, 2.2, -3.5]} intensity={0.55} color="#8B927E" />
      <pointLight position={[0, 2.4, 2.5]} intensity={0.42} color="#D8794D" distance={10} />

      <StageFloor />

      {canvasState.objects.map((obj) => (
        <SculptureModel
          key={obj.id}
          obj={obj}
          selected={obj.id === canvasState.selectedObjectId}
          reducedMotion={reducedMotion}
          shared={shared}
          onSelect={onSelectObject}
        />
      ))}

      <ParticleTrails
        enabled={canvasState.particleTrailsEnabled}
        reducedMotion={reducedMotion}
        cursorRef={cursorRef}
        activeObjectRef={activeObjectRef}
        burstCount={canvasState.trailBurstCount}
      />
    </>
  );
}

/**
 * Interactive 2D architectural fallback when WebGL is unavailable or software-rendered.
 */
function FallbackCanvas2D({
  canvasState,
  onSelectObject,
  onUpdateObject,
}: Pick<AirCreativeCanvas3DProps, 'canvasState' | 'onSelectObject' | 'onUpdateObject'>) {
  return (
    <div className="relative h-full w-full flex items-center justify-center p-4">
      <div className="relative w-full max-w-3xl h-[60vh] border border-[rgba(241,237,228,0.12)] bg-[#171715]/75 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(139,146,126,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(139,146,126,0.22) 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        <span className="absolute top-3 left-4 font-mono text-[10px] text-[#8B927E]">
          2D spatial stage
        </span>
        {canvasState.objects.map((obj) => {
          const leftPct = 50 + (obj.position[0] / 3.4) * 38;
          const topPct = 50 - (obj.position[1] / 2.2) * 34;
          const selected = obj.id === canvasState.selectedObjectId;
          const sizePx = Math.round(60 * obj.scale);
          return (
            <button
              key={obj.id}
              type="button"
              onClick={() => onSelectObject(obj.id)}
              onDoubleClick={() =>
                onUpdateObject(obj.id, {
                  rotation: [obj.rotation[0], obj.rotation[1] + 0.5, obj.rotation[2]],
                })
              }
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${sizePx}px`,
                height: `${sizePx}px`,
                transform: `translate(-50%, -50%) rotate(${Math.round((obj.rotation[1] * 180) / Math.PI)}deg)`,
                backgroundColor: obj.color,
              }}
              className={`absolute flex items-center justify-center border transition-[border-color,box-shadow] cursor-pointer ${
                obj.kind === 'orbital' || obj.kind === 'beacon'
                  ? 'rounded-full'
                  : 'rounded-none'
              } ${
                selected
                  ? 'border-[#C6D47B] ring-2 ring-[#C6D47B]/45'
                  : 'border-[#F1EDE4]/28 hover:border-[#F1EDE4]/70'
              }`}
              title={`${obj.name} (${obj.kind})`}
            >
              <span className="text-[10px] font-medium text-[#171715] px-1 truncate max-w-full">
                {obj.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AirCreativeCanvas3DInner({
  canvasState,
  cursor,
  reducedMotion = false,
  onSelectObject,
  onUpdateObject,
}: AirCreativeCanvas3DProps) {
  const [capabilities] = useState(() => probeWebGLCapabilities());
  const [contextLost, setContextLost] = useState(false);
  const cursorRef = useRef<AirCursorCoordinates>(cursor);
  cursorRef.current = cursor;
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  if (!capabilities.supported || capabilities.isSoftwareRenderer || contextLost) {
    return (
      <FallbackCanvas2D
        canvasState={canvasState}
        onSelectObject={onSelectObject}
        onUpdateObject={onUpdateObject}
      />
    );
  }

  return (
    <div className="relative h-full w-full pointer-events-auto">
      <Canvas
        dpr={[1, Math.min(capabilities.recommendedPixelRatio, 1.5)]}
        camera={{ fov: 42, near: 0.1, far: 48, position: [0, 0.85, 6.2] }}
        gl={{
          antialias: capabilities.antialias,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onPointerMissed={() => onSelectObject(null)}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          const onLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
          };
          gl.domElement.addEventListener('webglcontextlost', onLost, false);
          cleanupRef.current?.();
          cleanupRef.current = () => {
            gl.domElement.removeEventListener('webglcontextlost', onLost, false);
          };
        }}
      >
        <SceneContent
          canvasState={canvasState}
          cursorRef={cursorRef}
          reducedMotion={reducedMotion}
          onSelectObject={onSelectObject}
        />
      </Canvas>
    </div>
  );
}

export const AirCreativeCanvas3D = memo(AirCreativeCanvas3DInner);
