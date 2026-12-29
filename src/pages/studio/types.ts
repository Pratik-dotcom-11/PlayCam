import type { LucideIcon } from 'lucide-react';
import type {
  EffectParameterSchema,
  EffectParameterValue,
  VisionTaskKind,
} from '../../core/types';
import type { EffectRenderMethod } from '../../effects';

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
  readonly group: 'initial' | 'additional';
  readonly icon: LucideIcon;
  readonly requiredModels: readonly VisionTaskKind[];
  readonly renderingMethod: EffectRenderMethod;
  readonly activationRequirements: string;
  readonly designNote?: string;
  readonly parameters: readonly EffectParameterSchema[];
}

export interface ResolutionPreset {
  readonly id: 'sd' | 'hd' | 'fhd';
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

export type EffectSettingsMap = Record<string, Record<string, EffectParameterValue>>;
