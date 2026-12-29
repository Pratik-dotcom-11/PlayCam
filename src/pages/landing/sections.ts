import type { LandingSectionConfig, LandingSectionId, MorphFormationInfo } from './types';

export const LANDING_SECTIONS: readonly LandingSectionConfig[] = [
  {
    id: 'hero',
    index: '01',
    navLabel: 'Discover',
    eyebrow: 'Real-time spatial optics',
    headline: 'See beyond the camera.',
    body: 'Transform real-world movement into interactive visuals — live in your browser with zero uploads.',
    range: [0.0, 0.17],
    align: 'left',
  },
  {
    id: 'hand-tracking',
    index: '02',
    navLabel: 'Features',
    eyebrow: 'Hand landmarks & skeleton',
    headline: 'Your hands, reimagined.',
    body: 'Twenty-one precision hand landmarks tracked continuously in browser space, translating finger articulation and micro-gestures into responsive 3D geometry.',
    range: [0.17, 0.35],
    align: 'left',
  },
  {
    id: 'face-body',
    index: '03',
    navLabel: 'Tracking',
    eyebrow: 'Face mesh & full-body pose',
    headline: 'Every movement has a story.',
    body: 'High-density facial contour tracking blends seamlessly into articulated full-body pose inference—capturing expression, posture, and momentum in real time.',
    range: [0.35, 0.53],
    align: 'right',
  },
  {
    id: 'visual-effects',
    index: '04',
    navLabel: 'Effects',
    eyebrow: 'GPU particle synthesis',
    headline: 'Turn reality into your playground.',
    body: 'Choreograph smoke clouds, neon trails, glowing particle swarms, digital clones, distortion waves, and light ribbons directly over your live silhouette.',
    range: [0.53, 0.72],
    align: 'left',
  },
  {
    id: 'gesture-interaction',
    index: '05',
    navLabel: 'About',
    eyebrow: 'Contactless control',
    headline: 'Interact without touching.',
    body: 'Pinch, sweep, hover, and hold to sculpt floating energy fields, shift effect parameters, and trigger scene transformations without touching a screen.',
    range: [0.72, 0.88],
    align: 'right',
  },
  {
    id: 'portal',
    index: '06',
    navLabel: 'Studio',
    eyebrow: 'PlayCam Studio',
    headline: 'Ready to step inside?',
    body: 'Step through into the dedicated studio shell where camera acquisition, vision inference, and real-time effects unite.',
    range: [0.88, 1.0],
    align: 'center',
  },
] as const;

export interface NavItem {
  readonly label: string;
  readonly targetId: LandingSectionId;
}

export const LANDING_NAV_ITEMS: readonly NavItem[] = [
  { label: 'Discover', targetId: 'hero' },
  { label: 'Features', targetId: 'hand-tracking' },
  { label: 'Effects', targetId: 'visual-effects' },
  { label: 'About', targetId: 'gesture-interaction' },
] as const;

export const VISUAL_EFFECT_FORMATIONS: readonly MorphFormationInfo[] = [
  { id: 'sphere', label: 'Spherical Cloud', description: 'Orbital luminous core' },
  { id: 'smoke', label: 'Volumetric Smoke', description: 'Turbulent fluid drift' },
  { id: 'trails', label: 'Neon Trails', description: 'Flowing kinetic ribbons' },
  { id: 'silhouette', label: 'Human Silhouette', description: '3D anatomical contour' },
  { id: 'clones', label: 'Motion Clones', description: 'Echoed spectral copies' },
  { id: 'dissolve', label: 'Luminous Dissolve', description: 'Ascending light field' },
] as const;

export function getActiveSectionId(progress: number): LandingSectionId {
  for (const section of LANDING_SECTIONS) {
    if (progress >= section.range[0] && progress < section.range[1]) {
      return section.id;
    }
  }
  return 'portal';
}

export function getSectionNavTarget(activeId: LandingSectionId): LandingSectionId {
  if (activeId === 'face-body') return 'hand-tracking';
  if (activeId === 'portal') return 'gesture-interaction';
  return activeId;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function smoothRange(value: number, start: number, end: number): number {
  const t = clamp01((value - start) / Math.max(end - start, 1e-5));
  return t * t * (3 - 2 * t);
}
