import {
  Activity,
  Aperture,
  Blend,
  Copy,
  Eye,
  Flame,
  Hand,
  Orbit,
  ScanFace,
  Shield,
  SlidersHorizontal,
  Sparkles,
  SunMedium,
  Waves,
  Zap,
} from 'lucide-react';
import type { EffectParameterValue } from '../../core/types';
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
    description: 'Landmark overlays for hands, face, and full body.',
  },
  {
    id: 'visual',
    label: 'Visual effects',
    description: 'Real-time particle systems, trails, and wave fields.',
  },
  {
    id: 'face',
    label: 'Face effects',
    description: 'Facial mesh shaders, expression triggers, and lenses.',
  },
  {
    id: 'gesture',
    label: 'Gesture effects',
    description: 'Contactless interactions driven by hand poses.',
  },
  {
    id: 'creative',
    label: 'Creative modes',
    description: 'Composite pipelines combining optics and motion.',
  },
] as const;

export const STUDIO_EFFECTS: readonly StudioEffectItem[] = [
  // Tracking
  {
    id: 'hand-skeleton',
    name: 'Hand Skeleton',
    shortDescription: '21-joint luminous skeletal lines and fingertips.',
    category: 'tracking',
    icon: Hand,
    targetPhase: 'Phase 3',
    parameters: [
      { kind: 'range', key: 'jointRadius', label: 'Joint size', min: 2, max: 14, step: 1, defaultValue: 6 },
      { kind: 'range', key: 'lineOpacity', label: 'Bone opacity', min: 0.1, max: 1, step: 0.05, defaultValue: 0.85 },
      { kind: 'toggle', key: 'showLabels', label: 'Show landmark indices', defaultValue: false },
      {
        kind: 'select',
        key: 'palette',
        label: 'Color scheme',
        defaultValue: 'cyan-violet',
        options: [
          { label: 'Cyan & Violet', value: 'cyan-violet' },
          { label: 'Ice White', value: 'ice-white' },
          { label: 'Amber Pulse', value: 'amber' },
        ],
      },
    ],
  },
  {
    id: 'body-pose',
    name: 'Pose Wireframe',
    shortDescription: 'Full-body posture vectors and joint velocity.',
    category: 'tracking',
    icon: Activity,
    targetPhase: 'Phase 3',
    parameters: [
      { kind: 'range', key: 'confidence', label: 'Min confidence', min: 0.2, max: 0.95, step: 0.05, defaultValue: 0.6 },
      { kind: 'range', key: 'thickness', label: 'Line thickness', min: 1, max: 8, step: 1, defaultValue: 3 },
      { kind: 'toggle', key: 'mirrorSkeleton', label: 'Sync mirror axis', defaultValue: true },
    ],
  },
  {
    id: 'tracking-grid',
    name: 'Depth Grid',
    shortDescription: 'Spatial coordinate grid locked to frame motion.',
    category: 'tracking',
    icon: Shield,
    targetPhase: 'Phase 3',
    parameters: [
      { kind: 'range', key: 'density', label: 'Grid density', min: 6, max: 28, step: 2, defaultValue: 14 },
      { kind: 'range', key: 'opacity', label: 'Opacity', min: 0.1, max: 1, step: 0.05, defaultValue: 0.5 },
    ],
  },

  // Visual effects
  {
    id: 'neon-trails',
    name: 'Neon Trails',
    shortDescription: 'Motion-reactive luminous ribbons behind hands.',
    category: 'visual',
    icon: Zap,
    targetPhase: 'Phase 4',
    parameters: [
      { kind: 'range', key: 'length', label: 'Trail persistence', min: 5, max: 60, step: 1, defaultValue: 28 },
      { kind: 'range', key: 'glow', label: 'Glow intensity', min: 0, max: 2, step: 0.1, defaultValue: 1.2 },
      {
        kind: 'select',
        key: 'blendMode',
        label: 'Blend mode',
        defaultValue: 'screen',
        options: [
          { label: 'Screen', value: 'screen' },
          { label: 'Additive', value: 'lighter' },
          { label: 'Normal', value: 'source-over' },
        ],
      },
    ],
  },
  {
    id: 'particle-swarm',
    name: 'Particle Swarm',
    shortDescription: 'GPU particles attracted to live motion vectors.',
    category: 'visual',
    icon: Sparkles,
    targetPhase: 'Phase 4',
    parameters: [
      { kind: 'range', key: 'count', label: 'Particle count', min: 100, max: 1600, step: 50, defaultValue: 650 },
      { kind: 'range', key: 'turbulence', label: 'Turbulence', min: 0, max: 2, step: 0.1, defaultValue: 0.8 },
      { kind: 'toggle', key: 'gravity', label: 'Downward drift', defaultValue: false },
    ],
  },
  {
    id: 'distortion-waves',
    name: 'Distortion Waves',
    shortDescription: 'Harmonic ripple rings radiating from movement.',
    category: 'visual',
    icon: Waves,
    targetPhase: 'Phase 6',
    parameters: [
      { kind: 'range', key: 'amplitude', label: 'Wave amplitude', min: 0.1, max: 2.5, step: 0.1, defaultValue: 1.0 },
      { kind: 'range', key: 'frequency', label: 'Frequency', min: 1, max: 12, step: 0.5, defaultValue: 4.5 },
    ],
  },
  {
    id: 'smoke-plume',
    name: 'Optical Smoke',
    shortDescription: 'Soft volumetric fog curls driven by velocity.',
    category: 'visual',
    icon: Flame,
    targetPhase: 'Phase 6',
    parameters: [
      { kind: 'range', key: 'density', label: 'Fog density', min: 0.1, max: 1, step: 0.05, defaultValue: 0.55 },
      { kind: 'range', key: 'dissipation', label: 'Decay rate', min: 0.1, max: 1, step: 0.05, defaultValue: 0.45 },
    ],
  },

  // Face effects
  {
    id: 'face-mesh',
    name: 'Face Mesh',
    shortDescription: 'Dense holographic wireframe mapped to contours.',
    category: 'face',
    icon: ScanFace,
    targetPhase: 'Phase 3',
    parameters: [
      { kind: 'range', key: 'opacity', label: 'Mesh opacity', min: 0.1, max: 1, step: 0.05, defaultValue: 0.7 },
      { kind: 'toggle', key: 'eyesHighlight', label: 'Highlight eye contours', defaultValue: true },
      { kind: 'toggle', key: 'jawline', label: 'Show jawline contour', defaultValue: true },
    ],
  },
  {
    id: 'iris-focus',
    name: 'Iris Halo',
    shortDescription: 'Subtle optical rings tracking eye gaze.',
    category: 'face',
    icon: Eye,
    targetPhase: 'Phase 4',
    parameters: [
      { kind: 'range', key: 'scale', label: 'Halo radius', min: 0.5, max: 2.2, step: 0.1, defaultValue: 1.1 },
      { kind: 'range', key: 'brightness', label: 'Brightness', min: 0.2, max: 1.5, step: 0.05, defaultValue: 0.85 },
    ],
  },
  {
    id: 'light-sculpt',
    name: 'Rim Lighting',
    shortDescription: 'Synthetic cyan-violet edge light around face.',
    category: 'face',
    icon: SunMedium,
    targetPhase: 'Phase 6',
    parameters: [
      { kind: 'range', key: 'intensity', label: 'Light intensity', min: 0, max: 2, step: 0.1, defaultValue: 1.0 },
      {
        kind: 'select',
        key: 'tone',
        label: 'Temperature',
        defaultValue: 'cool',
        options: [
          { label: 'Cool Cyan', value: 'cool' },
          { label: 'Prism Violet', value: 'violet' },
          { label: 'Studio Neutral', value: 'neutral' },
        ],
      },
    ],
  },

  // Gesture effects
  {
    id: 'energy-orb',
    name: 'Pinch Orb',
    shortDescription: 'Spawn and scale a floating plasma orb by pinching.',
    category: 'gesture',
    icon: Orbit,
    targetPhase: 'Phase 5',
    parameters: [
      { kind: 'range', key: 'sensitivity', label: 'Pinch sensitivity', min: 0.2, max: 1, step: 0.05, defaultValue: 0.72 },
      { kind: 'range', key: 'orbSize', label: 'Base radius', min: 20, max: 120, step: 5, defaultValue: 55 },
      { kind: 'toggle', key: 'shockwave', label: 'Emit release wave', defaultValue: true },
    ],
  },
  {
    id: 'gesture-brush',
    name: 'Air Brush',
    shortDescription: 'Paint luminous strokes in mid-air with your index finger.',
    category: 'gesture',
    icon: SlidersHorizontal,
    targetPhase: 'Phase 5',
    parameters: [
      { kind: 'range', key: 'strokeWidth', label: 'Stroke width', min: 2, max: 24, step: 1, defaultValue: 8 },
      { kind: 'toggle', key: 'autoFade', label: 'Fade strokes automatically', defaultValue: true },
    ],
  },

  // Creative modes
  {
    id: 'digital-clones',
    name: 'Digital Clones',
    shortDescription: 'Layered echo silhouettes trailing your movement.',
    category: 'creative',
    icon: Copy,
    targetPhase: 'Phase 6',
    parameters: [
      { kind: 'range', key: 'clones', label: 'Echo count', min: 2, max: 6, step: 1, defaultValue: 3 },
      { kind: 'range', key: 'delayMs', label: 'Frame delay (ms)', min: 60, max: 400, step: 20, defaultValue: 140 },
    ],
  },
  {
    id: 'lens-prism',
    name: 'Prism Optics',
    shortDescription: 'Subtle chromatic split and anamorphic flare.',
    category: 'creative',
    icon: Aperture,
    targetPhase: 'Phase 4',
    parameters: [
      { kind: 'range', key: 'aberration', label: 'Chromatic split', min: 0, max: 1, step: 0.05, defaultValue: 0.35 },
      { kind: 'range', key: 'vignette', label: 'Vignette depth', min: 0, max: 1, step: 0.05, defaultValue: 0.4 },
    ],
  },
  {
    id: 'duotone-studio',
    name: 'Duotone Grade',
    shortDescription: 'High-contrast editorial color grading LUT.',
    category: 'creative',
    icon: Blend,
    targetPhase: 'Phase 4',
    parameters: [
      { kind: 'range', key: 'contrast', label: 'Contrast', min: 0.5, max: 1.8, step: 0.05, defaultValue: 1.15 },
      {
        kind: 'select',
        key: 'preset',
        label: 'Grade preset',
        defaultValue: 'obsidian-cyan',
        options: [
          { label: 'Obsidian Cyan', value: 'obsidian-cyan' },
          { label: 'Noir Silver', value: 'noir-silver' },
          { label: 'Midnight Violet', value: 'midnight-violet' },
        ],
      },
    ],
  },
] as const;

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
