import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCamera } from '../../camera';
import { useCapture } from '../../capture';
import type {
  EffectParameterValue,
  GestureConfig,
  VisionTaskKind,
} from '../../core/types';
import { createDefaultEffectManager, type EffectManager } from '../../effects';
import { DEFAULT_GESTURE_CONFIG, GestureEngine } from '../../gestures';
import { useVision } from '../../vision';
import { RESOLUTION_PRESETS, STUDIO_EFFECTS } from './catalog';
import { CameraStage } from './components/CameraStage';
import { EffectSidebar } from './components/EffectSidebar';
import { SettingsPanel } from './components/SettingsPanel';
import { StudioHelpModal } from './components/StudioHelpModal';
import { StudioTopBar } from './components/StudioTopBar';
import { StudioLayout } from './StudioLayout';
import type {
  ResolutionPreset,
  StudioEffectCategoryId,
  StudioEffectItem,
} from './types';

const ONBOARD_STORAGE_KEY = 'playcam_studio_onboarded_v1';

export function StudioPage() {
  const camera = useCamera();
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectManagerRef = useRef<EffectManager | null>(null);
  if (!effectManagerRef.current) {
    effectManagerRef.current = createDefaultEffectManager();
  }
  const effectManager = effectManagerRef.current;

  const gestureEngineRef = useRef<GestureEngine | null>(null);
  if (!gestureEngineRef.current) {
    gestureEngineRef.current = new GestureEngine();
  }
  const gestureEngine = gestureEngineRef.current;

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
  const [trackingSensitivity, setTrackingSensitivity] = useState(0.55);
  const [brightness, setBrightness] = useState(1.0);
  const [gesturesEnabled, setGesturesEnabled] = useState(true);
  const [showGestureDebug, setShowGestureDebug] = useState(false);
  const [gestureConfig, setGestureConfig] = useState<GestureConfig>(DEFAULT_GESTURE_CONFIG);
  const [mirrored, setMirrored] = useState(true);
  const [resolution, setResolution] = useState<ResolutionPreset>(RESOLUTION_PRESETS[1]);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [fullscreenNonce, setFullscreenNonce] = useState(0);
  const [showFirstUseGuide, setShowFirstUseGuide] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(ONBOARD_STORAGE_KEY) !== '1';
    } catch {
      return true;
    }
  });

  const activeEffect = useMemo(
    () => STUDIO_EFFECTS.find((fx) => fx.id === activeEffectId) ?? defaultEffect,
    [activeEffectId, defaultEffect],
  );

  const isCameraActive = camera.state.status === 'active';

  // Activate the selected effect inside EffectManager (never restarts camera)
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const w = canvas?.width || resolution.width;
    const h = canvas?.height || resolution.height;
    effectManager.activate(activeEffect.id, w, h);
    setActiveParams(effectManager.getSettings(activeEffect.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEffect.id, effectManager]);

  // Keep active effect dimensions synchronized when camera resolution changes without resetting state
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const w = canvas?.width || resolution.width;
    const h = canvas?.height || resolution.height;
    effectManager.resize(w, h);
  }, [effectManager, resolution.width, resolution.height]);

  // Clean up effect & gesture engine resources deterministically when leaving Studio
  useEffect(() => {
    return () => {
      effectManager.dispose();
      gestureEngine.dispose();
    };
  }, [effectManager, gestureEngine]);

  const vision = useVision({
    videoRef: camera.videoRef,
    overlayCanvasRef,
    cameraActive: isCameraActive,
    activeTasks,
    mirrored,
    showGrid: false,
    effectParams: activeParams,
    effectManager,
    gestureEngine,
    gesturesEnabled,
    confidenceThreshold: trackingSensitivity,
    smoothingAlpha,
  });

  const capture = useCapture({
    videoRef: camera.videoRef,
    overlayCanvasRef,
    mirrored,
    brightness,
    activeEffectId: activeEffect.id,
    cameraActive: isCameraActive,
  });

  const handleDismissGuide = useCallback(() => {
    setShowFirstUseGuide(false);
    try {
      window.localStorage.setItem(ONBOARD_STORAGE_KEY, '1');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, []);

  const handleSelectEffect = useCallback((effect: StudioEffectItem) => {
    setActiveEffectId(effect.id);
    setActiveCategory(effect.category);
    setActiveTasks([...effect.requiredModels]);
    if (window.innerWidth < 1024) {
      setEffectsOpen(false);
    }
  }, []);

  const handleStepEffect = useCallback(
    (delta: number) => {
      const idx = STUDIO_EFFECTS.findIndex((fx) => fx.id === activeEffectId);
      const safeIdx = idx >= 0 ? idx : 0;
      const next = STUDIO_EFFECTS[(safeIdx + delta + STUDIO_EFFECTS.length) % STUDIO_EFFECTS.length];
      setActiveEffectId(next.id);
      setActiveCategory(next.category);
      setActiveTasks([...next.requiredModels]);
    },
    [activeEffectId],
  );

  const handleToggleEffects = useCallback(() => {
    setEffectsOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1024) {
        setInspectorOpen(false);
      }
      return next;
    });
  }, []);

  const handleToggleInspector = useCallback(() => {
    setInspectorOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth < 1024) {
        setEffectsOpen(false);
      }
      return next;
    });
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

  const handleUpdateGestureConfig = useCallback(
    (patch: Partial<GestureConfig>) => {
      const next = gestureEngine.updateConfig(patch);
      setGestureConfig(next);
    },
    [gestureEngine],
  );

  const handleStartCamera = useCallback(() => {
    void camera.startCamera({
      idealWidth: resolution.width,
      idealHeight: resolution.height,
      mirrored,
      deviceId: camera.state.activeDeviceId ?? undefined,
    });
  }, [camera, resolution, mirrored]);

  const handleRestartCamera = useCallback(() => {
    void camera.restartCamera({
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
      if (isCameraActive) {
        void camera.applyResolution(preset.width, preset.height);
      }
    },
    [camera, isCameraActive],
  );

  // Studio keyboard shortcuts (ignored when typing/adjusting form inputs)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        if (event.key === 'Escape') {
          (event.target as HTMLElement).blur();
        }
        return;
      }

      if (event.key === 'Escape') {
        setEffectsOpen(false);
        setInspectorOpen(false);
        setHelpOpen(false);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const lower = event.key.toLowerCase();
      if (event.key === '?') {
        event.preventDefault();
        setHelpOpen((prev) => !prev);
      } else if (event.code === 'Space') {
        event.preventDefault();
        if (isCameraActive) camera.stopCamera();
        else handleStartCamera();
      } else if (lower === 'm') {
        setMirrored((prev) => !prev);
      } else if (lower === 'e') {
        handleToggleEffects();
      } else if (lower === 'i') {
        handleToggleInspector();
      } else if (lower === 'd') {
        setShowGestureDebug((prev) => !prev);
      } else if (lower === 's') {
        void capture.takeScreenshot();
      } else if (lower === 'r') {
        capture.toggleRecording();
      } else if (lower === 'f') {
        setFullscreenNonce((n) => n + 1);
      } else if (event.key === '[') {
        handleStepEffect(-1);
      } else if (event.key === ']') {
        handleStepEffect(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isCameraActive,
    camera,
    capture,
    handleStartCamera,
    handleStepEffect,
    handleToggleEffects,
    handleToggleInspector,
  ]);

  const activeResLabel =
    isCameraActive && camera.state.width > 0
      ? `${camera.state.width}×${camera.state.height}`
      : resolution.label;

  return (
    <StudioLayout
      topBar={
        <StudioTopBar
          activeEffectName={activeEffect.name}
          isRecording={capture.isRecording}
          recordingSeconds={capture.recordingSeconds}
          isCameraActive={isCameraActive}
          fps={camera.fps}
          resolutionLabel={activeResLabel}
          effectsOpen={effectsOpen}
          inspectorOpen={inspectorOpen}
          onToggleEffects={handleToggleEffects}
          onToggleInspector={handleToggleInspector}
          onOpenHelp={() => setHelpOpen(true)}
        />
      }
    >
      <main className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0D0D0B] overflow-hidden">
        <CameraStage
          videoRef={camera.videoRef}
          overlayCanvasRef={overlayCanvasRef}
          cameraState={camera.state}
          capabilities={camera.capabilities}
          fps={camera.fps}
          mirrored={mirrored}
          brightness={brightness}
          resolution={resolution}
          activeEffect={activeEffect}
          activeTasks={activeTasks}
          visionStatus={vision.status}
          gestureSnapshot={vision.gestureSnapshot}
          gestureConfig={gestureConfig}
          showGestureDebug={showGestureDebug}
          isRecording={capture.isRecording}
          recordingSeconds={capture.recordingSeconds}
          maxRecordingSeconds={capture.maxRecordingSeconds}
          recordingSupported={capture.recordingSupported}
          recordingFormatLabel={capture.formatLabel}
          captureMessage={capture.statusMessage}
          showFirstUseGuide={showFirstUseGuide}
          fullscreenTriggerNonce={fullscreenNonce}
          effectsOpen={effectsOpen}
          inspectorOpen={inspectorOpen}
          onToggleEffects={handleToggleEffects}
          onToggleInspector={handleToggleInspector}
          onStepEffect={handleStepEffect}
          onDismissGuide={handleDismissGuide}
          onCloseGestureDebug={() => setShowGestureDebug(false)}
          onRetryModel={vision.retryLoad}
          onStart={handleStartCamera}
          onStop={camera.stopCamera}
          onRestart={handleRestartCamera}
          onToggleMirror={() => setMirrored((prev) => !prev)}
          onSwitchDevice={handleSwitchDevice}
          onChangeResolution={handleChangeResolution}
          onScreenshot={() => void capture.takeScreenshot()}
          onToggleRecording={capture.toggleRecording}
        />
      </main>

      <EffectSidebar
        open={effectsOpen}
        activeCategory={activeCategory}
        activeEffectId={activeEffect.id}
        onSelectCategory={setActiveCategory}
        onSelectEffect={handleSelectEffect}
        onClose={() => setEffectsOpen(false)}
      />

      <SettingsPanel
        open={inspectorOpen}
        activeEffect={activeEffect}
        values={activeParams}
        cameraState={camera.state}
        mirrored={mirrored}
        brightness={brightness}
        trackingSensitivity={trackingSensitivity}
        resolution={resolution}
        activeTasks={activeTasks}
        visionStatus={vision.status}
        smoothingAlpha={smoothingAlpha}
        gesturesEnabled={gesturesEnabled}
        showGestureDebug={showGestureDebug}
        gestureConfig={gestureConfig}
        onChangeParam={handleChangeParam}
        onResetEffect={handleResetEffect}
        onToggleTask={handleToggleTask}
        onChangeSmoothing={setSmoothingAlpha}
        onChangeTrackingSensitivity={setTrackingSensitivity}
        onChangeBrightness={setBrightness}
        onRestartCamera={handleRestartCamera}
        onToggleGestures={() => setGesturesEnabled((prev) => !prev)}
        onToggleGestureDebug={() => setShowGestureDebug((prev) => !prev)}
        onUpdateGestureConfig={handleUpdateGestureConfig}
        onSelectDevice={handleSwitchDevice}
        onChangeResolution={handleChangeResolution}
        onToggleMirror={() => setMirrored((prev) => !prev)}
        onClose={() => setInspectorOpen(false)}
      />

      <StudioHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </StudioLayout>
  );
}
