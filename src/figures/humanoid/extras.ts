import {
  type Bone,
  gem,
  hoop,
  type Look,
  orb,
  place,
  type Shape,
  sheet,
  type Solid,
  spike,
  sweep,
  type V3,
} from '../sculpt';
import { seeded } from '@/core/random';
import { isBeast } from './beast';
import { add3 } from './body';
import type { Tones } from './head';
import { shade } from './color';
import type { Frame } from './frame';
import type { HumanoidLook } from './types';

export interface Parts {
  bones: Bone[];
  shapes: Shape[];
  solids: Solid[];
}
export const parts = (): Parts => ({ bones: [], shapes: [], solids: [] });

/** Weights for a piece that hangs along a chain of bones, by how far each vertex is along the chain. */
export function chainWeights(
  position: ArrayLike<number>,
  chain: readonly { name: string; at: V3 }[],
) {
  const out: (readonly [string, number])[][] = [];
  for (let i = 0; i < position.length; i += 3) {
    const v: V3 = [position[i], position[i + 1], position[i + 2]];
    // Inverse distance to the two nearest joints gives a soft bend.
    const near = chain
      .map((b) => ({
        name: b.name,
        d: Math.hypot(v[0] - b.at[0], v[1] - b.at[1], v[2] - b.at[2]) + 1e-4,
      }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);
    const w0 = 1 / near[0].d ** 2;
    const w1 = near[1] ? 1 / near[1].d ** 2 : 0;
    out.push(
      near[1]
        ? [
            [near[0].name, w0 / (w0 + w1)],
            [near[1].name, w1 / (w0 + w1)],
          ]
        : [[near[0].name, 1]],
    );
  }
  return out;
}

export function tail(look: HumanoidLook, f: Frame, t: Tones, fine: boolean): Parts {
  const out = parts();
  const kind = look.extras.tail;
  if (kind === 'none') return out;
  const k = f.T * (1 + 0.35 * look.extras.tailSize);
  const root: V3 = [0, f.pelvisY - 0.01 * f.T, -f.hipW * 0.72];
  const at = (pts: readonly V3[]) => pts.map((q) => add3(root, q, k));
  const skin = { ...t.skin, layer: 'tail' };
  const chain = (pts: readonly V3[]) => {
    const names = pts.map((_, i) => (i === 0 ? 'hips' : `tail${i}`));
    pts.forEach((q, i) => {
      if (i > 0)
        out.bones.push({
          name: names[i],
          parent: names[i - 1],
          at: pts[i - 1] === undefined ? q : pts[i - 1],
        });
    });
    return names;
  };
  const tube = (raw: readonly V3[], r: readonly number[], more: Partial<Look> = {}) => {
    const pts = at(raw);
    const names = chain(pts);
    out.shapes.push({
      ...skin,
      ...more,
      kind: 'tube',
      pts,
      r: r.map((v) => v * k),
      bones: names,
      bone: 'hips',
      blend: 0,
    } as Shape);
    return { pts, names };
  };
  const tufted = (end: V3, bone: string, r: number, color: Look) => {
    for (let i = 0; i < (fine ? 7 : 4); i++) {
      const a = (i / (fine ? 7 : 4)) * Math.PI * 2;
      const o: V3 = [Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, 0];
      out.solids.push({
        ...color,
        tex: 'hair',
        bone,
        geo: sweep(
          [
            end,
            add3(add3(end, o), [0, -r * 0.5, -r * 0.9]),
            add3(end, [o[0] * 0.3, -r * 1.7, -r * 1.7]),
          ],
          [r * 0.3, r * 0.42, r * 0.03],
          { sides: 6, steps: 2 },
        ),
      });
    }
  };
  switch (kind) {
    case 'devil': {
      const { pts, names } = tube(
        [
          [0, 0, 0],
          [0, -0.14, -0.14],
          [0.06, -0.32, -0.26],
          [0.16, -0.4, -0.42],
          [0.24, -0.28, -0.56],
          [0.2, -0.12, -0.6],
        ],
        [0.036, 0.028, 0.021, 0.017, 0.013, 0.009],
      );
      const end = pts[5];
      const tip = names[5];
      const g = 0.052 * k;
      out.shapes.push({
        ...skin,
        layer: 'spade',
        kind: 'plate',
        pts: [
          add3(end, [0, g * 2.1, 0]),
          add3(end, [g * 1.15, 0, 0]),
          add3(end, [g * 0.3, g * 0.3, 0]),
          add3(end, [0, -g * 0.5, 0]),
          add3(end, [-g * 0.3, g * 0.3, 0]),
          add3(end, [-g * 1.15, 0, 0]),
        ],
        thick: g * 0.42,
        bone: tip,
        blend: 0,
      });
      break;
    }
    case 'dragon':
    case 'lizard': {
      const { pts, names } = tube(
        [
          [0, 0.02, 0.02],
          [0, -0.12, -0.16],
          [0.02, -0.3, -0.32],
          [0.1, -0.4, -0.52],
          [0.24, -0.4, -0.7],
          [0.4, -0.34, -0.8],
        ],
        [0.088, 0.075, 0.056, 0.04, 0.025, 0.009],
      );
      out.shapes.push({
        ...t.second,
        layer: 'tail',
        op: 'paint',
        kind: 'tube',
        pts: pts.map((q, i) => add3(q, [0, -0.07 * k * (1 - i / 6), 0.02 * k])),
        r: pts.map((_, i) => 0.055 * k * (1 - i / 7)),
        bone: 'hips',
        blend: 0.03 * k,
      } as Shape);
      if (kind === 'dragon') {
        for (let i = 1; i < 5; i++) {
          for (const m of fine ? [0, 0.5] : [0]) {
            const a = pts[i];
            const b = pts[i + 1] ?? a;
            const c: V3 = [
              a[0] + (b[0] - a[0]) * m,
              a[1] + (b[1] - a[1]) * m,
              a[2] + (b[2] - a[2]) * m,
            ];
            const r = [0.088, 0.075, 0.056, 0.04, 0.025, 0.009][i] * k;
            out.solids.push({
              ...t.horn,
              bone: names[i],
              geo: spike(
                add3(c, [0, r * 0.7, 0]),
                add3(c, [0, r * 1.9 + 0.012 * k, -0.02 * k]),
                r * 0.36,
              ),
            });
          }
        }
      }
      break;
    }
    case 'short':
      tube(
        [
          [0, 0.02, 0.02],
          [0, -0.06, -0.12],
          [0, -0.16, -0.22],
        ],
        [0.07, 0.045, 0.01],
      );
      break;
    case 'cat':
      tube(
        [
          [0, 0.02, 0],
          [0, -0.1, -0.15],
          [0.04, -0.2, -0.32],
          [0.12, -0.12, -0.46],
          [0.17, 0.08, -0.5],
          [0.13, 0.2, -0.44],
        ],
        [0.03, 0.029, 0.029, 0.029, 0.028, 0.019],
      );
      break;
    case 'fluffy': {
      tube(
        [
          [0, 0.02, 0],
          [0, -0.1, -0.15],
          [0.05, -0.15, -0.32],
          [0.12, -0.02, -0.46],
          [0.15, 0.16, -0.48],
        ],
        [0.034, 0.058, 0.082, 0.07, 0.016],
      );
      break;
    }
    case 'monkey':
      tube(
        [
          [0, 0.02, 0],
          [0, -0.12, -0.16],
          [0.08, -0.22, -0.32],
          [0.24, -0.12, -0.42],
          [0.28, 0.08, -0.4],
          [0.18, 0.14, -0.36],
          [0.14, 0.04, -0.37],
        ],
        [0.03, 0.027, 0.025, 0.023, 0.02, 0.017, 0.012],
      );
      break;
    case 'goat': {
      const { pts, names } = tube(
        [
          [0, 0.03, 0.02],
          [0, 0.03, -0.07],
          [0, 0.07, -0.13],
        ],
        [0.036, 0.034, 0.012],
      );
      void pts;
      void names;
      break;
    }
    case 'cow': {
      const { pts, names } = tube(
        [
          [0, 0.02, 0.01],
          [0, -0.1, -0.12],
          [0.03, -0.3, -0.18],
          [0.06, -0.48, -0.17],
        ],
        [0.026, 0.018, 0.015, 0.012],
      );
      tufted(pts[3], names[3], 0.05 * k, { ...t.skin, color: look.hair.color });
      break;
    }
    case 'rat':
      tube(
        [
          [0, 0.02, 0],
          [0, -0.14, -0.14],
          [0.07, -0.34, -0.26],
          [0.2, -0.4, -0.42],
          [0.32, -0.34, -0.56],
        ],
        [0.024, 0.02, 0.016, 0.012, 0.005],
        { ...t.flesh, tex: 'none' },
      );
      break;
    case 'bird':
      for (const [x, l] of [
        [0, 1],
        [0.05, 0.9],
        [-0.05, 0.9],
        [0.09, 0.74],
        [-0.09, 0.74],
      ] as const) {
        out.solids.push({
          ...t.skin,
          bone: 'hips',
          geo: sweep(
            [
              add3(root, [x * 0.4 * k, 0, 0.03 * k]),
              add3(root, [x * k, -0.06 * k, -0.1 * k * l]),
              add3(root, [x * 1.5 * k, -0.13 * k, -0.24 * k * l]),
            ],
            [0.02 * k, 0.034 * k, 0.012 * k],
            { sides: 6, steps: 3, flat: 0.3 },
          ),
        });
      }
      break;
    case 'fish': {
      const { pts, names } = tube(
        [
          [0, 0.02, 0.01],
          [0, -0.14, -0.16],
          [0.02, -0.32, -0.28],
          [0.06, -0.42, -0.42],
        ],
        [0.06, 0.044, 0.028, 0.014],
      );
      const e = pts[3];
      out.shapes.push({
        ...t.second,
        layer: 'fluke',
        kind: 'plate',
        pts: [
          e,
          add3(e, [0.13 * k, -0.02 * k, -0.18 * k]),
          add3(e, [0.02 * k, -0.05 * k, -0.1 * k]),
          add3(e, [-0.12 * k, -0.02 * k, -0.18 * k]),
        ],
        thick: 0.014 * k,
        bone: names[3],
        blend: 0,
      });
      break;
    }
  }
  return out;
}

export function wings(look: HumanoidLook, f: Frame, t: Tones, fine: boolean): Parts {
  const out = parts();
  const kind = look.extras.wings;
  if (kind === 'none') return out;
  const k = f.T * (1 + 0.4 * look.extras.wingSize);
  const color = look.extras.wingColor;
  const back: V3 = [0.05 * f.T, f.shoulderY - 0.05 * f.B, -f.chestW * 0.62];
  const flip = (q: V3, m: number): V3 => [m * q[0], q[1], q[2]];
  for (const [side, m] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const j1 = flip(back, m);
    const j2 = flip(
      add3(
        back,
        kind === 'insect' || kind === 'butterfly' ? [0.16, 0.1, -0.05] : [0.2, 0.2, -0.12],
        k,
      ),
      m,
    );
    const j3 = flip(
      add3(
        back,
        kind === 'insect' || kind === 'butterfly' ? [0.36, 0.22, -0.1] : [0.44, 0.34, -0.2],
        k,
      ),
      m,
    );
    const chain = [
      { name: `wing1.${side}`, at: j1 },
      { name: `wing2.${side}`, at: j2 },
      { name: `wing3.${side}`, at: j3 },
    ];
    out.bones.push(
      { name: chain[0].name, parent: 'chest', at: j1 },
      { name: chain[1].name, parent: chain[0].name, at: j2 },
      { name: chain[2].name, parent: chain[1].name, at: j3 },
    );
    const add = (look2: Look, geo: Solid['geo'], bone?: string) => {
      const position = 'position' in geo ? geo.position : [];
      out.solids.push({
        ...look2,
        bone: bone ?? chain[0].name,
        geo,
        ...(bone ? {} : { weights: chainWeights(position, chain) }),
      });
    };
    if (kind === 'feathered') {
      const arm = [j1, j2, j3, flip(add3(back, [0.6, 0.3, -0.24], k), m)];
      add(
        { color, rough: 0.7, tex: 'hair' },
        sweep(arm, [0.036 * k, 0.034 * k, 0.026 * k, 0.012 * k], { sides: 7, steps: 4 }),
      );
      // Three rows of feathers, the longest at the hand.
      const rows = fine
        ? [
            [13, 0.5, 0.044, 0],
            [11, 0.32, 0.042, 0.016],
            [9, 0.18, 0.036, 0.03],
          ]
        : [
            [8, 0.5, 0.064, 0],
            [6, 0.28, 0.06, 0.018],
          ];
      for (const [n, len, w, z] of rows) {
        for (let i = 0; i < n; i++) {
          const u = (i + 0.4) / n;
          const seg = Math.min(2, Math.floor(u * 3));
          const s = u * 3 - seg;
          const a = arm[seg];
          const b = arm[seg + 1];
          const r: V3 = [
            a[0] + (b[0] - a[0]) * s,
            a[1] + (b[1] - a[1]) * s,
            a[2] + (b[2] - a[2]) * s + z * k,
          ];
          const l = len * (0.5 + 0.75 * u) * k;
          const lean = -0.12 + 0.95 * u ** 1.5;
          const d: V3 = [m * Math.sin(lean), -Math.cos(lean), -0.14];
          add(
            { color: shade(color, z === 0 ? 0.8 : z < 0.025 ? 0.92 : 1), rough: 0.62, tex: 'hair' },
            sweep(
              [r, add3(r, d, l * 0.4), add3(r, d, l * 0.82), add3(r, d, l)],
              [w * 0.55 * k, w * k, w * 0.92 * k, w * 0.3 * k],
              { sides: 6, steps: fine ? 3 : 2, flat: 0.2, up: [0, 0, 1] },
            ),
            chain[seg].name,
          );
        }
      }
    } else if (kind === 'bat') {
      const hand = j3;
      const tips = [
        [0.86, 0.5, -0.3],
        [0.86, 0.0, -0.36],
        [0.62, -0.28, -0.32],
        [0.3, -0.3, -0.2],
      ].map((q) => flip(add3(back, q as unknown as V3, k), m));
      const bone: Look = { ...t.skin };
      add(bone, sweep([j1, j2, hand], [0.034 * k, 0.026 * k, 0.02 * k], { sides: 7, steps: 3 }));
      for (const e of tips)
        add(
          bone,
          sweep(
            [
              hand,
              [(hand[0] + e[0]) / 2, (hand[1] + e[1]) / 2 + 0.03 * k, (hand[2] + e[2]) / 2],
              e,
            ],
            [0.016 * k, 0.012 * k, 0.003 * k],
            { sides: 6, steps: 3 },
          ),
        );
      const skin: Look = { color, rough: 0.62, tex: 'leather' };
      const ray = [j1, ...tips].reverse();
      // Membranes sag between the fingers.
      for (let i = 0; i < ray.length - 1; i++) {
        const a = ray[i];
        const b = ray[i + 1];
        add(
          skin,
          sheet(
            (u, v) => {
              const w = m === 1 ? u : 1 - u;
              const e: V3 = [
                a[0] + (b[0] - a[0]) * w,
                a[1] + (b[1] - a[1]) * w,
                a[2] + (b[2] - a[2]) * w,
              ];
              const inner = i === ray.length - 2 ? w : 0;
              const from: V3 = [
                hand[0] + (j2[0] - hand[0]) * inner,
                hand[1] + (j2[1] - hand[1]) * inner,
                hand[2] + (j2[2] - hand[2]) * inner,
              ];
              const sag = Math.sin(w * Math.PI) * v * 0.1;
              return [
                from[0] + (e[0] - from[0]) * v * (1 - sag),
                from[1] + (e[1] - from[1]) * v * (1 - sag),
                from[2] + (e[2] - from[2]) * v - Math.sin(w * Math.PI) * v * 0.03 * k,
              ];
            },
            fine ? 8 : 4,
            fine ? 8 : 4,
            0.007 * k,
          ),
        );
      }
      add(t.claw, spike(hand, add3(hand, [m * 0.02, 0.09, 0.03], k), 0.016 * k), chain[2].name);
    } else {
      const fly = kind === 'butterfly';
      const lobes: [number, number, number, number][] = fly
        ? [
            [0.62, 0.95, 0.56, 0.2],
            [0.42, -0.3, 0.4, 0.16],
          ]
        : [
            [0.74, 0.7, 0.62, 0.115],
            [0.56, 0.16, 0.52, 0.1],
            [0.4, -0.32, 0.36, 0.08],
          ];
      lobes.forEach(([len, ang, , w], n) => {
        const d: V3 = [m * Math.cos(ang) * 0.92, Math.sin(ang), -0.26];
        const l = Math.hypot(...d);
        const dir: V3 = [d[0] / l, d[1] / l, d[2] / l];
        const acr: V3 = [-dir[1] * m, dir[0] * m, 0];
        add(
          { color, rough: 0.12, glow: 0.16, tex: 'none' },
          sheet(
            (u, v) => {
              const s = (u - 0.5) * 2;
              const width =
                w *
                Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.86)) ** (fly ? 0.7 : 0.85) *
                (fly ? 1 + 0.25 * Math.sin(v * 9) * v : 1);
              const e = add3(j1, dir, len * v * k);
              return [
                e[0] + acr[0] * s * width * k,
                e[1] + acr[1] * s * width * k,
                e[2] + (1 - s * s) * 0.02 * k - n * 0.012 * k,
              ];
            },
            fine ? 8 : 4,
            fine ? 14 : 8,
            0.004 * k,
          ),
        );
        // Veins.
        const vein: Look = { color: look.skin.second, rough: 0.4 };
        for (const s of fine ? [-0.62, 0, 0.62] : [0]) {
          const q = [0.02, 0.4, 0.75, 0.94].map((v) => {
            const width = w * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.86)) ** 0.85;
            const e = add3(j1, dir, len * v * k);
            return [
              e[0] + acr[0] * s * width * k,
              e[1] + acr[1] * s * width * k,
              e[2] + (1 - s * s) * 0.02 * k - n * 0.012 * k + 0.002 * k,
            ] as V3;
          });
          add(
            vein,
            sweep(q, [0.008 * k, 0.0055 * k, 0.004 * k, 0.002 * k], { sides: 5, steps: 3 }),
          );
        }
      });
    }
  }
  return out;
}

export function shell(look: HumanoidLook, f: Frame, t: Tones, fine: boolean): Parts {
  const out = parts();
  if (!look.extras.shell) return out;
  const c: Look = { color: look.extras.shellColor, rough: 0.5, tex: 'stone' };
  const y = (f.chestY + f.waistY) / 2 + 0.01 * f.B;
  const r: V3 = [f.chestW * 1.42, 0.232 * f.B, f.chestW * 0.95];
  const z = -f.chestW * 0.42;
  out.shapes.push(
    { ...c, layer: 'shell', kind: 'ball', at: [0, y, z], r, bone: 'chest', blend: 0 },
    {
      ...c,
      layer: 'shell',
      op: 'cut',
      kind: 'box',
      at: [0, y, z + r[2] * 1.02],
      size: [r[0] * 3, r[1] * 3, r[2] * 1.7],
      round: 0.01,
      bone: 'chest',
      blend: 0.03 * f.T,
    },
    {
      ...t.second,
      layer: 'rim',
      kind: 'torus',
      at: [0, y, z + r[2] * 0.16],
      R: r[1] * 0.965,
      r: 0.019 * f.T,
      rot: [Math.PI / 2, 0, 0],
      scale: [r[0] / r[1], 1, 1],
      bone: 'chest',
      blend: 0,
    },
    // The belly plate.
    {
      ...t.second,
      layer: 'plastron',
      kind: 'ball',
      at: [0, y - 0.01 * f.B, f.chestW * 0.2],
      r: [f.chestW * 0.92, 0.2 * f.B, f.chestW * 0.72],
      bone: 'chest',
      blend: 0,
    },
  );
  // Raised plates in a turtle's pattern: a row down the middle and one on each side.
  const plates: [number, number, number][] = [
    [0, 0.66, 0.36],
    [0, 0.12, 0.42],
    [0, -0.46, 0.38],
    [0.52, 0.42, 0.32],
    [0.6, -0.12, 0.34],
    [0.46, -0.6, 0.28],
    [-0.52, 0.42, 0.32],
    [-0.6, -0.12, 0.34],
    [-0.46, -0.6, 0.28],
  ];
  for (const [px, py, s] of plates) {
    const pz = Math.sqrt(Math.max(0, 1 - px * px - py * py));
    const n: V3 = [px / r[0], py / r[1], -pz / r[2]];
    const l = Math.hypot(...n);
    const at: V3 = [px * r[0], y + py * r[1], z - pz * r[2]];
    out.solids.push({
      ...c,
      bone: 'chest',
      geo: place(
        gem(s * r[0] * 0.92, 0.042 * f.T, 6, 0.4),
        at,
        [Math.asin(n[1] / l) - Math.PI / 2, Math.atan2(n[0], n[2]), 0].map((v, i) =>
          i === 0 ? -v : v,
        ) as unknown as V3,
      ),
    });
  }
  void fine;
  return out;
}

/** Small decorations. */
/** `onHead` moves a place near the head onto its surface, because animal skulls are not round. */
export function bits(look: HumanoidLook, f: Frame, t: Tones, fine: boolean, onHead?: (at: V3) => V3): Parts {
  const out = parts();
  const rnd = seeded(look.seed + 5);
  const [cx, cy, cz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const has = (b: HumanoidLook['extras']['bits'][number]) => look.extras.bits.includes(b);
  const metal: Look = { color: look.outfit.metal, metal: 1, rough: 0.28 };
  const glowy: Look = { color: look.skin.second, rough: 0.2, glow: Math.max(0.4, look.skin.glow) };
  if (has('halo')) {
    out.solids.push({
      color: '#ffe9a8',
      rough: 0.3,
      glow: 1,
      bone: 'head',
      geo: place(hoop(0.82 * rx, 0.05 * rx, fine ? 36 : 18, 6), p(0, 1.62, -0.25), [-0.22, 0, 0]),
    });
  }
  if (has('antennae')) {
    for (const m of [1, -1]) {
      const pts = [p(m * 0.26, 0.9, 0.5), p(m * 0.36, 1.42, 0.72), p(m * 0.62, 1.86, 1.05)];
      out.solids.push(
        {
          ...t.second,
          bone: 'head',
          geo: sweep(pts, [0.045 * rx, 0.03 * rx, 0.024 * rx], { sides: 6, steps: 4 }),
        },
        { ...glowy, bone: 'head', geo: place(orb(0.1 * rx, 6, 8), pts[2]) },
      );
    }
  }
  if (has('whiskers') && fine && !isBeast(look.head.shape)) {
    for (const m of [1, -1]) {
      for (const i of [-1, 0, 1]) {
        out.solids.push({
          color: '#f2efe8',
          rough: 0.5,
          bone: 'head',
          geo: sweep(
            [
              p(m * 0.26, -0.4 + i * 0.05, 1.08),
              p(m * 0.72, -0.36 + i * 0.13, 1.06),
              p(m * 1.2, -0.42 + i * 0.22, 0.86),
            ],
            [0.012 * rx, 0.009 * rx, 0.003 * rx],
            { sides: 4, steps: 3 },
          ),
        });
      }
    }
  }
  if (has('gems')) {
    for (const [x, y, z, s] of [
      [0, 0.52, 0.98, 0.13],
      [0.24, 0.5, 0.94, 0.08],
      [-0.24, 0.5, 0.94, 0.08],
    ] as const) {
      out.solids.push({
        color: look.gear.magic,
        rough: 0.05,
        glow: 0.35,
        bone: 'head',
        geo: place(gem(s * rx, s * 0.9 * rx, 6, 0.4), p(x, y, z), [Math.PI / 2 - 0.4, 0, 0]),
      });
    }
  }
  if (has('earrings'))
    for (const m of [1, -1])
      out.solids.push({
        ...metal,
        bone: 'head',
        geo: place(hoop(0.12 * rx, 0.024 * rx, 14, 5), p(m * 1.03, -0.42, -0.02), [
          Math.PI / 2,
          0,
          0,
        ]),
      });
  if (has('nose-ring'))
    out.solids.push({
      ...metal,
      bone: 'head',
      geo: place(
        hoop(0.12 * rx, 0.026 * rx, 14, 5),
        p(
          0,
          look.head.shape === 'cow' ? -0.62 : -0.44,
          look.head.shape === 'cow' ? 1.62 + 0.24 * look.head.snout : 1.08,
        ),
        [Math.PI / 2, 0, 0],
      ),
    });
  if (has('fins') || has('spines')) {
    const n = fine ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      const a = 0.5 - s * 2.5;
      const at = p(0, Math.cos(a) * 0.98 + 0.05, Math.sin(a) * 0.98);
      const r = onHead?.(at) ?? at;
      const d: V3 = [0, Math.cos(a) * 0.8 + 0.25, Math.sin(a) - 0.5];
      const l = (0.34 + 0.26 * Math.sin(s * Math.PI)) * rx;
      const c = has('fins') ? t.second : t.horn;
      out.solids.push({
        ...c,
        bone: 'head',
        geo: sweep([r, add3(r, d, l * 0.6), add3(r, d, l)], [0.13 * rx, 0.09 * rx, 0.008 * rx], {
          sides: 6,
          steps: 2,
          flat: has('fins') ? 2.2 : 1,
          up: [1, 0, 0],
        }),
      });
    }
    for (let i = 0; i < 6; i++) {
      const y = f.shoulderY - i * 0.062 * f.B;
      const r: V3 = [0, y, -f.chestW * f.depth * (0.98 - 0.1 * Math.abs(i - 2)) - 0.004];
      if (look.outfit.style === 'none')
        out.solids.push({
          ...t.horn,
          bone: i < 3 ? 'chest' : 'spine',
          geo: spike(
            add3(r, [0, 0, 0.012 * f.T]),
            add3(r, [0, 0.02 * f.T, -0.05 * f.T]),
            0.016 * f.T,
          ),
        });
    }
  }
  const scatter = (count: number, make: (at: V3, n: V3, bone: string, i: number) => void) => {
    const spots: [V3, V3, string][] = [];
    for (let i = 0; i < count; i++) {
      const m = i % 2 ? 1 : -1;
      const where = i % 5;
      if (where < 2) {
        const a = (0.7 + rnd() * 1.7) * m;
        const e = 0.5 + rnd() * 0.7;
        const n: V3 = [
          Math.sin(a) * Math.cos(e),
          Math.sin(e),
          Math.cos(a) * Math.cos(e) * 0.8 - 0.2,
        ];
        spots.push([p(n[0] * 0.98, n[1] * 0.96 + 0.05, n[2] * 0.98), n, 'head']);
      } else {
        const n: V3 = [m * 0.7, 0.74, -0.2 + rnd() * 0.2];
        const s: V3 = [
          m * f.shoulder[0] * (0.72 + rnd() * 0.42),
          f.shoulder[1] + 0.034 * f.T,
          (rnd() - 0.6) * 0.05 * f.T,
        ];
        spots.push([
          s,
          n,
          Math.abs(s[0]) > f.shoulder[0] * 0.95 ? `upper.${m === 1 ? 'L' : 'R'}` : 'chest',
        ]);
      }
    }
    spots.forEach(([a, n, b], i) => make(a, n, b, i));
  };
  if (has('mushrooms')) {
    scatter(fine ? 10 : 6, (at, n, bone, i) => {
      const s = (0.12 + rnd() * 0.12) * rx * 1.4;
      const top = add3(at, n, s * 1.3);
      out.solids.push({
        color: '#eadcc0',
        rough: 0.8,
        bone,
        geo: sweep([add3(at, n, -s * 0.3), top], [s * 0.32, s * 0.26], { sides: 6 }),
      });
      out.shapes.push({
        color: i % 2 ? look.skin.second : look.hair.color,
        rough: 0.5,
        layer: 'sprouts',
        kind: 'ball',
        at: top,
        r: [s, s * 0.62, s],
        bone,
        blend: 0,
      });
    });
  }
  if (has('leaves') || has('moss') || has('flowers')) {
    scatter(fine ? 16 : 9, (at, n, bone, i) => {
      if (has('flowers') && bone === 'head') {
        const s = 0.13 * rx;
        const c = add3(at, n, 0.1 * rx);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          const u: V3 = [Math.cos(a) * Math.abs(n[1]) + 0.01, Math.sin(a) * 0.5, Math.sin(a) * 0.9];
          out.solids.push({
            color: i % 2 ? '#f3a6c4' : '#fff1f4',
            rough: 0.6,
            bone,
            geo: place(orb([s * 0.72, s * 0.3, s * 0.72], 5, 7), add3(c, u, s * 0.9)),
          });
        }
        out.solids.push({
          color: '#ffd34d',
          rough: 0.6,
          bone,
          geo: place(orb(s * 0.5, 5, 7), add3(c, n, s * 0.3)),
        });
        return;
      }
      const d: V3 = [n[0] + (rnd() - 0.5) * 0.9, n[1] * 0.6, n[2] + (rnd() - 0.5) * 0.9];
      const l = (0.3 + rnd() * 0.2) * rx;
      out.solids.push({
        color: i % 3 ? '#5f8f3e' : '#86b04e',
        rough: 0.6,
        bone,
        geo: sweep(
          [at, add3(add3(at, d, l * 0.5), n, 0.06 * rx), add3(at, d, l)],
          [0.03 * rx, 0.13 * rx, 0.008 * rx],
          { sides: 6, steps: 2, flat: 0.22, up: n },
        ),
      });
    });
  }
  if (has('crystals')) {
    scatter(fine ? 13 : 8, (at, n, bone) => {
      const l = (0.3 + rnd() * 0.42) * rx;
      out.solids.push({
        ...glowy,
        color: look.gear.magic,
        rough: 0.08,
        glow: 0.3,
        bone,
        geo: sweep(
          [add3(at, n, -0.08 * rx), add3(at, n, l * 0.76), add3(at, n, l)],
          [0.11 * rx, 0.12 * rx, 0.006 * rx],
          { sides: 6, steps: 1 },
        ),
      });
    });
  }
  if (has('chimney')) {
    const b: V3 = [-0.06 * f.T, f.shoulderY, -f.chestW * 0.7];
    out.solids.push({
      ...metal,
      rough: 0.5,
      bone: 'chest',
      geo: sweep(
        [b, add3(b, [0, 0.16, -0.03], f.T), add3(b, [0, 0.2, -0.03], f.T)],
        [0.026 * f.T, 0.026 * f.T, 0.034 * f.T],
        { sides: 10, steps: 2 },
      ),
    });
    out.solids.push({
      color: '#ff9d3c',
      glow: 1,
      rough: 0.5,
      bone: 'chest',
      geo: place(orb(0.02 * f.T, 5, 8), add3(b, [0, 0.205, -0.03], f.T)),
    });
  }
  if (has('gears')) {
    for (const [x, y, z, s] of [
      [0.06, 0, 1, 0.05],
      [-0.045, -0.05, 1, 0.034],
    ] as const) {
      const at: V3 = [x * f.T, f.chestY + y * f.T, z * f.chestW * f.depth * 1.02];
      out.solids.push({
        ...metal,
        color: '#c9a227',
        bone: 'chest',
        geo: place(hoop(s * f.T, s * 0.24 * f.T, 12, 4), at, [Math.PI / 2, 0, 0]),
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        out.solids.push({
          ...metal,
          color: '#c9a227',
          bone: 'chest',
          geo: place(
            orb(s * 0.24 * f.T, 3, 5),
            add3(at, [Math.cos(a) * s * 1.22 * f.T, Math.sin(a) * s * 1.22 * f.T, 0]),
          ),
        });
      }
    }
    out.solids.push({
      color: look.face.eyeColor,
      glow: 0.9,
      rough: 0.2,
      bone: 'chest',
      geo: place(orb(0.026 * f.T, 7, 10), [0.06 * f.T, f.chestY, f.chestW * f.depth * 1.0]),
    });
  }
  if (has('sparks')) {
    for (let i = 0; i < (fine ? 14 : 7); i++) {
      const a = rnd() * 6.28;
      const r = 0.2 + rnd() * 0.24;
      out.solids.push({
        color: look.gear.magic,
        glow: 1,
        rough: 0.4,
        bone: i % 2 ? 'chest' : 'hips',
        geo: place(gem(0.007 * f.T, 0.018 * f.T, 4, 0.5), [
          Math.cos(a) * r * f.T,
          f.B * (0.35 + rnd() * 0.75),
          Math.sin(a) * r * f.T,
        ]),
      });
    }
  }
  return out;
}
