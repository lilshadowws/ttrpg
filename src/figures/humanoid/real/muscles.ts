import type { V3 } from '../../sculpt';

/**
 * The muscles that show through the skin, each as a spindle on the neutral body, left side, in decimetres. The first
 * twelve numbers are the left side, the next twelve the same muscles on the right.
 */
export interface Muscle {
  name: string;
  a: V3;
  b: V3;
  r: number;
  /** How far it rises when fully shortened, in decimetres. */
  rise: number;
}
export const MUSCLES: readonly Muscle[] = [
  { name: 'deltoid', a: [1.55, 5.6, 0.2], b: [2.3, 4.55, 0.2], r: 0.62, rise: 0.09 },
  { name: 'pectoral', a: [0.45, 4.25, 1.2], b: [1.45, 4.9, 0.8], r: 0.72, rise: 0.09 },
  { name: 'biceps', a: [1.95, 4.95, 0.5], b: [2.95, 3.75, 0.55], r: 0.42, rise: 0.16 },
  { name: 'triceps', a: [2.0, 5.0, -0.3], b: [2.95, 3.75, -0.35], r: 0.42, rise: 0.13 },
  { name: 'forearm', a: [3.2, 3.45, 0.3], b: [3.8, 2.95, 1.05], r: 0.44, rise: 0.07 },
  { name: 'latissimus', a: [1.0, 2.6, -0.5], b: [1.5, 4.4, -0.6], r: 0.7, rise: 0.07 },
  { name: 'abdominal', a: [0.35, 1.5, 1.1], b: [0.35, 3.3, 1.35], r: 0.5, rise: 0.05 },
  { name: 'gluteus', a: [0.85, 0.4, -1.0], b: [1.3, -0.7, -0.75], r: 0.75, rise: 0.1 },
  { name: 'quadriceps', a: [1.2, -0.3, 0.9], b: [1.5, -2.9, 0.95], r: 0.62, rise: 0.11 },
  { name: 'hamstring', a: [1.2, -0.9, -0.65], b: [1.5, -3.0, -0.4], r: 0.55, rise: 0.12 },
  { name: 'calf', a: [1.7, -4.2, -0.5], b: [1.95, -5.7, -0.45], r: 0.52, rise: 0.12 },
  { name: 'trapezius', a: [0.45, 5.95, -0.3], b: [1.3, 5.6, -0.15], r: 0.45, rise: 0.07 },
];

/** The two muscles that matter most at a point of the neutral body: number, share, number, share. */
export function musclesAt(x: number, y: number, z: number, out: number[]) {
  let first = 0;
  let much = 0;
  let second = 0;
  let less = 0;
  const side = x < 0 ? MUSCLES.length : 0;
  const px = Math.abs(x);
  for (let i = 0; i < MUSCLES.length; i++) {
    const { a, b, r } = MUSCLES[i]!;
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const t = Math.max(0, Math.min(1, ((px - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l));
    const far = Math.hypot(px - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) / r;
    if (far >= 1) continue;
    // Thick in the middle, thin at both tendons.
    const w = (1 - far * far) ** 2 * (0.12 + 0.88 * Math.sin(Math.PI * (0.08 + 0.84 * t)));
    if (w > much) {
      second = first;
      less = much;
      first = i;
      much = w;
    } else if (w > less) {
      second = i;
      less = w;
    }
  }
  out.push(first + side, much, second + side, less);
}
