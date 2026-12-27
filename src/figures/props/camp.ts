/** Camps, tents and what an army leaves behind. */

import { lathe } from '../sculpt/solids';
import { chain, DARK, logs, WHITE } from './bits';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';

const TAU = Math.PI * 2;
const ROPE = '#d6c08e';

/** A peg with a rope to a point above. */
function guy(k: Kit, foot: V3, top: V3) {
  k.rod('cloth', top, [foot[0], foot[1] + 0.05, foot[2]], 0.006, 0.006, ROPE, 4);
  k.rod('wood', [foot[0], -0.02, foot[2]], [foot[0] * 1.03, 0.09, foot[2] * 1.03], 0.013, 0.015, DARK, 5);
}

function pennant(k: Kit, x: number, y: number, z: number, size: number) {
  k.cloth('sailcloth', (u, v) => [x + u * size, y - v * size * 0.55 * (1 - u) - u * size * 0.27 + Math.sin(u * 7) * 0.02, z + Math.sin(u * 6) * 0.05 * u], 10, 3, 0.006, WHITE);
}

export const camp: Record<string, PropModel> = {
  campfire: {
    versions: 2,
    shadeTo: 0,
    draw: (k) => {
      const lit = k.state !== 'out';
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * TAU;
        const s = k.range(0.11, 0.15);
        k.rock('stone', s, s * 0.8, s, Math.cos(a) * 0.29, 0, Math.sin(a) * 0.29, { ry: i, detail: 1, color: shade(WHITE, k.range(0.7, 1)) });
      }
      k.ball('dirt', [0.25, 0.03, 0.25], 0, 0, 0, { color: lit ? '#4a3c36' : '#77716c', sides: 12 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        k.rod('bark', [Math.cos(a) * 0.22, 0.03, Math.sin(a) * 0.22], [Math.cos(a + 0.4) * 0.03, 0.3 + k.range(-0.03, 0.05), Math.sin(a + 0.4) * 0.03], 0.034, 0.024, lit ? '#8a6a54' : '#3b3431', 7);
      }
      if (lit) {
        for (let i = 0; i < 12; i++) k.rock('glow', 0.06, 0.05, 0.06, k.range(-0.13, 0.13), 0.01, k.range(-0.13, 0.13), { color: k.pick(['#ff5a1a', '#ff8a2a', '#d63a0c']), detail: 0 });
        k.flame(0, 0.07, 0, 0.62).flame(0.09, 0.06, 0.04, 0.4).flame(-0.08, 0.06, 0.06, 0.42).flame(0.01, 0.06, -0.09, 0.38);
      }
    },
  },
  tent: {
    versions: 2,
    shadeTo: 0.4,
    draw: (k) => {
      const [w, h, l] = [0.72, 1.2, 1.6];
      for (const z of [-1, 1]) k.rod('wood', [0, 0, z * (l / 2 - 0.03)], [0, h + 0.13, z * (l / 2 - 0.03)], 0.026, 0.022, DARK);
      k.rod('wood', [0, h, -l / 2], [0, h, l / 2], 0.02, 0.02, DARK);
      k.dye('#b08a56', () => {
        for (const s of [-1, 1])
          k.cloth('sailcloth', (u, v) => {
            const uu = s > 0 ? 1 - u : u;
            const sag = Math.sin(uu * Math.PI) * 0.05 * Math.sin(v * Math.PI * 0.8);
            return [s * (0.015 + v * w - sag * 0.6), h + 0.02 - v * (h + 0.0) - Math.sin(uu * Math.PI) * 0.035 * (1 - v), (uu - 0.5) * (l + 0.06)];
          }, 14, 8, 0.012, WHITE);
        // The back is closed, the front flaps are tied open.
        k.plate('cloth', [[-w + 0.02, 0], [w - 0.02, 0], [0, h - 0.01]], 0.012, 0, 0, -l / 2 + 0.05, { color: '#d8d8d8' });
        for (const s of [-1, 1])
          k.cloth('sailcloth', (u, v) => {
            const uu = s > 0 ? 1 - u : u;
            const open = 0.42 + 0.58 * uu;
            return [s * v * w * open * 0.98, h - v * h + 0.005, l / 2 - 0.02 + (1 - uu) * v * 0.3 + Math.sin(uu * 9) * 0.02 * v];
          }, 7, 7, 0.012, '#e6e6e6');
      });
      for (const s of [-1, 1]) for (const z of [-0.7, 0, 0.7]) guy(k, [s * (w + 0.13), 0, z], [s * w * 0.62, h * 0.39, z]);
      k.box('leather', 0.44, 0.03, 1.1, 0, 0, -0.15, { color: '#8a5a3a' });
      k.ball('cloth', [0.17, 0.05, 0.1], 0, 0.06, -0.58, { color: '#e8dcc0', sides: 9 });
    },
  },
  pavilion: {
    shadeTo: 0.5,
    draw: (k) => {
      const n = 12;
      const r = 1.18;
      const [wall, top] = [1.25, 2.15];
      const ring = (a: number, rad: number, y: number): V3 => [Math.sin(a) * rad, y, Math.cos(a) * rad];
      for (let i = 0; i < n; i++) {
        const [a, b] = [((i - 0.5) / n) * TAU, ((i + 0.5) / n) * TAU];
        const door = i === 0;
        const strip = (draw: (color: Tint) => void) => (i % 2 ? draw('#efe6d2') : k.dye('#9c2f38', () => draw(WHITE)));
        strip((color) => {
          k.cloth('sailcloth', (u, v) => {
            const q = a + (b - a) * u;
            const rad = r * 1.06 * v ** 0.92 * (1 - Math.sin(u * Math.PI) * 0.02);
            return ring(q, rad + 0.02, top - (top - wall) * v ** 0.78);
          }, 3, 7, 0.012, color);
          // The edge hangs down in points.
          k.cloth('sailcloth', (u, v) => ring(a + (b - a) * u, r * 1.065 + 0.02, wall - v * (0.1 + Math.sin(u * Math.PI) * 0.09)), 6, 1, 0.012, color);
          if (!door) k.cloth('sailcloth', (u, v) => ring(a + (b - a) * u, r * (1 + v * 0.05) + Math.sin(u * TAU) * 0.012 * v, wall - v * wall), 4, 4, 0.012, color);
          else for (const s of [-1, 1]) k.cloth('sailcloth', (u, v) => {
            const uu = s > 0 ? u : 1 - u;
            const q = s * (b - 0.02 - (1 - uu) * (0.02 + 0.13 * (1 - Math.sin(Math.min(1, v * 1.3) * Math.PI) * 0.75)));
            return ring(q, r * (1 + v * 0.05) + 0.03 + Math.sin(uu * 12) * 0.018, wall - v * wall);
          }, 6, 6, 0.012, color);
        });
        if (i % 2 === 0 || n < 9) guy(k, [Math.sin(b) * (r + 0.32), 0, Math.cos(b) * (r + 0.32)], ring(b, r * 1.06, wall));
        k.rod('wood', ring(b, r, 0), ring(b, r, wall), 0.02, 0.02, DARK, 6);
      }
      k.rod('wood', [0, 0, 0], [0, top + 0.28, 0], 0.035, 0.022, DARK);
      k.lathe('gold', [[0.05, 0], [0.06, 0.03], [0.03, 0.08], [0, 0.1]], 0, top, 0, { sides: 12 }).ball('gold', 0.032, 0, top + 0.29, 0, { sides: 8 });
      k.dye('#9c2f38', () => pennant(k, 0.02, top + 0.26, 0, 0.34));
      k.box('velvet', 0.8, 0.01, 1.2, 0, 0, 0.45, { color: '#7a2c30', bevel: 0 });
    },
  },
  bedroll: {
    versions: 2,
    shadeTo: 0,
    draw: (k) => {
      k.box('leather', 0.48, 0.03, 0.98, 0, 0, 0, { color: '#8a6242', bevel: 0.012 });
      k.dye('#4c6b48', () =>
        k.cloth('cloth', (u, v) => {
          const x = (u - 0.5) * 0.46;
          return [x, 0.045 + Math.cos((u - 0.5) * Math.PI) * 0.045 + Math.sin(v * 15 + u * 4) * 0.006, -0.2 + v * 0.68];
        }, 10, 12, 0.02, WHITE),
      );
      k.box('cloth', 0.44, 0.02, 0.09, 0, 0.085, -0.2, { color: '#e6dcc4', bevel: 0.008 });
      k.ball('cloth', [0.17, 0.05, 0.09], 0, 0.07, -0.37, { color: '#e8dfca', sides: 11 });
      k.in([0.16, 0.02, 0.44], () => k.lathe('leather', [[0, 0], [0.05, 0], [0.05, 0.13], [0, 0.13]], 0, 0, 0, { rz: Math.PI / 2, color: '#5b3a24', sides: 10 }));
    },
  },
  'cooking-pot': {
    shadeTo: 0.2,
    draw: (k) => {
      for (let i = 0; i < 9; i++) k.rock('stone', 0.11, 0.09, 0.11, Math.cos((i / 9) * TAU) * 0.24, 0, Math.sin((i / 9) * TAU) * 0.24, { ry: i, detail: 1 });
      logs(k, 0, 0, 0, 0.3, 0.026, 4, true);
      k.flame(0, 0.06, 0, 0.26).flame(0.05, 0.05, 0.05, 0.18);
      const top: V3 = [0, 0.92, 0];
      k.ring(3, 0, () => k.rod('wood', [0, 0, 0.33], [0, 0.98, -0.03], 0.02, 0.016, '#c9a57c', 6));
      k.hoop('cloth', 0.035, 0.012, 0, 0.91, 0, { color: ROPE, sides: 8 });
      chain(k, top, [0, 0.52, 0], 0, 0.045);
      k.in([0, 0.3, 0], () => {
        k.lathe('iron', [[0, 0], [0.08, 0.01], [0.135, 0.07], [0.13, 0.15], [0.145, 0.165], [0.13, 0.17], [0.118, 0.14], [0, 0.13]], 0, 0, 0, { color: DARK, sides: 16 });
        k.lathe('paint', [[0.12, 0.145], [0, 0.147]], 0, 0, 0, { color: '#9a5a2a', sides: 14 });
        for (let i = 0; i < 7; i++) k.ball('paint', 0.016, Math.cos(i * 2.4) * 0.07, 0.147, Math.sin(i * 2.4) * 0.07, { color: k.pick(['#d8862e', '#7d9a3e', '#e6cf9a']), sides: 5 });
        k.tube('iron', [[-0.135, 0.15, 0], [-0.08, 0.24, 0], [0.08, 0.24, 0], [0.135, 0.15, 0]], [0.007, 0.007, 0.007, 0.007], WHITE, { sides: 5 });
        k.rod('wood', [0.04, 0.12, 0.03], [0.17, 0.31, 0.08], 0.009, 0.011);
      });
    },
  },
  totem: {
    versions: 3,
    shadeTo: 0.4,
    draw: (k) => {
      const colors = ['#b8402f', '#2f7a8c', '#d9a53a', '#4c7a3c', '#e8dcc0'];
      const h = 0.48;
      for (let i = 0; i < 3; i++) {
        const c = colors[(i + Math.floor(k.random() * 5)) % 5];
        const d = colors[(i + 2) % 5];
        k.in([0, i * h + 0.06, 0], () => {
          k.post('wood', 0.17, 0.165, h - 0.02, 0, 0, 0, { sides: 14, color: '#d8b48c' });
          k.lathe('paint', [[0.172, 0], [0.18, 0.015], [0.18, 0.035], [0.172, 0.05]], 0, h - 0.08, 0, { color: d, sides: 14 });
          // Brow, eyes, beak or teeth.
          k.box('wood', 0.3, 0.06, 0.1, 0, 0.29, 0.13, { color: c, bevel: 0.015 });
          for (const s of [-1, 1]) {
            k.in([s * 0.075, 0.24, 0.158], () => k.lathe('paint', [[0, 0], [0.045, 0], [0.04, 0.012], [0, 0.014]], 0, 0, 0, { rx: Math.PI / 2, color: '#f1e8d2', sides: 10 }).ball('paint', [0.018, 0.018, 0.01], 0, 0, 0.016, { color: '#191412', sides: 7 }));
            k.plate('wood', [[0, -0.06], [0.1, 0.0], [0.13, 0.12], [0.06, 0.09], [0, 0.1]], 0.04, s * 0.15, 0.2, 0, { ry: s > 0 ? 0 : Math.PI, color: c, bevel: 0.006 });
          }
          if (i === 1) {
            k.spike('wood', [0, 0.19, 0.13], [0, 0.13, 0.34], 0.055, d, 6);
          } else {
            k.box('paint', 0.19, 0.075, 0.06, 0, 0.08, 0.135, { color: '#5a1f1a' });
            for (let t = 0; t < 5; t++) k.spike('bone', [-0.075 + t * 0.0375, t % 2 ? 0.085 : 0.15, 0.165], [-0.075 + t * 0.0375, t % 2 ? 0.125 : 0.105, 0.17], 0.013, WHITE, 4);
            k.ball('wood', [0.035, 0.04, 0.04], 0, 0.205, 0.17, { color: d, sides: 8 });
          }
        });
      }
      const y = 3 * h + 0.05;
      for (const s of [-1, 1]) {
        k.plate('wood', [[0, 0], [0.18, 0.05], [0.44, 0.19], [0.4, 0.06], [0.42, -0.02], [0.33, -0.03], [0.3, -0.11], [0.2, -0.09], [0, -0.12]], 0.035, s * 0.1, y - 0.02, -0.02, { ry: s > 0 ? 0 : Math.PI, color: '#b8402f', bevel: 0.008 });
        k.tube('bone', [[s * 0.08, y + 0.08, 0], [s * 0.2, y + 0.18, 0], [s * 0.18, y + 0.36, 0.03]], [0.035, 0.026, 0.005], WHITE, { sides: 7 });
      }
      k.ball('bone', [0.12, 0.13, 0.14], 0, y + 0.1, 0.01, { sides: 11 }).box('bone', 0.1, 0.08, 0.1, 0, y - 0.05, 0.08);
      for (const s of [-1, 1]) k.ball('paint', 0.032, s * 0.048, y + 0.1, 0.12, { color: '#1b1512', sides: 8 });
      for (let i = 0; i < 6; i++) k.rock('stone', 0.18, 0.12, 0.16, Math.cos(i * 1.05) * 0.2, 0, Math.sin(i * 1.05) * 0.2, { ry: i, detail: 1 });
    },
  },
  'spike-barricade': {
    versions: 3,
    shadeTo: 0.25,
    draw: (k) => {
      k.rod('bark', [-0.5, 0.3, 0], [0.5, 0.32, 0], 0.05, 0.045, '#c9a884', 8);
      for (let i = 0; i < 7; i++) {
        const x = -0.42 + i * 0.14;
        const s = i % 2 ? 1 : -1;
        const l = k.range(0.92, 1.08);
        const [from, to]: [V3, V3] = [[x, 0, -s * 0.24], [x + k.range(-0.03, 0.03), 0.62 * l, s * 0.27 * l]];
        k.rod('wood', from, to, 0.032, 0.029, shade('#d8b48c', k.range(0.8, 1.05)), 7);
        const d: V3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
        k.spike('pale', [to[0] - d[0] * 0.01, to[1] - d[1] * 0.01, to[2] - d[2] * 0.01], [to[0] + d[0] * 0.2, to[1] + d[1] * 0.2, to[2] + d[2] * 0.2], 0.03, WHITE, 7);
        k.hoop('cloth', 0.058, 0.012, x, 0.31, 0, { rz: Math.PI / 2, color: ROPE, sides: 9 });
      }
    },
  },
};

/** A fish seen from the side, its head at the origin, its tail pointing down. */
export function hungFish(k: Kit, x: number, y: number, z: number, l: number, color: Tint) {
  const raw = lathe([[0.004, -l], [l * 0.035, -l * 0.86], [l * 0.12, -l * 0.5], [l * 0.13, -l * 0.3], [l * 0.07, -l * 0.06], [0.006, 0]], 10, 1.2);
  const position = Array.from(raw.position);
  for (let i = 2; i < position.length; i += 3) position[i] *= 0.5;
  k.in([x, y, z], () => {
    k.add('scales', { ...raw, position }, color);
    k.plate('paint', [[0, -l * 0.9], [l * 0.13, -l * 1.12], [0, -l * 1.04], [-l * 0.13, -l * 1.12]], 0.006, 0, 0, 0, { color: shade(color, 0.7) });
    for (const s of [-1, 1]) k.ball('paint', l * 0.018, l * 0.03, -l * 0.1, s * l * 0.035, { color: '#111111', sides: 5 });
  }, k.range(-0.5, 0.5));
}

