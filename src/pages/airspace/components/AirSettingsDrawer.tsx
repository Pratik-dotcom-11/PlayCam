import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ChevronRight, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import {
  CAMERA_RESOLUTION_PRESETS,
  GESTURE_ACTION_LABELS,
  GESTURE_LABELS,
  type AirCameraResolutionPreset,
  type AirGestureActionId,
  type AirGestureName,
  type AirHeadTiltAction,
  type AirSpaceSnapshot,
  type AirSpaceUserPreferences,
  type AirTwoHandMode,
} from '../../../airspace';

interface AirSettingsDrawerProps {
  readonly open: boolean;
  readonly snapshot: AirSpaceSnapshot;
  readonly onClose: () => void;
  readonly onUpdatePreferences: (patch: Partial<AirSpaceUserPreferences>) => void;
  readonly onSwitchDevice: (deviceId: string) => void;
  readonly onChangeResolution: (width: number, height: number) => void;
  readonly onRecalibrate: () => void;
  readonly onRecalibrateNeutralHead: () => { readonly ok: boolean; readonly reason?: string };
  readonly onClearCalibration: () => void;
  readonly onResetAllSettings: () => void;
  readonly onUpdateGestureMapping: (
    gesture: Exclude<AirGestureName, 'none'>,
    action: AirGestureActionId,
  ) => { readonly ok: boolean; readonly reason?: string };
  readonly onResetGestureMappings: () => void;
}

const CUSTOMIZABLE_GESTURES: readonly Exclude<AirGestureName, 'none'>[] = [
  'pinch',
  'open_palm',
  'two_finger',
  'pointing',
  'closed_fist',
  'thumb_up',
  'two_hand_spread',
  'two_hand_pinch_zoom',
  'two_hand_swipe',
  'two_hand_rotate',
];

const ACTION_OPTIONS: readonly AirGestureActionId[] = [
  'none',
  'click_or_drag',
  'precision_mode_hold',
  'scroll_or_navigate',
  'toggle_controls',
  'confirm_target',
  'grab_workspace_drag',
  'adjust_cursor_range_up',
  'adjust_cursor_range_down',
  'switch_panel_tab',
  'cycle_mode',
  'pause_toggle',
];

function SettingToggle({
  label,
  description,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full py-3.5 flex items-center justify-between gap-4 text-left border-b border-[rgba(241,237,228,0.08)] cursor-pointer group"
    >
      <div className="space-y-0.5 min-w-0">
        <div className="text-[13.5px] font-medium text-[#F1EDE4] group-hover:text-[#D8794D] transition-colors">
          {label}
        </div>
        <div className="text-[12px] text-[#8B927E] leading-snug">{description}</div>
      </div>
      <span
        className={`shrink-0 w-10 h-5.5 p-0.5 border transition-colors flex items-center ${
          checked
            ? 'border-[#C6D47B]/70 bg-[#C6D47B]/20 justify-end'
            : 'border-[rgba(241,237,228,0.18)] bg-[#24231F] justify-start'
        }`}
      >
        <span
          className={`w-4 h-4 transition-colors ${checked ? 'bg-[#C6D47B]' : 'bg-[#787469]'}`}
        />
      </span>
    </button>
  );
}

function SettingSlider({
  label,
  description,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: {
  readonly label: string;
  readonly description: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly displayValue: string;
  readonly onChange: (next: number) => void;
}) {
  return (
    <div className="py-3.5 space-y-2.5 border-b border-[rgba(241,237,228,0.08)]">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-[13.5px] font-medium text-[#F1EDE4]">{label}</div>
          <div className="text-[12px] text-[#8B927E] leading-snug">{description}</div>
        </div>
        <span className="font-mono text-[11.5px] text-[#D9D3C7] tabular-nums shrink-0 pt-0.5">
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[#D8794D] cursor-pointer"
      />
    </div>
  );
}

/**
 * Two-level Settings Drawer using progressive disclosure:
 *   - Basic Settings (default): 8 everyday controls in plain language
 *   - Advanced Settings (behind button): full CV tuning, head/gaze/two-hand options,
 *     custom gesture mappings, reset controls, and Developer Diagnostics.
 */
export function AirSettingsDrawer({
  open,
  snapshot,
  onClose,
  onUpdatePreferences,
  onSwitchDevice,
  onChangeResolution,
  onRecalibrate,
  onRecalibrateNeutralHead,
  onClearCalibration,
  onResetAllSettings,
  onUpdateGestureMapping,
  onResetGestureMappings,
}: AirSettingsDrawerProps) {
  const [level, setLevel] = useState<'basic' | 'advanced'>('basic');
  const [notice, setNotice] = useState<string | null>(null);
  const { preferences, camera, tracking, cursor, headPose } = snapshot;

  const showNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice((prev) => (prev === text ? null : prev)), 3200);
  };

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="AirSpace settings"
          initial={preferences.reducedMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={preferences.reducedMotion ? undefined : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#171715]/68 backdrop-blur-[3px] pointer-events-auto"
          onClick={onClose}
        >
          <motion.aside
            initial={preferences.reducedMotion ? false : { x: 28, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={preferences.reducedMotion ? undefined : { x: 28, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[440px] h-full bg-[#171715] border-l border-[rgba(241,237,228,0.14)] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-[rgba(241,237,228,0.10)] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                {level === 'advanced' ? (
                  <button
                    type="button"
                    onClick={() => setLevel('basic')}
                    aria-label="Back to basic settings"
                    className="w-8 h-8 inline-flex items-center justify-center border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : null}
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold tracking-[-0.02em] text-[#F1EDE4] truncate">
                    {level === 'basic' ? 'Settings' : 'Advanced Settings'}
                  </h2>
                  <p className="text-[12px] text-[#8B927E] truncate">
                    {level === 'basic'
                      ? 'Everyday controls for comfort and camera'
                      : 'Tracking tuning, gesture rules & diagnostics'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="w-9 h-9 inline-flex items-center justify-center border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[#A8A398] hover:text-[#F1EDE4] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {notice ? (
              <div className="px-6 py-2.5 bg-[#24231F] border-b border-[rgba(241,237,228,0.10)] text-[12px] text-[#C6D47B]">
                {notice}
              </div>
            ) : null}

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
              {level === 'basic' ? (
                <>
                  <SettingSlider
                    label="Cursor speed"
                    description="How quickly the pointer moves with your hand."
                    value={preferences.cursorSpeed}
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    displayValue={`${Math.round(preferences.cursorSpeed * 100)}%`}
                    onChange={(v) => onUpdatePreferences({ cursorSpeed: v })}
                  />

                  <SettingSlider
                    label="Cursor sensitivity"
                    description="How far the cursor travels from smaller hand movements."
                    value={preferences.handSensitivity}
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    displayValue={`${Math.round(preferences.handSensitivity * 100)}%`}
                    onChange={(v) => onUpdatePreferences({ handSensitivity: v })}
                  />

                  {/* Preferred hand */}
                  <div className="py-3.5 space-y-2.5 border-b border-[rgba(241,237,228,0.08)]">
                    <div className="text-[13.5px] font-medium text-[#F1EDE4]">Preferred hand</div>
                    <div className="text-[12px] text-[#8B927E]">
                      Choose which hand controls your cursor first.
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {(['auto', 'Right', 'Left'] as const).map((hand) => (
                        <button
                          key={hand}
                          type="button"
                          onClick={() => onUpdatePreferences({ preferredHand: hand })}
                          className={`h-9 text-[12.5px] font-medium border transition-colors cursor-pointer ${
                            preferences.preferredHand === hand
                              ? 'border-[#D8794D] bg-[#D8794D]/16 text-[#F1EDE4]'
                              : 'border-[rgba(241,237,228,0.12)] bg-[#24231F] text-[#A8A398] hover:text-[#F1EDE4]'
                          }`}
                        >
                          {hand === 'auto' ? 'Either' : hand}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Camera selection */}
                  <div className="py-3.5 space-y-2 border-b border-[rgba(241,237,228,0.08)]">
                    <label htmlFor="basic-camera-select" className="block text-[13.5px] font-medium text-[#F1EDE4]">
                      Camera
                    </label>
                    <p className="text-[12px] text-[#8B927E]">
                      Pick which webcam AirSpace watches.
                    </p>
                    <select
                      id="basic-camera-select"
                      value={camera.activeDeviceId ?? ''}
                      onChange={(e) => {
                        if (e.target.value) onSwitchDevice(e.target.value);
                      }}
                      className="w-full h-9 px-3 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[12.5px] text-[#F1EDE4] cursor-pointer"
                    >
                      {camera.availableDevices.length === 0 ? (
                        <option value="">Default camera</option>
                      ) : (
                        camera.availableDevices.map((d, idx) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `Camera ${idx + 1}`}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <SettingToggle
                    label="Mirror camera preview"
                    description="Makes moving right feel like looking in a mirror."
                    checked={preferences.mirrored}
                    onChange={(mirrored) => onUpdatePreferences({ mirrored })}
                  />

                  <SettingToggle
                    label="Tracking visualisation"
                    description="Show subtle hand and face lines over the camera view."
                    checked={preferences.showTrackingOverlay}
                    onChange={(showTrackingOverlay) => onUpdatePreferences({ showTrackingOverlay })}
                  />

                  <SettingToggle
                    label="Sound feedback"
                    description="Play a soft tone on clicks, mode changes, and menu open."
                    checked={preferences.soundFeedback}
                    onChange={(soundFeedback) => onUpdatePreferences({ soundFeedback })}
                  />

                  <SettingToggle
                    label="Reduce animations"
                    description="Use calmer transitions and keep visual trails subtle."
                    checked={preferences.reducedMotion}
                    onChange={(reducedMotion) => onUpdatePreferences({ reducedMotion })}
                  />

                  {/* Entry into Level 2 Advanced Settings */}
                  <div className="pt-5">
                    <button
                      type="button"
                      onClick={() => setLevel('advanced')}
                      className="w-full px-4 py-3.5 bg-[#24231F] border border-[rgba(241,237,228,0.14)] hover:border-[#D8794D] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SlidersHorizontal className="w-4 h-4 text-[#D8794D] shrink-0" aria-hidden="true" />
                        <div>
                          <div className="text-[13.5px] font-medium text-[#F1EDE4]">
                            Advanced Settings
                          </div>
                          <div className="text-[11.5px] text-[#8B927E]">
                            Smoothing, thresholds, head/gaze, custom gestures &amp; diagnostics
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#8B927E] shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Section: Precision & Detection */}
                  <p className="pt-2 text-[11.5px] font-medium text-[#D8794D]">
                    Tracking &amp; Detection
                  </p>

                  <SettingSlider
                    label="Landmark smoothing"
                    description="Higher values reduce jitter; lower values feel snappier."
                    value={preferences.cursorSmoothing}
                    min={0.1}
                    max={0.85}
                    step={0.02}
                    displayValue={preferences.cursorSmoothing.toFixed(2)}
                    onChange={(cursorSmoothing) => onUpdatePreferences({ cursorSmoothing })}
                  />

                  <SettingSlider
                    label="Confidence threshold"
                    description="Minimum detection certainty required to accept tracking."
                    value={preferences.confidenceThreshold}
                    min={0.25}
                    max={0.85}
                    step={0.02}
                    displayValue={`${Math.round(preferences.confidenceThreshold * 100)}%`}
                    onChange={(confidenceThreshold) => onUpdatePreferences({ confidenceThreshold })}
                  />

                  <SettingSlider
                    label="Dead zone"
                    description="Ignore tiny involuntary micro-movements while resting."
                    value={preferences.deadZone}
                    min={0}
                    max={0.025}
                    step={0.001}
                    displayValue={preferences.deadZone.toFixed(3)}
                    onChange={(deadZone) => onUpdatePreferences({ deadZone })}
                  />

                  <SettingSlider
                    label="Inference frequency limit"
                    description="0 = automatic. Higher values reduce CPU load on slower devices."
                    value={preferences.inferenceIntervalMs}
                    min={0}
                    max={150}
                    step={10}
                    displayValue={
                      preferences.inferenceIntervalMs === 0
                        ? 'Auto'
                        : `${preferences.inferenceIntervalMs} ms`
                    }
                    onChange={(inferenceIntervalMs) =>
                      onUpdatePreferences({ inferenceIntervalMs })
                    }
                  />

                  <div className="py-3.5 space-y-2 border-b border-[rgba(241,237,228,0.08)]">
                    <label htmlFor="adv-res-select" className="block text-[13.5px] font-medium text-[#F1EDE4]">
                      Camera resolution
                    </label>
                    <select
                      id="adv-res-select"
                      value={preferences.cameraResolutionPreset}
                      onChange={(e) => {
                        const preset = e.target.value as AirCameraResolutionPreset;
                        const cfg = CAMERA_RESOLUTION_PRESETS[preset];
                        onUpdatePreferences({ cameraResolutionPreset: preset });
                        onChangeResolution(cfg.width, cfg.height);
                      }}
                      className="w-full h-9 px-3 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[12.5px] text-[#F1EDE4] cursor-pointer"
                    >
                      {(Object.keys(CAMERA_RESOLUTION_PRESETS) as AirCameraResolutionPreset[]).map((p) => (
                        <option key={p} value={p}>
                          {CAMERA_RESOLUTION_PRESETS[p].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Section: Gesture Timing */}
                  <p className="pt-5 text-[11.5px] font-medium text-[#D8794D]">
                    Gesture Timing
                  </p>

                  <SettingSlider
                    label="Pinch sensitivity"
                    description="Normalized thumb-index distance to register a pinch."
                    value={preferences.pinchThreshold}
                    min={0.2}
                    max={0.55}
                    step={0.01}
                    displayValue={preferences.pinchThreshold.toFixed(2)}
                    onChange={(pinchThreshold) => onUpdatePreferences({ pinchThreshold })}
                  />

                  <SettingSlider
                    label="Gesture activation delay"
                    description="Hold multiplier before discrete gestures activate."
                    value={preferences.gestureActivationDelayScale}
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    displayValue={`${preferences.gestureActivationDelayScale.toFixed(2)}×`}
                    onChange={(gestureActivationDelayScale) =>
                      onUpdatePreferences({ gestureActivationDelayScale })
                    }
                  />

                  <SettingSlider
                    label="Gesture release threshold"
                    description="Hysteresis offset to prevent accidental rapid re-triggers."
                    value={preferences.gestureReleaseThreshold}
                    min={0.06}
                    max={0.28}
                    step={0.01}
                    displayValue={preferences.gestureReleaseThreshold.toFixed(2)}
                    onChange={(gestureReleaseThreshold) =>
                      onUpdatePreferences({ gestureReleaseThreshold })
                    }
                  />

                  <SettingSlider
                    label="Gesture cooldown"
                    description="Pause multiplier after a gesture fires before repeating."
                    value={preferences.gestureCooldownScale}
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    displayValue={`${preferences.gestureCooldownScale.toFixed(2)}×`}
                    onChange={(gestureCooldownScale) =>
                      onUpdatePreferences({ gestureCooldownScale })
                    }
                  />

                  {/* Section: Head, Face, Two-Hand & Gaze */}
                  <p className="pt-5 text-[11.5px] font-medium text-[#D8794D]">
                    Head, Face &amp; Two-Hand Controls
                  </p>

                  <SettingToggle
                    label="Head navigation"
                    description="Turn head left or right to switch workspace views."
                    checked={preferences.enableHeadNavigation}
                    onChange={(enableHeadNavigation) => onUpdatePreferences({ enableHeadNavigation })}
                  />

                  {preferences.enableHeadNavigation ? (
                    <>
                      <SettingSlider
                        label="Head turn threshold"
                        description="Angle required to switch sections."
                        value={preferences.headNavThresholdDeg}
                        min={10}
                        max={35}
                        step={1}
                        displayValue={`${preferences.headNavThresholdDeg}°`}
                        onChange={(headNavThresholdDeg) =>
                          onUpdatePreferences({ headNavThresholdDeg })
                        }
                      />
                      <div className="py-3 border-b border-[rgba(241,237,228,0.08)] flex items-center justify-between gap-3">
                        <span className="text-[12.5px] text-[#A8A398]">Head tilt action</span>
                        <select
                          value={preferences.headTiltAction}
                          onChange={(e) =>
                            onUpdatePreferences({
                              headTiltAction: e.target.value as AirHeadTiltAction,
                            })
                          }
                          className="h-8 px-2 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[12px] text-[#F1EDE4]"
                        >
                          <option value="none">None</option>
                          <option value="toggle_nav_menu">Toggle Quick Menu</option>
                          <option value="toggle_pause">Pause / Resume</option>
                          <option value="toggle_particles">Toggle Particles</option>
                          <option value="scroll_step">Next View</option>
                        </select>
                      </div>
                      <div className="py-2.5 border-b border-[rgba(241,237,228,0.08)]">
                        <button
                          type="button"
                          onClick={() => {
                            const res = onRecalibrateNeutralHead();
                            showNotice(
                              res.ok
                                ? 'Neutral head position updated.'
                                : (res.reason ?? 'Face not visible yet.'),
                            );
                          }}
                          className="px-3 h-8 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer"
                        >
                          Set current head pose as neutral
                        </button>
                      </div>
                    </>
                  ) : null}

                  <div className="py-3.5 border-b border-[rgba(241,237,228,0.08)] flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-medium text-[#F1EDE4]">Two-hand behavior</div>
                      <div className="text-[12px] text-[#8B927E]">How two hands affect 3D objects.</div>
                    </div>
                    <select
                      value={preferences.twoHandMode}
                      onChange={(e) =>
                        onUpdatePreferences({ twoHandMode: e.target.value as AirTwoHandMode })
                      }
                      className="h-8 px-2 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[12px] text-[#F1EDE4]"
                    >
                      <option value="auto">Auto</option>
                      <option value="scale">Scale only</option>
                      <option value="translate">Move only</option>
                      <option value="rotate">Rotate only</option>
                    </select>
                  </div>

                  <SettingToggle
                    label="Facial &amp; blink signals"
                    description="Experimental eye-aperture &amp; blink detection."
                    checked={preferences.enableFacialSignals}
                    onChange={(enableFacialSignals) => onUpdatePreferences({ enableFacialSignals })}
                  />

                  <SettingToggle
                    label="Optional gaze tracking"
                    description="Experimental iris direction overlay."
                    checked={preferences.enableGazeTracking}
                    onChange={(enableGazeTracking) => onUpdatePreferences({ enableGazeTracking })}
                  />

                  <SettingToggle
                    label="Dwell to click"
                    description="Hold cursor still on a button to activate without pinching."
                    checked={preferences.enableDwellSelect}
                    onChange={(enableDwellSelect) => onUpdatePreferences({ enableDwellSelect })}
                  />

                  <SettingToggle
                    label="Low-light boost"
                    description="Gently brighten dim webcam video for easier tracking."
                    checked={preferences.lowLightCompensation}
                    onChange={(lowLightCompensation) => onUpdatePreferences({ lowLightCompensation })}
                  />

                  {/* Section: Custom Gesture Mapping */}
                  <div className="pt-5 flex items-center justify-between">
                    <p className="text-[11.5px] font-medium text-[#D8794D]">
                      Custom Gesture Mapping
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onResetGestureMappings();
                        showNotice('Gesture mappings reset to defaults.');
                      }}
                      className="text-[11.5px] text-[#8B927E] hover:text-[#F1EDE4] cursor-pointer"
                    >
                      Reset mappings
                    </button>
                  </div>
                  <div className="divide-y divide-[rgba(241,237,228,0.08)]">
                    {CUSTOMIZABLE_GESTURES.map((g) => (
                      <div key={g} className="py-2.5 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-[12.5px] text-[#D9D3C7] min-w-0">
                          <input
                            type="checkbox"
                            checked={preferences.enabledGestures[g]}
                            onChange={(e) =>
                              onUpdatePreferences({
                                enabledGestures: {
                                  ...preferences.enabledGestures,
                                  [g]: e.target.checked,
                                },
                              })
                            }
                            className="accent-[#C6D47B]"
                          />
                          <span className="truncate">{GESTURE_LABELS[g]}</span>
                        </label>
                        <select
                          value={preferences.gestureMappings[g]}
                          onChange={(e) => {
                            const res = onUpdateGestureMapping(
                              g,
                              e.target.value as AirGestureActionId,
                            );
                            if (!res.ok) showNotice(res.reason ?? 'Mapping conflict.');
                          }}
                          className="h-8 max-w-[175px] px-2 bg-[#24231F] border border-[rgba(241,237,228,0.14)] text-[11.5px] text-[#F1EDE4]"
                        >
                          {ACTION_OPTIONS.map((a) => (
                            <option key={a} value={a}>
                              {GESTURE_ACTION_LABELS[a]}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* Section: Developer Diagnostics (ONLY place where coordinates/FPS/inference ms live) */}
                  <p className="pt-5 text-[11.5px] font-medium text-[#D8794D]">
                    Developer Diagnostics
                  </p>
                  <SettingToggle
                    label="Show technical diagnostics"
                    description="Display live landmark coordinates, confidence, inference time, and FPS."
                    checked={preferences.showDeveloperDiagnostics}
                    onChange={(showDeveloperDiagnostics) =>
                      onUpdatePreferences({ showDeveloperDiagnostics })
                    }
                  />
                  <SettingToggle
                    label="Cursor test mode"
                    description="Highlight index fingertip (L8), tether line to cursor dot, and raw/calibrated coordinates."
                    checked={Boolean(preferences.cursorTestMode)}
                    onChange={(cursorTestMode) =>
                      onUpdatePreferences({ cursorTestMode })
                    }
                  />
                  {preferences.showDeveloperDiagnostics ? (
                    <div className="bg-[#24231F] border border-[rgba(241,237,228,0.10)] p-3.5 font-mono text-[11px] text-[#D9D3C7] space-y-1.5 tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Cursor (px)</span>
                        <span>
                          {Math.round(cursor.screenPoint.x)}, {Math.round(cursor.screenPoint.y)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Hand / Face conf</span>
                        <span>
                          {Math.round(tracking.hand * 100)}% / {Math.round(tracking.face * 100)}%
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Cam / Render FPS</span>
                        <span>
                          {camera.fps ?? '—'} / {tracking.renderFps ?? '—'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Hand / Face FPS</span>
                        <span>
                          {tracking.handInferenceFps ?? tracking.processingFps ?? '—'} /{' '}
                          {tracking.faceInferenceFps ?? '—'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Hand / Face inf (ms)</span>
                        <span>
                          {tracking.handInferenceMs ?? '—'} / {tracking.faceInferenceMs ?? '—'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Hand EMA / Landmark age</span>
                        <span>
                          {tracking.emaHandInferenceMs ?? tracking.emaInferenceMs ?? '—'} ms /{' '}
                          {tracking.landmarkAgeMs ?? '—'} ms
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Pending / Skipped</span>
                        <span>
                          {tracking.pendingInferences ?? 0} / {tracking.overlappedSkips}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Adaptive tier / Face</span>
                        <span>
                          {(tracking.perfTier ?? 'high').toUpperCase()} · 1/
                          {tracking.faceEveryNFrames ?? 1}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Rejected outliers</span>
                        <span>{tracking.rejectedOutliers}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Camera stream</span>
                        <span>
                          {camera.width}×{camera.height}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#8B927E]">Head Y / P / R</span>
                        <span>
                          {headPose.orientation.yaw}° / {headPose.orientation.pitch}° /{' '}
                          {headPose.orientation.roll}°
                        </span>
                      </div>
                    </div>
                  ) : null}

                  {/* Calibration & Reset */}
                  <div className="pt-5 pb-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRecalibrate();
                      }}
                      className="px-3.5 h-9 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer"
                    >
                      Recalibrate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onClearCalibration();
                      }}
                      className="px-3.5 h-9 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12px] text-[#D9D3C7] hover:border-[#D8794D] cursor-pointer"
                    >
                      Clear Calibration
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onResetAllSettings();
                        showNotice('All settings reset to defaults.');
                      }}
                      className="px-3.5 h-9 inline-flex items-center gap-1.5 border border-[#D4624C]/50 bg-[#D4624C]/12 text-[12px] text-[#F1B4A6] hover:bg-[#D4624C]/22 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset All Settings</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
