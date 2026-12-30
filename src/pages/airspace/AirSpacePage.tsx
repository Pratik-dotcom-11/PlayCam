import { useEffect } from 'react';
import { AirSpaceIntro } from './components/AirSpaceIntro';
import { AirSpaceSetupStage } from './components/AirSpaceSetupStage';
import { AirSpaceSpatialBackdrop } from './components/AirSpaceSpatialBackdrop';
import { AirSpaceWorkspace } from './components/AirSpaceWorkspace';
import { useAirSpace } from './useAirSpace';

export function AirSpacePage() {
  const air = useAirSpace();
  const { snapshot, videoRef, effectCanvasRef, canvasRef } = air;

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
          air.cancelPendingConfirmation();
        } else if (snapshot.navMenuOpen) {
          air.setNavMenuOpen(false);
        } else if (inWorkspace && lifecycle === 'active') {
          air.emergencyPause();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [air, inWorkspace, lifecycle, snapshot.navMenuOpen, snapshot.pendingConfirmation]);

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
          className={`absolute inset-0 w-full h-full object-cover transition-[filter,opacity] duration-300 ${
            snapshot.activeSection === 'canvas' ? 'opacity-28' : 'opacity-58'
          } ${preferences.mirrored ? '-scale-x-100' : ''} ${
            lowLightBoostActive ? 'brightness-125 contrast-105' : ''
          }`}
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
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#171715]/55 via-transparent to-[#171715]/75"
        />
      </div>

      {/* Stage-driven AirSpace experience */}
      {lifecycle === 'inactive' ? (
        <AirSpaceIntro onLaunch={() => void air.launch()} />
      ) : inWorkspace ? (
        <AirSpaceWorkspace
          controller={air.controller}
          snapshot={snapshot}
          onStopCamera={air.stopCamera}
          onPause={air.pause}
          onEmergencyPause={air.emergencyPause}
          onResume={air.resume}
          onRecalibrate={air.startCalibration}
          onRecalibrateNeutralHead={air.recalibrateNeutralHeadAndGaze}
          onClearCalibration={air.clearStoredCalibration}
          onSwitchDevice={(id) => void air.switchDevice(id)}
          onChangeResolution={(w, h) => void air.changeResolution(w, h)}
          onUpdatePreferences={air.updatePreferences}
          onSetActiveSection={air.setActiveSection}
          onNavigateBackSection={air.navigateBackSection}
          onSetDeckTab={air.setDeckTab}
          onNavigateBackTab={air.navigateBackTab}
          onSetNavMenuOpen={air.setNavMenuOpen}
          onToggleNavMenu={air.toggleNavMenu}
          onSetActiveEffect={air.setActiveEffect}
          onSetEffectParameter={air.setEffectParameter}
          onResetActiveEffect={air.resetActiveEffect}
          onSetEffectIntensity={air.setEffectIntensity}
          onAddCanvasObject={air.addCanvasObject}
          onSelectCanvasObject={air.selectCanvasObject}
          onUpdateCanvasObject={air.updateCanvasObject}
          onDeleteCanvasObject={air.deleteCanvasObject}
          onToggleCanvasParticles={air.toggleCanvasParticles}
          onEmitCanvasTrailBurst={air.emitCanvasTrailBurst}
          onClearCanvasObjects={air.clearCanvasObjects}
          onMediaTogglePlay={air.mediaTogglePlay}
          onMediaPrev={air.mediaPrev}
          onMediaNext={air.mediaNext}
          onMediaSelectTrack={air.mediaSelectTrack}
          onMediaSetVolume={air.mediaSetVolume}
          onMediaSeek={air.mediaSeek}
          onAcceptConfirmation={air.acceptPendingConfirmation}
          onCancelConfirmation={air.cancelPendingConfirmation}
          onUpdateGestureMapping={air.updateGestureMapping}
          onResetGestureMappings={air.resetGestureMappings}
          onFocusPanel={air.focusPanel}
          onSelectPanel={air.selectPanel}
          onResizePanel={air.resizePanel}
          onSetPanelVisible={air.setPanelVisible}
          onToggleLockPanel={air.toggleLockPanel}
          onRestoreAllPanels={air.restoreAllPanels}
          onToggleMinimizePanel={air.toggleMinimizePanel}
          onResetLayout={air.resetLayout}
        />
      ) : (
        <AirSpaceSetupStage
          snapshot={snapshot}
          onRetryLaunch={() => void air.launch()}
          onStopCamera={air.stopCamera}
          onCaptureTarget={air.captureCalibrationTarget}
          onRestartCalibration={air.startCalibration}
          onEnterWorkspace={air.enterWorkspaceAfterCalibration}
          onSkipCalibration={air.enterWorkspaceFallback}
          onUpdatePreferences={air.updatePreferences}
        />
      )}
    </div>
  );
}
