/**
 * Canonical 21-landmark hand skeleton topology matching MediaPipe Hands indexing.
 * Coordinates are centered near the palm in scene units.
 */
export type Vec3Tuple = readonly [number, number, number];

export const HAND_BONE_CONNECTIONS: readonly (readonly [number, number])[] = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Palm arch
  [5, 9], [9, 13], [13, 17],
] as const;

/**
 * Extra anatomical palmar bridge lines (thumb CMC -> index MCP) used strictly
 * for the holographic hand tracking visualization.
 */
export const HAND_AUX_TRACKING_LINES: readonly (readonly [number, number])[] = [
  [1, 5], [1, 9], [2, 5], [5, 13], [9, 17],
] as const;

/**
 * Relative bone radii per connection index in HAND_BONE_CONNECTIONS.
 * Metacarpals are broader, phalanges taper cleanly toward the fingertips.
 */
export const HAND_BONE_RADII: readonly number[] = [
  // Thumb: CMC -> MCP -> IP -> TIP
  0.115, 0.095, 0.08, 0.068,
  // Index
  0.105, 0.078, 0.066, 0.056,
  // Middle
  0.11, 0.082, 0.07, 0.058,
  // Ring
  0.102, 0.076, 0.064, 0.054,
  // Pinky
  0.09, 0.066, 0.055, 0.046,
  // Palm arch metacarpal bridge
  0.075, 0.075, 0.07,
] as const;

/**
 * Relative joint radii matching anatomical landmarks (wrist, knuckles, phalanges, tips).
 */
export const HAND_JOINT_RADII: readonly number[] = [
  0.125, // 0: Wrist
  0.092, 0.082, 0.072, 0.068, // 1-4: Thumb
  0.092, 0.076, 0.064, 0.06, // 5-8: Index
  0.096, 0.08, 0.066, 0.062, // 9-12: Middle
  0.088, 0.074, 0.062, 0.058, // 13-16: Ring
  0.078, 0.064, 0.054, 0.05, // 17-20: Pinky
] as const;

export const HAND_FINGERTIP_INDICES: readonly number[] = [4, 8, 12, 16, 20] as const;

export interface HandLandmarkReadoutSpec {
  readonly jointIndex: number;
  readonly code: string;
  readonly label: string;
  readonly offset: Vec3Tuple;
}

export const HAND_READOUT_SPECS: readonly HandLandmarkReadoutSpec[] = [
  { jointIndex: 0, code: '00', label: 'WRIST', offset: [-1.18, -0.32, 0.16] },
  { jointIndex: 4, code: '04', label: 'THUMB', offset: [-0.95, 0.25, 0.28] },
  { jointIndex: 8, code: '08', label: 'INDEX', offset: [-0.88, 0.42, 0.18] },
  { jointIndex: 12, code: '12', label: 'MIDDLE', offset: [0.68, 0.46, 0.14] },
  { jointIndex: 20, code: '20', label: 'PINKY', offset: [0.95, 0.16, 0.12] },
] as const;

/**
 * Triangle fan indices for the sculpted translucent holographic palm shell.
 */
export const HAND_PALM_TRIANGLES: readonly (readonly [number, number, number])[] = [
  [0, 1, 5],
  [0, 5, 9],
  [0, 9, 13],
  [0, 13, 17],
  [1, 2, 5],
] as const;

export const OPEN_HAND_LANDMARKS: readonly Vec3Tuple[] = [
  // 0: Wrist
  [0.0, -1.35, 0.0],
  // 1-4: Thumb
  [-0.48, -1.0, 0.14],
  [-0.86, -0.58, 0.24],
  [-1.16, -0.18, 0.3],
  [-1.42, 0.18, 0.36],
  // 5-8: Index
  [-0.5, 0.02, 0.04],
  [-0.56, 0.68, 0.08],
  [-0.59, 1.18, 0.14],
  [-0.62, 1.62, 0.2],
  // 9-12: Middle
  [-0.08, 0.12, -0.02],
  [-0.08, 0.85, 0.0],
  [-0.08, 1.4, 0.06],
  [-0.08, 1.88, 0.12],
  // 13-16: Ring
  [0.34, 0.04, -0.05],
  [0.4, 0.72, -0.02],
  [0.44, 1.24, 0.04],
  [0.47, 1.66, 0.1],
  // 17-20: Pinky
  [0.72, -0.14, -0.08],
  [0.84, 0.42, -0.04],
  [0.92, 0.82, 0.02],
  [0.98, 1.16, 0.08],
] as const;

/**
 * Natural relaxed hand with gentle physiological arch across all fingers.
 */
export const RELAXED_HAND_LANDMARKS: readonly Vec3Tuple[] = [
  [0.0, -1.35, 0.0],
  [-0.46, -0.98, 0.16],
  [-0.82, -0.52, 0.3],
  [-1.02, -0.08, 0.46],
  [-1.12, 0.3, 0.6],
  [-0.49, 0.02, 0.06],
  [-0.52, 0.66, 0.22],
  [-0.52, 1.08, 0.42],
  [-0.5, 1.42, 0.64],
  [-0.08, 0.12, 0.0],
  [-0.08, 0.8, 0.18],
  [-0.07, 1.24, 0.44],
  [-0.06, 1.56, 0.7],
  [0.34, 0.04, -0.03],
  [0.38, 0.66, 0.18],
  [0.39, 1.04, 0.46],
  [0.38, 1.32, 0.72],
  [0.72, -0.14, -0.06],
  [0.8, 0.36, 0.16],
  [0.82, 0.66, 0.4],
  [0.82, 0.9, 0.62],
] as const;

/**
 * Target pose where thumb (4) and index tip (8) meet cleanly in a pinch gesture.
 */
export const PINCH_HAND_LANDMARKS: readonly Vec3Tuple[] = [
  // 0: Wrist
  [0.0, -1.35, 0.0],
  // 1-4: Thumb curling forward toward index tip
  [-0.44, -0.96, 0.18],
  [-0.7, -0.42, 0.48],
  [-0.58, 0.22, 0.82],
  [-0.3, 0.76, 1.02],
  // 5-8: Index curling smoothly to touch thumb
  [-0.48, 0.02, 0.1],
  [-0.48, 0.56, 0.44],
  [-0.38, 0.82, 0.78],
  [-0.26, 0.78, 1.0],
  // 9-12: Middle relaxed curl
  [-0.08, 0.1, 0.0],
  [-0.06, 0.76, 0.18],
  [-0.04, 1.22, 0.34],
  [-0.02, 1.6, 0.48],
  // 13-16: Ring slightly curved
  [0.34, 0.02, -0.04],
  [0.42, 0.64, 0.08],
  [0.46, 1.08, 0.22],
  [0.48, 1.44, 0.34],
  // 17-20: Pinky gentle arch
  [0.72, -0.14, -0.08],
  [0.84, 0.38, 0.04],
  [0.9, 0.72, 0.14],
  [0.94, 1.02, 0.22],
] as const;

/**
 * Crisp index-pointing gesture with middle, ring, and pinky coiled into the palm.
 */
export const POINT_HAND_LANDMARKS: readonly Vec3Tuple[] = [
  [0.0, -1.35, 0.0],
  // Thumb braced across palm center
  [-0.44, -0.95, 0.22],
  [-0.56, -0.44, 0.52],
  [-0.26, -0.08, 0.76],
  [0.08, 0.04, 0.82],
  // Index fully extended upward
  [-0.48, 0.04, 0.04],
  [-0.5, 0.7, 0.06],
  [-0.51, 1.24, 0.08],
  [-0.52, 1.72, 0.1],
  // Middle curled tightly
  [-0.08, 0.1, 0.02],
  [-0.08, 0.52, 0.44],
  [-0.06, 0.18, 0.64],
  [-0.04, -0.18, 0.46],
  // Ring curled tightly
  [0.34, 0.02, -0.02],
  [0.36, 0.44, 0.38],
  [0.34, 0.12, 0.58],
  [0.3, -0.22, 0.4],
  // Pinky curled tightly
  [0.7, -0.16, -0.06],
  [0.72, 0.2, 0.3],
  [0.68, -0.06, 0.46],
  [0.62, -0.32, 0.32],
] as const;

/**
 * Clean two-finger V-sign / peace pose with ring and pinky tucked.
 */
export const PEACE_HAND_LANDMARKS: readonly Vec3Tuple[] = [
  [0.0, -1.35, 0.0],
  // Thumb folded over ring/pinky
  [-0.44, -0.94, 0.22],
  [-0.5, -0.42, 0.52],
  [-0.12, -0.12, 0.78],
  [0.24, 0.0, 0.84],
  // Index angled outward
  [-0.48, 0.04, 0.04],
  [-0.64, 0.7, 0.06],
  [-0.78, 1.24, 0.09],
  [-0.92, 1.72, 0.12],
  // Middle angled slightly opposite
  [-0.06, 0.12, -0.01],
  [0.04, 0.82, 0.02],
  [0.14, 1.38, 0.05],
  [0.24, 1.88, 0.09],
  // Ring curled
  [0.34, 0.02, -0.02],
  [0.36, 0.42, 0.38],
  [0.32, 0.1, 0.58],
  [0.28, -0.22, 0.4],
  // Pinky curled
  [0.7, -0.16, -0.06],
  [0.72, 0.2, 0.3],
  [0.68, -0.06, 0.46],
  [0.62, -0.32, 0.32],
] as const;

export const HAND_SCATTER_OFFSETS: readonly Vec3Tuple[] = OPEN_HAND_LANDMARKS.map((_, i) => {
  const angle = i * 2.3999632; // golden angle
  const radius = 2.4 + (i % 5) * 0.48;
  const yBias = Math.sin(i * 1.7) * 1.65;
  return [Math.cos(angle) * radius, yBias, Math.sin(angle) * radius] as const;
});
