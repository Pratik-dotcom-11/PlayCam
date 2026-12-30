export const PRODUCT_IDENTITY = {
  name: 'PlayCam',
  tagline: 'Your camera. Your movements. Your playground.',
  description:
    'A browser-based computer vision and interactive augmented reality playground combining webcam input, real-time tracking, gesture recognition, and GPU graphics.',
} as const;

export const ROUTES = {
  landing: '/',
  studio: '/studio',
  airspace: '/airspace',
} as const;

export type AppPhaseStatus = 'complete' | 'scheduled';

export interface DevelopmentPhase {
  readonly index: string;
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly status: AppPhaseStatus;
}

export const DEVELOPMENT_PHASES: readonly DevelopmentPhase[] = [
  {
    index: '00',
    id: 'phase-0',
    title: 'Architecture & Project Foundation',
    summary:
      'Modular folder boundaries, typed contracts for camera, vision, effects, gestures, and graphics, React Router separation, design tokens, and error boundaries.',
    status: 'complete',
  },
  {
    index: '01',
    id: 'phase-1',
    title: 'Cinematic 3D Scrollytelling Landing',
    summary:
      'Three.js and React Three Fiber hero scene, optical glass geometry, GSAP ScrollTrigger choreography, and interactive motion preview.',
    status: 'scheduled',
  },
  {
    index: '02',
    id: 'phase-2',
    title: 'Camera & Studio Interface',
    summary:
      'Real WebRTC getUserMedia acquisition, device switcher, permission recovery flows, mirrored viewport, and accessible studio toolbar.',
    status: 'scheduled',
  },
  {
    index: '03',
    id: 'phase-3',
    title: 'Computer Vision Integration',
    summary:
      'MediaPipe Tasks Vision worker pipeline for real-time hand, face, and pose landmarks decoupled from UI and Three.js rendering.',
    status: 'scheduled',
  },
  {
    index: '04',
    id: 'phase-4',
    title: 'Effects Engine',
    summary:
      'Composable HTML Canvas and WebGL post-processing pipeline driven by the typed EffectRegistry and real-time parameter controls.',
    status: 'scheduled',
  },
  {
    index: '05',
    id: 'phase-5',
    title: 'Gesture Recognition',
    summary:
      'Deterministic gesture classifier turning landmark streams into pinch, open-palm, swipe, and hold events bound to studio actions.',
    status: 'scheduled',
  },
  {
    index: '06',
    id: 'phase-6',
    title: 'Advanced Visual Effects',
    summary:
      'Custom GLSL shaders, volumetric particles, optical distortion passes, and spatial overlays synchronized to body movement.',
    status: 'scheduled',
  },
  {
    index: '07',
    id: 'phase-7',
    title: 'Performance Optimization',
    summary:
      'Adaptive resolution scaling, software-WebGL tiering, frame pacing telemetry, worker offloading, and GPU memory audits.',
    status: 'scheduled',
  },
  {
    index: '08',
    id: 'phase-8',
    title: 'Testing & Deployment',
    summary:
      'Cross-browser verification, mobile camera ergonomics, accessibility audits, and production build validation.',
    status: 'scheduled',
  },
] as const;

export interface ArchitectureModule {
  readonly id: string;
  readonly layer: string;
  readonly path: string;
  readonly responsibility: string;
  readonly boundary: string;
}

export const ARCHITECTURE_MODULES: readonly ArchitectureModule[] = [
  {
    id: 'camera',
    layer: 'Camera Service',
    path: 'src/camera',
    responsibility:
      'Manages MediaDevices capability checks, stream acquisition, device enumeration, track teardown, and typed permission errors.',
    boundary: 'Zero React or UI component imports.',
  },
  {
    id: 'vision',
    layer: 'Vision Engine',
    path: 'src/vision',
    responsibility:
      'Hosts MediaPipe Tasks Vision task configuration, frame scheduling contracts, and normalized landmark outputs.',
    boundary: 'Zero Three.js or React rendering imports.',
  },
  {
    id: 'effects',
    layer: 'Effects Registry',
    path: 'src/effects',
    responsibility:
      'Registers composable canvas and WebGL visual effects with typed parameter descriptors and lifecycle hooks.',
    boundary: 'Consumes VisionFrame read-only snapshots.',
  },
  {
    id: 'gestures',
    layer: 'Gesture Engine',
    path: 'src/gestures',
    responsibility:
      'Classifies discrete gestures and continuous motion vectors from normalized landmarks with event subscriptions.',
    boundary: 'Decoupled from DOM controls and render loops.',
  },
  {
    id: 'graphics',
    layer: 'Graphics Core',
    path: 'src/graphics',
    responsibility:
      'Probes WebGL2 capabilities, detects software renderers, resolves quality tiers, and provides deterministic GPU disposal.',
    boundary: 'Zero computer vision or MediaPipe dependencies.',
  },
  {
    id: 'experiences',
    layer: 'Independent Routes',
    path: 'src/pages/landing & src/pages/studio',
    responsibility:
      'Two separate route shells sharing design tokens while isolating scrollytelling landing code from the live camera studio.',
    boundary: 'Connected through React Router and shared UI primitives.',
  },
] as const;
