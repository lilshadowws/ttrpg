/** How walls look: a few versions of one cell's length of each kind, plus posts, doors and windows. */

import { flatNormals, rockShape, shade, type Kit, type Tint } from '@/figures/props/kit';
import type { PropMaterial } from '@/figures/props/materials';
import { WALLS } from '../model/catalog';
import type { OpeningKind, WallKind } from '../model/types';

/** Walls reach this far into the ground, so that no gap shows on slopes. */
const FOOT = 0.7;

/** Different looks of a plain piece. */
export const VERSIONS: Record<WallKind, number> = {
  stone: 5, brick: 4, timber: 4, wood: 4, marble: 3, sandstone: 4, cave: 7, ruin: 6,
  palisade: 4, fence: 3, hedge: 3, bars: 2, ice: 5, metal: 3, rail: 1,
};

interface Masonry {
  body: PropMaterial;
  trim: PropMaterial;
  color: Tint;
  trimColor: Tint;
}

const MASONRY: Partial<Record<WallKind, Masonry>> = {
  stone: { body: 'blocks', trim: 'stone', color: '#ffffff', trimColor: '#e9e6df' },
  brick: { body: 'bricks', trim: 'stone', color: '#ffffff', trimColor: '#d8d0c4' },
  marble: { body: 'marble', trim: 'marble', color: '#ffffff', trimColor: '#f6efe2' },
  sandstone: { body: 'sandstone', trim: 'sandstone', color: '#ffffff', trimColor: '#fff0d8' },
  ruin: { body: 'blocks', trim: 'stone', color: '#e4e4d8', trimColor: '#d2d2c4' },
  metal: { body: 'iron', trim: 'steel', color: '#c4ccd8', trimColor: '#9aa3b2' },
  ice: { body: 'ice', trim: 'ice', color: '#ffffff', trimColor: '#e6f6ff' },
  cave: { body: 'stone', trim: 'stone', color: '#b3a79c', trimColor: '#a59a90' },
};

const TIMBER = '#8a5a34';
const DARK = '#5b3a22';

const wall = (kind: WallKind) => WALLS[kind];

/** A plain length of wall from x = -0.5 to 0.5, standing on y = 0. */
export function wallSegment(k: Kit, kind: WallKind) {
  const { height: h, thick: t } = wall(kind);
  const m = MASONRY[kind];
  switch (kind) {
    case 'stone':
    case 'brick':
    case 'sandstone': {
      k.box(m!.body, 1, h + FOOT - 0.1, t, 0, -FOOT, 0, { bevel: 0, color: m!.color });
      k.box(m!.trim, 1, 0.13, t + 0.07, 0, 0, 0, { bevel: 0, color: shade(m!.trimColor, 0.82) });
      capStones(k, m!, h, t, kind === 'brick' ? 0.02 : 0.05);
      if (kind !== 'brick') {
        for (let i = 0; i < 4; i++) {
          const side = k.random() < 0.5 ? 1 : -1;
          const w = k.range(0.14, 0.3);
          k.box(m!.trim, w, k.range(0.09, 0.16), 0.05, k.range(-0.5 + w / 2, 0.5 - w / 2), k.range(0.2, h - 0.35), (side * t) / 2, {
            color: shade(m!.trimColor, k.range(0.8, 1.05)),
          });
        }
      }
      return;
    }
    case 'marble': {
      k.box('marble', 1, h + FOOT, t * 0.8, 0, -FOOT, 0, { bevel: 0 });
      k.box('marble', 1, 0.16, t + 0.08, 0, 0, 0, { bevel: 0, color: '#efe7da' });
      k.box('marble', 1, 0.07, t + 0.04, 0, 0.16, 0, { bevel: 0, color: '#d9cdb8' });
      k.box('marble', 1, 0.09, t + 0.05, 0, h - 0.18, 0, { bevel: 0, color: '#efe7da' });
      k.box('marble', 1, 0.09, t + 0.12, 0, h - 0.09, 0, { bevel: 0, color: '#fbf5ea' });
      for (const side of [1, -1]) {
        k.box('marble', 0.7, h * 0.52, 0.02, 0, 0.36, side * t * 0.4, { color: k.pick(['#e2d8c8', '#d6dcd8', '#e6d6c6']) });
      }
      return;
    }
    case 'timber': {
      k.box('plaster', 1, h - 0.1, t * 0.7, 0, 0, 0, { bevel: 0, color: k.pick(['#e6d9bc', '#ddcfae', '#e9dfca']) });
      k.box('stone', 1, FOOT + 0.2, t + 0.05, 0, -FOOT, 0, { bevel: 0, color: '#c9c3b8' });
      k.box('plank', 1, 0.12, t, 0, 0.2, 0, { bevel: 0, color: TIMBER });
      k.box('plank', 1, 0.12, t, 0, h - 0.12, 0, { bevel: 0, color: TIMBER });
      k.box('plank', 0.1, h - 0.4, t, -0.45, 0.28, 0, { bevel: 0, color: TIMBER });
      const style = Math.floor(k.random() * 4);
      if (style === 0) k.beam('plank', [-0.4, 0.32, 0], [0.5, h - 0.12, 0], 0.1, t, TIMBER);
      else if (style === 1) k.beam('plank', [0.5, 0.32, 0], [-0.4, h - 0.12, 0], 0.1, t, TIMBER);
      else if (style === 2) k.box('plank', 0.9, 0.1, t, 0.05, h * 0.52, 0, { bevel: 0, color: TIMBER });
      else {
        k.beam('plank', [-0.4, 0.32, 0], [0.05, h * 0.55, 0], 0.09, t, TIMBER);
        k.beam('plank', [0.5, 0.32, 0], [0.05, h * 0.55, 0], 0.09, t, TIMBER);
        k.box('plank', 0.09, h * 0.42, t, 0.05, h * 0.5, 0, { bevel: 0, color: TIMBER });
      }
      return;
    }
    case 'wood': {
      let x = -0.5;
      while (x < 0.499) {
        const w = Math.min(0.5 - x, k.range(0.13, 0.2));
        const rest = 0.5 - x - w < 0.08 ? 0.5 - x : w;
        k.box('wood', rest - 0.012, h + FOOT + k.range(-0.06, 0.05), t * 0.5, x + rest / 2, -FOOT, k.range(-0.01, 0.01), {
          color: shade('#c49a6c', k.range(0.75, 1.1)),
        });
        x += rest;
      }
      for (const y of [0.22, h - 0.3]) k.box('wood', 1, 0.11, t, 0, y, 0, { color: '#8f6743', bevel: 0 });
      return;
    }
    case 'cave':
      k.add('stone', rockWall(k, h, t, 0.16), '#ab9f94');
      return;
    case 'ruin': {
      // Courses of stones that end at different heights.
      const steps = 5;
      let level = k.range(0.35, 1);
      for (let i = 0; i < steps; i++) {
        const w = 1 / steps;
        level = Math.min(1, Math.max(0.18, level + k.range(-0.35, 0.35)));
        const top = h * level * 1.15;
        k.box('blocks', w, top + FOOT, t * k.range(0.85, 1.05), -0.5 + (i + 0.5) * w, -FOOT, k.range(-0.015, 0.015), { bevel: 0, color: '#dedccd' });
        k.box('stone', w * k.range(0.7, 0.98), k.range(0.05, 0.12), t * 0.9, -0.5 + (i + 0.5) * w, top - 0.03, 0, {
          color: shade('#cfcdbf', k.range(0.8, 1.05)),
          ry: k.range(-0.2, 0.2),
        });
      }
      for (let i = 0; i < 4; i++) {
        const s = k.range(0.07, 0.17);
        k.rock('stone', s * 1.4, s, s * 1.2, k.range(-0.45, 0.45), -0.02, (k.random() < 0.5 ? 1 : -1) * k.range(t * 0.6, t * 1.5), { color: '#c4c1b4', detail: 1 });
      }
      if (k.random() < 0.6) k.leaves('leaf', [k.range(-0.3, 0.3), h * 0.4, t * 0.5], [0.2, 0.22, 0.05], 26, 0.1, ['#55702f', '#6f8a3a', '#445c28']);
      return;
    }
    case 'palisade': {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const r = k.range(0.09, 0.108);
        const x = -0.5 + (i + 0.5) / count;
        const top = h + k.range(-0.12, 0.1);
        k.lathe('bark', [[r, -FOOT], [r * 0.96, top - 0.2], [r * 0.6, top - 0.08], [0.004, top]], x, 0, k.range(-0.015, 0.015), {
          sides: 7,
          color: shade('#c9a67e', k.range(0.8, 1.1)),
          rx: k.range(-0.02, 0.02),
        });
      }
      for (const y of [h * 0.3, h * 0.7]) k.rod('bark', [-0.5, y, 0.1], [0.5, y + k.range(-0.02, 0.02), 0.1], 0.035, 0.035, '#a98661');
      return;
    }
    case 'fence': {
      const wobble = k.range(-0.03, 0.03);
      k.box('wood', 0.09, h + FOOT, 0.09, 0, -FOOT, 0, { color: '#a77f58', rz: wobble });
      k.beam('wood', [-0.52, h * 0.42, 0.04], [0.52, h * 0.42 + wobble, 0.04], 0.09, 0.035, '#bd9468');
      k.beam('wood', [-0.52, h * 0.82 - wobble, 0.04], [0.52, h * 0.82, 0.04], 0.09, 0.035, '#c39c72');
      return;
    }
    case 'hedge': {
      k.box('moss', 1, h * 0.9 + 0.2, t * 0.66, 0, -0.2, 0, { bevel: 0, color: '#4c6b30' });
      const greens = ['#4f7a30', '#3f6828', '#638f3a'];
      for (const x of [-0.34, 0, 0.34]) {
        k.leaves('leaf', [x, h * 0.32, 0], [0.24, h * 0.36, t * 0.62], 70, 0.12, greens, { fill: 0.2 });
        k.leaves('leaf', [x, h * 0.76, 0], [0.24, h * 0.3, t * 0.6], 70, 0.12, greens, { fill: 0.2 });
      }
      return;
    }
    case 'bars': {
      k.box('stone', 1, FOOT + 0.06, 0.2, 0, -FOOT, 0, { bevel: 0, color: '#bdb8ae' });
      for (let i = 0; i < 6; i++) k.rod('iron', [-0.5 + (i + 0.5) / 6, 0, 0], [-0.5 + (i + 0.5) / 6, h, 0], 0.022, 0.022, '#8d95a2', 6);
      for (const y of [0.3, h - 0.18]) k.box('iron', 1, 0.05, 0.035, 0, y, 0, { bevel: 0, color: '#7d8592' });
      if (k.random() < 0.5) k.box('iron', 1, 0.05, 0.035, 0, h * 0.55, 0, { bevel: 0, color: '#7d8592' });
      return;
    }
    case 'ice': {
      k.add('ice', rockWall(k, h * 0.86, t * 0.8, 0.09), '#e8f7ff');
      for (let i = 0; i < 5; i++) {
        const x = k.range(-0.42, 0.42);
        const top = k.range(h * 0.8, h * 1.08);
        k.spike('ice', [x, h * 0.2, k.range(-0.05, 0.05)], [x + k.range(-0.08, 0.08), top, k.range(-0.09, 0.09)], k.range(0.07, 0.13), '#dff3ff', 5);
      }
      return;
    }
    case 'metal': {
      k.box('iron', 1, h + FOOT, t * 0.55, 0, -FOOT, 0, { bevel: 0, color: '#aeb7c6' });
      for (const y of [0, h * 0.48, h - 0.12]) k.box('steel', 1, 0.12, t, 0, y, 0, { bevel: 0, color: '#8a93a3' });
      k.box('steel', 0.1, h, t, -0.45, 0, 0, { bevel: 0, color: '#8a93a3' });
      for (const y of [0.3, h * 0.42, h * 0.66, h - 0.22])
        for (const side of [1, -1]) k.ball('steel', 0.025, -0.3, y, side * t * 0.29, { sides: 6, color: '#c4ccd8' }).ball('steel', 0.025, 0.32, y, side * t * 0.29, { sides: 6, color: '#c4ccd8' });
      if (k.random() < 0.5) k.box('shine', 0.5, 0.035, t * 0.6, 0.05, h * 0.78, 0, { bevel: 0, color: '#4fd8ff' });
      return;
    }
    case 'rail': {
      for (let i = 0; i < 4; i++) {
        k.lathe('wood', [[0.028, 0], [0.036, 0.05], [0.018, 0.14], [0.034, 0.26], [0.02, h - 0.06]], -0.5 + (i + 0.5) / 4, 0, 0, { sides: 7, color: '#b98a5e' });
      }
      k.box('wood', 1, 0.055, 0.11, 0, h - 0.055, 0, { color: '#8f6239' });
      k.box('wood', 1, 0.04 + 0.2, 0.07, 0, -0.2, 0, { bevel: 0, color: '#8f6239' });
      return;
    }
  }
}

function capStones(k: Kit, m: Masonry, h: number, t: number, wild: number) {
  let x = -0.5;
  while (x < 0.499) {
    const w = k.range(0.2, 0.34);
    const length = 0.5 - x - w < 0.12 ? 0.5 - x : w;
    k.box(m.trim, length - 0.008, 0.13 + k.random() * wild, t + 0.06, x + length / 2, h - 0.13, 0, {
      color: shade(m.trimColor, k.range(0.86, 1.06)),
      bevel: 0.014,
    });
    x += length;
  }
}

/** A closed, uneven slab of rock. */
function rockWall(k: Kit, h: number, t: number, wild: number) {
  const along = 7;
  const seed = k.random() * 100;
  const wave = (a: number, b: number) => Math.sin(a * 5.1 + seed) * 0.5 + Math.sin(b * 7.3 + a * 3.7 + seed * 2.1) * 0.35 + Math.sin(a * 13.7 - b * 11.1 + seed * 0.7) * 0.2;
  // Around the section: up the front, over the top and down the back.
  const section: [number, number][] = [
    [0.62, -FOOT],
    [0.66, 0.02],
    [0.56, h * 0.3],
    [0.52, h * 0.62],
    [0.4, h * 0.9],
    [0, h],
    [-0.4, h * 0.9],
    [-0.52, h * 0.62],
    [-0.56, h * 0.3],
    [-0.66, 0.02],
    [-0.62, -FOOT],
  ];
  const position: number[] = [];
  const index: number[] = [];
  const n = section.length;
  for (let i = 0; i <= along; i++) {
    const x = -0.5 + i / along;
    // Both ends are the same for every version, so that neighbours meet.
    const free = Math.sin((i / along) * Math.PI);
    section.forEach(([z, y], j) => {
      const w = wave(x * 2, j * 0.8) * wild * free;
      const v = wave(x * 2 + 9, j * 0.6 + 4) * wild * free;
      position.push(x, y + (y > 0 ? v * 0.9 : 0), z * t + Math.sign(z || 0) * w + (z === 0 ? w * 0.6 : 0));
    });
  }
  for (let i = 0; i < along; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      const b = a + n;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  return flatNormals(position, index);
}

/** What stands where walls meet or end. */
export function wallPost(k: Kit, kind: WallKind) {
  const { height: h, thick: t } = wall(kind);
  const m = MASONRY[kind];
  switch (kind) {
    case 'cave':
    case 'ice': {
      const raw = rockShape(k.random() * 500, 0.3, 2);
      const position = raw.position.map((v, i) => (i % 3 === 1 ? v * (h * 0.62) + h * 0.42 : v * t * 0.86));
      k.add(kind === 'ice' ? 'ice' : 'stone', flatNormals(position, raw.index), kind === 'ice' ? '#e4f5ff' : '#a89c91');
      return;
    }
    case 'ruin': {
      const top = h * k.range(0.5, 1.25);
      k.box('blocks', t + 0.1, top + FOOT, t + 0.1, 0, -FOOT, 0, { color: '#d8d6c8' });
      k.rock('stone', t + 0.14, 0.2, t + 0.1, 0, top - 0.04, 0, { color: '#cbc9bb', detail: 1 });
      return;
    }
    case 'timber':
      k.box('plank', t + 0.05, h + 0.04, t + 0.05, 0, 0, 0, { color: TIMBER });
      k.box('stone', t + 0.12, FOOT + 0.22, t + 0.12, 0, -FOOT, 0, { color: '#c2bcb0' });
      return;
    case 'wood':
      k.box('wood', t + 0.02, h + FOOT + 0.06, t + 0.02, 0, -FOOT, 0, { color: '#8f6743' });
      return;
    case 'palisade':
      k.lathe('bark', [[0.13, -FOOT], [0.125, h + 0.02], [0.08, h + 0.16], [0.004, h + 0.26]], 0, 0, 0, { sides: 8, color: '#b28e66' });
      return;
    case 'fence':
      k.box('wood', 0.11, h + FOOT + 0.04, 0.11, 0, -FOOT, 0, { color: '#97714c' });
      return;
    case 'hedge':
      k.box('moss', t * 0.7, h * 0.9 + 0.2, t * 0.7, 0, -0.2, 0, { bevel: 0, color: '#4c6b30' });
      k.leaves('leaf', [0, h * 0.5, 0], [t * 0.68, h * 0.56, t * 0.68], 90, 0.12, ['#4f7a30', '#3f6828', '#638f3a'], { fill: 0.2 });
      return;
    case 'bars':
      k.post('iron', 0.045, 0.04, h + 0.06, 0, 0, 0, { sides: 8, color: '#717a88' }).ball('iron', 0.07, 0, h + 0.1, 0, { color: '#8d95a2' });
      k.box('stone', 0.26, FOOT + 0.1, 0.26, 0, -FOOT, 0, { color: '#b3aea4' });
      return;
    case 'rail':
      k.box('wood', 0.12, h + 0.08 + 0.2, 0.12, 0, -0.2, 0, { color: '#83592f' }).box('wood', 0.17, 0.04, 0.17, 0, h + 0.08, 0, { color: '#9c6d40' });
      return;
    case 'marble':
      k.box('marble', t + 0.16, 0.2 + FOOT, t + 0.16, 0, -FOOT, 0, { color: '#efe7da' });
      k.lathe('marble', [[t * 0.62, 0.2], [t * 0.52, 0.26], [t * 0.46, h - 0.26], [t * 0.62, h - 0.14]], 0, 0, 0, { sides: 14 });
      k.box('marble', t + 0.18, 0.15, t + 0.18, 0, h - 0.14, 0, { color: '#fbf5ea' });
      return;
    default:
      k.box(m!.body, t + 0.08, h + FOOT, t + 0.08, 0, -FOOT, 0, { bevel: 0.01, color: m!.color });
      k.box(m!.trim, t + 0.17, 0.17, t + 0.17, 0, 0, 0, { color: shade(m!.trimColor, 0.86), taper: 0.94 });
      k.box(m!.trim, t + 0.15, 0.12, t + 0.15, 0, h - 0.05, 0, { color: m!.trimColor });
      k.box(m!.trim, t + 0.06, 0.07, t + 0.06, 0, h + 0.07, 0, { color: shade(m!.trimColor, 0.95), taper: 0.7 });
  }
}

/** Walls that end below a person's head get a low gate instead of a door. */
export const isLow = (kind: WallKind) => wall(kind).height < 1.2;

export interface LeafModel {
  /** Where the hinge is. */
  hinge: number;
  /** Which way it turns when it opens. */
  turn: 1 | -1;
}

/** The leaves of each opening. A curtain and a portcullis have one that slides. */
export const LEAVES: Record<OpeningKind, readonly LeafModel[]> = {
  door: [{ hinge: -0.33, turn: 1 }],
  gate: [
    { hinge: -0.44, turn: 1 },
    { hinge: 0.44, turn: -1 },
  ],
  portcullis: [{ hinge: 0, turn: 1 }],
  arch: [],
  window: [],
  curtain: [{ hinge: -0.42, turn: 1 }],
};

/** The sizes of the hole: half its width, and its height at the sides and in the middle. */
function hole(kind: WallKind, opening: OpeningKind): { half: number; side: number; top: number } {
  const h = wall(kind).height;
  const tall = Math.min(1.42, h - 0.22);
  if (opening === 'door') return { half: 0.33, side: tall - 0.02, top: tall - 0.02 };
  if (opening === 'gate') return { half: 0.44, side: tall - 0.2, top: tall };
  if (opening === 'portcullis') return { half: 0.4, side: tall - 0.12, top: tall };
  if (opening === 'arch') return { half: 0.38, side: tall - 0.36, top: tall + 0.02 };
  if (opening === 'curtain') return { half: 0.42, side: tall, top: tall };
  return { half: 0.24, side: Math.min(1.2, h - 0.3), top: Math.min(1.34, h - 0.16) };
}

function archOutline(half: number, foot: number, side: number, top: number): [number, number][] {
  const points: [number, number][] = [[-half, foot], [half, foot], [half, side]];
  if (top > side + 0.01) {
    for (let i = 1; i < 10; i++) {
      const a = (i / 10) * Math.PI;
      points.push([Math.cos(a) * half, side + Math.sin(a) * (top - side)]);
    }
  }
  points.push([-half, side]);
  return points;
}

/** The part of an opening that stays where it is. */
export function wallOpening(k: Kit, kind: WallKind, opening: OpeningKind) {
  const { height: h, thick: t } = wall(kind);
  if (isLow(kind)) {
    // A gap in a fence or hedge with a post on each side.
    const stony = kind === 'ruin' || kind === 'hedge';
    if (opening === 'window') return wallSegment(k, kind);
    for (const x of [-0.45, 0.45])
      k.box(stony ? 'stone' : 'wood', 0.11, h + 0.14 + FOOT, 0.13, x, -FOOT, 0, { color: stony ? '#c4bfb3' : '#97714c' });
    return;
  }
  const size = hole(kind, opening);
  if (kind === 'bars') {
    for (const x of [-size.half - 0.03, size.half + 0.03]) k.box('iron', 0.05, h, 0.06, x, 0, 0, { color: '#717a88' });
    k.box('iron', 1, 0.05, 0.06, 0, h - 0.18, 0, { color: '#717a88' }).box('iron', size.half * 2, 0.05, 0.05, 0, size.side, 0, { color: '#717a88' });
    k.box('stone', 1, FOOT + 0.04, 0.2, 0, -FOOT, 0, { bevel: 0, color: '#bdb8ae' });
    return;
  }
  const wooden = kind === 'timber' || kind === 'wood' || kind === 'palisade';
  const m: Masonry =
    MASONRY[kind] ??
    ({
      body: kind === 'timber' ? 'plaster' : kind === 'hedge' ? 'moss' : 'wood',
      trim: kind === 'hedge' ? 'stone' : 'wood',
      color: kind === 'timber' ? '#e3d6ba' : kind === 'hedge' ? '#567a34' : '#b98d61',
      trimColor: kind === 'hedge' ? '#cfcabd' : TIMBER,
    } satisfies Masonry);
  const window = opening === 'window';
  const sill = 0.55;
  const outline: [number, number][] = [[-0.5, -FOOT], [0.5, -FOOT], [0.5, h - 0.1], [-0.5, h - 0.1]];
  const gap = archOutline(size.half, window ? sill : 0, size.side, size.top);
  const body = kind === 'marble' ? t * 0.8 : kind === 'timber' ? t * 0.7 : kind === 'cave' ? t * 1.15 : t;
  k.plate(m.body, outline, body, 0, 0, 0, { color: m.color, holes: [gap] });

  // Foot and top follow the wall beside it.
  const beside = 0.5 - size.half - 0.05;
  if (kind !== 'hedge' && !window) for (const s of [-1, 1]) k.box(m.trim, beside, 0.13, t + 0.07, s * (0.5 - beside / 2), 0, 0, { bevel: 0, color: shade(m.trimColor, 0.82) });
  if (window) k.box(m.trim, 1, 0.13, t + 0.07, 0, 0, 0, { bevel: 0, color: shade(m.trimColor, 0.82) });
  if (kind === 'timber' || kind === 'wood') k.box('plank', 1, 0.12, t, 0, h - 0.12, 0, { bevel: 0, color: TIMBER });
  else if (kind === 'cave') for (const x of [-0.32, 0, 0.32]) k.rock('stone', 0.44, 0.3, t * 1.5, x, h - 0.24, 0, { color: '#ab9f94', detail: 1 });
  else if (kind === 'hedge') k.leaves('leaf', [0, h * 0.95, 0], [0.5, 0.16, t * 0.62], 90, 0.12, ['#4f7a30', '#3f6828', '#638f3a']);
  else capStones(k, m, h, t, 0.02);

  // The surround of the hole.
  const rim = t + 0.06;
  if (wooden) {
    for (const s of [-1, 1]) k.box('wood', 0.09, size.top - (window ? sill : 0) + 0.04, rim, s * (size.half + 0.035), window ? sill : 0, 0, { color: DARK });
    k.box('wood', size.half * 2 + 0.2, 0.1, rim + 0.02, 0, size.top, 0, { color: DARK });
  } else {
    const stones = size.top > size.side + 0.01 ? 9 : 0;
    const foot = window ? sill : 0.13;
    for (const s of [-1, 1]) {
      const rows = Math.max(2, Math.round((size.side - foot) / 0.22));
      for (let i = 0; i < rows; i++) {
        const w = i % 2 ? 0.1 : 0.14;
        k.box(m.trim, w, (size.side - foot) / rows - 0.008, rim, s * (size.half + w / 2 - 0.005), foot + ((size.side - foot) / rows) * i, 0, {
          color: shade(m.trimColor, k.range(0.86, 1.05)),
          bevel: 0.01,
        });
      }
    }
    if (stones) {
      for (let i = 0; i < stones; i++) {
        const a = ((i + 0.5) / stones) * Math.PI;
        const rise = size.top - size.side;
        const long = i === (stones - 1) / 2 ? 0.17 : 0.13;
        k.box(m.trim, long, ((Math.PI * size.half) / stones) * 0.98, rim + (long > 0.15 ? 0.03 : 0), Math.cos(a) * (size.half + long / 2 - 0.01), size.side + Math.sin(a) * (rise + long / 2 - 0.01), 0, {
          mid: true,
          rz: Math.atan2(Math.sin(a) * size.half, Math.cos(a) * rise || 1e-6),
          color: shade(m.trimColor, k.range(0.88, 1.06)),
          bevel: 0.01,
        });
      }
    } else k.box(m.trim, size.half * 2 + 0.26, 0.15, rim + 0.02, 0, size.top, 0, { color: m.trimColor });
  }

  if (window) {
    k.box(m.trim, size.half * 2 + 0.2, 0.07, t + 0.16, 0, sill - 0.06, 0, { color: shade(m.trimColor, 1.05) });
    k.plate('glass', archOutline(size.half, sill, size.side, size.top), 0.012, 0, 0, 0, { color: '#ffe2a6' });
    k.box('iron', 0.022, size.top - sill, 0.03, 0, sill, 0, { bevel: 0, color: '#4b4f57' });
    for (const y of [0.33, 0.66]) k.box('iron', size.half * 2, 0.022, 0.03, 0, sill + (size.top - sill) * y, 0, { bevel: 0, color: '#4b4f57' });
  }
  if (opening === 'curtain') {
    k.rod('bronze', [-0.47, size.top - 0.03, 0.1], [0.47, size.top - 0.03, 0.1], 0.018);
    for (const s of [-1, 1]) k.ball('bronze', 0.034, s * 0.47, size.top - 0.03, 0.1);
  }
}

/** The part of an opening that moves. The hinge is at the origin. */
export function wallLeaf(k: Kit, kind: WallKind, opening: OpeningKind, which: number) {
  const { height: h, thick: t } = wall(kind);
  const metal = kind === 'metal' || kind === 'bars';
  if (isLow(kind)) {
    const w = opening === 'gate' ? 0.42 : 0.8;
    const dir = which ? -1 : 1;
    const top = Math.min(0.75, h);
    for (const y of [0.12, top * 0.55, top - 0.08]) k.box('wood', w, 0.07, 0.04, (dir * w) / 2, y, 0, { color: '#b98f63' });
    for (const x of [0.03, w - 0.03]) k.box('wood', 0.06, top - 0.04, 0.05, dir * x, 0.06, 0, { color: '#a77c51' });
    k.beam('wood', [dir * 0.05, 0.14, 0.02], [dir * (w - 0.05), top - 0.06, 0.02], 0.05, 0.03, '#a77c51');
    return;
  }
  const size = hole(kind, opening);
  const planks: Tint = kind === 'marble' ? '#8a5f3a' : kind === 'cave' ? '#7d6a55' : '#a8754a';
  const iron: Tint = '#7c8492';
  if (opening === 'portcullis') {
    const w = size.half * 2 - 0.02;
    for (let i = 0; i < 5; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / 5;
      k.rod('iron', [x, 0.09, 0], [x, size.top, 0], 0.024, 0.024, iron, 6).spike('iron', [x, 0.1, 0], [x, 0, 0], 0.028, iron, 6);
    }
    for (let i = 0; i < 5; i++) k.box('iron', w, 0.045, 0.035, 0, 0.16 + (i * (size.top - 0.24)) / 4, 0, { bevel: 0, color: '#6c7482' });
    return;
  }
  if (opening === 'curtain') {
    const w = 0.84;
    const color = k.pick(['#8a2f3a', '#3b4f86', '#4c6b43', '#7a4a86']);
    k.cloth('velvet', (u, v) => [w * u, size.top - 0.05 - v * (size.top - 0.09), 0.1 + Math.sin(u * 26) * 0.03 * (0.5 + v * 0.6)], 26, 4, 0.012, color);
    for (let i = 0; i < 7; i++) k.hoop('bronze', 0.028, 0.006, 0.02 + (i / 6) * (w - 0.04), size.top - 0.03, 0.1, { rz: Math.PI / 2, sides: 10 });
    return;
  }
  const pair = opening === 'gate';
  const w = pair ? 0.435 : 0.65;
  const dir = which ? -1 : 1;
  const top = (x: number) => {
    // The upper edge follows the arch.
    if (size.top <= size.side + 0.01) return size.top - 0.015;
    const across = pair ? 1 - x / w : x / w;
    const a = Math.min(1, Math.abs(pair ? across : across * 2 - 1));
    return size.side + (size.top - size.side) * Math.sqrt(Math.max(0, 1 - a * a)) - 0.015;
  };
  const count = pair ? 3 : 4;
  const thick = Math.min(0.075, t * 0.4);
  for (let i = 0; i < count; i++) {
    const x0 = (w * i) / count;
    const x1 = (w * (i + 1)) / count - 0.007;
    const outline: [number, number][] = [
      [dir * x0, 0.01],
      [dir * x1, 0.01],
      [dir * x1, top(x1)],
      [dir * (x0 + x1) * 0.5, top((x0 + x1) / 2)],
      [dir * x0, top(x0)],
    ];
    k.plate(metal ? 'iron' : kind === 'ice' ? 'ice' : 'wood', dir > 0 ? outline : outline.reverse(), thick, 0, 0, 0, {
      color: metal ? '#a4adbb' : kind === 'ice' ? '#dff3ff' : shade(planks, k.range(0.82, 1.08)),
    });
  }
  for (const y of [0.22, size.side - 0.24]) {
    k.box('iron', w * 0.94, 0.07, thick + 0.026, (dir * w * 0.94) / 2, y, 0, { bevel: 0.006, color: iron });
    for (const x of [0.2, 0.5, 0.8]) for (const s of [-1, 1]) k.ball('iron', 0.016, dir * w * x, y + 0.035, s * (thick / 2 + 0.014), { sides: 6, color: '#9aa2b0' });
    k.rod('iron', [0, y - 0.02, 0], [0, y + 0.09, 0], 0.024, 0.024, '#5d6471', 6);
  }
  for (const s of [-1, 1]) {
    k.box('iron', 0.05, 0.1, 0.012, dir * (w - 0.075), size.side * 0.46, s * (thick / 2 + 0.006), { color: iron });
    k.hoop('iron', 0.042, 0.009, dir * (w - 0.075), size.side * 0.46 + 0.01, s * (thick / 2 + 0.022), { rx: Math.PI / 2, sides: 12, color: '#aeb6c4' });
  }
}

/** Height of the hole, which is how far a portcullis rises. */
export const holeTop = (kind: WallKind, opening: OpeningKind) => hole(kind, opening).top;
