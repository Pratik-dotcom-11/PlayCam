import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

const _bgHero = new THREE.Color('#171715');
const _bgHand = new THREE.Color('#1B1A17');
const _bgFace = new THREE.Color('#1D1B18');
const _bgEffects = new THREE.Color('#181815');
const _bgGesture = new THREE.Color('#1B1A17');
const _bgPortal = new THREE.Color('#141311');
const _bgCurrent = new THREE.Color('#171715');

const _keyHero = new THREE.Color('#FFF2DE');
const _keyHand = new THREE.Color('#F6E8D1');
const _keyFace = new THREE.Color('#F3E5D0');
const _keyPortal = new THREE.Color('#FFECD2');
const _keyCurrent = new THREE.Color('#FFF2DE');

const _rimHero = new THREE.Color('#D8794D');
const _rimHand = new THREE.Color('#C6D47B');
const _rimFace = new THREE.Color('#D8794D');
const _rimEffects = new THREE.Color('#8B927E');
const _rimPortal = new THREE.Color('#D8794D');
const _rimCurrent = new THREE.Color('#D8794D');

const _lookTarget = new THREE.Vector3(0, 0, 0);
const _heroAccentColor = new THREE.Color('#F3D7B6');
const _portalAccentColor = new THREE.Color('#D8794D');

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();

    // Bake elongated warm & terracotta studio softboxes into the PMREM cubemap once
    // for zero-cost per-frame metallic & glass specular ribbons (no RectAreaLight shader cost).
    const topGeo = new THREE.PlaneGeometry(14, 3.2);
    const topMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.25, 1.98), side: THREE.DoubleSide });
    const topBox = new THREE.Mesh(topGeo, topMat);
    topBox.position.set(0.5, 9.5, 5.5);
    topBox.lookAt(0, 0, 0);
    envScene.add(topBox);

    const sideGeo = new THREE.PlaneGeometry(3.6, 11);
    const sideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.25, 0.85), side: THREE.DoubleSide });
    const sideBox = new THREE.Mesh(sideGeo, sideMat);
    sideBox.position.set(-9.5, 1.2, 5.8);
    sideBox.lookAt(0, 0, 0);
    envScene.add(sideBox);

    const renderTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = renderTarget.texture;
    topGeo.dispose();
    topMat.dispose();
    sideGeo.dispose();
    sideMat.dispose();
    envScene.dispose();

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
      return { ambient: 220, lensOrbit: 68, fxParticles: 950 };
    }
    if (deviceTier === 'tablet' || qualityTier === 'balanced') {
      return { ambient: 400, lensOrbit: 110, fxParticles: 1600 };
    }
    return { ambient: 650, lensOrbit: 160, fxParticles: 2600 };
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
      if (Math.abs(nextFov - camera.fov) > 0.01) {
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
        accentLightRef.current.intensity = (2.0 + openP * 8.2) * fadeOut;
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
      <color attach="background" args={['#171715']} />
      <fogExp2 attach="fog" args={['#171715', 0.044]} />
      <StudioEnvironment />
      <SoftwareFramePacer active={isSoftwareRenderer} />

      <hemisphereLight args={['#EFE6D8', '#22201B', 0.82]} />
      <directionalLight
        ref={keyLightRef}
        position={[5.5, 4.5, 6]}
        intensity={2.4}
        color="#FFF2DE"
      />
      <directionalLight position={[-6.5, 2.0, -4]} intensity={1.35} color="#DED6C6" />
      <pointLight
        ref={rimLightRef}
        position={[-3.2, 1.6, 3.2]}
        intensity={2.8}
        distance={16}
        decay={2}
        color="#D8794D"
      />
      <pointLight
        ref={accentLightRef}
        position={[1.58, 0, -0.5]}
        intensity={2.0}
        distance={8}
        decay={2}
        color="#F3D7B6"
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
