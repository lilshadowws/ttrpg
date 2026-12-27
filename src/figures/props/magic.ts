/** Magic things and treasure. */

import { flatNormals, mixed, shade, type Kit, type Tint, type V3 } from './kit';
import { book, bottle, candle, chip, coins, DARK, flask, WHITE } from './bits';
import { plinth } from './dungeon';
import type { PropModel } from './index';
import { barrel } from './containers';

const TAU = Math.PI * 2;
const PALE = '#e6e0d5';

/** Signs of an old alphabet, drawn as strokes in a box from -1 to 1. */
const SIGNS: readonly (readonly [number, number, number, number])[][] = [
  [[0, -1, 0, 1], [0, 1, 0.7, 0.4], [0, 0.4, 0.7, -0.2]],
  [[-0.5, -1, -0.5, 1], [-0.5, 1, 0.5, 0.2], [0.5, 0.2, 0.5, -1]],
  [[0, -1, 0, 1], [0, 1, 0.6, 0.4], [0, 1, -0.6, 0.4]],
  [[-0.5, -1, 0.5, 1], [0.5, -1, -0.5, 1]],
  [[0, -1, 0, 1], [0, 0.3, 0.7, -0.3], [0, 0.3, -0.7, -0.3]],
  [[-0.5, -1, -0.5, 1], [0.5, -1, 0.5, 1], [-0.5, 0.4, 0.5, -0.4]],
  [[0, 1, -0.6, 0], [-0.6, 0, 0, -1], [0, -1, 0.6, 0], [0.6, 0, 0, 1]],
  [[-0.4, 1, -0.4, -1], [-0.4, 0.2, 0.5, 0.8], [-0.4, 0.2, 0.5, -0.8]],
];

/** A sign lying flat on the ground (or standing, when `up`). */
function sign(k: Kit, x: number, y: number, z: number, s: number, turn: number, material: 'glow' | 'shine' | 'paint', color: Tint, up = false) {
  k.in([x, y, z], () => {
    for (const [x0, y0, x1, y1] of k.pick(SIGNS)) {
      const len = Math.hypot(x1 - x0, y1 - y0) * s;
      const mid: V3 = up ? [((x0 + x1) / 2) * s, ((y0 + y1) / 2) * s, 0] : [((x0 + x1) / 2) * s, 0, (-(y0 + y1) / 2) * s];
      const a = Math.atan2(y1 - y0, x1 - x0);
      k.in(mid, () => chip(k, material, len + s * 0.16, up ? s * 0.18 : 0.004, up ? 0.008 : s * 0.18, 0, up ? -s * 0.09 : 0, 0, color), up ? [0, 0, a] : a);
    }
  }, turn);
}

/** A thin flat ring on the ground. */
function band(k: Kit, material: 'glow' | 'shine' | 'paint' | 'gold', r: number, w: number, y: number, color: Tint, sides = 56) {
  k.lathe(material, [[r + w / 2, y], [r - w / 2, y + 0.0005]], 0, 0, 0, { color, sides });
}

/** A five-pointed star with a raised middle. */
function starShape(k: Kit, material: 'glow' | 'shine' | 'gold' | 'crystal', r: number, thick: number, color: Tint) {
  const p: number[] = [0, 0, thick, 0, 0, -thick];
  const idx: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    const q = i % 2 ? r * 0.47 : r;
    p.push(Math.sin(a) * q, Math.cos(a) * q, 0);
  }
  for (let i = 0; i < 10; i++) {
    const [a, b] = [2 + i, 2 + ((i + 1) % 10)];
    idx.push(0, b, a, 1, a, b);
  }
  k.add(material, flatNormals(p, idx), color);
}

/** Half of a heart shape seen from the front, mirrored to a whole one, with cut faces. */
function heartShape(k: Kit, r: number, color: Tint) {
  const rim: [number, number][] = [[0, 0.52], [0.3, 0.9], [0.68, 0.88], [0.95, 0.52], [0.9, 0.08], [0.5, -0.5], [0, -1]];
  const outline = [...rim, ...rim.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
  const n = outline.length;
  const p: number[] = [0, 0.05 * r, 0.42 * r, 0, 0.05 * r, -0.42 * r];
  const idx: number[] = [];
  for (const [x, y] of outline) p.push(x * r, y * r, 0);
  for (const s of [1, -1]) for (const [x, y] of outline) p.push(x * 0.6 * r, (y * 0.6 + 0.02) * r, s * 0.33 * r);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b, c, d, e, f] = [2 + i, 2 + j, 2 + n + i, 2 + n + j, 2 + 2 * n + i, 2 + 2 * n + j];
    // The outline runs clockwise seen from the front.
    idx.push(a, d, b, a, c, d, c, 0, d, a, b, f, a, f, e, e, f, 1);
  }
  k.add('crystal', flatNormals(p, idx), color);
}

export const magic: Record<string, PropModel> = {
  portal: {
    shadeTo: 0.3,
    draw: (k) => {
      const on = k.state !== 'closed';
      const c: Tint = '#a39cae';
      k.box('stone', 1.2, 0.1, 0.44, 0, 0, 0, { color: c }).box('stone', 0.94, 0.07, 0.36, 0, 0.1, 0, { color: shade(c, 0.9) });
      const [cy, rx, ry] = [1.16, 0.47, 0.88];
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU;
        const tilt = Math.atan2(Math.sin(a) * ry, Math.cos(a) * rx);
        k.in([Math.sin(a) * rx, cy + Math.cos(a) * ry, 0], () => {
          k.box('stone', 0.26 + 0.06 * Math.abs(Math.sin(a)), 0.17, 0.24, 0, -0.085, 0, { color: shade(c, k.range(0.78, 1.08)), bevel: 0.02, taper: 1.12 });
          for (const s of [1, -1]) sign(k, 0, 0, s * 0.125, 0.045, s > 0 ? 0 : Math.PI, on ? 'glow' : 'paint', on ? '#a066ff' : '#3a3446', true);
        }, [0, 0, -tilt]);
      }
      k.gem('crystal', 0.07, 0.2, 0, cy + ry + 0.14, 0, { color: on ? '#a066ff' : '#5a5468' });
      for (const s of [-1, 1]) k.gem('crystal', 0.05, 0.24, s * 0.5, 0.14, 0.1, { color: on ? '#7f7bff' : '#5a5468', rz: -s * 0.25 });
      if (!on) return;
      // A whirlpool of light, deeper towards the middle.
      k.in([0, cy, 0], () => {
        const p: number[] = [];
        const nrm: number[] = [];
        const col: V3[] = [];
        const idx: number[] = [];
        const [rings, seg] = [12, 40];
        for (let r = 0; r <= rings; r++) {
          const t = r / rings;
          for (let i = 0; i <= seg; i++) {
            const a = (i / seg) * TAU;
            p.push(Math.sin(a) * rx * 0.86 * t, Math.cos(a) * ry * 0.9 * t, 0);
            nrm.push(0, 0, 1);
            const arm = 0.5 + 0.5 * Math.sin(a * 3 + (1 - t) * 9);
            const k1 = mixed(mixed('#1c0a4a', '#7a3cff', arm * t), '#d6b8ff', (1 - t) ** 3 * 0.9 + arm ** 6 * 0.35 * t);
            col.push(k1 as V3);
          }
        }
        for (let r = 1; r <= rings; r++) for (let i = 1; i <= seg; i++) {
          const b = r * (seg + 1) + i;
          idx.push(b - seg - 2, b - 1, b - seg - 1, b - seg - 1, b - 1, b);
        }
        // Each ring segment gets its own colour through small pieces.
        paintSheet(k, p, nrm, col, idx);
      });
    },
  },
  'magic-circle': {
    versions: 3,
    shadeTo: 0,
    draw: (k) => {
      const on = k.state !== 'dormant';
      const m = on ? 'glow' : 'paint';
      const c: Tint = on ? '#ff3f78' : '#4a2a36';
      const y = 0.008;
      for (const [r, w] of [[1.34, 0.028], [1.27, 0.01], [1.02, 0.02], [0.42, 0.018]]) band(k, m, r, w, y, c);
      const points = k.pick([5, 6, 7]);
      const skip = points === 5 ? 2 : points === 6 ? 2 : 3;
      for (let i = 0; i < points; i++) {
        const [a, b] = [(i / points) * TAU, ((i + skip) / points) * TAU];
        const [p, q]: [V3, V3] = [[Math.sin(a) * 1.01, 0, Math.cos(a) * 1.01], [Math.sin(b) * 1.01, 0, Math.cos(b) * 1.01]];
        k.in([(p[0] + q[0]) / 2, y - 0.004, (p[2] + q[2]) / 2], () => chip(k, m, 0.018, 0.004, Math.hypot(p[0] - q[0], p[2] - q[2]), 0, 0, 0, c), Math.atan2(p[0] - q[0], p[2] - q[2]));
        k.in([p[0] * 1.0, 0, p[2]], () => {
          k.lathe(m, [[0.1, y + 0.002], [0.084, y + 0.0025]], 0, 0, 0, { color: c, sides: 20 });
          sign(k, 0, y, 0, 0.05, a, m, c);
        });
      }
      for (let i = 0; i < 22; i++) {
        const a = ((i + 0.5) / 22) * TAU;
        sign(k, Math.sin(a) * 1.145, y - 0.004, Math.cos(a) * 1.145, 0.055, a + Math.PI, m, c);
      }
      sign(k, 0, y - 0.004, 0, 0.22, 0, m, c);
      for (let i = 0; i < 5; i++) candle(k, Math.sin((i / 5) * TAU + 0.3) * 1.36, 0, Math.cos((i / 5) * TAU + 0.3) * 1.36, k.range(0.06, 0.14), 0.026, on);
    },
  },
  orb: {
    shadeTo: 0.3,
    draw: (k) => {
      k.lathe('stone', [[0, 0], [0.25, 0], [0.25, 0.06], [0.2, 0.09], [0.1, 0.16], [0.08, 0.5], [0.1, 0.72], [0.17, 0.8], [0.2, 0.86], [0, 0.86]], 0, 0, 0, { sides: 8, color: PALE });
      k.hoop('gold', 0.105, 0.014, 0, 0.5, 0, { sides: 14 });
      k.ring(4, 0.13, () => k.tube('gold', [[0, 0.85, 0], [0, 0.94, 0.05], [0, 1.05, 0.03]], [0.022, 0.018, 0.006], WHITE, { sides: 6 }));
      k.ball('glass', 0.165, 0, 1.04, 0, { color: '#bfe6ff', sides: 20 });
      k.ball('glow', 0.06, 0, 1.04, 0, { color: '#4fb0ff', sides: 12 });
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const h = 1 - (2 * (i + 0.5)) / 9;
        const s = Math.sqrt(1 - h * h) * 0.12;
        k.tube('shine', [[0, 1.04, 0], [Math.cos(a + 0.6) * s * 0.6, 1.04 + h * 0.07, Math.sin(a + 0.6) * s * 0.6], [Math.cos(a) * s, 1.04 + h * 0.12, Math.sin(a) * s]], [0.02, 0.011, 0.003], '#6fc4ff', { sides: 5 });
      }
    },
  },
  'rune-stone': {
    versions: 3,
    shadeTo: 0.4,
    draw: (k) => {
      const on = k.state !== 'dormant';
      k.rock('stone', 0.66, 1.35, 0.42, 0, -0.04, 0, { rough: 0.34, detail: 3, color: '#c6c8cc' });
      for (let i = 0; i < 7; i++) k.rock('stone', 0.16, 0.12, 0.15, Math.cos(i * 0.9) * 0.33, 0, Math.sin(i * 0.9) * 0.25, { ry: i, detail: 1 });
      for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
        const y = 0.34 + i * 0.22;
        const z = 0.215 * Math.sqrt(Math.max(0.05, 1 - ((y - 0.53) / 0.72) ** 2)) + 0.004;
        sign(k, k.range(-0.03, 0.03), y, s * z, 0.075, s > 0 ? 0 : Math.PI, on ? 'glow' : 'paint', on ? '#2fd6a4' : '#3b4442', true);
      }
      k.leaves('leaf', [0.18, 0.12, 0.16], [0.14, 0.12, 0.08], 46, 0.08, ['#6d8c3c', '#557532', '#87a24a']);
    },
  },
  'floating-crystal': {
    shadeTo: 0.3,
    draw: (k) => {
      k.lathe('stone', [[0, 0], [0.3, 0], [0.3, 0.07], [0.24, 0.1], [0.2, 0.2], [0.23, 0.24], [0.23, 0.29], [0, 0.29]], 0, 0, 0, { sides: 6, color: '#c9c6d2' });
      band(k, 'glow', 0.16, 0.02, 0.292, '#3fd8f0', 24);
      k.ring(6, 0.232, () => sign(k, 0, 0.15, 0.012, 0.035, 0, 'glow', '#3fd8f0', true), Math.PI / 6);
      k.move('float', [0, 1.12, 0], 'y', 1.3, () => {
        k.gem('crystal', 0.17, 0.95, 0, -0.14, 0, { color: '#6fe6ff' });
        for (let i = 0; i < 3; i++) k.gem('crystal', 0.045, 0.2, Math.cos((i / 3) * TAU) * 0.3, -0.05 + i * 0.07, Math.sin((i / 3) * TAU) * 0.3, { color: '#9aeeff', rz: 0.2 });
        k.hoop('gold', 0.235, 0.01, 0, 0, 0, { rx: 0.3, sides: 26 }).hoop('gold', 0.27, 0.007, 0, 0, 0, { rx: -0.35, rz: 0.3, sides: 26 });
      });
    },
  },
  'potion-table': {
    shadeTo: 0.3,
    draw: (k) => {
      const h = 0.54;
      k.box('wood', 1.1, 0.05, 0.58, 0, h, 0, { color: '#c9ad8c', bevel: 0.012 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood', 0.07, h, 0.07, x * 0.48, 0, z * 0.23, { color: DARK });
      k.box('wood', 0.94, 0.03, 0.46, 0, 0.14, 0, { color: DARK });
      const y = h + 0.051;
      k.box('wood', 1.02, 0.03, 0.14, 0, y + 0.25, -0.2, { color: DARK });
      for (const s of [-1, 1]) k.box('wood', 0.03, 0.27, 0.14, s * 0.49, y, -0.2, { color: DARK });
      for (let i = 0; i < 7; i++) (i % 3 === 1 ? bottle : flask)(k, -0.42 + i * 0.14, y + 0.281, -0.2, i % 3 === 1 ? 0.15 : k.range(0.95, 1.35));
      for (let i = 0; i < 5; i++) flask(k, -0.4 + i * 0.2 + k.range(-0.03, 0.03), y, -0.19, k.range(0.9, 1.3));
      // The still: a flask over a flame, a coil, a jar.
      k.in([-0.24, y, 0.08], () => {
        k.ring(3, 0.055, () => k.rod('iron', [0, 0, 0.02], [0, 0.11, 0], 0.006));
        k.hoop('iron', 0.055, 0.006, 0, 0.11, 0, { sides: 12 });
        k.lathe('shine', [[0, 0.115], [0.06, 0.13], [0.075, 0.17], [0.06, 0.205], [0, 0.206]], 0, 0, 0, { color: '#2a8c4a', sides: 14 });
        k.lathe('glass', [[0.076, 0.165], [0.064, 0.21], [0.02, 0.25], [0.02, 0.32]], 0, 0, 0, { sides: 14, color: '#d8f0ff' });
        k.tube('bronze', [[0, 0.32, 0], [0.06, 0.38, 0], [0.16, 0.33, 0], [0.2, 0.27, 0.02], [0.24, 0.25, -0.02], [0.2, 0.22, 0], [0.24, 0.19, 0], [0.22, 0.14, 0]], [0.013, 0.012, 0.01, 0.009, 0.009, 0.009, 0.009, 0.008], WHITE, { sides: 6, steps: 3 });
        candle(k, 0, 0, 0, 0.045, 0.018);
        flask(k, 0.22, 0, 0, 1.25, '#d85ad0');
      });
      book(k, 0.33, y, 0.1, 0.4, { color: '#4a2a5c' });
      k.in([0.1, y, 0.14], () => k.lathe('stone', [[0, 0], [0.04, 0], [0.06, 0.06], [0.05, 0.06], [0, 0.025]], 0, 0, 0, { sides: 12 }).rod('stone', [0.01, 0.03, 0], [0.06, 0.12, 0.02], 0.014, 0.01));
      for (let i = 0; i < 4; i++) k.gem('crystal', 0.018, 0.06, 0.17 + i * 0.03, y + 0.01, 0.21 - i * 0.02, { color: k.pick(['#8f7bff', '#5fd8ff', '#ff7ab0']), rz: k.range(-1, 1) });
      k.in([0.3, 0.17, 0.02], () => k.ball('cloth', [0.12, 0.09, 0.1], 0, 0.08, 0, { color: '#cdb48a', sides: 10 }));
      k.in([-0.3, 0.17, 0], () => barrel(k, 0.24, 0.1));
    },
  },
  'sword-in-stone': {
    shadeTo: 0.3,
    draw: (k) => {
      k.rock('stone', 0.86, 0.5, 0.74, 0, -0.06, 0, { rough: 0.3, detail: 3 });
      for (let i = 0; i < 8; i++) k.rock('stone', 0.2, 0.14, 0.18, Math.cos(i * 0.785) * 0.4, 0, Math.sin(i * 0.785) * 0.36, { ry: i, detail: 1 });
      // The blade glimmers where it enters the stone.
      k.in([0, 1.2, 0], () => {
        k.plate('steel', [[-0.042, -0.24], [0.042, -0.24], [0.036, -0.86], [-0.036, -0.86]], 0.022, 0, 0, 0, { bevel: 0.008 });
        k.box('shine', 0.012, 0.5, 0.026, 0, -0.76, 0, { color: '#7fb8e8', bevel: 0 });
        k.tube('gold', [[-0.17, -0.19, 0], [-0.09, -0.235, 0], [0, -0.225, 0], [0.09, -0.235, 0], [0.17, -0.19, 0]], [0.016, 0.024, 0.03, 0.024, 0.016], WHITE, { sides: 7 });
        k.rod('leather', [0, -0.21, 0], [0, -0.03, 0], 0.02, 0.018, '#2c4a7a', 8);
        for (let i = 0; i < 4; i++) k.hoop('gold', 0.02, 0.004, 0, -0.18 + i * 0.045, 0, { sides: 9 });
        k.ball('gold', 0.034, 0, 0, 0, { sides: 10 });
        k.gem('crystal', 0.024, 0.05, 0, -0.225, 0.028, { color: '#5fc8ff' });
        k.gem('crystal', 0.024, 0.05, 0, -0.225, -0.028, { color: '#5fc8ff' });
      }, [0.06, 0.3, -0.05]);
      band(k, 'shine', 0.075, 0.02, 0.405, '#5fa8e8', 16);
      k.leaves('leaf', [-0.22, 0.16, 0.24], [0.2, 0.12, 0.1], 70, 0.09, ['#6d8c3c', '#557532', '#87a24a']);
      k.leaves('leaf', [0.26, 0.09, 0.26], [0.12, 0.06, 0.08], 26, 0.05, ['#ffffff', '#f4d35e', '#8fb4f0', '#6d9c48']);
    },
  },
  telescope: {
    shadeTo: 0.3,
    draw: (k) => {
      k.ring(3, 0, () => {
        k.beam('wood', [0, 0.72, 0.03], [0, 0, 0.38], 0.045, 0.045, '#c9ad8c');
        k.ball('bronze', 0.028, 0, 0.02, 0.375, { sides: 7 });
        k.rod('bronze', [0, 0.3, 0.02], [0, 0.32, 0.22], 0.008);
      });
      k.lathe('bronze', [[0, 0.7], [0.08, 0.7], [0.085, 0.74], [0.04, 0.77], [0.035, 0.84], [0, 0.84]], 0, 0, 0, { sides: 14 });
      k.in([0, 0.92, 0], () => {
        k.hoop('bronze', 0.09, 0.014, 0, 0, 0, { rx: Math.PI / 2, ry: Math.PI / 2, sides: 18 });
        k.in([0, 0, 0], () => {
          k.lathe('bronze', [[0, -0.52], [0.03, -0.52], [0.03, -0.46], [0.042, -0.45], [0.042, -0.2]], 0, 0, 0, { sides: 16 });
          k.lathe('leather', [[0.055, -0.22], [0.055, 0.2]], 0, 0, 0, { sides: 16, color: '#6b3a26' });
          k.lathe('bronze', [[0.05, 0.18], [0.075, 0.2], [0.075, 0.52], [0.09, 0.53], [0.09, 0.58], [0.07, 0.58], [0.068, 0.5]], 0, 0, 0, { sides: 18 });
          k.lathe('shine', [[0.07, 0.555], [0, 0.565]], 0, 0, 0, { sides: 18, color: '#2f5f9a' });
          for (const y of [-0.22, 0, 0.19]) k.hoop('gold', 0.058, 0.007, 0, y, 0, { sides: 16 });
          k.rod('gold', [0.08, -0.4, 0], [0.08, 0.1, 0], 0.011).rod('gold', [0.05, -0.3, 0], [0.08, -0.3, 0], 0.007).rod('gold', [0.05, 0.02, 0], [0.08, 0.02, 0], 0.007);
        }, [0.85, 0.4, 0]);
      });
    },
  },
};

/** Triangles with a colour for each corner. */
function paintSheet(k: Kit, position: number[], normal: number[], color: V3[], index: number[]) {
  for (let i = 0; i < index.length; i += 6) {
    const quad = index.slice(i, i + 6);
    const used = [...new Set(quad)];
    const p = used.flatMap((v) => position.slice(v * 3, v * 3 + 3));
    const n = used.flatMap((v) => normal.slice(v * 3, v * 3 + 3));
    const mean = [0, 1, 2].map((c) => used.reduce((sum, v) => sum + color[v][c], 0) / used.length) as unknown as V3;
    const idx = quad.map((v) => used.indexOf(v));
    k.add('shine', { position: p, normal: n, index: idx }, mean);
    k.add('shine', { position: p.map((v, j) => (j % 3 === 2 ? v - 0.004 : v)), normal: n.map((v) => -v), index: idx.toReversed() }, mean);
  }
}

const JEWELS = ['#ff2f55', '#25c070', '#3f86ff', '#b45aff', '#ffb52e', '#e8f4ff'] as const;

export const treasure: Record<string, PropModel> = {
  'gold-pile': {
    versions: 4,
    shadeTo: 0.2,
    draw: (k) => {
      const lump = (r: number) => 0.31 * Math.max(0, 1 - (r / 0.5) ** 1.3);
      k.lathe('gold', [[0.52, -0.01], [0.42, 0.055], [0.3, 0.13], [0.18, 0.225], [0.08, 0.29], [0, 0.3]], 0, 0, 0, { sides: 22, color: '#d9b46a' });
      coins(k, 130, 0.52, (r) => lump(r) + 0.008);
      for (let i = 0; i < 12; i++) {
        const [a, r] = [k.random() * TAU, Math.sqrt(k.random()) * 0.42];
        k.gem('shine', k.range(0.022, 0.036), 0.06, Math.cos(a) * r, lump(r) + 0.02, Math.sin(a) * r, { color: shade(k.pick(JEWELS), 0.6), rz: k.range(-1, 1), ry: a });
      }
      // A goblet, a crown and a sword stick out.
      k.in([0.16, 0.2, 0.1], () => k.lathe('gold', [[0, 0], [0.05, 0], [0.05, 0.012], [0.012, 0.03], [0.012, 0.09], [0.05, 0.12], [0.058, 0.19], [0.052, 0.19], [0.04, 0.13], [0, 0.12]], 0, 0, 0, { sides: 12 }), [0.5, 0, -0.6]);
      k.in([-0.14, 0.24, 0.08], () => {
        k.lathe('gold', [[0.082, 0], [0.09, 0], [0.095, 0.045], [0.087, 0.045]], 0, 0, 0, { sides: 18 });
        k.ring(6, 0.09, () => k.plate('gold', [[-0.035, 0.03], [0.035, 0.03], [0, 0.1]], 0.008, 0, 0, 0).ball('shine', 0.012, 0, 0.022, 0.006, { color: '#c02a48', sides: 6 }));
      }, [0.25, 0.5, 0.35]);
      k.in([-0.05, 0.1, -0.16], () => k.plate('steel', [[-0.025, 0], [0.025, 0], [0.025, 0.38], [-0.025, 0.38]], 0.012, 0, 0, 0, { bevel: 0.004 }).box('gold', 0.17, 0.024, 0.03, 0, 0.38, 0).rod('leather', [0, 0.4, 0], [0, 0.51, 0], 0.014, 0.014, '#5a2a2a').ball('gold', 0.022, 0, 0.525, 0, { sides: 7 }), [-0.35, 0.3, 0.3]);
    },
  },
  gems: {
    versions: 5,
    shadeTo: 0,
    draw: (k) => {
      for (let i = 0; i < 7; i++) {
        const [a, r] = [i * 2.4, i ? k.range(0.06, 0.16) : 0];
        const s = k.range(0.032, 0.058);
        const color = shade(k.pick(JEWELS), 0.62);
        k.in([Math.cos(a) * r, s * 0.55, Math.sin(a) * r], () => {
          // A cut stone: table, crown and point.
          k.lathe('shine', [[0, -s * 0.9], [s, 0], [s * 0.96, s * 0.12], [s * 0.6, s * 0.42], [0, s * 0.42]], 0, 0, 0, { color, sides: 8 });
        }, [k.range(-0.7, 0.7), k.random() * 6, k.range(-0.7, 0.7)]);
      }
    },
  },
  relic: {
    shadeTo: 0.3,
    draw: (k) => {
      const y = plinth(k, 0.44, 0.52, 'marble', '#efe9de');
      k.dye('#7d1f2b', () => k.box('velvet', 0.3, 0.05, 0.3, 0, y, 0, { color: WHITE, bevel: 0.022 }));
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.ball('gold', 0.016, x * 0.15, y + 0.025, z * 0.15, { sides: 6 });
      k.move('float', [0, 0.98, 0], 'y', 1.1, () => {
        // A winged golden disc with a glowing heart.
        k.lathe('gold', [[0, -0.025], [0.1, -0.02], [0.13, 0], [0.1, 0.02], [0, 0.025]], 0, 0, 0, { rx: Math.PI / 2, sides: 24 });
        k.ball('glow', [0.05, 0.05, 0.036], 0, 0, 0, { color: '#ffc84a', sides: 12 });
        k.hoop('gold', 0.17, 0.01, 0, 0, 0, { rx: Math.PI / 2, sides: 28 });
        for (let i = 0; i < 12; i++) k.in([0, 0, 0], () => k.plate('gold', [[-0.014, 0.135], [0.014, 0.135], [0, i % 2 ? 0.2 : 0.24]], 0.01, 0, 0, 0), [0, 0, (i / 12) * TAU]);
      });
    },
  },
  'heart-container': {
    shadeTo: 0,
    draw: (k) => {
      band(k, 'shine', 0.2, 0.02, 0.01, '#c0304e', 32);
      band(k, 'shine', 0.14, 0.008, 0.01, '#c0304e', 32);
      k.move('float', [0, 0.56, 0], 'y', 1.6, () => {
        heartShape(k, 0.2, '#ff3f66');
        k.hoop('gold', 0.235, 0.009, 0, 0.0, 0, { rx: 0.25, sides: 26 });
        for (let i = 0; i < 4; i++) k.gem('glow', 0.012, 0.05, Math.cos(i * 1.57 + 0.4) * 0.27, 0.1 - i * 0.05, Math.sin(i * 1.57 + 0.4) * 0.27, { color: '#ff7a94' });
      });
    },
  },
  'star-shard': {
    shadeTo: 0,
    draw: (k) => {
      band(k, 'shine', 0.2, 0.02, 0.01, '#c89a30', 32);
      band(k, 'shine', 0.14, 0.008, 0.01, '#c89a30', 32);
      k.move('float', [0, 0.58, 0], 'y', 1.6, () => {
        starShape(k, 'shine', 0.24, 0.085, '#ffc23a');
        for (let i = 0; i < 5; i++) k.gem('glow', 0.012, 0.055, Math.cos(i * 1.257) * 0.3, -0.08 + i * 0.05, Math.sin(i * 1.257) * 0.3, { color: '#ffe48a' });
      });
    },
  },
};

