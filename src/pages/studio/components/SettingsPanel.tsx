import { RotateCcw, X } from 'lucide-react';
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
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={inputId} className="text-xs font-medium text-[#D9D3C7]">
            {schema.label}
          </label>
          <span className="font-mono text-xs tabular-nums text-[#D8794D]">
            {numValue}
          </span>
        </div>
        <input
          id={inputId}
          type="range"
          min={schema.min}
          max={schema.max}
          step={schema.step}
          value={numValue}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full accent-[#D8794D] cursor-pointer"
        />
      </div>
    );
  }

  if (schema.kind === 'toggle') {
    const checked = typeof value === 'boolean' ? value : schema.defaultValue;
    return (
      <div className="flex items-center justify-between gap-3 py-1">
        <label htmlFor={inputId} className="text-xs font-medium text-[#D9D3C7] cursor-pointer">
          {schema.label}
        </label>
        <button
          id={inputId}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative w-10 h-5 rounded-[2px] transition-colors cursor-pointer shrink-0 border ${
            checked
              ? 'bg-[#C6D47B]/20 border-[#C6D47B]/75'
              : 'bg-[#2C2A25] border-[rgba(241,237,228,0.14)]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[1px] transition-transform ${
              checked ? 'translate-x-5 bg-[#C6D47B]' : 'translate-x-0 bg-[#8B927E]'
            }`}
          />
        </button>
      </div>
    );
  }

  const strValue = typeof value === 'string' ? value : schema.defaultValue;
  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-xs font-medium text-[#D9D3C7]">
        {schema.label}
      </label>
      <select
        id={inputId}
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.12)] bg-[#2C2A25] text-xs text-[#F1EDE4] cursor-pointer hover:border-[#D8794D]/70"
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
}: Omit<SettingsPanelProps, 'mobileOpen' | 'onCloseMobile'>) {
  const Icon = activeEffect.icon;
  const isModified = activeEffect.parameters.some(
    (schema) => (values[schema.key] ?? schema.defaultValue) !== schema.defaultValue,
  );
  const orientation = visionStatus.headOrientation;

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="px-5 py-5 border-b border-[rgba(241,237,228,0.10)]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-[2px] bg-[#2C2A25] border border-[rgba(241,237,228,0.10)] text-[#D8794D] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-[15px] font-medium tracking-[-0.015em] text-[#F1EDE4] truncate">
                {activeEffect.name}
              </h2>
              <p className="text-[11px] text-[#8B927E] font-mono">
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-[2px] border border-[rgba(241,237,228,0.12)] text-xs text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#D8794D] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[rgba(241,237,228,0.12)] disabled:hover:text-[#D9D3C7] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#A8A398]">
          {activeEffect.shortDescription}
        </p>
        <p className="mt-2 text-[11px] leading-relaxed text-[#8B927E]">
          {activeEffect.activationRequirements}
        </p>
        {activeEffect.designNote ? (
          <p className="mt-1.5 leading-relaxed text-[#A8A398] italic font-editorial text-[14px]">
            {activeEffect.designNote}
          </p>
        ) : null}
      </div>

      {/* Live Computer Vision Trackers */}
      <div className="px-5 py-5 space-y-3.5 border-b border-[rgba(241,237,228,0.10)]">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-[13px] font-medium tracking-[-0.01em] text-[#F1EDE4] flex items-baseline gap-2">
            <span className="font-mono text-[11px] text-[#D8794D] tabular-nums">01</span>
            <span>Active trackers</span>
          </h3>
          {visionStatus.delegateUsed ? (
            <span className="font-mono text-[11px] text-[#787469]">
              {visionStatus.delegateUsed}
            </span>
          ) : null}
        </div>

        <div className="space-y-2.5">
          {TRACKER_ITEMS.map((item) => {
            const enabled = activeTasks.includes(item.id);
            const modelState = visionStatus.modelStates[item.id];
            return (
              <div key={item.id} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor={`tracker-${item.id}`}
                    className="block text-xs font-medium text-[#D9D3C7] cursor-pointer"
                  >
                    {item.label}
                  </label>
                  <span
                    className={`text-[11px] ${
                      modelState === 'error'
                        ? 'text-[#D4624C]'
                        : modelState === 'loading'
                          ? 'text-[#D8A256]'
                          : modelState === 'ready' && enabled
                            ? 'text-[#C6D47B]'
                            : 'text-[#787469]'
                    }`}
                  >
                    {modelState === 'loading'
                      ? 'Loading model…'
                      : modelState === 'error'
                        ? 'Failed to load'
                        : modelState === 'ready'
                          ? enabled
                            ? 'Ready'
                            : 'Cached'
                          : 'Idle'}
                  </span>
                </div>
                <button
                  id={`tracker-${item.id}`}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => onToggleTask(item.id)}
                  className={`relative w-10 h-5 rounded-[2px] transition-colors cursor-pointer shrink-0 border ${
                    enabled
                      ? 'bg-[#C6D47B]/20 border-[#C6D47B]/75'
                      : 'bg-[#2C2A25] border-[rgba(241,237,228,0.14)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[1px] transition-transform ${
                      enabled ? 'translate-x-5 bg-[#C6D47B]' : 'translate-x-0 bg-[#8B927E]'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <div className="pt-2 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="param-smoothing" className="text-xs font-medium text-[#D9D3C7]">
              Landmark smoothing
            </label>
            <span className="font-mono text-xs tabular-nums text-[#D8794D]">
              {smoothingAlpha.toFixed(2)}
            </span>
          </div>
          <input
            id="param-smoothing"
            type="range"
            min={0.15}
            max={0.95}
            step={0.05}
            value={smoothingAlpha}
            onChange={(e) => onChangeSmoothing(Number(e.target.value))}
            className="w-full accent-[#D8794D] cursor-pointer"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="param-tracking-sensitivity" className="text-xs font-medium text-[#D9D3C7]">
              Tracking confidence
            </label>
            <span className="font-mono text-xs tabular-nums text-[#D8794D]">
              {trackingSensitivity.toFixed(2)}
            </span>
          </div>
          <input
            id="param-tracking-sensitivity"
            type="range"
            min={0.25}
            max={0.85}
            step={0.05}
            value={trackingSensitivity}
            onChange={(e) => onChangeTrackingSensitivity(Number(e.target.value))}
            className="w-full accent-[#D8794D] cursor-pointer"
          />
        </div>

        {orientation ? (
          <div className="pt-2 border-t border-[rgba(241,237,228,0.08)] flex items-baseline justify-between text-[11px] text-[#A8A398]">
            <span>Head orientation</span>
            <span className="font-mono tabular-nums text-[#F1EDE4]">
              Y {orientation.yaw}° · P {orientation.pitch}° · R {orientation.roll}°
            </span>
          </div>
        ) : null}
      </div>

      {/* Gesture Recognition Controls */}
      <div className="px-5 py-5 space-y-3.5 border-b border-[rgba(241,237,228,0.10)]">
        <h3 className="font-display text-[13px] font-medium tracking-[-0.01em] text-[#F1EDE4] flex items-baseline gap-2">
          <span className="font-mono text-[11px] text-[#D8794D] tabular-nums">02</span>
          <span>Gesture recognition</span>
        </h3>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="toggle-gestures" className="text-xs font-medium text-[#D9D3C7] cursor-pointer">
            Gesture interactions
          </label>
          <button
            id="toggle-gestures"
            type="button"
            role="switch"
            aria-checked={gesturesEnabled}
            onClick={onToggleGestures}
            className={`relative w-10 h-5 rounded-[2px] transition-colors cursor-pointer shrink-0 border ${
              gesturesEnabled
                ? 'bg-[#C6D47B]/20 border-[#C6D47B]/75'
                : 'bg-[#2C2A25] border-[rgba(241,237,228,0.14)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[1px] transition-transform ${
                gesturesEnabled ? 'translate-x-5 bg-[#C6D47B]' : 'translate-x-0 bg-[#8B927E]'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="toggle-gesture-debug" className="text-xs font-medium text-[#D9D3C7] cursor-pointer">
            Gesture debug panel
          </label>
          <button
            id="toggle-gesture-debug"
            type="button"
            role="switch"
            aria-checked={showGestureDebug}
            onClick={onToggleGestureDebug}
            className={`relative w-10 h-5 rounded-[2px] transition-colors cursor-pointer shrink-0 border ${
              showGestureDebug
                ? 'bg-[#C6D47B]/20 border-[#C6D47B]/75'
                : 'bg-[#2C2A25] border-[rgba(241,237,228,0.14)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[1px] transition-transform ${
                showGestureDebug ? 'translate-x-5 bg-[#C6D47B]' : 'translate-x-0 bg-[#8B927E]'
              }`}
            />
          </button>
        </div>

        <div className="pt-1 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="param-pinch-enter" className="text-xs font-medium text-[#D9D3C7]">
              Pinch engage threshold
            </label>
            <span className="font-mono text-xs tabular-nums text-[#C6D47B]">
              {gestureConfig.pinchEnter.toFixed(2)}
            </span>
          </div>
          <input
            id="param-pinch-enter"
            type="range"
            min={0.18}
            max={0.58}
            step={0.02}
            value={gestureConfig.pinchEnter}
            onChange={(e) => onUpdateGestureConfig({ pinchEnter: Number(e.target.value) })}
            className="w-full accent-[#D8794D] cursor-pointer"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="param-pinch-exit" className="text-xs font-medium text-[#D9D3C7]">
              Pinch release threshold
            </label>
            <span className="font-mono text-xs tabular-nums text-[#D8A256]">
              {gestureConfig.pinchExit.toFixed(2)}
            </span>
          </div>
          <input
            id="param-pinch-exit"
            type="range"
            min={0.26}
            max={0.78}
            step={0.02}
            value={gestureConfig.pinchExit}
            onChange={(e) => onUpdateGestureConfig({ pinchExit: Number(e.target.value) })}
            className="w-full accent-[#D8794D] cursor-pointer"
          />
        </div>

        <p className="text-[11px] leading-relaxed text-[#787469]">
          Pinch attracts particles, Open palm boosts emission, Closed fist collapses, Hand movement steers flow, Arm movement triggers bursts.
        </p>
      </div>

      <div className="px-5 py-5 space-y-5 border-b border-[rgba(241,237,228,0.10)]">
        <h3 className="font-display text-[13px] font-medium tracking-[-0.01em] text-[#F1EDE4] flex items-baseline gap-2">
          <span className="font-mono text-[11px] text-[#D8794D] tabular-nums">03</span>
          <span>Effect settings</span>
        </h3>
        {activeEffect.parameters.map((schema) => (
          <ParameterControl
            key={schema.key}
            schema={schema}
            value={values[schema.key] ?? schema.defaultValue}
            onChange={(val) => onChangeParam(schema.key, val)}
          />
        ))}
      </div>

      <div className="px-5 py-5 space-y-4">
        <h3 className="font-display text-[13px] font-medium tracking-[-0.01em] text-[#F1EDE4] flex items-baseline gap-2">
          <span className="font-mono text-[11px] text-[#D8794D] tabular-nums">04</span>
          <span>Camera settings</span>
        </h3>

        <div className="space-y-1.5">
          <label htmlFor="panel-device-select" className="block text-xs text-[#A8A398]">
            Input device
          </label>
          <select
            id="panel-device-select"
            value={cameraState.activeDeviceId ?? ''}
            disabled={cameraState.availableDevices.length === 0}
            onChange={(e) => {
              if (e.target.value) onSelectDevice(e.target.value);
            }}
            className="w-full px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.12)] bg-[#2C2A25] text-xs text-[#F1EDE4] disabled:opacity-50 cursor-pointer"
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
          <label htmlFor="panel-res-select" className="block text-xs text-[#A8A398]">
            Target resolution
          </label>
          <select
            id="panel-res-select"
            value={resolution.id}
            onChange={(e) => {
              const found = RESOLUTION_PRESETS.find((r) => r.id === e.target.value);
              if (found) onChangeResolution(found);
            }}
            className="w-full px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.12)] bg-[#2C2A25] text-xs text-[#F1EDE4] font-mono cursor-pointer"
          >
            {RESOLUTION_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="panel-brightness" className="text-xs text-[#D9D3C7]">
              Brightness (software)
            </label>
            <span className="font-mono text-xs tabular-nums text-[#D8794D]">
              {Math.round(brightness * 100)}%
            </span>
          </div>
          <input
            id="panel-brightness"
            type="range"
            min={0.5}
            max={1.6}
            step={0.05}
            value={brightness}
            onChange={(e) => onChangeBrightness(Number(e.target.value))}
            className="w-full accent-[#D8794D] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <label htmlFor="panel-mirror-toggle" className="text-xs text-[#D9D3C7] cursor-pointer">
            Mirror preview
          </label>
          <button
            id="panel-mirror-toggle"
            type="button"
            role="switch"
            aria-checked={mirrored}
            onClick={onToggleMirror}
            className={`relative w-10 h-5 rounded-[2px] transition-colors cursor-pointer shrink-0 border ${
              mirrored
                ? 'bg-[#C6D47B]/20 border-[#C6D47B]/75'
                : 'bg-[#2C2A25] border-[rgba(241,237,228,0.14)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 left-0.5 w-3.5 h-3.5 rounded-[1px] transition-transform ${
                mirrored ? 'translate-x-5 bg-[#C6D47B]' : 'translate-x-0 bg-[#8B927E]'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={onRestartCamera}
          disabled={cameraState.status !== 'active' && cameraState.status !== 'error'}
          className="w-full px-3 py-2 min-h-[38px] rounded-[2px] border border-[rgba(241,237,228,0.12)] bg-[#2C2A25] text-xs font-medium text-[#D9D3C7] hover:border-[#D8794D] hover:text-[#F1EDE4] hover:bg-[#343129] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Restart camera stream
        </button>

        <p className="pt-1 text-[11px] leading-relaxed text-[#8B927E]">
          Camera processing is 100% local in your browser. Tracks stop automatically when you exit Studio.
        </p>
      </div>
    </div>
  );
}

export function SettingsPanel(props: SettingsPanelProps) {
  return (
    <>
      <aside
        aria-label="Effect and camera settings"
        className="hidden lg:flex lg:flex-col w-80 shrink-0 border-l border-[rgba(241,237,228,0.10)] bg-[#24231F] overflow-hidden"
      >
        <PanelBody {...props} />
      </aside>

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
          <aside className="relative z-10 max-h-[82vh] w-full bg-[#24231F] border-t border-[rgba(241,237,228,0.16)] flex flex-col overflow-hidden">
            <div className="h-14 px-4 border-b border-[rgba(241,237,228,0.10)] flex items-center justify-between shrink-0">
              <span className="font-display text-sm font-semibold text-[#F1EDE4]">
                Settings
              </span>
              <button
                type="button"
                aria-label="Close settings sheet"
                onClick={props.onCloseMobile}
                className="w-9 h-9 inline-flex items-center justify-center rounded-[2px] border border-[rgba(241,237,228,0.10)] text-[#A8A398] hover:text-[#F1EDE4] hover:bg-[#343129] cursor-pointer"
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
