import { RotateCcw, X } from 'lucide-react';
import type { CameraState, EffectParameterSchema, EffectParameterValue } from '../../../core/types';
import { RESOLUTION_PRESETS } from '../catalog';
import type { ResolutionPreset, StudioEffectItem } from '../types';

interface SettingsPanelProps {
  readonly activeEffect: StudioEffectItem;
  readonly values: Record<string, EffectParameterValue>;
  readonly cameraState: CameraState;
  readonly mirrored: boolean;
  readonly resolution: ResolutionPreset;
  readonly mobileOpen: boolean;
  readonly onChangeParam: (key: string, value: EffectParameterValue) => void;
  readonly onResetEffect: () => void;
  readonly onSelectDevice: (deviceId: string) => void;
  readonly onChangeResolution: (preset: ResolutionPreset) => void;
  readonly onToggleMirror: () => void;
  readonly onCloseMobile: () => void;
}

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
          <label htmlFor={inputId} className="text-xs font-medium text-[#CBD5E1]">
            {schema.label}
          </label>
          <span className="font-mono text-xs tabular-nums text-[#22D3EE]">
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
          className="w-full accent-[#22D3EE] cursor-pointer"
        />
      </div>
    );
  }

  if (schema.kind === 'toggle') {
    const checked = typeof value === 'boolean' ? value : schema.defaultValue;
    return (
      <div className="flex items-center justify-between gap-3 py-1">
        <label htmlFor={inputId} className="text-xs font-medium text-[#CBD5E1] cursor-pointer">
          {schema.label}
        </label>
        <button
          id={inputId}
          type="button"
          role="switch"
          aria-checked={checked}
          onClick={() => onChange(!checked)}
          className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
            checked ? 'bg-[#22D3EE]' : 'bg-white/15'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-[#06070B] transition-transform ${
              checked ? 'translate-x-4' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    );
  }

  const strValue = typeof value === 'string' ? value : schema.defaultValue;
  return (
    <div className="space-y-2">
      <label htmlFor={inputId} className="block text-xs font-medium text-[#CBD5E1]">
        {schema.label}
      </label>
      <select
        id={inputId}
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs text-[#F4F6FA] cursor-pointer"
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
  resolution,
  onChangeParam,
  onResetEffect,
  onSelectDevice,
  onChangeResolution,
  onToggleMirror,
}: Omit<SettingsPanelProps, 'mobileOpen' | 'onCloseMobile'>) {
  const Icon = activeEffect.icon;
  const isModified = activeEffect.parameters.some(
    (schema) => (values[schema.key] ?? schema.defaultValue) !== schema.defaultValue,
  );

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="p-4 border-b border-white/[0.08]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#22D3EE]/15 text-[#22D3EE] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[#F4F6FA] truncate">
                {activeEffect.name}
              </h2>
              <p className="text-[11px] text-[#6F7B90]">
                Pipeline target: {activeEffect.targetPhase}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onResetEffect}
            disabled={!isModified}
            title={isModified ? 'Reset effect parameters to defaults' : 'Already at defaults'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[32px] rounded-lg border border-white/10 text-xs text-[#CBD5E1] hover:border-[#22D3EE] hover:text-[#22D3EE] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-white/10 disabled:hover:text-[#CBD5E1] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#9BA5B7]">
          {activeEffect.shortDescription} Parameter values are stored live and will
          drive the renderer once {activeEffect.targetPhase} connects.
        </p>
      </div>

      <div className="p-4 space-y-5 border-b border-white/[0.08]">
        <h3 className="font-display text-xs font-semibold text-[#F4F6FA]">
          Effect settings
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

      <div className="p-4 space-y-4">
        <h3 className="font-display text-xs font-semibold text-[#F4F6FA]">
          Camera settings
        </h3>

        <div className="space-y-1.5">
          <label htmlFor="panel-device-select" className="block text-xs text-[#9BA5B7]">
            Input device
          </label>
          <select
            id="panel-device-select"
            value={cameraState.activeDeviceId ?? ''}
            disabled={cameraState.availableDevices.length === 0}
            onChange={(e) => {
              if (e.target.value) onSelectDevice(e.target.value);
            }}
            className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs text-[#F4F6FA] disabled:opacity-50 cursor-pointer"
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
          <label htmlFor="panel-res-select" className="block text-xs text-[#9BA5B7]">
            Target resolution
          </label>
          <select
            id="panel-res-select"
            value={resolution.id}
            onChange={(e) => {
              const found = RESOLUTION_PRESETS.find((r) => r.id === e.target.value);
              if (found) onChangeResolution(found);
            }}
            className="w-full px-3 py-2 min-h-[38px] rounded-lg border border-white/10 bg-[#0E1119] text-xs text-[#F4F6FA] font-mono cursor-pointer"
          >
            {RESOLUTION_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <label htmlFor="panel-mirror-toggle" className="text-xs text-[#CBD5E1] cursor-pointer">
            Mirror preview
          </label>
          <button
            id="panel-mirror-toggle"
            type="button"
            role="switch"
            aria-checked={mirrored}
            onClick={onToggleMirror}
            className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
              mirrored ? 'bg-[#22D3EE]' : 'bg-white/15'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-[#06070B] transition-transform ${
                mirrored ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsPanel(props: SettingsPanelProps) {
  return (
    <>
      {/* Desktop right rail */}
      <aside
        aria-label="Effect and camera settings"
        className="hidden lg:flex lg:flex-col w-80 shrink-0 border-l border-white/[0.08] bg-[#080B12] overflow-hidden"
      >
        <PanelBody
          activeEffect={props.activeEffect}
          values={props.values}
          cameraState={props.cameraState}
          mirrored={props.mirrored}
          resolution={props.resolution}
          onChangeParam={props.onChangeParam}
          onResetEffect={props.onResetEffect}
          onSelectDevice={props.onSelectDevice}
          onChangeResolution={props.onChangeResolution}
          onToggleMirror={props.onToggleMirror}
        />
      </aside>

      {/* Mobile / tablet bottom sheet */}
      {props.mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Settings sheet"
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
        >
          <div
            onClick={props.onCloseMobile}
            className="absolute inset-0 bg-black/70"
            aria-hidden="true"
          />
          <aside className="relative z-10 max-h-[78vh] w-full rounded-t-2xl bg-[#080B12] border-t border-white/15 flex flex-col overflow-hidden">
            <div className="h-14 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
              <span className="font-display text-sm font-semibold text-[#F4F6FA]">
                Settings
              </span>
              <button
                type="button"
                aria-label="Close settings sheet"
                onClick={props.onCloseMobile}
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-white/10 text-[#9BA5B7] hover:text-[#F4F6FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <PanelBody
                activeEffect={props.activeEffect}
                values={props.values}
                cameraState={props.cameraState}
                mirrored={props.mirrored}
                resolution={props.resolution}
                onChangeParam={props.onChangeParam}
                onResetEffect={props.onResetEffect}
                onSelectDevice={props.onSelectDevice}
                onChangeResolution={props.onChangeResolution}
                onToggleMirror={props.onToggleMirror}
              />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
