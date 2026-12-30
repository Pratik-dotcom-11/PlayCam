import { Canvas, useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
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
  readonly onSelectObject: (id: string | null) => void;
  readonly onUpdateObject: (
    id: string,
    patch: Partial<Pick<AirCanvasObject, 'color' | 'position' | 'rotation' | 'scale'>>,
  ) => void;
}

const TRAIL_COUNT = 120;

function SculptureModel({
  obj,
  selected,
  onSelect,
}: {
  readonly obj: AirCanvasObject;
  readonly selected: boolean;
  readonly onSelect: (id: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const accentMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(obj.color),
        roughness: 0.34,
        metalness: 0.42,
      }),
    [obj.color],
  );
  const darkMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#24231F'),
        roughness: 0.56,
        metalness: 0.65,
      }),
    [],
  );
  const ivoryMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color('#F1EDE4'),
        roughness: 0.48,
        metalness: 0.15,
      }),
    [],
  );
  const selectRingMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#C6D47B'),
        transparent: true,
        opacity: 0.85,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      accentMat.dispose();
      darkMat.dispose();
      ivoryMat.dispose();
      selectRingMat.dispose();
    };
  }, [accentMat, darkMat, ivoryMat, selectRingMat]);

  useFrame((state, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const clamped = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    g.position.set(
      obj.position[0],
      obj.position[1] + Math.sin(t * 1.1 + obj.position[0] * 1.7) * 0.05,
      obj.position[2],
    );
    g.rotation.set(
      obj.rotation[0],
      obj.rotation[1] + (selected ? Math.sin(t * 0.8) * 0.08 : 0),
      obj.rotation[2],
    );
    const s = obj.scale;
    g.scale.set(
      THREE.MathUtils.lerp(g.scale.x, s, Math.min(1, clamped * 8)),
      THREE.MathUtils.lerp(g.scale.y, s, Math.min(1, clamped * 8)),
      THREE.MathUtils.lerp(g.scale.z, s, Math.min(1, clamped * 8)),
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
          <mesh material={darkMat} castShadow>
            <sphereGeometry args={[0.38, 28, 24]} />
          </mesh>
          <mesh material={accentMat} rotation={[Math.PI * 0.32, 0.2, 0]}>
            <torusGeometry args={[0.72, 0.042, 16, 64]} />
          </mesh>
          <mesh material={ivoryMat} rotation={[-Math.PI * 0.26, Math.PI * 0.35, 0]}>
            <torusGeometry args={[0.56, 0.022, 12, 56]} />
          </mesh>
          <mesh material={accentMat} position={[0.72, 0, 0]}>
            <sphereGeometry args={[0.09, 16, 16]} />
          </mesh>
        </>
      )}

      {obj.kind === 'monolith' && (
        <>
          <mesh material={darkMat} position={[0, -0.48, 0]}>
            <cylinderGeometry args={[0.52, 0.62, 0.14, 24]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.08, 0]}>
            <boxGeometry args={[0.56, 1.02, 0.34]} />
          </mesh>
          <mesh material={ivoryMat} position={[0, 0.16, 0.19]}>
            <boxGeometry args={[0.14, 0.68, 0.05]} />
          </mesh>
          <mesh material={darkMat} position={[0, 0.64, 0]}>
            <boxGeometry args={[0.42, 0.1, 0.26]} />
          </mesh>
        </>
      )}

      {obj.kind === 'prism' && (
        <>
          <mesh material={accentMat} position={[0, 0.05, 0]}>
            <octahedronGeometry args={[0.58, 0]} />
          </mesh>
          <mesh material={ivoryMat} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.74, 0.018, 10, 48]} />
          </mesh>
          <mesh material={darkMat} position={[0, -0.62, 0]}>
            <cylinderGeometry args={[0.26, 0.38, 0.12, 6]} />
          </mesh>
        </>
      )}

      {obj.kind === 'beacon' && (
        <>
          <mesh material={darkMat} position={[0, -0.44, 0]}>
            <cylinderGeometry args={[0.46, 0.56, 0.18, 24]} />
          </mesh>
          <mesh material={ivoryMat} position={[0, -0.02, 0]}>
            <cylinderGeometry args={[0.16, 0.24, 0.72, 20]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.26, 24, 20]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.44, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.46, 0.022, 10, 48]} />
          </mesh>
        </>
      )}

      {obj.kind === 'helix' && (
        <>
          <mesh material={darkMat} position={[0, -0.42, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.96, 16]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.3, 0]} rotation={[0.4, 0, 0.25]}>
            <torusGeometry args={[0.46, 0.055, 14, 48]} />
          </mesh>
          <mesh material={ivoryMat} position={[0, 0, 0]} rotation={[-0.35, 0.6, -0.2]}>
            <torusGeometry args={[0.42, 0.042, 14, 48]} />
          </mesh>
          <mesh material={accentMat} position={[0, -0.28, 0]} rotation={[0.45, -0.5, 0.2]}>
            <torusGeometry args={[0.38, 0.036, 14, 48]} />
          </mesh>
        </>
      )}

      {selected && (
        <mesh
          material={selectRingMat}
          position={[0, -0.72, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[0.84, 0.018, 10, 64]} />
        </mesh>
      )}
    </group>
  );
}

function ParticleTrails({
  enabled,
  cursor,
  activeObject,
  burstCount,
}: {
  readonly enabled: boolean;
  readonly cursor: AirCursorCoordinates;
  readonly activeObject: AirCanvasObject | undefined;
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
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1.6;
      vels[i * 3] = (Math.random() - 0.5) * 0.25;
      vels[i * 3 + 1] = Math.random() * 0.22 + 0.06;
      vels[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color('#D8A256'),
      size: 0.065,
      transparent: true,
      opacity: 0.72,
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
    if (!enabled || !pointsRef.current) return;
    const clamped = Math.min(delta, 0.05);
    const attr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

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

    // Emit fresh particle(s) near the active cursor or selected sculpture
    const emitCount = lastBurstRef.current !== burstCount ? 22 : cursor.active ? 2 : 1;
    lastBurstRef.current = burstCount;
    for (let k = 0; k < emitCount; k++) {
      const idx = headRef.current % TRAIL_COUNT;
      headRef.current += 1;
      arr[idx * 3] = anchorX + (Math.random() - 0.5) * (emitCount > 4 ? 0.55 : 0.22);
      arr[idx * 3 + 1] = anchorY + (Math.random() - 0.5) * (emitCount > 4 ? 0.55 : 0.22);
      arr[idx * 3 + 2] = anchorZ + (Math.random() - 0.5) * 0.28;
      velocities[idx * 3] = (Math.random() - 0.5) * (emitCount > 4 ? 1.4 : 0.36);
      velocities[idx * 3 + 1] = (Math.random() - 0.2) * (emitCount > 4 ? 1.3 : 0.32);
      velocities[idx * 3 + 2] = (Math.random() - 0.5) * 0.36;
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

  if (!enabled) return null;
  return <points ref={pointsRef} geometry={geometry} material={material} />;
}

function StageFloor() {
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#8B927E'),
        transparent: true,
        opacity: 0.26,
      }),
    [],
  );
  const outerMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#D8794D'),
        transparent: true,
        opacity: 0.16,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      ringMat.dispose();
      outerMat.dispose();
    };
  }, [ringMat, outerMat]);

  return (
    <group position={[0, -1.25, 0]}>
      <mesh material={ringMat} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.1, 0.012, 8, 96]} />
      </mesh>
      <mesh material={outerMat} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[3.35, 0.01, 8, 120]} />
      </mesh>
      <gridHelper args={[9, 18, '#8B927E', '#3A3832']} position={[0, -0.02, 0]} />
    </group>
  );
}

/**
 * Interactive 2D fallback used when WebGL is unavailable or software-rendered.
 */
function FallbackCanvas2D({
  canvasState,
  onSelectObject,
  onUpdateObject,
}: Omit<AirCreativeCanvas3DProps, 'cursor' | 'handsFreeActive'>) {
  return (
    <div className="relative h-full w-full flex items-center justify-center">
      <div className="relative w-full max-w-3xl h-[62vh] rounded-3xl border border-[#F1EDE4]/12 bg-[#171715]/60 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(139,146,126,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(139,146,126,0.22) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <span className="absolute top-3 left-4 text-[10px] uppercase tracking-[0.2em] text-[#8B927E]">
          2D Spatial Stage Fallback
        </span>
        {canvasState.objects.map((obj) => {
          const leftPct = 50 + (obj.position[0] / 3.4) * 38;
          const topPct = 50 - (obj.position[1] / 2.2) * 34;
          const selected = obj.id === canvasState.selectedObjectId;
          const sizePx = Math.round(62 * obj.scale);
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
              className={`absolute flex items-center justify-center border transition-all cursor-pointer ${
                obj.kind === 'orbital' || obj.kind === 'beacon'
                  ? 'rounded-full'
                  : obj.kind === 'prism'
                    ? 'rounded-lg rotate-45'
                    : 'rounded-xl'
              } ${
                selected
                  ? 'border-[#C6D47B] ring-4 ring-[#C6D47B]/35'
                  : 'border-[#F1EDE4]/30 hover:border-[#F1EDE4]/70'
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
  onSelectObject,
  onUpdateObject,
}: AirCreativeCanvas3DProps) {
  const [capabilities] = useState(() => probeWebGLCapabilities());
  const [contextLost, setContextLost] = useState(false);

  const activeObject = useMemo(
    () => canvasState.objects.find((o) => o.id === canvasState.selectedObjectId),
    [canvasState.objects, canvasState.selectedObjectId],
  );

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
        camera={{ fov: 42, near: 0.1, far: 60, position: [0, 0.85, 6.2] }}
        gl={{
          antialias: capabilities.antialias,
          alpha: true,
          powerPreference: 'high-performance',
        }}
        onPointerMissed={() => onSelectObject(null)}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault();
              setContextLost(true);
            },
            false,
          );
        }}
      >
        <ambientLight intensity={0.42} color="#F1EDE4" />
        <hemisphereLight args={['#F1EDE4', '#24231F', 0.65]} />
        <directionalLight position={[4.5, 5.5, 4.5]} intensity={1.35} color="#FFF4E4" />
        <directionalLight position={[-4.5, 2.2, -3.5]} intensity={0.55} color="#8B927E" />
        <pointLight position={[0, 2.4, 2.5]} intensity={0.45} color="#D8794D" distance={10} />

        <StageFloor />

        {canvasState.objects.map((obj) => (
          <SculptureModel
            key={obj.id}
            obj={obj}
            selected={obj.id === canvasState.selectedObjectId}
            onSelect={(id) => onSelectObject(id)}
          />
        ))}

        <ParticleTrails
          enabled={canvasState.particleTrailsEnabled}
          cursor={cursor}
          activeObject={activeObject}
          burstCount={canvasState.trailBurstCount}
        />
      </Canvas>
    </div>
  );
}

export const AirCreativeCanvas3D = memo(AirCreativeCanvas3DInner);
