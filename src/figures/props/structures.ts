/** Buildings, bridges and engines of war. */

import { lathe } from '../sculpt/solids';
import { boards, chip, DARK, masonry, roundMasonry, WHITE } from './bits';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';
import { wheel } from './town';

const TAU = Math.PI * 2;
const PLASTER = '#efe4cc';
const BEAM = '#8c7a6c';
const PALE = '#e6e0d5';

/** A sloping roof side covered with rows of tiles. The ridge runs along x at height `top`; `s` picks front or back. */
function shingles(k: Kit, w: number, run: number, rise: number, top: number, s: number, o: { color: Tint; dye?: string; size?: number; material?: 'wood' | 'paint' } = { color: WHITE }) {
  const { color, dye, size = 0.16, material = 'wood' } = o;
  const slope = Math.hypot(run, rise);
  const rows = Math.round(slope / (size * 0.9));
  const count = Math.round(w / size);
  const wide = w / count;
  const long = (slope / rows) * 1.35;
  const draw = () =>
    k.in([0, top, 0], () => {
      k.box(material, w, 0.03, slope, 0, -0.03, slope / 2, { color: shade(color, 0.45), bevel: 0 });
      for (let r = 0; r < rows; r++)
        for (let i = 0; i < count + (r % 2); i++) {
          const x = Math.max(-w / 2 + wide * 0.25, Math.min(w / 2 - wide * 0.25, -w / 2 + wide * (i + (r % 2 ? 0 : 0.5))));
          const edge = r % 2 && (i === 0 || i === count);
          k.in([x, 0.018, (r + 0.5) * (slope / rows)], () => chip(k, material, (edge ? wide / 2 : wide) - 0.008, 0.022, long, 0, 0, 0, shade(color, k.range(0.72, 1.12))), [0.07, 0, 0]);
        }
    }, s > 0 ? [Math.atan2(rise, run), 0, 0] : [Math.atan2(rise, run), Math.PI, 0]);
  if (dye) k.dye(dye, draw);
  else draw();
}

/** A door with boards, bands and a ring, standing on (x, y, z) and facing +Z. */
function door(k: Kit, x: number, y: number, z: number, w: number, h: number, round = false) {
  k.in([x, y, z], () => {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const at = -w / 2 + (w * (i + 0.5)) / n;
      const high = round ? h - w / 2 + Math.sqrt(Math.max(0, (w / 2) ** 2 - at ** 2)) * 0.96 : h;
      k.box('wood', w / n - 0.006, high, 0.03, at, 0, 0, { color: shade('#b08a68', k.range(0.8, 1.05)), bevel: 0.004 });
    }
    for (const t of [0.18, 0.62]) k.box('iron', w * 0.92, 0.03, 0.012, 0, h * t, 0.018, { bevel: 0 });
    k.hoop('iron', 0.026, 0.006, w * 0.33, h * 0.44, 0.03, { rx: Math.PI / 2, sides: 9 });
  });
}

/** A lit window with a cross of bars and shutters. */
function windowPane(k: Kit, x: number, y: number, z: number, w: number, h: number, turn = 0, shutters = true) {
  k.in([x, y, z], () => {
    k.box('shine', w, h, 0.012, 0, 0, 0, { color: '#ffc873', bevel: 0 });
    for (const s of [-1, 1]) {
      k.box('wood', 0.03, h + 0.05, 0.04, s * (w / 2 + 0.01), -0.025, 0.004, { color: BEAM, bevel: 0 });
      k.box('wood', w + 0.05, 0.03, 0.04, 0, s > 0 ? h : -0.03, 0.004, { color: BEAM, bevel: 0 });
      if (shutters) k.dye('#4f7a5a', () => k.box('wood', w * 0.52, h + 0.03, 0.016, s * (w * 0.79 + 0.02), -0.015, 0.012, { color: [1.3, 1.3, 1.3], bevel: 0 }));
    }
    k.box('wood', 0.014, h, 0.022, 0, 0, 0.004, { color: BEAM, bevel: 0 }).box('wood', w, 0.014, 0.022, 0, h * 0.5, 0.004, { color: BEAM, bevel: 0 });
  }, turn);
}

function chimney(k: Kit, x: number, y: number, z: number, h: number) {
  masonry(k, 0.26, h, 0.26, x, y, z, { row: 0.11, stone: 0.15 });
  k.box('stone', 0.32, 0.05, 0.32, x, y + h, z, { color: '#a39c94' });
  k.box('paint', 0.16, 0.01, 0.16, x, y + h + 0.045, z, { color: '#141110', bevel: 0 });
}

/** The triangle under a roof, facing sideways. */
function gable(k: Kit, x: number, y: number, d: number, rise: number, material: 'plaster' | 'wood' | 'stone', color: Tint) {
  k.plate(material, [[-d / 2, 0], [d / 2, 0], [0, rise]], 0.06, x, y, 0, { ry: Math.PI / 2, color });
}

function house(k: Kit) {
  const [w, d] = [2.5, 1.9];
  const base = 0.34;
  const [wall, rise] = [1.45, 1.15];
  masonry(k, w + 0.06, base, d + 0.06, 0, 0, 0, { row: 0.17, stone: 0.3 });
  k.box('plaster', w, wall - base + 0.02, d, 0, base - 0.01, 0, { color: PLASTER, bevel: 0 });
  // Timber frame on every side.
  const frame = (len: number, z: number, turn: number, posts: number[]) =>
    k.in([0, 0, 0], () => {
      for (const x of [-len / 2 + 0.04, ...posts, len / 2 - 0.04]) k.box('wood', 0.085, wall - base, 0.05, x, base, z, { color: BEAM, bevel: 0.008 });
      for (const y of [base, base + (wall - base) * 0.52, wall - 0.07]) k.box('wood', len, 0.075, 0.045, 0, y, z, { color: BEAM, bevel: 0.008 });
    }, turn);
  frame(w, d / 2, 0, [-0.42, 0.42]);
  frame(w, d / 2, Math.PI, [-0.42, 0.42]);
  frame(d, w / 2, Math.PI / 2, [0]);
  frame(d, w / 2, -Math.PI / 2, [0]);
  const half = base + (wall - base) * 0.52;
  for (const s of [-1, 1]) {
    k.beam('wood', [s * (w / 2 - 0.1), base + 0.06, d / 2 + 0.005], [s * 0.5, half, d / 2 + 0.005], 0.055, 0.04, BEAM);
    k.beam('wood', [s * (w / 2 - 0.1), half + 0.06, -d / 2 - 0.005], [s * 0.5, wall - 0.05, -d / 2 - 0.005], 0.055, 0.04, BEAM);
    gable(k, s * (w / 2 - 0.03), wall, d, rise - 0.02, 'plaster', PLASTER);
    k.box('wood', 0.05, rise - 0.12, 0.08, s * (w / 2 + 0.005), wall, 0, { color: BEAM, bevel: 0.008 });
    for (const z of [-1, 1]) k.beam('wood', [s * (w / 2 + 0.005), wall + 0.04, z * (d / 2 - 0.25)], [s * (w / 2 + 0.005), wall + rise * 0.55, 0], 0.06, 0.045, BEAM);
    windowPane(k, s * (w / 2 + 0.01), wall + 0.12, 0.3, 0.2, 0.24, (s * Math.PI) / 2, false);
    windowPane(k, s * (w / 2 + 0.01), base + 0.2, 0.45, 0.28, 0.3, (s * Math.PI) / 2);
    windowPane(k, s * 0.82, half + 0.12, d / 2 + 0.01, 0.3, 0.32);
    windowPane(k, s * 0.82, half + 0.12, -d / 2 - 0.01, 0.3, 0.32, Math.PI);
  }
  door(k, 0, 0.02, d / 2 + 0.05, 0.56, 1.0);
  for (const s of [-1, 1]) k.box('wood', 0.08, 1.06, 0.1, s * 0.33, 0, d / 2 + 0.05, { color: BEAM });
  k.box('wood', 0.78, 0.09, 0.12, 0, 1.02, d / 2 + 0.05, { color: BEAM });
  k.box('stone', 0.7, 0.07, 0.24, 0, 0, d / 2 + 0.17, { color: PALE });
  for (const s of [-1, 1]) shingles(k, w + 0.34, d / 2 + 0.2, rise * ((d / 2 + 0.2) / (d / 2)), wall + rise + 0.05, s, { color: WHITE, dye: '#a3553c', size: 0.22, material: 'paint' });
  k.dye('#a3553c', () => k.rod('paint', [-w / 2 - 0.18, wall + rise + 0.05, 0], [w / 2 + 0.18, wall + rise + 0.05, 0], 0.055, 0.055, '#cccccc', 8));
  for (const s of [-1, 1]) for (const z of [-1, 1]) k.beam('wood', [s * (w / 2 + 0.17), wall + rise + 0.03, 0], [s * (w / 2 + 0.17), wall - 0.22, z * (d / 2 + 0.2)], 0.07, 0.04, BEAM);
  chimney(k, 0.72, wall + 0.45, -0.42, 1.2);
  // A bench of flowers under a window.
  k.box('wood', 0.42, 0.09, 0.12, -0.82, half - 0.02, d / 2 + 0.09, { color: DARK });
  k.leaves('leaf', [-0.82, half + 0.09, d / 2 + 0.09], [0.2, 0.05, 0.07], 40, 0.07, ['#5f8f3e', '#d8455a', '#f0c04a', '#6d9c48']);
}

function thatchRoof(k: Kit, w: number, d: number, eaves: number, ridge: number, over: number, color: Tint) {
  // Thick straw that rounds over the ridge and droops at the edge.
  const at = (u: number, v: number, lift: number): V3 => {
    const t = Math.abs(v - 0.5) * 2;
    const z = Math.sign(v - 0.5) * (d / 2 + over) * t;
    const x = (u - 0.5) * (w + over * 2);
    const end = Math.abs(u - 0.5) * 2;
    const drop = (ridge - eaves + 0.1) * t ** 1.12;
    return [x, ridge - drop - (end > 0.86 ? (end - 0.86) ** 2 * 5 : 0) + lift + Math.sin(u * 40) * 0.008 * t, z];
  };
  k.cloth('thatch', (u, v) => at(u, v, 0.1), 16, 18, 0.16, color);
  for (let i = 0; i < 14; i++) k.beam('wood', at((i + 0.5) / 14, 0.42 + (i % 2) * 0.16, 0.13), at((i + 1.5) / 14 > 1 ? 1 : (i + 1.5) / 14, 0.58 - (i % 2) * 0.16, 0.13), 0.018, 0.018, '#c9a57c');
  k.cloth('thatch', (u, v) => [(u - 0.5) * (w + over * 2 + 0.04), ridge + 0.17 - Math.abs(v - 0.5) * 0.25, (v - 0.5) * 0.36], 12, 4, 0.05, shade(color, 0.82));
}

function cottage(k: Kit) {
  const [w, d, wall] = [1.95, 1.55, 0.98];
  masonry(k, w, 0.24, d, 0, 0, 0, { row: 0.12, stone: 0.24 });
  k.box('plaster', w - 0.05, wall - 0.2, d - 0.05, 0, 0.22, 0, { color: '#f4ecd8', bevel: 0 });
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) k.box('wood', 0.09, wall - 0.2, 0.09, x * (w / 2 - 0.05), 0.22, z * (d / 2 - 0.05), { color: BEAM });
    gable(k, x * (w / 2 - 0.05), wall, d - 0.06, 0.98, 'plaster', '#f4ecd8');
    windowPane(k, x * (w / 2 - 0.01), 0.5, 0, 0.3, 0.28, (x * Math.PI) / 2);
    windowPane(k, x * 0.64, 0.48, d / 2 - 0.015, 0.28, 0.28);
    windowPane(k, x * 0.5, 0.48, -d / 2 + 0.015, 0.28, 0.28, Math.PI);
  }
  door(k, 0, 0.03, d / 2 + 0.005, 0.42, 0.8, true);
  k.box('stone', 0.6, 0.05, 0.24, 0, 0, d / 2 + 0.13, { color: PALE });
  for (const s of [-1, 1]) k.tube('wood', [[s * 0.25, 0.02, d / 2 + 0.02], [s * 0.25, 0.62, d / 2 + 0.02], [s * 0.15, 0.84, d / 2 + 0.02], [0, 0.9, d / 2 + 0.02]], [0.04, 0.036, 0.034, 0.034], BEAM, { sides: 6 });
  thatchRoof(k, w, d, wall + 0.05, wall + 1.05, 0.2, '#dcb868');
  chimney(k, -0.6, 1.4, 0, 0.95);
  for (const x of [-0.72, 0.7]) k.leaves('leaf', [x, 0.12, d / 2 + 0.12], [0.24, 0.14, 0.12], 60, 0.1, ['#5f8f3e', '#6d9c48', '#4c7a34', '#e8b84a']);
}

function tower(k: Kit) {
  const r = 1.02;
  const [h, rows, n] = [3.2, 9, 14];
  k.lathe('stone', [[r - 0.05, 0], [r - 0.09, h]], 0, 0, 0, { sides: 28, color: '#6e6a64' });
  const high = h / rows;
  for (let j = 0; j < rows; j++) {
    const rad = r + 0.07 * (1 - j / rows) + (j === 0 ? 0.07 : 0);
    const wide = 2 * rad * Math.tan(Math.PI / n);
    k.ring(n, rad - 0.08, (i) => {
      if (j < 3 && i === 0 && j % 2 === 0) return;
      if (j < 3 && j % 2 === 1 && (i === 0 || i === n - 1)) return;
      k.box('stone', wide - 0.012, high - 0.012, 0.16, 0, j * high, 0, { color: shade(PALE, k.range(0.8, 1.05)), bevel: 0.016 });
    }, (j % 2) * (Math.PI / n));
  }
  door(k, 0, 0.02, r - 0.01, 0.46, 0.84, true);
  for (let i = 0; i < 9; i++) {
    const a = ((i - 4) / 8) * Math.PI;
    k.in([Math.sin(a) * 0.3, 0.6 + Math.cos(a) * 0.3, r + 0.01], () => k.box('stone', 0.1, 0.11, 0.16, 0, -0.05, 0, { color: '#c9c2b6' }), [0, 0, -a]);
  }
  k.box('stone', 0.6, 0.08, 0.3, 0, 0, r + 0.14, { color: PALE });
  // Arrow slits with light behind them.
  for (const [a, y] of [[0.5, 1.45], [2.4, 1.3], [4.2, 1.5], [0, 2.3], [1.7, 2.3], [3.3, 2.3], [4.9, 2.4]]) k.in([Math.sin(a) * (r + 0.02), y, Math.cos(a) * (r + 0.02)], () => {
    k.box('stone', 0.2, 0.46, 0.1, 0, -0.06, -0.02, { color: '#b5aea3' });
    k.box('shine', 0.055, 0.32, 0.02, 0, 0, 0.026, { color: '#ffc873', bevel: 0 });
  }, a);
  // A wider top on stone brackets, with battlements and a roof.
  k.ring(16, r + 0.03, () => k.box('stone', 0.13, 0.22, 0.22, 0, h - 0.2, 0.02, { color: '#c9c2b6', bevel: 0.014 }));
  k.lathe('stone', [[0, h], [r + 0.18, h], [r + 0.2, h + 0.1], [0, h + 0.1]], 0, 0, 0, { sides: 28, color: PALE });
  roundMasonry(k, r + 0.19, 0.24, 0.14, h + 0.1, { rows: 2, count: 18, color: PALE });
  k.ring(9, r + 0.12, () => k.box('stone', 0.36, 0.24, 0.14, 0, h + 0.34, 0, { color: shade(PALE, k.range(0.85, 1.05)) }));
  k.ring(6, 0.78, () => k.box('wood', 0.07, 0.72, 0.07, 0, h + 0.1, 0, { color: BEAM }));
  const y = h + 0.8;
  const rowsRoof = 7;
  k.dye('#4a6a8c', () => {
    k.lathe('paint', [[1.12, y - 0.02], [0, y + 1.1]], 0, 0, 0, { sides: 24, color: '#888888' });
    for (let j = 0; j < rowsRoof; j++) {
      const t = (j + 0.5) / rowsRoof;
      const rad = 1.14 * (1 - t);
      const count = Math.max(5, Math.round(rad * 21));
      k.ring(count, rad, () => k.in([0, y + t * 1.12, 0], () => chip(k, 'paint', (TAU * (rad + 0.08)) / count - 0.012, 0.024, 0.27, 0, 0, 0, shade(WHITE, k.range(0.72, 1.12))), [0.72, 0, 0]), j * 0.17);
    }
  });
  k.ball('gold', 0.05, 0, y + 1.13, 0, { sides: 9 }).rod('iron', [0, y + 1.1, 0], [0, y + 1.5, 0], 0.012);
}

function windmill(k: Kit) {
  const [r0, r1, h] = [0.98, 0.66, 2.7];
  masonryRound(k, r0 + 0.05, 0.6);
  k.lathe('plaster', [[r0, 0.55], [r1, h], [0, h]], 0, 0, 0, { sides: 8, color: '#f4ecd8' });
  k.ring(8, 0, () => k.beam('wood', [0, 0.58, r0 + 0.005], [0, h, r1 + 0.005], 0.06, 0.05, BEAM), Math.PI / 4);
  door(k, 0, 0.02, 1.0, 0.42, 0.82, true);
  for (const [a, y, r] of [[0, 1.45, 0.83], [2.1, 1.3, 0.85], [4.1, 1.5, 0.82], [0, 2.1, 0.74]]) windowPane(k, Math.sin(a) * r, y, Math.cos(a) * r, 0.2, 0.26, a, false);
  k.lathe('wood', [[r1, h - 0.02], [r1 + 0.1, h], [r1 + 0.1, h + 0.06], [0, h + 0.06]], 0, 0, 0, { sides: 16, color: BEAM });
  k.lathe('thatch', [[r1 + 0.13, h + 0.05], [r1 + 0.08, h + 0.22], [r1 * 0.72, h + 0.56], [0.12, h + 0.86], [0, h + 0.9]], 0, 0, 0, { sides: 20, color: '#dcb868' });
  k.ball('wood', 0.06, 0, h + 0.92, 0, { color: BEAM, sides: 8 });
  k.rod('wood', [0, h + 0.2, 0.3], [0, h + 0.26, 1.02], 0.07, 0.06, BEAM, 9);
  k.move('spin', [0, h + 0.26, 1.0], 'z', 0.55, () => {
    k.ball('wood', 0.1, 0, 0, 0, { color: DARK, sides: 9 });
    for (let i = 0; i < 4; i++)
      k.in([0, 0, 0], () => {
        k.beam('wood', [0, 0, 0], [0, 1.78, 0], 0.055, 0.04, BEAM);
        for (let j = 0; j < 9; j++) chip(k, 'wood', 0.34, 0.02, 0.018, 0.16, 0.42 + j * 0.16, 0.0, '#c9ad8c');
        chip(k, 'wood', 0.02, 1.32, 0.018, 0.32, 0.4, 0, '#c9ad8c');
        k.cloth('cloth', (u, v) => [0.02 + u * 0.29, 0.44 + v * 1.24, 0.022 + Math.sin(u * Math.PI) * 0.03], 4, 7, 0.006, '#f3ead6');
      }, [0, 0, (i * Math.PI) / 2]);
  });
}

function masonryRound(k: Kit, r: number, h: number) {
  k.lathe('stone', [[r - 0.04, 0], [r - 0.06, h - 0.01], [0, h - 0.01]], 0, 0, 0, { sides: 20, color: '#6e6a64' });
  roundMasonry(k, r, h, 0.12, 0, { rows: 4, count: 18, color: PALE });
}

function hut(k: Kit) {
  const r = 0.72;
  const [wall, n] = [0.78, 20];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    if (Math.cos(a) > 0.94) continue;
    k.rod('bark', [Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a) * (r - 0.02), wall + k.range(-0.03, 0.08), Math.cos(a) * (r - 0.02)], 0.058, 0.05, shade('#c9a884', k.range(0.75, 1.05)), 6);
  }
  k.lathe('dirt', [[r - 0.05, 0], [r - 0.05, wall]], 0, 0, 0, { color: '#a58a6c', sides: 20 });
  k.lathe('paint', [[r - 0.02, 0.0], [0, 0.004]], 0, 0, 0, { color: '#1c1410', sides: 16 });
  // A dark way in under two tusks.
  k.box('paint', 0.42, 0.68, 0.04, 0, 0, r - 0.04, { color: '#0e0a08', bevel: 0 });
  k.cloth('leather', (u, v) => [-0.2 + u * (0.24 - v * 0.08), 0.7 - v * 0.62, r + 0.01 + Math.sin(u * 7) * 0.02 + v * 0.05], 6, 5, 0.012, '#9a6a44');
  for (const s of [-1, 1]) k.tube('bone', [[s * 0.27, 0, r + 0.08], [s * 0.3, 0.45, r + 0.1], [s * 0.13, 0.86, r + 0.1], [s * 0.02, 0.98, r + 0.13]], [0.055, 0.048, 0.03, 0.006], WHITE, { sides: 8 });
  const top = 1.66;
  for (let j = 0; j < 4; j++) {
    const [y0, y1] = [wall - 0.12 + j * 0.24, wall + 0.24 + j * 0.24];
    const rad = (y: number) => (r + 0.26) * (1 - (y - wall + 0.12) / (top - wall + 0.22));
    const raw = lathe([[rad(y0) + 0.045, y0], [rad(y0) + 0.05, y0 + 0.02], [Math.max(0.02, rad(y1)), y1]], 26, 1.2);
    const position = Array.from(raw.position);
    for (let i = 0; i < position.length; i += 3) if (position[i + 1] < y0 + 0.01) position[i + 1] -= k.range(0, 0.07);
    k.add('thatch', { ...raw, position }, shade('#c9a55e', 0.8 + j * 0.09));
  }
  for (let i = 0; i < 5; i++) k.rod('wood', [Math.cos(i * 1.3) * 0.12, top - 0.16, Math.sin(i * 1.3) * 0.12], [Math.cos(i * 1.3 + 2.8) * 0.12, top + 0.2, Math.sin(i * 1.3 + 2.8) * 0.12], 0.018, 0.014, '#a58a70', 5);
  k.hoop('cloth', 0.07, 0.02, 0, top, 0, { color: '#d6c08e', sides: 10 });
  k.ball('bone', [0.075, 0.08, 0.085], 0, 1.06, r + 0.14, { sides: 9 });
  for (const s of [-1, 1]) k.ball('paint', 0.02, s * 0.03, 1.06, r + 0.21, { color: '#1b1512', sides: 6 });
}

export const structures: Record<string, PropModel> = {
  house: { shadeTo: 0.6, draw: house },
  cottage: { shadeTo: 0.5, draw: cottage },
  tower: { shadeTo: 0.8, draw: tower },
  windmill: { shadeTo: 0.6, draw: windmill },
  hut: { shadeTo: 0.4, draw: hut },
  'stone-arch': {
    shadeTo: 0.6,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.box('stone', 0.5, 0.14, 0.5, s * 0.75, 0, 0, { color: PALE });
        masonry(k, 0.4, 1.5, 0.4, s * 0.75, 0.14, 0, { row: 0.25, stone: 0.4, color: PALE });
        k.box('stone', 0.48, 0.1, 0.46, s * 0.75, 1.64, 0, { color: PALE });
      }
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = ((i - (n - 1) / 2) / n) * Math.PI;
        const key = i === (n - 1) / 2;
        k.in([Math.sin(a) * 0.75, 1.74 + Math.cos(a) * 0.75, 0], () => k.box('stone', 0.2, key ? 0.52 : 0.4, key ? 0.48 : 0.4, 0, -0.2, 0, { taper: 1.3, color: shade(PALE, k.range(0.82, 1.05)) }), [0, 0, -a]);
      }
      k.gem('crystal', 0.05, 0.12, 0, 2.51, 0.25, { color: '#7fd4ff' });
      k.leaves('leaf', [-0.72, 1.85, 0.12], [0.3, 0.12, 0.16], 60, 0.1, ['#5f8f3e', '#4c7a34', '#6d9c48'], { droop: 0.8 });
      k.leaves('leaf', [-0.93, 1.35, 0.14], [0.07, 0.45, 0.12], 44, 0.09, ['#5f8f3e', '#4c7a34'], { droop: 0.8 });
    },
  },
  bridge: {
    shadeTo: 0,
    draw: (k) => {
      const l = 3;
      const y = (z: number) => 0.02 + 0.1 * (1 - ((2 * z) / l) ** 2);
      const n = 19;
      for (let i = 0; i < n; i++) {
        const z = -l / 2 + (l * (i + 0.5)) / n;
        const tilt = Math.atan((0.8 * z) / (l * l) * 1);
        k.box('wood', 1.12 + k.range(-0.05, 0.05), 0.045, l / n - 0.014, k.range(-0.015, 0.015), y(z) - 0.025, z, { rx: tilt, color: shade('#e0c4a0', k.range(0.72, 1.05)), bevel: 0.008 });
      }
      for (const s of [-1, 1]) {
        const line = (up: number): V3[] => Array.from({ length: 7 }, (_, i) => [s * 0.56, y(-l / 2 + (l * i) / 6) + up, -l / 2 + (l * i) / 6]);
        k.tube('wood', line(-0.07), Array.from({ length: 7 }, () => 0.055), BEAM, { sides: 6, steps: 2 });
        k.tube('wood', line(0.44), Array.from({ length: 7 }, () => 0.026), '#d8b48c', { sides: 7, steps: 2 });
        for (let i = 0; i <= 6; i += 1) {
          const z = -l / 2 + 0.05 + ((l - 0.1) * i) / 6;
          k.box('wood', 0.075, i % 3 === 0 ? 0.62 : 0.5, 0.075, s * 0.56, y(z) - 0.06, z, { color: BEAM });
          if (i < 6) k.beam('wood', [s * 0.56, y(z) + 0.06, z], [s * 0.56, y(z + (l - 0.1) / 6) + 0.4, z + (l - 0.1) / 6], 0.03, 0.025, '#c9ad8c');
        }
      }
    },
  },
  'stone-bridge': {
    shadeTo: 0,
    draw: (k) => {
      const l = 3.2;
      const y = (z: number) => 0.02 + 0.14 * (1 - ((2 * z) / l) ** 2);
      const n = 12;
      for (let i = 0; i < n; i++) {
        const z = -l / 2 + (l * (i + 0.5)) / n;
        const tilt = Math.atan((1.12 * z) / (l * l));
        for (let j = 0; j < 4; j++) k.box('stone', 0.3 - 0.01, 0.1, l / n - 0.012, -0.45 + j * 0.3, y(z) - 0.085, z + (j % 2) * 0.001, { rx: tilt, color: shade(PALE, k.range(0.78, 1.02)), bevel: 0.012 });
        for (const s of [-1, 1]) {
          k.box('stone', 0.17, 0.3, l / n - 0.012, s * 0.68, y(z) - 0.1, z, { rx: tilt, color: shade(PALE, k.range(0.78, 1.02)), bevel: 0.014 });
          k.box('stone', 0.22, 0.07, l / n - 0.008, s * 0.68, y(z) + 0.2, z, { rx: tilt, color: '#cfc8bb', bevel: 0.014 });
        }
      }
      for (const s of [-1, 1]) for (const z of [-1, 1]) {
        k.box('stone', 0.27, 0.5, 0.27, s * 0.68, -0.05, z * (l / 2 - 0.13), { color: PALE });
        k.box('stone', 0.32, 0.06, 0.32, s * 0.68, 0.45, z * (l / 2 - 0.13), { color: '#cfc8bb' }).ball('stone', 0.095, s * 0.68, 0.59, z * (l / 2 - 0.13), { color: PALE, sides: 11 });
      }
    },
  },
  obelisk: {
    versions: 2,
    shadeTo: 0.5,
    draw: (k) => {
      k.box('sandstone', 0.86, 0.13, 0.86, 0, 0, 0, { bevel: 0.02 }).box('sandstone', 0.7, 0.16, 0.7, 0, 0.13, 0, { bevel: 0.02, color: '#ece4d8' });
      k.box('sandstone', 0.5, 2.55, 0.5, 0, 0.29, 0, { taper: 0.66, bevel: 0.015 });
      k.box('gold', 0.335, 0.03, 0.335, 0, 2.83, 0);
      k.in([0, 2.86, 0], () => k.add('gold', lathe([[0.235, 0], [0, 0.34]], 4, 0.1), WHITE), Math.PI / 4);
      // Signs in a column on every side.
      const shapes: [number, number][][] = [[[-1, -1], [1, -1], [0, 1]], [[-1, 0], [0, -1], [1, 0], [0, 1]], [[-1, -0.4], [1, -0.4], [1, 0.4], [-1, 0.4]], [[-0.3, -1], [0.3, -1], [0.3, 0.2], [1, 0.2], [0, 1], [-1, 0.2], [-0.3, 0.2]]];
      for (let side = 0; side < 4; side++)
        k.in([0, 0, 0], () => {
          for (let i = 0; i < 9; i++) {
            const y = 0.55 + i * 0.25;
            const z = (0.25 - ((y - 0.29) / 2.55) * 0.085) + 0.002;
            const s = k.range(0.05, 0.07);
            if (k.random() < 0.25) k.hoop('paint', s * 0.75, 0.01, 0, y, z, { rx: Math.PI / 2, color: '#6a4526', sides: 12 }).ball('paint', [s * 0.25, s * 0.25, 0.008], 0, y, z, { color: '#6a4526', sides: 6 });
            else k.plate('paint', k.pick(shapes).map(([a, b]): [number, number] => [a * s, b * s]), 0.012, 0, y, z, { rx: -0.033, color: '#6a4526' });
          }
        }, (side * Math.PI) / 2);
    },
  },
  pyramid: {
    shadeTo: 0.5,
    draw: (k) => {
      const steps = 10;
      const [w, h] = [3.1, 2.3];
      const high = h / (steps + 1);
      for (let i = 0; i < steps; i++) {
        const a = w * (1 - i / (steps + 0.6));
        const count = Math.max(2, Math.round(a / 0.56));
        k.box('sandstone', a - 0.12, high, a - 0.12, 0, i * high, 0, { color: '#d9d0c4', bevel: 0 });
        for (let side = 0; side < 4; side++)
          k.in([0, i * high, 0], () => {
            for (let j = 0; j < count; j++) {
              const wide = a / count;
              const x = -a / 2 + wide * (j + 0.5);
              if (side === 0 && i < 3 && Math.abs(x) < 0.3) continue;
              k.box('sandstone', wide - 0.012, high - 0.01, 0.2, x, 0, a / 2 - 0.1, { color: shade(WHITE, k.range(0.8, 1.06)), bevel: 0.014 });
            }
          }, (side * Math.PI) / 2);
      }
      k.in([0, steps * high, 0], () => k.add('gold', lathe([[0.22, 0], [0, h - steps * high + 0.08]], 4, 0.1), WHITE), Math.PI / 4);
      // The way in.
      k.box('sandstone', 0.86, 0.78, 0.42, 0, 0, w / 2 - 0.24, { color: '#ece0cc' });
      k.box('paint', 0.42, 0.58, 0.02, 0, 0.02, w / 2 - 0.025, { color: '#0d0906', bevel: 0 });
      for (const s of [-1, 1]) k.box('sandstone', 0.14, 0.66, 0.1, s * 0.28, 0, w / 2, { color: '#f2e6d2' });
      k.box('sandstone', 0.8, 0.13, 0.14, 0, 0.64, w / 2 + 0.01, { color: '#f2e6d2' });
      k.lathe('gold', [[0, 0], [0.05, 0], [0.045, 0.014], [0, 0.016]], 0, 0.7, w / 2 + 0.08, { rx: Math.PI / 2, sides: 14 });
      for (const s of [-1, 1]) k.plate('gold', [[0, -0.025], [0.24, 0.035], [0.22, 0.0], [0, -0.04]], 0.012, s * 0.05, 0.705, w / 2 + 0.085, { ry: s > 0 ? 0 : Math.PI });
    },
  },
  watchtower: {
    shadeTo: 0.6,
    draw: (k) => {
      const [h, w0, w1] = [2.05, 0.62, 0.5];
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        k.rod('wood', [x * w0, 0, z * w0], [x * w1, h, z * w1], 0.06, 0.05, BEAM, 7);
        k.rod('wood', [x * w1, h, z * w1], [x * w1, h + 1.0, z * w1], 0.045, 0.04, BEAM, 7);
      }
      for (let side = 0; side < 4; side++)
        k.in([0, 0, 0], () => {
          const at = (y: number) => w0 + (w1 - w0) * (y / h);
          for (const [a, b] of [[0.1, 1.0], [1.05, 1.95]]) {
            k.beam('wood', [-at(a), a, at(a)], [at(b), b, at(b)], 0.045, 0.035, '#c9ad8c');
            if (side % 2) k.beam('wood', [at(a), a, at(a) + 0.02], [-at(b), b, at(b) + 0.02], 0.045, 0.035, '#c9ad8c');
            k.beam('wood', [-at(b), b + 0.03, at(b)], [at(b), b + 0.03, at(b)], 0.05, 0.04, BEAM);
          }
          for (const up of [0.2, 0.42]) if (side !== 0 || up > 0.3) k.beam('wood', [-0.6, h + up, 0.6], [0.6, h + up, 0.6], 0.045, 0.03, '#d8b48c');
          for (let i = 0; i < 6; i++) if (side !== 0 || i < 2 || i > 3) k.box('wood', 0.13, 0.36, 0.02, -0.5 + i * 0.2, h + 0.08, 0.615, { color: shade('#d8b48c', k.range(0.8, 1.05)), bevel: 0 });
        }, (side * Math.PI) / 2);
      boards(k, 'wood', [1.28, 0.05, 1.28], [0, h, 0], 8);
      for (const s of [-1, 1]) k.in([0, 0, 0], () => shingles(k, 1.5, 0.76, 0.42, h + 1.42, s, { color: '#c9a584', size: 0.17 }));
      k.box('wood', 1.52, 0.05, 0.07, 0, h + 1.4, 0, { color: BEAM });
      for (const s of [-1, 1]) k.beam('wood', [s * 0.16, 0, 0.98], [s * 0.13, h + 0.35, 0.62], 0.04, 0.035, '#d8b48c');
      for (let i = 0; i < 10; i++) {
        const y = 0.17 + i * 0.2;
        k.rod('wood', [-0.17, y, 0.98 - (y / (h + 0.35)) * 0.36], [0.17, y, 0.98 - (y / (h + 0.35)) * 0.36], 0.016, 0.016, WHITE, 6);
      }
    },
  },
  ballista: {
    shadeTo: 0.3,
    draw: (k) => {
      for (const x of [-1, 1]) {
        k.beam('wood', [x * 0.3, 0.05, -0.5], [x * 0.3, 0.05, 0.4], 0.085, 0.085, BEAM);
        k.beam('wood', [x * 0.3, 0.08, -0.35], [x * 0.07, 0.62, 0], 0.06, 0.06, BEAM);
        k.beam('wood', [x * 0.3, 0.08, 0.3], [x * 0.07, 0.62, 0.05], 0.06, 0.06, BEAM);
      }
      for (const z of [-0.4, 0.3]) k.beam('wood', [-0.34, 0.06, z], [0.34, 0.06, z], 0.07, 0.07, DARK);
      k.box('wood', 0.2, 0.1, 0.2, 0, 0.58, 0.02, { color: DARK });
      k.in([0, 0.72, 0], () => {
        k.box('wood', 0.13, 0.09, 1.1, 0, -0.04, -0.03).box('wood', 0.03, 0.03, 1.05, -0.04, 0.05, -0.03, { color: DARK }).box('wood', 0.03, 0.03, 1.05, 0.04, 0.05, -0.03, { color: DARK });
        k.box('iron', 0.42, 0.12, 0.08, 0, -0.03, 0.38);
        for (const s of [-1, 1]) {
          k.lathe('cloth', [[0.05, -0.11], [0.044, 0], [0.05, 0.11]], s * 0.17, 0.04, 0.38, { color: '#d6c08e', sides: 9 });
          k.tube('wood', [[s * 0.15, 0.04, 0.38], [s * 0.38, 0.05, 0.36], [s * 0.6, 0.05, 0.16]], [0.04, 0.034, 0.022], '#d8b48c', { sides: 7 });
          k.rod('cloth', [s * 0.59, 0.05, 0.16], [0, 0.075, -0.3], 0.009, 0.009, '#ede2c4', 5);
          for (let i = 0; i < 4; i++) k.rod('iron', [s * 0.13, -0.01, -0.46], [s * 0.13, -0.01 + Math.sin((i * Math.PI) / 2) * 0.12, -0.46 + Math.cos((i * Math.PI) / 2) * 0.12], 0.009, 0.009, WHITE, 5);
        }
        k.rod('wood', [-0.13, -0.01, -0.46], [0.13, -0.01, -0.46], 0.034, 0.034, DARK, 9);
        k.rod('wood', [0, 0.085, -0.3], [0, 0.085, 0.56], 0.016, 0.016, '#e8d2b0', 7);
        k.spike('steel', [0, 0.085, 0.54], [0, 0.085, 0.74], 0.034, WHITE, 4);
        for (let i = 0; i < 3; i++) k.in([0, 0.085, -0.2], () => k.plate('paint', [[0, 0.012], [0.06, 0.05], [0.06, -0.08], [0, -0.05]], 0.005, 0, 0, 0, { ry: Math.PI / 2, color: '#b5382f' }), [0, 0, (i / 3) * TAU + Math.PI]);
      }, [-0.14, 0, 0]);
    },
  },
  catapult: {
    shadeTo: 0.4,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.beam('wood', [s * 0.32, 0.3, -0.82], [s * 0.32, 0.3, 0.72], 0.1, 0.1, BEAM);
        for (const z of [-0.6, 0.52]) wheel(k, s * 0.45, 0.24, z, 8);
        k.beam('wood', [s * 0.32, 0.34, 0.08], [s * 0.3, 1.12, 0.16], 0.08, 0.08, BEAM);
        k.beam('wood', [s * 0.32, 0.34, 0.66], [s * 0.3, 1.04, 0.18], 0.065, 0.065, BEAM);
        k.beam('wood', [s * 0.32, 0.34, -0.4], [s * 0.3, 0.9, 0.12], 0.055, 0.055, BEAM);
        k.lathe('iron', [[0, 0], [0.08, 0], [0.08, 0.04], [0, 0.04]], s * 0.375, 0.32, 0.02, { rz: (-s * Math.PI) / 2, sides: 10 });
      }
      for (const z of [-0.74, -0.2, 0.62]) k.beam('wood', [-0.34, 0.3, z], [0.34, 0.3, z], 0.08, 0.08, DARK);
      for (const z of [-0.6, 0.52]) k.rod('wood', [-0.46, 0.24, z], [0.46, 0.24, z], 0.03, 0.03, DARK);
      k.box('leather', 0.62, 0.15, 0.13, 0, 1.06, 0.14, { color: '#8a5a3a', bevel: 0.045 });
      k.lathe('cloth', [[0.07, -0.3], [0.062, 0], [0.07, 0.3]], 0, 0.33, 0.02, { rz: Math.PI / 2, color: '#d6c08e', sides: 12 });
      // The arm is drawn back and loaded.
      k.in([0, 0.33, 0.02], () => {
        k.beam('wood', [0, -0.05, 0], [0, 1.06, 0], 0.085, 0.075, '#d8b48c');
        k.in([0, 1.12, 0.03], () => k.lathe('wood', [[0, 0], [0.09, 0.02], [0.17, 0.1], [0.15, 0.1], [0.08, 0.04], [0, 0.03]], 0, 0, 0, { sides: 14, color: DARK }), [Math.PI / 2, 0, 0]);
        k.rock('stone', 0.22, 0.22, 0.22, 0, 1.12, 0.13, { mid: true, detail: 1 });
        for (const y of [0.3, 0.6, 0.9]) k.hoop('cloth', 0.058, 0.012, 0, y, 0, { color: '#d6c08e', sides: 9 });
      }, [-1.02, 0, 0]);
      k.rod('wood', [-0.36, 0.4, -0.72], [0.36, 0.4, -0.72], 0.045, 0.045, DARK, 9);
      k.rod('cloth', [0, 0.44, -0.72], [0, 0.78, -0.72], 0.012, 0.012, '#ede2c4', 5);
      for (const [x, z] of [[0.62, -0.1], [0.68, 0.14], [0.5, 0.06]]) k.rock('stone', 0.2, 0.19, 0.2, x, 0, z, { ry: x * 9, detail: 1 });
    },
  },
};
