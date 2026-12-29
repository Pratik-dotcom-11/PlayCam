import {
  Activity,
  BoxSelect,
  CloudFog,
  Copy,
  Film,
  Flower2,
  Frame,
  Grid3x3,
  Hand,
  Moon,
  Music,
  Orbit,
  ScanFace,
  Shield,
  Sparkles,
  SquareScissors,
  Waves,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import type { EffectParameterValue } from '../../core/types';
import { ALL_EFFECT_MODULES, type PlayCamEffectModule } from '../../effects';
import type {
  EffectSettingsMap,
  ResolutionPreset,
  StudioCategoryMeta,
  StudioEffectItem,
} from './types';

export const RESOLUTION_PRESETS: readonly ResolutionPreset[] = [
  { id: 'sd', label: '640 × 480', width: 640, height: 480 },
  { id: 'hd', label: '1280 × 720 (HD)', width: 1280, height: 720 },
  { id: 'fhd', label: '1920 × 1080 (FHD)', width: 1920, height: 1080 },
] as const;

export const STUDIO_CATEGORIES: readonly StudioCategoryMeta[] = [
  {
    id: 'tracking',
    label: 'Tracking',
    description: 'Bounding boxes and skeletal landmark overlays for hands, face, and body.',
  },
  {
    id: 'visual',
    label: 'Visual effects',
    description: 'Particle dynamics, atmospheric lighting, blossoms, and reactive walls.',
  },
  {
    id: 'face',
    label: 'Face effects',
    description: '478-point facial mesh contours, iris halos, and head pose tracking.',
  },
  {
    id: 'gesture',
    label: 'Gesture effects',
    description: 'Contactless interactions driven by pinches, sweeps, and arm motion.',
  },
  {
    id: 'creative',
    label: 'Creative modes',
    description: 'Optical frames, digital clones, energy cloaks, and live video cutouts.',
  },
] as const;

const ICON_MAP: Readonly<Record<string, LucideIcon>> = {
  frame: Frame,
  boxes: BoxSelect,
  xray: Hand,
  smoke: CloudFog,
  face: ScanFace,
  moon: Moon,
  lilies: Flower2,
  harp: Music,
  asl: Sparkles,
  cloak: Shield,
  'arm-flap': Wind,
  'pinch-run': Activity,
  cutouts: SquareScissors,
  clones: Copy,
  'hand-film': Film,
  hiss: Waves,
  kendama: Orbit,
  wall: Grid3x3,
};

function toStudioItem(module: PlayCamEffectModule): StudioEffectItem {
  return {
    id: module.id,
    name: module.name,
    shortDescription: module.description,
    category: module.category,
    group: module.group,
    icon: ICON_MAP[module.iconKey] ?? Sparkles,
    requiredModels: module.requiredModels,
    renderingMethod: module.renderingMethod,
    activationRequirements: module.activationRequirements,
    designNote: module.designNote,
    parameters: module.parameters,
  };
}

/** Single source of truth: derived directly from registered Phase 4 effect modules. */
export const STUDIO_EFFECTS: readonly StudioEffectItem[] = ALL_EFFECT_MODULES.map(toStudioItem);

export function buildDefaultEffectSettings(): EffectSettingsMap {
  const map: EffectSettingsMap = {};
  for (const effect of STUDIO_EFFECTS) {
    const params: Record<string, EffectParameterValue> = {};
    for (const param of effect.parameters) {
      params[param.key] = param.defaultValue;
    }
    map[effect.id] = params;
  }
  return map;
}

export function getEffectDefaults(effect: StudioEffectItem): Record<string, EffectParameterValue> {
  const params: Record<string, EffectParameterValue> = {};
  for (const param of effect.parameters) {
    params[param.key] = param.defaultValue;
  }
  return params;
}
