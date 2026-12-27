/** Traps, ship's gear and what was left of others. */

import { lathe } from '../sculpt/solids';
import { boards, chain, chainOnGround, chip, DARK, WHITE } from './bits';
import { hungFish } from './camp';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';

const TAU = Math.PI * 2;
const PALE = '#e6e0d5';
const ROPE = '#d6c08e';

/** A stone slab floor with a frame, flat on the ground. */
function slabFrame(k: Kit, w: number, rim: number, h: number, color: Tint = PALE) {
  for (const s of [-1, 1]) k.box('stone', w, h, rim, 0, 0, s * (w / 2 - rim / 2), { color: shade(color, k.range(0.88, 1)), bevel: 0.008 }).box('stone', rim, h, w - rim * 2, s * (w / 2 - rim / 2), 0, 0, { color: shade(color, k.range(0.88, 1)), bevel: 0.008 });
}

export const traps: Record<string, PropModel> = {
  spikes: {
    shadeTo: 0,
    draw: (k) => {
      const out = k.state === 'sprung';
      slabFrame(k, 0.92, 0.09, 0.045);
      k.box('stone', 0.76, 0.025, 0.76, 0, 0, 0, { color: '#a8a298', bevel: 0 });
      for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
        const at: V3 = [-0.27 + x * 0.18, 0.025, -0.27 + z * 0.18];
        k.lathe('paint', [[0.034, 0.002], [0, 0.0025]], ...at, { color: '#0a0908', sides: 10 });
        k.lathe('iron', [[0.045, 0], [0.045, 0.006], [0.034, 0.006]], ...at, { color: DARK, sides: 10 });
        if (out) k.lathe('steel', [[0.024, 0], [0.022, 0.36], [0.03, 0.4], [0, 0.58 + k.range(-0.03, 0.02)]], ...at, { sides: 7 });
        else k.lathe('steel', [[0.02, 0], [0, 0.03]], ...at, { sides: 6 });
      }
      if (out) for (let i = 0; i < 3; i++) k.ball('paint', [0.05, 0.003, 0.04], k.range(-0.3, 0.3), 0.027, k.range(-0.3, 0.3), { color: '#6a1210', sides: 9 });
    },
  },
  pit: {
    shadeTo: 0,
    draw: (k) => {
      if (k.state === 'covered') {
        // Loose boards, leaves and dirt: only the edge gives it away.
        for (let i = 0; i < 7; i++) k.box('plank', 0.115, 0.016, 0.9, -0.36 + i * 0.12, 0, 0, { ry: k.range(-0.03, 0.03), color: shade('#b0a498', k.range(0.8, 1)), bevel: 0 });
        k.ball('dirt', [0.4, 0.025, 0.38], 0, 0.012, 0, { sides: 18 });
        for (let i = 0; i < 26; i++) k.in([k.range(-0.42, 0.42), 0.03, k.range(-0.42, 0.42)], () => k.plate('paint', [[-0.03, 0], [0, 0.014], [0.03, 0], [0, -0.014]], 0.002, 0, 0, 0, { rx: Math.PI / 2, color: k.pick(['#8a6a34', '#6d7a3a', '#a5622c']) }), k.random() * 6);
        return;
      }
      k.box('paint', 0.9, 0.003, 0.9, 0, 0, 0, { color: '#050403', bevel: 0 });
      // Walls that lose their light, seen from above.
      for (let i = 0; i < 5; i++) {
        const t = i / 5;
        const [a, b] = [0.45 - t * 0.16, 0.45 - (t + 0.2) * 0.16];
        const tone = 0.42 * (1 - t) ** 2 + 0.02;
        for (let s = 0; s < 4; s++) k.in([0, 0, 0], () => k.add('stone', { position: [-a, 0.02 - t * 0.012, a, a, 0.02 - t * 0.012, a, b, 0.0176 - t * 0.012, b, -b, 0.0176 - t * 0.012, b], normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], index: [0, 1, 2, 0, 2, 3] }, shade(PALE, tone * (s === 2 ? 1.5 : 1))), (s * Math.PI) / 2);
      }
      for (let i = 0; i < 9; i++) k.lathe('steel', [[0.016, 0.006], [0, 0.016]], -0.18 + (i % 3) * 0.18, 0, -0.18 + Math.floor(i / 3) * 0.18, { sides: 6, color: '#6a6a70' });
      for (let i = 0; i < 26; i++) {
        const side = i % 4;
        const at = -0.45 + (Math.floor(i / 4) + k.random()) * 0.14;
        const s = k.range(0.05, 0.1);
        const [x, z] = side === 0 ? [at, 0.46] : side === 1 ? [at, -0.46] : side === 2 ? [0.46, at] : [-0.46, at];
        k.rock('stone', s, s * 0.5, s, x, 0, z, { ry: i, detail: 0, color: PALE });
      }
    },
  },
  'pressure-plate': {
    shadeTo: 0,
    draw: (k) => {
      const down = k.state === 'down';
      slabFrame(k, 0.82, 0.07, 0.035);
      k.box('paint', 0.7, 0.006, 0.7, 0, 0, 0, { color: '#0d0b0a', bevel: 0 });
      const y = down ? 0.004 : 0.032;
      k.box('stone', 0.64, 0.022, 0.64, 0, y, 0, { color: '#b9b2a8', bevel: 0.006 });
      k.in([0, y + 0.0225, 0], () => {
        k.lathe('stone', [[0.24, 0.001], [0.21, 0.004], [0.18, 0.001]], 0, 0, 0, { color: '#8a847c', sides: 28 });
        k.ring(4, 0.27, () => k.gem('stone', 0.03, 0.012, 0, 0.002, 0, { color: '#8a847c', sides: 4 }), Math.PI / 4);
        k.ball(down ? 'glow' : 'stone', [0.07, 0.008, 0.07], 0, 0.002, 0, { color: down ? '#ff5a2a' : '#8a847c', sides: 14 });
      });
    },
  },
  'arrow-trap': {
    shadeTo: 0,
    draw: (k) => {
      const shot = k.state === 'sprung';
      k.box('stone', 0.46, 0.4, 0.1, 0, 0.62, 0.05, { color: PALE, bevel: 0.016 });
      // A stone face; the bolts come out of its mouth.
      k.in([0, 0.62, 0.1], () => {
        k.box('stone', 0.36, 0.06, 0.05, 0, 0.29, 0.02, { color: '#c9c2b6' });
        for (const s of [-1, 1]) {
          k.ball('paint', [0.035, 0.03, 0.012], s * 0.095, 0.25, 0.002, { color: '#0e0c0a', sides: 9 });
          k.ball('glow', 0.011, s * 0.095, 0.25, 0.012, { color: '#ff4a2a', sides: 6 });
        }
        k.box('stone', 0.06, 0.1, 0.05, 0, 0.17, 0.02, { color: '#c9c2b6', taper: 0.6 });
        k.box('paint', 0.26, 0.09, 0.012, 0, 0.05, 0, { color: '#0a0807', bevel: 0 });
        for (let i = 0; i < 3; i++) {
          const x = -0.08 + i * 0.08;
          k.hoop('iron', 0.026, 0.007, x, 0.095, 0.01, { rx: Math.PI / 2, sides: 10 });
          if (!shot) k.spike('steel', [x, 0.095, 0], [x, 0.095, 0.05], 0.015, WHITE, 4);
        }
      });
      if (shot)
        for (let i = 0; i < 3; i++) {
          // They stick in the ground before it.
          const [x, z] = [-0.14 + i * 0.15, 0.42 + (i % 2) * 0.16];
          k.in([x, 0, z], () => {
            k.rod('wood', [0, -0.02, 0], [0, 0.4, 0], 0.009, 0.009, '#d8b98c', 5);
            for (let f = 0; f < 3; f++) k.in([0, 0.33, 0], () => k.plate('paint', [[0.006, 0], [0.036, 0.03], [0.036, 0.09], [0.006, 0.07]], 0.003, 0, 0, 0, { color: '#c8402f' }), (f / 3) * TAU);
          }, [-0.7 + i * 0.12, 0, k.range(-0.15, 0.15)]);
        }
    },
  },
  'blade-trap': {
    shadeTo: 0.3,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.box('stone', 0.16, 0.1, 0.3, s * 0.5, 0, 0, { color: PALE }).box('wood', 0.09, 1.76, 0.09, s * 0.5, 0.08, 0, { color: '#c9ad8c' });
        k.beam('wood', [s * 0.48, 1.45, 0], [s * 0.2, 1.8, 0], 0.05, 0.05, DARK);
      }
      k.box('wood', 1.14, 0.1, 0.12, 0, 1.8, 0, { color: '#c9ad8c' });
      const pendulum = () => {
        k.rod('iron', [0, 0, 0], [0, -1.12, 0], 0.022, 0.02).ball('iron', 0.05, 0, 0, 0, { sides: 9 });
        const edge = Array.from({ length: 13 }, (_, i): [number, number] => [Math.sin(-1.15 + (i / 12) * 2.3) * 0.36, -1.14 - Math.cos(-1.15 + (i / 12) * 2.3) * 0.36 + 0.02]);
        k.plate('steel', [[0.05, -1.08], [-0.05, -1.08], ...edge.map(([x, y]): [number, number] => [x, y])], 0.03, 0, 0, 0, { bevel: 0.012 });
        k.plate('paint', edge.map(([x, y]): [number, number] => [x * 0.98, y + 0.01]).concat(edge.map(([x, y]): [number, number] => [x * 0.9, y + 0.05]).reverse()), 0.032, 0, 0, 0, { color: '#7a1512' });
        k.ball('iron', 0.045, 0, -1.12, 0, { sides: 9 });
      };
      if (k.state === 'sprung') k.move('swing', [0, 1.78, 0], 'x', 2.6, pendulum);
      else k.in([0, 1.78, 0], pendulum, [1.32, 0, 0]);
      for (const s of [-1, 1]) k.lathe('iron', [[0, 0], [0.05, 0], [0.04, 0.03], [0, 0.03]], s * 0.06, 1.78, 0, { rz: (-s * Math.PI) / 2, sides: 10 });
      k.box('paint', 0.05, 0.004, 0.9, 0, 0, 0, { color: '#120e0c', bevel: 0 });
    },
  },
  'fire-jet': {
    shadeTo: 0,
    draw: (k) => {
      const on = k.state === 'burning';
      k.lathe('stone', [[0, 0], [0.36, 0], [0.36, 0.035], [0.32, 0.05], [0, 0.05]], 0, 0, 0, { color: PALE, sides: 12 });
      k.lathe('bronze', [[0.2, 0.05], [0.2, 0.07], [0.15, 0.1], [0.1, 0.085], [0.09, 0.05]], 0, 0, 0, { sides: 18 });
      k.lathe('paint', [[0.1, 0.082], [0, 0.082]], 0, 0, 0, { color: on ? '#3a1408' : '#120c0a', sides: 14 });
      k.ring(6, 0.16, () => k.spike('bronze', [0, 0.08, 0], [0, 0.17, -0.05], 0.026, WHITE, 5));
      k.ring(8, 0.28, () => k.ball('iron', [0.02, 0.012, 0.02], 0, 0.05, 0, { sides: 6 }));
      if (on) k.flame(0, 0.09, 0, 1.15).flame(0.05, 0.09, 0.03, 0.75).flame(-0.05, 0.09, 0.03, 0.8).flame(0, 0.09, -0.06, 0.7);
      else k.ball('glow', [0.04, 0.012, 0.04], 0, 0.084, 0, { color: '#c03a10', sides: 9 });
    },
  },
  'bear-trap': {
    shadeTo: 0,
    draw: (k) => {
      const shut = k.state === 'sprung';
      k.box('iron', 0.62, 0.014, 0.04, 0, 0.004, 0, { bevel: 0 });
      k.lathe('iron', [[0, 0], [0.07, 0], [0.065, 0.014], [0, 0.018]], 0, 0.02, 0, { sides: 14, color: DARK });
      for (const s of [-1, 1]) {
        k.tube('steel', [[s * 0.2, 0.02, 0], [s * 0.26, 0.05, 0], [s * 0.31, 0.02, 0]], [0.018, 0.018, 0.014], WHITE, { sides: 6 });
        k.in([0, 0.024, 0], () => {
          const arc = (t: number): V3 => [Math.cos(t * Math.PI) * 0.21, 0, Math.sin(t * Math.PI) * 0.21];
          k.tube('iron', [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map(arc), [0.013, 0.013, 0.013, 0.013, 0.013, 0.013, 0.013], WHITE, { sides: 6, steps: 2 });
          for (let i = 0; i < 9; i++) {
            const [x, , z] = arc((i + 0.5) / 9);
            k.spike('steel', [x, 0, z], [x * (shut ? 0.98 : 0.86), shut ? -0.045 : 0.055, z * (shut ? 0.98 : 0.86) ], 0.013, WHITE, 4);
          }
        }, [shut ? -1.35 : 0, s > 0 ? 0 : Math.PI, 0]);
      }
      chainOnGround(k, [[0.31, 0, 0], [0.42, 0, 0.08], [0.36, 0, 0.18], [0.42, 0, 0.29]], 0.04);
      k.rod('iron', [0.42, -0.02, 0.29], [0.44, 0.1, 0.31], 0.013).hoop('iron', 0.022, 0.006, 0.44, 0.11, 0.31, { sides: 8 });
    },
  },
};

const HULL = '#d9b48a';

export const nautical: Record<string, PropModel> = {
  rowboat: {
    shadeTo: 0.2,
    draw: (k) => {
      const l = 1.84;
      const half = (t: number) => 0.4 * Math.max(0.02, Math.sin(Math.min(1, t * 0.86 + 0.14) * Math.PI) ** 0.62) * (t > 0.92 ? 1 - (t - 0.92) * 7 : 1);
      const point = (t: number, a: number, grow = 0): V3 => {
        const w = half(t) + grow;
        const sheer = 0.36 + 0.12 * (2 * t - 1) ** 2;
        return [Math.sin(a) * w, 0.03 + (1 - Math.cos(a) ** 1.4) * sheer * (0.55 + 0.45 * Math.abs(a) / 1.57) + (t > 0.85 ? (t - 0.85) * 0.5 * (1 - Math.abs(a) / 1.57) : 0), (t - 0.5) * l];
      };
      const strakes = 5;
      for (const s of [-1, 1]) for (let i = 0; i < strakes; i++)
        k.cloth('wood', (u, v) => {
          const uu = s > 0 ? 1 - u : u;
          return point(uu, s * (((i + 1 - v * 1.06) / strakes) * 1.5 + 0.02), 0.012 * (1 - v));
        }, 14, 1, 0.022, shade(HULL, k.range(0.78, 1.05)));
      for (const s of [-1, 1]) k.tube('wood', Array.from({ length: 9 }, (_, i) => point(i / 8, s * 1.54, 0.012)), Array.from({ length: 9 }, () => 0.022), DARK, { sides: 5, steps: 2 });
      k.beam('wood', [0, 0.02, -l / 2 + 0.03], [0, 0.03, l / 2 - 0.12], 0.05, 0.05, DARK);
      k.tube('wood', [[0, 0.03, l / 2 - 0.13], [0, 0.22, l / 2 - 0.05], [0, 0.56, l / 2 - 0.01]], [0.03, 0.032, 0.026], DARK, { sides: 6 });
      k.plate('wood', [[-0.2, 0.05], [0.2, 0.05], [0.27, 0.46], [-0.27, 0.46]], 0.035, 0, 0.02, -l / 2 + 0.03, { color: HULL });
      boards(k, 'wood', [0.34, 0.012, 1.3], [0, 0.075, -0.05], 4, { color: '#b99a7e' });
      for (const z of [-0.5, -0.02, 0.42]) k.box('wood', half(z / l + 0.5) * 1.84, 0.03, 0.17, 0, 0.27, z, { color: HULL });
      // Oars rest across the seats.
      for (const s of [-1, 1]) {
        k.rod('wood', [s * 0.14, 0.33, -0.72], [s * 0.2, 0.36, 0.52], 0.016, 0.018, '#ecd6b0', 7);
        k.in([s * 0.135, 0.33, -0.74], () => k.plate('wood', [[-0.02, 0], [0.02, 0], [0.055, 0.12], [0.05, 0.3], [-0.05, 0.3], [-0.055, 0.12]], 0.014, 0, 0, 0, { rx: -Math.PI / 2, color: '#ecd6b0' }), 0);
        k.rod('iron', [s * 0.39, 0.42, 0.05], [s * 0.39, 0.5, 0.05], 0.012);
      }
    },
  },
  mast: {
    shadeTo: 0.5,
    draw: (k) => {
      k.lathe('wood', [[0.15, 0], [0.15, 0.1], [0.11, 0.14], [0.1, 2.5], [0.07, 4.85], [0, 4.9]], 0, 0, 0, { sides: 14, color: HULL });
      for (const y of [0.5, 1.1, 3.95]) k.hoop('iron', 0.105, 0.016, 0, y, 0, { sides: 14 });
      const [low, high] = [1.55, 4.0];
      k.rod('wood', [-1.35, high, 0.12], [1.35, high, 0.12], 0.045, 0.04, DARK, 8).rod('wood', [-1.2, low, 0.12], [1.2, low, 0.12], 0.035, 0.032, DARK, 8);
      k.dye('#efe6d2', () =>
        k.cloth('sailcloth', (u, v) => {
          const w = 2.4 - v * 0.3 + Math.sin(v * Math.PI) * -0.12;
          const belly = Math.sin(v * Math.PI * 0.94 + 0.1) * Math.cos((u - 0.5) * 2.5) * 0.52;
          return [(u - 0.5) * w, high - 0.04 - v * (high - low - 0.06), 0.14 + belly];
        }, 20, 16, 0.014, WHITE),
      );
      const seam = (u: number): V3[] => Array.from({ length: 9 }, (_, i) => {
        const v = i / 8;
        const w = 2.4 - v * 0.3 + Math.sin(v * Math.PI) * -0.12;
        return [(u - 0.5) * w, high - 0.04 - v * (high - low - 0.06), 0.152 + Math.sin(v * Math.PI * 0.94 + 0.1) * Math.cos((u - 0.5) * 2.5) * 0.52];
      });
      for (const u of [0.25, 0.5, 0.75]) k.tube('cloth', seam(u), Array.from({ length: 9 }, () => 0.007), '#c9bd9e', { sides: 4, steps: 2 });
      // Crow's nest and rigging.
      k.lathe('wood', [[0.1, 4.2], [0.26, 4.24], [0.3, 4.5], [0.27, 4.5], [0.23, 4.27], [0, 4.27]], 0, 0, 0, { sides: 14, color: HULL });
      k.hoop('iron', 0.292, 0.014, 0, 4.45, 0, { sides: 16 });
      for (const s of [-1, 1]) {
        k.rod('cloth', [s * 1.3, high, 0.12], [0, 4.75, 0], 0.01, 0.01, ROPE, 4).rod('cloth', [s * 1.15, low, 0.12], [s * 0.12, 0.25, 0], 0.01, 0.01, ROPE, 4);
        k.rod('cloth', [s * 0.5, 0, -0.3], [0, 4.0, 0], 0.013, 0.013, ROPE, 4).rod('cloth', [s * 0.24, 0, -0.42], [0, 4.0, 0], 0.013, 0.013, ROPE, 4);
        for (let i = 1; i < 12; i++) {
          const t = i / 14;
          k.rod('cloth', [s * 0.5 * (1 - t), t * 4, -0.3 * (1 - t)], [s * 0.24 * (1 - t), t * 4, -0.42 * (1 - t)], 0.008, 0.008, ROPE, 3);
        }
      }
      k.dye('#8c2230', () => k.cloth('sailcloth', (u, v) => [0.04 + u * 0.6, 4.86 - v * 0.24 * (1 - u * 0.75) - u * 0.09 + Math.sin(u * 8) * 0.02, Math.sin(u * 7) * 0.05 * u], 10, 3, 0.008, WHITE));
    },
  },
  'ships-wheel': {
    shadeTo: 0.3,
    draw: (k) => {
      k.box('wood', 0.44, 0.07, 0.36, 0, 0, 0, { color: DARK });
      k.box('wood', 0.17, 0.66, 0.17, 0, 0.07, -0.03, { color: HULL, taper: 0.85 }).box('wood', 0.22, 0.05, 0.22, 0, 0.72, -0.03, { color: DARK });
      k.rod('bronze', [0, 0.68, -0.14], [0, 0.68, 0.2], 0.026);
      k.in([0, 0.68, 0.13], () => {
        k.in([0, 0, 0], () => k.lathe('wood', [[0.25, -0.025], [0.31, -0.025], [0.31, 0.025], [0.25, 0.025], [0.25, -0.025]], 0, 0, 0, { sides: 24, color: HULL }).hoop('bronze', 0.28, 0.008, 0, 0.026, 0, { sides: 24 }).lathe('bronze', [[0, -0.04], [0.07, -0.035], [0.07, 0.035], [0.03, 0.05], [0, 0.05]], 0, 0, 0, { sides: 14 }), [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 8; i++) k.in([0, 0, 0], () => k.rod('wood', [0, 0.06, 0], [0, 0.26, 0], 0.014, 0.014, HULL, 6).lathe('wood', [[0.013, 0.3], [0.018, 0.34], [0.013, 0.37], [0.019, 0.42], [0.01, 0.45], [0, 0.45]], 0, 0, 0, { sides: 7, color: DARK }), [0, 0, (i / 8) * TAU + 0.2]);
      });
    },
  },
  cannon: {
    shadeTo: 0.25,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.plate('wood', [[-0.42, 0.1], [0.4, 0.1], [0.4, 0.38], [0.16, 0.4], [0.1, 0.3], [-0.1, 0.27], [-0.14, 0.2], [-0.42, 0.18]], 0.07, s * 0.15, 0, 0, { ry: -Math.PI / 2, color: '#a8584a', bevel: 0.01 });
        for (const z of [-0.29, 0.27]) k.in([s * 0.24, 0.1, z], () => k.lathe('wood', [[0, -0.035], [0.1, -0.035], [0.1, 0.035], [0, 0.035]], 0, 0, 0, { sides: 14, color: HULL }).hoop('iron', 0.1, 0.012, 0, 0, 0, { sides: 14 }).ball('iron', [0.02, 0.05, 0.02], 0, 0.01, 0, { sides: 7 }), [0, 0, Math.PI / 2]);
      }
      for (const z of [-0.29, 0.27]) k.rod('wood', [-0.24, 0.1, z], [0.24, 0.1, z], 0.03, 0.03, DARK, 7);
      k.box('wood', 0.26, 0.05, 0.6, 0, 0.13, 0, { color: '#a8584a' });
      k.in([0, 0.42, 0.13], () => {
        k.lathe('iron', [[0, -0.6], [0.03, -0.58], [0.035, -0.54], [0.09, -0.5], [0.13, -0.47], [0.135, -0.4], [0.12, -0.38], [0.115, -0.05], [0.125, -0.03], [0.105, 0], [0.085, 0.4], [0.115, 0.45], [0.105, 0.5], [0.06, 0.5], [0.055, 0.3]], 0, 0, 0, { sides: 20, color: DARK });
        k.lathe('paint', [[0.058, 0.42], [0, 0.42]], 0, 0, 0, { sides: 14, color: '#050505' });
        k.rod('iron', [-0.2, 0, 0], [0.2, 0, 0], 0.035, 0.035, DARK, 9);
      }, [Math.PI / 2 - 0.1, 0, 0]);
      for (const [x, y, z] of [[0.42, 0.055, -0.3], [0.42, 0.055, -0.19], [0.33, 0.055, -0.41], [0.415, 0.145, -0.25]]) k.ball('iron', 0.056, x, y, z, { sides: 10, color: DARK });
      k.rod('cloth', [0.08, 0.52, -0.33], [0.1, 0.62, -0.33], 0.007, 0.005, ROPE, 4);
    },
  },
  anchor: {
    shadeTo: 0.2,
    draw: (k) => {
      k.in([0, 0.06, 0], () => {
        k.rod('iron', [0, 0.06, 0], [0, 0.84, 0], 0.036, 0.03, DARK, 9);
        k.tube('iron', [[-0.36, 0.33, 0], [-0.27, 0.12, 0], [0, 0.0, 0], [0.27, 0.12, 0], [0.36, 0.33, 0]], [0.018, 0.034, 0.045, 0.034, 0.018], DARK, { sides: 8 });
        for (const s of [-1, 1]) k.plate('iron', [[0, 0.17], [0.09, 0.0], [0.03, -0.05], [-0.07, -0.02]], 0.05, s * 0.325, 0.25, 0, { rz: -s * 0.35, ry: s > 0 ? 0 : Math.PI, color: DARK, bevel: 0.01 });
        k.rod('wood', [-0.24, 0.76, 0], [0.24, 0.76, 0], 0.03, 0.03, HULL, 8);
        for (const s of [-1, 1]) k.hoop('iron', 0.031, 0.008, s * 0.14, 0.76, 0, { rz: Math.PI / 2, sides: 9 });
        k.hoop('iron', 0.065, 0.014, 0, 0.9, 0, { rx: Math.PI / 2, sides: 14, color: DARK });
      }, [-0.2, 0, 0.1]);
      chain(k, [-0.08, 0.92, -0.18], [-0.3, 0.02, 0.1], 0, 0.06);
      chainOnGround(k, [[-0.3, 0, 0.1], [-0.2, 0, 0.24], [-0.02, 0, 0.2], [0.14, 0, 0.3]], 0.065);
    },
  },
  'rope-coil': {
    versions: 2,
    shadeTo: 0.1,
    draw: (k) => {
      const turns = 4;
      const points: V3[] = [];
      for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        points.push([Math.cos(a) * (0.22 + k.range(-0.008, 0.008) - layer * 0.012), 0.03 + (layer + i / 18) * 0.05, Math.sin(a) * (0.22 - layer * 0.012)]);
      }
      points.push([0.3, 0.06, 0.05], [0.33, 0.02, 0.2]);
      k.tube('cloth', points, points.map(() => 0.028), ROPE, { sides: 6, steps: 1 });
      for (let i = 0; i < turns; i++) k.hoop('cloth', 0.165 - i * 0.036, 0.024, 0, 0.026, 0, { color: shade(ROPE, 0.9 - i * 0.06), sides: 18 });
      k.hoop('cloth', 0.032, 0.012, 0.327, 0.022, 0.19, { rx: 1.2, color: '#a8553c', sides: 8 });
    },
  },
  'dock-post': {
    versions: 2,
    shadeTo: 0.3,
    draw: (k) => {
      k.post('bark', 0.125, 0.11, 0.84, 0, 0, 0, { color: '#c9b09a', sides: 11 });
      k.lathe('pale', [[0.108, 0.84], [0.09, 0.87], [0, 0.88]], 0, 0, 0, { sides: 11 });
      for (let i = 0; i < 4; i++) k.hoop('cloth', 0.128, 0.022, 0, 0.5 + i * 0.043, 0, { color: shade(ROPE, 0.9 + (i % 2) * 0.1), rx: 0.05 * (i - 1.5), sides: 14 });
      k.tube('cloth', [[0.12, 0.52, 0.05], [0.2, 0.3, 0.1], [0.24, 0.03, 0.12], [0.12, 0.02, 0.24]], [0.02, 0.02, 0.02, 0.018], ROPE, { sides: 5 });
      for (let i = 0; i < 9; i++) k.ball('slime', [0.028, 0.02, 0.014], Math.cos(i * 0.7) * 0.122, k.range(0.02, 0.16), Math.sin(i * 0.7) * 0.122, { color: '#4d6a3a', ry: -i * 0.7 + Math.PI / 2, sides: 6 });
    },
  },
  'fish-rack': {
    versions: 2,
    shadeTo: 0.3,
    draw: (k) => {
      for (const s of [-1, 1]) for (const z of [-1, 1]) k.rod('wood', [s * 0.46, 0, z * 0.18], [s * 0.45, 1.08, -z * 0.03], 0.02, 0.018, HULL, 6);
      for (const y of [1.0, 0.56]) {
        k.rod('wood', [-0.5, y, 0], [0.5, y, 0], 0.016, 0.016, DARK, 6);
        const n = y > 0.8 ? 6 : 5;
        for (let i = 0; i < n; i++) {
          const x = -0.36 + (i * 0.72) / (n - 1);
          const l = k.range(0.24, 0.33);
          k.rod('cloth', [x, y + 0.01, 0.005], [x, y - 0.05, 0.005], 0.005, 0.005, ROPE, 3);
          hungFish(k, x, y - 0.05, 0.005, l, k.pick(['#9fb4c0', '#c0a58c', '#8fa8a0', '#c98f7a']));
        }
      }
      k.lathe('thatch', [[0, 0], [0.12, 0], [0.16, 0.12], [0.15, 0.12], [0.11, 0.03]], 0.12, 0, 0.12, { color: '#c89c5a', sides: 12 });
      for (let i = 0; i < 5; i++) k.in([0.12 + k.range(-0.07, 0.07), 0.11, 0.12 + k.range(-0.07, 0.07)], () => hungFish(k, 0, 0, 0, 0.17, '#9fb4c0'), [Math.PI / 2 - 0.3, 0, k.random() * 6]);
    },
  },
};

/** A skull looking towards +Z, standing on its jaw. */
export function skull(k: Kit, x: number, y: number, z: number, s: number, turn: number | V3 = 0, color: Tint = WHITE) {
  k.in([x, y, z], () => {
    k.ball('bone', [0.5 * s, 0.5 * s, 0.6 * s], 0, 0.62 * s, -0.06 * s, { color, sides: 11 });
    k.box('bone', 0.62 * s, 0.34 * s, 0.4 * s, 0, 0.14 * s, 0.28 * s, { color, taper: 1.15, bevel: 0 });
    k.box('bone', 0.52 * s, 0.16 * s, 0.46 * s, 0, 0, 0.24 * s, { color: shade(color, 0.9), bevel: 0 });
    for (const e of [-1, 1]) k.in([e * 0.2 * s, 0.56 * s, 0.44 * s], () => k.lathe('paint', [[0.14 * s, 0], [0.11 * s, 0.06 * s], [0, 0.08 * s]], 0, 0, 0, { rx: Math.PI / 2, color: '#17110c', sides: 8 }));
    k.plate('paint', [[-0.06 * s, 0], [0.06 * s, 0], [0, 0.14 * s]], 0.03 * s, 0, 0.32 * s, 0.5 * s, { color: '#17110c' });
    for (let i = -1; i <= 1; i++) chip(k, 'paint', 0.018 * s, 0.13 * s, 0.02 * s, i * 0.14 * s, 0.1 * s, 0.48 * s, '#3a2c1e');
  }, turn);
}

/** A long bone with knuckles. */
function bone(k: Kit, a: V3, b: V3, r: number, color: Tint = WHITE) {
  k.rod('bone', a, b, r, r, color, 6);
  for (const p of [a, b]) for (const s of [-1, 1]) k.ball('bone', r * 1.45, p[0] + s * r * 0.8, p[1], p[2] + s * r * 0.5, { color, sides: 6 });
}

/** An uneven puddle, flat on the ground. */
function puddle(k: Kit, material: 'paint' | 'slime' | 'shine', r: number, h: number, color: Tint, x = 0, z = 0) {
  const p = [k.random() * 6, k.random() * 6, k.random() * 6];
  const raw = lathe([[r, 0], [r * 0.94, h * 0.7], [r * 0.6, h], [0, h]], 30, 1.2);
  const position = Array.from(raw.position);
  for (let i = 0; i < position.length; i += 3) {
    const a = Math.atan2(position[i + 2], position[i]);
    const f = 1 + Math.sin(a * 2 + p[0]) * 0.13 + Math.sin(a * 3 + p[1]) * 0.12 + Math.sin(a * 7 + p[2]) * 0.05;
    position[i] = position[i] * f + x;
    position[i + 2] = position[i + 2] * f + z;
  }
  k.add(material, { ...raw, position }, color);
}

function dragonSkull(k: Kit) {
  const c: Tint = '#f4ead4';
  // Upper jaw, brow and cheek, long towards +Z.
  const shell = (rows: [number, number, number, number][], color: Tint) => {
    const position: number[] = [];
    const index: number[] = [];
    const n = 12;
    rows.forEach(([z, w, y0, y1], r) => {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI;
        position.push(Math.cos(a) * w, y0 + Math.sin(a) ** 0.8 * (y1 - y0), z);
        if (r && i) {
          const b = r * (n + 1) + i;
          index.push(b - n - 2, b - n - 1, b - 1, b - n - 1, b, b - 1);
        }
      }
    });
    const raw = { position, index };
    const normal: number[] = Array.from({ length: position.length }, () => 0);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, d] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const e = [0, 1, 2].map((j) => position[b + j] - position[a + j]);
      const f = [0, 1, 2].map((j) => position[d + j] - position[a + j]);
      const m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const q of [a, b, d]) for (let j = 0; j < 3; j++) normal[q + j] += m[j];
    }
    k.add('bone', { ...raw, normal }, color);
  };
  shell([[-0.72, 0.16, 0.42, 0.62], [-0.55, 0.32, 0.34, 0.86], [-0.3, 0.38, 0.3, 0.92], [-0.08, 0.33, 0.3, 0.8], [0.15, 0.22, 0.3, 0.6], [0.45, 0.18, 0.28, 0.5], [0.68, 0.18, 0.27, 0.5], [0.8, 0.1, 0.28, 0.42], [0.82, 0.02, 0.3, 0.34]], c);
  k.plate('paint', [[-0.28, 0.58], [-0.12, -0.6], [0.12, -0.6], [0.28, 0.58]], 0.02, 0, 0.29, -0.02, { color: '#2a1f16', rx: -Math.PI / 2, bevel: 0 });
  // Lower jaw resting on the ground.
  for (const s of [-1, 1]) {
    k.tube('bone', [[s * 0.3, 0.42, -0.5], [s * 0.3, 0.14, -0.36], [s * 0.22, 0.07, 0.1], [s * 0.13, 0.07, 0.55], [0, 0.08, 0.78]], [0.06, 0.075, 0.06, 0.05, 0.045], shade(c, 0.92), { sides: 7 });
    k.ball('paint', [0.05, 0.11, 0.13], s * 0.325, 0.62, -0.13, { color: '#140e0a', sides: 11, rz: s * 0.35 });
    k.ball('paint', [0.03, 0.03, 0.05], s * 0.09, 0.485, 0.66, { color: '#140e0a', sides: 8 });
    k.tube('bone', [[s * 0.14, 0.84, 0.02], [s * 0.34, 0.8, -0.12], [s * 0.4, 0.66, -0.34]], [0.045, 0.06, 0.03], c, { sides: 7 });
    // Horns sweep back.
    k.tube('bone', [[s * 0.24, 0.8, -0.45], [s * 0.42, 1.0, -0.72], [s * 0.5, 1.02, -0.98], [s * 0.42, 1.12, -1.18]], [0.09, 0.07, 0.045, 0.008], '#a08a68', { sides: 8 });
    k.tube('bone', [[s * 0.34, 0.5, -0.5], [s * 0.5, 0.52, -0.68], [s * 0.54, 0.6, -0.84]], [0.055, 0.035, 0.006], '#a08a68', { sides: 7 });
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const z = 0.72 - t * 0.72;
      const w = 0.1 + Math.min(1, t * 3) * 0.075 + t * 0.06;
      const l = [0.2, 0.17, 0.12, 0.13, 0.1, 0.11, 0.08, 0.08][i];
      k.spike('bone', [s * w, 0.32, z], [s * (w + 0.015), 0.32 - l, z + 0.02], 0.026, '#fffaf0', 6);
      if (i < 7) k.spike('bone', [s * (w - 0.02), 0.08, z - 0.05], [s * (w - 0.01), 0.08 + l * 0.75, z - 0.03], 0.02, '#fffaf0', 6);
    }
  }
  for (let i = 0; i < 4; i++) k.spike('bone', [0, 0.86 - i * 0.05 + (i === 0 ? -0.04 : 0), -0.52 + i * 0.17], [0, 1.02 - i * 0.07, -0.66 + i * 0.17], 0.04, '#cbb893', 6);
}

export const remains: Record<string, PropModel> = {
  bones: {
    versions: 5,
    shadeTo: 0,
    draw: (k) => {
      skull(k, k.range(-0.12, 0.02), 0, k.range(-0.05, 0.12), 0.13, [0, k.range(-1, 1), k.range(-0.4, 0.4)]);
      for (let i = 0; i < 6; i++) {
        const [x, z, a, l] = [k.range(-0.22, 0.22), k.range(-0.22, 0.22), k.random() * TAU, k.range(0.07, 0.13)];
        bone(k, [x - Math.cos(a) * l, 0.018, z - Math.sin(a) * l], [x + Math.cos(a) * l, 0.018 + (i % 3) * 0.012, z + Math.sin(a) * l], 0.013, shade(WHITE, k.range(0.8, 1)));
      }
      for (let i = 0; i < 5; i++) {
        const z = 0.05 + i * 0.045;
        k.tube('bone', [[0.12, 0.012, z], [0.17, 0.09, z], [0.26, 0.08, z + 0.01], [0.3, 0.012, z + 0.015]], [0.009, 0.01, 0.01, 0.006], WHITE, { sides: 5, steps: 3 });
      }
      for (let i = 0; i < 6; i++) k.ball('bone', 0.014, 0.12 + k.range(-0.01, 0.01), 0.014, 0.03 + i * 0.04, { sides: 6 });
    },
  },
  'skull-pile': {
    versions: 3,
    shadeTo: 0.25,
    draw: (k) => {
      const layers: [number, number, number][] = [[9, 0.29, 0], [6, 0.18, 0.1], [3, 0.08, 0.2], [1, 0, 0.3]];
      k.ball('dirt', [0.3, 0.2, 0.3], 0, 0, 0, { color: '#6a5a4c', sides: 12 });
      for (const [n, r, y] of layers) for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + y * 5 + k.range(-0.1, 0.1);
        skull(k, Math.sin(a) * r, y, Math.cos(a) * r, k.range(0.125, 0.15), [k.range(-0.25, 0.1), a + k.range(-0.5, 0.5), k.range(-0.35, 0.35)], shade(WHITE, k.range(0.78, 1)));
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + 0.4;
        bone(k, [Math.cos(a) * 0.24, 0.02, Math.sin(a) * 0.24], [Math.cos(a + 0.5) * 0.42, 0.02, Math.sin(a + 0.5) * 0.42], 0.015);
      }
      candle0(k, 0, 0.44, -0.005);
    },
  },
  'dragon-skull': { shadeTo: 0.35, draw: dragonSkull },
  'rib-cage': {
    shadeTo: 0.4,
    draw: (k) => {
      const c: Tint = '#efe4cc';
      const n = 7;
      for (let i = 0; i < n; i++) {
        const z = -0.95 + i * 0.32;
        const s0 = Math.sin(((i + 1.2) / (n + 1.4)) * Math.PI);
        const [w, h] = [0.5 + s0 * 0.42, 0.7 + s0 * 1.02];
        k.ball('bone', [0.1, 0.085, 0.13], 0, 0.06, z, { color: c, sides: 9 });
        k.spike('bone', [0, 0.1, z], [0, 0.24, z - 0.07], 0.05, c, 6);
        for (const s of [-1, 1]) {
          const broken = k.random() < 0.18;
          const path: V3[] = [[s * 0.06, 0.06, z], [s * w * 0.8, h * 0.18, z + 0.02], [s * w, h * 0.58, z + 0.05], [s * w * 0.72, h * 0.92, z + 0.1], [s * w * 0.3, h * 1.04, z + 0.13]];
          k.tube('bone', broken ? path.slice(0, 3) : path, broken ? [0.06, 0.055, 0.04] : [0.06, 0.055, 0.048, 0.036, 0.014], shade(c, k.range(0.85, 1.03)), { sides: 7, steps: 4 });
        }
      }
      for (let i = 0; i < 4; i++) k.ball('bone', [0.07 - i * 0.012, 0.06 - i * 0.01, 0.08], Math.sin(i) * 0.05, 0.05, -1.12 - i * 0.07, { color: c, sides: 8 });
    },
  },
  blood: {
    versions: 5,
    shadeTo: 0,
    draw: (k) => {
      const c = '#5e0c0c';
      puddle(k, 'paint', k.range(0.17, 0.25), 0.006, c, k.range(-0.05, 0.05), k.range(-0.05, 0.05));
      for (let i = 0; i < 12; i++) {
        const [a, r] = [k.random() * TAU, k.range(0.24, 0.42)];
        k.in([Math.cos(a) * r, 0, Math.sin(a) * r], () => k.lathe('paint', [[1, 0], [0.8, 0.003], [0, 0.004]], 0, 0, 0, { color: shade(c, k.range(0.8, 1.15)), sides: 9 }), -a, [k.range(0.014, 0.045), 1, k.range(0.01, 0.022)]);
      }
    },
  },
  slime: {
    versions: 4,
    shadeTo: 0,
    draw: (k) => {
      const c = '#6fbf3a';
      puddle(k, 'slime', k.range(0.27, 0.32), 0.035, c);
      for (let i = 0; i < 4; i++) puddle(k, 'slime', k.range(0.04, 0.09), 0.02, c, Math.cos(i * 1.7 + 0.5) * 0.38, Math.sin(i * 1.7 + 0.5) * 0.38);
      for (let i = 0; i < 9; i++) {
        const s = k.range(0.014, 0.045);
        k.ball('slime', [s, s * 0.8, s], k.range(-0.2, 0.2), 0.032, k.range(-0.2, 0.2), { color: '#a5e06a', sides: 9 });
      }
      k.ball('shine', [0.1, 0.008, 0.07], 0.04, 0.033, 0.02, { color: '#3f7a1c', sides: 14 });
    },
  },
  eggs: {
    versions: 3,
    shadeTo: 0.2,
    draw: (k) => {
      const c: Tint = k.pick(['#b9c98a', '#a8a0c4', '#d8a58a']);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        k.tube('bark', [[Math.cos(a) * 0.33, 0.02 + (i % 3) * 0.035, Math.sin(a) * 0.33], [Math.cos(a + 0.35) * 0.38, 0.06 + (i % 3) * 0.035, Math.sin(a + 0.35) * 0.38], [Math.cos(a + 0.8) * 0.34, 0.03 + (i % 3) * 0.04, Math.sin(a + 0.8) * 0.34]], [0.014, 0.018, 0.008], shade('#c9a884', k.range(0.7, 1.05)), { sides: 4, steps: 2 });
      }
      k.ball('dirt', [0.3, 0.05, 0.3], 0, 0, 0, { color: '#8a7460', sides: 14 });
      const spots: [number, number, number][] = [[0, 0.02, 1.15], [0.19, 0.05, 0.95], [-0.17, 0.09, 1], [0.04, -0.19, 0.9], [-0.1, -0.13, 0.85], [0.03, 0.21, 0.85]];
      for (const [x, z, s] of spots) {
        k.in([x, 0.02, z], () => {
          k.lathe('scales', [[0, 0], [0.075, 0.02], [0.105, 0.11], [0.09, 0.22], [0.05, 0.3], [0, 0.325]], 0, 0, 0, { color: shade(c, k.range(0.8, 1.1)), sides: 15 });
          for (let i = 0; i < 5; i++) k.ball('shine', [0.012, 0.014, 0.012], Math.cos(i * 1.26) * 0.1, 0.09 + (i % 3) * 0.05, Math.sin(i * 1.26) * 0.1, { color: '#7a2f5a', sides: 6 });
        }, [k.range(-0.22, 0.22), k.random() * 6, k.range(-0.22, 0.22)], s);
      }
    },
  },
};

/** A burnt-down candle on top of a skull. */
function candle0(k: Kit, x: number, y: number, z: number) {
  k.lathe('paint', [[0.045, -0.01], [0.034, 0.015], [0.024, 0.05], [0.02, 0.055], [0, 0.05]], x, y, z, { color: '#f3e6c4', sides: 9 });
  k.flame(x, y + 0.05, z, 0.05);
}

