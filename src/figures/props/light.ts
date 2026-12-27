/** Torches, candles and lamps. */

import { candle, chain, DARK, WHITE } from './bits';
import type { PropModel } from './index';
import type { Kit, V3 } from './kit';

const TAU = Math.PI * 2;
const lit = (k: Kit) => k.state !== 'out';

/** The burning end of a torch: rags in an iron basket. */
function torchHead(k: Kit, at: V3, s: number, on: boolean) {
  k.in(at, () => {
    k.lathe('cloth', [[0, 0], [0.035, 0], [0.05, 0.05], [0.045, 0.1], [0.02, 0.125], [0, 0.125]], 0, 0, 0, { color: on ? '#4a3020' : '#2c2724', sides: 9 });
    k.ring(4, 0.03, () => k.tube('iron', [[0, -0.02, 0], [0, 0.03, 0.03], [0, 0.11, 0.026]], [0.007, 0.007, 0.005], WHITE, { sides: 4, steps: 2 }));
    k.hoop('iron', 0.054, 0.007, 0, 0.055, 0, { sides: 10 }).hoop('iron', 0.034, 0.008, 0, -0.005, 0, { sides: 9 });
    if (on) for (let i = 0; i < 4; i++) k.ball('glow', 0.02, Math.cos(i * 1.6) * 0.025, 0.105, Math.sin(i * 1.6) * 0.025, { color: '#ff6a1c', sides: 5 });
  }, 0, s);
  if (on) k.flame(at[0], at[1] + 0.09 * s, at[2], 0.3 * s);
}

/** A lantern standing on (0, 0, 0), 0.3 high without its ring. */
export function lanternBody(k: Kit, on: boolean, s = 1, color = '#ffb84a') {
  k.in([0, 0, 0], () => {
    k.lathe('iron', [[0, 0], [0.075, 0], [0.08, 0.012], [0.06, 0.03], [0, 0.03]], 0, 0, 0, { sides: 6 });
    k.ring(6, 0.055, () => k.rod('iron', [0, 0.02, 0], [0, 0.2, 0], 0.006, 0.006, WHITE, 4), Math.PI / 6);
    k.lathe('iron', [[0.05, 0.19], [0.085, 0.195], [0.05, 0.24], [0.02, 0.265], [0, 0.27]], 0, 0, 0, { sides: 6 });
    k.hoop('iron', 0.035, 0.005, 0, 0.295, 0, { rx: Math.PI / 2, sides: 10 });
    k.lathe('glass', [[0.05, 0.03], [0.05, 0.19]], 0, 0, 0, { sides: 6, color: '#ffe9bd' });
    k.lathe('paint', [[0, 0.03], [0.02, 0.03], [0.02, 0.08], [0, 0.08]], 0, 0, 0, { sides: 7, color: '#f3e6c4' });
    if (on) k.ball('glow', [0.026, 0.045, 0.026], 0, 0.115, 0, { color, sides: 8 });
  }, 0, s);
}

export const light: Record<string, PropModel> = {
  torch: {
    shadeTo: 0,
    draw: (k) => {
      k.box('iron', 0.09, 0.24, 0.02, 0, 0.72, 0.012, { bevel: 0.006 });
      for (const y of [0.745, 0.935]) k.ball('iron', 0.012, 0, y, 0.026, { sides: 6 });
      k.tube('iron', [[0, 0.78, 0.02], [0, 0.76, 0.08], [0, 0.82, 0.105]], [0.012, 0.012, 0.01], WHITE, { sides: 6 });
      k.hoop('iron', 0.032, 0.008, 0, 0.88, 0.105, { sides: 10, rx: 0.2 });
      k.rod('wood', [0, 0.72, 0.075], [0, 1.02, 0.135], 0.018, 0.024, '#c79a68', 7);
      torchHead(k, [0, 1.02, 0.137], 1, lit(k));
    },
  },
  'standing-torch': {
    shadeTo: 0.3,
    draw: (k) => {
      k.ring(3, 0.02, () => k.tube('iron', [[0, 0.3, 0], [0, 0.12, 0.05], [0, 0, 0.12]], [0.012, 0.012, 0.014], WHITE, { sides: 5 }));
      k.rod('iron', [0, 0.24, 0], [0, 0.6, 0], 0.016).ball('iron', 0.026, 0, 0.6, 0, { sides: 8 });
      k.rod('wood', [0, 0.6, 0], [0, 1.12, 0], 0.022, 0.028, '#c79a68', 8);
      k.hoop('iron', 0.028, 0.008, 0, 0.85, 0, { sides: 9 });
      torchHead(k, [0, 1.12, 0], 1.15, lit(k));
    },
  },
  brazier: {
    shadeTo: 0.3,
    draw: (k) => {
      const on = lit(k);
      k.ring(3, 0.12, () => {
        k.tube('iron', [[0, 0.74, 0.1], [0, 0.45, -0.02], [0, 0.2, 0.02], [0, 0, 0.13]], [0.018, 0.016, 0.016, 0.02], WHITE, { sides: 6 });
        k.ball('iron', 0.026, 0, 0.018, 0.13, { sides: 7 });
      });
      k.hoop('iron', 0.11, 0.011, 0, 0.42, 0, { sides: 14 });
      k.lathe('bronze', [[0, 0.54], [0.1, 0.56], [0.21, 0.64], [0.26, 0.75], [0.285, 0.765], [0.285, 0.785], [0.245, 0.78], [0.19, 0.68], [0, 0.62]], 0, 0, 0, { sides: 20 });
      k.ring(10, 0.27, () => k.ball('bronze', 0.016, 0, 0.705, -0.012, { sides: 5 }));
      for (let i = 0; i < 22; i++) {
        const [a, r] = [k.random() * TAU, Math.sqrt(k.random()) * 0.19];
        const hot = on && k.random() < 0.55;
        k.rock(hot ? 'glow' : 'stone', k.range(0.06, 0.1), k.range(0.05, 0.08), k.range(0.06, 0.1), Math.cos(a) * r, 0.7 + (0.19 - r) * 0.3, Math.sin(a) * r, { color: hot ? k.pick(['#ff5a1a', '#ff8a2a', '#d63a0c']) : '#3a3533', detail: 0 });
      }
      if (on) k.flame(0, 0.74, 0, 0.5).flame(0.09, 0.73, 0.06, 0.32).flame(-0.09, 0.73, 0.03, 0.34).flame(0.02, 0.73, -0.1, 0.3);
    },
  },
  candles: {
    versions: 4,
    shadeTo: 0,
    draw: (k) => {
      const places: V3[] = [[0, 0.2, 0]];
      for (let i = 0; i < 6; i++) places.push([Math.cos(i * 1.05 + 0.4) * k.range(0.07, 0.15), k.range(0.05, 0.16), Math.sin(i * 1.05 + 0.4) * k.range(0.07, 0.15)]);
      for (const [x, h, z] of places) {
        const r = k.range(0.02, 0.03);
        k.lathe('paint', [[0, 0], [r * 2.1, 0], [r * 1.7, 0.006], [0, 0.008]], x, 0, z, { color: '#e6d6ae', sides: 9 });
        candle(k, x, 0.004, z, h, r, lit(k));
      }
    },
  },
  lantern: { shadeTo: 0, draw: (k) => lanternBody(k, lit(k), 1.1) },
  chandelier: {
    shadeTo: 0,
    draw: (k) => {
      // Hangs over everyone's head.
      const y = 1.75;
      const r = 0.36;
      k.hoop('iron', r, 0.022, 0, y, 0, { sides: 24, color: DARK });
      for (let i = 0; i < 2; i++) k.in([0, y, 0], () => k.box('iron', r * 2, 0.022, 0.034, 0, 0, 0, { mid: true, color: DARK }), (i * Math.PI) / 2);
      k.lathe('iron', [[0, -0.09], [0.02, -0.06], [0.05, 0], [0.03, 0.03], [0.016, 0.14], [0, 0.15]], 0, y, 0, { sides: 10, color: DARK });
      k.ring(4, r, () => chain(k, [0, y, 0], [0, y + 0.44, -r + 0.02], 0, 0.045));
      chain(k, [0, y + 0.44, 0], [0, y + 0.72, 0], 0, 0.055);
      k.ring(8, r, () => {
        k.lathe('iron', [[0, 0.02], [0.04, 0.022], [0.046, 0.034], [0, 0.034]], 0, y, 0, { sides: 9, color: DARK });
        candle(k, 0, y + 0.034, 0, 0.085, 0.017, lit(k));
      });
    },
  },
};
