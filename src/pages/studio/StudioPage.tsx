import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCamera } from '../../camera';
import type { EffectParameterValue } from '../../core/types';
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

export function StudioPage() {
  const camera = useCamera();

  const [activeCategory, setActiveCategory] = useState<StudioEffectCategoryId>('tracking');
  const [activeEffectId, setActiveEffectId] = useState<string>(STUDIO_EFFECTS[0].id);
  const [effectSettings, setEffectSettings] = useState<EffectSettingsMap>(() =>
    buildDefaultEffectSettings(),
  );
  const [mirrored, setMirrored] = useState(true);
  const [resolution, setResolution] = useState<ResolutionPreset>(RESOLUTION_PRESETS[1]);
  const [effectsDrawerOpen, setEffectsDrawerOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);

  const activeEffect = useMemo(
    () => STUDIO_EFFECTS.find((fx) => fx.id === activeEffectId) ?? STUDIO_EFFECTS[0],
    [activeEffectId],
  );

  // Close mobile drawers on Escape for keyboard accessibility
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
    // Switching effects updates only UI & pipeline state; camera stream stays uninterrupted
    setActiveEffectId(effect.id);
    setActiveCategory(effect.category);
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
          cameraState={camera.state}
          capabilities={camera.capabilities}
          fps={camera.fps}
          mirrored={mirrored}
          resolution={resolution}
          activeEffect={activeEffect}
          onStart={handleStartCamera}
          onStop={camera.stopCamera}
          onToggleMirror={() => setMirrored((prev) => !prev)}
          onSwitchDevice={handleSwitchDevice}
          onChangeResolution={handleChangeResolution}
        />
      </main>

      <SettingsPanel
        activeEffect={activeEffect}
        values={effectSettings[activeEffect.id] ?? {}}
        cameraState={camera.state}
        mirrored={mirrored}
        resolution={resolution}
        mobileOpen={settingsSheetOpen}
        onChangeParam={handleChangeParam}
        onResetEffect={handleResetEffect}
        onSelectDevice={handleSwitchDevice}
        onChangeResolution={handleChangeResolution}
        onToggleMirror={() => setMirrored((prev) => !prev)}
        onCloseMobile={() => setSettingsSheetOpen(false)}
      />
    </StudioLayout>
  );
}
