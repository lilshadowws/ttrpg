import { seeded } from '@/core/random';
import type { SculptData } from '../../sculpt';
import { linearRgb, TEXTURES } from '../../sculpt/field';
import { mixHex } from '../color';
import type { Frame } from '../frame';
import type { HumanoidLook } from '../types';

/**
 * What grows on animal skin. Scales and feathers overlap like roof tiles along the same direction map as fur, smaller
 * where the skin bends and folds: around eyes, lips and fingers.
 *
 * Fur as strands: short hairs on every furry part, skin as well as pelts, combed along a direction map and drawn
 * together into small tufts. Each hair moves with the skin that it grows from. Runs in the worker.
 */
export type Coat = 'fur' | 'scales' | 'feathers';
const TEXTURE = { fur: 'fur', scales: 'fine-scales', feathers: 'down' } as const;

export interface Fur {
  kind: Coat;
  strands: number;
  root: Float32Array;
  normal: Float32Array;
  /** Where it is combed to, times its length. */
  flow: Float32Array;
  /** Colour as the figure keeps it (square roots), and thickness. */
  tint: Uint8Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  unit: number;
  fine: boolean;
}

export function growFur(data: SculptData, f: Frame, look: HumanoidLook, fine: boolean, kind: Coat = 'fur'): Fur | undefined {
  const { position, normal, color, surf, index, skinIndex, skinWeight, bones } = data;
  const FUR = TEXTURES.indexOf(TEXTURE[kind]);
  const { T } = f;
  const head = bones.findIndex((b) => b.name === 'head');
  const headed = (i: number) => {
    let share = 0;
    for (let k = 0; k < 4; k++) if (skinIndex[i * 4 + k] === head) share += skinWeight[i * 4 + k]!;
    return share > 0.5;
  };
  // Noses, lips and the inside of ears are bare, and so is the face of an ape.
  const tone = (c: string) => linearRgb(c).map(Math.sqrt);
  const { skin, head: shape } = look;
  const naked = [mixHex(skin.color, '#c0525f', 0.55), ...(shape.shape === 'ape' ? [skin.second] : [])].map(tone);
  const bald = (i: number) => headed(i) && naked.some((c) => Math.hypot(...c.map((v, k) => v - color[i * 4 + k]! / 255)) < 0.09);
  // Clothes lie on the fur, and nothing grows through them.
  const cell = 0.035 * T;
  const cloth = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => ((Math.floor(x / cell) + 512) * 1024 + Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
  for (let i = 0; i < position.length / 3; i++) {
    if (surf[i * 4 + 3] === FUR || headed(i)) continue;
    const at = key(position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!);
    const list = cloth.get(at);
    if (list) list.push(i);
    else cloth.set(at, [i]);
  }
  const covered = (i: number) => {
    const [x, y, z] = [position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!];
    const [nx, ny, nz] = [normal[i * 3]!, normal[i * 3 + 1]!, normal[i * 3 + 2]!];
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let c = -1; c <= 1; c++)
          for (const o of cloth.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? []) {
            const [dx, dy, dz] = [position[o * 3]! - x, position[o * 3 + 1]! - y, position[o * 3 + 2]! - z];
            const up = dx * nx + dy * ny + dz * nz;
            if (up > 0.0005 * T && dx * dx + dy * dy + dz * dz - up * up < (0.014 * T) ** 2) return true;
          }
    return false;
  };
  const bare = new Int8Array(position.length / 3);
  const grows = (i: number) => {
    if (!bare[i]) bare[i] = bald(i) || covered(i) ? -1 : 1;
    return bare[i]! > 0;
  };
  const tri: number[] = [];
  const area: number[] = [];
  let total = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (surf[a * 4 + 3] !== FUR || surf[b * 4 + 3] !== FUR || surf[c * 4 + 3] !== FUR) continue;
    if (!grows(a) || !grows(b) || !grows(c)) continue;
    const [ux, uy, uz] = [0, 1, 2].map((k) => position[b * 3 + k]! - position[a * 3 + k]!) as [number, number, number];
    const [vx, vy, vz] = [0, 1, 2].map((k) => position[c * 3 + k]! - position[a * 3 + k]!) as [number, number, number];
    tri.push(i);
    // Denser on the head, where people look.
    area.push((total += (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2) * (headed(a) ? 2.6 : 1)));
  }
  if (!tri.length) return undefined;
  const rnd = seeded(look.seed + 131);
  const [sx, sy, sz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const inSkull = (p: readonly number[]) => [(p[0]! - sx) / rx, (p[1]! - sy) / ry, (p[2]! - sz) / rz] as const;
  /** Ears stand out of the ball of the skull. */
  const onEar = ([x, y, z]: readonly [number, number, number]) => z < 0.45 && Math.hypot(x, y, z) > 1.16 && y > -0.1 && look.head.ears !== 'none';
  const back = Math.abs(f.wrist[0]);

  /** How long one hair, scale or feather is there, compared to the figure. */
  const lengthAt = (p: readonly number[], onHead: boolean, i: number): number => {
    const q = inSkull(p);
    const [hx, hy, hz] = q;
    if (kind === 'fur') {
      // Velvet on the muzzle, the ears and around the eyes, long at the cheeks, the neck and the chest.
      if (onHead) {
        if (onEar(q)) return 0.0034;
        const front = sat(1.05 - hz);
        return 0.003 + 0.0055 * front + 0.017 * sat((Math.abs(hx) - 0.55) * 1.6) * sat(0.55 - hy) + (look.head.shape === 'cow' && hy > 0.55 && hz > 0 ? 0.012 : 0);
      }
      if (p[1]! > f.chestY && p[1]! < f.neckY + 0.05 * T) return 0.03;
      return p[1]! < f.ankle[1] || Math.abs(p[0]!) > back ? 0.008 : 0.022;
    }
    const pale = tone(skin.second).every((v, k) => Math.abs(v - color[i * 4 + k]! / 255) < 0.05);
    if (kind === 'scales') {
      if (onHead) {
        const eye = Math.hypot(Math.abs(hx) - 0.6, (hy - 0.14) * 1.1, (hz - 0.62) * 0.9);
        const lips = sat(Math.abs(hy + 0.36) * 4) * 0.5 + 0.5;
        const size = 0.0062 + 0.0075 * sat(0.9 - hz) * sat(eye * 1.6) + 0.004 * sat(hy * 1.4) * sat(0.5 + hz);
        return size * lips * (pale ? 1.25 : 1) * sat(0.45 + eye * 1.3);
      }
      if (p[1]! < f.ankle[1] || Math.abs(p[0]!) > back) return 0.0075;
      if (p[1]! > f.neckY - 0.01 * T) return pale ? 0.014 : 0.0105;
      return pale ? 0.021 : p[2]! < 0 ? 0.018 : 0.0145;
    }
    if (onHead) {
      const eye = Math.hypot(Math.abs(hx) - 0.5, hy - 0.1, hz - 0.7);
      return 0.0085 + 0.013 * sat(eye * 1.1 - 0.15) + 0.01 * sat(-hy - 0.4);
    }
    return p[1]! < f.ankle[1] || Math.abs(p[0]!) > back ? 0.014 : 0.03;
  };
  const SPACE = { fur: 0, scales: 0.74, feathers: 0.42 }[kind];
  const taken = new Map<number, number[]>();
  const grid = 0.012 * T;
  const slot = (x: number, y: number, z: number) => ((Math.floor(x / grid) + 512) * 1024 + Math.floor(y / grid) + 512) * 1024 + Math.floor(z / grid) + 512;
  const placed: number[] = [];
  /** Keeps a distance between neighbours, so that they lie in even rows. */
  const crowded = (p: readonly number[], n: readonly number[], room: number) => {
    const reach = Math.ceil(room / grid);
    for (let a = -reach; a <= reach; a++)
      for (let b = -reach; b <= reach; b++)
        for (let c = -reach; c <= reach; c++)
          for (const o of taken.get(slot(p[0]! + a * grid, p[1]! + b * grid, p[2]! + c * grid)) ?? []) {
            const [dx, dy, dz] = [placed[o]! - p[0]!, placed[o + 1]! - p[1]!, placed[o + 2]! - p[2]!];
            const near = Math.min(room, placed[o + 6]!);
            if (dx * dx + dy * dy + dz * dz < near * near && placed[o + 3]! * n[0]! + placed[o + 4]! * n[1]! + placed[o + 5]! * n[2]! > 0) return true;
          }
    return false;
  };

  const tries = kind === 'fur' ? Math.min(fine ? 70000 : 4500, Math.round(total / (fine ? 0.0026 * T : 0.0125 * T) ** 2)) : Math.min(160000, Math.round((total * 9) / (0.0085 * T) ** 2));
  const root: number[] = [];
  const grow: number[] = [];
  const flow: number[] = [];
  const tint: number[] = [];
  const joints: number[] = [];
  const shares: number[] = [];
  for (let s = 0; s < tries; s++) {
    const at = rnd() * total;
    let lo = 0;
    let hi = area.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (area[m]! < at) lo = m + 1;
      else hi = m;
    }
    const i = tri[lo]!;
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const w = 1 - u - v;
    const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!];
    const near = w >= u && w >= v ? a : u >= v ? b : c;
    const p = [0, 1, 2].map((k) => position[a * 3 + k]! * w + position[b * 3 + k]! * u + position[c * 3 + k]! * v) as [number, number, number];
    const n = [0, 1, 2].map((k) => normal[a * 3 + k]! * w + normal[b * 3 + k]! * u + normal[c * 3 + k]! * v) as [number, number, number];
    const long = Math.hypot(...n) || 1;
    for (const k of [0, 1, 2] as const) n[k] /= long;
    const onHead = headed(near);
    let length = lengthAt(p, onHead, near) * T;
    if (SPACE) {
      if (crowded(p, n, length * SPACE)) continue;
      const key = slot(p[0], p[1], p[2]);
      const list = taken.get(key);
      if (list) list.push(placed.length);
      else taken.set(key, [placed.length]);
      placed.push(...p, ...n, length * SPACE);
      length *= 0.92 + 0.16 * rnd();
    } else length *= 0.7 + 0.6 * rnd();

    // On the body it runs down and a little back. On the head it runs away from the nose, on the ears to their tips.
    const q = inSkull(p);
    let d: [number, number, number] = !onHead ? [p[0] * 0.3, -1, -0.28] : onEar(q) ? [q[0] * 0.4, 1, -0.2] : [q[0] * 1.1, q[1] + 0.12, q[2] - 1.9 - look.head.snout * 0.3];
    const size = Math.hypot(...d) || 1;
    d = d.map((x) => x / size) as [number, number, number];
    const into = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    d = [d[0] - n[0] * into, d[1] - n[1] * into, d[2] - n[2] * into];
    if (SPACE) {
      const flat = Math.hypot(...d) || 1;
      d = d.map((x) => x / flat) as [number, number, number];
    }
    const v0 = 0.82 + rnd() * 0.36;
    root.push(...p);
    grow.push(...n);
    flow.push(d[0] * length, d[1] * length, d[2] * length);
    for (const k of [0, 1, 2]) tint.push(Math.min(255, Math.round(color[near * 4 + k]! * Math.sqrt(v0))));
    tint.push(Math.round(255 * (0.6 + 0.4 * rnd())));
    for (let k = 0; k < 4; k++) {
      joints.push(skinIndex[near * 4 + k]!);
      shares.push(skinWeight[near * 4 + k]!);
    }
  }
  return {
    kind, strands: root.length / 3, root: new Float32Array(root), normal: new Float32Array(grow), flow: new Float32Array(flow), tint: new Uint8Array(tint),
    skinIndex: new Uint16Array(joints), skinWeight: new Float32Array(shares), unit: T, fine,
  };
}

const sat = (v: number) => Math.max(0, Math.min(1, v));
