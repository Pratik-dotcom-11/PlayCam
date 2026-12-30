import { useEffect, useRef, useState } from 'react';
import {
  AirSpaceController,
  type AirCanvasObject,
  type AirCanvasObjectKind,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirOperatingMode,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirWorkspaceSection,
} from '../../airspace';

export interface UseAirSpaceResult {
  readonly controller: AirSpaceController;
  readonly snapshot: AirSpaceSnapshot;
  readonly videoRef: React.RefObject<HTMLVideoElement | null>;
  readonly effectCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly canvasRef: React.RefObject<HTMLCanvasElement | null>;
  readonly launch: () => Promise<void>;
  readonly stopCamera: () => void;
  readonly pause: () => void;
  readonly emergencyPause: () => void;
  readonly resume: () => void;
  readonly startCalibration: () => void;
  readonly captureCalibrationTarget: () => { readonly ok: boolean; readonly reason?: string };
  readonly enterWorkspaceAfterCalibration: () => void;
  readonly enterWorkspaceFallback: () => void;
  readonly switchDevice: (deviceId: string) => Promise<void>;
  readonly changeResolution: (width: number, height: number) => Promise<void>;
  readonly updatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
  readonly setOperatingMode: (mode: AirOperatingMode) => { readonly ok: boolean; readonly reason?: string };
  readonly cycleOperatingMode: () => { readonly ok: boolean; readonly reason?: string };
  readonly resetAllSettings: () => void;
  readonly setActiveSection: (section: AirWorkspaceSection) => void;
  readonly navigateBackSection: () => void;
  readonly setDeckTab: (tab: AirDeckTab) => void;
  readonly navigateBackTab: () => void;
  readonly setNavMenuOpen: (open: boolean) => void;
  readonly toggleNavMenu: () => void;
  readonly setActiveEffect: (effectId: string | null) => void;
  readonly setEffectParameter: (
    effectId: string,
    key: string,
    value: number | boolean | string,
  ) => void;
  readonly resetActiveEffect: () => void;
  readonly setEffectIntensity: (intensity: number) => void;
  readonly addCanvasObject: (kind: AirCanvasObjectKind) => void;
  readonly selectCanvasObject: (id: string | null) => void;
  readonly updateCanvasObject: (
    id: string,
    patch: Partial<Pick<AirCanvasObject, 'color' | 'position' | 'rotation' | 'scale'>>,
  ) => void;
  readonly deleteCanvasObject: (id: string) => void;
  readonly toggleCanvasParticles: () => void;
  readonly emitCanvasTrailBurst: () => void;
  readonly clearCanvasObjects: () => void;
  readonly mediaTogglePlay: () => void;
  readonly mediaPrev: () => void;
  readonly mediaNext: () => void;
  readonly mediaSelectTrack: (index: number) => void;
  readonly mediaSetVolume: (volume: number) => void;
  readonly mediaSeek: (seconds: number) => void;
  readonly acceptPendingConfirmation: () => void;
  readonly cancelPendingConfirmation: () => void;
  readonly clearStoredCalibration: () => void;
  readonly recalibrateNeutralHeadAndGaze: () => { readonly ok: boolean; readonly reason?: string };
  readonly updateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly resetGestureMappings: () => void;
  readonly focusPanel: (panelId: string) => void;
  readonly selectPanel: (panelId: string) => void;
  readonly resizePanel: (panelId: string, width: number, height: number) => void;
  readonly setPanelVisible: (panelId: string, visible: boolean) => void;
  readonly toggleLockPanel: (panelId: string) => void;
  readonly restoreAllPanels: () => void;
  readonly toggleMinimizePanel: (panelId: string) => void;
  readonly resetLayout: () => void;
}

export function useAirSpace(): UseAirSpaceResult {
  const controllerRef = useRef<AirSpaceController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new AirSpaceController();
  }
  const controller = controllerRef.current;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const effectCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snapshot, setSnapshot] = useState<AirSpaceSnapshot>(() => {
    let initial!: AirSpaceSnapshot;
    const unsub = controller.subscribe((s) => {
      initial = s;
    });
    unsub();
    return initial;
  });

  useEffect(() => {
    controller.attachStageElements(
      videoRef.current,
      canvasRef.current,
      effectCanvasRef.current,
    );
    const unsubscribe = controller.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      controller.dispose();
    };
  }, [controller]);

  return {
    controller,
    snapshot,
    videoRef,
    effectCanvasRef,
    canvasRef,
    launch: () => controller.launch(),
    stopCamera: () => controller.stopCameraAndExitToIntro(),
    pause: () => controller.pause(),
    emergencyPause: () => controller.emergencyPause(),
    resume: () => controller.resume(),
    startCalibration: () => controller.startCalibration(),
    captureCalibrationTarget: () => controller.captureCalibrationTarget(),
    enterWorkspaceAfterCalibration: () => controller.enterWorkspaceAfterCalibration(),
    enterWorkspaceFallback: () => controller.enterWorkspaceWithFallback(),
    switchDevice: (id: string) => controller.switchCameraDevice(id),
    changeResolution: (w: number, h: number) => controller.changeResolution(w, h),
    updatePreferences: (patch) => controller.updatePreferences(patch),
    setOperatingMode: (mode) => controller.setOperatingMode(mode),
    cycleOperatingMode: () => controller.cycleOperatingMode(),
    resetAllSettings: () => controller.resetAllSettings(),
    setActiveSection: (section) => controller.setActiveSection(section),
    navigateBackSection: () => controller.navigateBackSection(),
    setDeckTab: (tab) => controller.setDeckTab(tab),
    navigateBackTab: () => controller.navigateBackTab(),
    setNavMenuOpen: (open) => controller.setNavMenuOpen(open),
    toggleNavMenu: () => controller.toggleNavMenu(),
    setActiveEffect: (effectId) => controller.setActiveEffect(effectId),
    setEffectParameter: (effectId, key, value) =>
      controller.setEffectParameter(effectId, key, value),
    resetActiveEffect: () => controller.resetActiveEffect(),
    setEffectIntensity: (val) => controller.setEffectIntensity(val),
    addCanvasObject: (kind) => controller.addCanvasObject(kind),
    selectCanvasObject: (id) => controller.selectCanvasObject(id),
    updateCanvasObject: (id, patch) => controller.updateCanvasObject(id, patch),
    deleteCanvasObject: (id) => controller.deleteCanvasObject(id),
    toggleCanvasParticles: () => controller.toggleCanvasParticles(),
    emitCanvasTrailBurst: () => controller.emitCanvasTrailBurst(),
    clearCanvasObjects: () => controller.clearCanvasObjects(),
    mediaTogglePlay: () => controller.mediaTogglePlay(),
    mediaPrev: () => controller.mediaPrev(),
    mediaNext: () => controller.mediaNext(),
    mediaSelectTrack: (idx) => controller.mediaSelectTrack(idx),
    mediaSetVolume: (v) => controller.mediaSetVolume(v),
    mediaSeek: (s) => controller.mediaSeek(s),
    acceptPendingConfirmation: () => controller.acceptPendingConfirmation(),
    cancelPendingConfirmation: () => controller.cancelPendingConfirmation(),
    clearStoredCalibration: () => controller.clearStoredCalibration(),
    recalibrateNeutralHeadAndGaze: () => controller.recalibrateNeutralHeadAndGaze(),
    updateGestureMapping: (gesture, action) => controller.updateGestureMapping(gesture, action),
    resetGestureMappings: () => controller.resetGestureMappings(),
    focusPanel: (panelId: string) => controller.focusPanel(panelId),
    selectPanel: (panelId: string) => controller.selectPanel(panelId),
    resizePanel: (panelId: string, w: number, h: number) =>
      controller.resizePanel(panelId, w, h),
    setPanelVisible: (panelId: string, visible: boolean) =>
      controller.setPanelVisible(panelId, visible),
    toggleLockPanel: (panelId: string) => controller.toggleLockPanel(panelId),
    restoreAllPanels: () => controller.restoreAllPanels(),
    toggleMinimizePanel: (panelId: string) => controller.toggleMinimizePanel(panelId),
    resetLayout: () => controller.resetPanelLayout(),
  };
}
