export type LandingSectionId =
  | 'hero'
  | 'hand-tracking'
  | 'face-body'
  | 'visual-effects'
  | 'gesture-interaction'
  | 'portal';

export interface ScrollState {
  /** Normalized 0..1 progress across the full scrollytelling track */
  progress: number;
  /** Pointer parallax normalized -1..1 */
  pointerX: number;
  pointerY: number;
  /** Whether the document tab is visible and active */
  isActive: boolean;
}

export interface LandingSectionConfig {
  readonly id: LandingSectionId;
  readonly index: string;
  readonly navLabel: string;
  readonly eyebrow: string;
  readonly headline: string;
  readonly body: string;
  readonly range: readonly [number, number];
  readonly align: 'left' | 'right' | 'center';
}

export interface MorphFormationInfo {
  readonly id: string;
  readonly label: string;
  readonly description: string;
}

export type DeviceTier = 'desktop' | 'tablet' | 'mobile';
