import type { LucideIcon } from 'lucide-react';
import type { EffectParameterSchema, EffectParameterValue } from '../../core/types';

export type StudioEffectCategoryId =
  | 'tracking'
  | 'visual'
  | 'face'
  | 'gesture'
  | 'creative';

export interface StudioCategoryMeta {
  readonly id: StudioEffectCategoryId;
  readonly label: string;
  readonly description: string;
}

export interface StudioEffectItem {
  readonly id: string;
  readonly name: string;
  readonly shortDescription: string;
  readonly category: StudioEffectCategoryId;
  readonly icon: LucideIcon;
  readonly targetPhase: 'Phase 3' | 'Phase 4' | 'Phase 5' | 'Phase 6';
  readonly parameters: readonly EffectParameterSchema[];
}

export interface ResolutionPreset {
  readonly id: 'sd' | 'hd' | 'fhd';
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

export type EffectSettingsMap = Record<string, Record<string, EffectParameterValue>>;
