import { useEffect, useState } from 'react';
import type { AirTutorialStepId } from '../../airspace';
import { AirSpaceIntro } from './components/AirSpaceIntro';
import { AirSpaceSetupStage } from './components/AirSpaceSetupStage';
import { AirSpaceSpatialBackdrop } from './components/AirSpaceSpatialBackdrop';
import { AirSpaceWorkspace } from './components/AirSpaceWorkspace';
import { AirTutorialOverlay } from './components/AirTutorialOverlay';
import { useAirSpace } from './useAirSpace';

export function AirSpacePage() {
  const air = useAirSpace();
  const { snapshot, videoRef, effectCanvasRef, canvasRef } = air;

  const { lifecycle, camera, tracking, preferences, headPose } = snapshot;
  const showVideoLayer = lifecycle !== 'inactive' && lifecycle !== 'error';
  const inWorkspace =
    lifecycle === 'active' || lifecycle === 'paused' || lifecycle === 'tracking_lost';
  const lowLightBoostActive = tracking.lowLightWarning && preferences.lowLightCompensation;

  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStepId, setTutorialStepId] = useState<AirTutorialStepId | null>(null);
  const [tutorialSingleMode, setTutorialSingleMode] = useState(false);

  const openFullTutorial = () => {
    setTutorialStepId(null);
    setTutorialSingleMode(false);
    setTutorialOpen(true);
  };

  const openRelearnGesture = (stepId: AirTutorialStepId) => {
    setTutorialStepId(stepId);
    setTutorialSingleMode(true);
    setTutorialOpen(true);
  };

  // Global keyboard fallback & accessibility shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (helpOpen) {
          setHelpOpen(false);
        } else if (settingsOpen) {
          setSettingsOpen(false);
        } else if (tutorialOpen) {
          setTutorialOpen(false);
          if (!tutorialSingleMode && !preferences.tutorialCompleted) {
            air.updatePreferences({ tutorialDismissed: true });
          }
        } else if (snapshot.pendingConfirmation) {
          air.cancelPendingConfirmation();
        } else if (snapshot.navMenuOpen) {
          air.setNavMenuOpen(false);
        } else if (inWorkspace && lifecycle === 'active') {
          air.emergencyPause();
        }
        return;
      }

      if (!inWorkspace || tutorialOpen) return;

      if (e.key === '1') {
        air.setOperatingMode('precision');
      } else if (e.key === '2') {
        air.setOperatingMode('navigation');
      } else if (e.key === '3') {
        air.setOperatingMode('creative');
      } else if (e.key === 'm' || e.key === 'M') {
        air.toggleNavMenu();
      } else if (e.key === 'h' || e.key === 'H' || e.key === '?') {
        setHelpOpen((v) => !v);
      } else if (e.key === 't' || e.key === 'T') {
        openFullTutorial();
      } else if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        if (lifecycle === 'paused') air.resume();
        else air.pause();
      } else if (e.altKey && e.key === 'ArrowRight') {
        air.controller.cycleSection(1);
      } else if (e.altKey && e.key === 'ArrowLeft') {
        air.controller.cycleSection(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    air,
    helpOpen,
    inWorkspace,
    lifecycle,
    preferences.tutorialCompleted,
    settingsOpen,
    snapshot.navMenuOpen,
    snapshot.pendingConfirmation,
    tutorialOpen,
    tutorialSingleMode,
  ]);

  const videoOpacityClass = !preferences.cameraPreviewEnabled
    ? 'opacity-0'
    : snapshot.activeSection === 'canvas'
      ? 'opacity-28'
      : 'opacity-58';

  return (
    <div
      className={`airspace-root relative min-h-[100dvh] w-full bg-[#171715] text-[#F1EDE4] overflow-hidden select-none ${
        preferences.reducedMotion ? 'motion-reduce' : ''
      }`}
    >
      {/* Restrained 3D spatial horizon driven subtly by head orientation (single WebGL context) */}
      <AirSpaceSpatialBackdrop
        headPose={headPose}
        lifecycle={lifecycle}
        reducedMotion={preferences.reducedMotion}
        suppressed={inWorkspace && snapshot.activeSection === 'canvas'}
      />

      {/* Always-mounted local camera, PlayCam effects engine & tracking overlay layer */}
      <div
        aria-hidden={!showVideoLayer}
        className={`fixed inset-0 z-10 ${preferences.reducedMotion ? '' : 'transition-opacity duration-300'} ${
          showVideoLayer && camera.ready ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            preferences.reducedMotion ? '' : 'transition-[filter,opacity] duration-300'
          } ${videoOpacityClass} ${preferences.mirrored ? '-scale-x-100' : ''} ${
            lowLightBoostActive ? 'brightness-125 contrast-105' : ''
          }`}
        />
        {/* Real PlayCam Effects Engine render canvas */}
        <canvas
          ref={effectCanvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
        />
        {/* AirSpace Tracking Skeleton, Virtual Cursor & Minimal Feedback canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#171715]/60 via-transparent to-[#171715]/78"
        />
      </div>

      {/* Stage-driven AirSpace experience */}
      {lifecycle === 'inactive' ? (
        <AirSpaceIntro onLaunch={() => void air.launch()} />
      ) : inWorkspace ? (
        <AirSpaceWorkspace
          controller={air.controller}
          snapshot={snapshot}
          helpOpen={helpOpen}
          settingsOpen={settingsOpen}
          onSetHelpOpen={setHelpOpen}
          onSetSettingsOpen={setSettingsOpen}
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
          onSetOperatingMode={air.setOperatingMode}
          onResetAllSettings={air.resetAllSettings}
          onOpenTutorial={openFullTutorial}
          onRelearnGesture={openRelearnGesture}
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
          onOpenAdvancedTutorial={openFullTutorial}
          onUpdatePreferences={air.updatePreferences}
        />
      )}

      {/* Optional Advanced Guided Practice Overlay (launched from Help or Wizard Ready screen) */}
      <AirTutorialOverlay
        open={tutorialOpen && inWorkspace}
        snapshot={snapshot}
        initialStepId={tutorialStepId}
        singleLessonMode={tutorialSingleMode}
        onSelectMode={(mode) => {
          air.setOperatingMode(mode);
        }}
        onComplete={(completedAll) => {
          setTutorialOpen(false);
          if (completedAll) {
            air.updatePreferences({ tutorialCompleted: true, tutorialDismissed: true });
          } else {
            air.updatePreferences({ tutorialDismissed: true });
          }
        }}
        onDismiss={() => {
          setTutorialOpen(false);
          if (!tutorialSingleMode && !preferences.tutorialCompleted) {
            air.updatePreferences({ tutorialDismissed: true });
          }
        }}
      />
    </div>
  );
}
