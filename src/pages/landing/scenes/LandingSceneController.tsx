import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import type { RenderQualityTier } from '../../../core/types';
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
  readonly qualityTier: RenderQualityTier;
  readonly maxDpr: number;
  readonly transmissionEnabled: boolean;
  readonly isSoftwareRenderer: boolean;
}

const _bgHero = new THREE.Color('#161513');
const _bgHand = new THREE.Color('#191714');
const _bgFace = new THREE.Color('#1B1815');
const _bgEffects = new THREE.Color('#151412');
const _bgGesture = new THREE.Color('#181613');
const _bgPortal = new THREE.Color('#12100E');
const _bgCurrent = new THREE.Color('#161513');

const _keyHero = new THREE.Color('#FFF0DA');
const _keyHand = new THREE.Color('#F7E6CE');
const _keyFace = new THREE.Color('#F4E2CA');
const _keyPortal = new THREE.Color('#FFECD2');
const _keyCurrent = new THREE.Color('#FFF0DA');

const _rimHero = new THREE.Color('#D8794D');
const _rimHand = new THREE.Color('#DFAB7E');
const _rimFace = new THREE.Color('#CC7A50');
const _rimEffects = new THREE.Color('#B59A7B');
const _rimPortal = new THREE.Color('#D8794D');
const _rimCurrent = new THREE.Color('#D8794D');

const _lookTarget = new THREE.Vector3(0, 0, 0);
const _heroAccentColor = new THREE.Color('#F5D8B4');
const _portalAccentColor = new THREE.Color('#D8794D');

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#181512');

    const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
    const addPanel = (
      w: number,
      h: number,
      color: THREE.Color,
      pos: readonly [number, number, number],
      lookAtOrigin = true,
    ) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      if (lookAtOrigin) mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
      disposables.push(geo, mat);
      return mesh;
    };

    // Deep warm gallery floor enclosure for realistic metallic horizon contrast
    const floorGeo = new THREE.CircleGeometry(24, 32);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.28, 0.22, 0.17) });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -7.5;
    envScene.add(floorMesh);
    disposables.push(floorGeo, floorMat);

    // Overhead broad warm ivory silk softbox for crisp bevel specular ribbons
    addPanel(16, 4.2, new THREE.Color(2.75, 2.48, 2.08), [0.4, 9.2, 5.2]);

    // Left vertical burnished copper key strip
    addPanel(3.4, 12, new THREE.Color(2.35, 1.32, 0.78), [-9.5, 1.4, 5.4]);

    // Right tall champagne-ivory rim strip
    addPanel(2.8, 10.5, new THREE.Color(1.78, 1.54, 1.24), [9.8, 2.2, 4.0]);

    // Subtle secondary front-upper fill bar for rounded glass meniscus reflections
    addPanel(9.5, 1.6, new THREE.Color(1.42, 1.26, 1.04), [-1.2, 4.6, 10.5]);

    // Rear warm amber cyclorama bounce for silhouette depth on dark anodized metal
    addPanel(14, 7.0, new THREE.Color(1.15, 0.70, 0.44), [0.0, 0.8, -11.0]);

    // Low right subtle terracotta kick accent
    addPanel(5.5, 2.6, new THREE.Color(1.35, 0.68, 0.38), [7.5, -3.8, -4.5]);

    const renderTarget = pmrem.fromScene(envScene, 0.035);
    scene.environment = renderTarget.texture;
    disposables.forEach((d) => d.dispose());
    envScene.clear();

    return () => {
      scene.environment = null;
      renderTarget.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  return null;
}

/**
 * Paces software WebGL (SwiftShader/llvmpipe) via GPU fenceSync after each frame
 * draws so the main thread stays completely responsive to scroll and input events.
 */
function SoftwareFramePacer({ active }: { readonly active: boolean }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!active) return;
    let timerId = 0;
    let rafId = 0;
    let cancelled = false;

    const scheduleAfterDraw = () => {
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
                rafId = window.requestAnimationFrame(scheduleAfterDraw);
              }
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            invalidate();
            rafId = window.requestAnimationFrame(scheduleAfterDraw);
          }
        }, 80);
      }
    };

    invalidate();
    rafId = window.requestAnimationFrame(scheduleAfterDraw);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      window.cancelAnimationFrame(rafId);
    };
  }, [active, gl, invalidate]);

  return null;
}

export function LandingSceneController({
  scrollRef,
  deviceTier,
  qualityTier,
  maxDpr,
  transmissionEnabled,
  isSoftwareRenderer,
}: LandingSceneControllerProps) {
  const { camera, scene, setDpr } = useThree();
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const accentLightRef = useRef<THREE.PointLight>(null);
  const prevProgressRef = useRef(0);
  const camRollRef = useRef(0);
  const frameEmaRef = useRef(16.6);
  const slowStreakRef = useRef(0);
  const steppedDownRef = useRef(false);

  const counts = useMemo(() => {
    if (deviceTier === 'mobile' || qualityTier === 'compatible') {
      return { ambient: 180, lensOrbit: 56, fxParticles: 800 };
    }
    if (deviceTier === 'tablet' || qualityTier === 'balanced') {
      return { ambient: 320, lensOrbit: 96, fxParticles: 1300 };
    }
    return { ambient: 520, lensOrbit: 140, fxParticles: 2000 };
  }, [deviceTier, qualityTier]);

  useFrame((state, rawDelta) => {
    if (!scrollRef.current.isActive) return;

    // One-way safety DPR step-down if real hardware GPU sustains >46ms/frame
    // (avoids framebuffer thrashing / upward oscillation hitches).
    if (!isSoftwareRenderer && !steppedDownRef.current && maxDpr > 1 && rawDelta > 0 && rawDelta < 0.25) {
      frameEmaRef.current = frameEmaRef.current * 0.94 + rawDelta * 1000 * 0.06;
      if (frameEmaRef.current > 46) {
        slowStreakRef.current += rawDelta;
        if (slowStreakRef.current > 2.5) {
          steppedDownRef.current = true;
          setDpr(1);
        }
      } else {
        slowStreakRef.current = 0;
      }
    }

    const delta = Math.min(rawDelta, 0.05);
    const { progress: p, pointerX, pointerY } = scrollRef.current;
    const t = state.clock.elapsedTime;

    const scrollVelocity = THREE.MathUtils.clamp((p - prevProgressRef.current) / Math.max(delta, 0.008), -1.8, 1.8);
    prevProgressRef.current = p;

    const portalAlign = Math.max(0, Math.min(1, (p - 0.84) / 0.14));
    const portalSmooth = portalAlign * portalAlign * (3 - 2 * portalAlign);

    // Choreographed lateral arc pairing camera counter-drift with hero/chapter composition
    const handShift = Math.exp(-Math.pow((p - 0.25) / 0.12, 2)) * -0.45;
    const faceShift = Math.exp(-Math.pow((p - 0.44) / 0.11, 2)) * 0.48;
    const gestureShift = Math.exp(-Math.pow((p - 0.79) / 0.09, 2)) * 0.34;
    const driftX =
      Math.sin(p * Math.PI * 2.0) * 0.32 + handShift + faceShift + gestureShift + pointerX * 0.36;
    const driftY = Math.cos(p * Math.PI * 1.65) * 0.22 + pointerY * 0.22;

    const targetCamX = THREE.MathUtils.lerp(driftX, pointerX * 0.1, portalSmooth);
    const targetCamY = THREE.MathUtils.lerp(driftY, pointerY * 0.06, portalSmooth);

    const baseZ = deviceTier === 'mobile' ? 7.6 : 6.15;
    const fxPullback = Math.exp(-Math.pow((p - 0.62) / 0.12, 2)) * 0.75;
    const faceClose = Math.exp(-Math.pow((p - 0.41) / 0.09, 2)) * -0.42;
    const targetCamZ =
      p > 0.85
        ? THREE.MathUtils.lerp(baseZ - 0.15, deviceTier === 'mobile' ? 3.4 : 2.45, portalSmooth)
        : baseZ + fxPullback + faceClose + Math.sin(p * Math.PI * 3.0) * 0.24;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 3.8, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 3.8, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 3.4, delta);

    // Subtle cinema lens breathing (FOV) giving each chapter distinct focal character
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov =
        p < 0.18
          ? THREE.MathUtils.lerp(44, 48.5, p / 0.18)
          : p < 0.52
            ? 43.5
            : p < 0.74
              ? 49.0
              : THREE.MathUtils.lerp(45.5, 56.0, portalSmooth);
      const nextFov = THREE.MathUtils.damp(camera.fov, targetFov, 2.8, delta);
      if (Math.abs(nextFov - camera.fov) > 0.08) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

    _lookTarget.set(
      THREE.MathUtils.lerp(pointerX * 0.16, 0, portalSmooth),
      THREE.MathUtils.lerp(pointerY * 0.1, 0, portalSmooth),
      THREE.MathUtils.lerp(0, -0.85, portalSmooth),
    );
    camera.lookAt(_lookTarget);

    // Delicate damped roll response to scroll momentum and horizontal pointer sweep
    const targetRoll = (pointerX * -0.016 - scrollVelocity * 0.014) * (1 - portalSmooth * 0.8);
    camRollRef.current = THREE.MathUtils.damp(camRollRef.current, targetRoll, 4.2, delta);
    camera.rotation.z += camRollRef.current;

    // Continuous atmospheric backdrop + key/rim color temperature grading across chapters
    if (p < 0.2) {
      const u = p / 0.2;
      _bgCurrent.lerpColors(_bgHero, _bgHand, u);
      _keyCurrent.lerpColors(_keyHero, _keyHand, u);
      _rimCurrent.lerpColors(_rimHero, _rimHand, u);
    } else if (p < 0.4) {
      const u = (p - 0.2) / 0.2;
      _bgCurrent.lerpColors(_bgHand, _bgFace, u);
      _keyCurrent.lerpColors(_keyHand, _keyFace, u);
      _rimCurrent.lerpColors(_rimHand, _rimFace, u);
    } else if (p < 0.62) {
      const u = (p - 0.4) / 0.22;
      _bgCurrent.lerpColors(_bgFace, _bgEffects, u);
      _keyCurrent.lerpColors(_keyFace, _keyHand, u);
      _rimCurrent.lerpColors(_rimFace, _rimEffects, u);
    } else if (p < 0.82) {
      const u = (p - 0.62) / 0.2;
      _bgCurrent.lerpColors(_bgEffects, _bgGesture, u);
      _keyCurrent.lerpColors(_keyHand, _keyFace, u);
      _rimCurrent.lerpColors(_rimEffects, _rimFace, u);
    } else {
      const u = Math.min(1, (p - 0.82) / 0.18);
      _bgCurrent.lerpColors(_bgGesture, _bgPortal, u);
      _keyCurrent.lerpColors(_keyFace, _keyPortal, u);
      _rimCurrent.lerpColors(_rimFace, _rimPortal, u);
    }

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_bgCurrent);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(_bgCurrent);
      scene.fog.density = THREE.MathUtils.lerp(0.044, 0.032, portalSmooth);
    }

    if (keyLightRef.current) {
      keyLightRef.current.position.x = Math.cos(t * 0.24 + p * 3.1) * 6.5;
      keyLightRef.current.position.y = 4.3 + Math.sin(t * 0.18 + p * Math.PI) * 1.4;
      keyLightRef.current.position.z = 5.4 + Math.sin(t * 0.15) * 1.1;
      keyLightRef.current.color.copy(_keyCurrent);
    }
    if (rimLightRef.current) {
      rimLightRef.current.position.x = -3.4 + Math.sin(t * 0.24) * 1.3;
      rimLightRef.current.position.y = 1.6 + Math.cos(t * 0.18) * 0.9;
      rimLightRef.current.color.copy(_rimCurrent);
      rimLightRef.current.intensity = 2.4 + Math.sin(p * Math.PI * 5.0) * 0.55;
    }
    if (accentLightRef.current) {
      if (p < 0.26) {
        const openRaw = Math.max(0, Math.min(1, (p - 0.015) / 0.13));
        const openP = openRaw * openRaw * (3 - 2 * openRaw);
        const fadeRaw = Math.max(0, Math.min(1, (p - 0.14) / 0.115));
        const fadeOut = 1 - fadeRaw * fadeRaw * (3 - 2 * fadeRaw);
        const isNarrow = state.viewport.width < 6.8;
        const shiftToHand = Math.max(0, Math.min(1, (p - 0.125) / 0.11));
        const handSmooth = shiftToHand * shiftToHand * (3 - 2 * shiftToHand);
        accentLightRef.current.color.copy(_heroAccentColor);
        accentLightRef.current.position.set(
          isNarrow
            ? 0
            : THREE.MathUtils.lerp(THREE.MathUtils.lerp(1.58, 0.0, openP), 1.45, handSmooth),
          isNarrow ? 0.85 : 0.0,
          THREE.MathUtils.lerp(isNarrow ? -1.5 : -0.9, 1.85, openP) - handSmooth * 1.4,
        );
        accentLightRef.current.distance = 9.5;
        accentLightRef.current.intensity = (2.0 + openP * 7.8) * fadeOut;
      } else if (p > 0.81) {
        const enter = Math.max(0, Math.min(1, (p - 0.82) / 0.085));
        const openP = Math.max(0, Math.min(1, (p - 0.885) / 0.11));
        accentLightRef.current.color.copy(_portalAccentColor);
        accentLightRef.current.position.set(0, 0, -2.0 + openP * 1.45);
        accentLightRef.current.distance = 14;
        accentLightRef.current.intensity = (3.2 + openP * 9.0) * enter;
      } else {
        accentLightRef.current.intensity = 0;
      }
    }
  });

  return (
    <>
      <color attach="background" args={['#161513']} />
      <fogExp2 attach="fog" args={['#161513', 0.042]} />
      <StudioEnvironment />
      <SoftwareFramePacer active={isSoftwareRenderer} />

      <hemisphereLight args={['#F2E5D2', '#262019', 0.78]} />
      <directionalLight
        ref={keyLightRef}
        position={[5.5, 4.5, 6]}
        intensity={2.55}
        color="#FFF0DA"
        castShadow={!isSoftwareRenderer}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={0.5}
        shadow-camera-far={24}
        shadow-camera-left={-5}
        shadow-camera-right={5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.025}
        shadow-radius={3}
      />
      <directionalLight position={[-6.5, 2.0, -4]} intensity={1.3} color="#D8C8B0" />
      <pointLight
        ref={rimLightRef}
        position={[-3.2, 1.6, 3.2]}
        intensity={2.9}
        distance={16}
        decay={2}
        color="#D8794D"
      />
      <pointLight
        ref={accentLightRef}
        position={[1.58, 0, -0.5]}
        intensity={2.2}
        distance={8}
        decay={2}
        color="#F5D8B4"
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
