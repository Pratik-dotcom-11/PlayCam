import { RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import type {
  CameraState,
  EffectParameterSchema,
  EffectParameterValue,
  GestureConfig,
  VisionStatusSnapshot,
  VisionTaskKind,
} from '../../../core/types';
import { RESOLUTION_PRESETS } from '../catalog';
import type { ResolutionPreset, StudioEffectItem } from '../types';
import { StudioFader, StudioSwitch } from './StudioControls';

type InspectorTabId = 'effect' | 'tracking' | 'camera';

interface SettingsPanelProps {
  readonly activeEffect: StudioEffectItem;
  readonly values: Record<string, EffectParameterValue>;
  readonly cameraState: CameraState;
  readonly mirrored: boolean;
  readonly brightness: number;
  readonly trackingSensitivity: number;
  readonly resolution: ResolutionPreset;
  readonly activeTasks: readonly VisionTaskKind[];
  readonly visionStatus: VisionStatusSnapshot;
  readonly smoothingAlpha: number;
  readonly gesturesEnabled: boolean;
  readonly showGestureDebug: boolean;
  readonly gestureConfig: GestureConfig;
  readonly desktopOpen: boolean;
  readonly mobileOpen: boolean;
  readonly onChangeParam: (key: string, value: EffectParameterValue) => void;
  readonly onResetEffect: () => void;
  readonly onToggleTask: (task: VisionTaskKind) => void;
  readonly onChangeSmoothing: (alpha: number) => void;
  readonly onChangeTrackingSensitivity: (threshold: number) => void;
  readonly onChangeBrightness: (brightness: number) => void;
  readonly onRestartCamera: () => void;
  readonly onToggleGestures: () => void;
  readonly onToggleGestureDebug: () => void;
  readonly onUpdateGestureConfig: (patch: Partial<GestureConfig>) => void;
  readonly onSelectDevice: (deviceId: string) => void;
  readonly onChangeResolution: (preset: ResolutionPreset) => void;
  readonly onToggleMirror: () => void;
  readonly onCloseMobile: () => void;
}

const INSPECTOR_TABS: readonly { readonly id: InspectorTabId; readonly label: string }[] = [
  { id: 'effect', label: 'Effect' },
  { id: 'tracking', label: 'Tracking' },
  { id: 'camera', label: 'Camera' },
];

const TRACKER_ITEMS: readonly { readonly id: VisionTaskKind; readonly label: string }[] = [
  { id: 'hand', label: 'Hand Landmarker' },
  { id: 'face', label: 'Face Landmarker' },
  { id: 'pose', label: 'Pose Landmarker' },
];

function ParameterControl({
  schema,
  value,
  onChange,
}: {
  readonly schema: EffectParameterSchema;
  readonly value: EffectParameterValue;
  readonly onChange: (val: EffectParameterValue) => void;
}) {
  const inputId = `param-${schema.key}`;

  if (schema.kind === 'range') {
    const numValue = typeof value === 'number' ? value : schema.defaultValue;
    return (
      <StudioFader
        id={inputId}
        label={schema.label}
        value={numValue}
        min={schema.min}
        max={schema.max}
        step={schema.step}
        defaultValue={schema.defaultValue}
        onChange={onChange}
      />
    );
  }

  if (schema.kind === 'toggle') {
    const checked = typeof value === 'boolean' ? value : schema.defaultValue;
    return (
      <StudioSwitch
        id={inputId}
        label={schema.label}
        checked={checked}
        onToggle={() => onChange(!checked)}
      />
    );
  }

  const strValue = typeof value === 'string' ? value : schema.defaultValue;
  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-[12px] text-[#D9D3C7]">
        {schema.label}
      </label>
      <select
        id={inputId}
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-8 px-2.5 bg-[#171715] border border-[rgba(241,237,228,0.12)] text-[12px] text-[#F1EDE4] cursor-pointer hover:border-[#D8794D]/75 focus:border-[#D8794D] focus:outline-none transition-colors"
      >
        {schema.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function PanelBody({
  activeEffect,
  values,
  cameraState,
  mirrored,
  brightness,
  trackingSensitivity,
  resolution,
  activeTasks,
  visionStatus,
  smoothingAlpha,
  gesturesEnabled,
  showGestureDebug,
  gestureConfig,
  onChangeParam,
  onResetEffect,
  onToggleTask,
  onChangeSmoothing,
  onChangeTrackingSensitivity,
  onChangeBrightness,
  onRestartCamera,
  onToggleGestures,
  onToggleGestureDebug,
  onUpdateGestureConfig,
  onSelectDevice,
  onChangeResolution,
  onToggleMirror,
}: Omit<SettingsPanelProps, 'desktopOpen' | 'mobileOpen' | 'onCloseMobile'>) {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('effect');
  const Icon = activeEffect.icon;
  const isModified = activeEffect.parameters.some(
    (schema) => (values[schema.key] ?? schema.defaultValue) !== schema.defaultValue,
  );
  const orientation = visionStatus.headOrientation;

  return (
    <div className="flex flex-col h-full">
      {/* Compact active effect title bar */}
      <div className="px-4 py-3 border-b border-[rgba(241,237,228,0.09)] flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          <Icon className="w-4 h-4 text-[#D8794D] mt-0.5 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="font-display text-[13.5px] font-medium tracking-[-0.01em] text-[#F1EDE4] truncate">
              {activeEffect.name}
            </h2>
            <p className="text-[11px] text-[#8B927E] font-mono truncate">
              {activeEffect.renderingMethod} ·{' '}
              {activeEffect.requiredModels.length > 0
                ? activeEffect.requiredModels.join(' + ')
                : 'camera only'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetEffect}
          disabled={!isModified}
          title={isModified ? 'Reset effect parameters to defaults' : 'Already at defaults'}
          className="inline-flex items-center gap-1 px-2 h-7 border border-[rgba(241,237,228,0.12)] text-[11px] text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#D8794D] disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:border-[rgba(241,237,228,0.12)] disabled:hover:text-[#D9D3C7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Segmented Inspector Tabs */}
      <div
        role="tablist"
        aria-label="Inspector sections"
        className="grid grid-cols-3 border-b border-[rgba(241,237,228,0.10)] bg-[#171715] shrink-0"
      >
        {INSPECTOR_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`h-9 text-[12px] font-medium transition-colors cursor-pointer border-b-[1.5px] whitespace-nowrap ${
                selected
                  ? 'border-[#D8794D] bg-[#1C1B18] text-[#F1EDE4]'
                  : 'border-transparent text-[#8B927E] hover:text-[#F1EDE4] hover:bg-[#1C1B18]/60'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Inspector Pane */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {activeTab === 'effect' ? (
          <>
            <div className="space-y-4">
              {activeEffect.parameters.length > 0 ? (
                activeEffect.parameters.map((schema) => (
                  <ParameterControl
                    key={schema.key}
                    schema={schema}
                    value={values[schema.key] ?? schema.defaultValue}
                    onChange={(val) => onChangeParam(schema.key, val)}
                  />
                ))
              ) : (
                <p className="text-[12px] text-[#8B927E]">
                  No adjustable parameters for this effect.
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-[rgba(241,237,228,0.08)] space-y-2">
              <p className="text-[12px] leading-relaxed text-[#A8A398]">
                {activeEffect.shortDescription}
              </p>
              <p className="text-[11px] leading-relaxed text-[#787469]">
                {activeEffect.activationRequirements}
              </p>
              {activeEffect.designNote ? (
                <p className="pt-1 font-display font-normal text-[11px] leading-relaxed text-[#D9D3C7]/90">
                  {activeEffect.designNote}
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {activeTab === 'tracking' ? (
          <>
            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-[12px] font-medium text-[#A8A398]">
                  Vision models
                </h3>
                {visionStatus.delegateUsed ? (
                  <span className="font-mono text-[10.5px] text-[#C6D47B]">
                    {visionStatus.delegateUsed}
                  </span>
                ) : null}
              </div>

              <div className="divide-y divide-[rgba(241,237,228,0.06)]">
                {TRACKER_ITEMS.map((item) => {
                  const enabled = activeTasks.includes(item.id);
                  const modelState = visionStatus.modelStates[item.id];
                  const statusText =
                    modelState === 'loading'
                      ? 'Loading model…'
                      : modelState === 'error'
                        ? 'Failed to load'
                        : modelState === 'ready'
                          ? enabled
                            ? 'Ready'
                            : 'Cached'
                          : 'Idle';
                  const statusClass =
                    modelState === 'error'
                      ? 'text-[#D4624C]'
                      : modelState === 'loading'
                        ? 'text-[#D8A256]'
                        : modelState === 'ready' && enabled
                          ? 'text-[#C6D47B]'
                          : 'text-[#787469]';
                  return (
                    <div key={item.id} className="py-1.5">
                      <StudioSwitch
                        id={`tracker-${item.id}`}
                        label={item.label}
                        hint={statusText}
                        hintClassName={statusClass}
                        checked={enabled}
                        onToggle={() => onToggleTask(item.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[rgba(241,237,228,0.08)] space-y-4">
              <StudioFader
                id="param-smoothing"
                label="Landmark smoothing"
                value={smoothingAlpha}
                min={0.15}
                max={0.95}
                step={0.05}
                defaultValue={0.42}
                displayValue={smoothingAlpha.toFixed(2)}
                onChange={onChangeSmoothing}
              />

              <StudioFader
                id="param-tracking-sensitivity"
                label="Tracking confidence"
                value={trackingSensitivity}
                min={0.25}
                max={0.85}
                step={0.05}
                defaultValue={0.55}
                displayValue={trackingSensitivity.toFixed(2)}
                onChange={onChangeTrackingSensitivity}
              />

              {orientation ? (
                <div className="pt-2 border-t border-[rgba(241,237,228,0.06)] flex items-baseline justify-between text-[11px] text-[#A8A398]">
                  <span>Head orientation</span>
                  <span className="font-mono tabular-nums text-[#F1EDE4]">
                    Y {orientation.yaw}° · P {orientation.pitch}° · R {orientation.roll}°
                  </span>
                </div>
              ) : null}
            </div>

            <div className="pt-4 border-t border-[rgba(241,237,228,0.08)] space-y-3">
              <h3 className="font-display text-[12px] font-medium text-[#A8A398]">
                Gesture recognition
              </h3>

              <StudioSwitch
                id="toggle-gestures"
                label="Gesture interactions"
                checked={gesturesEnabled}
                onToggle={onToggleGestures}
              />

              <StudioSwitch
                id="toggle-gesture-debug"
                label="Gesture debug panel"
                checked={showGestureDebug}
                onToggle={onToggleGestureDebug}
              />

              <div className="pt-2 space-y-4">
                <StudioFader
                  id="param-pinch-enter"
                  label="Pinch engage"
                  value={gestureConfig.pinchEnter}
                  min={0.18}
                  max={0.58}
                  step={0.02}
                  displayValue={gestureConfig.pinchEnter.toFixed(2)}
                  accent="chartreuse"
                  onChange={(val) => onUpdateGestureConfig({ pinchEnter: val })}
                />

                <StudioFader
                  id="param-pinch-exit"
                  label="Pinch release"
                  value={gestureConfig.pinchExit}
                  min={0.26}
                  max={0.78}
                  step={0.02}
                  displayValue={gestureConfig.pinchExit.toFixed(2)}
                  accent="amber"
                  onChange={(val) => onUpdateGestureConfig({ pinchExit: val })}
                />
              </div>

              <p className="text-[11px] leading-relaxed text-[#787469]">
                Pinch attracts particles, open palm boosts emission, closed fist collapses, and arm motion triggers bursts.
              </p>
            </div>
          </>
        ) : null}

        {activeTab === 'camera' ? (
          <>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="panel-device-select" className="block text-[12px] text-[#A8A398]">
                  Input device
                </label>
                <select
                  id="panel-device-select"
                  value={cameraState.activeDeviceId ?? ''}
                  disabled={cameraState.availableDevices.length === 0}
                  onChange={(e) => {
                    if (e.target.value) onSelectDevice(e.target.value);
                  }}
                  className="w-full h-8 px-2.5 bg-[#171715] border border-[rgba(241,237,228,0.12)] text-[12px] text-[#F1EDE4] disabled:opacity-45 cursor-pointer hover:border-[#D8794D]/75 focus:border-[#D8794D] focus:outline-none transition-colors"
                >
                  {cameraState.availableDevices.length === 0 ? (
                    <option value="">Start camera to detect devices</option>
                  ) : (
                    cameraState.availableDevices.map((device) => (
                      <option key={device.deviceId} value={device.deviceId}>
                        {device.label}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="panel-res-select" className="block text-[12px] text-[#A8A398]">
                  Target resolution
                </label>
                <select
                  id="panel-res-select"
                  value={resolution.id}
                  onChange={(e) => {
                    const found = RESOLUTION_PRESETS.find((r) => r.id === e.target.value);
                    if (found) onChangeResolution(found);
                  }}
                  className="w-full h-8 px-2.5 bg-[#171715] border border-[rgba(241,237,228,0.12)] text-[12px] text-[#F1EDE4] font-mono cursor-pointer hover:border-[#D8794D]/75 focus:border-[#D8794D] focus:outline-none transition-colors"
                >
                  {RESOLUTION_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              <StudioFader
                id="panel-brightness"
                label="Brightness"
                value={brightness}
                min={0.5}
                max={1.6}
                step={0.05}
                defaultValue={1.0}
                displayValue={`${Math.round(brightness * 100)}%`}
                onChange={onChangeBrightness}
              />

              <StudioSwitch
                id="panel-mirror-toggle"
                label="Mirror preview"
                checked={mirrored}
                onToggle={onToggleMirror}
              />
            </div>

            <div className="pt-4 border-t border-[rgba(241,237,228,0.08)] space-y-3">
              <button
                type="button"
                onClick={onRestartCamera}
                disabled={cameraState.status !== 'active' && cameraState.status !== 'error'}
                className="w-full h-8 px-3 border border-[rgba(241,237,228,0.14)] bg-[#24231F] text-[12px] font-medium text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] hover:bg-[#2C2A25] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Restart camera stream
              </button>

              <p className="text-[11px] leading-relaxed text-[#787469]">
                Processing runs strictly inside your browser. Video tracks stop automatically when you exit Studio.
              </p>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function SettingsPanel(props: SettingsPanelProps) {
  return (
    <>
      {props.desktopOpen ? (
        <aside
          aria-label="Effect and camera settings"
          className="hidden lg:flex lg:flex-col w-[276px] shrink-0 border-l border-[rgba(241,237,228,0.10)] bg-[#1C1B18] overflow-hidden"
        >
          <PanelBody {...props} />
        </aside>
      ) : null}

      {props.mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings sheet"
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
        >
          <div
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-black/75"
            aria-hidden="true"
          />
          <aside className="relative z-10 max-h-[82vh] w-full bg-[#1C1B18] border-t border-[rgba(241,237,228,0.16)] flex flex-col overflow-hidden">
            <div className="h-11 px-4 border-b border-[rgba(241,237,228,0.10)] flex items-center justify-between shrink-0">
              <span className="font-display text-[13px] font-medium text-[#F1EDE4]">
                Inspector
              </span>
              <button
                type="button"
                aria-label="Close settings sheet"
                onClick={props.onCloseMobile}
                className="w-8 h-8 inline-flex items-center justify-center text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#2C2A25] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <PanelBody {...props} />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
