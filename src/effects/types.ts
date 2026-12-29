import type {
  EffectCategory,
  EffectParameterSchema,
  EffectParameterValue,
  GestureFrameSnapshot,
  VisionFrame,
  VisionTaskKind,
} from '../core/types';

export type EffectRenderMethod = 'canvas2d' | 'hybrid' | 'webgl';

export type EffectDomainCategory =
  | EffectCategory
  | 'tracking'
  | 'visual'
  | 'face'
  | 'gesture'
  | 'creative';

export interface CoverProjection {
  readonly width: number;
  readonly height: number;
  readonly videoWidth: number;
  readonly videoHeight: number;
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly mirrored: boolean;
  /** Projects normalized [0..1] MediaPipe landmark coords into canvas pixel coords */
  readonly project: (nx: number, ny: number) => { x: number; y: number };
}

export interface EffectRenderContext {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly timeSeconds: number;
  readonly deltaSeconds: number;
  readonly videoElement: HTMLVideoElement | null;
  readonly vision: VisionFrame | null;
  readonly gestures: GestureFrameSnapshot | null;
  readonly params: Readonly<Record<string, EffectParameterValue>>;
  readonly projection: CoverProjection;
  readonly registerCleanup: (fn: () => void) => void;
}

export interface EffectLifecycleHooks {
  readonly onInit?: () => void;
  readonly onActivate?: (width: number, height: number) => void;
  readonly onDeactivate?: () => void;
  readonly onResize?: (width: number, height: number) => void;
  readonly onReset?: () => void;
  readonly onCleanup?: () => void;
}

export interface PlayCamEffectModule {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: 'tracking' | 'visual' | 'face' | 'gesture' | 'creative';
  readonly group: 'initial' | 'additional';
  readonly iconKey: string;
  readonly requiredModels: readonly VisionTaskKind[];
  readonly renderingMethod: EffectRenderMethod;
  readonly activationRequirements: string;
  readonly designNote?: string;
  readonly parameters: readonly EffectParameterSchema[];
  readonly lifecycle?: EffectLifecycleHooks;
  readonly render: (ctx: CanvasRenderingContext2D, context: EffectRenderContext) => void;
}

export type EffectSettingsStore = Record<string, Record<string, EffectParameterValue>>;
