/** Barrels, crates, chests and other things to put things in. */

import { lathe } from '../sculpt/solids';
import { book, boards, chip, coins, DARK, studs, WHITE } from './bits';
import type { PropModel } from './index';
import { shade, type Kit, type Tint } from './kit';

const TAU = Math.PI * 2;

/** A barrel of staves with iron hoops, standing on (x, y, z). */
export function barrel(k: Kit, h = 0.64, r = 0.25, o: { open?: Tint; color?: Tint } = {}) {
  const { open, color = '#efd9bd' } = o;
  const at = (t: number) => r * (0.8 + 0.2 * Math.sin(t * Math.PI));
  const staves = 14;
  // Every stave has its own shade.
  const tones = Array.from({ length: staves }, () => k.range(0.72, 1.1));
  for (let s = 0; s < staves; s++) {
    const [a0, a1] = [((s + 0.04) / staves) * TAU, ((s + 0.96) / staves) * TAU];
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      for (const a of [a0, a1]) {
        p.push(Math.cos(a) * at(t), t * h, Math.sin(a) * at(t));
        n.push(Math.cos((a0 + a1) / 2 + (a - (a0 + a1) / 2) * 1.5), (t - 0.5) * 0.7, Math.sin((a0 + a1) / 2 + (a - (a0 + a1) / 2) * 1.5));
      }
      if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    }
    k.add('wood', { position: p, normal: n, index: idx }, shade(color, tones[s]));
  }
  const top = at(1);
  k.add('wood', lathe([[top * 0.985, h * 0.03], [top * 1.0, h], [top * 0.88, h], [top * 0.88, h - 0.03]], 18), shade(color, 0.7));
  k.add('wood', lathe([[at(0), 0.002], [0, 0.002]], 14), shade(color, 0.4));
  if (open === undefined) k.in([0, h - 0.035, 0], () => {
    k.lathe('wood', [[0, 0], [top * 0.9, 0], [top * 0.9, 0.008], [0, 0.008]], 0, 0, 0, { color: shade(color, 0.92), sides: 18 });
    for (let i = -2; i <= 2; i++) chip(k, 'paint', 0.005, 0.002, Math.sqrt(1 - (i * 0.32) ** 2) * top * 1.6, i * top * 0.32, 0.008, 0, '#2a1a10');
  });
  else k.lathe('paint', [[0, 0], [top * 0.9, 0], [top * 0.9, 0.01], [0, 0.01]], 0, h - 0.07, 0, { color: open, sides: 18 });
  for (const t of [0.05, 0.27, 0.7, 0.92]) {
    const wide = 0.035;
    k.add('iron', lathe([[at(t) + 0.002, t * h], [at(t) + 0.009, t * h], [at(t + wide / h) + 0.009, t * h + wide], [at(t + wide / h) + 0.002, t * h + wide]], 18), WHITE);
  }
}

/** A crate of boards in a frame, standing on (0, 0, 0). */
export function crate(k: Kit, w: number, h: number, d: number, o: { color?: Tint; open?: boolean } = {}) {
  const { color = '#f0dcc0', open = false } = o;
  const t = 0.05;
  k.box('wood', w - 0.05, open ? h * 0.5 : h - 0.04, d - 0.05, 0, 0.02, 0, { color: shade(color, 0.42), bevel: 0 });
  const side = (turn: number, wide: number, deep: number) =>
    k.in([0, 0, 0], () => {
      const rows = Math.max(3, Math.round(h / 0.13));
      const high = (h - 0.02) / rows;
      for (let i = 0; i < rows; i++) k.box('wood', wide - 0.02, high - 0.008, 0.02, 0, 0.01 + i * high, deep / 2 - 0.018, { color: shade(color, k.range(0.72, 1)), bevel: 0 });
      const z = deep / 2 - 0.003;
      for (const s of [-1, 1]) k.box('wood', t, h, 0.022, s * (wide / 2 - t / 2), 0, z, { color, bevel: 0 });
      for (const y of [0, h - t]) k.box('wood', wide - t * 2, t, 0.022, 0, y, z, { color, bevel: 0 });
      chip(k, 'wood', Math.hypot(wide - t * 2, h - t * 2), t * 0.85, 0.018, 0, h / 2 - t * 0.42, z - 0.003, shade(color, 0.92), [0, 0, Math.atan2(h - t * 2, wide - t * 2)]);
    }, turn);
  side(0, w, d);
  side(Math.PI, w, d);
  side(Math.PI / 2, d, w);
  side(-Math.PI / 2, d, w);
  if (!open) {
    boards(k, 'wood', [w - 0.03, 0.022, d - 0.03], [0, h - 0.02, 0], 5, { color: shade(color, 0.95), plain: true });
    for (const s of [-1, 1]) k.box('wood', t, 0.02, d - 0.04, s * (w / 2 - t * 1.4), h + 0.002, 0, { color, bevel: 0.004 });
  }
}

/** A filled sack with a tied neck. */
export function sack(k: Kit, r: number, h: number, color: Tint, tied = true) {
  const wobble = k.random() * 6;
  const raw = lathe([[0, 0], [r * 0.85, 0.005], [r * 1.02, h * 0.18], [r, h * 0.42], [r * 0.82, h * 0.68], [r * 0.4, h * 0.84], [r * 0.2, h * 0.9], [r * 0.34, h], [r * 0.1, h * 0.97]], 16, 1.2);
  const position = Array.from(raw.position);
  for (let i = 0; i < position.length; i += 3) {
    const a = Math.atan2(position[i + 2], position[i]);
    const y = position[i + 1] / h;
    const fold = 1 + Math.sin(a * 3 + wobble) * 0.05 + Math.sin(a * 7 + wobble * 2) * 0.05 * y;
    position[i] *= fold;
    position[i + 2] *= fold * 0.92;
  }
  k.add('cloth', { ...raw, position }, color);
  if (tied) k.hoop('leather', r * 0.22, 0.012, 0, h * 0.89, 0, { color: '#6b4a2a', sides: 10 });
}

function chest(k: Kit, open: boolean) {
  const [w, h, d] = [0.58, 0.27, 0.36];
  const frame = (y: number, high: number) => {
    for (const x of [-0.2, 0.2]) k.box('iron', 0.045, high, d + 0.016, x, y, 0, { bevel: 0.004 });
    for (const x of [-1, 1]) k.box('iron', 0.018, high, d + 0.012, x * (w / 2 - 0.002), y, 0, { bevel: 0.004 });
  };
  boards(k, 'wood', [w - 0.02, 0.02, d], [0, 0, 0], 3, { across: 'z' });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      k.box('wood', w, h / 2 - 0.004, 0.03, 0, i * (h / 2), s * (d / 2 - 0.015), { color: shade('#d9b48a', k.range(0.85, 1.05)), bevel: 0.005 });
      k.box('wood', 0.03, h / 2 - 0.004, d - 0.06, s * (w / 2 - 0.015), i * (h / 2), 0, { color: shade('#d9b48a', k.range(0.8, 1)), bevel: 0.005 });
    }
    for (const x of [-0.2, 0.2]) k.box('iron', 0.045, h, 0.012, x, 0, s * (d / 2 + 0.002), { bevel: 0.003 });
    k.box('iron', w + 0.012, 0.03, 0.01, 0, h - 0.03, s * (d / 2 + 0.002), { bevel: 0.002 });
    k.hoop('iron', 0.035, 0.007, s * (w / 2 + 0.012), 0.16, 0, { rz: Math.PI / 2, sides: 10 });
    studs(k, 2, 0.8, 0, 0.05, s * (d / 2 + 0.01), 0.009, 'iron');
  }
  k.box('paint', w - 0.06, 0.01, d - 0.06, 0, open ? 0.12 : h - 0.02, 0, { color: '#1d120b', bevel: 0 });
  // The lid is a slice of a drum that turns around its back edge.
  k.in([0, h, -d / 2], () => {
    const arc = (r: number): [number, number][] => Array.from({ length: 11 }, (_, i) => [-Math.cos((i / 10) * Math.PI) * r, Math.sin((i / 10) * Math.PI) * r * 0.72]);
    const slab = (len: number, x: number, r: number, material: 'wood' | 'iron' | 'gold', color: Tint, hollow: boolean) =>
      k.plate(material, hollow ? [...arc(r), ...arc(r - 0.03).reverse()] : arc(r), len, x, 0.004, d / 2, { ry: Math.PI / 2, color, bevel: 0.003 });
    slab(w - 0.04, 0, d / 2, 'wood', '#d9b48a', true);
    for (const s of [-1, 1]) slab(0.025, s * (w / 2 - 0.0125), d / 2, 'wood', '#c39a70', false);
    for (const x of [-0.2, 0.2]) slab(0.045, x, d / 2 + 0.008, 'iron', WHITE, true);
    k.box('gold', 0.1, 0.08, 0.016, 0, -0.045, d + 0.008, { bevel: 0.006 });
    k.ball('paint', [0.01, 0.014, 0.006], 0, 0, d + 0.018, { color: '#1a120a', sides: 6 });
  }, [open ? -1.75 : 0, 0, 0]);
  frame(0, 0.02);
  if (open) {
    k.ball('gold', [w / 2 - 0.045, 0.1, d / 2 - 0.045], 0, 0.17, 0, { color: '#e6c27a', sides: 14 });
    coins(k, 34, 0.15, (r) => 0.265 - r * 0.42);
    for (let i = 0; i < 6; i++) k.gem('shine', 0.022, 0.04, k.range(-0.2, 0.2), k.range(0.24, 0.265), k.range(-0.09, 0.1), { color: k.pick(['#e0304e', '#2fae6a', '#3f7ff0']), rz: k.range(-1, 1) });
  }
}

export const containers: Record<string, PropModel> = {
  barrel: { versions: 3, shadeTo: 0.35, draw: (k) => barrel(k) },
  crate: { versions: 3, shadeTo: 0.3, draw: (k) => crate(k, 0.56, 0.52, 0.56) },
  crates: {
    versions: 3,
    shadeTo: 0.4,
    draw: (k) => {
      k.in([-0.22, 0, 0.02], () => crate(k, 0.54, 0.52, 0.54), k.range(-0.12, 0.12));
      if (k.random() < 0.5) k.in([0.3, 0, -0.06], () => barrel(k, 0.56, 0.21));
      else k.in([0.3, 0, -0.05], () => crate(k, 0.44, 0.44, 0.46, { color: '#d3bb9a' }), k.range(-0.3, 0.1));
      k.in([-0.18, 0.55, 0], () => crate(k, 0.46, 0.44, 0.44, { color: '#dcc3a0' }), k.range(-0.5, 0.5));
      k.in([0.3, 0, 0.32], () => sack(k, 0.14, 0.26, '#cdb48a'));
    },
  },
  sacks: {
    versions: 3,
    shadeTo: 0.3,
    draw: (k) => {
      k.in([-0.17, 0, -0.08], () => sack(k, 0.19, 0.42, '#cdb48a'), k.random() * 6);
      k.in([0.19, 0, -0.05], () => sack(k, 0.17, 0.36, '#b99f78'), k.random() * 6);
      k.in([0.02, 0, 0.2], () => {
        // The open one shows its grain.
        const r = 0.15;
        k.add('cloth', lathe([[0, 0], [r * 0.9, 0], [r * 1.05, 0.08], [r * 0.95, 0.2], [r * 1.08, 0.24], [r * 1.02, 0.262], [r * 0.86, 0.24], [r * 0.84, 0.2]], 14, 1.2), '#d8c29a');
        k.ball('dirt', [r * 0.88, 0.055, r * 0.88], 0, 0.2, 0, { color: '#ffd98a', sides: 12 });
        for (let i = 0; i < 18; i++) k.ball('paint', [0.012, 0.008, 0.008], k.range(-0.1, 0.1), 0.246, k.range(-0.09, 0.09), { color: '#e7c06a', sides: 4, ry: k.random() * 3 });
      });
    },
  },
  chest: { shadeTo: 0.2, draw: (k) => chest(k, k.state === 'open') },
  urn: {
    versions: 4,
    shadeTo: 0.25,
    draw: (k) => {
      const clay: Tint = k.pick(['#c0764a', '#4f7d8c', '#d9cfb8', '#8c4a3c']);
      const band: Tint = k.pick(['#efe0bf', '#2b2622', '#e0a83c']);
      const profile: [number, number][] = [[0.09, 0], [0.1, 0.015], [0.085, 0.04], [0.17, 0.18], [0.2, 0.3], [0.185, 0.4], [0.11, 0.49], [0.085, 0.53], [0.12, 0.575], [0.13, 0.59]];
      if (k.state === 'broken') {
        const cut = 0.24;
        const sides = 18;
        const raw = lathe([...profile.filter(([, y]) => y < cut), [0.19, cut], [0.175, cut], [0.15, 0.17], [0, 0.03]], sides);
        const position = Array.from(raw.position);
        for (let i = 0; i < position.length; i += 3) {
          if (position[i + 1] < cut - 0.001) continue;
          const a = Math.atan2(position[i + 2], position[i]);
          position[i + 1] += Math.sin(a * 3 + 1) * 0.05 + Math.sin(a * 7) * 0.035;
        }
        k.add('paint', { ...raw, position }, clay);
        for (let i = 0; i < 11; i++) {
          const a = k.random() * TAU;
          const r = k.range(0.16, 0.34);
          const s = k.range(0.035, 0.08);
          k.plate('paint', [[-s, -s * 0.5], [s * 0.7, -s * 0.8], [s, s * 0.4], [-s * 0.3, s]], 0.014, Math.cos(a) * r, 0.012, Math.sin(a) * r, { rx: Math.PI / 2 + k.range(-0.3, 0.3), ry: k.random() * 6, color: shade(clay, k.range(0.7, 1.05)) });
        }
        k.ball('dirt', [0.13, 0.03, 0.1], 0.13, 0, 0.12, { color: '#8a7f78' });
        return;
      }
      k.lathe('paint', [[0, 0], ...profile, [0.115, 0.59], [0.075, 0.53], [0, 0.5]], 0, 0, 0, { color: clay, sides: 20 });
      for (const [y, r] of [[0.235, 0.19], [0.34, 0.2]]) k.lathe('paint', [[r - 0.012, -0.012], [r + 0.0045, -0.009], [r + 0.0045, 0.009], [r - 0.012, 0.012]], 0, y, 0, { color: band, sides: 20 });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        k.gem('paint', 0.016, 0.05, Math.sin(a) * 0.196, 0.285, Math.cos(a) * 0.196, { color: band, sides: 4 });
      }
      for (const s of [-1, 1]) k.tube('paint', [[s * 0.08, 0.53, 0], [s * 0.2, 0.545, 0], [s * 0.235, 0.46, 0], [s * 0.17, 0.4, 0]], [0.014, 0.015, 0.015, 0.014], clay, { sides: 6 });
    },
  },
  cauldron: {
    shadeTo: 0.3,
    draw: (k) => {
      k.lathe('iron', [[0, 0.1], [0.14, 0.12], [0.25, 0.22], [0.28, 0.36], [0.25, 0.48], [0.235, 0.52], [0.275, 0.55], [0.275, 0.575], [0.215, 0.565], [0.215, 0.5]], 0, 0, 0, { sides: 22, color: DARK });
      k.ring(3, 0.17, () => k.tube('iron', [[0, 0.18, 0], [0, 0.08, 0.05], [0, 0, 0.07]], [0.034, 0.026, 0.03], DARK, { sides: 6 }));
      for (const s of [-1, 1]) k.hoop('iron', 0.05, 0.011, s * 0.285, 0.44, 0, { rx: Math.PI / 2, ry: Math.PI / 2, sides: 12, color: DARK });
      k.lathe('glow', [[0.217, 0], [0.1, 0], [0, 0.004]], 0, 0.532, 0, { color: '#2f8c3a', sides: 20 });
      for (let i = 0; i < 11; i++) {
        const [a, r] = [k.random() * TAU, Math.sqrt(k.random()) * 0.17];
        k.ball('glow', k.range(0.012, 0.034), Math.cos(a) * r, 0.535, Math.sin(a) * r, { color: '#4fbf4a', sides: 7 });
      }
      // The ladle, and wood below.
      k.rod('wood', [0.05, 0.5, 0.05], [0.24, 0.84, 0.12], 0.012, 0.014);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + k.range(-0.2, 0.2);
        k.rod('bark', [Math.cos(a) * 0.04, 0.055, Math.sin(a) * 0.04], [Math.cos(a) * 0.29, 0.024, Math.sin(a) * 0.29], 0.024, 0.022, '#7a6252', 6);
      }
      for (let i = 0; i < 6; i++) k.rock('glow', 0.05, 0.04, 0.05, k.range(-0.1, 0.1), 0, k.range(-0.1, 0.1), { color: '#ff5a1a', detail: 0 });
    },
  },
  bookpile: {
    versions: 4,
    shadeTo: 0.15,
    draw: (k) => {
      let y = 0;
      const count = k.pick([4, 5, 6]);
      for (let i = 0; i < count; i++) {
        const h = k.range(0.03, 0.055);
        book(k, k.range(-0.02, 0.02) - 0.03, y, k.range(-0.02, 0.02), k.range(-0.5, 0.5), { w: k.range(0.19, 0.24), d: k.range(0.14, 0.17), h });
        y += h;
      }
      book(k, 0.17, 0, 0.07, 0.9, { w: 0.19, d: 0.14, h: 0.045 });
      // One lies open.
      k.in([-0.1, 0, 0.2], () => {
        k.box('leather', 0.27, 0.008, 0.17, 0, 0, 0, { color: '#6d3a24', bevel: 0 });
        for (const s of [-1, 1]) {
          k.cloth('paper', (u, v) => [s * u * 0.125, 0.012 + Math.sin(Math.min(1, u * 1.1 + 0.05) * Math.PI) * 0.022, (v - 0.5) * 0.155], 6, 1, 0.004, '#fff6df');
          for (let i = 0; i < 6; i++) chip(k, 'paint', 0.07, 0.001, 0.005, s * 0.065, 0.037, -0.055 + i * 0.02, '#5a4a3a');
        }
      }, 0.3);
    },
  },
};
