import type { Look, Shape, Solid, V3 } from '../sculpt';
import { spike, sweep } from '../sculpt';
import { type Frame, lerp } from './frame';
import type { LegShape } from './types';

export const mix3 = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const add3 = (a: V3, b: V3, k = 1): V3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export interface Wear {
  /** How far the surface lies outside the skin. */
  puff?: number;
  layer?: string;
}

/**
 * The trunk from pelvis to collarbones. Clothes call this again with a little `puff` and their own
 * layer, which is why they always fit.
 */
export function torso(
  f: Frame,
  look: Look,
  o: Wear & { from?: 'pelvis' | 'waist'; smooth?: boolean } = {},
): Shape[] {
  const { puff = 0, layer = 'body', from = 'pelvis', smooth = false } = o;
  if (f.hulls && layer !== 'body') {
    const bottom = from === 'pelvis' ? f.hip[1] - 0.075 * f.T : f.waistY - 0.03 * f.B;
    return [
      {
        ...look,
        layer,
        kind: 'hull',
        volume: f.hulls.trunk,
        puff: puff * 0.72 + 0.002 * f.T,
        between: [
          [0, f.neckY + 0.1 * f.T, 0],
          [0, bottom, 0],
        ],
        bone: 'spine',
        blend: 0,
      },
      // The neckline: high at the nape, low at the throat.
      {
        ...look,
        layer,
        op: 'cut',
        kind: 'box',
        at: [0, f.neckY + 0.215 * f.T, 0.05 * f.T],
        size: [0.36 * f.T * f.bulk, 0.4 * f.T, 0.6 * f.T],
        round: 0.02 * f.T,
        rot: [0.42, 0, 0],
        bone: 'chest',
        blend: 0.008 * f.T,
      },
      // Cloth is a shell there, so inside the neckline there is skin and not more cloth. Thinner than the grid it
      // would tear.
      {
        ...look,
        layer,
        op: 'cut',
        kind: 'hull',
        volume: f.hulls.trunk,
        puff: -1.6 * f.hulls.trunk.cell,
        between: [
          [0, f.neckY + 0.12 * f.T, 0],
          [0, f.neckY - 0.1 * f.T, 0],
        ],
        bone: 'chest',
        blend: 0,
      },
    ];
  }
  const d = f.depth;
  const base = { ...look, layer };
  const c = f.chestW;
  const w = f.waistW;
  const shapes: Shape[] = [
    // One loft from the waist to the collarbones, so there is no seam where the ribs begin.
    {
      ...base,
      kind: 'tube',
      pts: [
        [0, f.waistY - 0.03 * f.B, 0],
        [0, f.waistY + 0.01 * f.B, 0],
        [0, lerp(f.waistY, f.chestY, 0.52), -0.002 * f.T],
        [0, f.chestY, -0.004 * f.T],
        [0, f.chestY + 0.058 * f.B, -0.006 * f.T],
        [0, f.shoulder[1] - 0.012 * f.T, -0.008 * f.T],
      ],
      r: [w * 1.02, w, lerp(w, c, 0.6), c, c * 0.93, c * 0.6].map((r) => r + puff),
      scale: [1, 1, d],
      bone: 'spine',
      bones: ['hips', 'spine', 'spine', 'chest', 'chest', 'chest'],
      blend: 0,
    },
    {
      ...base,
      kind: 'limb',
      a: [-f.shoulder[0] * 0.78, f.shoulder[1] + 0.002, -0.004],
      b: [f.shoulder[0] * 0.78, f.shoulder[1] + 0.002, -0.004],
      ra: 0.043 * f.T * (0.85 + 0.15 * f.bulk) + puff,
      rb: 0.043 * f.T * (0.85 + 0.15 * f.bulk) + puff,
      bone: 'chest',
      blend: 0.06 * f.T,
    },
  ];
  if (from === 'pelvis') {
    shapes.push({
      ...base,
      kind: 'ball',
      at: [0, f.pelvisY, -0.004],
      r: [f.hipW * 1.06 + puff, 0.082 * f.B + puff, f.hipW * 0.86 + puff],
      bone: 'hips',
      blend: 0.06 * f.T,
    });
    shapes.push({
      ...base,
      kind: 'ball',
      at: [f.hipW * 0.46, f.hip[1] + 0.012, -f.hipW * 0.42],
      r: f.hipW * 0.5 + puff,
      bone: 'hips',
      blend: 0.05 * f.T,
      mirror: true,
    });
  }
  if (f.belly > 0.02) {
    const r = f.waistW * (0.86 + 0.42 * f.belly) + puff;
    shapes.push({
      ...base,
      kind: 'ball',
      at: [0, f.waistY + 0.005, f.waistW * (0.2 + 0.36 * f.belly)],
      r: [r, r * 0.94, r * 0.92],
      bone: 'spine',
      blend: 0.07 * f.T,
    });
  }
  if (f.chestAmount > 0.02) {
    const amount = f.chestAmount;
    const r = f.T * (0.034 + 0.026 * amount);
    shapes.push({
      ...base,
      kind: 'ball',
      at: [f.chestW * 0.42, f.chestY + 0.012 * f.B, f.chestW * d * (0.62 + 0.16 * amount)],
      r: [r + puff, r * 0.96 + puff, r * 0.92 + puff],
      bone: 'chest',
      blend: (smooth ? 0.05 : 0.028) * f.T,
      mirror: true,
    });
  } else if (f.muscle > 0.15 && !smooth) {
    shapes.push({
      ...base,
      kind: 'ball',
      at: [f.chestW * 0.44, f.chestY + 0.05 * f.B, f.chestW * d * 0.66],
      r: [
        f.chestW * 0.5 + puff,
        0.046 * f.B + puff,
        f.chestW * 0.24 * (0.8 + 0.4 * f.muscle) + puff,
      ],
      rot: [0, 0.35, -0.12],
      bone: 'chest',
      blend: 0.03 * f.T,
      mirror: true,
    });
  }
  return shapes;
}

/** Collar muscles and neck. The neck itself belongs to the head, so that they share one fine mesh. */
export function traps(f: Frame, look: Look, o: Wear = {}): Shape[] {
  const { puff = 0, layer = 'body' } = o;
  if (f.hulls && layer !== 'body') return [];
  return [
    {
      ...look,
      layer,
      kind: 'limb',
      a: [f.shoulder[0] * 0.62, f.shoulder[1] + 0.012 * f.T, -0.012 * f.T],
      b: [0.012, f.neckY + 0.03 * f.T, -0.012 * f.T],
      ra: 0.026 * f.T * f.bulk + puff,
      rb: f.rNeck * 0.8 + puff,
      bone: 'chest',
      blend: 0.05 * f.T,
      mirror: true,
    },
  ];
}

/** One arm and its mirror image, from the shoulder (0) to the wrist (1). Sleeves stop early. */
export function arms(
  f: Frame,
  look: Look,
  o: Wear & { to?: number; from?: number; flare?: number } = {},
): Shape[] {
  const { puff = 0, layer = 'body', to = 1, from = 0, flare = 0 } = o;
  if (f.hulls && layer !== 'body') {
    const start = from <= 0 ? -0.3 : from;
    return [
      {
        ...look,
        layer,
        mirror: true,
        kind: 'hull',
        volume: f.hulls.arms,
        puff: puff * 0.8 + 0.001 * f.T,
        flare,
        side: 1,
        between: [add3(f.shoulder, sub3(f.wrist, f.shoulder), start), add3(f.shoulder, sub3(f.wrist, f.shoulder), to)],
        bone: from < 0.5 ? 'upper.L' : 'fore.L',
        blend: 0,
      },
    ];
  }
  const base = { ...look, layer, mirror: true };
  const out: Shape[] = [];
  if (from <= 0) {
    out.push({
      ...base,
      kind: 'ball',
      at: add3(f.shoulder, [0, 0.002, 0]),
      r: f.rUpper * 1.1 + 0.003 * f.T + puff,
      bone: 'upper.L',
      blend: 0.055 * f.T,
    });
  }
  const upperEnd = Math.min(1, to * 2);
  const upperStart = Math.max(0, from * 2);
  if (upperStart < 1) {
    out.push({
      ...base,
      kind: 'limb',
      a: mix3(f.shoulder, f.elbow, upperStart),
      b: mix3(f.shoulder, f.elbow, upperEnd),
      ra: lerp(f.rUpper, f.rElbow, upperStart) + puff,
      rb: lerp(f.rUpper, f.rElbow, upperEnd) + puff + (to <= 0.5 ? flare : 0),
      bone: 'upper.L',
      blend: 0.03 * f.T,
    });
    if (f.muscle > 0.1 && upperEnd >= 0.9 && layer === 'body') {
      const m = mix3(f.shoulder, f.elbow, 0.5);
      out.push({
        ...base,
        kind: 'ball',
        at: add3(m, [0, 0, f.rUpper * 0.34]),
        r: f.rUpper * (0.86 + 0.18 * f.muscle) + puff,
        bone: 'upper.L',
        blend: 0.03 * f.T,
      });
    }
  }
  if (to > 0.5) {
    const lowerStart = Math.max(0, (from - 0.5) * 2);
    const lowerEnd = Math.min(1, (to - 0.5) * 2);
    const bulge = 0.3;
    if (lowerStart < bulge) {
      out.push({
        ...base,
        kind: 'limb',
        a: mix3(f.elbow, f.wrist, lowerStart),
        b: mix3(f.elbow, f.wrist, Math.min(bulge, lowerEnd)),
        ra: f.rElbow * 1.02 + puff,
        rb: f.rFore + puff + flare * 0.3,
        bone: 'fore.L',
        blend: 0.014 * f.T,
      });
    }
    if (lowerEnd > bulge) {
      out.push({
        ...base,
        kind: 'limb',
        a: mix3(f.elbow, f.wrist, Math.max(bulge, lowerStart)),
        b: mix3(f.elbow, f.wrist, lowerEnd),
        ra: f.rFore + puff + flare * 0.3,
        rb: lerp(f.rFore, f.rWrist, (lowerEnd - bulge) / (1 - bulge)) + puff + flare,
        bone: 'fore.L',
        blend: 0.03 * f.T,
      });
    }
  }
  return out;
}

/** Both legs from the hip (0) to the ankle (1). Trousers and boots use part of it. */
export function legs(
  f: Frame,
  look: Look,
  o: Wear & { from?: number; to?: number; shape?: LegShape } = {},
): Shape[] {
  const { puff = 0, layer = 'body', from = 0, to = 1, shape = 'human' } = o;
  if (f.hulls && layer !== 'body' && shape === 'human') {
    const y = (t: number) => (t < 0.5 ? lerp(f.hip[1], f.knee[1], t * 2) : lerp(f.knee[1], f.ankle[1], t * 2 - 1));
    return [
      {
        ...look,
        layer,
        mirror: true,
        kind: 'hull',
        volume: f.hulls.legs,
        puff: puff * 0.8 + 0.001 * f.T,
        side: 1,
        between: [
          [f.knee[0], from <= 0 ? f.pelvisY + 0.04 * f.T : y(from), 0],
          [f.knee[0], y(to), 0],
        ],
        bone: from < 0.5 ? 'thigh.L' : 'shin.L',
        blend: 0,
      },
    ];
  }
  const base = { ...look, layer, mirror: true };
  const out: Shape[] = [];
  const beast = shape === 'hooves' || shape === 'bird';
  if (from < 0.5) {
    const a = from * 2;
    const b = Math.min(1, to * 2);
    out.push({
      ...base,
      kind: 'limb',
      a: mix3(f.hip, f.knee, a),
      b: mix3(f.hip, f.knee, b),
      ra: lerp(f.rThigh * (beast && !f.hulls ? 1.18 : 1), f.rKnee * 1.12, a) + puff,
      rb: lerp(f.rThigh * (beast && !f.hulls ? 1.18 : 1), f.rKnee * 1.12, b) + puff,
      bone: 'thigh.L',
      blend: 0.045 * f.T,
    });
  }
  if (to > 0.5) {
    const a = Math.max(0, (from - 0.5) * 2);
    const b = Math.min(1, (to - 0.5) * 2);
    const calf = add3(mix3(f.knee, f.ankle, 0.34), [0, 0, -f.rCalf * 0.26]);
    if (a < 0.34) {
      out.push({
        ...base,
        kind: 'limb',
        a: a > 0 ? mix3(f.knee, calf, a / 0.34) : f.knee,
        b: b < 0.34 ? mix3(f.knee, calf, b / 0.34) : calf,
        ra: f.rKnee + puff,
        rb: f.rCalf + puff,
        bone: 'shin.L',
        blend: 0.02 * f.T,
      });
    }
    if (b > 0.34) {
      const p = Math.max(0, (a - 0.34) / 0.66);
      const q = (b - 0.34) / 0.66;
      out.push({
        ...base,
        kind: 'limb',
        a: mix3(calf, f.ankle, p),
        b: mix3(calf, f.ankle, q),
        ra: lerp(f.rCalf, f.rAnkle, p) + puff,
        rb: lerp(f.rCalf, f.rAnkle, q) + puff,
        bone: 'shin.L',
        blend: 0.03 * f.T,
      });
    }
  }
  return out;
}

/** Bare feet of every kind, with claws and hooves as hard pieces. */
export function feet(
  f: Frame,
  look: Look,
  claw: Look,
  shape: LegShape,
  fine: boolean,
  layer = 'body',
): { shapes: Shape[]; solids: Solid[] } {
  const base = { ...look, layer, mirror: true, bone: 'foot.L' };
  const s = f.footSize;
  const [x, y, z] = f.ankle;
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const both = (make: (side: 1 | -1) => Solid['geo'], l: Look) => {
    solids.push({ ...l, bone: 'foot.L', geo: make(1) }, { ...l, bone: 'foot.R', geo: make(-1) });
  };
  if (shape === 'hooves') {
    shapes.push({
      ...base,
      kind: 'limb',
      a: f.ankle,
      b: [f.toe[0], 0.06 * f.T, 0.006],
      ra: f.rAnkle * 1.25,
      rb: f.rAnkle * 1.02,
      blend: 0.03 * f.T,
    });
    shapes.push({
      ...base,
      kind: 'ball',
      at: [f.toe[0], 0.058 * f.T, 0.004],
      r: f.rAnkle * 1.36,
      blend: 0.02 * f.T,
    });
    shapes.push({
      ...base,
      ...claw,
      layer: 'hoof',
      kind: 'cone',
      a: [f.toe[0], 0, 0.012 * f.T],
      b: [f.toe[0], 0.05 * f.T, 0.0],
      ra: f.rAnkle * 1.62,
      rb: f.rAnkle * 1.22,
      round: 0.006 * f.T,
      scale: [1, 1, 1.16],
      blend: 0,
    });
    return { shapes, solids };
  }
  if (shape === 'bird' || shape === 'frog') {
    const web = shape === 'frog';
    // Broad webbed feet point outwards, or they would run into each other.
    const out = web ? 0.4 : 0;
    const root: V3 = web ? [x, y, z] : [f.toe[0], 0.03 * f.T, 0];
    shapes.push({
      ...base,
      kind: 'limb',
      a: f.ankle,
      b: web ? [x, 0.03 * f.T, 0.02 * f.T] : root,
      ra: f.rAnkle * 1.05,
      rb: f.rAnkle * 0.9,
      blend: 0.02 * f.T,
    });
    for (const [i, a] of [-0.5, 0, 0.5].entries()) {
      const len = s * (web ? 2.2 : 1.9) * (i === 1 ? 1.08 : 1);
      const tip: V3 = [
        root[0] + Math.sin(a + out) * len,
        0.014 * f.T,
        (web ? 0.01 : 0) + Math.cos(a + out) * len,
      ];
      shapes.push({
        ...base,
        kind: 'limb',
        a: [root[0], 0.022 * f.T, root[2]],
        b: tip,
        ra: 0.018 * f.T,
        rb: 0.015 * f.T,
        blend: 0.016 * f.T,
      });
      if (!web)
        both(
          (m) =>
            spike(
              [m * tip[0], 0.014 * f.T, tip[2]],
              [m * (tip[0] + Math.sin(a) * 0.03 * f.T), 0.002, tip[2] + 0.034 * f.T],
              0.011 * f.T,
            ),
          claw,
        );
      else
        shapes.push({
          ...base,
          kind: 'ball',
          at: tip,
          r: [0.022 * f.T, 0.014 * f.T, 0.022 * f.T],
          blend: 0.01 * f.T,
        });
    }
    if (web) {
      const fan = (a: number, l: number): V3 => [
        root[0] + Math.sin(a + out) * l,
        0.01 * f.T,
        0.01 + Math.cos(a + out) * l,
      ];
      shapes.push({
        ...base,
        kind: 'plate',
        pts: [[root[0], 0.01 * f.T, 0], fan(-0.5, s * 1.85), fan(0, s * 1.95), fan(0.5, s * 1.85)],
        thick: 0.012 * f.T,
        blend: 0.012 * f.T,
      });
    } else {
      both(
        (m) =>
          spike(
            [m * root[0], 0.02 * f.T, -0.01 * f.T],
            [m * root[0], 0.004, -0.06 * f.T],
            0.014 * f.T,
          ),
        claw,
      );
    }
    return { shapes, solids };
  }
  const beast = shape === 'paws' || shape === 'claws';
  if (beast && y > 0.12 * f.T) {
    // On its toes: the long middle foot, then a broad paw with four toes and a dew claw.
    const [bx, , bz] = f.toe;
    shapes.push(
      { ...base, kind: 'limb', a: f.ankle, b: [bx, 0.05 * f.T, bz], ra: f.rAnkle * 1.12, rb: f.rAnkle * 1.02, blend: 0.03 * f.T },
      { ...base, kind: 'ball', at: [x, y + 0.006 * f.T, z - 0.012 * f.T], r: [f.rAnkle * 0.8, f.rAnkle * 1.1, f.rAnkle * 0.95], blend: 0.02 * f.T },
      { ...base, kind: 'ball', at: [bx, 0.034 * f.T, bz + s * 0.42], r: [s * 0.66, 0.036 * f.T, s * 0.82], blend: 0.03 * f.T },
    );
    for (let i = 0; i < 4; i++) {
      const t = i / 3 - 0.5;
      const mid = 1 - Math.abs(t) * 0.55;
      const px = bx + t * s * 1.24;
      const pz = bz + s * (0.72 + 0.62 * mid);
      const r = s * 0.235;
      shapes.push({ ...base, kind: 'tube', pts: [[bx + t * s * 0.9, 0.03 * f.T, bz + s * 0.45], [px, r * 1.25, pz - r * 0.6], [px + t * r * 0.4, r * 0.8, pz + r * 0.5]], r: [r * 0.9, r * 1.06, r * 0.9], blend: s * 0.07 });
      const l = shape === 'claws' ? 0.52 : 0.3;
      both((m) => sweep([[m * px, r * 1.0, pz + r * 1.05], [m * (px + t * 0.1 * s), r * 0.9, pz + r * 1.2 + s * l * 0.5], [m * (px + t * 0.16 * s), r * 0.1, pz + r * 1.1 + s * l]], [s * 0.105, s * 0.075, s * 0.008], { sides: fine ? 8 : 5, steps: fine ? 3 : 1 }), claw);
    }
    return { shapes, solids };
  }
  shapes.push(
    {
      ...base,
      kind: 'limb',
      a: f.ankle,
      b: [x, 0.036 * f.T, z + 0.012],
      ra: f.rAnkle * 1.05,
      rb: s * 0.5,
      blend: 0.03 * f.T,
    },
    {
      ...base,
      kind: 'limb',
      a: [x, 0.028 * f.T, z + 0.004],
      b: [f.toe[0], 0.026 * f.T, f.toe[2] - s * 0.36],
      ra: s * 0.44,
      rb: s * (beast ? 0.62 : 0.52),
      scale: [1, 0.86, 1],
      blend: 0.035 * f.T,
    },
  );
  const toes = beast ? 4 : 5;
  if (fine || beast) {
    for (let i = 0; i < toes; i++) {
      const t = i / (toes - 1) - 0.5;
      const big = !beast && i === 0 ? 1.35 : 1;
      const px = f.toe[0] + t * s * 1.0;
      const pz = f.toe[2] - s * (beast ? 0.02 : 0.02 + 0.32 * (t + 0.5) ** 2);
      const r = s * (beast ? 0.24 : 0.15 * big);
      shapes.push({
        ...base,
        kind: 'ball',
        at: [px, r * 0.9, pz],
        r: [r, r * 0.9, r * 1.4],
        blend: s * 0.1,
      });
      if (shape === 'claws' || shape === 'paws') {
        const l = shape === 'claws' ? 0.6 : 0.34;
        both(
          (m) =>
            spike(
              [m * px, r * 0.9, pz + r * 0.9],
              [m * px, r * 0.15, pz + r * 0.9 + s * l],
              s * 0.12,
            ),
          claw,
        );
      }
    }
  }
  return { shapes, solids };
}

export type HandPose = 'open' | 'grip' | 'fist' | 'cradle';

/**
 * Both hands. In the rest pose the palm faces the thigh and the thumb points forward, so anything
 * held runs along +Z through `gripPoint`.
 */
export function hands(
  f: Frame,
  look: Look,
  o: {
    left: HandPose;
    right: HandPose;
    fingers?: 3 | 4;
    claws?: Look;
    web?: boolean;
    puff?: number;
    layer?: string;
    fine: boolean;
    forearm?: boolean;
  },
): { shapes: Shape[]; solids: Solid[] } {
  const { fingers = 4, puff = 0, layer = 'hands', fine } = o;
  const s = f.handSize;
  const d = f.armDir;
  // Toward the body, at right angles to the arm.
  const n: V3 = [d[1], -d[0], 0];
  const w = f.wrist;
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  for (const side of ['L', 'R'] as const) {
    const m = side === 'L' ? 1 : -1;
    const at = (along: number, into: number, fwd: number): V3 => [
      m * (w[0] + (d[0] * along + n[0] * into) * s),
      w[1] + (d[1] * along + n[1] * into) * s,
      w[2] + fwd * s,
    ];
    const pose = side === 'L' ? o.left : o.right;
    const base = { ...look, layer, bone: `hand.${side}` };
    if (o.forearm !== false) {
      shapes.push({
        ...look,
        layer,
        bone: `fore.${side}`,
        kind: 'limb',
        a: at(-1.5, 0, 0),
        b: at(0, 0, 0),
        ra: f.rWrist * 1.06 + puff,
        rb: f.rWrist * 0.97 + puff,
        blend: 0,
      });
    }
    shapes.push({
      ...base,
      kind: 'box',
      at: at(0.72, 0.02, 0),
      size: [s * 0.42 + puff * 2, s * 1.15 + puff * 2, s * 1.02 + puff * 2],
      round: s * 0.2 + puff,
      rot: [0, 0, m * f.armAngle],
      blend: s * 0.42,
    });
    const curl = pose === 'grip' || pose === 'fist' ? 1 : pose === 'cradle' ? 0.45 : 0.16;
    const count = fine ? fingers : 1;
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : i / (count - 1) - 0.5;
      const z = -t * 0.8;
      const long = fine ? 1 - 0.34 * (t - 0.08) ** 2 * 2 : 1;
      const r = (fine ? (fingers === 3 ? 0.17 : 0.138) : 0.2) * s + puff * 0.8;
      // The finger bends in three steps, each by the same angle.
      let a = 0.1 * curl;
      let along = 1.16;
      let into = 0;
      const pts: V3[] = [at(0.98, 0, z), at(along, into, z)];
      for (const l of [0.46, 0.34, 0.26]) {
        a += curl * 1.32;
        along += Math.cos(a) * l * long;
        into += Math.sin(a) * l * long;
        pts.push(at(along, into, z * (1 + 0.12 * (1 - curl))));
      }
      if (fine) {
        shapes.push({
          ...base,
          kind: 'tube',
          pts,
          r: [r, r * 1.02, r, r * 0.92, r * 0.8],
          blend: s * 0.07,
        });
      } else {
        shapes.push({
          ...base,
          kind: 'tube',
          pts,
          r: [r, r, r, r, r * 0.9],
          scale: [1, 1, 2.4],
          blend: s * 0.2,
        });
      }
      if (o.claws && fine) {
        const tip = pts[4]!;
        const before = pts[3]!;
        solids.push({
          ...o.claws,
          bone: `hand.${side}`,
          geo: spike(
            tip,
            [tip[0] + (tip[0] - before[0]) * 1.4, tip[1] + (tip[1] - before[1]) * 1.4, tip[2]],
            r * 0.8,
          ),
        });
      }
      if (o.web && fine && i > 0 && curl < 0.5) {
        const z0 = -((i - 1) / (count - 1) - 0.5) * 0.8;
        shapes.push({
          ...base,
          kind: 'plate',
          pts: [at(1.0, 0.02, z0), at(1.56, 0.05, z0), at(1.56, 0.05, z), at(1.0, 0.02, z)],
          thick: s * 0.1,
          blend: s * 0.06,
        });
      }
    }
    const tr = 0.17 * s + puff * 0.8;
    const thumb: V3[] =
      curl > 0.9
        ? [at(0.3, 0.05, 0.36), at(0.72, 0.36, 0.62), at(1.04, 0.62, 0.5), at(1.28, 0.7, 0.26)]
        : [at(0.3, 0.05, 0.36), at(0.66, 0.2, 0.66), at(1.02, 0.28, 0.8)];
    shapes.push({
      ...base,
      kind: 'tube',
      pts: thumb,
      r: thumb.map((_, i) => tr * (1.1 - i * 0.1)),
      blend: s * 0.16,
    });
  }
  return { shapes, solids };
}

/** Where a held thing passes through the left fist. Mirror x for the right one. */
export function gripPoint(f: Frame): V3 {
  const s = f.handSize;
  const d = f.armDir;
  const n: V3 = [d[1], -d[0], 0];
  return [
    f.wrist[0] + (d[0] * 1.18 + n[0] * 0.34) * s,
    f.wrist[1] + (d[1] * 1.18 + n[1] * 0.34) * s,
    0,
  ];
}

/** A rope-like ring, for belts, collars and hems. */
export function band(points: readonly V3[], r: number, flat = 1, sides = 6) {
  return sweep([...points, points[0]!, points[1]!], new Array(points.length + 2).fill(r), {
    sides,
    steps: 3,
    flat,
    cap: false,
  });
}
