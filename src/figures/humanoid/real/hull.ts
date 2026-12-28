import type { Volume } from '../../sculpt';
import { clamp, type Frame, lerp } from '../frame';
import type { BodyData } from './data';

/**
 * The real body as distance volumes, one each for trunk, arms and legs, so that clothes and armour are cut from the
 * body itself. Cloth can't follow every hollow: it spans from high point to high point, falls from chest, belly
 * and hips, and throws folds where joints bend. Those are worked into the volumes, so every garment gets them.
 */
export interface Hulls {
  trunk: Volume;
  arms: Volume;
  legs: Volume;
}

/** Which joints a corner of a garment follows. Fingers and toes don't pull on sleeves. */
const JOINT: [RegExp, string][] = [
  [/^finger\d\d(\.[LR])$/, 'hand'],
  [/^toes(\.[LR])$/, 'foot'],
  [/^collar(\.[LR])$/, 'chest'],
  [/^(eye.*|jaw)$/, 'head'],
];
const jointOf = (name: string) => {
  for (const [test, to] of JOINT) if (test.test(name)) return to === 'chest' || to === 'head' ? to : to + name.slice(-2);
  return name;
};

const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function makeHulls(body: BodyData, position: Float32Array, normal: ArrayLike<number>, f: Frame, fine: boolean, seed: number): Hulls {
  const [from, to] = body.ranges.body;
  const T = f.T;
  const cell = (fine ? 0.0125 : 0.021) * T;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = from; i < to; i++)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k]!, position[i * 3 + k]!);
      hi[k] = Math.max(hi[k]!, position[i * 3 + k]!);
    }
  // Nothing worn as a hull reaches past the jaw.
  hi[1] = Math.min(hi[1]!, f.neckY + 0.14 * T);
  const pad = 0.075 * T;
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k]! - lo[k]! + pad * 2) / cell) + 1) as [number, number, number];
  // The grid is symmetric, so both sleeves come out the same.
  const at: [number, number, number] = [(-(n[0] - 1) * cell) / 2, lo[1]! - pad, lo[2]! - pad];
  const sy = n[0];
  const sz = n[0] * n[1];
  const size = sz * n[2];
  const near = new Int32Array(size).fill(-1);
  const far = new Float32Array(size).fill(Infinity);

  const reach = (g: number, x: number, y: number, z: number, i: number) => {
    const dx = x - position[i * 3]!;
    const dy = y - position[i * 3 + 1]!;
    const dz = z - position[i * 3 + 2]!;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < far[g]!) {
      far[g] = d;
      near[g] = i;
    }
  };
  for (let i = from; i < to; i++) {
    const a = [0, 1, 2].map((k) => Math.round((position[i * 3 + k]! - at[k]!) / cell));
    for (let c = -1; c <= 1; c++)
      for (let b = -1; b <= 1; b++)
        for (let e = -1; e <= 1; e++) {
          const [x, y, z] = [a[0]! + e, a[1]! + b, a[2]! + c];
          if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue;
          reach(z * sz + y * sy + x, at[0] + x * cell, at[1] + y * cell, at[2] + z * cell, i);
        }
  }
  // Every point learns the nearest corner of the body from its neighbours, sweeping forth and back.
  const steps = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [1, 1, 0],
    [1, 0, 1],
    [0, 1, 1],
  ];
  for (let round = 0; round < 4; round++) {
    const back = round % 2 === 1;
    const flipX = round > 1;
    for (let kz = 0; kz < n[2]; kz++) {
      const z = back ? n[2] - 1 - kz : kz;
      for (let ky = 0; ky < n[1]; ky++) {
        const y = back ? n[1] - 1 - ky : ky;
        for (let kx = 0; kx < n[0]; kx++) {
          const x = back !== flipX ? n[0] - 1 - kx : kx;
          const g = z * sz + y * sy + x;
          for (const [a, b, c] of steps) {
            const qx = back !== flipX ? x + a! : x - a!;
            const qy = back ? y + b! : y - b!;
            const qz = back ? z + c! : z - c!;
            if (qx < 0 || qy < 0 || qz < 0 || qx >= n[0] || qy >= n[1] || qz >= n[2]) continue;
            const i = near[qz * sz + qy * sy + qx]!;
            if (i >= 0 && i !== near[g]) reach(g, at[0] + x * cell, at[1] + y * cell, at[2] + z * cell, i);
          }
        }
      }
    }
  }

  // Triangles around each corner, for the exact distance close to the surface.
  const quads = body.quads.body!;
  const start = new Int32Array(to - from + 1);
  for (let q = 0; q < quads.length; q++) start[quads[q]! - from + 1]!++;
  for (let i = 0; i < to - from; i++) start[i + 1]! += start[i]!;
  const around = new Int32Array(quads.length);
  const fill = start.slice();
  for (let q = 0; q < quads.length; q++) around[fill[quads[q]! - from]!++] = q >> 2;

  const N = [0, 0, 0];
  const plane = (x: number, y: number, z: number, i: number): number => {
    // The planes of the faces around the corner, weighted by how close their middle is: smooth and near enough to exact.
    let d = 0;
    let sum = 0;
    for (let k = start[i - from]!; k < start[i - from + 1]!; k++) {
      const q = around[k]! * 4;
      let mx = 0;
      let my = 0;
      let mz = 0;
      N[0] = N[1] = N[2] = 0;
      for (let c = 0; c < 4; c++) {
        const v = quads[q + c]! * 3;
        mx += position[v]! / 4;
        my += position[v + 1]! / 4;
        mz += position[v + 2]! / 4;
        for (let e = 0; e < 3; e++) N[e]! += normal[(quads[q + c]! - from) * 3 + e]!;
      }
      const l = Math.hypot(N[0]!, N[1]!, N[2]!) || 1;
      const dx = x - mx;
      const dy = y - my;
      const dz = z - mz;
      const w = 1 / (dx * dx + dy * dy + dz * dz + cell * cell * 0.05);
      d += ((dx * N[0]! + dy * N[1]! + dz * N[2]!) / l) * w;
      sum += w;
    }
    return sum > 0 ? d / sum : 0;
  };
  const whole = new Float32Array(size);
  for (let g = 0; g < size; g++) {
    const i = near[g]!;
    const x = at[0] + (g % sy) * cell;
    const y = at[1] + (Math.floor(g / sy) % n[1]) * cell;
    const z = at[2] + Math.floor(g / sz) * cell;
    const flat = Math.sqrt(far[g]!);
    const p = plane(x, y, z, i);
    const t = smooth(cell * 1.6, cell * 3.2, flat);
    whole[g] = lerp(p, Math.sign(p) * flat, t);
  }
  // In narrow hollows, such as over the collar bones, the nearest corner can be the wrong one. Distances change
  // slowly from place to place, so whatever stands out from all its neighbours is a mistake.
  for (let round = 0; round < 3; round++) {
    const old = whole.slice();
    for (let g = sz; g < size - sz; g++) {
      const mean = (old[g - 1]! + old[g + 1]! + old[g - sy]! + old[g + sy]! + old[g - sz]! + old[g + sz]!) / 6;
      whole[g] = clamp(old[g]!, mean - cell * 0.3, mean + cell * 0.3);
    }
  }

  const names = [...new Set(body.bones.map(jointOf))];
  const slot = body.bones.map((b) => names.indexOf(jointOf(b)));
  const joint = Uint8Array.from(body.skinIndex, (i) => slot[i]!);
  const share = (test: RegExp) => {
    const yes = names.map((b) => test.test(b));
    return Float32Array.from({ length: to }, (_, i) => {
      if (i < from) return 0;
      let s = 0;
      for (let k = 0; k < 4; k++) if (yes[joint[i * 4 + k]!]) s += body.skinWeight[i * 4 + k]!;
      return s;
    });
  };
  const arm = share(/^(upper|fore|hand)/);
  const leg = share(/^(thigh|shin|foot)/);

  let scratch: Float32Array = new Float32Array(size);
  const blur = (d: Float32Array, times: number): Float32Array => {
    let a = d;
    for (let r = 0; r < times; r++)
      for (const s of [1, sy, sz]) {
        const b = scratch;
        for (let g = 0; g < size; g++) b[g] = g < s || g >= size - s ? a[g]! : a[g]! * 0.5 + (a[g - s]! + a[g + s]!) * 0.25;
        scratch = a;
        a = b;
      }
    return a;
  };
  /** Cloth hangs down from whatever holds it out, and slowly falls back in. */
  const hang = (d: Float32Array, slope: number, bottom: number) => {
    for (let z = 0; z < n[2]; z++)
      for (let y = n[1] - 2; y >= 0; y--) {
        if (at[1] + y * cell < bottom) break;
        for (let x = 0; x < n[0]; x++) {
          const g = z * sz + y * sy + x;
          d[g] = Math.min(d[g]!, d[g + sy]! + cell * slope);
        }
      }
  };
  const wave = (a: number) => {
    // Rounded crests with sharper valleys, like cloth that is pushed together.
    const s = Math.sin(a) * 0.5 + 0.5;
    return s ** 0.7;
  };
  const u = (seed % 100) / 10;
  const bend = (x: number, y: number, z: number) => Math.sin(x * 31 + u) * 0.9 + Math.sin(y * 23 - z * 17 + u * 2) * 1.1 + Math.sin(z * 37 + x * 13) * 0.7;

  const make = (keep: (i: number) => number, slope: number, bottom: number, fold: (x: number, y: number, z: number) => number, times: number): Volume => {
    let d: Float32Array = new Float32Array(size);
    // Neighbours can follow corners of different limbs, so where one garment ends is evened out first.
    for (let g = 0; g < size; g++) d[g] = keep(near[g]!) * 0.14 * T;
    d = blur(d, 3).slice();
    for (let g = 0; g < size; g++) d[g] = Math.max(whole[g]!, d[g]!);
    if (slope < 1) hang(d, slope, bottom);
    d = blur(d, times).slice();
    for (let z = 0; z < n[2]; z++)
      for (let y = 0; y < n[1]; y++)
        for (let x = 0; x < n[0]; x++) {
          const g = z * sz + y * sy + x;
          if (Math.abs(d[g]!) > 0.06 * T) continue;
          d[g]! -= fold((at[0] + x * cell) / T, (at[1] + y * cell) / T, (at[2] + z * cell) / T) * T;
        }
    return { at, cell, size: n, distance: d, near, bones: names, joint, weight: body.skinWeight };
  };
  const [sx0, sy0] = [f.shoulder[0] / T, f.shoulder[1] / T];
  const armLength = Math.hypot(f.wrist[0] - f.shoulder[0], f.wrist[1] - f.shoulder[1]) / T;
  const elbow = Math.hypot(f.elbow[0] - f.shoulder[0], f.elbow[1] - f.shoulder[1]) / T;
  const kneeY = f.knee[1] / T;
  const ankleY = f.ankle[1] / T;
  const hipY = f.hip[1] / T;
  const waistY = f.waistY / T;
  const chestY = f.chestY / T;
  const k = fine ? 1 : 0.6;
  return {
    trunk: make(
      (i) => arm[i]! - 0.7,
      0.2,
      f.waistY - 0.04 * T,
      (x, y, z) => {
        const b = bend(x, y, z);
        const waist = Math.exp(-(((y - waistY) / 0.075) ** 2));
        const armpit = Math.exp(-((Math.abs(x) - sx0 * 0.82) ** 2) / 0.004 - (y - sy0 + 0.1) ** 2 / 0.006);
        const down = smooth(chestY + 0.04, waistY, y);
        return k * (0.0045 * waist * wave(y * 120 + Math.abs(x) * 30 + b * 1.5) + 0.0045 * armpit * wave((y - Math.abs(x) * 0.8) * 150 + b) + 0.003 * down * wave(Math.atan2(x, z) * 9 + b * 1.6));
      },
      2,
    ),
    arms: make(
      (i) => 0.3 - arm[i]!,
      1,
      0,
      (x, y, z) => {
        const t = ((Math.abs(x) - sx0) * f.armDir[0] + (y - sy0) * f.armDir[1]) / 1;
        const b = bend(x * 0.7, y, z);
        const side = ((Math.abs(x) - sx0) * -f.armDir[1] + (y - sy0) * f.armDir[0]) * 1;
        const joint = Math.exp(-(((t - elbow) / 0.06) ** 2));
        const cuff = smooth(elbow, armLength, t);
        return k * (0.0055 * joint * wave(t * 175 + z * 70 + b) + 0.0042 * cuff * wave(t * 160 - side * 60 + b * 1.4) + 0.002 * wave(t * 60 + z * 50 + side * 40 + b * 1.5));
      },
      2,
    ),
    legs: make(
      (i) => 0.25 - leg[i]!,
      0.4,
      f.ankle[1] + 0.03 * T,
      (x, y, z) => {
        const b = bend(x, y, z);
        const knee = Math.exp(-(((y - kneeY) / 0.055) ** 2));
        const crotch = Math.exp(-(((y - hipY + 0.05) / 0.055) ** 2));
        const low = smooth(ankleY + 0.16, ankleY + 0.03, y);
        const out = Math.abs(Math.abs(x) - f.knee[0] / T);
        return k * (0.0045 * knee * wave(y * 150 + out * 60 + b) + 0.0045 * crotch * wave((y - Math.abs(x) * 0.7) * 130 + b) + 0.006 * low * wave(y * 140 + z * 45 + b * 1.3) + 0.0018 * wave(y * 50 + x * 45 + b * 1.5));
      },
      2,
    ),
  };
}
