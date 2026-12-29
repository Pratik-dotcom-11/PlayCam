import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../camera';
import type { EffectParameterValue, VisionTaskKind } from '../../core/types';
import { useVision } from '../../vision';
import {
  buildDefaultEffectSettings,
  getEffectDefaults,
  RESOLUTION_PRESETS,
  STUDIO_EFFECTS,
} from './catalog';
import { CameraStage } from './components/CameraStage';
import { EffectDock } from './components/EffectDock';
import { EffectSidebar } from './components/EffectSidebar';
import { SettingsPanel } from './components/SettingsPanel';
import { StudioTopBar } from './components/StudioTopBar';
import { StudioLayout } from './StudioLayout';
import type {
  EffectSettingsMap,
  ResolutionPreset,
  StudioEffectCategoryId,
  StudioEffectItem,
} from './types';

function getRecommendedTasksForEffect(effectId: string): VisionTaskKind[] {
  switch (effectId) {
    case 'hand-skeleton':
    case 'neon-trails':
    case 'energy-orb':
    case 'gesture-brush':
      return ['hand'];
    case 'face-mesh':
    case 'iris-focus':
    case 'light-sculpt':
      return ['face'];
    case 'body-pose':
      return ['pose'];
    default:
      return [];
  }
}

export function StudioPage() {
  const camera = useCamera();
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [activeCategory, setActiveCategory] = useState<StudioEffectCategoryId>('tracking');
  const [activeEffectId, setActiveEffectId] = useState<string>(STUDIO_EFFECTS[0].id);
  const [effectSettings, setEffectSettings] = useState<EffectSettingsMap>(() =>
    buildDefaultEffectSettings(),
  );
  const [activeTasks, setActiveTasks] = useState<VisionTaskKind[]>(['hand']);
  const [smoothingAlpha, setSmoothingAlpha] = useState(0.42);
  const [mirrored, setMirrored] = useState(true);
  const [resolution, setResolution] = useState<ResolutionPreset>(RESOLUTION_PRESETS[1]);
  const [effectsDrawerOpen, setEffectsDrawerOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);

  const activeEffect = useMemo(
    () => STUDIO_EFFECTS.find((fx) => fx.id === activeEffectId) ?? STUDIO_EFFECTS[0],
    [activeEffectId],
  );

  const activeParams = effectSettings[activeEffect.id] ?? {};
  const confidenceThreshold =
    activeEffect.id === 'body-pose' && typeof activeParams.confidence === 'number'
      ? activeParams.confidence
      : undefined;

  const vision = useVision({
    videoRef: camera.videoRef,
    overlayCanvasRef,
    cameraActive: camera.state.status === 'active',
    activeTasks,
    mirrored,
    showGrid: activeEffect.id === 'tracking-grid',
    effectParams: activeParams,
    confidenceThreshold,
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
    const recommended = getRecommendedTasksForEffect(effect.id);
    if (recommended.length > 0) {
      setActiveTasks(recommended);
    }
  }, []);

  const handleToggleTask = useCallback((task: VisionTaskKind) => {
    setActiveTasks((prev) =>
      prev.includes(task) ? prev.filter((item) => item !== task) : [...prev, task],
    );
  }, []);

  const handleChangeParam = useCallback(
    (key: string, value: EffectParameterValue) => {
      setEffectSettings((prev) => ({
        ...prev,
        [activeEffect.id]: {
          ...prev[activeEffect.id],
          [key]: value,
        },
      }));
    },
    [activeEffect.id],
  );

  const handleResetEffect = useCallback(() => {
    setEffectSettings((prev) => ({
      ...prev,
      [activeEffect.id]: getEffectDefaults(activeEffect),
    }));
  }, [activeEffect]);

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
