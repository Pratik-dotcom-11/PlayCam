import { Canvas } from '@react-three/fiber';
import { memo, useEffect, useRef, useState, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { probeWebGLCapabilities } from '../../../graphics';
import { LandingSceneController } from '../scenes/LandingSceneController';
import type { DeviceTier, ScrollState } from '../types';

interface PlayCamCanvasProps {
  readonly scrollRef: MutableRefObject<ScrollState>;
  readonly deviceTier: DeviceTier;
  readonly reducedMotion: boolean;
}

function PlayCamCanvasInner({
  scrollRef,
  deviceTier,
  reducedMotion,
}: PlayCamCanvasProps) {
  const [capabilities] = useState(() => probeWebGLCapabilities());
  const [contextLost, setContextLost] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const cleanupContextListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const onVisibilityChange = () => {
      const visible = document.visibilityState === 'visible';
      setIsVisible(visible);
      scrollRef.current.isActive = visible;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      cleanupContextListenersRef.current?.();
      cleanupContextListenersRef.current = null;
    };
  }, [scrollRef]);

  if (!capabilities.supported || contextLost || reducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 bg-[#171715] playcam-ambient-field"
      />
    );
  }

  const maxDpr = capabilities.isSoftwareRenderer || deviceTier === 'mobile' || deviceTier === 'tablet'
    ? 1
    : Math.min(capabilities.recommendedPixelRatio, 1.25);

  const frameloop = !isVisible || capabilities.isSoftwareRenderer ? 'demand' : 'always';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    >
      <Canvas
        shadows={!capabilities.isSoftwareRenderer ? 'percentage' : false}
        dpr={[1, maxDpr]}
        camera={{
          fov: 46,
          near: 0.1,
          far: 80,
          position: [0, 0, deviceTier === 'mobile' ? 7.6 : 6.2],
        }}
        frameloop={frameloop}
        gl={{
          antialias: capabilities.antialias && deviceTier === 'desktop',
          powerPreference: 'high-performance',
          alpha: false,
          stencil: false,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        onCreated={({ gl }) => {
          cleanupContextListenersRef.current?.();
          const canvas = gl.domElement;
          const handleLost = (event: Event) => {
            event.preventDefault();
            setContextLost(true);
          };
          const handleRestored = () => {
            setContextLost(false);
          };
          canvas.addEventListener('webglcontextlost', handleLost, false);
          canvas.addEventListener('webglcontextrestored', handleRestored, false);
          cleanupContextListenersRef.current = () => {
            canvas.removeEventListener('webglcontextlost', handleLost, false);
            canvas.removeEventListener('webglcontextrestored', handleRestored, false);
          };
        }}
      >
        <LandingSceneController
          scrollRef={scrollRef}
          deviceTier={deviceTier}
          qualityTier={capabilities.qualityTier}
          maxDpr={maxDpr}
          transmissionEnabled={capabilities.transmissionEnabled && deviceTier === 'desktop'}
          isSoftwareRenderer={capabilities.isSoftwareRenderer}
        />
      </Canvas>
    </div>
  );
}

const PlayCamCanvas = memo(PlayCamCanvasInner);
export default PlayCamCanvas;
