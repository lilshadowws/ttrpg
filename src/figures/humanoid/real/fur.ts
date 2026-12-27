import { seeded } from '@/core/random';
import type { SculptData } from '../../sculpt';
import { linearRgb, TEXTURES } from '../../sculpt/field';
import { mixHex } from '../color';
import type { Frame } from '../frame';
import type { HumanoidLook } from '../types';

/**
 * Fur as strands: short hairs on every furry part, skin as well as pelts, combed along a direction map and drawn
 * together into small tufts. Each hair moves with the skin that it grows from. Runs in the worker.
 */
export interface Fur {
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

export function growFur(data: SculptData, f: Frame, look: HumanoidLook, fine: boolean): Fur | undefined {
  const { position, normal, color, surf, index, skinIndex, skinWeight, bones } = data;
  const FUR = TEXTURES.indexOf('fur');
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
  const wanted = total / (fine ? 0.0026 * T : 0.0125 * T) ** 2;
  const strands = Math.min(fine ? 70000 : 4500, Math.round(wanted));
  const out: Fur = {
    strands, root: new Float32Array(strands * 3), normal: new Float32Array(strands * 3), flow: new Float32Array(strands * 3), tint: new Uint8Array(strands * 4),
    skinIndex: new Uint16Array(strands * 4), skinWeight: new Float32Array(strands * 4), unit: T, fine,
  };
  const [sx, sy, sz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  for (let s = 0; s < strands; s++) {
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
    // On the body fur runs down and a little back. On the head it runs away from the nose.
    const [hx, hy, hz] = [(p[0] - sx) / rx, (p[1] - sy) / ry, (p[2] - sz) / rz];
    let d: [number, number, number] = onHead ? [hx * 1.1, hy + 0.12, hz - 1.6] : [p[0] * 0.3, -1, -0.28];
    const size = Math.hypot(...d) || 1;
    d = d.map((q) => q / size) as [number, number, number];
    const into = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    d = [d[0] - n[0] * into, d[1] - n[1] * into, d[2] - n[2] * into];
    // Short around the muzzle and the eyes, long at the cheeks, the neck and the chest.
    let length = 0.024;
    if (onHead) length = 0.005 + 0.011 * Math.min(1, Math.max(0, 0.75 - hz)) + 0.012 * Math.max(0, Math.abs(hx) - 0.6);
    else if (p[1] > f.chestY && p[1] < f.neckY + 0.05 * T) length = 0.032;
    else if (p[1] < f.ankle[1] || Math.abs(p[0]) > Math.abs(f.wrist[0])) length = 0.009;
    length *= T * (0.7 + 0.6 * rnd());
    const v0 = 0.82 + rnd() * 0.36;
    for (const k of [0, 1, 2] as const) {
      out.root[s * 3 + k] = p[k];
      out.normal[s * 3 + k] = n[k];
      out.flow[s * 3 + k] = d[k] * length;
      out.tint[s * 4 + k] = Math.min(255, Math.round(color[near * 4 + k]! * Math.sqrt(v0)));
    }
    out.tint[s * 4 + 3] = Math.round(255 * (0.6 + 0.4 * rnd()));
    for (let k = 0; k < 4; k++) {
      out.skinIndex[s * 4 + k] = skinIndex[near * 4 + k]!;
      out.skinWeight[s * 4 + k] = skinWeight[near * 4 + k]!;
    }
  }
  return out;
}
