import { useEffect, useRef, useState } from 'react';
import {
  AirSpaceController,
  type AirDeckTab,
  type AirGestureActionId,
  type AirGestureName,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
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
  readonly setDeckTab: (tab: AirDeckTab) => void;
  readonly navigateBackTab: () => void;
  readonly setNavMenuOpen: (open: boolean) => void;
  readonly toggleNavMenu: () => void;
  readonly setActiveEffect: (effectId: string | null) => void;
  readonly setEffectIntensity: (intensity: number) => void;
  readonly acceptPendingConfirmation: () => void;
  readonly cancelPendingConfirmation: () => void;
  readonly clearStoredCalibration: () => void;
  readonly updateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly resetGestureMappings: () => void;
  readonly focusPanel: (panelId: string) => void;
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
    setDeckTab: (tab) => controller.setDeckTab(tab),
    navigateBackTab: () => controller.navigateBackTab(),
    setNavMenuOpen: (open) => controller.setNavMenuOpen(open),
    toggleNavMenu: () => controller.toggleNavMenu(),
    setActiveEffect: (effectId) => controller.setActiveEffect(effectId),
    setEffectIntensity: (val) => controller.setEffectIntensity(val),
    acceptPendingConfirmation: () => controller.acceptPendingConfirmation(),
    cancelPendingConfirmation: () => controller.cancelPendingConfirmation(),
    clearStoredCalibration: () => controller.clearStoredCalibration(),
    updateGestureMapping: (gesture, action) => controller.updateGestureMapping(gesture, action),
    resetGestureMappings: () => controller.resetGestureMappings(),
    focusPanel: (panelId: string) => controller.focusPanel(panelId),
    toggleMinimizePanel: (panelId: string) => controller.toggleMinimizePanel(panelId),
    resetLayout: () => controller.resetPanelLayout(),
  };
}
