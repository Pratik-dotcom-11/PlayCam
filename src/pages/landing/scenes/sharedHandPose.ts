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

export const HAND_SCATTER_OFFSETS: readonly Vec3Tuple[] = OPEN_HAND_LANDMARKS.map((_, i) => {
  const angle = i * 2.3999632; // golden angle
  const radius = 2.6 + (i % 5) * 0.55;
  const yBias = Math.sin(i * 1.7) * 1.8;
  return [Math.cos(angle) * radius, yBias, Math.sin(angle) * radius] as const;
});
