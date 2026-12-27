/** Small things that many props share: boards, books, mugs, candles, stones, blades. */

import { hoop, lathe } from '../sculpt/solids';
import { cube, shade, type Kit, type Tint, type V3 } from './kit';
import type { PropMaterial } from './materials';

export const BOOKS = ['#8f2f2a', '#2c5a86', '#3a7446', '#6d4384', '#bb8427', '#3b3f4a', '#9c5328', '#2f7a78'] as const;
export const WHITE = '#ffffff';
export const DARK = '#6b6b6b';
export const WAX = '#f3e6c4';

const TAU = Math.PI * 2;

/** Boards side by side: `count` of them across x, running along z, or the other way round. */
export function boards(
  k: Kit,
  material: PropMaterial,
  [w, h, d]: V3,
  [x, y, z]: V3,
  count: number,
  o: { across?: 'x' | 'z'; color?: Tint; gap?: number; rough?: number; plain?: boolean } = {},
) {
  const { across = 'x', color = WHITE, gap = 0.008, rough = 0.004, plain = false } = o;
  const total = across === 'x' ? w : d;
  const one = total / count;
  for (let i = 0; i < count; i++) {
    const at = -total / 2 + one * (i + 0.5);
    const tone = shade(color, k.range(0.82, 1.1));
    const high = h + k.range(-rough, rough);
    const place = { color: tone, bevel: plain ? 0 : Math.min(0.01, h * 0.2) };
    if (across === 'x') k.box(material, one - gap, high, d, x + at, y, z, place);
    else k.box(material, w, high, one - gap, x, y, z + at, place);
  }
}

/** Upright boards that form a wall facing +Z. */
export function panel(k: Kit, material: PropMaterial, w: number, h: number, d: number, x: number, y: number, z: number, count: number, color: Tint = WHITE) {
  const one = w / count;
  for (let i = 0; i < count; i++)
    k.box(material, one - 0.006, h, d, x - w / 2 + one * (i + 0.5), y, z, { color: shade(color, k.range(0.82, 1.1)), bevel: 0.006 });
}

/** A straight cube without cut edges, for many small pieces. */
export function chip(k: Kit, material: PropMaterial, w: number, h: number, d: number, x: number, y: number, z: number, color: Tint, turn: number | V3 = 0) {
  k.in([x, y + h / 2, z], () => k.add(material, cube(w, h, d), color), turn);
}

/** A book lying flat, its spine towards +Z. */
export function book(k: Kit, x: number, y: number, z: number, turn: number, o: { w?: number; h?: number; d?: number; color?: Tint } = {}) {
  const { w = 0.17, h = 0.035, d = 0.12, color = k.pick(BOOKS) } = o;
  k.in([x, y, z], () => {
    chip(k, 'leather', w, h * 0.16, d, 0, 0, 0, color);
    chip(k, 'leather', w, h * 0.16, d, 0, h * 0.84, 0, color);
    chip(k, 'leather', w, h, d * 0.06, 0, 0, d / 2, color);
    chip(k, 'paint', w * 0.94, h * 0.7, d * 0.92, 0, h * 0.15, 0, '#e8dcbc');
  }, turn);
}

/** Books standing in a row along x between two ends, leaning now and then. */
export function bookRow(k: Kit, x0: number, x1: number, y: number, z: number, height: number, depth: number) {
  let x = x0;
  while (x < x1 - 0.025) {
    const w = k.range(0.022, 0.05);
    if (x + w > x1) break;
    if (k.random() < 0.07) {
      x += k.range(0.04, 0.09);
      continue;
    }
    const h = height * k.range(0.66, 0.95);
    const color = shade(k.pick(BOOKS), k.range(0.75, 1.15));
    chip(k, 'leather', w - 0.003, h, depth * k.range(0.85, 1), x + w / 2, y, z, color);
    if (k.random() < 0.55) chip(k, 'gold', w - 0.001, 0.008, depth * 0.4, x + w / 2, y + h * 0.78, z + depth * 0.32, WHITE);
    x += w;
  }
}

export function candle(k: Kit, x: number, y: number, z: number, h: number, r = 0.022, lit = true) {
  k.lathe('paint', [[0, 0], [r * 1.5, 0], [r * 1.15, h * 0.1], [r, h * 0.35], [r * 1.05, h * 0.93], [r * 0.7, h], [0, h * 0.97]], x, y, z, { color: WAX, sides: 8 });
  k.rod('paint', [x, y + h * 0.95, z], [x, y + h + 0.012, z], 0.003, 0.002, '#2a2320', 3);
  if (lit) k.flame(x, y + h + 0.004, z, 0.055);
}

export function mug(k: Kit, x: number, y: number, z: number, turn = 0, material: PropMaterial = 'wood') {
  k.in([x, y, z], () => {
    k.lathe(material, [[0, 0], [0.036, 0], [0.033, 0.08], [0.027, 0.08], [0.026, 0.06], [0, 0.06]], 0, 0, 0, { sides: 9, color: material === 'wood' ? '#e8d2b0' : WHITE });
    k.tube(material, [[0.032, 0.068, 0], [0.06, 0.06, 0], [0.058, 0.026, 0], [0.034, 0.016, 0]], [0.007, 0.007, 0.007, 0.007], DARK, { sides: 4, steps: 2 });
  }, turn);
}

export function plateWithFood(k: Kit, x: number, y: number, z: number) {
  k.lathe('steel', [[0, 0], [0.05, 0], [0.08, 0.014], [0.074, 0.016], [0.046, 0.006], [0, 0.006]], x, y, z, { sides: 12, color: '#d8d2c4' });
  const food = k.random();
  if (food < 0.35) k.ball('paint', [0.045, 0.026, 0.034], x, y + 0.026, z, { color: '#b87333', sides: 7 });
  else if (food < 0.7) k.ball('paint', [0.03, 0.022, 0.03], x + 0.01, y + 0.02, z, { color: '#a8452f', sides: 7 }).ball('paint', 0.018, x - 0.03, y + 0.022, z + 0.01, { color: '#7d9a3e', sides: 6 });
}

const GLASS = ['#7fd0a2', '#e07a7a', '#7aa8f0', '#d8a94c', '#b98af0'] as const;

/** A flask with something that shines a little in it. */
export function flask(k: Kit, x: number, y: number, z: number, s = 1, color: Tint = k.pick(GLASS)) {
  if (k.random() < 0.5) k.lathe('shine', [[0, 0], [0.03 * s, 0.004], [0.04 * s, 0.03 * s], [0.03 * s, 0.056 * s], [0.011 * s, 0.072 * s], [0.011 * s, 0.1 * s], [0, 0.1 * s]], x, y, z, { color: shade(color, 0.55), sides: 9 });
  else k.lathe('shine', [[0, 0], [0.042 * s, 0], [0.012 * s, 0.075 * s], [0.012 * s, 0.1 * s], [0, 0.1 * s]], x, y, z, { color: shade(color, 0.55), sides: 9 });
  k.post('pale', 0.012 * s, 0.013 * s, 0.02 * s, x, y + 0.1 * s, z, { sides: 6, color: '#b08a5c' });
}

export function bottle(k: Kit, x: number, y: number, z: number, h = 0.17, color: Tint = k.pick(['#2f5a3a', '#6a3d22', '#33475f', '#7a2d2d'])) {
  k.lathe('paint', [[0, 0], [h * 0.17, 0], [h * 0.18, h * 0.55], [h * 0.07, h * 0.72], [h * 0.07, h * 0.95], [0, h * 0.95]], x, y, z, { color, sides: 8 });
  k.post('pale', h * 0.05, h * 0.055, h * 0.1, x, y + h * 0.92, z, { sides: 6 });
}

/** Rows of cut stones with small joints, facing +Z and seen from all sides. */
export function masonry(k: Kit, w: number, h: number, d: number, x: number, y: number, z: number, o: { row?: number; stone?: number; color?: Tint; material?: PropMaterial } = {}) {
  const { row = 0.16, stone = 0.28, color = WHITE, material = 'stone' } = o;
  const rows = Math.max(1, Math.round(h / row));
  const high = h / rows;
  // The mortar behind, so that no gap can be seen through.
  k.box(material, w - 0.03, h - 0.01, d - 0.03, x, y, z, { color: shade(color, 0.45), bevel: 0 });
  for (let r = 0; r < rows; r++) {
    const count = Math.max(1, Math.round(w / stone));
    const wide = w / count;
    const shift = r % 2 && count > 1 ? wide / 2 : 0;
    for (let i = 0; i < count + (shift ? 1 : 0); i++) {
      const a = Math.max(-w / 2, -w / 2 + wide * i - shift);
      const b = Math.min(w / 2, -w / 2 + wide * (i + 1) - shift);
      if (b - a < 0.03) continue;
      k.box(material, b - a - 0.012, high - 0.012, d + k.range(-0.012, 0.012), x + (a + b) / 2, y + r * high, z, { color: shade(color, k.range(0.8, 1.12)), bevel: 0.014 });
    }
  }
}

/** A round wall of cut stones. */
export function roundMasonry(k: Kit, r: number, h: number, thick: number, y: number, o: { rows?: number; count?: number; color?: Tint; material?: PropMaterial } = {}) {
  const { rows = 3, count = 11, color = WHITE, material = 'stone' } = o;
  const high = h / rows;
  const wide = 2 * (r - thick * 0.1) * Math.tan(Math.PI / count);
  for (let j = 0; j < rows; j++)
    k.ring(count, r - thick / 2, () => k.box(material, wide - 0.01, high - 0.01, thick, 0, y + j * high, 0, { color: shade(color, k.range(0.8, 1.12)), bevel: 0.014 }), (j % 2) * (Math.PI / count));
}

/** Coins, each its own little disc, spread in a circle. */
export function coins(k: Kit, count: number, radius: number, y: (r: number) => number, x = 0, z = 0, size = 0.026) {
  for (let i = 0; i < count; i++) {
    const a = k.random() * TAU;
    const r = Math.sqrt(k.random()) * radius;
    k.in([x + Math.cos(a) * r, y(r), z + Math.sin(a) * r], () => k.add('gold', lathe([[0, 0], [size, 0], [size, size * 0.22], [0, size * 0.22]], 7, 0.5), k.random() < 0.2 ? '#dfe6ee' : WHITE), [k.range(-0.5, 0.5), k.random() * 3, k.range(-0.5, 0.5)]);
  }
}

/** A sword pointing up, its pommel on (x, y, z). */
export function sword(k: Kit, x: number, y: number, z: number, length: number, turn: number | V3 = 0, o: { grip?: Tint; guard?: PropMaterial } = {}) {
  const w = length * 0.032;
  const hilt = length * 0.2;
  k.in([x, y, z], () => {
    k.ball(o.guard ?? 'gold', w * 0.9, 0, w * 0.6, 0, { sides: 7 });
    k.rod('leather', [0, w, 0], [0, hilt, 0], w * 0.5, w * 0.45, o.grip ?? '#5a3220', 6);
    k.box(o.guard ?? 'gold', length * 0.2, w * 0.9, w * 1.3, 0, hilt, 0, { bevel: w * 0.25 });
    k.plate('steel', [[-w, hilt + w], [w, hilt + w], [w * 0.8, length * 0.9], [0, length], [-w * 0.8, length * 0.9]], w * 0.5, 0, 0, 0, { bevel: w * 0.18 });
  }, turn);
}

export function spear(k: Kit, x: number, y: number, z: number, length: number, turn: number | V3 = 0) {
  k.in([x, y, z], () => {
    k.rod('wood', [0, 0, 0], [0, length * 0.88, 0], 0.013, 0.012, '#d8b98c', 6);
    k.plate('steel', [[-0.012, length * 0.86], [0.012, length * 0.86], [0.034, length * 0.91], [0, length], [-0.034, length * 0.91]], 0.014, 0, 0, 0, { bevel: 0.005 });
  }, turn);
}

export function axe(k: Kit, x: number, y: number, z: number, length: number, turn: number | V3 = 0) {
  k.in([x, y, z], () => {
    k.rod('wood', [0, 0, 0], [0, length, 0], 0.013, 0.013, '#c69b66', 6);
    const s = length * 0.2;
    k.plate('steel', [[0, length * 0.8], [s * 0.7, length * 0.72], [s * 1.05, length * 0.82], [s * 1.05, length * 0.95], [s * 0.7, length * 1.03], [0, length * 0.95]], 0.022, 0, 0, 0, { bevel: 0.008 });
  }, turn);
}

/** A chain from one point to another, hanging through by `sag`. */
export function chain(k: Kit, a: V3, b: V3, sag = 0, link = 0.045, material: PropMaterial = 'iron') {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const count = Math.max(2, Math.round((far + sag * 0.8) / (link * 1.35)));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const at: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
    const flat = Math.abs(b[1] - a[1]) < far * 0.6;
    k.in(at, () => k.add(material, hoop(link * 0.55, link * 0.15, 7, 3)), [Math.PI / 2, (i % 2) * (Math.PI / 2), flat ? Math.PI / 2 : 0], [1, 1, 1.4]);
  }
}

/** A chain lying on the ground along these points, its links tipped by turns. */
export function chainOnGround(k: Kit, points: readonly V3[], link = 0.045, material: PropMaterial = 'iron') {
  let n = 0;
  for (let p = 1; p < points.length; p++) {
    const [a, b] = [points[p - 1], points[p]];
    const count = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / (link * 1.25)));
    for (let i = 0; i < count; i++) {
      const t = i / count;
      k.in([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + link * 0.3, a[2] + (b[2] - a[2]) * t], () => k.add(material, hoop(link * 0.55, link * 0.15, 7, 3)),
        [0, Math.atan2(b[0] - a[0], b[2] - a[2]), n++ % 2 ? 0.45 : -0.45], [1, 1, 1.4]);
    }
  }
}

/** Logs laid crosswise with embers under them. */
export function logs(k: Kit, x: number, y: number, z: number, length: number, r: number, count: number, lit: boolean) {
  for (let i = 0; i < count; i++) {
    const layer = Math.floor(i / 2);
    const across = layer % 2;
    const off = ((i % 2) - 0.5) * r * 3.2;
    const [dx, dz] = across ? [0, length / 2] : [length / 2, 0];
    const [ox, oz] = across ? [off, 0] : [0, off];
    const yy = y + r + layer * r * 1.7;
    k.rod('bark', [x - dx + ox, yy, z - dz + oz], [x + dx + ox, yy + k.range(-0.01, 0.01), z + dz + oz], r * k.range(0.85, 1.05), r * 0.9, lit ? '#6a5040' : '#4c4440', 7);
  }
  if (lit)
    for (let i = 0; i < 9; i++) {
      const s = r * k.range(0.5, 0.9);
      k.rock('glow', s, s, s, x + k.range(-0.4, 0.4) * length, y, z + k.range(-0.32, 0.32) * length, { color: k.pick(['#ff5a1a', '#ff7a22', '#d63a0c']), detail: 0 });
    }
}

/** Iron bands, nails and handles: a row of round heads along x. */
export function studs(k: Kit, count: number, w: number, x: number, y: number, z: number, r = 0.012, material: PropMaterial = 'iron') {
  for (let i = 0; i < count; i++) k.ball(material, [r, r, r * 0.6], x - w / 2 + (w * (i + 0.5)) / count, y, z, { sides: 5 });
}
