/** What stands in streets, yards and fields. */

import { boards, chip, DARK, masonry, panel, WHITE } from './bits';
import { barrel, crate, sack } from './containers';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';
import { lanternBody } from './light';

const TAU = Math.PI * 2;

/** A spoked wheel that stands on the ground and rolls along Z, its middle at (x, r, z). */
export function wheel(k: Kit, x: number, r: number, z: number, spokes = 10, color: Tint = WHITE) {
  k.in([x, r, z], () => {
    k.in([0, 0, 0], () => {
      const ring: [number, number][] = [[r * 0.84, -0.028], [r * 0.97, -0.028], [r * 0.97, 0.028], [r * 0.84, 0.028], [r * 0.84, -0.028]];
      k.lathe('wood', ring, 0, 0, 0, { sides: 18, color });
      k.lathe('iron', [[r * 0.965, -0.031], [r, -0.031], [r, 0.031], [r * 0.965, 0.031]], 0, 0, 0, { sides: 18 });
      k.lathe('wood', [[0, -0.07], [r * 0.12, -0.065], [r * 0.19, -0.02], [r * 0.19, 0.02], [r * 0.12, 0.065], [0, 0.07]], 0, 0, 0, { sides: 10, color: DARK });
            k.ring(spokes, r * 0.5, () => chip(k, 'wood', 0.026, 0.026, r * 0.7, 0, -0.013, 0, color));
    }, [0, 0, Math.PI / 2]);
  });
}

/** Loose straw sticking out of something. */
function straw(k: Kit, count: number, at: () => V3, length: number, color: Tint = '#e0bf6a') {
  for (let i = 0; i < count; i++) {
    const [x, y, z] = at();
    const [a, up] = [k.random() * TAU, k.range(-0.4, 0.9)];
    k.rod('paint', [x, y, z], [x + Math.cos(a) * length, y + up * length, z + Math.sin(a) * length], 0.005, 0.002, shade(color, k.range(0.7, 1.15)), 3);
  }
}

function hay(k: Kit, w: number, h: number, d: number) {
  k.box('thatch', w, h, d, 0, 0, 0, { color: '#e2bd66', bevel: 0.03 });
  straw(k, 60, () => {
    const side = k.random();
    const [x, y, z] = [k.range(-0.48, 0.48) * w, k.range(0.05, 0.98) * h, k.range(-0.48, 0.48) * d];
    return side < 0.35 ? [x, h - 0.01, z] : side < 0.7 ? [x, y, (k.random() < 0.5 ? -0.5 : 0.5) * d] : [(k.random() < 0.5 ? -0.5 : 0.5) * w, y, z];
  }, 0.05);
  for (const s of [-1, 1]) {
    const x = s * w * 0.24;
    for (const z of [-1, 1]) chip(k, 'leather', 0.02, h + 0.006, 0.01, x, 0, z * (d / 2 + 0.002), '#8a6232');
    chip(k, 'leather', 0.02, 0.01, d + 0.02, x, h - 0.002, 0, '#8a6232');
  }
}

/** A nailed up paper with lines on it. */
function notice(k: Kit, x: number, y: number, z: number, w: number, h: number, tilt: number) {
  k.in([x, y, z], () => {
    k.cloth('paper', (u, v) => [(u - 0.5) * w, (0.5 - v) * h, v > 0.7 ? (v - 0.7) * 0.05 : 0], 1, 5, 0.003, k.pick(['#fff3d4', '#f2e0b4', '#e9d3a4']));
    chip(k, 'paint', w * 0.6, 0.014, 0.002, 0, h * 0.28, 0.003, '#6a2a22');
    for (let i = 0; i < 4; i++) chip(k, 'paint', w * k.range(0.45, 0.75), 0.006, 0.002, 0, h * (0.14 - i * 0.12), 0.003, '#57483a');
    k.ball('iron', 0.008, 0, h * 0.44, 0.005, { sides: 5 });
  }, [0, 0, tilt]);
}

export const town: Record<string, PropModel> = {
  stall: {
    versions: 3,
    shadeTo: 0.35,
    draw: (k) => {
      const [w, d] = [1.5, 0.95];
      for (const x of [-1, 1]) {
        k.box('wood', 0.06, 1.5, 0.06, x * (w / 2 - 0.03), 0, -d / 2 + 0.04);
        k.box('wood', 0.06, 1.28, 0.06, x * (w / 2 - 0.03), 0, d / 2 - 0.04);
        k.beam('wood', [x * (w / 2 - 0.03), 1.05, d / 2 - 0.04], [x * (w / 2 - 0.3), 1.28, d / 2 - 0.04], 0.035);
      }
      for (const [y, z] of [[1.46, -d / 2 + 0.04], [1.25, d / 2 - 0.04]]) k.box('wood', w, 0.05, 0.05, 0, y, z);
      // Counter with a boarded front.
      panel(k, 'wood', w - 0.14, 0.5, 0.03, 0, 0.02, 0.32, 9, '#e6cba6');
      boards(k, 'wood', [w - 0.02, 0.035, 0.52], [0, 0.52, 0.12], 3, { across: 'z' });
      k.box('wood', w - 0.12, 0.03, 0.28, 0, 0.3, 0.05, { color: DARK });
      // The striped awning hangs between two beams and ends in scallops.
      const strips = 10;
      const roof = (u: number, v: number): V3 => {
        const z = -d / 2 - 0.05 + v * (d + 0.24);
        return [(u - 0.5) * (w + 0.12), 1.53 - v * 0.25 - Math.sin(v * Math.PI) * 0.035 + Math.cos((u - 0.5) * strips * TAU) * 0.004, z];
      };
      for (let i = 0; i < strips; i++) {
        const strip = (color: Tint) => {
          k.cloth('sailcloth', (u, v) => roof((i + u) / strips, v), 2, 6, 0.01, color);
          const [x, y, z] = roof((i + 0.5) / strips, 1);
          const r = (w + 0.12) / strips / 2;
          k.plate('sailcloth', [[-r, 0], ...Array.from({ length: 7 }, (_, j): [number, number] => [-Math.cos((j / 6) * Math.PI) * r, -0.07 - Math.sin((j / 6) * Math.PI) * 0.05]), [r, 0]], 0.01, x, y, z, { color });
        };
        if (i % 2) strip('#f3ead6');
        else k.dye('#b5382f', () => strip(WHITE));
      }
      // Goods in trays.
      const goods = k.pick(['fruit', 'cloth', 'pots'] as const);
      const top = 0.557;
      for (let i = 0; i < 4; i++) {
        const x = -0.54 + i * 0.36;
        if (goods === 'cloth') {
          for (let j = 0; j < 4; j++) k.rod('cloth', [x, top + 0.045 + (j > 2 ? 0.075 : 0), -0.02 + (j % 3) * 0.1 + (j > 2 ? 0.05 : 0)], [x + 0.27, top + 0.045 + (j > 2 ? 0.075 : 0), -0.02 + (j % 3) * 0.1 + (j > 2 ? 0.05 : 0)], 0.043, 0.043, k.pick(['#a33a4a', '#3a6aa3', '#d8b04a', '#4a8a5a', '#7a4a94']), 9);
        } else if (goods === 'pots') {
          const s = k.range(0.8, 1.1);
          k.lathe('paint', [[0, 0], [0.05, 0], [0.09, 0.07], [0.075, 0.14], [0.045, 0.17], [0.06, 0.2], [0.045, 0.2], [0, 0.16]], x + 0.1, top, k.range(0, 0.25), { color: shade(k.pick(['#c0764a', '#4f7d8c', '#d9cfb8']), s), sides: 12 });
          k.lathe('paint', [[0, 0], [0.04, 0], [0.09, 0.045], [0.08, 0.045], [0, 0.015]], x + 0.24, top, k.range(0, 0.25), { color: '#8c4a3c', sides: 12 });
        } else {
          k.in([x + 0.135, top, 0.12], () => {
            for (const s of [-1, 1]) k.box('pale', 0.31, 0.07, 0.015, 0, 0, s * 0.19).box('pale', 0.015, 0.07, 0.38, s * 0.15, 0, 0);
            const color = ['#c23b2c', '#e0962f', '#7ba23a', '#8a4a86'][i];
            for (let j = 0; j < 20; j++) k.ball('paint', 0.036, -0.11 + (j % 4) * 0.073 + k.range(-0.008, 0.008), 0.05 + k.range(0, 0.02), -0.15 + Math.floor(j / 4) * 0.074, { color: shade(color, k.range(0.8, 1.15)), sides: 6 });
          }, [0.12, 0, 0]);
        }
      }
      k.in([-0.55, 0, -0.18], () => sack(k, 0.14, 0.28, '#cdb48a'));
      k.in([0.5, 0, -0.2], () => crate(k, 0.34, 0.3, 0.34, { open: true }));
      k.in([0.74, 1.02, 0.5], () => lanternBody(k, false, 0.7));
    },
  },
  cart: {
    shadeTo: 0.4,
    draw: (k) => {
      const [w, l, y] = [0.62, 0.95, 0.34];
      for (const s of [-1, 1]) {
        wheel(k, s * (w / 2 + 0.06), 0.3, 0.02);
        k.beam('wood', [s * 0.2, y - 0.02, -l / 2], [s * 0.24, 0.27, l / 2 + 0.42], 0.045, 0.05);
        // Sides that lean out.
        for (let i = 0; i < 2; i++) k.box('wood', 0.022, 0.13, l, s * (w / 2 - 0.02 + i * 0.03), y + 0.04 + i * 0.135, -0.05, { rz: -s * 0.2, color: shade(WHITE, k.range(0.8, 1.05)) });
        for (const z of [-0.45, 0, 0.36]) k.beam('wood', [s * (w / 2), y, z - 0.03], [s * (w / 2 + 0.075), y + 0.33, z - 0.03], 0.035, 0.035, DARK);
      }
      k.rod('wood', [-w / 2 - 0.06, 0.3, 0.02], [w / 2 + 0.06, 0.3, 0.02], 0.024, 0.024, DARK);
      boards(k, 'wood', [w, 0.028, l], [0, y, -0.05], 5);
      for (const z of [-l / 2 - 0.05, l / 2 - 0.06]) for (let i = 0; i < 2; i++) k.box('wood', w + i * 0.06, 0.125, 0.022, 0, y + 0.035 + i * 0.132, z, { color: shade(WHITE, k.range(0.8, 1.05)) });
      // A leg keeps it level.
      k.beam('wood', [0, 0, l / 2 + 0.2], [0, 0.3, l / 2 + 0.05], 0.04);
      k.rod('wood', [-0.24, 0.275, l / 2 + 0.36], [0.24, 0.275, l / 2 + 0.36], 0.018);
      k.ball('thatch', [w / 2 - 0.01, 0.17, l / 2 - 0.04], 0, y + 0.2, -0.05, { color: '#d9b65e', sides: 14 });
      straw(k, 90, () => {
        const [a, r] = [k.random() * TAU, Math.sqrt(k.random())];
        return [Math.cos(a) * r * 0.29, y + 0.2 + Math.sqrt(1 - r * r) * 0.165, -0.05 + Math.sin(a) * r * 0.42];
      }, 0.07);
      // A hay fork is stuck in it.
      k.rod('wood', [0.1, y + 0.32, 0.05], [0.28, y + 0.85, 0.3], 0.013, 0.013, '#d8b98c', 6);
    },
  },
  wagon: {
    shadeTo: 0.45,
    draw: (k) => {
      const [w, l, y] = [0.82, 1.62, 0.42];
      for (const s of [-1, 1]) {
        wheel(k, s * (w / 2 + 0.07), 0.34, -0.5, 12);
        wheel(k, s * (w / 2 + 0.07), 0.27, 0.52, 10);
        for (let i = 0; i < 2; i++) k.box('wood', 0.03, 0.14, l, s * (w / 2 - 0.01), y + 0.03 + i * 0.145, 0, { color: shade(WHITE, k.range(0.8, 1.05)) });
        for (const z of [-0.7, -0.25, 0.25, 0.7]) k.box('wood', 0.03, 0.32, 0.045, s * (w / 2 + 0.018), y, z, { color: DARK });
      }
      for (const [z, r] of [[-0.5, 0.34], [0.52, 0.27]]) {
        k.rod('wood', [-w / 2 - 0.07, r, z], [w / 2 + 0.07, r, z], 0.026, 0.026, DARK);
        k.box('wood', 0.5, y - r, 0.09, 0, r, z, { color: DARK });
      }
      boards(k, 'wood', [w, 0.03, l], [0, y, 0], 6);
      for (const z of [-1, 1]) for (let i = 0; i < 2; i++) k.box('wood', w, 0.14, 0.028, 0, y + 0.03 + i * 0.145, z * (l / 2), { color: shade(WHITE, k.range(0.8, 1.05)) });
      k.box('wood', w - 0.06, 0.03, 0.2, 0, y + 0.3, l / 2 + 0.02);
      k.beam('wood', [0, 0.27, 0.5], [0, 0.16, 1.02], 0.05);
      k.rod('wood', [-0.26, 0.17, 0.98], [0.26, 0.17, 0.98], 0.02);
      // The cover over its hoops.
      const from = y + 0.29;
      const arch = (a: number, z: number, r: number): V3 => [Math.sin(a) * r * 0.98, from + Math.max(0, Math.cos(a)) ** 0.8 * r * 1.75, z];
      k.dye('#e9dcc0', () =>
        k.cloth('sailcloth', (u, v) => {
          const a = (0.5 - u) * Math.PI;
          const rib = Math.abs(Math.sin(v * Math.PI * 4));
          return arch(a, -l / 2 - 0.02 + v * (l - 0.2) + (Math.abs(v - 0.5) > 0.49 ? Math.cos(a) * 0.1 * Math.sign(v - 0.5) : 0), 0.45 - rib * 0.028);
        }, 12, 20, 0.012, WHITE),
      );
      for (const z of [-l / 2 + 0.02, l / 2 - 0.2]) k.tube('wood', Array.from({ length: 9 }, (_, i) => arch(-Math.PI / 2 + (i / 8) * Math.PI, z, 0.425)), Array.from({ length: 9 }, () => 0.014), DARK, { sides: 5, steps: 2 });
      k.in([-0.18, y + 0.03, 0.45], () => sack(k, 0.15, 0.32, '#cdb48a'));
      k.in([0.18, y + 0.03, 0.42], () => crate(k, 0.3, 0.28, 0.3));
      k.in([w / 2 + 0.03, y + 0.02, 0.02], () => barrel(k, 0.26, 0.095));
      k.in([-w / 2 + 0.05, 0.98, l / 2 - 0.1], () => lanternBody(k, false, 0.6));
    },
  },
  signpost: {
    versions: 3,
    shadeTo: 0.35,
    draw: (k) => {
      k.box('wood', 0.09, 1.45, 0.09, 0, 0, 0, { taper: 0.85 });
      k.gem('wood', 0.075, 0.12, 0, 1.47, 0, { sides: 4, color: DARK });
      const signs = k.pick([2, 3, 3]);
      for (let i = 0; i < signs; i++) {
        const y = 1.22 - i * 0.22;
        k.in([0, y, 0], () => {
          k.plate('wood', [[-0.12, -0.07], [0.4, -0.075], [0.5, 0.005], [0.4, 0.08], [-0.13, 0.07]], 0.03, 0, 0, 0.06, { color: shade('#f0dcc0', k.range(0.85, 1.05)), bevel: 0.006 });
          for (let j = 0; j < 5; j++) chip(k, 'paint', k.range(0.03, 0.06), k.range(0.012, 0.045), 0.004, 0.06 + j * 0.065, -0.014, 0.077, '#33231a', [0, 0, k.range(-0.3, 0.3)]);
          for (const s of [-1, 1]) k.ball('iron', 0.008, 0, s * 0.035, 0.078, { sides: 5 });
        }, i * 2.1 + k.range(-0.4, 0.4));
      }
      for (let i = 0; i < 6; i++) k.rock('stone', 0.14, 0.1, 0.13, Math.cos(i * 1.05) * 0.1, 0, Math.sin(i * 1.05) * 0.1, { ry: i, detail: 1 });
    },
  },
  'lamp-post': {
    shadeTo: 0.3,
    draw: (k) => {
      const on = k.state !== 'out';
      k.lathe('iron', [[0, 0], [0.13, 0], [0.13, 0.05], [0.085, 0.08], [0.075, 0.2], [0.05, 0.24], [0.035, 0.32], [0.028, 1.4], [0.05, 1.44], [0.03, 1.48], [0.03, 1.56], [0, 1.56]], 0, 0, 0, { sides: 12, color: DARK });
      k.hoop('iron', 0.04, 0.012, 0, 0.8, 0, { sides: 10, color: DARK });
      k.rod('iron', [-0.17, 1.4, 0], [0.17, 1.4, 0], 0.012, 0.012, DARK);
      for (const s of [-1, 1]) k.ball('iron', 0.022, s * 0.17, 1.4, 0, { sides: 7, color: DARK });
      k.lathe('iron', [[0, 1.55], [0.09, 1.56], [0.1, 1.58], [0, 1.58]], 0, 0, 0, { sides: 6, color: DARK });
      k.ring(6, 0.095, () => k.beam('iron', [0, 1.57, 0], [0, 1.83, 0.03], 0.013, 0.013, DARK), Math.PI / 6);
      k.lathe('glass', [[0.088, 1.58], [0.12, 1.83]], 0, 0, 0, { sides: 6, color: '#ffe6b0' });
      k.lathe('iron', [[0.1, 1.82], [0.155, 1.83], [0.1, 1.9], [0.045, 1.95], [0.02, 2], [0, 2.02]], 0, 0, 0, { sides: 6, color: DARK });
      if (on) k.ball('glow', [0.045, 0.075, 0.045], 0, 1.69, 0, { color: '#ffb84a', sides: 9 });
      k.post('paint', 0.02, 0.018, 0.06, 0, 1.58, 0, { color: '#f3e6c4' });
    },
  },
  hay: { versions: 3, shadeTo: 0.25, draw: (k) => hay(k, 0.78, 0.48, 0.48) },
  anvil: {
    shadeTo: 0.25,
    draw: (k) => {
      k.post('bark', 0.21, 0.19, 0.3, 0, 0, 0, { sides: 12 });
      k.lathe('pale', [[0, 0], [0.183, 0], [0.18, 0.006], [0, 0.006]], 0, 0.3, 0, { sides: 12 });
      k.box('iron', 0.26, 0.05, 0.18, 0, 0.305, 0, { bevel: 0.012 });
      k.box('iron', 0.14, 0.08, 0.1, 0, 0.35, 0, { bevel: 0.012 });
      k.box('iron', 0.32, 0.1, 0.15, 0.02, 0.425, 0, { bevel: 0.012 });
      k.box('steel', 0.3, 0.006, 0.13, 0.02, 0.524, 0, { bevel: 0.002 });
      k.lathe('iron', [[0.055, 0], [0.05, 0.08], [0.028, 0.16], [0, 0.2]], -0.13, 0.48, 0, { rz: Math.PI / 2, sides: 12 });
      // A hammer and a glowing blade lie ready.
      k.in([0.05, 0.545, 0.01], () => k.rod('wood', [0, 0, 0], [0.24, 0, 0.12], 0.012, 0.014, '#d8b98c', 6).box('iron', 0.05, 0.05, 0.11, 0, -0.012, 0, { ry: -0.46, bevel: 0.008 }));
      for (let i = 0; i < 2; i++) k.rod('iron', [0.23 + i * 0.03, 0, 0.12], [0.17 + i * 0.05, 0.4, 0.1], 0.008);
    },
  },
  forge: {
    shadeTo: 0.4,
    draw: (k) => {
      const on = k.state !== 'out';
      masonry(k, 1.04, 0.5, 0.78, 0, 0, 0, { row: 0.125, stone: 0.24, color: '#e8ded4' });
      k.box('stone', 1.1, 0.06, 0.84, 0, 0.5, 0, { color: '#9a948c' });
      // A bed of coals within a low rim.
      for (const s of [-1, 1]) k.box('stone', 0.07, 0.08, 0.6, s * 0.36, 0.56, 0.02, { color: '#8b847c' });
      k.box('stone', 0.78, 0.08, 0.07, 0, 0.56, 0.31, { color: '#8b847c' });
      for (let i = 0; i < 44; i++) {
        const hot = on && k.random() < 0.6;
        const s = k.range(0.06, 0.11);
        k.rock(hot ? 'glow' : 'stone', s, s * 0.8, s, k.range(-0.29, 0.29), 0.56, k.range(-0.2, 0.26), { color: hot ? k.pick(['#ff5a1a', '#ff8a2a', '#d63a0c']) : '#332e2c', detail: 0 });
      }
      // Hood and chimney.
      masonry(k, 0.98, 0.34, 0.16, 0, 0.56, -0.3, { row: 0.115, stone: 0.24, color: '#d6ccc2' });
      k.box('stone', 1, 0.3, 0.56, 0, 0.93, -0.14, { taper: 0.5, color: '#a39c94' });
      for (const s of [-1, 1]) k.box('stone', 0.1, 0.4, 0.12, s * 0.42, 0.55, 0.06, { color: '#a39c94' });
      k.box('stone', 1.02, 0.05, 0.6, 0, 0.9, -0.12, { color: '#8b847c' });
      masonry(k, 0.46, 0.4, 0.28, 0, 1.2, -0.17, { row: 0.13, stone: 0.22, color: '#d6ccc2' });
      // Bellows on the left, a blade in the fire, tongs on the hooks.
      k.in([-0.6, 0.5, 0.05], () => {
        k.ball('leather', [0.16, 0.08, 0.13], 0, 0.06, 0, { color: '#6b3f26', sides: 12 });
        for (const y of [0, 0.1]) k.plate('wood', [[-0.2, -0.07], [-0.05, -0.14], [0.12, -0.1], [0.2, 0], [0.12, 0.1], [-0.05, 0.14], [-0.2, 0.07]], 0.02, 0, y + 0.01, 0, { rx: -Math.PI / 2 });
        k.rod('iron', [0.18, 0.05, 0], [0.32, 0.08, 0], 0.024, 0.014);
      });
      k.beam('steel', [0.1, 0.64, 0.15], [0.28, 0.7, 0.52], 0.028, 0.01);
      if (on) {
        k.beam('glow', [0.02, 0.63, 0], [0.1, 0.642, 0.15], 0.03, 0.012, '#ff8a2a');
        k.flame(0, 0.61, 0, 0.3).flame(-0.15, 0.6, 0.05, 0.22).flame(0.14, 0.6, -0.05, 0.24);
      }
      for (let i = 0; i < 3; i++) k.rod('iron', [0.3 + i * 0.06, 0.12, 0.415], [0.3 + i * 0.06, 0.4, 0.415], 0.008).hoop('iron', 0.018, 0.005, 0.3 + i * 0.06, 0.42, 0.415, { rx: Math.PI / 2, sides: 8 });
    },
  },
  scarecrow: {
    versions: 2,
    shadeTo: 0.3,
    draw: (k) => {
      k.rod('wood', [0, 0, 0], [0, 1.2, 0], 0.026, 0.022);
      k.rod('wood', [-0.46, 1, 0], [0.46, 0.97, 0], 0.018);
      k.dye('#7a4a34', () => {
        k.add('cloth', shirt(k), WHITE);
        for (const s of [-1, 1]) k.tube('cloth', [[s * 0.1, 0.99, 0], [s * 0.26, 0.98, 0], [s * 0.39, 0.955, 0]], [0.085, 0.07, 0.075], WHITE, { sides: 9 });
      });
      for (const [x, y] of [[-0.08, 0.72], [0.09, 0.84]]) k.plate('cloth', [[-0.045, -0.045], [0.04, -0.04], [0.045, 0.045], [-0.04, 0.04]], 0.008, x, y, 0.118, { rx: -0.1, color: '#c9a45a' });
      straw(k, 34, () => [k.pick([-0.41, 0.41]), 0.96 + k.range(-0.03, 0.03), k.range(-0.03, 0.03)], 0.09);
      straw(k, 24, () => [k.range(-0.13, 0.13), 0.55, k.range(-0.09, 0.09)], 0.1);
      straw(k, 14, () => [k.range(-0.07, 0.07), 1.07, k.range(-0.05, 0.05)], 0.07);
      k.ball('cloth', [0.115, 0.125, 0.11], 0, 1.2, 0, { color: '#d8bd86', sides: 12 });
      k.hoop('leather', 0.06, 0.012, 0, 1.085, 0, { color: '#6b4a2a', sides: 10 });
      for (const s of [-1, 1]) k.ball('paint', 0.02, s * 0.045, 1.22, 0.098, { color: '#1b1410', sides: 6 });
      for (let i = 0; i < 5; i++) chip(k, 'paint', 0.005, 0.024, 0.006, -0.044 + i * 0.022, 1.135 + Math.abs(i - 2) * 0.008, 0.095, '#1b1410');
      k.lathe('leather', [[0.08, 0.02], [0.23, 0], [0.232, 0.012], [0.112, 0.036], [0.095, 0.07], [0.06, 0.13], [0.024, 0.2], [0, 0.21]], 0, 1.27, 0, { color: '#5c4028', sides: 14, rz: 0.1 });
      k.hoop('cloth', 0.104, 0.011, 0, 1.318, 0, { color: '#a83a2c', sides: 12, rz: 0.1 });
      if (k.random() < 0.6) crow(k, 0.3, 1.0, 0);
    },
  },
  'notice-board': {
    versions: 3,
    shadeTo: 0.35,
    draw: (k) => {
      for (const s of [-1, 1]) k.box('wood', 0.065, 1.22, 0.065, s * 0.4, 0, 0, { color: DARK });
      boards(k, 'wood', [0.76, 0.6, 0.03], [0, 0.48, 0], 5, { color: '#e6cba6', rough: 0 });
      for (const y of [0.45, 1.05]) k.box('wood', 0.8, 0.05, 0.05, 0, y, 0, { color: DARK });
      for (const s of [-1, 1]) boards(k, 'wood', [1, 0.022, 0.2], [0, 1.17, s * 0.09], 2, { across: 'z', color: '#b9a08a' });
      k.box('wood', 1.02, 0.03, 0.05, 0, 1.2, 0, { color: DARK });
      const spots: [number, number][] = [[-0.26, 0.86], [-0.02, 0.9], [0.24, 0.84], [-0.22, 0.62], [0.05, 0.61], [0.28, 0.6]];
      for (const [x, y] of spots) if (k.random() < 0.86) notice(k, x, y, 0.024, k.range(0.13, 0.19), k.range(0.17, 0.23), k.range(-0.14, 0.14));
    },
  },
  gallows: {
    shadeTo: 0.4,
    draw: (k) => {
      const [w, d, y] = [1.3, 0.92, 0.5];
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.box('wood', 0.09, y, 0.09, x * (w / 2 - 0.06), 0, z * (d / 2 - 0.06), { color: DARK });
      for (const z of [-1, 1]) k.beam('wood', [-w / 2 + 0.1, 0.06, z * (d / 2 - 0.05)], [w / 2 - 0.1, y - 0.06, z * (d / 2 - 0.05)], 0.04, 0.04, DARK);
      boards(k, 'wood', [w, 0.045, d], [0, y, 0], 9);
      k.box('paint', 0.36, 0.004, 0.36, 0.2, y + 0.046, 0, { color: '#20150e', bevel: 0 });
      boards(k, 'wood', [0.33, 0.012, 0.33], [0.2, y + 0.046, 0], 3, { color: '#b99a7e' });
      k.box('wood', 0.1, 1.75, 0.1, -0.42, y + 0.04, 0);
      k.box('wood', 0.9, 0.09, 0.09, -0.03, 2.25, 0);
      k.beam('wood', [-0.4, 1.85, 0], [-0.05, 2.26, 0], 0.06);
      k.rod('cloth', [0.2, 2.27, 0], [0.2, 1.66, 0], 0.014, 0.014, '#cbb07c', 6);
      k.post('cloth', 0.028, 0.026, 0.13, 0.2, 1.6, 0, { color: '#cbb07c', sides: 8 });
      k.hoop('cloth', 0.085, 0.014, 0.2, 1.5, 0, { rx: Math.PI / 2, color: '#cbb07c', sides: 14 });
      for (let i = 0; i < 3; i++) k.box('wood', 0.4, 0.05, 0.16, -0.3, 0.1 + i * 0.13, d / 2 + 0.4 - i * 0.14, { color: WHITE });
      for (const s of [-1, 1]) k.beam('wood', [-0.3 + s * 0.2, 0, d / 2 + 0.5], [-0.3 + s * 0.2, y, d / 2], 0.03, 0.08, DARK);
      k.box('wood', 0.04, 0.4, 0.04, -0.2, y + 0.04, -0.2, { rz: -0.4 });
    },
  },
  'washing-line': {
    versions: 2,
    shadeTo: 0.3,
    draw: (k) => {
      for (const s of [-1, 1]) {
        k.rod('wood', [s * 0.88, 0, 0], [s * 0.86, 1.45, 0], 0.028, 0.022);
        k.rod('wood', [s * 0.86, 1.36, -0.12], [s * 0.86, 1.36, 0.12], 0.014);
      }
      const drop = (x: number) => 1.36 - (1 - (x / 0.86) ** 2) * 0.1;
      k.tube('cloth', Array.from({ length: 9 }, (_, i): V3 => [-0.86 + (i / 8) * 1.72, drop(-0.86 + (i / 8) * 1.72), 0]), Array.from({ length: 9 }, () => 0.006), '#d8c9a4', { sides: 4, steps: 2 });
      const hang = (x: number, w: number, h: number, color: Tint, shape: (u: number, v: number) => number = () => 1) => {
        const p = k.random() * 6;
        k.cloth('sailcloth', (u, v) => [x + (u - 0.5) * w * shape(u, v), drop(x + (u - 0.5) * w) - v * h + Math.sin(u * 9 + p) * 0.012 * v, Math.sin(u * 8 + p) * 0.035 * v + v * 0.05], 10, 7, 0.008, color);
        for (const s of [-1, 1]) chip(k, 'pale', 0.012, 0.045, 0.02, x + s * w * 0.42, drop(x) - 0.018, 0, WHITE);
      };
      hang(-0.56, 0.44, 0.62, '#f1ebdc');
      k.dye('#5a7fae', () => hang(-0.06, 0.4, 0.5, WHITE, (_u, v) => (v < 0.35 ? 1.15 : 0.72)));
      hang(0.32, 0.22, 0.36, '#d9b06a');
      hang(0.62, 0.28, 0.52, '#c96a5a', (_u, v) => 0.7 + v * 0.35);
      k.in([0.2, 0, 0.12], () => {
        k.lathe('thatch', [[0, 0], [0.13, 0], [0.18, 0.17], [0.165, 0.17], [0.12, 0.03]], 0, 0, 0, { color: '#c89c5a', sides: 14 });
        k.ball('cloth', [0.15, 0.06, 0.15], 0, 0.14, 0, { color: '#efe8d8', sides: 10 });
      });
    },
  },
};

function shirt(k: Kit) {
  // A loose shirt, wider below, with folds.
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const [rows, sides] = [7, 18];
  const p = k.random() * 6;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * TAU;
      const fold = 1 + Math.sin(a * 6 + p) * 0.09 * (1 - t);
      const r = (0.17 - t * 0.05 - (t > 0.85 ? (t - 0.85) * 0.4 : 0)) * fold;
      position.push(Math.cos(a) * r * 1.05, 0.52 + t * 0.54 + Math.sin(a * 5 + p) * 0.015 * (1 - t), Math.sin(a) * r * 0.75);
      normal.push(Math.cos(a), 0.15, Math.sin(a));
      if (i && j) {
        const b = i * (sides + 1) + j;
        index.push(b - sides - 2, b - 1, b - sides - 1, b - sides - 1, b - 1, b);
      }
    }
  }
  return { position, normal, index };
}

function crow(k: Kit, x: number, y: number, z: number) {
  k.in([x, y, z], () => {
    k.ball('paint', [0.04, 0.042, 0.075], 0, 0.055, 0, { color: '#1c1d26', rx: -0.35, sides: 9 });
    k.ball('paint', 0.032, 0, 0.115, 0.055, { color: '#1c1d26', sides: 8 });
    k.spike('paint', [0, 0.112, 0.08], [0, 0.1, 0.13], 0.012, '#2d2a28', 5);
    k.plate('paint', [[-0.025, 0], [0.025, 0], [0.035, -0.1], [-0.035, -0.1]], 0.01, 0, 0.05, -0.06, { rx: 1.0, color: '#15161d' });
    for (const s of [-1, 1]) k.rod('paint', [s * 0.015, 0.02, 0], [s * 0.015, -0.02, 0.005], 0.004, 0.004, '#2d2a28', 3);
  }, 0.7);
}

