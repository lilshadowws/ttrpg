/**
 * A block of noise that repeats without seams in all directions. Dice are cut out of it, so that a swirl or a vein
 * runs through the whole die instead of being glued on.
 *
 * Red: soft clouds. Green: folded clouds, for veins and smoke. Blue: distance to the nearest cell, for speckles and
 * scales. Alpha: distance to the border between two cells, for cracks.
 */
import { Data3DTexture, LinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';
import { seeded } from '@/core/random';

const N = 64;
let made: Data3DTexture | null = null;

export function dieNoise(): Data3DTexture {
  if (!made) {
    made = new Data3DTexture(noiseBlock(N), N, N, N);
    made.format = RGBAFormat;
    made.type = UnsignedByteType;
    made.minFilter = made.magFilter = LinearFilter;
    made.wrapS = made.wrapT = made.wrapR = RepeatWrapping;
    made.generateMipmaps = false;
    made.unpackAlignment = 1;
    made.colorSpace = NoColorSpace;
    made.needsUpdate = true;
  }
  return made;
}

export function noiseBlock(n: number): Uint8Array {
  const total = n * n * n;
  const soft = new Float32Array(total);
  const folded = new Float32Array(total);
  octaves(soft, n, 71, [[4, 1], [8, 0.5], [16, 0.25]], false);
  octaves(folded, n, 907, [[4, 1], [8, 0.55], [16, 0.3], [32, 0.16]], true);
  const cells = new Float32Array(total);
  const borders = new Float32Array(total);
  worley(cells, borders, n, 5, 331);
  const out = new Uint8Array(total * 4);
  [soft, folded, cells, borders].forEach((channel, c) => {
    spread(channel);
    for (let i = 0; i < total; i++) out[i * 4 + c] = Math.round(channel[i] * 255);
  });
  return out;
}

/** Stretches values to 0 to 1 so that every level is about equally common. */
function spread(values: Float32Array) {
  const sorted = Float32Array.from({ length: 4096 }, (_, i) => values[Math.floor((i / 4096) * values.length)]).sort();
  const lo = sorted[20];
  const hi = sorted[sorted.length - 21];
  for (let i = 0; i < values.length; i++) values[i] = Math.min(1, Math.max(0, (values[i] - lo) / (hi - lo)));
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Gradient noise in layers. Works a row at a time, which is about ten times faster than voxel by voxel. */
function octaves(out: Float32Array, n: number, seed: number, layers: [cells: number, weight: number][], fold: boolean) {
  layers.forEach(([m, weight], layer) => {
    const random = seeded(seed + layer * 17);
    const g = new Float32Array(m * m * m * 3);
    for (let i = 0; i < g.length; i += 3) {
      const z = random() * 2 - 1;
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      g[i] = r * Math.cos(a);
      g[i + 1] = r * Math.sin(a);
      g[i + 2] = z;
    }
    // Along a row, each lattice point adds slope * x + rest.
    const slope = new Float32Array(m + 1);
    const rest = new Float32Array(m + 1);
    const per = n / m;
    let o = 0;
    for (let z = 0; z < n; z++) {
      const cz = Math.floor(z / per);
      const tz = z / per - cz;
      const wz = fade(tz);
      for (let y = 0; y < n; y++) {
        const cy = Math.floor(y / per);
        const ty = y / per - cy;
        const wy = fade(ty);
        slope.fill(0);
        rest.fill(0);
        for (let corner = 0; corner < 4; corner++) {
          const j = corner & 1;
          const k = corner >> 1;
          const w = (j ? wy : 1 - wy) * (k ? wz : 1 - wz);
          const row = (((cz + k) % m) * m + ((cy + j) % m)) * m;
          for (let i = 0; i <= m; i++) {
            const at = (row + (i % m)) * 3;
            slope[i] += w * g[at];
            rest[i] += w * (g[at + 1] * (ty - j) + g[at + 2] * (tz - k));
          }
        }
        for (let x = 0; x < n; x++) {
          const cx = Math.floor(x / per);
          const tx = x / per - cx;
          const wx = fade(tx);
          const v = (slope[cx] * tx + rest[cx]) * (1 - wx) + (slope[cx + 1] * (tx - 1) + rest[cx + 1]) * wx;
          out[o++] += (fold ? 1 - Math.abs(v) * 2.4 : v) * weight;
        }
      }
    }
  });
}

/** Distance to the nearest of many scattered points, and to the border between the two nearest. */
function worley(near: Float32Array, border: Float32Array, n: number, m: number, seed: number) {
  const random = seeded(seed);
  const points = Float32Array.from({ length: m * m * m * 3 }, () => 0.1 + random() * 0.8);
  const around = new Float32Array(81);
  const from = (c: number) => Math.ceil((c * n) / m);
  for (let cz = 0; cz < m; cz++) {
    for (let cy = 0; cy < m; cy++) {
      for (let cx = 0; cx < m; cx++) {
        let q = 0;
        for (let k = -1; k <= 1; k++) {
          for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
              const id = (((cz + k + m) % m) * m + ((cy + j + m) % m)) * m + ((cx + i + m) % m);
              around[q++] = cx + i + points[id * 3];
              around[q++] = cy + j + points[id * 3 + 1];
              around[q++] = cz + k + points[id * 3 + 2];
            }
          }
        }
        for (let z = from(cz); z < from(cz + 1); z++) {
          for (let y = from(cy); y < from(cy + 1); y++) {
            for (let x = from(cx); x < from(cx + 1); x++) {
              const [px, py, pz] = [(x / n) * m, (y / n) * m, (z / n) * m];
              let first = 9;
              let second = 9;
              for (let i = 0; i < 81; i += 3) {
                const dx = around[i] - px;
                const dy = around[i + 1] - py;
                const dz = around[i + 2] - pz;
                const d = dx * dx + dy * dy + dz * dz;
                if (d < first) {
                  second = first;
                  first = d;
                } else if (d < second) second = d;
              }
              const o = (z * n + y) * n + x;
              near[o] = Math.sqrt(first);
              border[o] = Math.sqrt(second) - near[o];
            }
          }
        }
      }
    }
  }
}
