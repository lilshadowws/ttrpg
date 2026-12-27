/** Halls, prisons and what stands in them. */

import { hoop, lathe } from '../sculpt/solids';
import { boards, chain, chip, DARK, roundMasonry, WHITE } from './bits';
import type { PropModel } from './index';
import { shade, type Kit, type Tint, type V3 } from './kit';
import type { PropMaterial } from './materials';

const TAU = Math.PI * 2;

/** The foot of a statue. Returns its height. */
export function plinth(k: Kit, w: number, h: number, material: PropMaterial = 'stone', color: Tint = '#d8d2c8'): number {
  k.box(material, w, h * 0.28, w, 0, 0, 0, { color, bevel: 0.015 });
  k.box(material, w * 0.84, h * 0.5, w * 0.84, 0, h * 0.28, 0, { color: shade(color, 0.92), bevel: 0.01 });
  k.box(material, w * 0.94, h * 0.22, w * 0.94, 0, h * 0.78, 0, { color, bevel: 0.015 });
  return h;
}

/** A carved head with a face, its chin at the origin. */
export function carvedHead(k: Kit, material: PropMaterial, r: number, color: Tint, o: { hood?: boolean; helmet?: boolean; hair?: boolean } = {}) {
  k.ball(material, [r * 0.82, r * 1.08, r * 0.92], 0, r, 0, { color, sides: 12 });
  k.box(material, r * 0.26, r * 0.55, r * 0.3, 0, r * 0.68, r * 0.86, { color, taper: 0.55, bevel: r * 0.05 });
  k.box(material, r * 1.15, r * 0.16, r * 0.25, 0, r * 1.2, r * 0.76, { color, bevel: r * 0.05 });
  k.box(material, r * 0.5, r * 0.09, r * 0.15, 0, r * 0.42, r * 0.8, { color: shade(color, 0.7), bevel: 0 });
  for (const s of [-1, 1]) k.ball(material, r * 0.13, s * r * 0.33, r * 1.06, r * 0.78, { color: shade(color, 0.6), sides: 6 });
  if (o.helmet) {
    k.lathe(material, [[r * 0.98, 0], [r * 1.02, r * 0.1], [r * 0.95, r * 0.6], [r * 0.55, r * 0.98], [0, r * 1.12]], 0, r * 1.18, 0, { color: shade(color, 0.92), sides: 14 });
    k.plate(material, [[-r, 0], [-r * 0.7, r * 1.1], [r * 0.4, r * 1.35], [r, r * 0.6], [r * 0.7, r * 0.2], [0, r * 0.9]], r * 0.16, 0, r * 1.5, 0, { ry: -Math.PI / 2, color });
  }
  if (o.hood) k.lathe(material, [[r * 1.12, 0], [r * 1.14, r], [r * 0.85, r * 1.7], [0, r * 2.15]], 0, r * 0.05, -r * 0.3, { color: shade(color, 0.9), sides: 13 });
  if (o.hair) {
    k.ball(material, [r * 0.98, r * 1.05, r * 0.98], 0, r * 1.16, -r * 0.16, { color: shade(color, 0.86), sides: 12 });
    for (const s of [-1, 1]) k.tube(material, [[s * r * 0.7, r * 1.3, r * 0.2], [s * r * 0.95, r * 0.6, 0], [s * r * 0.85, -r * 0.5, r * 0.1]], [r * 0.3, r * 0.32, r * 0.1], shade(color, 0.86), { sides: 6 });
  }
}

/** A robe with folds: rings of radius by height, given as [radius, height]. */
export function robe(k: Kit, material: PropMaterial, profile: readonly (readonly [number, number])[], color: Tint, folds = 9, deep = 0.09, depth = 0.8) {
  const raw = lathe(profile, folds * 4, 1.1);
  const position = Array.from(raw.position);
  const top = profile[profile.length - 1][1];
  for (let i = 0; i < position.length; i += 3) {
    const a = Math.atan2(position[i + 2], position[i]);
    const f = 1 + Math.sin(a * folds) * deep * Math.max(0, 1 - position[i + 1] / (top * 0.95));
    position[i] *= f;
    position[i + 2] *= f * depth;
  }
  k.add(material, { ...raw, position }, color);
}

function warrior(k: Kit) {
  const c: Tint = '#c9c4ba';
  const m = 'stone' as const;
  const y = plinth(k, 0.68, 0.34);
  k.box('bronze', 0.3, 0.1, 0.01, 0, 0.13, 0.29, { bevel: 0.003 });
  k.in([0, y, 0], () => {
    for (const s of [-1, 1]) {
      k.box(m, 0.1, 0.05, 0.19, s * 0.095, 0, 0.03, { color: c });
      k.tube(m, [[s * 0.095, 0.03, 0], [s * 0.1, 0.27, 0.015], [s * 0.08, 0.56, 0]], [0.05, 0.062, 0.085], c, { sides: 9 });
      k.ball(m, 0.055, s * 0.1, 0.29, 0.035, { color: c, sides: 8 });
    }
    // Skirt of plates, breastplate and belt.
    k.ring(9, 0.13, () => k.box(m, 0.095, 0.2, 0.025, 0, 0.42, 0.01, { rx: -0.14, color: shade(c, 0.9), bevel: 0.006 }));
    k.lathe(m, [[0.13, 0.58], [0.145, 0.62], [0.13, 0.68], [0.18, 0.86], [0.19, 0.95], [0.13, 1.04], [0.06, 1.07], [0.055, 1.14]], 0, 0, 0, { color: c, sides: 16 });
    k.hoop(m, 0.14, 0.018, 0, 0.62, 0, { color: shade(c, 0.85), sides: 16 });
    for (const s of [-1, 1]) {
      k.ball(m, [0.085, 0.07, 0.09], s * 0.21, 0.98, 0, { color: c, sides: 10 });
      // Both hands rest on the sword.
      k.tube(m, [[s * 0.215, 0.95, 0.01], [s * 0.225, 0.78, 0.09], [s * 0.04, 0.68, 0.23]], [0.055, 0.052, 0.04], c, { sides: 8 });
      k.ball(m, 0.045, s * 0.025, 0.685 + s * 0.02, 0.235, { color: c, sides: 7 });
    }
    k.plate(m, [[-0.035, 0.6], [0.035, 0.6], [0.03, 0.08], [0, 0], [-0.03, 0.08]], 0.022, 0, 0.0, 0.235, { color: '#dcd8d0', bevel: 0.007 });
    k.box(m, 0.22, 0.03, 0.04, 0, 0.6, 0.235, { color: shade(c, 0.85) }).ball(m, 0.032, 0, 0.77, 0.235, { color: c, sides: 7 });
    // The cloak falls behind.
    k.cloth(m, (u, v) => [(u - 0.5) * (0.36 + v * 0.2), 1.0 - v * 0.95, -0.1 - Math.sin(v * 1.5) * 0.12 - Math.sin(u * 16) * 0.016 * v], 14, 6, 0.03, shade(c, 0.88));
    k.in([0, 1.1, 0], () => carvedHead(k, m, 0.095, c, { helmet: true }));
  });
}

function gargoyle(k: Kit) {
  const m = 'stone' as const;
  const c: Tint = '#a9a6a4';
  const y = plinth(k, 0.7, 0.4, 'stone', '#c4beb4');
  k.in([0, y, 0], () => {
    // Crouching, claws over the edge.
    k.ball(m, [0.17, 0.23, 0.17], 0, 0.35, -0.04, { color: c, rx: 0.45, sides: 12 });
    k.ball(m, [0.19, 0.14, 0.13], 0, 0.49, 0.06, { color: c, sides: 12 });
    for (const s of [-1, 1]) {
      k.tube(m, [[s * 0.11, 0.2, -0.05], [s * 0.26, 0.33, 0.1], [s * 0.2, 0.06, 0.13], [s * 0.2, 0.03, 0.24]], [0.09, 0.075, 0.045, 0.045], c, { sides: 8 });
      k.tube(m, [[s * 0.17, 0.52, 0.06], [s * 0.25, 0.33, 0.17], [s * 0.1, 0.05, 0.27]], [0.065, 0.05, 0.04], c, { sides: 8 });
      for (let i = -1; i <= 1; i++) {
        k.spike(m, [s * 0.1 + i * 0.026, 0.045, 0.29], [s * 0.1 + i * 0.032, -0.03, 0.36], 0.014, c, 5);
        k.spike(m, [s * 0.2 + i * 0.028, 0.03, 0.27], [s * 0.2 + i * 0.034, -0.02, 0.33], 0.014, c, 5);
      }
      // Wings: three fingers and the skin between them.
      const root: V3 = [s * 0.09, 0.56, -0.12];
      const wrist: V3 = [s * 0.33, 0.93, -0.24];
      const tips: V3[] = [[s * 0.62, 0.86, -0.3], [s * 0.58, 0.5, -0.31], [s * 0.4, 0.24, -0.27], [s * 0.1, 0.24, -0.17]];
      k.tube(m, [root, [s * 0.2, 0.75, -0.21], wrist], [0.045, 0.034, 0.03], c, { sides: 7 });
      for (const tip of tips.slice(0, 3)) k.rod(m, wrist, tip, 0.022, 0.008, c, 6);
      for (let i = 0; i < 3; i++) {
        const [a, b] = [tips[i], tips[i + 1]];
        k.cloth(m, (u, v) => {
          const uu = s > 0 ? 1 - u : u;
          const e = [0, 1, 2].map((j) => a[j] + (b[j] - a[j]) * uu) as unknown as V3;
          const from = i === 2 ? ([0, 1, 2].map((j) => wrist[j] + (root[j] - wrist[j]) * uu) as unknown as V3) : wrist;
          const pull = 1 - Math.sin(uu * Math.PI) * 0.16;
          return [0, 1, 2].map((j) => from[j] + (e[j] - from[j]) * v * pull + (j === 2 ? -Math.sin(v * Math.PI) * 0.02 : 0)) as unknown as V3;
        }, 5, 4, 0.016, shade(c, 0.86));
      }
      k.spike(m, wrist, [wrist[0], wrist[1] + 0.09, wrist[2]], 0.02, c, 6);
      // Horns, ears and brow.
      k.tube(m, [[s * 0.05, 0.75, 0.13], [s * 0.12, 0.84, 0.1], [s * 0.13, 0.94, 0.03]], [0.03, 0.022, 0.005], shade(c, 0.8), { sides: 6 });
      k.spike(m, [s * 0.09, 0.67, 0.12], [s * 0.21, 0.72, 0.06], 0.03, c, 5);
      k.ball(m, 0.018, s * 0.043, 0.685, 0.245, { color: '#4a4644', sides: 6 });
      k.spike(m, [s * 0.03, 0.62, 0.27], [s * 0.034, 0.565, 0.285], 0.011, '#dedad2', 4);
    }
    k.ball(m, [0.1, 0.1, 0.11], 0, 0.67, 0.14, { color: c, sides: 11 });
    k.ball(m, [0.07, 0.05, 0.08], 0, 0.625, 0.22, { color: c, sides: 9 });
    k.box(m, 0.17, 0.03, 0.05, 0, 0.7, 0.21, { color: shade(c, 0.85), rx: 0.3 });
    k.tube(m, [[0, 0.2, -0.16], [0.16, 0.05, -0.27], [0.32, 0.04, -0.1], [0.3, 0.05, 0.1]], [0.05, 0.035, 0.022, 0.008], c, { sides: 7 });
  });
}

/** Fluted column drums. */
function column(k: Kit, r: number, y0: number, y1: number, color: Tint, broken = false) {
  const flutes = 12;
  const raw = lathe([[r * 1.02, y0], [r, y0 + 0.03], [r * 0.93, y1 - 0.02], [r * 0.93, y1], ...(broken ? ([[0, y1]] as const) : [])], flutes * 4, 0.9);
  const position = Array.from(raw.position);
  for (let i = 0; i < position.length; i += 3) {
    const a = Math.atan2(position[i + 2], position[i]);
    const f = 1 - 0.055 * (0.5 + 0.5 * Math.cos(a * flutes));
    position[i] *= f;
    position[i + 2] *= f;
    if (broken && position[i + 1] > y1 - 0.001) position[i + 1] += Math.sin(a * 2 + 0.6) * 0.12 + Math.sin(a * 5) * 0.05;
  }
  k.add('stone', { ...raw, position }, color);
}

const PALE = '#e6e0d5';

function foot(k: Kit) {
  k.box('stone', 0.62, 0.1, 0.62, 0, 0, 0, { color: PALE, bevel: 0.016 });
  k.lathe('stone', [[0, 0.1], [0.28, 0.1], [0.3, 0.125], [0.28, 0.16], [0.25, 0.18], [0, 0.18]], 0, 0, 0, { color: PALE, sides: 20 });
}

const cell = (k: Kit) => {
  const open = k.state === 'open';
  const [w, h] = [0.8, 1.2];
  k.box('iron', w, 0.04, w, 0, 0, 0, { color: DARK });
  k.box('iron', w, 0.05, w, 0, h - 0.05, 0, { color: DARK });
  k.lathe('iron', [[0.36, 0], [0.2, 0.07], [0.04, 0.1], [0, 0.1]], 0, h, 0, { sides: 8, color: DARK });
  k.hoop('iron', 0.05, 0.013, 0, h + 0.13, 0, { rx: Math.PI / 2, sides: 12 });
  const n = 6;
  const bars = (x: V3, from: V3) => {
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      k.rod('iron', [from[0] + x[0] * t, 0.03, from[2] + x[2] * t], [from[0] + x[0] * t, h - 0.03, from[2] + x[2] * t], 0.012, 0.012, WHITE, 5);
    }
    k.beam('iron', [from[0], h * 0.5, from[2]], [from[0] + x[0], h * 0.5, from[2] + x[2]], 0.03, 0.012);
  };
  const e = w / 2 - 0.02;
  bars([0, 0, -2 * e], [-e, 0, e]);
  bars([0, 0, -2 * e], [e, 0, e]);
  bars([2 * e, 0, 0], [-e, 0, -e]);
  // The door hangs on the left post.
  k.in([-e, 0, e], () => {
    bars([2 * e - 0.03, 0, 0], [0.02, 0, 0]);
    for (const y of [0.1, h - 0.14]) k.box('iron', 2 * e - 0.03, 0.03, 0.02, e, y, 0);
    k.box('bronze', 0.09, 0.11, 0.03, 2 * e - 0.09, h * 0.5 - 0.04, 0.012);
    k.ball('paint', [0.01, 0.016, 0.004], 2 * e - 0.09, h * 0.5 + 0.02, 0.028, { color: '#0c0b0a', sides: 6 });
  }, open ? -1.9 : 0);
  for (let i = 0; i < 26; i++) {
    const a = k.random() * TAU;
    const [x, z] = [k.range(-0.3, 0.3), k.range(-0.3, 0.3)];
    k.rod('paint', [x, 0.045, z], [x + Math.cos(a) * 0.12, 0.055, z + Math.sin(a) * 0.12], 0.006, 0.003, shade('#cfae5e', k.range(0.7, 1.1)), 3);
  }
};

export const dungeon: Record<string, PropModel> = {
  pillar: {
    draw: (k) => {
      foot(k);
      column(k, 0.225, 0.18, 1.74, PALE);
      k.lathe('stone', [[0.2, 1.74], [0.225, 1.755], [0.21, 1.78], [0.28, 1.87], [0.28, 1.88], [0, 1.88]], 0, 0, 0, { color: PALE, sides: 20 });
      k.box('stone', 0.6, 0.12, 0.6, 0, 1.88, 0, { color: PALE, bevel: 0.016 });
      k.ring(4, 0.27, () => k.ball('stone', [0.05, 0.05, 0.03], 0, 1.83, 0, { color: shade(PALE, 0.86), sides: 8 }), Math.PI / 4);
    },
  },
  'broken-pillar': {
    versions: 3,
    draw: (k) => {
      foot(k);
      column(k, 0.225, 0.18, k.range(0.6, 0.85), PALE, true);
      const a = k.range(0.2, 1.2);
      k.in([0.36, 0.2, 0.16], () => k.in([0, 0, 0], () => column(k, 0.2, -0.16, 0.16, '#d6cfc2', true), [0, 0, Math.PI / 2]), a);
      for (let i = 0; i < 8; i++) {
        const [b, r, s] = [k.random() * TAU, k.range(0.36, 0.52), k.range(0.06, 0.15)];
        k.rock('stone', s, s * 0.8, s, Math.cos(b) * r, 0, Math.sin(b) * r, { ry: b, color: PALE, detail: 1 });
      }
    },
  },
  statue: { draw: warrior },
  'gargoyle-statue': { draw: gargoyle },
  stairs: {
    shadeTo: 0.2,
    draw: (k) => {
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const d = 1 - i * 0.25;
        const count = 3;
        for (let j = 0; j < count; j++) k.box('stone', 1 / count - 0.006, 0.125, d, -0.5 + (j + 0.5) / count, i * 0.125, -(1 - d) / 2, { color: shade(PALE, k.range(0.8, 1)), bevel: 0.012 });
      }
    },
  },
  'stairs-down': {
    shadeTo: 0,
    draw: (k) => {
      // A dark hole with steps that get lost in it, painted by depth.
      const rim = 0.07;
      for (const s of [-1, 1]) k.box('stone', rim, 0.1, 1, s * (0.5 - rim / 2), 0, 0, { color: PALE });
      k.box('stone', 1 - rim * 2, 0.1, rim, 0, 0, -0.5 + rim / 2, { color: PALE });
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const tone = (1 - t) ** 1.6 * 0.85 + 0.015;
        const z = 0.5 - ((i + 0.5) / n) * (1 - rim);
        k.box('stone', 1 - rim * 2, 0.006 + (1 - t) * 0.05, (1 - rim) / n - 0.012, 0, 0, z, { color: shade(PALE, tone), bevel: 0 });
        chip(k, 'paint', 1 - rim * 2, 0.004, 0.02, 0, 0.001, z - (1 - rim) / n / 2, '#070606');
      }
    },
  },
  ladder: {
    shadeTo: 0.3,
    draw: (k) => {
      for (const s of [-1, 1]) k.beam('wood', [s * 0.2, 0, 0.26], [s * 0.18, 1.62, 0.04], 0.045, 0.04);
      for (let i = 0; i < 8; i++) {
        const y = 0.15 + i * 0.19;
        const z = 0.26 - (y / 1.62) * 0.22;
        k.rod('wood', [-0.21, y, z], [0.21, y, z], 0.018, 0.018, shade('#e0c49c', k.range(0.8, 1.1)), 7);
      }
    },
  },
  lever: {
    shadeTo: 0.15,
    draw: (k) => {
      const on = k.state === 'on';
      k.box('stone', 0.36, 0.1, 0.36, 0, 0, 0, { color: PALE });
      k.box('iron', 0.2, 0.09, 0.28, 0, 0.1, 0, { color: DARK });
      k.box('paint', 0.05, 0.004, 0.24, 0, 0.19, 0, { color: '#0d0c0b', bevel: 0 });
      k.in([0, 0.15, 0], () => {
        k.rod('iron', [0, 0, 0], [0, 0.44, 0], 0.017, 0.014);
        k.rod('wood', [0, 0.4, 0], [0, 0.53, 0], 0.026, 0.024, '#c0895a', 9).ball('bronze', 0.034, 0, 0.545, 0, { sides: 9 });
      }, [on ? 0.65 : -0.65, 0, 0]);
      for (const s of [-1, 1]) k.lathe('bronze', [[0, 0], [0.04, 0], [0.03, 0.02], [0, 0.02]], s * 0.1, 0.15, 0, { rz: (-s * Math.PI) / 2, sides: 10 });
      k.ball('glow', 0.02, 0, 0.13, 0.145, { color: on ? '#35d06a' : '#7a1d16', sides: 8 });
    },
  },
  cage: { draw: cell },
  chains: {
    versions: 2,
    shadeTo: 0,
    draw: (k) => {
      for (const x of [-0.2, 0.2]) {
        k.box('iron', 0.11, 0.11, 0.018, x, 1.45, 0.01, { rz: 0 }).hoop('iron', 0.03, 0.01, x, 1.48, 0.035, { rx: Math.PI / 2, sides: 10 });
        const long = k.range(0.55, 0.85);
        chain(k, [x, 1.46, 0.045], [x + k.range(-0.03, 0.03), 1.46 - long, 0.05], 0, 0.055);
        k.in([x, 1.4 - long, 0.055], () => {
          k.add('iron', hoop(0.05, 0.016, 14, 6), WHITE);
          k.box('iron', 0.03, 0.036, 0.03, 0.055, -0.018, 0);
        }, [0.35, 0, 0]);
      }
      chain(k, [-0.2, 1.47, 0.04], [0.2, 1.47, 0.04], 0.22, 0.05);
    },
  },
  rack: {
    shadeTo: 0.3,
    draw: (k) => {
      const y = 0.46;
      for (const x of [-1, 1]) {
        k.box('wood', 0.07, 0.08, 1.16, x * 0.28, y - 0.08, 0, { color: DARK });
        for (const z of [-1, 1]) k.box('wood', 0.075, y - 0.08, 0.075, x * 0.28, 0, z * 0.5, { color: DARK });
      }
      boards(k, 'wood', [0.6, 0.03, 0.82], [0, y, 0], 6, { across: 'z', color: '#c9ad8c' });
      for (const z of [-1, 1]) {
        k.rod('wood', [-0.34, y + 0.06, z * 0.5], [0.34, y + 0.06, z * 0.5], 0.05, 0.05, '#c9ad8c', 10);
        for (const s of [-1, 1]) k.hoop('cloth', 0.054, 0.012, s * 0.12, y + 0.06, z * 0.5, { rz: Math.PI / 2, color: '#d6c08e', sides: 10 });
        for (const s of [-1, 1]) k.rod('cloth', [s * 0.12, y + 0.09, z * 0.46], [s * 0.13, y + 0.045, z * 0.27], 0.009, 0.009, '#d6c08e', 5).hoop('leather', 0.045, 0.012, s * 0.135, y + 0.05, z * 0.23, { rx: Math.PI / 2, color: '#5a3720', sides: 10 });
      }
      k.in([0.38, y + 0.06, -0.5], () => {
        for (let i = 0; i < 4; i++) k.rod('wood', [0, 0, 0], [0, Math.cos((i * Math.PI) / 2 + 0.4) * 0.24, Math.sin((i * Math.PI) / 2 + 0.4) * 0.24], 0.016, 0.014, WHITE, 6);
        k.ball('iron', 0.035, 0, 0, 0, { sides: 8 });
      });
      for (let i = 0; i < 4; i++) k.ball('paint', [0.05, 0.002, 0.036], k.range(-0.2, 0.2), y + 0.036, k.range(-0.3, 0.3), { color: '#4a1512', sides: 8 });
    },
  },
  well: {
    draw: (k) => {
      roundMasonry(k, 0.46, 0.42, 0.13, 0, { rows: 3, count: 12, color: PALE });
      k.ring(12, 0.4, () => k.box('stone', 0.215, 0.06, 0.17, 0, 0.42, 0, { color: shade(PALE, k.range(0.82, 1)), bevel: 0.014 }), 0.2);
      k.lathe('paint', [[0.33, 0], [0.33, 0.4]], 0, 0, 0, { color: '#17130f', sides: 14 });
      k.add('paint', lathe([[0.33, 0.4], [0.33, 0.02]], 14), '#2b2520');
      k.lathe('water', [[0.33, 0.16], [0, 0.16]], 0, 0, 0, { color: '#8fb8c4', sides: 16 });
      for (const s of [-1, 1]) {
        k.box('wood', 0.075, 1.12, 0.075, s * 0.41, 0.3, 0, { color: DARK });
        k.beam('wood', [s * 0.41, 1.12, 0], [s * 0.41, 1.36, -0.17], 0.04, 0.04, DARK);
        k.beam('wood', [s * 0.41, 1.12, 0], [s * 0.41, 1.36, 0.17], 0.04, 0.04, DARK);
      }
      // A little shingled roof.
      for (const s of [-1, 1])
        k.in([0, 1.62, 0], () => {
          for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) k.box('wood', 0.148, 0.018, 0.17, -0.45 + i * 0.15 + (r % 2) * 0.03 - 0.015, -0.022 * r + 0.03, 0.08 + r * 0.13, { color: shade('#b58a68', k.range(0.7, 1.05)), rx: 0.1, bevel: 0 });
        }, [0.72, s > 0 ? 0 : Math.PI, 0]);
      k.box('wood', 1.08, 0.04, 0.06, 0, 1.62, 0, { color: DARK });
      k.rod('wood', [-0.46, 1.0, 0], [0.46, 1.0, 0], 0.03, 0.03, '#c9ad8c', 8);
      k.lathe('cloth', [[0.032, -0.12], [0.052, -0.1], [0.052, 0.1], [0.032, 0.12]], 0, 1, 0, { rz: Math.PI / 2, color: '#d6c08e', sides: 10 });
      k.rod('iron', [0.46, 1, 0], [0.54, 1, 0], 0.012).rod('iron', [0.54, 1, 0], [0.54, 0.87, 0.05], 0.012).rod('wood', [0.54, 0.87, 0.05], [0.62, 0.87, 0.05], 0.018);
      k.rod('cloth', [0, 1, 0.045], [0, 0.72, 0.045], 0.008, 0.008, '#d6c08e', 5);
      k.in([0, 0.52, 0.045], () => {
        k.lathe('wood', [[0, 0], [0.065, 0], [0.085, 0.14], [0.075, 0.14], [0.058, 0.02]], 0, 0, 0, { sides: 11 });
        k.hoop('iron', 0.075, 0.006, 0, 0.05, 0, { sides: 11 }).hoop('iron', 0.083, 0.006, 0, 0.115, 0, { sides: 11 });
        k.tube('iron', [[-0.08, 0.13, 0], [0, 0.23, 0], [0.08, 0.13, 0]], [0.005, 0.005, 0.005], WHITE, { sides: 4 });
      });
    },
  },
  fountain: {
    draw: (k) => {
      const c = PALE;
      k.lathe('marble', [[0, 0], [0.9, 0], [0.9, 0.06], [0.84, 0.08], [0.82, 0.26], [0.88, 0.3], [0.88, 0.36], [0.76, 0.36], [0.75, 0.2], [0, 0.18]], 0, 0, 0, { sides: 32, color: c });
      k.ring(8, 0.845, () => k.box('marble', 0.1, 0.25, 0.05, 0, 0.07, 0, { color: shade(c, 0.9) }));
      k.lathe('water', [[0.76, 0.29], [0.4, 0.295], [0, 0.29]], 0, 0, 0, { sides: 32, color: '#bfe3ea' });
      k.lathe('marble', [[0.2, 0.18], [0.16, 0.34], [0.09, 0.42], [0.12, 0.55], [0.07, 0.7], [0.1, 0.78], [0.42, 0.9], [0.44, 0.94], [0.4, 0.94], [0.1, 0.86], [0, 0.86]], 0, 0, 0, { sides: 24, color: c });
      k.lathe('water', [[0.39, 0.92], [0, 0.925]], 0, 0, 0, { sides: 24, color: '#bfe3ea' });
      k.lathe('marble', [[0.09, 0.86], [0.06, 1.05], [0.05, 1.2], [0.08, 1.24], [0.2, 1.31], [0.21, 1.335], [0.18, 1.335], [0, 1.28]], 0, 0, 0, { sides: 20, color: c });
      k.ball('marble', 0.055, 0, 1.36, 0, { color: c, sides: 10 }).gem('marble', 0.035, 0.13, 0, 1.43, 0, { color: c });
      // Water falls from bowl to bowl.
      const fall = (n: number, r0: number, y0: number, r1: number, y1: number) =>
        k.ring(n, 0, () => {
          k.tube('glass', [[0, y0, r0], [0, y0 + 0.015, r0 + (r1 - r0) * 0.45], [0, (y0 + y1) / 2 + 0.05, r0 + (r1 - r0) * 0.85], [0, y1, r1]], [0.012, 0.017, 0.02, 0.026], '#cfefff', { sides: 5, steps: 3 });
          k.ball('snow', [0.045, 0.012, 0.045], 0, y1, r1, { sides: 7 });
        });
      fall(6, 0.2, 1.33, 0.3, 0.93);
      fall(10, 0.43, 0.935, 0.58, 0.3);
      k.tube('glass', [[0, 1.42, 0], [0, 1.6, 0]], [0.02, 0.008], '#cfefff', { sides: 6 });
      for (let i = 0; i < 12; i++) {
        const [a, r] = [k.random() * TAU, k.range(0.45, 0.72)];
        k.in([Math.cos(a) * r, 0.2, Math.sin(a) * r], () => k.lathe('gold', [[0, 0], [0.022, 0], [0.022, 0.006], [0, 0.006]], 0, 0, 0, { sides: 7 }));
      }
    },
  },
  throne: {
    draw: (k) => {
      k.box('stone', 0.86, 0.09, 0.86, 0, 0, 0, { color: PALE }).box('stone', 0.72, 0.07, 0.72, 0, 0.09, -0.04, { color: PALE });
      const y = 0.16;
      k.box('wood', 0.56, 0.24, 0.46, 0, y, -0.06, { color: DARK });
      k.box('gold', 0.58, 0.025, 0.48, 0, y + 0.02, -0.06).box('gold', 0.58, 0.025, 0.48, 0, y + 0.215, -0.06);
      k.dye('#7d1f2b', () => {
        k.box('velvet', 0.44, 0.08, 0.42, 0, y + 0.24, -0.02, { color: WHITE, bevel: 0.03 });
        k.plate('velvet', [[-0.17, 0], [0.17, 0], [0.17, 0.62], [0.09, 0.74], [0, 0.79], [-0.09, 0.74], [-0.17, 0.62]], 0.05, 0, y + 0.36, -0.225, { color: WHITE, bevel: 0.018 });
      });
      for (let r = 0; r < 4; r++) for (let i = 0; i < 3 - (r % 2); i++) k.ball('gold', 0.011, (i - (2 - (r % 2)) / 2) * 0.1, y + 0.46 + r * 0.13, -0.195, { sides: 6 });
      k.plate('wood', [[-0.27, 0], [0.27, 0], [0.27, 0.9], [0.16, 1.1], [0, 1.2], [-0.16, 1.1], [-0.27, 0.9]], 0.07, 0, y + 0.2, -0.27, { color: DARK, bevel: 0.012 });
      k.tube('gold', [[-0.2, y + 1.03, -0.235], [-0.12, y + 1.2, -0.235], [0, y + 1.28, -0.235], [0.12, y + 1.2, -0.235], [0.2, y + 1.03, -0.235]], [0.012, 0.014, 0.016, 0.014, 0.012], WHITE, { sides: 6 });
      for (const s of [-1, 1]) {
        k.box('wood', 0.06, 1.2, 0.08, s * 0.28, y, -0.27, { color: DARK });
        k.gem('gold', 0.045, 0.15, s * 0.28, y + 1.27, -0.27);
        k.lathe('wood', [[0, 0], [0.032, 0], [0.036, 0.1], [0.022, 0.16], [0.034, 0.24], [0.034, 0.26], [0, 0.26]], s * 0.27, y + 0.22, 0.15, { color: DARK, sides: 9 });
        k.box('wood', 0.085, 0.05, 0.46, s * 0.27, y + 0.47, -0.04, { color: DARK, bevel: 0.014 });
        // Lions' heads at the ends of the arms.
        k.ball('gold', [0.055, 0.055, 0.05], s * 0.27, y + 0.5, 0.2, { sides: 10 }).ball('gold', [0.028, 0.024, 0.03], s * 0.27, y + 0.485, 0.245, { sides: 8 });
        for (const e of [-1, 1]) k.ball('gold', 0.015, s * 0.27 + e * 0.036, y + 0.545, 0.19, { sides: 6 });
      }
      k.gem('crystal', 0.05, 0.13, 0, y + 1.33, -0.24, { color: '#ff4a5e' });
      for (const s of [-2, -1, 1, 2]) k.spike('gold', [s * 0.02, y + 1.29, -0.24], [s * 0.06, y + 1.4 - Math.abs(s) * 0.02, -0.24], 0.012, WHITE, 5);
    },
  },
  banner: {
    versions: 3,
    shadeTo: 0,
    draw: (k) => {
      k.rod('wood', [-0.34, 1.62, 0.06], [0.34, 1.62, 0.06], 0.02, 0.02, DARK, 8);
      for (const s of [-1, 1]) k.gem('gold', 0.032, 0.09, s * 0.36, 1.62, 0.06, { rz: s * Math.PI / 2 }).rod('iron', [s * 0.26, 1.62, 0], [s * 0.26, 1.62, 0.06], 0.012);
      const low = (u: number) => 0.32 + Math.abs(u - 0.5) * -0.26 + 0.13;
      const wave = (u: number, v: number) => 0.06 + Math.sin(u * 8) * 0.012 * v + v * 0.012;
      const at = (u: number, v: number): V3 => [(u - 0.5) * 0.54, 1.6 - v * (1.6 - (0.72 - low(u))), wave(u, v)];
      k.dye('#7d1f2b', () => k.cloth('cloth', at, 12, 10, 0.01, WHITE));
      const front = (u: number, v: number): V3 => {
        const p = at(u, v);
        return [p[0], p[1], p[2] + 0.009];
      };
      for (const [a, b] of [[0.04, 0.08], [0.92, 0.96]]) k.cloth('gold', (u, v) => front(a + (b - a) * u, 0.02 + v * 0.95), 1, 10, 0.002);
      k.cloth('gold', (u, v) => front(0.04 + u * 0.92, 0.945 + v * 0.03), 12, 1, 0.002);
      const sign = k.pick(['sun', 'sword', 'moon'] as const);
      const [cx, cy, cz] = [0, 1.12, 0.092];
      if (sign === 'sun') {
        k.lathe('gold', [[0, 0], [0.075, 0], [0.07, 0.012], [0, 0.014]], cx, cy, cz, { rx: Math.PI / 2, sides: 18 });
        for (let i = 0; i < 10; i++) k.in([cx, cy, cz], () => k.plate('gold', [[-0.02, 0.09], [0.02, 0.09], [0, i % 2 ? 0.15 : 0.18]], 0.01, 0, 0, 0), [0, 0, (i / 10) * TAU]);
      } else if (sign === 'moon') {
        const outer = Array.from({ length: 13 }, (_, i): [number, number] => [Math.cos(0.7 + (i / 12) * 4.88) * 0.15, Math.sin(0.7 + (i / 12) * 4.88) * 0.15]);
        const inner = Array.from({ length: 11 }, (_, i): [number, number] => [0.055 + Math.cos(5.35 - (i / 10) * 4.42) * 0.112, Math.sin(5.35 - (i / 10) * 4.42) * 0.112]);
        k.plate('gold', [...outer, ...inner], 0.01, cx - 0.02, cy, cz);
        k.gem('gold', 0.03, 0.09, 0.07, cy - 0.01, cz, { sides: 4 });
      } else {
        k.plate('gold', [[-0.02, -0.02], [0.02, -0.02], [0.018, -0.26], [0, -0.3], [-0.018, -0.26]], 0.01, cx, cy + 0.1, cz);
        k.box('gold', 0.17, 0.024, 0.012, cx, cy + 0.08, cz).box('gold', 0.022, 0.08, 0.012, cx, cy + 0.1, cz).ball('gold', 0.022, cx, cy + 0.195, cz, { sides: 8 });
      }
      for (let i = 0; i < 9; i++) {
        const p = at((i + 0.5) / 9, 1);
        k.rod('cloth', [p[0], p[1] + 0.01, p[2]], [p[0], p[1] - 0.06, p[2]], 0.009, 0.013, '#e0b95e', 5);
      }
    },
  },
  grate: {
    shadeTo: 0,
    draw: (k) => {
      k.box('paint', 0.8, 0.008, 0.8, 0, 0, 0, { color: '#050505', bevel: 0 });
      for (const s of [-1, 1]) k.box('stone', 0.9, 0.05, 0.08, 0, 0, s * 0.41, { color: PALE }).box('stone', 0.08, 0.05, 0.74, s * 0.41, 0, 0, { color: PALE });
      for (let i = 0; i < 7; i++) {
        const at = -0.33 + i * 0.11;
        k.box('iron', 0.028, 0.02, 0.76, at, 0.018, 0, { bevel: 0.005 });
        if (i % 2 === 0) k.box('iron', 0.76, 0.02, 0.028, 0, 0.012, at, { bevel: 0.005 });
      }
      for (let i = 0; i < 5; i++) k.ball('slime', [k.range(0.03, 0.07), 0.01, k.range(0.02, 0.05)], k.range(-0.4, 0.4), 0.05, k.pick([-0.41, 0.41]), { color: '#5f7a3a', sides: 8 });
    },
  },
  web: {
    versions: 3,
    shadeTo: 0,
    draw: (k) => {
      const silk = '#e9eef2';
      const thread = (a: V3, b: V3, r = 0.004) => k.rod('paint', a, b, r, r, silk, 3);
      // A standing wheel web between its anchor points, and loose threads to the ground.
      const c: V3 = [k.range(-0.05, 0.05), 0.62, 0];
      const spokes = 13;
      const ends: V3[] = Array.from({ length: spokes }, (_, i) => {
        const a = (i / spokes) * TAU + k.range(-0.1, 0.1);
        const [x, y] = [Math.cos(a), Math.sin(a)];
        const r = Math.min(0.5 / Math.max(0.01, Math.abs(x)), y > 0 ? 0.62 / Math.max(0.01, y) : 0.62 / Math.max(0.01, -y), 0.62);
        return [c[0] + x * r, Math.max(0, c[1] + y * r), Math.sin(a * 2) * 0.1];
      });
      const on = (i: number, t: number): V3 => {
        const e = ends[(i + spokes) % spokes];
        return [c[0] + (e[0] - c[0]) * t, c[1] + (e[1] - c[1]) * t, c[2] + (e[2] - c[2]) * t];
      };
      for (const e of ends) thread(c, e, 0.005);
      for (let r = 1; r <= 9; r++) {
        const t = 0.08 + r * 0.095;
        for (let i = 0; i < spokes; i++) {
          if (k.random() < 0.05) continue;
          const [a, b] = [on(i, t), on(i + 1, t)];
          const m: V3 = [((a[0] + b[0]) / 2) * 0.97 + c[0] * 0.03, ((a[1] + b[1]) / 2) * 0.955 + c[1] * 0.045, (a[2] + b[2]) / 2];
          thread(a, m, 0.0035);
          thread(m, b, 0.0035);
        }
      }
      for (let i = 0; i < 12; i++) {
        const from = on(Math.floor(k.random() * spokes), k.range(0.5, 1));
        thread(from, [k.range(-0.48, 0.48), 0, k.range(-0.45, 0.45)]);
      }
      // Something was caught.
      k.ball('cloth', [0.05, 0.1, 0.05], 0.16, 0.42, 0.02, { color: '#dfe2e2', sides: 9, rz: 0.3 });
    },
  },
};
