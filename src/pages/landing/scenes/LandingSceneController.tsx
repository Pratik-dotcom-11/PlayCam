import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { DeviceTier, ScrollState } from '../types';
import { AmbientParticles } from './AmbientParticles';
import { FaceBodyScene } from './FaceBodyScene';
import { GestureOrbScene } from './GestureOrbScene';
import { HandTrackingScene } from './HandTrackingScene';
import { HeroLensScene } from './HeroLensScene';
import { StudioPortalScene } from './StudioPortalScene';
import { VisualEffectsField } from './VisualEffectsField';

interface LandingSceneControllerProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly deviceTier: DeviceTier;
  readonly transmissionEnabled: boolean;
  readonly isSoftwareRenderer: boolean;
}

const _bgHero = new THREE.Color('#06070B');
const _bgHand = new THREE.Color('#060A14');
const _bgFace = new THREE.Color('#090714');
const _bgEffects = new THREE.Color('#050A12');
const _bgGesture = new THREE.Color('#070816');
const _bgPortal = new THREE.Color('#04060D');
const _bgCurrent = new THREE.Color('#06070B');

const _lookTarget = new THREE.Vector3(0, 0, 0);

function StudioEnvironment({ isSoftwareRenderer }: { readonly isSoftwareRenderer: boolean }) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = renderTarget.texture;
    envScene.dispose();

    // Pre-warm shaders once on hardware GPUs to prevent first-scroll compilation hitches
    if (!isSoftwareRenderer) {
      try {
        gl.compile(scene, camera);
      } catch {
        // Ignore non-fatal compile pre-warm warnings
      }
    }

    return () => {
      scene.environment = null;
      renderTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, camera, isSoftwareRenderer]);

  return null;
}

/**
 * Paces software WebGL (SwiftShader/llvmpipe) via GPU fenceSync so the main thread
 * stays completely responsive to scroll and input events without hangs.
 */
function SoftwareFramePacer({ active }: { readonly active: boolean }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!active) return;
    let timerId = 0;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const ctx = gl.getContext() as WebGL2RenderingContext;
      if (ctx && typeof ctx.fenceSync === 'function') {
        const sync = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
        ctx.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) ctx.deleteSync(sync);
            return;
          }
          const status = sync ? ctx.getSyncParameter(sync, ctx.SYNC_STATUS) : ctx.SIGNALED;
          if (status === ctx.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) ctx.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled) {
                invalidate();
                scheduleNext();
              }
            }, 50);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            invalidate();
            scheduleNext();
          }
        }, 65);
      }
    };

    invalidate();
    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [active, gl, invalidate]);

  return null;
}

export function LandingSceneController({
  scrollRef,
  deviceTier,
  transmissionEnabled,
  isSoftwareRenderer,
}: LandingSceneControllerProps) {
  const { camera, scene } = useThree();
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);

  const counts = useMemo(() => {
    if (deviceTier === 'mobile') {
      return { ambient: 320, lensOrbit: 80, fxParticles: 600 };
    }
    if (deviceTier === 'tablet') {
      return { ambient: 560, lensOrbit: 130, fxParticles: 1100 };
    }
    return { ambient: 900, lensOrbit: 180, fxParticles: 1800 };
  }, [deviceTier]);

  useFrame((state, rawDelta) => {
    if (!scrollRef.current.isActive) return;
    const delta = Math.min(rawDelta, 0.05);
    const { progress: p, pointerX, pointerY } = scrollRef.current;
    const t = state.clock.elapsedTime;

    const targetCamX = Math.sin(p * Math.PI * 2.0) * 0.55 + pointerX * 0.35;
    const targetCamY = Math.cos(p * Math.PI * 1.5) * 0.25 + pointerY * 0.22;
    const baseZ = deviceTier === 'mobile' ? 7.6 : 6.2;
    const targetCamZ =
      p > 0.9
        ? THREE.MathUtils.lerp(baseZ - 0.5, 2.2, (p - 0.9) / 0.1)
        : baseZ + Math.sin(p * Math.PI * 3.0) * 0.55;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.2, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.2, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4.0, delta);

    _lookTarget.set(pointerX * 0.15, pointerY * 0.1, 0);
    camera.lookAt(_lookTarget);

    if (p < 0.2) {
      _bgCurrent.lerpColors(_bgHero, _bgHand, p / 0.2);
    } else if (p < 0.4) {
      _bgCurrent.lerpColors(_bgHand, _bgFace, (p - 0.2) / 0.2);
    } else if (p < 0.62) {
      _bgCurrent.lerpColors(_bgFace, _bgEffects, (p - 0.4) / 0.22);
    } else if (p < 0.82) {
      _bgCurrent.lerpColors(_bgEffects, _bgGesture, (p - 0.62) / 0.2);
    } else {
      _bgCurrent.lerpColors(_bgGesture, _bgPortal, Math.min(1, (p - 0.82) / 0.18));
    }

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_bgCurrent);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_bgCurrent);
    }

    if (keyLightRef.current) {
      keyLightRef.current.position.x = Math.cos(t * 0.25 + p * 3.0) * 6;
      keyLightRef.current.position.y = 4.5 + Math.sin(p * Math.PI) * 1.5;
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = 2.6 + Math.sin(p * Math.PI * 5.0) * 0.9;
    }
  });

  return (
    <>
      <color attach="background" args={['#06070B']} />
      <fogExp2 attach="fog" args={['#06070B', 0.045]} />
      <StudioEnvironment isSoftwareRenderer={isSoftwareRenderer} />
      <SoftwareFramePacer active={isSoftwareRenderer} />

      <hemisphereLight args={['#B8DCFF', '#0C1020', 0.55]} />
      <directionalLight
        ref={keyLightRef}
        position={[5, 5, 6]}
        intensity={1.75}
        color="#FFF5E6"
      />
      <directionalLight position={[-6, 2, -4]} intensity={0.9} color="#67E8F9" />
      <pointLight
        ref={rimLightRef}
        position={[-2.5, 1.5, 3]}
        intensity={2.6}
        distance={16}
        decay={2}
        color="#8B5CF6"
      />

      <AmbientParticles scrollRef={scrollRef} count={counts.ambient} />
      <HeroLensScene
        scrollRef={scrollRef}
        transmissionEnabled={transmissionEnabled}
        orbitCount={counts.lensOrbit}
      />
      <HandTrackingScene scrollRef={scrollRef} />
      <FaceBodyScene scrollRef={scrollRef} />
      <VisualEffectsField scrollRef={scrollRef} count={counts.fxParticles} />
      <GestureOrbScene scrollRef={scrollRef} />
      <StudioPortalScene scrollRef={scrollRef} />
    </>
  );
}
