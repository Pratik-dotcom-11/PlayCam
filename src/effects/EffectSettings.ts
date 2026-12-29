import type { EffectParameterSchema, EffectParameterValue } from '../core/types';
import type { PlayCamEffectModule } from './types';

/**
 * Pure parameter defaults, clamping, and dirty-state utilities for effects.
 */
export function createEffectDefaults(
  effect: PlayCamEffectModule,
): Record<string, EffectParameterValue> {
  const values: Record<string, EffectParameterValue> = {};
  for (const param of effect.parameters) {
    values[param.key] = param.defaultValue;
  }
  return values;
}

export function sanitizeParameterValue(
  schema: EffectParameterSchema,
  value: unknown,
): EffectParameterValue {
  if (schema.kind === 'range') {
    const num = typeof value === 'number' && Number.isFinite(value) ? value : schema.defaultValue;
    return Math.max(schema.min, Math.min(schema.max, num));
  }
  if (schema.kind === 'toggle') {
    return typeof value === 'boolean' ? value : schema.defaultValue;
  }
  if (typeof value === 'string' && schema.options.some((opt) => opt.value === value)) {
    return value;
  }
  return schema.defaultValue;
}

export function isEffectSettingsModified(
  effect: PlayCamEffectModule,
  current: Readonly<Record<string, EffectParameterValue>>,
): boolean {
  return effect.parameters.some(
    (schema) => (current[schema.key] ?? schema.defaultValue) !== schema.defaultValue,
  );
}

export function getNumberParam(
  params: Readonly<Record<string, EffectParameterValue>>,
  key: string,
  fallback: number,
): number {
  const val = params[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

export function getBooleanParam(
  params: Readonly<Record<string, EffectParameterValue>>,
  key: string,
  fallback: boolean,
): boolean {
  const val = params[key];
  return typeof val === 'boolean' ? val : fallback;
}

export function getStringParam(
  params: Readonly<Record<string, EffectParameterValue>>,
  key: string,
  fallback: string,
): string {
  const val = params[key];
  return typeof val === 'string' ? val : fallback;
}
