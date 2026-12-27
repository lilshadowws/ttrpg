/** Temples, shrines and graves. */

import { lathe } from '../sculpt/solids';
import { candle, chip, DARK, masonry, WHITE } from './bits';
import { carvedHead, plinth, robe } from './dungeon';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';
import type { PropMaterial } from './materials';

const TAU = Math.PI * 2;
const PALE = '#e6e0d5';

/** Rows of feathers on a raised wing. `s` is the side. */
function wing(k: Kit, material: PropMaterial, s: number, color: Tint) {
  const bone = (t: number): V3 => [s * (0.06 + Math.sin(t * 1.9) * 0.36), Math.sin(t * 2.4) * 0.52 + t * 0.12, -0.05 - t * 0.12];
  k.tube(material, [bone(0), bone(0.35), bone(0.7), bone(1)], [0.05, 0.045, 0.035, 0.02], color, { sides: 7 });
  for (const [row, count, size] of [[0, 12, 1], [1, 10, 0.62], [2, 8, 0.36]])
    for (let i = 0; i < count; i++) {
      const t = 0.12 + (i / (count - 1)) * 0.88;
      const [x, y, z] = bone(t);
      const l = size * (0.3 + 0.52 * Math.sin(t * 2.3) ** 1.2);
      const w = 0.05 + size * 0.025;
      const lean = s * (0.75 * (t - 0.32));
      k.plate(material, [[-w * 0.5, 0], [w * 0.5, 0], [w * 0.62, -l * 0.55], [w * 0.3, -l * 0.92], [0, -l], [-w * 0.45, -l * 0.85], [-w * 0.6, -l * 0.5]], 0.014, x, y, z + row * 0.016 + (i % 2) * 0.006, { rz: lean, color: shade(color, 0.86 + row * 0.06 + (i % 2) * 0.04) });
    }
}

function angel(k: Kit) {
  const m = 'marble' as const;
  const y = plinth(k, 0.72, 0.42, m, '#efe9de');
  k.in([0, y, 0], () => {
    robe(k, m, [[0.25, 0], [0.24, 0.03], [0.19, 0.35], [0.14, 0.72], [0.105, 0.88], [0.15, 1.06], [0.16, 1.14], [0.1, 1.23], [0.045, 1.26], [0.045, 1.33]], WHITE, 10, 0.1, 0.78);
    k.hoop(m, 0.112, 0.016, 0, 0.88, 0, { color: '#ddd6ca', sides: 14 });
    for (const s of [-1, 1]) {
      wingAt(k, m, s);
      // Hands folded before the chest.
      k.tube(m, [[s * 0.15, 1.13, 0], [s * 0.21, 0.93, 0.07], [s * 0.03, 0.98, 0.2]], [0.055, 0.052, 0.03], WHITE, { sides: 8 });
      k.cloth(m, (u, v) => [s * (0.2 - u * 0.09), 0.96 - v * 0.34 * (1 - u * 0.6), 0.06 + u * 0.09 + Math.sin(u * 9) * 0.008], 5, 4, 0.014, '#ece6dc');
    }
    k.ball(m, [0.024, 0.06, 0.03], 0, 1.03, 0.215, { sides: 8, rx: -0.3 });
    k.in([0, 1.3, 0.02], () => carvedHead(k, m, 0.082, WHITE, { hair: true }), [0.16, 0, 0]);
    k.hoop('gold', 0.105, 0.009, 0, 1.55, -0.02, { rx: 0.16, sides: 20 });
  });
}
const wingAt = (k: Kit, m: PropMaterial, s: number) => k.in([0, 1.02, -0.09], () => wing(k, m, s, '#f4efe6'));

/** A mound of earth with a few stones. */
function mound(k: Kit, w: number, h: number, d: number, z = 0) {
  k.ball('dirt', [w / 2, h, d / 2], 0, 0, z, { sides: 14 });
  for (let i = 0; i < 6; i++) k.rock('stone', 0.06, 0.05, 0.06, k.range(-0.45, 0.45) * w, h * 0.2, z + k.range(-0.4, 0.4) * d, { detail: 0 });
}

const MOSS = ['#6d8c3c', '#557532', '#87a24a'];

export const sacred: Record<string, PropModel> = {
  altar: {
    shadeTo: 0.3,
    draw: (k) => {
      k.box('marble', 1.2, 0.08, 0.7, 0, 0, 0, { color: '#efe9de', bevel: 0.014 });
      k.box('marble', 1, 0.48, 0.5, 0, 0.08, 0);
      for (const x of [-0.47, 0.47]) for (const z of [-0.23, 0.23]) k.lathe('marble', [[0.045, 0], [0.05, 0.03], [0.036, 0.06], [0.034, 0.42], [0.05, 0.46], [0.045, 0.48]], x, 0.08, z, { sides: 10, color: '#e2dbcf' });
      k.box('marble', 1.18, 0.08, 0.66, 0, 0.56, 0, { color: '#efe9de', bevel: 0.016 });
      k.dye('#f3efe6', () => {
        k.box('cloth', 0.5, 0.006, 0.67, 0, 0.641, 0, { color: WHITE, bevel: 0 });
        k.cloth('cloth', (u, v) => [(u - 0.5) * 0.5, 0.646 - v * (0.3 + 0.1 * (1 - Math.abs(u - 0.5) * 2)), 0.337 + Math.sin(u * 14) * 0.005 * v], 8, 5, 0.007, WHITE);
      });
      // A sun on the cloth.
      k.in([0, 0.46, 0.347], () => {
        k.lathe('gold', [[0, 0], [0.045, 0], [0.04, 0.008], [0, 0.01]], 0, 0, 0, { rx: Math.PI / 2, sides: 14 });
        for (let i = 0; i < 8; i++) k.in([0, 0, 0.004], () => k.plate('gold', [[-0.012, 0.052], [0.012, 0.052], [0, 0.09]], 0.007, 0, 0, 0), [0, 0, (i / 8) * TAU]);
      });
      for (const s of [-1, 1]) {
        k.lathe('gold', [[0, 0], [0.05, 0], [0.05, 0.012], [0.014, 0.03], [0.02, 0.08], [0.012, 0.13], [0.045, 0.15], [0.045, 0.16], [0, 0.158]], s * 0.46, 0.64, -0.08, { sides: 12 });
        candle(k, s * 0.46, 0.8, -0.08, 0.13, 0.021);
      }
      k.lathe('gold', [[0, 0], [0.05, 0], [0.05, 0.01], [0.012, 0.025], [0.012, 0.075], [0.05, 0.1], [0.06, 0.16], [0.054, 0.16], [0.044, 0.11], [0, 0.1]], 0, 0.647, -0.05, { sides: 14 });
      // An open book.
      k.in([0.24, 0.645, 0.1], () => {
        k.box('leather', 0.25, 0.012, 0.17, 0, 0, 0, { color: '#6d2a24', bevel: 0 });
        for (const s of [-1, 1]) k.cloth('paper', (u, v) => [s * u * 0.115, 0.016 + Math.sin(Math.min(1, u * 1.1 + 0.05) * Math.PI) * 0.02, (v - 0.5) * 0.155], 5, 1, 0.004, '#fff6df');
      }, -0.25);
    },
  },
  'blood-altar': {
    shadeTo: 0.35,
    draw: (k) => {
      const c: Tint = '#8a8088';
      k.box('stone', 1.2, 0.12, 0.72, 0, 0, 0, { color: c });
      for (const s of [-1, 1]) {
        k.box('stone', 0.24, 0.42, 0.5, s * 0.36, 0.12, 0, { color: shade(c, 0.85), taper: 1.16 });
        k.ball('bone', [0.075, 0.08, 0.085], s * 0.36, 0.36, 0.28, { sides: 10 }).box('bone', 0.075, 0.05, 0.05, s * 0.36, 0.25, 0.3);
        for (const e of [-1, 1]) k.ball('glow', 0.016, s * 0.36 + e * 0.028, 0.365, 0.355, { color: '#ff2a1a', sides: 6 });
        for (const z of [-1, 1]) k.tube('bone', [[s * 0.54, 0.6, z * 0.28], [s * 0.66, 0.72, z * 0.3], [s * 0.62, 0.92, z * 0.27]], [0.04, 0.03, 0.005], '#cfc3a8', { sides: 7 });
      }
      k.box('obsidian', 1.2, 0.12, 0.72, 0, 0.54, 0, { color: [2.4, 2.2, 2.4], bevel: 0.02 });
      // Blood runs in the groove and over the edge.
      const blood = '#7a0d10';
      k.hoop('paint', 0.23, 0.012, 0, 0.661, 0, { color: blood, sides: 28 });
      for (let i = 0; i < 5; i++) {
        const [a, b] = [(i / 5) * TAU + Math.PI, ((i + 2) / 5) * TAU + Math.PI];
        k.rod('paint', [Math.sin(a) * 0.23, 0.661, Math.cos(a) * 0.23], [Math.sin(b) * 0.23, 0.661, Math.cos(b) * 0.23], 0.009, 0.009, blood, 4);
      }
      k.ball('paint', [0.14, 0.008, 0.09], 0.02, 0.661, 0.22, { color: blood, sides: 12 });
      for (const [x, l] of [[-0.06, 0.2], [0.02, 0.36], [0.09, 0.15]]) k.tube('paint', [[x, 0.664, 0.3], [x, 0.63, 0.365], [x + 0.004, 0.66 - l, 0.364]], [0.02, 0.016, 0.015], blood, { sides: 6 });
      k.in([0.36, 0.672, -0.08], () => k.plate('steel', [[-0.015, 0], [0.015, 0], [0.028, 0.12], [0, 0.26], [-0.02, 0.12]], 0.01, 0, 0, 0, { rx: -Math.PI / 2, bevel: 0.003 }).rod('leather', [0, 0, 0.13], [0, 0, 0], 0.014, 0.014, '#2a1a1a').ball('gold', 0.02, 0, 0, 0.14, { sides: 7 }), 0.7);
      for (const x of [-0.44, -0.34, 0.5]) candle(k, x, 0.66, -0.2 + Math.abs(x) * 0.12, k.range(0.07, 0.15), 0.024);
      k.ball('paint', [0.24, 0.004, 0.11], 0.03, 0.002, 0.43, { color: blood, sides: 14 });
    },
  },
  shrine: {
    versions: 2,
    shadeTo: 0.35,
    draw: (k) => {
      for (let i = 0; i < 11; i++) k.rock('stone', 0.2, 0.15, 0.2, Math.cos(i * 0.571) * 0.28, 0, Math.sin(i * 0.571) * 0.25, { ry: i, detail: 1 });
      masonry(k, 0.46, 0.52, 0.4, 0, 0.04, 0, { row: 0.13, stone: 0.22, color: PALE });
      k.box('stone', 0.56, 0.06, 0.5, 0, 0.56, 0, { color: PALE });
      for (const s of [-1, 1]) k.box('stone', 0.07, 0.44, 0.34, s * 0.2, 0.62, -0.02, { color: PALE });
      k.box('stone', 0.4, 0.44, 0.05, 0, 0.62, -0.17, { color: '#b9b2a6' });
      // A little gabled roof.
      k.plate('stone', [[-0.32, 0], [0.32, 0], [0.32, 0.05], [0, 0.32], [-0.32, 0.05]], 0.46, 0, 1.06, -0.01, { color: PALE, bevel: 0.012 });
      for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) k.in([s * (0.07 + r * 0.115), 1.365 - r * 0.093, -0.18 + i * 0.115], () => chip(k, 'wood', 0.15, 0.018, 0.108, 0, 0, 0, shade('#a08876', k.range(0.8, 1.1))), [0, 0, -s * 0.66]);
      // The figure in its niche, flowers and offerings.
      k.in([0, 0.62, -0.03], () => {
        robe(k, 'gold', [[0.075, 0], [0.055, 0.12], [0.04, 0.18], [0.05, 0.22], [0.02, 0.25]], WHITE, 7, 0.08);
        k.ball('gold', 0.034, 0, 0.28, 0, { sides: 9 });
        k.hoop('gold', 0.05, 0.005, 0, 0.29, -0.02, { rx: Math.PI / 2, sides: 16 });
      });
      for (const x of [-0.19, 0.2]) candle(k, x, 0.62, 0.2, 0.06, 0.018);
      k.leaves('leaf', [-0.06, 0.65, 0.2], [0.09, 0.035, 0.04], 26, 0.05, ['#e86a8a', '#f4d35e', '#ffffff', '#6d9c48']);
      k.lathe('paint', [[0, 0], [0.035, 0], [0.06, 0.03], [0.055, 0.03], [0, 0.012]], 0.09, 0.62, 0.19, { color: '#8c4a3c', sides: 10 });
      k.leaves('leaf', [-0.2, 0.2, 0.2], [0.08, 0.16, 0.06], 34, 0.08, MOSS, { droop: 0.7 });
    },
  },
  'angel-statue': { draw: angel },
  'holy-font': {
    shadeTo: 0.3,
    draw: (k) => {
      k.lathe('marble', [[0, 0], [0.26, 0], [0.26, 0.05], [0.21, 0.08], [0.09, 0.14], [0.07, 0.3], [0.09, 0.46], [0.14, 0.52], [0.28, 0.66], [0.295, 0.74], [0.295, 0.79], [0.25, 0.79], [0.22, 0.72], [0, 0.7]], 0, 0, 0, { sides: 8, color: '#f4efe6' });
      k.ring(8, 0.283, () => k.gem('gold', 0.018, 0.05, 0, 0.715, 0, { sides: 4 }), Math.PI / 8);
      k.lathe('water', [[0.25, 0.755], [0, 0.757]], 0, 0, 0, { sides: 8, color: '#dff4ff' });
      k.lathe('shine', [[0.1, 0.7575], [0, 0.7585]], 0, 0, 0, { sides: 14, color: '#5fa8d0' });
      for (let i = 0; i < 4; i++) k.ball('paint', [0.03, 0.006, 0.03], Math.cos(i * 1.9) * 0.15, 0.76, Math.sin(i * 1.9) * 0.15, { color: '#ffffff', sides: 8 });
    },
  },
  bell: {
    shadeTo: 0.4,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.box('wood', 0.13, 0.1, 0.72, s * 0.46, 0, 0, { color: DARK });
        k.box('wood', 0.11, 1.68, 0.11, s * 0.46, 0.08, 0, { color: '#c9ad8c' });
        for (const z of [-1, 1]) k.beam('wood', [s * 0.46, 0.1, z * 0.32], [s * 0.46, 0.75, 0], 0.06, 0.06, DARK);
        k.beam('wood', [s * 0.44, 1.36, 0], [s * 0.2, 1.7, 0], 0.06, 0.06, DARK);
      }
      k.box('wood', 1.16, 0.13, 0.15, 0, 1.72, 0, { color: '#c9ad8c' });
      k.box('iron', 0.2, 0.17, 0.17, 0, 1.7, 0);
      k.hoop('iron', 0.06, 0.018, 0, 1.64, 0, { rx: Math.PI / 2, sides: 12 });
      k.lathe('bronze', [[0.3, 0.72], [0.36, 0.7], [0.375, 0.73], [0.36, 0.79], [0.29, 0.92], [0.245, 1.15], [0.225, 1.36], [0.17, 1.5], [0.06, 1.55], [0, 1.56]], 0, 0, 0, { sides: 28 });
      k.add('bronze', lathe([[0.05, 1.48], [0.2, 1.36], [0.225, 1.15], [0.27, 0.92], [0.33, 0.78], [0.33, 0.71]].reverse() as [number, number][], 24, 0.7), '#5a4030');
      for (const [y, r] of [[0.83, 0.345], [1.38, 0.225], [1.12, 0.254]]) k.hoop('gold', r, 0.012, 0, y, 0, { sides: 26 });
      k.ring(8, 0.262, () => k.gem('gold', 0.026, 0.09, 0, 1.0, 0.018, { sides: 4 }));
      k.rod('iron', [0, 1.45, 0], [0, 0.74, 0], 0.016).ball('iron', 0.07, 0, 0.7, 0, { sides: 11 });
      k.rod('cloth', [0, 0.65, 0], [0.02, 0.2, 0.03], 0.012, 0.014, '#d6c08e', 6);
    },
  },
  tapestry: {
    versions: 3,
    shadeTo: 0,
    draw: (k) => {
      // A pointed window of coloured glass in a stone frame.
      const [w, straight, tip] = [0.56, 0.95, 1.42];
      const y0 = 0.22;
      const arch = (grow: number): [number, number][] => {
        const r = w / 2 + grow;
        const side = Array.from({ length: 8 }, (_, i): [number, number] => {
          const t = i / 7;
          return [r * Math.cos(t * Math.PI * 0.5) ** 0.75, straight + (tip - straight + grow * 1.2) * Math.sin(t * Math.PI * 0.5)];
        });
        return [[r, -grow], ...side, ...side.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y]), [-r, -grow]];
      };
      k.plate('stone', arch(0.085), 0.09, 0, y0, 0.045, { color: PALE, bevel: 0.014, holes: [arch(0)] });
      const palette = k.pick([['#d8343c', '#2f6fd0', '#f0b23a', '#3fa860'], ['#7a4ad0', '#2fa7c4', '#f0b23a', '#d8547c'], ['#2f7fd0', '#58c0e0', '#ffd66a', '#5a4ac0']]);
      // Panes: a rose above, lozenges below, painted by place.
      const inside = (x: number, y: number) => {
        if (y < straight) return Math.abs(x) < w / 2 - 0.01;
        const t = Math.asin(Math.min(1, (y - straight) / (tip - straight)));
        return Math.abs(x) < (w / 2) * Math.cos(t) ** 0.75 - 0.01;
      };
      k.plate('shine', arch(-0.004), 0.008, 0, y0, 0.02, { color: shade(palette[1], 0.3) });
      const c: [number, number] = [0, 0.98];
      const pane = (pts: [number, number][], color: Tint, z = 0.03) => k.plate('shine', pts, 0.006, 0, y0, z, { color: shade(color, 0.55) });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const p = (r: number, d: number): [number, number] => [c[0] + Math.sin(a + d) * r, c[1] + Math.cos(a + d) * r];
        pane([p(0.06, 0), p(0.13, 0.3), p(0.205, 0.12), p(0.205, -0.12), p(0.13, -0.3)], palette[i % 2 ? 0 : 2]);
      }
      k.in([c[0], y0 + c[1], 0.034], () => k.lathe('shine', [[0, 0], [0.05, 0], [0.045, 0.008], [0, 0.01]], 0, 0, 0, { rx: Math.PI / 2, color: shade(palette[2], 0.7), sides: 14 }));
      const [dx, dy] = [0.14, 0.18];
      for (let r = 0; r < 9; r++) for (let i = -2; i <= 2; i++) {
        const [x, y] = [(i + (r % 2) * 0.5) * dx, 0.07 + r * dy * 0.5];
        if (y > 0.72 || !inside(Math.abs(x) + dx * 0.4, y)) continue;
        pane([[x - dx * 0.44, y], [x, y - dy * 0.44], [x + dx * 0.44, y], [x, y + dy * 0.44]], palette[(r + i + 8) % 4]);
      }
      k.in([c[0], y0 + c[1], 0.034], () => k.hoop('iron', 0.215, 0.01, 0, 0, 0, { rx: Math.PI / 2, sides: 24 }));
      k.box('stone', 0.76, 0.06, 0.15, 0, y0 - 0.13, 0.075, { color: PALE });
    },
  },
};

export const graves: Record<string, PropModel> = {
  gravestone: {
    versions: 4,
    shadeTo: 0.3,
    draw: (k) => {
      const c = shade(PALE, k.range(0.75, 0.98));
      const round = k.random() < 0.6;
      const h = k.range(0.52, 0.64);
      const top: [number, number][] = round
        ? Array.from({ length: 9 }, (_, i) => [Math.cos((i / 8) * Math.PI) * 0.19, h - 0.19 + Math.sin((i / 8) * Math.PI) * 0.19])
        : [[0.19, h - 0.12], [0.11, h - 0.1], [0.08, h], [-0.08, h], [-0.11, h - 0.1], [-0.19, h - 0.12]];
      k.box('stone', 0.5, 0.08, 0.22, 0, 0, -0.08, { color: shade(c, 0.9) });
      k.in([0, 0.05, -0.08], () => {
        k.plate('stone', [[0.19, 0], ...top, [-0.19, 0]], 0.1, 0, 0, 0, { color: c, bevel: 0.016 });
        for (let i = 0; i < 3; i++) chip(k, 'paint', [0.2, 0.26, 0.15][i], 0.016, 0.004, 0, h * 0.52 - i * 0.055, 0.05, '#54504a');
        k.plate('paint', [[-0.012, -0.045], [0.012, -0.045], [0.012, 0], [0.034, 0], [0.034, 0.02], [0.012, 0.02], [0.012, 0.045], [-0.012, 0.045], [-0.012, 0.02], [-0.034, 0.02], [-0.034, 0], [-0.012, 0]], 0.004, 0, h * 0.74, 0.051, { color: '#54504a' });
      }, [k.range(-0.08, 0.05), 0, k.range(-0.07, 0.07)]);
      mound(k, 0.42, 0.05, 0.3, 0.12);
      k.leaves('leaf', [-0.2, 0.05, 0.02], [0.08, 0.06, 0.06], 24, 0.07, MOSS);
      if (k.random() < 0.6) k.leaves('leaf', [0.1, 0.07, 0.12], [0.06, 0.03, 0.05], 18, 0.05, ['#e86a8a', '#ffffff', '#f4d35e', '#6d9c48']);
    },
  },
  'grave-cross': {
    versions: 3,
    shadeTo: 0.3,
    draw: (k) => {
      const c = shade(PALE, k.range(0.78, 0.98));
      k.box('stone', 0.42, 0.09, 0.28, 0, 0, -0.04, { color: shade(c, 0.9) }).box('stone', 0.32, 0.07, 0.2, 0, 0.09, -0.04, { color: c });
      k.in([0, 0.14, -0.04], () => {
        k.box('stone', 0.11, 0.78, 0.09, 0, 0, 0, { color: c, taper: 0.88 }).box('stone', 0.46, 0.11, 0.085, 0, 0.47, 0, { color: c });
        k.in([0, 0.525, 0], () => k.hoop('stone', 0.155, 0.025, 0, 0, 0, { rx: Math.PI / 2, color: c, sides: 20 }));
        k.lathe('stone', [[0, 0], [0.04, 0], [0.03, 0.02], [0, 0.026]], 0, 0.525, 0.045, { rx: Math.PI / 2, color: shade(c, 0.85), sides: 10 });
      }, [0, 0, k.range(-0.06, 0.06)]);
      k.leaves('leaf', [0.13, 0.12, 0.06], [0.08, 0.09, 0.05], 26, 0.07, MOSS);
    },
  },
  'open-grave': {
    shadeTo: 0,
    draw: (k) => {
      k.box('paint', 0.5, 0.006, 1.14, 0, 0, 0.02, { color: '#0a0705', bevel: 0 });
      // The walls of the hole are painted on, darker towards the middle.
      for (let i = 1; i < 4; i++) {
        const t = i / 4;
        k.box('dirt', 0.5 * t + 0.02, 0.0015, 1.14 - 0.5 * (1 - t), 0, 0.012 - i * 0.0016, 0.02, { color: shade(WHITE, 0.03 + 0.08 * t * t), bevel: 0 });
      }
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * TAU;
        const s = k.range(0.09, 0.15);
        k.rock('dirt', s, s * 0.6, s, Math.sin(a) * 0.29, 0, 0.02 + Math.cos(a) * 0.62, { ry: i, detail: 1, color: shade(WHITE, k.range(0.75, 1.05)) });
      }
      k.in([0.47, 0, 0.1], () => mound(k, 0.36, 0.2, 1.0));
      k.rod('wood', [0.45, 0.12, 0.1], [0.3, 0.86, -0.06], 0.014, 0.014, '#d8b98c', 7).rod('wood', [0.25, 0.855, -0.06], [0.35, 0.865, -0.06], 0.014);
      k.in([0.45, 0.14, 0.1], () => k.plate('iron', [[-0.07, 0.06], [0.07, 0.06], [0.065, -0.1], [0, -0.15], [-0.065, -0.1]], 0.012, 0, 0, 0, { rz: 0.2, rx: -0.2 }), 0);
      k.plate('stone', [[0.17, 0], [0.17, 0.36], [0.1, 0.47], [-0.1, 0.47], [-0.17, 0.36], [-0.17, 0]], 0.09, 0, 0, -0.68, { color: '#c4bdb0', bevel: 0.014 });
    },
  },
  coffin: {
    shadeTo: 0.2,
    draw: (k) => {
      const open = k.state === 'open';
      const outline = (g: number): [number, number][] => [[-0.15 - g, -0.58 - g], [0.15 + g, -0.58 - g], [0.27 + g, -0.24], [0.17 + g, 0.58 + g], [-0.17 - g, 0.58 + g], [-0.27 - g, -0.24]];
      const lay = { rx: Math.PI / 2 } as const;
      k.plate('wood', outline(0), 0.3, 0, 0.15, 0, { ...lay, color: '#8a6a58', bevel: 0.008, holes: open ? [outline(-0.03)] : [] });
      k.plate('wood', outline(0.015), 0.03, 0, 0.02, 0, { ...lay, color: '#6b5044' });
      k.plate('gold', outline(0.004), 0.018, 0, 0.27, 0, { ...lay, holes: [outline(-0.02)] });
      for (const s of [-1, 1]) for (const z of [-0.05, 0.3]) k.hoop('iron', 0.04, 0.008, s * (0.25 - z * 0.12), 0.15, z, { rz: Math.PI / 2, sides: 10 });
      const lid = () => {
        k.plate('wood', outline(0.02), 0.045, 0, 0.022, 0, { ...lay, color: '#9a7864', bevel: 0.01 });
        k.plate('wood', outline(-0.05), 0.03, 0, 0.055, 0, { ...lay, color: '#8a6a58', bevel: 0.01 });
        k.box('gold', 0.035, 0.012, 0.52, 0, 0.07, 0.0).box('gold', 0.22, 0.012, 0.035, 0, 0.07, -0.14);
      };
      if (!open) k.in([0, 0.3, 0], lid);
      else {
        k.dye('#8c1f2a', () => {
          k.plate('velvet', outline(-0.032), 0.05, 0, 0.09, 0, { ...lay, color: WHITE });
          k.ball('velvet', [0.13, 0.04, 0.09], 0, 0.14, -0.42, { color: '#e8d8d8', sides: 11 });
        });
        k.in([0.4, 0.02, 0.05], lid, [0, 0.12, 1.15]);
      }
    },
  },
  sarcophagus: {
    shadeTo: 0.35,
    draw: (k) => {
      const open = k.state === 'open';
      const c: Tint = '#f0e6d4';
      k.box('sandstone', 0.8, 0.1, 1.5, 0, 0, 0, { color: '#d9cfc0' });
      for (const s of [-1, 1]) {
        k.box('sandstone', 0.09, 0.4, 1.36, s * 0.305, 0.1, 0, { color: c }).box('sandstone', 0.54, 0.4, 0.09, 0, 0.1, s * 0.635, { color: c });
        for (let i = 0; i < 5; i++) k.box('sandstone', 0.02, 0.24, 0.17, s * 0.352, 0.18, -0.5 + i * 0.25, { color: '#c9b99c' }).gem('gold', 0.026, 0.08, s * 0.364, 0.29, -0.5 + i * 0.25, { sides: 4 });
      }
      k.box('paint', 0.54, 0.02, 1.2, 0, open ? 0.14 : 0.44, 0, { color: '#120d09', bevel: 0 });
      const lid = () => {
        k.box('sandstone', 0.78, 0.07, 1.46, 0, 0, 0, { color: c, bevel: 0.016 });
        // The one who sleeps inside, in gold and blue.
        k.ball('gold', [0.17, 0.09, 0.5], 0, 0.09, 0.15, { sides: 12 });
        k.ball('paint', [0.16, 0.1, 0.17], 0, 0.1, -0.45, { color: '#24508c', sides: 12 });
        k.ball('gold', [0.09, 0.09, 0.115], 0, 0.15, -0.45, { sides: 11 });
        for (const s of [-1, 1]) {
          k.ball('paint', [0.018, 0.012, 0.01], s * 0.035, 0.222, -0.47, { color: '#14100c', sides: 6 });
          k.tube('gold', [[s * 0.19, 0.1, -0.2], [s * 0.15, 0.17, -0.02], [-s * 0.07, 0.19, -0.13]], [0.045, 0.04, 0.032], WHITE, { sides: 7 });
        }
        for (let i = 0; i < 5; i++) k.box('paint', 0.3 - i * 0.03, 0.014, 0.03, 0, 0.172 - i * 0.008, 0.12 + i * 0.1, { color: i % 2 ? '#a3322c' : '#24508c' });
        k.rod('gold', [0.07, 0.2, -0.12], [0.16, 0.2, -0.32], 0.012).rod('gold', [-0.07, 0.2, -0.12], [-0.16, 0.2, -0.32], 0.012);
      };
      if (!open) k.in([0, 0.5, 0], lid);
      else {
        k.in([0.46, 0.18, 0.12], lid, [0, 0.16, -0.85]);
        k.ball('cloth', [0.13, 0.07, 0.42], -0.02, 0.2, 0.12, { color: '#d9cba4', sides: 11 }).ball('cloth', [0.075, 0.08, 0.09], -0.02, 0.23, -0.4, { color: '#d9cba4', sides: 10 });
        for (let i = 0; i < 7; i++) k.hoop('cloth', 0.115 - Math.abs(i - 2) * 0.008, 0.008, -0.02, 0.2, -0.2 + i * 0.1, { rx: Math.PI / 2 + 0.2, color: '#c4b48a', sides: 12 });
        for (const s of [-1, 1]) k.ball('glow', 0.012, -0.02 + s * 0.026, 0.292, -0.43, { color: '#5fe08a', sides: 6 });
      }
    },
  },
  crypt: {
    shadeTo: 0.6,
    draw: (k) => {
      const c: Tint = '#cfc9be';
      const [w, d, h] = [1.72, 1.84, 1.42];
      k.box('stone', 2, 0.12, 2.2, 0, 0, 0, { color: shade(c, 0.9) }).box('stone', 1.86, 0.1, 2.04, 0, 0.12, 0, { color: c });
      k.in([0, 0.22, -0.08], () => {
        k.box('stone', w - 0.1, h, d - 0.1, 0, 0, 0, { color: '#6e6a64', bevel: 0 });
        const side = (len: number, off: number, turn: number, front = false) =>
          k.in([0, 0, 0], () => {
            const rows = 5;
            const high = h / rows;
            for (let r = 0; r < rows; r++) {
              const n = Math.round(len / 0.36);
              for (let i = 0; i < n + (r % 2); i++) {
                const wide = len / n;
                const a = Math.max(-len / 2, -len / 2 + wide * (i - (r % 2) * 0.5));
                const b = Math.min(len / 2, -len / 2 + wide * (i + 1 - (r % 2) * 0.5));
                if (front && Math.abs((a + b) / 2) < 0.36 && r < 4) continue;
                k.box('stone', b - a - 0.012, high - 0.012, 0.1, (a + b) / 2, r * high, off - 0.05, { color: shade(c, k.range(0.8, 1.05)), bevel: 0.014 });
              }
            }
          }, turn);
        side(w, d / 2, 0, true);
        side(w, d / 2, Math.PI);
        side(d, w / 2, Math.PI / 2);
        side(d, w / 2, -Math.PI / 2);
        k.box('stone', w + 0.16, 0.11, d + 0.16, 0, h, 0, { color: c });
      });
      // Door of iron bars between two columns.
      const z = 0.86;
      k.box('paint', 0.62, 1.1, 0.02, 0, 0.22, z - 0.04, { color: '#0a0908', bevel: 0 });
      for (let i = 0; i < 7; i++) k.rod('iron', [-0.27 + i * 0.09, 0.22, z], [-0.27 + i * 0.09, 1.28 - Math.abs(i - 3) * 0.03, z], 0.013, 0.013, WHITE, 5);
      for (const y of [0.42, 1.0]) k.box('iron', 0.62, 0.03, 0.03, 0, y, z);
      k.box('stone', 0.86, 0.14, 0.18, 0, 1.3, z, { color: c });
      for (const s of [-1, 1]) {
        k.lathe('stone', [[0.12, 0], [0.12, 0.05], [0.085, 0.08], [0.075, 1.24], [0.11, 1.3], [0.13, 1.32], [0.13, 1.42]], s * 0.62, 0.22, z + 0.12, { color: c, sides: 14 });
        k.lathe('stone', [[0, 0], [0.07, 0], [0.05, 0.05], [0.09, 0.12], [0.07, 0.17], [0, 0.17]], s * 0.8, 0.22, z + 0.2, { color: c, sides: 12 });
        k.flame(s * 0.8, 0.38, z + 0.2, 0.12, '#7fd4a8');
      }
      k.plate('stone', [[-0.98, 0], [0.98, 0], [0, 0.52]], 0.24, 0, 1.75, z + 0.06, { color: c, bevel: 0.016 });
      k.in([0, 1.93, z + 0.2], () => {
        k.ball('bone', [0.085, 0.09, 0.06], 0, 0.02, 0, { sides: 10 }).box('bone', 0.075, 0.05, 0.05, 0, -0.1, 0.01);
        for (const s of [-1, 1]) k.ball('paint', 0.021, s * 0.032, 0.015, 0.05, { color: '#14100c', sides: 6 });
      });
      // The roof of long slabs.
      for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) k.in([s * (0.12 + r * 0.245), 2.27 - r * 0.13, -0.93 + i * 0.5], () => k.box('stone', 0.29, 0.05, 0.49, 0, -0.03, 0, { color: shade('#a8a298', k.range(0.8, 1.05)), bevel: 0.01 }), [0, 0, -s * 0.488 + s * 0.05]);
      k.box('stone', 0.14, 0.08, 2.02, 0, 2.28, -0.18, { color: c });
      k.box('stone', 0.07, 0.32, 0.07, 0, 2.26, z + 0.08, { color: c }).box('stone', 0.22, 0.07, 0.07, 0, 2.42, z + 0.08, { color: c });
      k.leaves('leaf', [-0.84, 0.9, 0.7], [0.08, 0.7, 0.25], 90, 0.11, MOSS, { droop: 0.8 });
      for (let i = 0; i < 2; i++) k.box('stone', 0.86, 0.07, 0.16, 0, i * 0.07, 1.14 - i * 0.05, { color: c });
    },
  },
};
