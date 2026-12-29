export type RenderQualityTier = 'high' | 'balanced' | 'compatible';

export interface WebGLCapabilities {
  readonly supported: boolean;
  readonly webgl2: boolean;
  readonly renderer: string;
  readonly vendor: string;
  readonly isSoftwareRenderer: boolean;
  readonly maxTextureSize: number;
  readonly recommendedPixelRatio: number;
  readonly qualityTier: RenderQualityTier;
  readonly antialias: boolean;
  readonly shadowsEnabled: boolean;
  readonly transmissionEnabled: boolean;
}

export interface ScenePreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly exposure: number;
}
