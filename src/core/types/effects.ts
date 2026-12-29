import type { VisionFrame } from './vision';

export type EffectCategory = 'optical' | 'particle' | 'distortion' | 'spatial' | 'filter';

export type EffectRenderTarget = 'canvas2d' | 'webgl';

export type EffectParameterValue = number | boolean | string;

export interface EffectParameterRange {
  readonly kind: 'range';
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
}

export interface EffectParameterToggle {
  readonly kind: 'toggle';
  readonly key: string;
  readonly label: string;
  readonly defaultValue: boolean;
}

export interface EffectParameterSelect {
  readonly kind: 'select';
  readonly key: string;
  readonly label: string;
  readonly options: readonly { readonly label: string; readonly value: string }[];
  readonly defaultValue: string;
}

export type EffectParameterSchema =
  | EffectParameterRange
  | EffectParameterToggle
  | EffectParameterSelect;

export interface EffectFrameContext {
  readonly width: number;
  readonly height: number;
  readonly timeSeconds: number;
  readonly deltaSeconds: number;
  readonly videoElement: HTMLVideoElement | null;
  readonly vision: VisionFrame | null;
  readonly params: Readonly<Record<string, EffectParameterValue>>;
}

export interface EffectDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: EffectCategory;
  readonly target: EffectRenderTarget;
  readonly requiresVision: boolean;
  readonly parameters: readonly EffectParameterSchema[];
  readonly init?: () => void | Promise<void>;
  readonly render?: (ctx: CanvasRenderingContext2D, frame: EffectFrameContext) => void;
  readonly dispose?: () => void;
}
