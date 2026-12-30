import { useEffect } from 'react';
import { AirSpaceIntro } from './components/AirSpaceIntro';
import { AirSpaceSetupStage } from './components/AirSpaceSetupStage';
import { AirSpaceSpatialBackdrop } from './components/AirSpaceSpatialBackdrop';
import { AirSpaceWorkspace } from './components/AirSpaceWorkspace';
import { useAirSpace } from './useAirSpace';

export function AirSpacePage() {
  const {
    controller,
    snapshot,
    videoRef,
    effectCanvasRef,
    canvasRef,
    launch,
    stopCamera,
    pause,
    emergencyPause,
    resume,
    startCalibration,
    captureCalibrationTarget,
    enterWorkspaceAfterCalibration,
    enterWorkspaceFallback,
    switchDevice,
    changeResolution,
    updatePreferences,
    setDeckTab,
    navigateBackTab,
    setNavMenuOpen,
    toggleNavMenu,
    setActiveEffect,
    setEffectIntensity,
    acceptPendingConfirmation,
    cancelPendingConfirmation,
    clearStoredCalibration,
    updateGestureMapping,
    resetGestureMappings,
    focusPanel,
    toggleMinimizePanel,
    resetLayout,
  } = useAirSpace();

  const { lifecycle, camera, tracking, preferences, headPose } = snapshot;
  const showVideoLayer = lifecycle !== 'inactive' && lifecycle !== 'error';
  const inWorkspace =
    lifecycle === 'active' || lifecycle === 'paused' || lifecycle === 'tracking_lost';
  const lowLightBoostActive = tracking.lowLightWarning && preferences.lowLightCompensation;

  // Global keyboard safety & conventional input preservation (Escape = emergency pause / cancel modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        if (snapshot.pendingConfirmation) {
          cancelPendingConfirmation();
        } else if (snapshot.navMenuOpen) {
          setNavMenuOpen(false);
        } else if (inWorkspace && lifecycle === 'active') {
          emergencyPause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cancelPendingConfirmation,
    emergencyPause,
    inWorkspace,
    lifecycle,
    setNavMenuOpen,
    snapshot.navMenuOpen,
    snapshot.pendingConfirmation,
  ]);

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#171715] text-[#F1EDE4] overflow-hidden select-none">
      {/* Restrained 3D spatial horizon driven subtly by head orientation */}
      <AirSpaceSpatialBackdrop headPose={headPose} lifecycle={lifecycle} />

      {/* Always-mounted local camera, PlayCam effects engine & tracking overlay layer */}
      <div
        aria-hidden={!showVideoLayer}
        className={`fixed inset-0 z-10 transition-opacity duration-300 ${
          showVideoLayer && camera.ready ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover opacity-55 transition-[filter] duration-300 ${
            preferences.mirrored ? '-scale-x-100' : ''
          } ${lowLightBoostActive ? 'brightness-125 contrast-105' : ''}`}
        />
        {/* Real PlayCam Effects Engine render canvas */}
        <canvas
          ref={effectCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
        />
        {/* AirSpace Tracking Skeleton, 6-state Cursor & HUD canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#171715]/55 via-transparent to-[#171715]/70"
        />
      </div>

      {/* Stage-driven AirSpace experience */}
      {lifecycle === 'inactive' ? (
        <AirSpaceIntro onLaunch={() => void launch()} />
      ) : inWorkspace ? (
        <AirSpaceWorkspace
          controller={controller}
          snapshot={snapshot}
          onStopCamera={stopCamera}
          onPause={pause}
          onEmergencyPause={emergencyPause}
          onResume={resume}
          onRecalibrate={startCalibration}
          onClearCalibration={clearStoredCalibration}
          onSwitchDevice={(id) => void switchDevice(id)}
          onChangeResolution={(w, h) => void changeResolution(w, h)}
          onUpdatePreferences={updatePreferences}
          onSetDeckTab={setDeckTab}
          onNavigateBackTab={navigateBackTab}
          onSetNavMenuOpen={setNavMenuOpen}
          onToggleNavMenu={toggleNavMenu}
          onSetActiveEffect={setActiveEffect}
          onSetEffectIntensity={setEffectIntensity}
          onAcceptConfirmation={acceptPendingConfirmation}
          onCancelConfirmation={cancelPendingConfirmation}
          onUpdateGestureMapping={updateGestureMapping}
          onResetGestureMappings={resetGestureMappings}
          onFocusPanel={focusPanel}
          onToggleMinimizePanel={toggleMinimizePanel}
          onResetLayout={resetLayout}
        />
      ) : (
        <AirSpaceSetupStage
          snapshot={snapshot}
          onRetryLaunch={() => void launch()}
          onStopCamera={stopCamera}
          onCaptureTarget={captureCalibrationTarget}
          onRestartCalibration={startCalibration}
          onEnterWorkspace={enterWorkspaceAfterCalibration}
          onSkipCalibration={enterWorkspaceFallback}
          onUpdatePreferences={updatePreferences}
        />
      )}
    </div>
  );
}
