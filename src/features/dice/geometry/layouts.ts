import type { BodyId } from './polyhedra';

/**
 * Which number sits on which face, in the order of `body(id).normals`.
 * Opposite faces add up to one more than the number of sides, neighbours are far apart and the corners are
 * balanced, as on good real dice. The d20 is the usual arrangement (20 touches 2, 8 and 14).
 */
export const FACE_VALUES: Partial<Record<BodyId, readonly number[]>> = {
  octahedron: [1, 7, 6, 4, 5, 3, 2, 8],
  dodecahedron: [7, 8, 5, 6, 1, 2, 11, 12, 9, 10, 3, 4],
  icosahedron: [20, 16, 4, 9, 12, 17, 5, 1, 2, 3, 18, 19, 8, 11, 10, 13, 14, 6, 15, 7],
  rhombicDodecahedron: [5, 11, 2, 8, 3, 9, 4, 10, 12, 7, 6, 1],
  deltoidalIcositetrahedron: [
    13, 11, 10, 16, 9, 15, 14, 12, 20, 8, 7, 19, 6, 18, 17, 5, 3, 21, 23, 1, 24, 2, 4, 22,
  ],
  rhombicTriacontahedron: [
    11, 20, 12, 19, 7, 24, 5, 16, 21, 2, 29, 10, 15, 26, 27, 8, 1, 28, 3, 30, 23, 4, 14, 22, 25, 18,
    13, 6, 9, 17,
  ],
  disdyakisDodecahedron: [
    30, 46, 44, 10, 39, 5, 3, 19, 17, 42, 31, 4, 45, 18, 7, 32, 47, 24, 9, 14, 35, 40, 25, 2, 16,
    12, 26, 48, 1, 23, 37, 33, 8, 13, 15, 28, 21, 34, 36, 41, 27, 11, 20, 43, 6, 29, 38, 22,
  ],
  deltoidalHexecontahedron: [
    16, 4, 23, 33, 28, 38, 57, 45, 31, 6, 24, 15, 46, 37, 55, 30, 18, 27, 60, 12, 49, 1, 34, 43, 56,
    26, 48, 40, 21, 13, 35, 5, 2, 42, 41, 32, 29, 20, 19, 59, 36, 17, 3, 22, 39, 58, 44, 25, 10, 52,
    9, 51, 47, 50, 11, 14, 54, 53, 8, 7,
  ],
  disdyakisTriacontahedron: [
    93, 53, 44, 83, 38, 77, 68, 28, 47, 81, 76, 52, 69, 45, 40, 74, 4, 110, 101, 25, 96, 20, 11,
    117, 31, 6, 19, 107, 14, 102, 115, 90, 15, 67, 95, 66, 55, 26, 54, 106, 56, 5, 63, 119, 2, 58,
    116, 65, 104, 91, 86, 39, 82, 35, 30, 17, 60, 94, 59, 16, 105, 62, 27, 61, 100, 97, 42, 8, 113,
    79, 24, 21, 73, 32, 109, 23, 98, 12, 89, 48, 64, 10, 75, 37, 84, 46, 111, 57, 80, 22, 49, 36,
    85, 72, 99, 41, 33, 112, 29, 71, 50, 92, 9, 88, 103, 70, 13, 120, 1, 108, 51, 18, 7, 118, 87,
    78, 43, 34, 3, 114,
  ],
  ball100: [
    8, 48, 92, 97, 2, 64, 12, 63, 52, 96, 6, 36, 74, 22, 42, 78, 14, 60, 76, 100, 13, 77, 11, 58,
    91, 20, 62, 30, 68, 51, 75, 21, 18, 85, 45, 94, 17, 15, 61, 34, 98, 46, 29, 54, 70, 66, 32, 73,
    19, 57, 93, 53, 9, 4, 99, 37, 89, 38, 49, 5, 95, 65, 27, 79, 59, 23, 87, 41, 25, 1, 88, 24, 90,
    43, 10, 81, 39, 71, 33, 50, 26, 80, 83, 16, 56, 7, 84, 86, 40, 67, 3, 55, 72, 47, 31, 35, 69,
    28, 82, 44,
  ],
};

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Spreads 0 to n-1 around a ring so that neighbours are far apart. */
function ring(n: number): number[] {
  let stride = Math.max(1, Math.round(n * 0.382));
  while (gcd(stride, n) !== 1) stride++;
  return Array.from({ length: n }, (_, i) => (i * stride) % n);
}

/** Numbers for the d10 family: odd ones around one end, even ones around the other, opposites add up. */
export function ringValues(kind: 'trapezohedron' | 'bipyramid' | 'crystal', n: number): number[] {
  const order = ring(n);
  if (kind === 'crystal') {
    // One ring of n sides. Side i lies opposite side i + n / 2.
    const out = new Array<number>(n).fill(0);
    const half = n / 2;
    const spread = ring(half);
    for (let i = 0; i < half; i++) {
      const low = spread[i] + 1;
      const flip = i % 2 === 1;
      out[i] = flip ? n + 1 - low : low;
      out[i + half] = n + 1 - out[i];
    }
    return out;
  }
  const total = 2 * n;
  const out = new Array<number>(total).fill(0);
  if (kind === 'trapezohedron') {
    for (let i = 0; i < n; i++) {
      const top = 2 * i;
      const value = 2 * order[i] + 1;
      out[top] = value;
      out[(top + n) % total] = total + 1 - value;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const value = 2 * order[i] + 1;
      out[i] = value;
      out[n + ((i + n / 2) % n)] = total + 1 - value;
    }
  }
  return out;
}
