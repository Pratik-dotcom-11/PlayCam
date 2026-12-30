import { useId } from 'react';

interface StudioFaderProps {
  readonly id?: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue?: number;
  readonly displayValue?: string;
  readonly accent?: 'terracotta' | 'chartreuse' | 'amber';
  readonly onChange: (value: number) => void;
}

const ACCENT_COLORS = {
  terracotta: { fill: '#D8794D', text: 'text-[#D8794D]' },
  chartreuse: { fill: '#C6D47B', text: 'text-[#C6D47B]' },
  amber: { fill: '#D8A256', text: 'text-[#D8A256]' },
} as const;

export function StudioFader({
  id,
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  displayValue,
  accent = 'terracotta',
  onChange,
}: StudioFaderProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const range = Math.max(max - min, 1e-6);
  const pct = Math.max(0, Math.min(100, ((value - min) / range) * 100));
  const palette = ACCENT_COLORS[accent];
  const isModified =
    defaultValue !== undefined && Math.abs(value - defaultValue) > Math.max(step * 0.25, 1e-4);

  const handleReset = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={inputId}
          onDoubleClick={handleReset}
          title={defaultValue !== undefined ? 'Double-click to reset' : undefined}
          className="text-[12px] text-[#D9D3C7] leading-none truncate select-none cursor-pointer"
        >
          {label}
        </label>
        <button
          type="button"
          onClick={handleReset}
          disabled={!isModified}
          title={isModified ? 'Click to reset to default' : undefined}
          className={`font-mono text-[11px] leading-none tabular-nums shrink-0 ${
            isModified
              ? `${palette.text} hover:underline cursor-pointer`
              : 'text-[#A8A398] cursor-default'
          }`}
        >
          {displayValue ?? String(value)}
        </button>
      </div>

      <div className="relative h-4 flex items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 h-[2px] bg-[rgba(241,237,228,0.12)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 h-[2px]"
          style={{ width: `${pct}%`, backgroundColor: palette.fill }}
        />
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="playcam-fader relative z-10 w-full cursor-pointer"
        />
      </div>
    </div>
  );
}

interface StudioSwitchProps {
  readonly id?: string;
  readonly label: string;
  readonly hint?: string;
  readonly hintClassName?: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}

export function StudioSwitch({
  id,
  label,
  hint,
  hintClassName = 'text-[#787469]',
  checked,
  onToggle,
}: StudioSwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="min-w-0">
        <label
          htmlFor={switchId}
          className="block text-[12px] text-[#D9D3C7] leading-snug cursor-pointer truncate"
        >
          {label}
        </label>
        {hint ? (
          <span className={`block text-[11px] leading-tight mt-0.5 ${hintClassName}`}>
            {hint}
          </span>
        ) : null}
      </div>

      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative w-8 h-4 shrink-0 border transition-colors cursor-pointer ${
          checked
            ? 'bg-[#C6D47B]/18 border-[#C6D47B]/70'
            : 'bg-[#171715] border-[rgba(241,237,228,0.16)] hover:border-[rgba(241,237,228,0.32)]'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute top-[2px] left-[2px] w-[10px] h-[10px] transition-transform duration-150 ${
            checked ? 'translate-x-4 bg-[#C6D47B]' : 'translate-x-0 bg-[#787469]'
          }`}
        />
      </button>
    </div>
  );
}
