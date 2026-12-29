import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../camera';
import type { EffectParameterValue, VisionTaskKind } from '../../core/types';
import { createDefaultEffectManager, type EffectManager } from '../../effects';
import { useVision } from '../../vision';
import { RESOLUTION_PRESETS, STUDIO_EFFECTS } from './catalog';
import { CameraStage } from './components/CameraStage';
import { EffectDock } from './components/EffectDock';
import { EffectSidebar } from './components/EffectSidebar';
import { SettingsPanel } from './components/SettingsPanel';
import { StudioTopBar } from './components/StudioTopBar';
import { StudioLayout } from './StudioLayout';
import type {
  ResolutionPreset,
  StudioEffectCategoryId,
  StudioEffectItem,
} from './types';

export function StudioPage() {
  const camera = useCamera();
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectManagerRef = useRef<EffectManager | null>(null);
  if (!effectManagerRef.current) {
    effectManagerRef.current = createDefaultEffectManager();
  }
  const effectManager = effectManagerRef.current;

  // Start on X-RAY so the live hand skeleton effect is immediately visible
  const defaultEffect = useMemo(
    () => STUDIO_EFFECTS.find((fx) => fx.id === 'xray') ?? STUDIO_EFFECTS[0],
    [],
  );

  const [activeCategory, setActiveCategory] = useState<StudioEffectCategoryId>(
    defaultEffect.category,
  );
  const [activeEffectId, setActiveEffectId] = useState<string>(defaultEffect.id);
  const [activeParams, setActiveParams] = useState<Record<string, EffectParameterValue>>(() =>
    effectManager.getSettings(defaultEffect.id),
  );
  const [activeTasks, setActiveTasks] = useState<VisionTaskKind[]>([
    ...defaultEffect.requiredModels,
  ]);
  const [smoothingAlpha, setSmoothingAlpha] = useState(0.42);
  const [mirrored, setMirrored] = useState(true);
  const [resolution, setResolution] = useState<ResolutionPreset>(RESOLUTION_PRESETS[1]);
  const [effectsDrawerOpen, setEffectsDrawerOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);

  const activeEffect = useMemo(
    () => STUDIO_EFFECTS.find((fx) => fx.id === activeEffectId) ?? defaultEffect,
    [activeEffectId, defaultEffect],
  );

  // Activate the selected effect inside EffectManager (never restarts camera)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const w = canvas?.width || resolution.width;
    const h = canvas?.height || resolution.height;
    effectManager.activate(activeEffect.id, w, h);
    setActiveParams(effectManager.getSettings(activeEffect.id));
  }, [activeEffect.id, effectManager, resolution.width, resolution.height]);

  // Clean up all effect resources deterministically when leaving Studio
  useEffect(() => {
    return () => {
      effectManager.dispose();
    };
  }, [effectManager]);

  const vision = useVision({
    videoRef: camera.videoRef,
    overlayCanvasRef,
    cameraActive: camera.state.status === 'active',
    activeTasks,
    mirrored,
    showGrid: false,
    effectParams: activeParams,
    effectManager,
    smoothingAlpha,
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEffectsDrawerOpen(false);
        setSettingsSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectEffect = useCallback((effect: StudioEffectItem) => {
    setActiveEffectId(effect.id);
    setActiveCategory(effect.category);
    setActiveTasks([...effect.requiredModels]);
  }, []);

  const handleToggleTask = useCallback((task: VisionTaskKind) => {
    setActiveTasks((prev) =>
      prev.includes(task) ? prev.filter((item) => item !== task) : [...prev, task],
    );
  }, []);

  const handleChangeParam = useCallback(
    (key: string, value: EffectParameterValue) => {
      const updated = effectManager.setParameter(activeEffect.id, key, value);
      setActiveParams(updated);
    },
    [activeEffect.id, effectManager],
  );

  const handleResetEffect = useCallback(() => {
    const defaults = effectManager.resetEffect(activeEffect.id);
    setActiveParams(defaults);
  }, [activeEffect.id, effectManager]);

  const handleStartCamera = useCallback(() => {
    void camera.startCamera({
      idealWidth: resolution.width,
      idealHeight: resolution.height,
      mirrored,
      deviceId: camera.state.activeDeviceId ?? undefined,
    });
  }, [camera, resolution, mirrored]);

  const handleSwitchDevice = useCallback(
    (deviceId: string) => {
      void camera.switchDevice(deviceId, {
        idealWidth: resolution.width,
        idealHeight: resolution.height,
        mirrored,
      });
    },
    [camera, resolution, mirrored],
  );

  const handleChangeResolution = useCallback(
    (preset: ResolutionPreset) => {
      setResolution(preset);
      if (camera.state.status === 'active') {
        void camera.applyResolution(preset.width, preset.height);
      }
    },
    [camera],
  );

  return (
    <StudioLayout
      topBar={
        <StudioTopBar
          activeEffectName={activeEffect.name}
          onOpenEffects={() => {
            setSettingsSheetOpen(false);
            setEffectsDrawerOpen(true);
          }}
          onOpenSettings={() => {
            setEffectsDrawerOpen(false);
            setSettingsSheetOpen(true);
          }}
        />
      }
      dock={
        <EffectDock
          activeEffectId={activeEffect.id}
          onSelectEffect={handleSelectEffect}
        />
      }
    >
      <EffectSidebar
        activeCategory={activeCategory}
        activeEffectId={activeEffect.id}
        mobileOpen={effectsDrawerOpen}
        onSelectCategory={setActiveCategory}
        onSelectEffect={handleSelectEffect}
        onCloseMobile={() => setEffectsDrawerOpen(false)}
      />

      <main className="flex-1 min-w-0 min-h-0 p-3 sm:p-4 flex flex-col bg-[#06070B] overflow-hidden">
        <CameraStage
          videoRef={camera.videoRef}
          overlayCanvasRef={overlayCanvasRef}
          cameraState={camera.state}
          capabilities={camera.capabilities}
          fps={camera.fps}
          mirrored={mirrored}
          resolution={resolution}
          activeEffect={activeEffect}
          activeTasks={activeTasks}
          visionStatus={vision.status}
          onRetryModel={vision.retryLoad}
          onStart={handleStartCamera}
          onStop={camera.stopCamera}
          onToggleMirror={() => setMirrored((prev) => !prev)}
          onSwitchDevice={handleSwitchDevice}
          onChangeResolution={handleChangeResolution}
        />
      </main>

      <SettingsPanel
        activeEffect={activeEffect}
        values={activeParams}
        cameraState={camera.state}
        mirrored={mirrored}
        resolution={resolution}
        activeTasks={activeTasks}
        visionStatus={vision.status}
        smoothingAlpha={smoothingAlpha}
        mobileOpen={settingsSheetOpen}
        onChangeParam={handleChangeParam}
        onResetEffect={handleResetEffect}
        onToggleTask={handleToggleTask}
        onChangeSmoothing={setSmoothingAlpha}
        onSelectDevice={handleSwitchDevice}
        onChangeResolution={handleChangeResolution}
        onToggleMirror={() => setMirrored((prev) => !prev)}
        onCloseMobile={() => setSettingsSheetOpen(false)}
      />
    </StudioLayout>
  );
}
