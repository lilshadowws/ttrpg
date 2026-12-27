/** Trees, plants and rocks. */

import type { PropModel } from './index';
import { mixed, shade, type Kit, type Tint, type V3 } from './kit';

/** A trunk that splits into boughs. Returns where the boughs end. */
function trunk(k: Kit, height: number, r: number, boughs: number, spread: number, color: Tint, material: 'bark' | 'crystal' = 'bark'): V3[] {
  const lean = [k.range(-0.12, 0.12) * height, k.range(-0.12, 0.12) * height] as const;
  const top: V3 = [lean[0], height, lean[1]];
  k.tube(material, [[0, -0.12, 0], [lean[0] * 0.25, height * 0.35, lean[1] * 0.1], [lean[0] * 0.8, height * 0.75, lean[1] * 0.7], top], [r * 1.25, r * 0.85, r * 0.62, r * 0.34], color, { sides: 8 });
  // Roots grip the ground.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + k.range(-0.3, 0.3);
    const l = r * k.range(2, 3);
    k.tube(material, [[Math.cos(a) * r * 0.5, r * 1.3, Math.sin(a) * r * 0.5], [Math.cos(a) * r * 1.2, r * 0.35, Math.sin(a) * r * 1.2], [Math.cos(a) * l, -0.06, Math.sin(a) * l]], [r * 0.42, r * 0.32, r * 0.1], color, { sides: 5, steps: 3 });
  }
  const ends: V3[] = [top];
  for (let i = 0; i < boughs; i++) {
    const a = (i / boughs) * Math.PI * 2 + k.range(-0.35, 0.35);
    const from = k.range(0.5, 0.82);
    const start: V3 = [lean[0] * from * 0.8, height * from, lean[1] * from * 0.8];
    const reach = spread * k.range(0.75, 1.15);
    const end: V3 = [start[0] + Math.cos(a) * reach, start[1] + reach * k.range(0.45, 0.9), start[2] + Math.sin(a) * reach];
    k.tube(material, [start, [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - reach * 0.08, (start[2] + end[2]) / 2], end], [r * 0.4, r * 0.28, r * 0.12], color, { sides: 5, steps: 3 });
    ends.push(end);
  }
  return ends;
}

function broadleaf(k: Kit, colors: readonly Tint[], bark: Tint, o: { height?: number; crown?: number; r?: number; leaf?: number; count?: number } = {}) {
  const { height = 1.9, crown = 0.85, r = 0.15, leaf = 0.21, count = 150 } = o;
  const ends = trunk(k, height, r, 5, crown * 0.85, bark);
  for (const [x, y, z] of ends) {
    const s = crown * k.range(0.62, 0.8);
    // A dim heart keeps the sky from showing through.
    k.ball('leaf', [s * 0.62, s * 0.5, s * 0.62], x, y + s * 0.15, z, { color: shade(colors[0], 0.34), sides: 8 });
    k.leaves('leaf', [x, y + s * 0.15, z], [s, s * 0.78, s], count, leaf, colors);
  }
  const [x, y, z] = ends[0];
  k.leaves('leaf', [x, y + crown * 0.45, z], [crown * 0.72, crown * 0.6, crown * 0.72], count, leaf, colors);
}

function conifer(k: Kit, colors: readonly Tint[], snow: boolean) {
  const height = k.range(3.4, 3.9);
  k.tube('bark', [[0, -0.1, 0], [0.02, height * 0.5, 0.01], [0, height * 0.97, 0]], [0.14, 0.085, 0.015], '#b08a68', { sides: 7 });
  const tiers = 9;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const y = 0.55 + t * (height - 0.75);
    const r = 0.98 * (1 - t) ** 0.85 + 0.1;
    const count = Math.round(7 + (1 - t) * 7);
    k.lathe('leaf', [[r * 0.5, -0.02], [r * 0.12, r * 0.42], [0.01, r * 0.55]], 0, y, 0, { color: shade(colors[0], 0.4), sides: 8 });
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2 + i * 1.7 + k.range(-0.12, 0.12);
      const l = r * k.range(0.85, 1.1);
      const droop = 0.2 + 0.16 * (1 - t);
      const c = colors[Math.floor(k.random() * colors.length)];
      const tone = shade(c, k.range(0.75, 1.1));
      // One bough: a flat, tapering fan that hangs a little.
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const w = l * 0.3;
      const p: number[] = [];
      const n: number[] = [];
      const rows = [
        [0.05, 0.12, 0.16],
        [0.4, 1, 0.06],
        [0.75, 0.8, -0.1],
        [1, 0.05, -0.3],
      ];
      for (const [along, wide, up] of rows)
        for (const side of [-1, 0, 1]) {
          const q = side * w * wide;
          p.push(ca * l * along - sa * q, y + up * l * 0.6 - along * droop * 0.5 - Math.abs(side) * 0.05, sa * l * along + ca * q);
          n.push(ca * 0.35, 0.9, sa * 0.35);
        }
      const idx: number[] = [];
      for (let q = 0; q < rows.length - 1; q++)
        for (let s = 0; s < 2; s++) {
          const b = q * 3 + s;
          idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4);
        }
      k.add('leaf', { position: p, normal: n, index: idx }, tone, (x, _y, z) => 0.55 + 0.55 * Math.min(1, Math.hypot(x, z) / Math.max(0.2, l)));
      if (snow && k.random() < 0.75) {
        k.add('leaf', { position: p.map((v, q) => (q % 3 === 1 ? v + 0.028 : v * 0.94)), normal: n, index: idx }, '#eef5fd');
      }
    }
  }
  if (snow) k.ball('snow', [0.42, 0.06, 0.42], 0, 0, 0);
}

function fern(k: Kit, colors: readonly Tint[], count: number, length: number) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + k.range(-0.3, 0.3);
    const l = length * k.range(0.75, 1.15);
    const rise = k.range(0.7, 1.1);
    const color = shade(k.pick(colors), k.range(0.8, 1.15));
    const [ca, sa] = [Math.cos(a), Math.sin(a)];
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    const steps = 6;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const out = l * Math.sin(t * 1.5);
      const y = l * rise * (Math.sin(t * 2.4) * 0.75);
      const w = 0.14 * l * Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) + 0.004;
      for (const s of [-1, 0, 1]) {
        // Notched edges make it look like a frond.
        const q = s * w * (j % 2 ? 1 : 0.55);
        p.push(ca * out - sa * q, y - Math.abs(s) * 0.02, sa * out + ca * q);
        n.push(ca * 0.3, 0.9, sa * 0.3);
      }
      if (j) for (const s of [0, 1]) idx.push((j - 1) * 3 + s, j * 3 + s, (j - 1) * 3 + s + 1, (j - 1) * 3 + s + 1, j * 3 + s, j * 3 + s + 1);
    }
    k.add('blade', { position: p, normal: n, index: idx }, color, (_x, y) => 0.5 + Math.min(0.6, y * 1.6));
  }
}

function blades(k: Kit, count: number, radius: number, height: number, width: number, colors: readonly Tint[], tip?: (at: V3) => void) {
  for (let i = 0; i < count; i++) {
    const a = k.random() * Math.PI * 2;
    const r = Math.sqrt(k.random()) * radius;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const h = height * k.range(0.6, 1.1);
    const lean = k.range(0.05, 0.3) * h;
    const way = k.random() * 6.28;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const p: number[] = [];
    const n: number[] = [];
    const idx: number[] = [];
    for (let j = 0; j <= 3; j++) {
      const t = j / 3;
      const w = width * (1 - t * t) * 0.5 + 0.0015;
      const out = lean * t * t;
      for (const e of [-1, 1]) {
        p.push(x + c * out - s * w * e, h * t, z + s * out + c * w * e);
        n.push(c * 0.3, 0.85, s * 0.3);
      }
      if (j) idx.push(j * 2 - 2, j * 2, j * 2 - 1, j * 2 - 1, j * 2, j * 2 + 1);
    }
    k.add('blade', { position: p, normal: n, index: idx }, shade(k.pick(colors), k.range(0.8, 1.15)), (_x, y) => 0.45 + Math.min(0.65, y / h));
    tip?.([x + c * lean, h, z + s * lean]);
  }
}

const GREENS = ['#5d8a35', '#6f9d3e', '#4c7a2e', '#83ab48'];

export const nature: Record<string, PropModel> = {
  oak: { versions: 4, shadeTo: 0.7, draw: (k) => broadleaf(k, ['#4f7a2c', '#648f37', '#7ea645', '#3f6a26'], '#b8957a', { r: 0.17, crown: 0.95, height: 1.75 }) },
  birch: {
    versions: 3,
    shadeTo: 0.5,
    draw: (k) => {
      const height = 2.3;
      const ends = trunk(k, height, 0.085, 4, 0.55, '#fffaf2');
      for (let i = 0; i < 9; i++) k.hoop('paint', 0.084 - i * 0.004, 0.006, k.range(-0.004, 0.004), 0.3 + i * 0.2, 0, { color: '#2b2521', sides: 8 });
      for (const [x, y, z] of ends) k.leaves('leaf', [x, y, z], [0.5, 0.55, 0.5], 120, 0.15, ['#93b347', '#a9c659', '#7da03b', '#c2cd62'], { droop: 0.5 });
    },
  },
  pine: { versions: 4, shadeTo: 0.6, draw: (k) => conifer(k, ['#2f5a35', '#3b6a3c', '#27502f'], false) },
  'snow-pine': { versions: 4, shadeTo: 0.6, draw: (k) => conifer(k, ['#2f5544', '#3a6350', '#294b3d'], true) },
  'autumn-tree': { versions: 4, shadeTo: 0.6, draw: (k) => broadleaf(k, k.pick([['#c9581e', '#e08a2a', '#b23c17', '#d8a03a'], ['#d9a128', '#e7bd45', '#c77f1d', '#a85a18'], ['#a92f1c', '#c94a24', '#8c2316', '#d97a2f']]), '#a08068', { height: 1.65, crown: 0.86 }) },
  'blossom-tree': { versions: 3, shadeTo: 0.6, draw: (k) => broadleaf(k, ['#f4a9c0', '#f9c9d6', '#ea87a8', '#fde4ea'], '#8f6f63', { height: 1.45, crown: 0.85, leaf: 0.17, count: 190 }) },
  'dead-tree': {
    versions: 4,
    shadeTo: 0.6,
    draw: (k) => {
      const ends = trunk(k, 1.9, 0.14, 5, 0.75, '#8f857c');
      for (const [x, y, z] of ends)
        for (let i = 0; i < 4; i++) {
          const a = k.random() * 6.28;
          const l = k.range(0.3, 0.6);
          const m: V3 = [x + Math.cos(a) * l * 0.5, y + l * 0.35, z + Math.sin(a) * l * 0.5];
          k.tube('bark', [[x, y - 0.03, z], m, [x + Math.cos(a + 0.4) * l, y + l * k.range(0.5, 1), z + Math.sin(a + 0.4) * l]], [0.03, 0.018, 0.004], '#857b73', { sides: 4, steps: 2 });
        }
    },
  },
  palm: {
    versions: 3,
    draw: (k) => {
      const lean = k.range(0.2, 0.5);
      const top: V3 = [lean, 2.6, 0];
      k.tube('bark', [[0, -0.1, 0], [lean * 0.2, 0.9, 0], [lean * 0.6, 1.8, 0], top], [0.15, 0.105, 0.09, 0.085], '#c9ab84', { sides: 8, steps: 6, ridges: [0.16, 26] });
      for (let i = 0; i < 3; i++) k.ball('bark', 0.085, top[0] + Math.cos(i * 2.1) * 0.12, top[1] - 0.06, Math.sin(i * 2.1) * 0.12, { color: '#7b5a35', sides: 8 });
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * 6.28 + k.range(-0.15, 0.15);
        const l = k.range(1, 1.3);
        const lift = i % 2 ? 0.45 : 0.18;
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const p: number[] = [];
        const n: number[] = [];
        const idx: number[] = [];
        for (let j = 0; j <= 8; j++) {
          const t = j / 8;
          const out = l * t * (1 - t * 0.18);
          const y = lift * Math.sin(t * 2.2) - t * t * 0.62;
          const w = 0.17 * Math.sin(Math.min(1, t + 0.12) * Math.PI) * (j % 2 ? 1 : 0.62) + 0.004;
          for (const s of [-1, 0, 1]) {
            p.push(top[0] + ca * out - sa * w * s, top[1] + 0.03 + y - Math.abs(s) * w * 0.55, sa * out + ca * w * s);
            n.push(ca * 0.25, 0.9, sa * 0.25);
          }
          if (j) for (const s of [0, 1]) idx.push((j - 1) * 3 + s, j * 3 + s, (j - 1) * 3 + s + 1, (j - 1) * 3 + s + 1, j * 3 + s, j * 3 + s + 1);
        }
        k.add('leaf', { position: p, normal: n, index: idx }, shade(k.pick(['#6f9a3a', '#83ac45', '#5c8730']), k.range(0.8, 1.1)));
      }
    },
  },
  willow: {
    versions: 3,
    shadeTo: 0.6,
    draw: (k) => {
      const ends = trunk(k, 1.75, 0.2, 6, 0.75, '#a08d74');
      for (const [x, y, z] of ends) {
        k.leaves('leaf', [x, y + 0.1, z], [0.6, 0.36, 0.6], 110, 0.16, ['#7f9a44', '#93ad52', '#6b8a3a']);
        for (let i = 0; i < 9; i++) {
          const a = k.random() * 6.28;
          const r = k.range(0.3, 0.62);
          const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
          const long = Math.min(y - 0.25, k.range(0.8, 1.5));
          k.leaves('leaf', [px, y - long / 2 + 0.1, pz], [0.07, long / 2, 0.07], 26, 0.13, ['#8aa84c', '#9dba5b', '#769343'], { droop: 1.6 });
        }
      }
    },
  },
  'great-tree': {
    versions: 2,
    shadeTo: 1.2,
    draw: (k) => {
      const ends = trunk(k, 3.4, 0.62, 8, 2, '#a88c70');
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.28;
        k.tube('bark', [[Math.cos(a) * 0.4, 1.2, Math.sin(a) * 0.4], [Math.cos(a) * 0.95, 0.4, Math.sin(a) * 0.95], [Math.cos(a) * 1.7, -0.08, Math.sin(a) * 1.7]], [0.26, 0.2, 0.05], '#9b8066', { sides: 6 });
      }
      for (const [x, y, z] of ends) {
        k.ball('leaf', [0.95, 0.7, 0.95], x, y + 0.25, z, { color: '#1c2f12', sides: 9 });
        k.leaves('leaf', [x, y + 0.25, z], [1.35, 1, 1.35], 330, 0.27, ['#476f2a', '#5d8936', '#76a044', '#3a6024']);
      }
      for (let i = 0; i < 7; i++) {
        const a = k.random() * 6.28;
        k.tube('leaf', [[Math.cos(a) * 1.5, 3.5, Math.sin(a) * 1.5], [Math.cos(a) * 1.55, 2.6, Math.sin(a) * 1.5], [Math.cos(a) * 1.5, k.range(1.2, 2), Math.sin(a) * 1.6]], [0.02, 0.018, 0.008], '#5f7a35', { sides: 4 });
      }
      for (let i = 0; i < 6; i++) k.ball('glow', 0.035, Math.cos(i * 1.1) * 0.75, 0.5 + i * 0.35, Math.sin(i * 1.1) * 0.75, { color: '#b9ff8a', sides: 6 });
    },
  },
  stump: {
    versions: 3,
    draw: (k) => {
      const h = k.range(0.26, 0.42);
      k.post('bark', 0.26, 0.22, h, 0, -0.03, 0, { color: '#a98a6e', sides: 11 });
      k.post('pale', 0.2, 0.2, 0.02, 0, h - 0.035, 0, { sides: 11, color: '#e6cfa6' });
      for (const r of [0.06, 0.11, 0.16]) k.hoop('paint', r, 0.004, 0, h - 0.014, 0, { color: '#94703f', sides: 12 });
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + k.range(-0.2, 0.2);
        k.tube('bark', [[Math.cos(a) * 0.17, 0.13, Math.sin(a) * 0.17], [Math.cos(a) * 0.42, -0.05, Math.sin(a) * 0.42]], [0.09, 0.03], '#957a60', { sides: 5 });
      }
      if (k.random() < 0.6) k.leaves('leaf', [0.16, 0.12, 0.14], [0.12, 0.05, 0.12], 20, 0.07, GREENS);
    },
  },
  log: {
    versions: 3,
    draw: (k) => {
      const r = 0.19;
      k.tube('bark', [[-0.62, r, 0], [0, r * 1.05, 0.04], [0.62, r * 0.95, -0.02]], [r, r * 1.02, r * 0.9], '#a58569', { sides: 11, cap: false });
      for (const s of [-1, 1]) k.post('pale', r * 0.82, r * 0.82, 0.02, s * 0.625, r, 0, { rz: Math.PI / 2, mid: true, sides: 11, color: '#d9bd8d' });
      k.tube('bark', [[0.2, r, 0.1], [0.28, r + 0.24, 0.24]], [0.05, 0.03], '#957a60', { sides: 6 });
      for (let i = 0; i < 4; i++) k.ball('moss', [0.13, 0.04, 0.1], k.range(-0.5, 0.5), r * 1.88, k.range(-0.05, 0.05), { sides: 7 });
      for (let i = 0; i < 3; i++) mushroom(k, k.range(-0.5, 0.5), 0.05, 0.2, 0.07, '#d8a25c');
    },
  },
  'crystal-tree': {
    versions: 3,
    draw: (k) => {
      const ends = trunk(k, 1.7, 0.11, 6, 0.7, '#b7a5ff', 'crystal');
      for (const [x, y, z] of ends) for (let i = 0; i < 9; i++) k.gem('crystal', k.range(0.05, 0.09), k.range(0.2, 0.36), x + k.range(-0.36, 0.36), y + k.range(-0.2, 0.36), z + k.range(-0.36, 0.36), { color: k.pick(['#b79dff', '#8fd0ff', '#ff9fe0']), rx: k.range(-0.6, 0.6), rz: k.range(-0.6, 0.6), sides: 5 });
    },
  },

  bush: { versions: 4, draw: (k) => shrub(k, ['#4f7a30', '#658f39', '#7aa345', '#436b28']) },
  'berry-bush': {
    versions: 3,
    draw: (k) => {
      shrub(k, ['#4a7434', '#5d8a3c', '#3f682c']);
      for (let i = 0; i < 26; i++) {
        const a = k.random() * 6.28;
        const h = k.range(0.12, 0.62);
        const r = 0.4 * Math.sqrt(Math.max(0.05, 1 - ((h - 0.3) / 0.42) ** 2));
        k.ball('paint', 0.026, Math.cos(a) * r, h, Math.sin(a) * r, { color: k.pick(['#c1263d', '#9d1c3a']), sides: 6 });
      }
    },
  },
  ferns: { versions: 4, draw: (k) => fern(k, ['#5c8c3a', '#6e9f42', '#4b7a32'], 10, 0.5) },
  'tall-grass': { versions: 4, draw: (k) => blades(k, 46, 0.42, 0.68, 0.035, ['#7f9a45', '#98ad53', '#6a883b']) },
  flowers: {
    versions: 5,
    draw: (k) => {
      const colors = k.pick([['#f4f1ea', '#f2c94c'], ['#e0567a', '#f49ab0'], ['#7b6bd6', '#b0a2f2'], ['#f0a13a', '#f6cf5e'], ['#5aa0dc', '#9cd0f2']]);
      blades(k, 22, 0.38, 0.22, 0.025, GREENS);
      blades(k, 15, 0.36, 0.27, 0.012, GREENS, ([x, y, z]) => {
        const c = k.pick(colors);
        for (let i = 0; i < 5; i++) k.ball('paint', [0.022, 0.007, 0.016], x + Math.cos(i * 1.257) * 0.024, y, z + Math.sin(i * 1.257) * 0.024, { color: c, sides: 5, ry: -i * 1.257 });
        k.ball('paint', 0.012, x, y + 0.006, z, { color: '#f7d862', sides: 5 });
      });
    },
  },
  mushrooms: {
    versions: 4,
    draw: (k) => {
      const color = k.pick(['#b8392b', '#c98a4a', '#8a6bb0', '#d8c39a']);
      for (let i = 0; i < 6; i++) mushroom(k, k.range(-0.26, 0.26), 0, k.range(-0.26, 0.26), k.range(0.05, 0.13), color, color === '#b8392b');
    },
  },
  'giant-mushroom': {
    versions: 4,
    draw: (k) => {
      const c = k.pick(['#5bb8b0', '#8f6bd0', '#d06a8f', '#6f9fe0']);
      const h = k.range(1.4, 1.75);
      const lean = k.range(-0.16, 0.16);
      k.tube('skin', [[0, -0.06, 0], [lean * 0.4, h * 0.5, 0], [lean, h, 0]], [0.2, 0.12, 0.14], '#efe4d2', { sides: 10 });
      k.lathe('skin', [[0.13, -0.02], [0.52, -0.07], [0.72, 0], [0.7, 0.1], [0.55, 0.3], [0.28, 0.44], [0.001, 0.48]], lean, h, 0, { sides: 18, color: c });
      k.lathe('shine', [[0.14, 0.0], [0.5, -0.045], [0.14, 0.02]], lean, h - 0.02, 0, { sides: 18, color: mixed(c, '#ffffff', 0.4) });
      for (let i = 0; i < 11; i++) {
        const a = k.random() * 6.28;
        const t = k.range(0.2, 0.9);
        k.ball('glow', [0.05, 0.02, 0.05], lean + Math.cos(a) * 0.62 * t, h + 0.46 - t * t * 0.4, Math.sin(a) * 0.62 * t, { color: mixed(c, '#ffffff', 0.55), sides: 7 });
      }
      mushroom(k, 0.3, 0, 0.16, 0.13, c);
      mushroom(k, -0.24, 0, 0.22, 0.09, c);
    },
  },
  cactus: {
    versions: 3,
    draw: (k) => {
      const green = k.pick(['#5f8f4a', '#4f8052']);
      const col = (x: number, z: number, y: number, r: number, h: number) =>
        k.lathe('leather', [[r * 0.75, y], [r, y + 0.1], [r, y + h - r], [r * 0.7, y + h - r * 0.3], [0.001, y + h]], x, 0, z, { sides: 11, color: green });
      col(0, 0, -0.05, 0.17, 1.5);
      for (const [s, from, up] of [[1, 0.65, 0.55], [-1, 0.45, 0.75]] as const) {
        if (k.random() < 0.15) continue;
        k.tube('leather', [[s * 0.1, from, 0], [s * 0.36, from + 0.02, 0], [s * 0.38, from + 0.2, 0]], [0.1, 0.105, 0.105], green, { sides: 9 });
        col(s * 0.38, 0, from + 0.12, 0.105, up);
      }
      for (let i = 0; i < 44; i++) {
        const a = k.random() * 6.28;
        const y = k.range(0.1, 1.4);
        k.spike('paint', [Math.cos(a) * 0.16, y, Math.sin(a) * 0.16], [Math.cos(a) * 0.24, y + 0.02, Math.sin(a) * 0.24], 0.006, '#f3ead0', 3);
      }
      k.leaves('paint', [0, 1.46, 0], [0.06, 0.03, 0.06], 9, 0.08, ['#f2678f', '#f9a0b8']);
    },
  },
  vines: {
    versions: 3,
    draw: (k) => {
      for (let i = 0; i < 6; i++) {
        const x = -0.42 + i * 0.165 + k.range(-0.05, 0.05);
        const long = k.range(0.6, 1.4);
        k.tube('leaf', [[x, 1.55, 0.03], [x + k.range(-0.1, 0.1), 1.55 - long / 2, 0.05], [x + k.range(-0.1, 0.1), 1.55 - long, 0.05]], [0.014, 0.012, 0.004], '#4d6a2e', { sides: 4 });
        k.leaves('leaf', [x, 1.55 - long / 2, 0.06], [0.1, long / 2, 0.04], Math.round(long * 34), 0.1, GREENS, { droop: 0.8 });
      }
    },
  },
  'lily-pads': {
    versions: 4,
    draw: (k) => {
      for (let i = 0; i < 6; i++) {
        const [x, z, r] = [k.range(-0.34, 0.34), k.range(-0.34, 0.34), k.range(0.08, 0.16)];
        const cut = k.random() * 6.28;
        const outline: [number, number][] = [[0, 0]];
        for (let j = 0; j <= 14; j++) outline.push([Math.cos(cut + 0.25 + (j / 14) * 5.8) * r, Math.sin(cut + 0.25 + (j / 14) * 5.8) * r]);
        k.plate('paint', outline, 0.012, x, 0.02 + i * 0.002, z, { rx: Math.PI / 2, color: shade('#5f9348', k.range(0.8, 1.2)) });
        if (i < 2) k.leaves('paint', [x, 0.05, z], [0.05, 0.03, 0.05], 14, 0.08, ['#f7d9e6', '#f5b7cf', '#ffffff'], { droop: -0.4 });
      }
    },
  },
  thorns: {
    versions: 4,
    draw: (k) => {
      for (let i = 0; i < 9; i++) {
        const a = k.random() * 6.28;
        const r = k.range(0.25, 0.5);
        const pts: V3[] = [
          [Math.cos(a) * r, -0.05, Math.sin(a) * r],
          [Math.cos(a + 0.8) * r * 0.7, k.range(0.45, 0.95), Math.sin(a + 0.8) * r * 0.7],
          [Math.cos(a + 1.9) * r, k.range(0.3, 0.7), Math.sin(a + 1.9) * r],
          [Math.cos(a + 2.8) * r * 1.1, -0.05, Math.sin(a + 2.8) * r * 1.1],
        ];
        k.tube('bark', pts, [0.045, 0.038, 0.03, 0.02], '#6f5148', { sides: 5, steps: 5 });
        for (let j = 0; j < 7; j++) {
          const t = k.range(0.1, 0.9);
          const s = t * 3;
          const q = Math.min(2, Math.floor(s));
          const f = s - q;
          const p = [0, 1, 2].map((c) => pts[q][c] + (pts[q + 1][c] - pts[q][c]) * f) as unknown as V3;
          k.spike('bone', p, [p[0] + k.range(-0.13, 0.13), p[1] + k.range(0, 0.13), p[2] + k.range(-0.13, 0.13)], 0.014, '#8d5a4e', 4);
        }
      }
      k.leaves('leaf', [0, 0.4, 0], [0.45, 0.34, 0.45], 40, 0.09, ['#4d5a34', '#5e4a4a']);
    },
  },
  crops: {
    versions: 3,
    draw: (k) =>
      blades(k, 34, 0.46, 0.72, 0.026, ['#c9a548', '#d8b85c', '#b08f3a'], ([x, y, z]) => {
        k.ball('paint', [0.018, 0.06, 0.018], x, y + 0.03, z, { color: '#e3c566', sides: 5 });
      }),
  },
  'giant-flower': {
    versions: 4,
    draw: (k) => {
      const c = k.pick(['#e24f7e', '#f08a34', '#8d6be0', '#49a6d8']);
      const h = k.range(1.2, 1.5);
      k.tube('leaf', [[0, -0.05, 0], [0.09, h * 0.5, 0.03], [0, h, 0]], [0.06, 0.045, 0.05], '#5f9040', { sides: 7 });
      for (const [a, y] of [[0.4, 0.3], [2.6, 0.55], [4.4, 0.4]]) k.leaves('leaf', [Math.cos(a) * 0.2, y, Math.sin(a) * 0.2], [0.16, 0.05, 0.16], 5, 0.42, ['#5f9040', '#73a54c'], { shape: 'round' });
      for (let ring = 0; ring < 2; ring++)
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.28 + ring * 0.35;
          const l = 0.44 - ring * 0.1;
          k.in([0, h, 0], () => k.cloth('leaf', (u, v) => [(u - 0.5) * 0.24 * Math.sin(Math.min(1, v + 0.2) * Math.PI) , 0.04 + ring * 0.06 + v * (0.16 + ring * 0.12) - v * v * 0.1, v * l], 3, 5, 0.006, shade(c, 0.85 + ring * 0.25)), a);
        }
      k.ball('glow', [0.12, 0.09, 0.12], 0, h + 0.08, 0, { color: '#ffd45e', sides: 9 });
    },
  },

  rock: { versions: 6, draw: (k) => k.rock('stone', k.range(0.5, 0.68), k.range(0.32, 0.5), k.range(0.42, 0.56), 0, -0.05, 0).rock('stone', 0.24, 0.18, 0.22, k.range(-0.3, 0.3), -0.03, 0.26, { detail: 1 }) },
  boulder: {
    versions: 6,
    shadeTo: 0.6,
    draw: (k) => {
      k.rock('stone', k.range(1, 1.2), k.range(1, 1.25), k.range(0.9, 1.1), 0, -0.1, 0, { detail: 3, rough: 0.34 });
      k.rock('stone', 0.5, 0.42, 0.44, 0.42, -0.06, 0.34).rock('stone', 0.32, 0.24, 0.3, -0.48, -0.04, 0.3, { detail: 1 });
      k.ball('moss', [0.32, 0.05, 0.26], -0.1, 1, 0, { sides: 8 });
    },
  },
  spire: {
    versions: 4,
    shadeTo: 0.9,
    draw: (k) => {
      let y = -0.15;
      let r = 0.5;
      let x = 0;
      for (let i = 0; i < 5; i++) {
        const h = k.range(0.8, 1);
        k.rock('stone', r * 2, h, r * 1.8, x, y, k.range(-0.04, 0.04), { detail: 2, rough: 0.35 });
        y += h * 0.62;
        x += k.range(-0.06, 0.06);
        r *= 0.78;
      }
    },
  },
  stalagmites: {
    versions: 5,
    draw: (k) => {
      for (let i = 0; i < 6; i++) {
        const [x, z] = i ? [k.range(-0.32, 0.32), k.range(-0.32, 0.32)] : [0, 0];
        const h = i ? k.range(0.25, 0.8) : k.range(1.1, 1.45);
        const r = 0.09 + h * 0.1;
        k.tube('stone', [[x, -0.08, z], [x + k.range(-0.03, 0.03), h * 0.45, z], [x + k.range(-0.05, 0.05), h, z]], [r, r * 0.5, 0.012], '#c9b9a6', { sides: 8, steps: 5, ridges: [0.14, 5 + h * 4] });
      }
    },
  },
  rubble: {
    versions: 5,
    draw: (k) => {
      for (let i = 0; i < 13; i++) {
        const a = k.random() * 6.28;
        const r = Math.sqrt(k.random()) * 0.44;
        const s = k.range(0.09, 0.26) * (1.2 - r);
        if (k.random() < 0.45) k.box('blocks', s * 1.5, s, s, Math.cos(a) * r, -0.02, Math.sin(a) * r, { ry: k.random() * 6, rz: k.range(-0.5, 0.5), color: '#cfcabd' });
        else k.rock('stone', s * 1.4, s, s * 1.2, Math.cos(a) * r, -0.02, Math.sin(a) * r, { detail: 1 });
      }
    },
  },
  crystals: { versions: 5, draw: (k) => cluster(k, 'crystal', '#7fd4ff', 9, 1) },
  'standing-stone': {
    versions: 4,
    shadeTo: 0.6,
    draw: (k) => {
      k.rock('stone', 0.62, 2.05, 0.4, 0, -0.15, 0, { detail: 3, rough: 0.2, rz: k.range(-0.06, 0.06) });
      k.ball('moss', [0.2, 0.03, 0.13], 0, 1.72, 0, { sides: 7 }).ball('moss', [0.1, 0.16, 0.03], 0.1, 0.35, 0.19, { sides: 7 });
    },
  },
  icicles: { versions: 4, draw: (k) => cluster(k, 'ice', '#ffffff', 8, 1.15) },
  obsidian: { versions: 4, draw: (k) => cluster(k, 'obsidian', '#ffffff', 8, 1.1) },
  coral: {
    versions: 5,
    draw: (k) => {
      const c = k.pick(['#e8716a', '#f0a24e', '#d874b8', '#8fc7c0', '#e9d9b0']);
      const grow = (p: V3, a: number, l: number, r: number, depth: number) => {
        const end: V3 = [p[0] + Math.cos(a) * l * 0.55, p[1] + l * 0.8, p[2] + Math.sin(a) * l * 0.55];
        k.tube('skin', [p, [(p[0] + end[0]) / 2, p[1] + l * 0.32, (p[2] + end[2]) / 2], end], [r, r * 0.85, r * 0.72], shade(c, k.range(0.85, 1.15)), { sides: 6, steps: 2 });
        if (depth) for (let i = 0; i < 2; i++) grow(end, a + k.range(-1.3, 1.3), l * 0.72, r * 0.72, depth - 1);
      };
      for (let i = 0; i < 4; i++) grow([k.range(-0.16, 0.16), -0.03, k.range(-0.16, 0.16)], i * 1.6 + k.random(), k.range(0.26, 0.36), 0.05, 2);
      k.lathe('skin', [[0.05, 0], [0.12, 0.1], [0.16, 0.24], [0.13, 0.22], [0.06, 0.08]], 0.26, -0.02, 0.2, { sides: 10, color: '#c98fd8' });
    },
  },
};

function shrub(k: Kit, colors: readonly Tint[]) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.28;
    const [x, z] = i ? [Math.cos(a) * 0.2, Math.sin(a) * 0.2] : [0, 0];
    const s = i ? k.range(0.22, 0.28) : 0.32;
    k.ball('leaf', [s * 0.75, s * 0.7, s * 0.75], x, s * 0.9 + (i ? 0 : 0.1), z, { color: shade(colors[0], 0.3), sides: 7 });
    k.leaves('leaf', [x, s * 0.9 + (i ? 0 : 0.1), z], [s, s * 0.95, s], 62, 0.12, colors);
  }
}

function mushroom(k: Kit, x: number, y: number, z: number, r: number, color: Tint, dots = false) {
  const h = r * k.range(1.6, 2.6);
  k.tube('skin', [[x, y - 0.02, z], [x + k.range(-0.02, 0.02), y + h, z]], [r * 0.36, r * 0.26], '#eadfca', { sides: 7 });
  k.lathe('skin', [[r * 0.2, 0], [r, -r * 0.05], [r * 0.95, r * 0.25], [r * 0.6, r * 0.6], [0.001, r * 0.74]], x, y + h, z, { sides: 11, color });
  if (dots) for (let i = 0; i < 6; i++) k.ball('paint', r * 0.11, x + Math.cos(i * 1.9) * r * 0.62, y + h + r * 0.48, z + Math.sin(i * 1.9) * r * 0.62, { color: '#fbf3e4', sides: 5 });
}

function cluster(k: Kit, material: 'crystal' | 'ice' | 'obsidian', color: Tint, count: number, height: number) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 6.28 * 2.4 + k.range(-0.2, 0.2);
    const out = i ? k.range(0.1, 0.32) : 0;
    const h = (i ? k.range(0.3, 0.7) : k.range(0.9, 1.05)) * height;
    const r = 0.05 + h * 0.09;
    const tilt = out * 1.7;
    k.in([Math.cos(a) * out, -0.05, Math.sin(a) * out], () => {
      k.lathe(material, [[r * 0.8, 0], [r, h * 0.3], [r * 0.86, h * 0.72], [0.001, h]], 0, 0, 0, { sides: 6, color: shade(color, k.range(0.8, 1.15)) });
    }, [Math.sin(a) * tilt, k.random(), -Math.cos(a) * tilt]);
  }
  if (material !== 'ice') for (let i = 0; i < 4; i++) k.rock('stone', 0.2, 0.12, 0.18, k.range(-0.34, 0.34), -0.03, k.range(-0.34, 0.34), { detail: 1 });
}
