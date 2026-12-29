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
const _heroAccentColor = new THREE.Color('#BAE6FD');
const _portalAccentColor = new THREE.Color('#A5E3FA');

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
  const chromaLightRef = useRef<THREE.PointLight>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);

  const counts = useMemo(() => {
    if (deviceTier === 'mobile') {
      return { ambient: 320, lensOrbit: 80, fxParticles: 1200 };
    }
    if (deviceTier === 'tablet') {
      return { ambient: 560, lensOrbit: 130, fxParticles: 2200 };
    }
    return { ambient: 900, lensOrbit: 180, fxParticles: 3800 };
  }, [deviceTier]);

  useFrame((state, rawDelta) => {
    if (!scrollRef.current.isActive) return;
    const delta = Math.min(rawDelta, 0.05);
    const { progress: p, pointerX, pointerY } = scrollRef.current;
    const t = state.clock.elapsedTime;

    const portalAlign = Math.max(0, Math.min(1, (p - 0.84) / 0.14));
    const portalSmooth = portalAlign * portalAlign * (3 - 2 * portalAlign);

    const driftX = Math.sin(p * Math.PI * 2.0) * 0.55 + pointerX * 0.35;
    const driftY = Math.cos(p * Math.PI * 1.5) * 0.25 + pointerY * 0.22;
    const targetCamX = THREE.MathUtils.lerp(driftX, pointerX * 0.12, portalSmooth);
    const targetCamY = THREE.MathUtils.lerp(driftY, pointerY * 0.08, portalSmooth);

    const baseZ = deviceTier === 'mobile' ? 7.6 : 6.2;
    const targetCamZ =
      p > 0.85
        ? THREE.MathUtils.lerp(baseZ - 0.2, deviceTier === 'mobile' ? 3.55 : 2.55, portalSmooth)
        : baseZ + Math.sin(p * Math.PI * 3.0) * 0.55;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 4.2, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.2, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 3.8, delta);

    _lookTarget.set(
      THREE.MathUtils.lerp(pointerX * 0.15, 0, portalSmooth),
      THREE.MathUtils.lerp(pointerY * 0.1, 0, portalSmooth),
      THREE.MathUtils.lerp(0, -0.8, portalSmooth),
    );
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
      keyLightRef.current.position.x = Math.cos(t * 0.28 + p * 3.2) * 6.5;
      keyLightRef.current.position.y = 4.2 + Math.sin(t * 0.2 + p * Math.PI) * 1.4;
      keyLightRef.current.position.z = 5.4 + Math.sin(t * 0.16) * 1.2;
    }
    if (rimLightRef.current) {
      rimLightRef.current.position.x = -3.4 + Math.sin(t * 0.24) * 1.3;
      rimLightRef.current.position.y = 1.6 + Math.cos(t * 0.18) * 0.9;
      rimLightRef.current.intensity = 2.2 + Math.sin(p * Math.PI * 5.0) * 0.65;
    }
    if (chromaLightRef.current) {
      chromaLightRef.current.position.x = 3.8 + Math.cos(t * 0.34) * 1.5;
      chromaLightRef.current.position.y = -1.8 + Math.sin(t * 0.27) * 1.1;
      chromaLightRef.current.intensity = p < 0.2 ? 2.4 : 1.5;
    }
    if (accentLightRef.current) {
      if (p < 0.22) {
        const openP = Math.max(0, Math.min(1, (p - 0.015) / 0.13));
        const fadeOut = 1 - Math.max(0, Math.min(1, (p - 0.155) / 0.06));
        const isNarrow = state.viewport.width < 6.8;
        accentLightRef.current.color.copy(_heroAccentColor);
        accentLightRef.current.position.set(
          isNarrow ? 0 : THREE.MathUtils.lerp(1.58, 0.0, openP),
          isNarrow ? 0.85 : 0.0,
          THREE.MathUtils.lerp(isNarrow ? -1.5 : -0.9, 2.0, Math.max(0, Math.min(1, p / 0.165))),
        );
        accentLightRef.current.distance = 8;
        accentLightRef.current.intensity = (1.6 + openP * 7.5) * fadeOut;
      } else if (p > 0.81) {
        const enter = Math.max(0, Math.min(1, (p - 0.82) / 0.085));
        const openP = Math.max(0, Math.min(1, (p - 0.885) / 0.11));
        accentLightRef.current.color.copy(_portalAccentColor);
        accentLightRef.current.position.set(0, 0, -2.0 + openP * 1.45);
        accentLightRef.current.distance = 14;
        accentLightRef.current.intensity = (2.8 + openP * 8.5) * enter;
      } else {
        accentLightRef.current.intensity = 0;
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#06070B']} />
      <fogExp2 attach="fog" args={['#06070B', 0.045]} />
      <StudioEnvironment isSoftwareRenderer={isSoftwareRenderer} />
      <SoftwareFramePacer active={isSoftwareRenderer} />

      <hemisphereLight args={['#C9E1F8', '#090C15', 0.62]} />
      <directionalLight
        ref={keyLightRef}
        position={[5.5, 4.5, 6]}
        intensity={2.05}
        color="#FFF4E0"
      />
      <directionalLight position={[-6.5, 2.5, -4]} intensity={1.15} color="#CBDDF2" />
      <directionalLight position={[0, -5, 4]} intensity={0.45} color="#8BA6C7" />
      <pointLight
        ref={rimLightRef}
        position={[-3.2, 1.6, 3.2]}
        intensity={2.2}
        distance={16}
        decay={2}
        color="#9B8EF2"
      />
      <pointLight
        ref={chromaLightRef}
        position={[3.8, -1.8, 3.6]}
        intensity={2.4}
        distance={15}
        decay={2}
        color="#6FD4EC"
      />
      <pointLight
        ref={accentLightRef}
        position={[1.58, 0, -0.5]}
        intensity={1.6}
        distance={8}
        decay={2}
        color="#BAE6FD"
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
