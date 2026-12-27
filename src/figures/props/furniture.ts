/** Tables, seats, beds, shelves and what else stands in a room. */

import { lathe } from '../sculpt/solids';
import type { PropModel } from './index';
import { axe, boards, book, bookRow, bottle, candle, chip, DARK, logs, masonry, mug, panel, plateWithFood, spear, studs, sword, WHITE } from './bits';
import { shade, type Kit, type Tint, type V3 } from './kit';

const TAU = Math.PI * 2;
const OAK = '#ffffff';
const WALNUT = '#a89a90';

/** A turned leg. */
function leg(k: Kit, x: number, z: number, h: number, r = 0.035, color: Tint = WHITE) {
  k.lathe('wood', [[0, 0], [r * 0.9, 0], [r, h * 0.06], [r * 0.6, h * 0.14], [r * 0.85, h * 0.45], [r * 0.6, h * 0.72], [r * 1.05, h * 0.8], [r * 1.05, h], [0, h]], x, 0, z, { sides: 8, color });
}

/** Things people left on a table. */
function clutter(k: Kit, y: number, w: number, d: number, count: number) {
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / count + k.range(-0.05, 0.05);
    const z = k.range(-d / 2, d / 2);
    const what = k.random();
    if (what < 0.4) mug(k, x, y, z, k.random() * TAU);
    else if (what < 0.7) plateWithFood(k, x, y, z);
    else if (what < 0.82) bottle(k, x, y, z);
    else candle(k, x, y, z, 0.07, 0.018);
  }
}

function chair(k: Kit) {
  const [w, d, seat, high] = [0.34, 0.33, 0.31, 0.76];
  for (const s of [-1, 1]) {
    k.beam('wood', [s * (w / 2 - 0.02), 0, d / 2 - 0.02], [s * (w / 2 - 0.03), seat, d / 2 - 0.03], 0.036);
    k.beam('wood', [s * (w / 2 - 0.02), 0, -d / 2], [s * (w / 2 - 0.03), seat, -d / 2 + 0.03], 0.036);
    k.beam('wood', [s * (w / 2 - 0.03), seat, -d / 2 + 0.03], [s * (w / 2 - 0.03), high, -d / 2 - 0.03], 0.034);
    k.rod('wood', [s * (w / 2 - 0.022), 0.12, -d / 2 + 0.01], [s * (w / 2 - 0.022), 0.12, d / 2 - 0.02], 0.011);
  }
  k.rod('wood', [-w / 2 + 0.02, 0.12, 0], [w / 2 - 0.02, 0.12, 0], 0.011);
  boards(k, 'wood', [w, 0.03, d], [0, seat, 0], 3);
  for (const [y, z] of [[0.46, -0.158], [0.65, -0.18]]) k.box('wood', w - 0.06, y > 0.6 ? 0.09 : 0.05, 0.02, 0, y, z, { rx: -0.1 });
  for (let i = -1; i <= 1; i++) k.rod('wood', [i * 0.075, 0.49, -0.15], [i * 0.075, 0.66, -0.17], 0.01);
}

/** Books, jars and a skull on the shelves. */
function shelfThings(k: Kit, x0: number, x1: number, y: number, z: number, h: number, d: number) {
  const what = k.random();
  if (what < 0.62) return bookRow(k, x0, x1, y, z, h, d);
  const mid = (x0 + x1) / 2;
  bookRow(k, x0, mid - 0.04, y, z, h, d);
  if (what < 0.76) {
    k.ball('bone', [0.055, 0.06, 0.065], mid + 0.12, y + 0.085, z, { sides: 9 }).box('bone', 0.06, 0.04, 0.05, mid + 0.12, y, z + 0.02);
    for (const s of [-1, 1]) k.ball('paint', 0.015, mid + 0.12 + s * 0.022, y + 0.085, z + 0.056, { color: '#1b1512', sides: 6 });
  } else if (what < 0.88) {
    for (let i = 0; i < 3; i++) k.rod('paper', [mid + 0.02, y + 0.022 + (i === 2 ? 0.038 : 0), z - 0.05 + (i % 2) * 0.045 + (i === 2 ? 0.02 : 0)], [mid + 0.28, y + 0.022 + (i === 2 ? 0.038 : 0), z - 0.05 + (i % 2) * 0.045 + (i === 2 ? 0.02 : 0)], 0.02, 0.02, '#f2e4c2', 7);
  } else for (let i = 0; i < 3; i++) bottle(k, mid + 0.04 + i * 0.09, y, z + k.range(-0.02, 0.02), k.range(0.13, 0.2));
}

export const furniture: Record<string, PropModel> = {
  table: {
    versions: 4,
    shadeTo: 0.3,
    draw: (k) => {
      const h = 0.5;
      boards(k, 'wood', [1.2, 0.045, 0.8], [0, h, 0], 5, { across: 'z', color: OAK });
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) leg(k, x * 0.5, z * 0.3, h, 0.042);
        k.box('wood', 0.03, 0.08, 0.56, x * 0.5, h - 0.09, 0, { color: DARK });
      }
      for (const z of [-1, 1]) k.box('wood', 0.96, 0.08, 0.03, 0, h - 0.09, z * 0.3, { color: DARK });
      clutter(k, h + 0.047, 0.95, 0.5, k.pick([0, 2, 4, 5]));
    },
  },
  'round-table': {
    versions: 4,
    shadeTo: 0.3,
    draw: (k) => {
      const h = 0.5;
      k.lathe('wood', [[0, 0], [0.47, 0], [0.5, 0.014], [0.5, 0.036], [0.485, 0.048], [0, 0.048]], 0, h, 0, { sides: 28 });
      k.lathe('iron', [[0.501, 0], [0.508, 0.004], [0.508, 0.026], [0.501, 0.03]], 0, h + 0.009, 0, { sides: 28 });
      k.lathe('wood', [[0, 0], [0.09, 0], [0.095, 0.05], [0.055, 0.11], [0.075, 0.24], [0.05, 0.34], [0.09, 0.46], [0.16, 0.5], [0, 0.5]], 0, 0, 0, { sides: 12, color: DARK });
      k.ring(4, 0.18, () => k.beam('wood', [0, 0.1, -0.12], [0, 0.03, 0.14], 0.055, 0.06, DARK).ball('wood', 0.035, 0, 0.035, 0.14, { color: DARK, sides: 7 }));
      const seats = k.pick([0, 2, 3, 4]);
      for (let i = 0; i < seats; i++) {
        const a = (i / seats) * TAU + 0.4;
        if (k.random() < 0.65) mug(k, Math.cos(a) * 0.33, h + 0.049, Math.sin(a) * 0.33, a);
        else plateWithFood(k, Math.cos(a) * 0.32, h + 0.049, Math.sin(a) * 0.32);
      }
      if (seats) candle(k, 0.03, h + 0.049, 0, 0.09, 0.022);
    },
  },
  'long-table': {
    versions: 2,
    shadeTo: 0.3,
    draw: (k) => {
      const h = 0.54;
      boards(k, 'wood', [2.2, 0.05, 0.86], [0, h, 0], 4, { across: 'z' });
      for (const x of [-0.8, 0, 0.8]) {
        k.box('wood', 0.09, 0.05, 0.72, x, 0, 0, { color: DARK });
        k.box('wood', 0.07, h - 0.09, 0.2, x, 0.05, 0, { color: DARK });
        k.box('wood', 0.08, 0.05, 0.66, x, h - 0.05, 0, { color: DARK });
      }
      k.box('wood', 1.7, 0.07, 0.04, 0, 0.2, 0, { color: DARK });
      // The runner takes the chosen colour.
      k.dye('#8d2633', () => {
        k.box('cloth', 2.2, 0.006, 0.3, 0, h + 0.05, 0, { color: WHITE, bevel: 0 });
        for (const s of [-1, 1]) k.box('cloth', 0.008, 0.2, 0.3, s * 1.106, h - 0.145, 0, { color: WHITE, bevel: 0 });
      });
      const top = h + 0.056;
      // A roast, fruit, bread, a cheese and candles down the middle.
      k.lathe('steel', [[0, 0], [0.12, 0], [0.17, 0.02], [0.16, 0.024], [0, 0.012]], 0, top, 0, { sides: 16 });
      k.ball('paint', [0.115, 0.075, 0.085], 0, top + 0.08, 0, { color: '#a5602a', sides: 10 });
      for (const s of [-1, 1]) k.rod('paint', [0.06, top + 0.07, s * 0.06], [0.14, top + 0.12, s * 0.075], 0.026, 0.012, '#b26d33', 6).ball('bone', 0.015, 0.145, top + 0.124, s * 0.076, { sides: 6 });
      for (const x of [-0.42, 0.42]) {
        k.lathe('bronze', [[0, 0], [0.045, 0], [0.012, 0.03], [0.014, 0.12], [0.1, 0.13], [0.1, 0.14], [0, 0.138]], x, top, 0, { sides: 10 });
        for (const s of [-1, 0, 1]) candle(k, x + s * 0.07, top + 0.138, 0, 0.08, 0.015);
      }
      k.lathe('wood', [[0, 0], [0.06, 0], [0.12, 0.06], [0.112, 0.062], [0, 0.03]], -0.72, top, 0, { sides: 12 });
      for (let i = 0; i < 7; i++) k.ball('paint', 0.032, -0.72 + Math.cos(i * 2.4) * 0.055 * (i ? 1 : 0), top + 0.07 + (i ? 0 : 0.03), Math.sin(i * 2.4) * 0.055 * (i ? 1 : 0), { color: k.pick(['#b3312a', '#7da036', '#d8902e', '#6a2f56']), sides: 7 });
      k.plate('paint', [[0, 0], ...Array.from({ length: 10 }, (_, i): [number, number] => [Math.cos(0.5 + (i / 9) * 5.4) * 0.1, Math.sin(0.5 + (i / 9) * 5.4) * 0.1])], 0.07, 0.75, top + 0.036, 0, { rx: -Math.PI / 2, color: '#e3b64c' });
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) {
          const x = -0.82 + i * 0.55;
          plateWithFood(k, x, h + 0.05, s * 0.3);
          mug(k, x + 0.13, h + 0.05, s * 0.29, k.random() * TAU, i % 2 ? 'bronze' : 'wood');
        }
    },
  },
  chair: { shadeTo: 0.25, draw: chair },
  stool: {
    shadeTo: 0.2,
    draw: (k) => {
      k.lathe('wood', [[0, 0], [0.15, 0], [0.165, 0.012], [0.165, 0.03], [0.15, 0.042], [0, 0.036]], 0, 0.31, 0, { sides: 16 });
      k.ring(3, 0.1, () => k.rod('wood', [0, 0.32, -0.01], [0, 0, 0.055], 0.02, 0.016, DARK));
      k.hoop('wood', 0.12, 0.009, 0, 0.12, 0, { sides: 12, color: DARK });
    },
  },
  bench: {
    shadeTo: 0.2,
    draw: (k) => {
      boards(k, 'wood', [1, 0.04, 0.3], [0, 0.31, 0], 2, { across: 'z' });
      for (const s of [-1, 1]) k.plate('wood', [[-0.13, 0], [-0.07, 0], [0, 0.06], [0.07, 0], [0.13, 0], [0.1, 0.31], [-0.1, 0.31]], 0.045, s * 0.38, 0, 0, { ry: Math.PI / 2, color: DARK });
      k.box('wood', 0.8, 0.05, 0.03, 0, 0.17, 0, { color: DARK });
    },
  },
  bed: {
    shadeTo: 0.3,
    draw: (k) => {
      const [w, l] = [0.92, 1.66];
      for (const x of [-1, 1]) {
        for (const [z, h] of [[-1, 0.72], [1, 0.42]]) {
          k.box('wood', 0.07, h, 0.07, x * (w / 2 - 0.035), 0, z * (l / 2 - 0.035), { color: WALNUT });
          k.ball('wood', 0.042, x * (w / 2 - 0.035), h + 0.028, z * (l / 2 - 0.035), { color: WALNUT, sides: 8 });
        }
        k.box('wood', 0.04, 0.13, l - 0.1, x * (w / 2 - 0.035), 0.14, 0, { color: WALNUT });
      }
      panel(k, 'wood', w - 0.12, 0.42, 0.035, 0, 0.2, -l / 2 + 0.035, 5, WALNUT);
      k.plate('wood', [[-0.42, 0], [0.42, 0], [0.42, 0.05], [0.2, 0.12], [0, 0.14], [-0.2, 0.12], [-0.42, 0.05]], 0.05, 0, 0.6, -l / 2 + 0.035, { color: WALNUT });
      panel(k, 'wood', w - 0.12, 0.2, 0.03, 0, 0.17, l / 2 - 0.035, 5, WALNUT);
      k.box('cloth', w - 0.1, 0.15, l - 0.13, 0, 0.2, 0, { color: '#efe6d3', bevel: 0.05 });
      for (const s of [-1, 1]) k.ball('cloth', [0.18, 0.06, 0.13], s * 0.19, 0.39, -l / 2 + 0.24, { color: '#fbf6ea', sides: 12 });
      k.dye('#3d5a8c', () => {
        // The blanket falls over both sides in soft folds.
        k.cloth('cloth', (u, v) => {
          const x = (u - 0.5) * 1.16;
          const out = Math.max(0, Math.abs(x) - 0.42);
          const y = 0.385 - out * 1.5 + Math.sin(v * 17 + u * 5) * 0.006 + (Math.abs(x) > 0.42 ? Math.sin(v * 26) * 0.012 : 0);
          return [Math.sign(x) * (Math.min(Math.abs(x), 0.42) + out * 0.35), y, -0.3 + v * 1.05];
        }, 16, 12, 0.02, '#e2e2e2');
        k.box('cloth', 0.88, 0.028, 0.16, 0, 0.385, -0.24, { color: [1.6, 1.6, 1.6], bevel: 0.012 });
      });
    },
  },
  bookshelf: {
    versions: 4,
    shadeTo: 0.3,
    draw: (k) => {
      const [w, h, d] = [1, 1.56, 0.32];
      for (const s of [-1, 1]) k.box('wood', 0.045, h, d, s * (w / 2 - 0.022), 0, 0, { color: WALNUT });
      k.box('wood', w - 0.06, h - 0.04, 0.02, 0, 0.02, -d / 2 + 0.012, { color: shade(WALNUT, 0.45), bevel: 0 });
      k.box('wood', w + 0.06, 0.045, d + 0.05, 0, h, 0, { color: WALNUT }).box('wood', w + 0.02, 0.03, d + 0.02, 0, h - 0.03, 0, { color: WALNUT });
      k.box('wood', w + 0.02, 0.07, d + 0.02, 0, 0, 0, { color: WALNUT });
      const rows = 4;
      const gap = (h - 0.1) / rows;
      for (let i = 0; i < rows; i++) {
        const y = 0.07 + i * gap;
        if (i) k.box('wood', w - 0.08, 0.026, d - 0.03, 0, y, 0, { color: WALNUT, bevel: 0.005 });
        shelfThings(k, -w / 2 + 0.06, w / 2 - 0.06, y + (i ? 0.026 : 0), 0.015, gap - 0.05, 0.2);
      }
      if (k.random() < 0.7) for (let i = 0; i < 3; i++) book(k, -0.2 + k.range(-0.02, 0.02), h + 0.045 + i * 0.036, 0, k.range(-0.4, 0.4));
    },
  },
  desk: {
    shadeTo: 0.3,
    draw: (k) => {
      const h = 0.56;
      boards(k, 'wood', [1, 0.04, 0.58], [0, h, 0], 3, { across: 'z', color: WALNUT });
      for (const s of [-1, 1]) {
        k.box('wood', 0.27, h - 0.03, 0.5, s * 0.33, 0.03, 0, { color: WALNUT });
        for (let i = 0; i < 3; i++) {
          k.box('wood', 0.22, 0.14, 0.02, s * 0.33, 0.06 + i * 0.165, 0.25, { color: '#c9b8a8' });
          k.ball('gold', 0.013, s * 0.33, 0.13 + i * 0.165, 0.27, { sides: 6 });
        }
      }
      k.box('wood', 0.42, 0.3, 0.02, 0, 0.24, -0.2, { color: DARK });
      const top = h + 0.041;
      k.box('leather', 0.44, 0.004, 0.32, 0, top, 0.06, { color: '#3f5a45', bevel: 0 });
      k.box('paper', 0.17, 0.004, 0.23, -0.05, top + 0.005, 0.07, { ry: 0.12, color: '#fff4d8', bevel: 0 });
      k.box('paper', 0.16, 0.004, 0.22, 0.1, top + 0.005, 0.05, { ry: -0.22, color: '#f0e0b8', bevel: 0 });
      for (let i = 0; i < 6; i++) chip(k, 'paint', 0.11 * k.range(0.6, 1), 0.001, 0.006, -0.05, top + 0.0095, 0 + i * 0.026, '#4a3a2c', 0.12);
      k.lathe('paint', [[0, 0], [0.028, 0], [0.032, 0.03], [0.014, 0.04], [0.014, 0.052], [0, 0.04]], 0.26, top, 0.05, { color: '#23263a', sides: 9 });
      k.cloth('paint', (u, v) => [0.26 + v * 0.06 + (u - 0.5) * 0.03 * Math.sin(v * 3 + 0.2), top + 0.03 + v * 0.17, 0.05 - v * 0.05], 2, 6, 0.003, '#f5f0e4');
      for (let i = 0; i < 4; i++) book(k, -0.35, top + i * 0.036, -0.08, k.range(-0.35, 0.35));
      k.lathe('bronze', [[0, 0], [0.05, 0], [0.052, 0.012], [0.02, 0.014], [0.02, 0.03], [0, 0.03]], 0.38, top, -0.15, { sides: 10 });
      candle(k, 0.38, top + 0.02, -0.15, 0.11, 0.018);
      k.rod('paper', [0.15, top + 0.022, -0.2], [0.33, top + 0.022, -0.23], 0.02, 0.02, '#ead8ae', 8);
    },
  },
  bar: {
    versions: 3,
    shadeTo: 0.3,
    draw: (k) => {
      panel(k, 'wood', 1, 0.64, 0.05, 0, 0.03, 0.17, 7, OAK);
      k.box('wood', 1, 0.05, 0.42, 0, 0, 0, { color: DARK });
      for (const s of [-1, 1]) k.box('wood', 0.06, 0.66, 0.4, s * 0.47, 0, 0, { color: WALNUT });
      for (const y of [0.05, 0.6]) k.box('wood', 1, 0.05, 0.02, 0, y, 0.205, { color: WALNUT });
      k.box('wood', 0.9, 0.03, 0.34, 0, 0.32, -0.03, { color: DARK });
      k.box('wood', 1, 0.055, 0.5, 0, 0.67, 0, { color: '#d9b48e', bevel: 0.016 });
      k.rod('bronze', [-0.5, 0.13, 0.27], [0.5, 0.13, 0.27], 0.014);
      for (const s of [-1, 1]) k.rod('bronze', [s * 0.35, 0.13, 0.27], [s * 0.35, 0.16, 0.2], 0.01);
      for (let i = 0; i < 4; i++) bottle(k, -0.33 + i * 0.2, 0.35, -0.08, k.range(0.17, 0.23));
      const count = k.pick([2, 3, 4]);
      for (let i = 0; i < count; i++) mug(k, -0.36 + i * 0.22 + k.range(-0.04, 0.04), 0.726, k.range(-0.1, 0.14), k.random() * TAU);
      k.cloth('cloth', (u, v) => [0.36 + (u - 0.5) * 0.14, 0.732 + (v > 0.6 ? -(v - 0.6) * 0.3 : 0), 0.15 + Math.min(v, 0.6) * 0.18], 3, 6, 0.006, '#e6ddc8');
    },
  },
  fireplace: {
    shadeTo: 0.3,
    draw: (k) => {
      const lit = k.state !== 'out';
      const z = -0.02;
      for (const s of [-1, 1]) masonry(k, 0.26, 0.8, 0.44, s * 0.41, 0.06, z, { row: 0.14, stone: 0.26 });
      k.box('stone', 1.14, 0.07, 0.6, 0, 0, 0.02, { color: '#b9b4ac' });
      k.box('stone', 0.6, 0.8, 0.05, 0, 0.06, z - 0.2, { color: '#3b3634', bevel: 0 });
      // The arch over the fire, stone by stone.
      for (let i = 0; i < 7; i++) {
        const a = -0.62 + (i / 6) * 1.24;
        k.in([Math.sin(a) * 0.5, 0.36 + Math.cos(a) * 0.5, z], () => k.box('stone', 0.105, 0.17, 0.46, 0, -0.06, 0, { taper: 1.2, color: shade(WHITE, k.range(0.82, 1.1)), bevel: 0.012 }), [0, 0, -a]);
      }
      k.box('stone', 0.8, 0.16, 0.36, 0, 0.9, z - 0.02, { color: '#8e8a84' });
      k.box('wood', 1.16, 0.075, 0.52, 0, 1.02, 0.02, { color: '#c7a98a', bevel: 0.016 });
      masonry(k, 0.82, 0.62, 0.38, 0, 1.095, z - 0.03, { row: 0.155, stone: 0.27 });
      logs(k, 0, 0.09, 0, 0.36, 0.035, 4, lit);
      for (const s of [-1, 1]) k.rod('iron', [s * 0.17, 0.07, 0.17], [s * 0.17, 0.22, 0.17], 0.012).ball('iron', 0.02, s * 0.17, 0.235, 0.17, { sides: 6 });
      if (lit) k.flame(0, 0.13, 0, 0.42).flame(-0.11, 0.12, 0.03, 0.26).flame(0.12, 0.12, 0.02, 0.29);
      else k.ball('dirt', [0.2, 0.04, 0.13], 0, 0.08, 0, { color: '#6c6866' });
      candle(k, -0.42, 1.096, 0.1, 0.1, 0.02);
      candle(k, -0.35, 1.096, 0.13, 0.06, 0.02);
      k.lathe('bronze', [[0, 0], [0.035, 0], [0.05, 0.05], [0.02, 0.09], [0.034, 0.13], [0, 0.12]], 0.4, 1.096, 0.1, { sides: 10 });
    },
  },
  rug: {
    shadeTo: 0,
    draw: (k) => {
      const [w, d] = [1.72, 1.18];
      k.dye('#8f2c33', () => k.box('velvet', w, 0.012, d, 0, 0, 0, { color: WHITE, bevel: 0 }));
      const frame = (mw: number, md: number, t: number, y: number, color: Tint) => {
        for (const s of [-1, 1]) {
          chip(k, 'velvet', mw, 0.004, t, 0, y, s * (md / 2 - t / 2), color);
          chip(k, 'velvet', t, 0.004, md - t * 2, s * (mw / 2 - t / 2), y, 0, color);
        }
      };
      frame(w - 0.08, d - 0.08, 0.035, 0.011, '#d9b566');
      frame(w - 0.3, d - 0.3, 0.02, 0.011, '#d9b566');
      const diamond = (r: number, y: number, color: Tint) => k.plate('velvet', [[-r * 1.5, 0], [0, -r], [r * 1.5, 0], [0, r]], 0.004, 0, y, 0, { rx: -Math.PI / 2, color });
      diamond(0.36, 0.013, '#d9b566');
      diamond(0.31, 0.016, '#233a5e');
      diamond(0.17, 0.019, '#d9b566');
      diamond(0.12, 0.022, '#8f2c33');
      for (let i = 0; i < 14; i++) for (const s of [-1, 1]) k.plate('velvet', [[-0.035, 0], [0, -0.03], [0.035, 0], [0, 0.03]], 0.004, -0.715 + i * 0.11, 0.013, s * (d / 2 - 0.112), { rx: -Math.PI / 2, color: i % 2 ? '#e8dcc0' : '#233a5e' });
      for (let i = 0; i < 30; i++) for (const s of [-1, 1]) chip(k, 'cloth', 0.06, 0.006, 0.012, s * (w / 2 + 0.03), 0, -d / 2 + 0.02 + (i / 29) * (d - 0.04), '#e8dcc0', k.range(-0.25, 0.25));
    },
  },
  wardrobe: {
    shadeTo: 0.3,
    draw: (k) => {
      const [w, h, d] = [0.86, 1.42, 0.4];
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.ball('wood', [0.045, 0.04, 0.045], x * (w / 2 - 0.06), 0.035, z * (d / 2 - 0.05), { color: DARK, sides: 8 });
      k.box('wood', w, h, d, 0, 0.06, 0, { color: WALNUT });
      k.box('wood', w + 0.06, 0.05, d + 0.05, 0, 0.06, 0.01, { color: WALNUT }).box('wood', w + 0.08, 0.05, d + 0.07, 0, h + 0.04, 0.01, { color: WALNUT });
      k.plate('wood', [[-0.46, 0], [0.46, 0], [0.4, 0.05], [0.2, 0.07], [0, 0.13], [-0.2, 0.07], [-0.4, 0.05]], 0.05, 0, h + 0.09, d / 2 - 0.01, { color: WALNUT, bevel: 0.01 });
      k.gem('gold', 0.025, 0.05, 0, h + 0.145, d / 2 + 0.02);
      for (const s of [-1, 1]) {
        k.box('wood', 0.38, 1.24, 0.025, s * 0.2, 0.14, d / 2 + 0.005, { color: '#c4a78c' });
        for (const [y, ph] of [[0.2, 0.46], [0.72, 0.58]]) {
          k.box('wood', 0.28, ph, 0.02, s * 0.2, y, d / 2 + 0.016, { color: DARK });
          k.box('wood', 0.22, ph - 0.06, 0.02, s * 0.2, y + 0.03, d / 2 + 0.024, { color: '#b99a7e', bevel: 0.012 });
        }
        k.ball('gold', 0.018, s * 0.035, 0.72, d / 2 + 0.035, { sides: 7 });
      }
    },
  },
  'weapon-rack': {
    shadeTo: 0.3,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.box('wood', 0.06, 0.05, 0.3, s * 0.42, 0, 0, { color: DARK });
        k.box('wood', 0.055, 0.98, 0.055, s * 0.42, 0.04, -0.04);
      }
      for (const [y, z] of [[0.18, 0.03], [0.74, -0.01]]) k.box('wood', 0.88, 0.055, 0.06, 0, y, z, { color: WALNUT });
      k.box('wood', 0.84, 0.03, 0.2, 0, 0.05, 0.04, { color: DARK });
      const lean: V3 = [-0.13, 0, 0];
      sword(k, -0.33, 0.08, 0.13, 0.78, lean);
      sword(k, -0.2, 0.08, 0.13, 0.68, lean, { guard: 'iron', grip: '#2f3a4a' });
      spear(k, -0.07, 0.08, 0.13, 1.08, lean);
      axe(k, 0.04, 0.08, 0.13, 0.76, lean);
      // A mace and a round shield.
      k.in([0.2, 0.08, 0.13], () => {
        k.rod('wood', [0, 0, 0], [0, 0.5, 0], 0.014).ball('iron', 0.05, 0, 0.54, 0, { sides: 9 });
        k.ring(6, 0.05, () => k.spike('iron', [0, 0.54, 0], [0, 0.54, 0.035], 0.014, WHITE, 4));
      }, lean);
      k.in([0.3, 0.42, 0.1], () => {
        k.dye('#2f5f8c', () => k.lathe('paint', [[0, 0.02], [0.1, 0.014], [0.17, 0], [0.16, -0.012], [0, 0.004]], 0, 0, 0, { color: WHITE, sides: 18 }));
        k.hoop('steel', 0.17, 0.011, 0, 0, 0, { sides: 18 }).ball('steel', [0.045, 0.03, 0.045], 0, 0.02, 0, { sides: 9 });
      }, [Math.PI / 2 - 0.16, 0, 0]);
    },
  },
  'armour-stand': {
    shadeTo: 0.3,
    draw: (k) => {
      k.ring(4, 0.12, () => k.beam('wood', [0, 0.05, -0.12], [0, 0.02, 0.1], 0.05, 0.05, DARK));
      k.rod('wood', [0, 0.03, 0], [0, 1.16, 0], 0.028);
      k.rod('wood', [-0.2, 0.98, 0], [0.2, 0.98, 0], 0.02);
      const flat: V3 = [1, 1, 0.72];
      k.in([0, 0, 0], () => {
        k.lathe('steel', [[0.12, 0.62], [0.135, 0.63], [0.125, 0.7], [0.165, 0.82], [0.175, 0.92], [0.14, 1], [0.07, 1.03], [0.06, 1.03]], 0, 0, 0, { sides: 16 });
        k.lathe('leather', [[0.128, 0.63], [0.135, 0.6], [0.14, 0.64]], 0, 0, 0, { color: '#4a2e1c', sides: 16 });
        k.ring(7, 0.135, (i) => k.box('steel', 0.1, 0.17, 0.014, 0, 0.45, 0.012, { rx: -0.16, color: i % 2 ? '#e2e2e2' : WHITE, bevel: 0.005 }));
        k.hoop('gold', 0.13, 0.008, 0, 0.64, 0, { sides: 16 });
      }, 0, flat);
      for (const s of [-1, 1]) {
        k.ball('steel', [0.075, 0.055, 0.075], s * 0.185, 0.97, 0, { sides: 11 }).hoop('gold', 0.072, 0.006, s * 0.19, 0.955, 0, { sides: 12 });
        k.lathe('steel', [[0.036, 0], [0.046, 0.16], [0.04, 0.17]], s * 0.205, 0.74, 0, { sides: 9 });
      }
      k.gem('gold', 0.022, 0.05, 0, 0.88, 0.125);
      // Helmet with a comb and a slit to look through.
      k.in([0, 1.12, 0], () => {
        k.lathe('steel', [[0.072, 0], [0.085, 0.01], [0.085, 0.1], [0.065, 0.165], [0.03, 0.195], [0, 0.2]], 0, 0, 0, { sides: 14 });
        k.box('paint', 0.11, 0.018, 0.02, 0, 0.09, 0.075, { color: '#111111', bevel: 0 });
        k.box('steel', 0.012, 0.13, 0.02, 0, 0, 0.082);
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.ball('paint', 0.005, s * (0.02 + i * 0.012), 0.045, 0.082, { color: '#111111', sides: 4 });
        k.dye('#a3262c', () => k.tube('velvet', [[0, 0.19, 0.06], [0, 0.27, 0.01], [0, 0.23, -0.09], [0, 0.07, -0.15]], [0.012, 0.026, 0.032, 0.008], WHITE, { sides: 6 }));
      });
      k.add('leather', lathe([[0.03, 0], [0.034, 0.02], [0.03, 0.04]], 8), '#4a2e1c');
      studs(k, 4, 0.16, 0, 0.71, 0.105, 0.007, 'gold');
    },
  },
};
