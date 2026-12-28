import { seeded } from '@/core/random';
import {
  along,
  type Bone,
  block,
  lathe,
  extrude,
  gem,
  hoop,
  type Look,
  orb,
  place,
  probe,
  type RawGeometry,
  type Shape,
  sheet,
  type Solid,
  spike,
  sweep,
  type V3,
} from '../sculpt';
import { linearRgb } from '../sculpt/field';
import { add3, arms, legs, mix3, torso, traps } from './body';
import { chainWeights } from './extras';
import { lighten, mixHex, shade } from './color';
import { clamp, type Frame, lerp, onToes } from './frame';
import type { HumanoidLook } from './types';

/** Parts of the body that nobody can see under these clothes. They are left out to save time. */
export interface Cover {
  torso: boolean;
  /** How far down the arm the sleeves reach, 0 to 1. */
  arms: number;
  /** How far down the leg the clothes reach, 0 to 1. */
  legs: number;
  feet: boolean;
  /** Look of gloves, or undefined for bare hands. */
  gloves?: Look;
}
export interface Clothes {
  bones: Bone[];
  shapes: Shape[];
  solids: Solid[];
  cover: Cover;
}

export const cloth = (color: string): Look => ({ color, rough: 0.86, tex: 'cloth' });
export const hide = (color: string): Look => ({ color, rough: 0.56, tex: 'leather' });
export const steel = (color: string): Look => ({ color, rough: 0.3, metal: 1, tex: 'metal' });
export const mail = (color: string): Look => ({ color, rough: 0.42, metal: 0.9, tex: 'chain' });
export const pelt = (color: string): Look => ({ color, rough: 0.92, tex: 'fur' });

const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Half width, front and back depth of the trunk at a height. */
export function girth(f: Frame, y: number): { x: number; front: number; back: number } {
  if (f.trunk) {
    const rows = f.trunk;
    let i = 1;
    while (i < rows.length - 1 && rows[i]![0] < y) i++;
    const a = rows[i - 1]!;
    const b = rows[i]!;
    const t = clamp((y - a[0]) / (b[0] - a[0]));
    return { x: lerp(a[1], b[1], t), front: lerp(a[2], b[2], t), back: lerp(a[3], b[3], t) };
  }
  const belly =
    f.belly > 0.02
      ? f.waistW * (0.2 + 0.36 * f.belly) + f.waistW * (0.86 + 0.42 * f.belly) * 0.92
      : 0;
  const c = f.chestAmount;
  const bust =
    c > 0.02 ? f.chestW * f.depth * (0.62 + 0.16 * c) + f.T * (0.034 + 0.026 * c) * 0.92 : 0;
  const rows: [number, number, number, number][] = [
    [
      f.hip[1] - 0.05 * f.B,
      Math.max(f.hipW * 1.05, f.hip[0] + f.rThigh),
      f.rThigh * 1.02,
      f.hipW * 0.9,
    ],
    [f.pelvisY, f.hipW * 1.07, f.hipW * 0.87, f.hipW * 0.93],
    [f.waistY, f.waistW * 1.02, Math.max(f.waistW * f.depth, belly), f.waistW * f.depth],
    [f.chestY, f.chestW, Math.max(f.chestW * f.depth, bust), f.chestW * f.depth],
    [f.shoulderY, f.shoulder[0] * 0.98, 0.05 * f.T * f.bulk, 0.05 * f.T * f.bulk],
  ];
  if (y <= rows[0]![0]) return { x: rows[0]![1], front: rows[0]![2], back: rows[0]![3] };
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!;
    const b = rows[i]!;
    if (y <= b[0]) {
      const t = smooth(a[0], b[0], y);
      return { x: lerp(a[1], b[1], t), front: lerp(a[2], b[2], t), back: lerp(a[3], b[3], t) };
    }
  }
  const last = rows[rows.length - 1]!;
  return { x: last[1], front: last[2], back: last[3] };
}

/** Points of a ring around the trunk. */
export function ring(f: Frame, y: number, puff: number, n = 20): V3[] {
  const g = girth(f, y);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const z = Math.cos(a);
    return [Math.sin(a) * (g.x + puff), y, z * ((z > 0 ? g.front : g.back) + puff)] as V3;
  });
}

/** Lets hanging cloth follow the legs. */
function legWeights(position: ArrayLike<number>, f: Frame) {
  const out: (readonly [string, number])[][] = [];
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i]!;
    const y = position[i + 1]!;
    const left = smooth(-0.07 * f.T, 0.07 * f.T, x);
    const top = smooth(f.hip[1] - 0.1 * f.B, f.hip[1] + 0.045 * f.B, y);
    const low = smooth(f.knee[1] + 0.03 * f.B, f.knee[1] - 0.12 * f.B, y) * 0.72;
    const pairs: [string, number][] = [
      ['hips', top],
      ['thigh.L', (1 - top) * left * (1 - low)],
      ['thigh.R', (1 - top) * (1 - left) * (1 - low)],
      ['shin.L', (1 - top) * left * low],
      ['shin.R', (1 - top) * (1 - left) * low],
    ];
    pairs.sort((a, b) => b[1] - a[1]);
    const four = pairs.slice(0, 4);
    const sum = four.reduce((s, q) => s + q[1], 0) || 1;
    out.push(four.map(([n, w]) => [n, w / sum] as const));
  }
  return out;
}

/** Colours each vertex of a piece, for trims that follow a hem. The look's own colour must be white. */
function dye(g: RawGeometry, at: (p: V3) => string): RawGeometry {
  const color: number[] = [];
  const cache = new Map<string, readonly [number, number, number]>();
  for (let i = 0; i < g.position.length; i += 3) {
    const name = at([g.position[i]!, g.position[i + 1]!, g.position[i + 2]!]);
    let c = cache.get(name);
    if (!c) {
      c = linearRgb(name);
      cache.set(name, c);
    }
    color.push(c[0], c[1], c[2]);
  }
  return { ...g, color };
}

/** Moves grid lines so that a tight pair of them runs along each mark. Colour edges stay crisp. */
function crease(n: number, marks: readonly number[]) {
  const at = new Map<number, number>([
    [0, 0],
    [n, 1],
  ]);
  for (const m of marks) {
    const k = clamp(Math.round(m * n - 0.5), 1, n - 2);
    at.set(k, m - 0.002);
    at.set(k + 1, m + 0.002);
  }
  const keys = [...at.keys()].sort((a, b) => a - b);
  return (t: number) => {
    const i = t * n;
    const b = keys.find((k) => k >= i - 1e-6) ?? n;
    const a = keys.findLast((k) => k <= i + 1e-6) ?? 0;
    return a === b ? at.get(a)! : lerp(at.get(a)!, at.get(b)!, (i - a) / (b - a));
  };
}

interface SkirtOptions {
  look: Look;
  top: number;
  hem: number;
  /** Extra width at the hem. */
  spread: number;
  folds?: number;
  /** Half of the front opening, in radians. */
  open?: number;
  puff?: number;
  trim?: string;
  /** Height of the trim, as a share of the length. */
  trimAt?: number;
  ragged?: number;
  thick?: number;
  /** Half the width of a stripe down the front, in the trim's colour. */
  stripe?: number;
}

function skirt(f: Frame, fine: boolean, seed: number, o: SkirtOptions): Solid {
  const { look, top, hem, spread, open = 0, puff = 0.012, ragged = 0, thick = 0.009 } = o;
  const folds = o.folds ?? 9;
  const rnd = seeded(seed + 31);
  const phase = rnd() * 6.28;
  const g = girth(f, top);
  const T = f.T;
  // Where the legs are at the hem, with room for trousers.
  const t = clamp((f.hip[1] - hem) / (f.hip[1] - f.ankle[1]));
  const thigh = f.rThigh * (f.knee[2] > 0.03 * T ? 1.2 : 1.05) + 0.012 * T;
  const legX = lerp(f.hip[0], f.ankle[0], t) + lerp(thigh, f.rCalf + 0.01 * T, clamp(t * 1.4));
  const legFront =
    lerp(0, f.knee[2], clamp(t * 2)) + lerp(thigh, f.rKnee + 0.012 * T, clamp(t * 1.8));
  const hip = girth(f, f.pelvisY);
  const hx = Math.max(hip.x, f.hip[0] + thigh) + puff;
  const from = open > 0 ? Math.PI + open : 0;
  const to = open > 0 ? Math.PI * 3 - open : Math.PI * 2;
  const nu = fine ? 48 : 22;
  const nv = fine ? 14 : 7;
  const tears = Array.from({ length: nu + 1 }, () => rnd() ** 2);
  const hipV = clamp((top - f.hip[1]) / Math.max(1e-4, top - hem), 0.02, 0.9);
  const edge = 1 - (o.trimAt ?? 0.07);
  // The stripe is an angle, so it widens with the skirt.
  const stripe = Math.asin(clamp(((o.stripe ?? 0) * T) / g.x)) / (Math.PI * 2);
  const warpU = crease(nu, stripe ? [0.5 - stripe, 0.5 + stripe] : []);
  const warpV = crease(nv, o.trim ? [edge] : []);
  const ink: boolean[] = [];
  const geo = sheet(
    (u0, v0) => {
      const u = warpU(u0);
      const v = warpV(v0);
      ink.push(v > edge || Math.abs(u - 0.5) < stripe);
      const a = from + (to - from) * u;
      const c = -Math.cos(a);
      const s = -Math.sin(a);
      const down = v < hipV ? 0 : (v - hipV) / (1 - hipV);
      const w = v < hipV ? smooth(0, 1, v / hipV) : 1;
      const x0 = lerp(g.x + puff, hx, w);
      const z0 = lerp((c > 0 ? g.front : g.back) + puff, Math.max(hip.back, thigh) + puff, w);
      const wide = Math.max(legX + puff, hx) + spread * T;
      const deep = Math.max(hip.back, thigh, c > 0 ? legFront : 0) + puff + spread * T * 0.9;
      const curve = down ** 0.9;
      const fold =
        Math.sin(a * folds + phase + Math.sin(a * 2 + phase) * 1.2) *
        0.013 *
        T *
        down ** 0.8 *
        (0.4 + spread * 7);
      const rx = lerp(x0, wide, curve) + fold;
      const rz = lerp(z0, deep, curve) + fold;
      const tear = ragged ? tears[Math.round(u0 * nu) % nu]! * ragged * T : 0;
      const y = lerp(top, hem + tear, v);
      return [s * rx, y, c * rz];
    },
    nu,
    nv,
    thick * T,
  );
  const painted = o.trim
    ? {
        ...geo,
        color: [...ink, ...ink].flatMap((on) => linearRgb(on ? o.trim! : look.color)),
      }
    : geo;
  return {
    ...look,
    ...(o.trim ? { color: '#ffffff' } : {}),
    bone: 'hips',
    geo: painted,
    weights: legWeights(geo.position, f),
  };
}

/** A flat hanging panel in front (+1) or behind (-1). */
function panel(
  f: Frame,
  fine: boolean,
  look: Look,
  o: {
    top: number;
    hem: number;
    width: number;
    side: 1 | -1;
    puff: number;
    trim?: string;
    point?: number;
    /** How far the clothes underneath reach at a place. */
    over?: (x: number, y: number) => number;
  },
): Solid {
  const g = girth(f, f.pelvisY);
  const geo = sheet(
    (u, v) => {
      const s = o.side === 1 ? (u - 0.5) * 2 : (0.5 - u) * 2;
      const y = lerp(o.top, o.hem + (o.point ?? 0) * Math.abs(s) * f.T, v);
      const q = girth(f, Math.max(y, f.hip[1] - 0.04 * f.B));
      const depth =
        o.side === 1 ? Math.max(q.front, g.front * smooth(0, 0.5, v)) : Math.max(q.back, g.back);
      const w = o.width * (1 + 0.16 * v);
      const bend = Math.cos(clamp((s * w) / (q.x * 1.12), -1, 1) * 1.35);
      const z = depth * bend + o.puff + 0.02 * f.T * v;
      const under = o.over && y > f.pelvisY ? o.side * o.over(s * w, y) : 0;
      return [s * w, y, o.side * Math.max(z, under)];
    },
    fine ? 14 : 6,
    fine ? 14 : 7,
    0.008 * f.T,
  );
  const edge = o.trim
    ? dye(geo, (q) =>
        Math.abs(q[0]) > o.width * 0.84 * (1 + 0.1 * clamp((o.top - q[1]) / (o.top - o.hem))) ||
        q[1] < o.hem + 0.03 * f.T
          ? o.trim!
          : look.color,
      )
    : geo;
  const weights = legWeights(geo.position, f).map((w, i) =>
    geo.position[i * 3 + 1]! > f.waistY ? ([['spine', 1]] as const) : w,
  );
  return { ...look, ...(o.trim ? { color: '#ffffff' } : {}), bone: 'hips', geo: edge, weights };
}

export function outfit(look: HumanoidLook, f: Frame, fine: boolean): Clothes {
  const o = look.outfit;
  const T = f.T;
  const seed = look.seed;
  const bones: Bone[] = [];
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const cover: Cover = { torso: false, arms: 0, legs: 0, feet: false };
  const main = cloth(o.primary);
  const trim = cloth(o.second);
  const belt = hide(o.leather);
  const metal = steel(o.metal);
  const add = (...s: Shape[]) => shapes.push(...s);
  const both = (make: (m: 1 | -1) => RawGeometry, l: Look, bone: string) => {
    solids.push(
      { ...l, bone: `${bone}.L`, geo: make(1) },
      { ...l, bone: `${bone}.R`, geo: make(-1) },
    );
  };
  const beast = ['hooves', 'bird', 'paws', 'claws', 'frog'].includes(look.extras.legs);
  const hoofed = onToes(look);
  const knee = f.knee[1];
  const mid = lerp(f.hip[1], knee, 0.62);
  const ankle = f.ankle[1] + 0.02 * T;

  /** Puffed pelvis for trousers and loincloths. */
  const pelvis = (l: Look, puff: number, layer: string) => {
    if (f.hulls) {
      const y = f.hip[1] - 0.09 * T;
      add({
        ...l,
        layer,
        kind: 'hull',
        volume: f.hulls.trunk,
        puff: puff * 0.72 + 0.001 * T,
        between: [
          [0, f.waistY - 0.01 * T, 0],
          [0, y, 0],
        ],
        bone: 'hips',
        blend: 0,
      });
      return;
    }
    add(
      {
        ...l,
        layer,
        kind: 'ball',
        at: [0, f.pelvisY, -0.004],
        r: [f.hipW * 1.06 + puff, 0.082 * f.B + puff, f.hipW * 0.86 + puff],
        bone: 'hips',
        blend: 0,
      },
      {
        ...l,
        layer,
        kind: 'ball',
        at: [f.hipW * 0.46, f.hip[1] + 0.012, -f.hipW * 0.42],
        r: f.hipW * 0.5 + puff,
        bone: 'hips',
        blend: 0.05 * T,
        mirror: true,
      },
    );
  };
  const arm = /upper|fore|hand/;
  /** A rolled hem that follows the clothes around the neck. */
  const collar = (l: Look, r = 0.011, layer = 'shirt') => {
    // A hood lies over it.
    if (o.hat === 'hood') return;
    const hit = probe(
      shapes.filter((s) => s.layer === layer && s.op !== 'cut' && !arm.test(s.bone)),
    );
    const R = f.rNeck * 1.08 + r * 0.72 * T;
    // The garment ends under the outer half of the hem, which hides its raw edge.
    const end = R + r * 0.3 * T;
    const n = fine ? 28 : 14;
    // The seam is at the back.
    const turn = (i: number) => (i / n) * Math.PI * 2 + Math.PI;
    if (f.hulls) {
      // On a real body the hem lies where the tilted cut of the neckline (see `torso`) meets the garment.
      const plane = (z: number) => f.neckY + 0.0324 * T - (z + 0.0316 * T) * 0.447;
      let ring = Array.from({ length: n }, (_, i): V3 => {
        const a = turn(i);
        const [x, z] = [Math.sin(a), Math.cos(a)];
        let far = 0.03 * T;
        while (far < 0.2 * T && hit([x * far, plane(z * far), z * far], [0, 1, 0], 1e-5)) far += 0.003 * T;
        return [x * far, plane(z * far), z * far];
      });
      for (let k = 0; k < 2; k++)
        ring = ring.map((q, i): V3 => {
          const [b, c] = [ring[(i + 1) % n]!, ring[(i + n - 1) % n]!];
          return [0, 1, 2].map((m) => q[m]! * 0.5 + b[m]! * 0.25 + c[m]! * 0.25) as unknown as V3;
        });
      solids.push({ ...l, bone: 'chest', geo: closed(ring, r * 0.74 * T, fine ? 10 : 5) });
      return;
    }
    let height = Array.from({ length: n }, (_, i) => {
      const a = turn(i);
      const from: V3 = [Math.sin(a) * end, f.neckY + 0.12 * T, Math.cos(a) * end - 0.006 * T];
      return hit(from, [0, -1, 0], 0.3 * T)?.[1] ?? f.neckY;
    });
    for (let k = 0; k < 2; k++)
      height = height.map(
        (y, i) => y * 0.6 + height[(i + 1) % n]! * 0.2 + height[(i + n - 1) % n]! * 0.2,
      );
    const pts = height.map((y, i): V3 => {
      const a = turn(i);
      return [Math.sin(a) * R, y + r * 0.3 * T, Math.cos(a) * R - 0.006 * T];
    });
    solids.push({ ...l, bone: 'chest', geo: closed(pts, r * T, fine ? 8 : 5) });
    // Nothing of the garment climbs the neck inside the hem.
    const cloths = shapes.find((s) => s.layer === layer);
    if (cloths)
      add({
        color: cloths.color,
        ...(cloths.rough !== undefined ? { rough: cloths.rough } : {}),
        ...(cloths.metal !== undefined ? { metal: cloths.metal } : {}),
        ...(cloths.tex ? { tex: cloths.tex } : {}),
        layer,
        op: 'cut',
        kind: 'cone',
        a: [0, f.neckY - 0.05 * T, -0.006 * T],
        b: [0, f.neckY + 0.3 * T, -0.006 * T],
        ra: end,
        rb: end,
        bone: 'chest',
        blend: 0.004 * T,
      });
  };
  /** Sleeves with a cuff. */
  const sleeves = (l: Look, puff: number, layer: string, cuff?: Look, kind = o.sleeves) => {
    if (kind === 'none') return;
    const to = kind === 'short' ? 0.3 : kind === 'wide' ? 0.86 : 0.93;
    const flare = kind === 'wide' ? 0.042 * T : kind === 'short' ? 0.004 * T : 0;
    add(...arms(f, l, { puff, layer, to, flare }));
    // Flat ends look sewn, round ones like sausages.
    const end = mix3(f.shoulder, f.wrist, to);
    const out = add3(end, f.armDir, 0.07 * T);
    add({
      ...l,
      layer,
      op: 'cut',
      kind: 'cone',
      a: add3(end, f.armDir, 0.012 * T),
      b: out,
      ra: 0.13 * T,
      rb: 0.13 * T,
      bone: to > 0.5 ? 'fore.L' : 'upper.L',
      blend: 0.004 * T,
      mirror: true,
    } as Shape);
    if (cuff) {
      const r = lerp(f.rFore, f.rWrist, clamp((to - 0.65) / 0.35)) + puff + flare;
      const wide = kind === 'wide' ? 0.03 : 0.024;
      both(
        (m) => {
          const e: V3 = [m * end[0], end[1], end[2]];
          const d: V3 = [m * f.armDir[0], f.armDir[1], 0];
          const n = fine ? 22 : 12;
          const ringOf = (h: number, k: number): [number, number] => [r * k + 0.004 * T, h * T];
          return along(
            lathe(
              [
                [r * 0.6, 0.013 * T],
                ringOf(0.013, 1.0),
                ringOf(0.009, 1.03),
                ringOf(-wide + 0.004, kind === 'wide' ? 0.9 : 1.02),
                ringOf(-wide, kind === 'wide' ? 0.86 : 0.98),
              ].reverse() as [number, number][],
              n,
            ),
            e,
            add3(e, d),
          );
        },
        cuff,
        to > 0.5 ? 'fore' : 'upper',
      );
    }
    cover.arms = Math.max(cover.arms, to - 0.06);
  };
  /** The upper garment. */
  const top = (l: Look, puff: number, layer = 'shirt', soft = true, open = false) => {
    add(
      ...torso(f, l, { puff: puff * T, layer, smooth: soft }),
      ...traps(f, l, { puff: puff * T * 0.5, layer }),
    );
    if (open) {
      add({
        ...l,
        layer,
        op: 'cut',
        kind: 'ball',
        at: [0, f.neckY + 0.052 * T, 0.004 * T],
        r: [f.rNeck * 1.12 + 0.012 * T, 0.05 * T, f.rNeck * 1.22 + 0.016 * T],
        bone: 'chest',
        blend: 0.006 * T,
      });
    }
    cover.torso = true;
  };
  const trousers = (l: Look, to = 0.93, puff = 0.008, layer = 'trousers') => {
    pelvis(l, puff * T, layer);
    add(...legs(f, l, { puff: puff * T, layer, to, shape: look.extras.legs }));
    cover.legs = Math.max(cover.legs, to - 0.08);
  };
  /** Finds the outermost layer of clothes, so that belts and straps never sink in or float. */
  let known = -1;
  let layers: ReturnType<typeof probe>[] = [];
  const outside = (from: V3, dir: V3): V3 | undefined => {
    if (known !== shapes.length) {
      known = shapes.length;
      layers = ['body', 'trousers', 'under', 'shirt', 'plate', 'fur', 'wrap']
        .map((name) => shapes.filter((s) => (s.layer ?? 'body') === name && !arm.test(s.bone)))
        .filter((s) => s.length)
        .map((s) => probe(s));
    }
    let best: V3 | undefined;
    let near = Infinity;
    for (const hit of layers) {
      const q = hit(from, dir, 0.5 * T * f.bulk + 0.3 * T);
      if (!q) continue;
      const d = Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2]);
      if (d < near) {
        near = d;
        best = q;
      }
    }
    return best;
  };
  /** A point on the clothes at a height, seen from an angle, with a gap outward. */
  const around = (a: number, y: number, puff: number): V3 => {
    const g = girth(f, y);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const guess = Math.hypot(s * g.x, c * (c > 0 ? g.front : g.back)) + puff * T;
    const out: V3 = [s * g.x, 0, c * (c > 0 ? g.front : g.back)];
    const l = Math.hypot(out[0], out[2]) || 1;
    const d: V3 = [out[0] / l, 0, out[2] / l];
    const far = guess + 0.14 * T;
    const q = outside([d[0] * far, y, d[2] * far], [-d[0], 0, -d[2]]);
    const r = Math.max(guess, q ? Math.hypot(q[0], q[2]) + 0.006 * T : 0);
    return [d[0] * r, y, d[2] * r];
  };
  const beltAt = (y: number, l: Look, puff: number, buckle = true, h = 0.03) => {
    const n = fine ? 32 : 18;
    // The first and last points meet at the back.
    const pts = Array.from({ length: n + 1 }, (_, i) =>
      around(Math.PI + (i / n) * Math.PI * 2, y, puff),
    );
    const geo = sheet(
      (u, v) => {
        const q = pts[Math.round(u * n)]!;
        return [q[0], y + (0.5 - v) * h * T, q[2]];
      },
      n,
      1,
      0.011 * T,
    );
    solids.push({ ...l, bone: y > f.waistY + 0.03 * f.B ? 'spine' : 'hips', geo });
    if (buckle) {
      const z = around(0, y, puff)[2] + 0.009 * T;
      solids.push({
        ...metal,
        bone: 'hips',
        geo: place(
          extrude(
            [
              [-0.024, -0.02],
              [0.024, -0.02],
              [0.024, 0.02],
              [-0.024, 0.02],
            ],
            0.01,
            0.002,
            [
              [
                [-0.014, -0.011],
                [0.014, -0.011],
                [0.014, 0.011],
                [-0.014, 0.011],
              ],
            ],
          ),
          [0, y, z],
          [0, 0, 0],
          T,
        ),
      });
    }
  };
  const pouch = (a: number, y: number, s = 1) => {
    const at = add3(around(a, y, 0.034), [0, -0.028 * T, 0]);
    add({
      ...belt,
      layer: 'pouch',
      kind: 'box',
      at,
      size: [0.05 * T * s, 0.052 * T * s, 0.032 * T * s],
      round: 0.012 * T,
      rot: [0, a, 0],
      bone: 'hips',
      blend: 0,
    });
    if (fine)
      solids.push({
        ...metal,
        bone: 'hips',
        geo: place(
          orb(0.005 * T, 4, 6),
          add3(at, [Math.sin(a) * 0.018 * T, 0.006 * T, Math.cos(a) * 0.018 * T]),
        ),
      });
  };
  /** How far the clothes reach forward (1) or back (-1) at a place on the chest. */
  const cover3 = (x: number, y: number, side: 1 | -1, puff: number): number => {
    const g = girth(f, y);
    const s = clamp(x / (g.x * 1.04), -1, 1);
    const guess = Math.sqrt(1 - s * s * 0.92) * ((side > 0 ? g.front : g.back) + puff * T);
    const q = outside([x, y, side * (guess + 0.16 * T)], [0, 0, -side]);
    return side * (q ? side * q[2] + 0.005 * T : guess);
  };
  /** Straps that cross the chest. */
  const strap = (l: Look, from: V3, to: V3, puff: number) => {
    const pts: V3[] = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const q = mix3(from, to, i / n);
      pts.push([q[0], q[1], cover3(q[0], q[1], 1, puff)]);
    }
    solids.push({
      ...l,
      bone: 'chest',
      geo: sweep(
        pts,
        pts.map(() => 0.019 * T),
        { sides: 6, steps: 3, flat: 0.26, up: [0, 0, 1] },
      ),
    });
    const back = pts.map(([x, y]) => [x, y, cover3(x, y, -1, puff)] as V3);
    solids.push({
      ...l,
      bone: 'chest',
      geo: sweep(
        back,
        back.map(() => 0.019 * T),
        { sides: 6, steps: 3, flat: 0.26, up: [0, 0, 1] },
      ),
    });
  };
  /** A flat strip that follows the front of the body from one point to another. */
  const strip = (
    l: Look,
    [x0, y0]: readonly [number, number],
    [x1, y1]: readonly [number, number],
    w0: number,
    w1: number,
    puff: number,
  ) => {
    const geo = sheet(
      (u, v) => {
        const y = lerp(y1, y0, v);
        const x = lerp(x1, x0, v) + (u - 0.5) * 2 * lerp(w1, w0, v) * T;
        return [x, y, cover3(x, y, 1, puff) + 0.001 * T];
      },
      fine ? 6 : 3,
      fine ? 16 : 7,
      0.006 * T,
    );
    solids.push({ ...l, bone: 'chest', geo });
  };
  const bottoms = (l: Look, second: Look) => {
    switch (o.bottoms) {
      case 'none':
        break;
      case 'trousers':
        trousers(l, hoofed ? 0.52 : 0.92);
        break;
      case 'shorts':
        trousers(l, 0.42, 0.012);
        break;
      case 'skirt':
        solids.push(
          skirt(f, fine, seed, {
            look: l,
            top: f.waistY - 0.03 * f.B,
            hem: lerp(knee, ankle, 0.25),
            spread: 0.06,
            trim: second.color,
          }),
        );
        break;
      case 'kilt':
        solids.push(
          skirt(f, fine, seed, {
            look: l,
            top: f.waistY - 0.03 * f.B,
            hem: knee + 0.02 * T,
            spread: 0.025,
            folds: 16,
            trim: second.color,
          }),
        );
        pelvis(l, 0.004 * T, 'trousers');
        break;
    }
  };
  const breastplate = (l: Look) => {
    add(...torso(f, l, { puff: 0.022 * T, layer: 'plate', from: 'waist', smooth: true }));
    const front = girth(f, f.chestY).front + 0.018 * T;
    add(
      // The ridge that turns blows aside.
      {
        ...l,
        layer: 'plate',
        kind: 'limb',
        a: [0, f.waistY + 0.01 * T, girth(f, f.waistY).front + 0.012 * T],
        b: [0, f.chestY + 0.06 * f.B, front * 0.96],
        ra: 0.012 * T,
        rb: 0.016 * T,
        bone: 'chest',
        blend: 0.03 * T,
      },
      {
        ...l,
        layer: 'plate',
        op: 'cut',
        kind: 'ball',
        at: [0, f.neckY + 0.045 * T, 0.012 * T],
        r: [f.rNeck * 1.3 + 0.024 * T, 0.062 * T, f.rNeck * 1.4 + 0.034 * T],
        bone: 'chest',
        blend: 0.006 * T,
      },
      {
        ...l,
        layer: 'plate',
        op: 'cut',
        kind: 'box',
        at: [0, f.waistY - 0.06 * f.B - 0.1 * T, 0],
        size: [T, 0.2 * T, T],
        round: 0.004 * T,
        bone: 'spine',
        blend: 0.004 * T,
      },
      {
        ...l,
        layer: 'plate',
        op: 'cut',
        kind: 'ball',
        at: [f.shoulder[0] * 1.06, f.shoulder[1] - 0.004 * T, 0],
        r: [0.056 * T, 0.082 * T, 0.09 * T],
        bone: 'chest',
        blend: 0.006 * T,
        mirror: true,
      },
      {
        ...steel(o.second === o.primary ? '#c9a227' : lighten(o.second)),
        layer: 'plate',
        op: 'paint',
        kind: 'torus',
        at: [0, f.neckY + 0.02 * T, 0.014 * T],
        R: f.rNeck * 1.3 + 0.026 * T,
        r: 0.016 * T,
        rot: [0.32, 0, 0],
        bone: 'chest',
        blend: 0.003 * T,
      },
    );
    cover.torso = true;
  };
  const faulds = (l: Look, rows = 3) => {
    const start = f.waistY - 0.035 * f.B;
    for (let i = 0; i < rows; i++) {
      const y = start - i * 0.034 * T;
      solids.push(
        skirt(f, fine, seed, {
          look: l,
          top: y,
          hem: y - 0.052 * T,
          spread: 0.0,
          folds: 0,
          puff: 0.018 + 0.006 * (rows - i),
          thick: 0.007,
        }),
      );
    }
  };
  const tassets = (l: Look) =>
    both(
      (m) => {
        const w = 0.062 * T;
        const h = 0.13 * T;
        return place(
          extrude(
            [
              [-w * 0.8, h * 0.5],
              [w * 0.8, h * 0.5],
              [w, 0],
              [w * 0.62, -h * 0.5],
              [0, -h * 0.62],
              [-w * 0.62, -h * 0.5],
              [-w, 0],
            ],
            0.012 * T,
            0.004 * T,
          ),
          [m * (f.hip[0] + 0.012 * T), f.hip[1] - 0.04 * T, f.rThigh + 0.034 * T],
          [-0.14, m * 0.24, 0],
        );
      },
      l,
      'thigh',
    );
  const armPlates = (l: Look) => {
    add(
      ...arms(f, l, { puff: 0.013 * T, layer: 'armplate', from: 0.18, to: 0.41 }),
      ...arms(f, l, { puff: 0.013 * T, layer: 'armplate2', from: 0.62, to: 0.94 }),
      {
        ...l,
        layer: 'armplate',
        kind: 'ball',
        at: f.elbow,
        r: f.rElbow + 0.02 * T,
        bone: 'fore.L',
        blend: 0.006 * T,
        mirror: true,
      },
      {
        ...l,
        layer: 'armplate',
        kind: 'limb',
        a: add3(f.elbow, [0.022 * T, 0, -0.02 * T]),
        b: add3(f.elbow, [0.03 * T, 0, 0.026 * T]),
        ra: 0.016 * T,
        rb: 0.016 * T,
        bone: 'fore.L',
        blend: 0.012 * T,
        mirror: true,
      },
    );
    cover.arms = Math.max(cover.arms, 0.9);
  };
  const legPlates = (l: Look) => {
    add(
      ...legs(f, l, {
        puff: 0.015 * T,
        layer: 'legplate',
        from: 0.1,
        to: 0.45,
        shape: look.extras.legs,
      }),
      {
        ...l,
        layer: 'legplate',
        kind: 'ball',
        at: add3(f.knee, [0, 0, 0.012 * T]),
        r: f.rKnee + 0.018 * T,
        bone: 'shin.L',
        blend: 0.006 * T,
        mirror: true,
      },
      {
        ...l,
        layer: 'legplate',
        kind: 'ball',
        at: add3(f.knee, [0, 0.004 * T, 0.038 * T]),
        r: [0.022 * T, 0.03 * T, 0.02 * T],
        bone: 'shin.L',
        blend: 0.008 * T,
        mirror: true,
      },
    );
  };

  const under = cloth(shade(mixHex(o.second, o.leather, 0.5), 0.92));
  switch (o.style) {
    case 'none':
      // A plain loincloth keeps everyone decent.
      add(
        ...torso(f, main, { puff: 0.009 * T, layer: 'trousers' }),
        ...legs(f, main, { puff: 0.009 * T, layer: 'trousers', to: 0.09 }),
        {
          ...main,
          layer: 'trousers',
          op: 'cut',
          kind: 'box',
          at: [0, f.waistY - 0.03 * f.B + 0.5 * T, 0],
          size: [2 * T, T, 2 * T],
          round: 0.002 * T,
          bone: 'hips',
          blend: 0.004 * T,
        },
      );
      if (o.bottoms === 'none') {
        for (const side of [1, -1] as const)
          solids.push(
            panel(f, fine, main, {
              top: f.waistY - 0.03 * f.B,
              hem: lerp(f.hip[1], knee, 0.5),
              width: 0.05 * T * f.bulk,
              side,
              puff: 0.02 * T,
            }),
          );
      }
      if (look.body.chest > 0.04) {
        add(
          {
            ...main,
            layer: 'wrap',
            kind: 'ball',
            at: [
              f.chestW * 0.42,
              f.chestY + 0.012 * f.B,
              f.chestW * f.depth * (0.62 + 0.16 * f.chestAmount),
            ],
            r: T * (0.034 + 0.026 * f.chestAmount) + 0.007 * T,
            bone: 'chest',
            blend: 0.05 * T,
            mirror: true,
          },
          {
            ...main,
            layer: 'wrap',
            kind: 'cone',
            a: [0, f.chestY - 0.012 * f.B, 0],
            b: [0, f.chestY + 0.03 * f.B, 0],
            ra: f.chestW + 0.006 * T,
            rb: f.chestW + 0.006 * T,
            round: 0.01 * T,
            scale: [1, 1, f.depth],
            bone: 'chest',
            blend: 0.02 * T,
          },
        );
      }
      bottoms(main, trim);
      break;
    case 'tunic':
      bottoms(under, main);
      top(main, 0.013);
      sleeves(main, 0.014 * T, 'shirt', trim);
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY,
          hem: mid,
          spread: 0.03,
          trim: o.second,
          puff: 0.015,
          trimAt: 0.12,
        }),
      );
      collar(trim);
      break;
    case 'apron':
      bottoms(under, main);
      top(main, 0.013);
      sleeves(main, 0.014 * T, 'shirt', trim);
      solids.push(
        skirt(f, fine, seed, { look: main, top: f.waistY, hem: mid, spread: 0.02, puff: 0.014 }),
      );
      solids.push(
        panel(f, fine, belt, {
          top: f.chestY + 0.02 * f.B,
          hem: knee + 0.02 * T,
          width: 0.088 * T * f.bulk,
          side: 1,
          over: (x, y) => cover3(x, y, 1, 0.012) + 0.008 * T,
          puff: 0.03 * T,
        }),
      );
      strap(
        belt,
        [-f.chestW * 0.6, f.shoulderY + 0.01 * T, 0],
        [f.chestW * 0.45, f.chestY + 0.02 * f.B, 0],
        0.024,
      );
      strap(
        belt,
        [f.chestW * 0.6, f.shoulderY + 0.01 * T, 0],
        [-f.chestW * 0.45, f.chestY + 0.02 * f.B, 0],
        0.024,
      );
      collar(trim);
      break;
    case 'robe':
      trousers(under, hoofed ? 0.5 : 0.9);
      top(main, 0.016);
      sleeves(main, 0.017 * T, 'shirt', trim);
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY + 0.01 * f.B,
          hem: hoofed ? lerp(knee, ankle, 0.7) : 0.016 * T,
          spread: 0.085,
          folds: 11,
          trim: o.second,
          puff: 0.018,
          stripe: 0.034,
        }),
      );
      strip(trim, [0, f.waistY + 0.004 * T], [0, f.neckY + 0.008 * T], 0.034, 0.034, 0.018);
      collar(trim, 0.014);
      cover.legs = 0.7;
      break;
    case 'dress':
      top(main, 0.009, 'shirt', false, true);
      cover.torso = false;
      sleeves(main, 0.01 * T, 'shirt', trim);
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY + 0.02 * f.B,
          hem: 0.02 * T,
          spread: 0.13,
          folds: 13,
          trim: o.second,
          puff: 0.011,
        }),
      );
      strip(trim, [0, f.waistY + 0.012 * f.B], [0, f.neckY - 0.02 * f.B], 0.012, 0.036, 0.013);
      cover.legs = 0.7;
      break;
    case 'gambeson': {
      bottoms(under, main);
      top(main, 0.022);
      sleeves(main, 0.02 * T, 'shirt', trim);
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY + 0.01 * T,
          hem: mid,
          spread: 0.03,
          folds: 0,
          puff: 0.024,
          trim: o.second,
          thick: 0.014,
        }),
      );
      const n = fine ? 8 : 5;
      for (let i = 0; i < n; i++) {
        const y = lerp(f.waistY - 0.01 * T, f.chestY + 0.08 * f.B, i / (n - 1));
        solids.push({
          ...cloth(shade(o.primary, 0.62)),
          bone: y > lerp(f.waistY, f.chestY, 0.5) ? 'chest' : 'spine',
          geo: closed(ring(f, y, 0.0215 * T, fine ? 22 : 14), 0.0036 * T),
        });
      }
      collar(main, 0.018);
      break;
    }
    case 'leathers': {
      bottoms(under, main);
      top(main, 0.01);
      sleeves(main, 0.013 * T, 'shirt', trim);
      const l = hide(o.leather);
      add(...torso(f, l, { puff: 0.021 * T, layer: 'plate', smooth: false }));
      add(
        {
          ...l,
          layer: 'plate',
          op: 'cut',
          kind: 'ball',
          at: [0, f.neckY + 0.04 * T, 0.03 * T],
          r: [f.rNeck * 1.4 + 0.026 * T, 0.085 * T, f.rNeck * 1.9 + 0.03 * T],
          bone: 'chest',
          blend: 0.006 * T,
        },
        {
          ...l,
          layer: 'plate',
          op: 'cut',
          kind: 'ball',
          at: [f.shoulder[0] * 1.08, f.shoulder[1] - 0.004 * T, 0],
          r: [0.06 * T, 0.086 * T, 0.1 * T],
          bone: 'chest',
          blend: 0.006 * T,
          mirror: true,
        },
        {
          ...hide(shade(o.leather, 0.62)),
          layer: 'plate',
          op: 'paint',
          kind: 'limb',
          a: [0, f.pelvisY, f.hipW],
          b: [0, f.chestY + 0.06 * f.B, f.chestW * f.depth + 0.02 * T],
          ra: 0.012 * T,
          rb: 0.012 * T,
          scale: [1, 1, 3],
          bone: 'chest',
          blend: 0.002 * T,
        } as Shape,
      );
      // Studded strips over the hips.
      const n = fine ? 11 : 7;
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI * 2;
        const g = girth(f, f.pelvisY);
        const c = Math.cos(a);
        const s = Math.sin(a);
        const r: V3 = [
          s * (g.x + 0.026 * T),
          f.pelvisY + 0.02 * T,
          c * ((c > 0 ? g.front : g.back) + 0.026 * T),
        ];
        const e: V3 = [r[0] + s * 0.024 * T, f.hip[1] - 0.085 * T, r[2] + c * 0.026 * T];
        const m = mix3(r, e, 0.5);
        const bone = Math.abs(s) < 0.2 ? 'hips' : s > 0 ? 'thigh.L' : 'thigh.R';
        solids.push({
          ...l,
          bone,
          geo: sweep([r, m, e], [0.029 * T, 0.031 * T, 0.024 * T], {
            sides: 6,
            steps: 2,
            flat: 0.24,
            up: [s, 0, c],
          }),
        });
        if (fine)
          solids.push({
            ...metal,
            bone,
            geo: place(orb(0.006 * T, 4, 6), add3(e, [s * 0.007 * T, 0.018 * T, c * 0.007 * T])),
          });
      }
      break;
    }
    case 'chain':
      bottoms(under, main);
      top(mail(o.metal), 0.015);
      sleeves(
        mail(o.metal),
        0.013 * T,
        'shirt',
        undefined,
        o.sleeves === 'none' ? 'short' : o.sleeves === 'wide' ? 'long' : o.sleeves,
      );
      solids.push(
        skirt(f, fine, seed, {
          look: mail(o.metal),
          top: f.waistY,
          hem: lerp(f.hip[1], knee, 0.55),
          spread: 0.018,
          folds: 0,
          puff: 0.016,
        }),
      );
      solids.push(
        panel(f, fine, main, {
          top: f.chestY + 0.08 * f.B,
          hem: knee,
          width: 0.075 * T * f.bulk,
          side: 1,
          puff: 0.026 * T,
          trim: o.second,
        }),
      );
      solids.push(
        panel(f, fine, main, {
          top: f.chestY + 0.08 * f.B,
          hem: knee,
          width: 0.075 * T * f.bulk,
          side: -1,
          puff: 0.026 * T,
          trim: o.second,
        }),
      );
      collar(mail(o.metal), 0.014);
      break;
    case 'scale': {
      const l: Look = { color: o.metal, metal: 0.85, rough: 0.34, tex: 'scales' };
      bottoms(under, main);
      top(l, 0.018);
      sleeves(
        cloth(o.primary),
        0.012 * T,
        'sleeve',
        trim,
        o.sleeves === 'none' ? 'short' : o.sleeves,
      );
      solids.push(
        skirt(f, fine, seed, {
          look: l,
          top: f.waistY,
          hem: mid,
          spread: 0.02,
          folds: 0,
          puff: 0.02,
          trim: o.leather,
          trimAt: 0.1,
        }),
      );
      collar(belt, 0.014);
      break;
    }
    case 'plate':
      trousers(mail(shade(o.metal, 0.6)), hoofed ? 0.52 : 0.92, 0.006);
      add(...arms(f, mail(shade(o.metal, 0.6)), { puff: 0.006 * T, layer: 'sleeve', to: 0.93 }));
      top(mail(shade(o.metal, 0.6)), 0.008);
      breastplate(metal);
      faulds(metal, 3);
      tassets(metal);
      armPlates(metal);
      legPlates(metal);
      collar(metal, 0.016);
      break;
    case 'half-plate':
      bottoms(under, main);
      top(main, 0.01);
      sleeves(main, 0.013 * T, 'shirt', trim);
      breastplate(metal);
      faulds(metal, 2);
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY - 0.02 * f.B,
          hem: mid,
          spread: 0.03,
          trim: o.second,
          puff: 0.014,
        }),
      );
      add(...arms(f, metal, { puff: 0.02 * T, layer: 'armplate2', from: 0.62, to: 0.9 }));
      collar(main, 0.013);
      break;
    case 'furs': {
      const l = pelt(o.primary);
      const lea = hide(o.leather);
      bottoms(o.bottoms === 'trousers' ? hide(o.second) : cloth(o.second), l);
      pelvis(lea, 0.008 * T, 'trousers');
      // A pelt over one shoulder and around the hips.
      add(
        {
          ...l,
          layer: 'fur',
          kind: 'ball',
          at: [-f.chestW * 0.22, f.chestY - 0.01 * f.B, 0],
          r: [f.chestW * 0.96, 0.12 * f.B, f.chestW * f.depth + 0.026 * T],
          bone: 'chest',
          blend: 0,
        },
        {
          ...l,
          layer: 'fur',
          kind: 'limb',
          a: [f.shoulder[0] * 0.3, f.chestY + 0.02 * f.B, 0],
          b: [f.shoulder[0] * 0.7, f.shoulderY + 0.004 * T, -0.004],
          ra: 0.05 * T * f.bulk,
          rb: 0.05 * T * f.bulk,
          scale: [1, 1, 1.5],
          bone: 'chest',
          blend: 0.05 * T,
        },
        {
          ...l,
          layer: 'fur',
          kind: 'ball',
          at: [0, f.waistY, 0],
          r: [f.waistW + 0.02 * T, 0.08 * f.B, f.waistW * f.depth + 0.022 * T],
          bone: 'spine',
          blend: 0.05 * T,
        },
        {
          ...l,
          layer: 'fur',
          op: 'cut',
          kind: 'ball',
          at: [-f.shoulder[0] * 0.86, f.shoulderY + 0.03 * T, 0],
          r: [0.1 * T, 0.1 * T, 0.16 * T],
          bone: 'chest',
          blend: 0.02 * T,
        },
      );
      solids.push(
        skirt(f, fine, seed, {
          look: l,
          top: f.waistY - 0.03 * f.B,
          hem: mid,
          spread: 0.035,
          folds: 5,
          puff: 0.02,
          ragged: 0.05,
          thick: 0.016,
        }),
      );
      {
        const spots: { at: V3; out: V3; bone: string }[] = [];
        const n = fine ? 20 : 11;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const y = f.chestY + 0.052 * f.B + (Math.sin(a) > 0 ? 0.03 * f.B * Math.sin(a) : 0);
          const g = girth(f, y);
          const z = Math.cos(a);
          spots.push({
            at: [
              Math.sin(a) * g.x * 1.02,
              y - 0.012 * T,
              z * ((z > 0 ? g.front : g.back) + 0.018 * T),
            ],
            out: [Math.sin(a), -0.5, z],
            bone: 'chest',
          });
          const low = girth(f, f.waistY - 0.03 * f.B);
          spots.push({
            at: [
              Math.sin(a) * (low.x + 0.02 * T),
              f.waistY - 0.045 * f.B,
              z * ((z > 0 ? low.front : low.back) + 0.02 * T),
            ],
            out: [Math.sin(a), -0.9, z],
            bone: 'hips',
          });
        }
        shag(solids, l, spots, 0.055 * T, seed + 19);
      }
      strap(lea, [-f.chestW * 0.75, f.shoulderY, 0], [f.chestW * 0.75, f.waistY, 0], 0.03);
      break;
    }
    case 'coat':
      bottoms(under, main);
      top(cloth(lighten(o.second)), 0.008, 'under');
      add(
        ...torso(f, main, { puff: 0.02 * T, layer: 'shirt', smooth: true }),
        ...traps(f, main, { puff: 0.012 * T, layer: 'shirt' }),
      );
      sleeves(main, 0.019 * T, 'shirt', trim, o.sleeves === 'none' ? 'long' : o.sleeves);
      // Open down the front, with lapels.
      add({
        ...main,
        layer: 'shirt',
        op: 'cut',
        kind: 'cone',
        a: [0, f.waistY - 0.1 * f.B, f.chestW * 1.1],
        b: [0, f.neckY + 0.06 * T, f.chestW * 0.6],
        ra: 0.026 * T,
        rb: 0.062 * T,
        scale: [1, 1, 3],
        bone: 'chest',
        blend: 0.004 * T,
      });
      // The skirt of the coat hangs from the waist, so its body ends there.
      add({
        ...main,
        layer: 'shirt',
        op: 'cut',
        kind: 'box',
        at: [0, f.waistY - 0.012 * f.B - 0.25 * T, 0],
        size: [f.hipW * 2.9, 0.5 * T, T],
        round: 0.002 * T,
        bone: 'hips',
        blend: 0.003 * T,
      });
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY + 0.01 * f.B,
          hem: lerp(knee, ankle, 0.35),
          spread: 0.07,
          folds: 7,
          open: 0.34,
          puff: 0.022,
          trim: o.second,
          trimAt: 0.05,
          thick: 0.011,
        }),
      );
      for (const m of [1, -1])
        strip(
          trim,
          [m * 0.046 * T, f.waistY - 0.004 * f.B],
          [m * 0.072 * T, f.neckY - 0.004 * T],
          0.014,
          0.024,
          0.024,
        );
      collar(main, 0.02);
      break;
    case 'wraps': {
      bottoms(main, trim);
      const l = cloth(o.primary);
      top(l, 0.01, 'shirt', false, true);
      cover.torso = false;
      add({
        ...l,
        layer: 'shirt',
        op: 'cut',
        kind: 'limb',
        a: [0, f.neckY, f.chestW * 0.8],
        b: [0, f.chestY - 0.03 * f.B, f.chestW * 1.05],
        ra: 0.046 * T,
        rb: 0.012 * T,
        scale: [1, 1, 2.4],
        bone: 'chest',
        blend: 0.004 * T,
      });
      sleeves(l, 0.012 * T, 'shirt', trim, o.sleeves);
      const low = f.chestY - 0.03 * f.B;
      for (const m of [1, -1]) {
        const pts: V3[] = [];
        // Lapels run along the opening. The left one goes on across the belly to the belt.
        const n = m === 1 ? 9 : 5;
        for (let i = 0; i <= n; i++) {
          const y =
            i <= 5
              ? lerp(f.neckY + 0.012 * T, low, i / 5)
              : lerp(low, f.waistY + 0.005 * T, (i - 5) / (n - 5));
          const x =
            i <= 5 ? m * lerp(0.052, 0.012, i / 5) * T : lerp(0.012, -0.04, (i - 5) / (n - 5)) * T;
          pts.push([x, y, cover3(x + m * 0.012 * T, y, 1, 0.013) + (m === 1 ? 0.007 : 0.003) * T]);
        }
        solids.push({
          ...trim,
          bone: 'chest',
          geo: sweep(
            pts,
            pts.map(() => 0.017 * T),
            { sides: 6, steps: 3, flat: 0.3, up: [0, 0, 1] },
          ),
        });
      }
      solids.push(
        panel(f, fine, trim, {
          top: f.waistY - 0.01 * f.B,
          hem: lerp(f.hip[1], knee, 0.75),
          width: 0.036 * T,
          side: 1,
          puff: 0.026 * T,
        }),
      );
      break;
    }
    case 'vest':
      bottoms(under, main);
      top(cloth(lighten(o.second)), 0.01, 'under');
      sleeves(
        cloth(lighten(o.second)),
        0.018 * T,
        'under',
        undefined,
        o.sleeves === 'none' ? 'short' : o.sleeves,
      );
      add(...torso(f, hide(o.primary), { puff: 0.02 * T, layer: 'shirt', smooth: true }), {
        ...main,
        layer: 'shirt',
        op: 'cut',
        kind: 'box',
        at: [0, f.pelvisY + 0.01 * f.B - 0.5 * T, 0],
        size: [2 * T, T, 2 * T],
        round: 0.002 * T,
        bone: 'hips',
        blend: 0.004 * T,
      });
      for (const m of [1, -1])
        strip(
          trim,
          [m * 0.03 * T, f.pelvisY + 0.012 * f.B],
          [m * 0.074 * T, f.neckY - 0.012 * T],
          0.012,
          0.013,
          0.022,
        );
      add(
        {
          ...main,
          layer: 'shirt',
          op: 'cut',
          kind: 'cone',
          a: [0, f.waistY - 0.12 * f.B, f.chestW * 1.1],
          b: [0, f.neckY + 0.06 * T, f.chestW * 0.6],
          ra: 0.02 * T,
          rb: 0.076 * T,
          scale: [1, 1, 3],
          bone: 'chest',
          blend: 0.004 * T,
        },
        {
          ...main,
          layer: 'shirt',
          op: 'cut',
          kind: 'ball',
          at: [f.shoulder[0] * 1.1, f.shoulder[1] - 0.004 * T, 0],
          r: [0.062 * T, 0.09 * T, 0.12 * T],
          bone: 'chest',
          blend: 0.006 * T,
          mirror: true,
        },
        {
          ...main,
          layer: 'shirt',
          op: 'cut',
          kind: 'ball',
          at: [0, f.neckY + 0.05 * T, 0],
          r: [f.rNeck * 1.7, 0.07 * T, f.rNeck * 2],
          bone: 'chest',
          blend: 0.006 * T,
        },
      );
      collar(cloth(lighten(o.second)), 0.014);
      break;
    case 'noble': {
      bottoms(under, trim);
      top(main, 0.018);
      sleeves(main, 0.014 * T, 'shirt', trim, o.sleeves === 'none' ? 'long' : o.sleeves);
      // Puffed upper sleeves in the second colour's stripes.
      add({
        ...main,
        layer: 'puff',
        kind: 'ball',
        at: mix3(f.shoulder, f.elbow, 0.3),
        r: [f.rUpper * 1.75, f.rUpper * 2.3, f.rUpper * 1.75],
        rot: [0, 0, 0.62],
        bone: 'upper.L',
        blend: 0,
        mirror: true,
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const c = mix3(f.shoulder, f.elbow, 0.3);
        const s: V3 = [
          Math.cos(a) * f.rUpper * 1.7 * Math.cos(0.62),
          Math.cos(a) * f.rUpper * 1.7 * Math.sin(0.62),
          Math.sin(a) * f.rUpper * 1.7,
        ];
        add({
          ...trim,
          layer: 'puff',
          op: 'paint',
          kind: 'limb',
          a: add3(add3(c, s), f.armDir, -0.09 * T),
          b: add3(add3(c, s), f.armDir, 0.09 * T),
          ra: 0.012 * T,
          rb: 0.012 * T,
          bone: 'upper.L',
          blend: 0.002 * T,
          mirror: true,
        });
      }
      add({
        ...trim,
        layer: 'shirt',
        op: 'paint',
        kind: 'limb',
        a: [0, f.waistY - 0.06 * f.B, girth(f, f.waistY).front],
        b: [0, f.chestY + 0.09 * f.B, girth(f, f.chestY).front],
        ra: 0.02 * T,
        rb: 0.03 * T,
        scale: [1, 1, 3],
        bone: 'chest',
        blend: 0.002 * T,
      });
      solids.push(
        skirt(f, fine, seed, {
          look: main,
          top: f.waistY,
          hem: lerp(f.hip[1], knee, 0.4),
          spread: 0.03,
          trim: o.second,
          puff: 0.019,
          trimAt: 0.15,
        }),
      );
      const n = fine ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const y = lerp(f.waistY + 0.03 * f.B, f.chestY + 0.07 * f.B, i / (n - 1));
        solids.push({
          ...metal,
          bone: 'chest',
          geo: place(orb(0.0075 * T, 5, 8), [0, y, girth(f, y).front + 0.02 * T]),
        });
      }
      // A ruff around the neck.
      const folds = fine ? 14 : 9;
      const R = f.rNeck * 1.25 + 0.02 * T;
      solids.push({
        ...cloth('#f4efe4'),
        bone: 'neck',
        geo: sheet(
          (u, v) => {
            const a = -u * Math.PI * 2;
            const r = R + (0.004 + 0.036 * v) * T;
            return [
              Math.sin(-a) * r,
              f.neckY + (0.016 + 0.012 * Math.sin(a * folds) * v) * T,
              -Math.cos(a) * r - 0.012 * T,
            ];
          },
          folds * 6,
          2,
          0.007 * T,
        ),
      });
      break;
    }
  }

  if (o.belt && o.style !== 'plate' && o.style !== 'apron') {
    const loose = ['robe', 'coat', 'gambeson', 'leathers', 'half-plate', 'furs'].includes(o.style)
      ? 0.034
      : 0.026;
    const y = f.waistY - (o.style === 'leathers' || o.style === 'half-plate' ? 0.05 : 0.012) * f.B;
    beltAt(
      y,
      o.style === 'wraps' || o.style === 'dress' ? trim : belt,
      loose,
      o.style !== 'wraps' && o.style !== 'dress',
    );
    if (look.gear.hip) {
      pouch(1.0, y);
      if (fine) pouch(-1.25, y, 0.82);
    }
  }

  // Boots.
  if (o.boots !== 'none' && !beast) {
    const l = o.boots === 'plate' ? metal : belt;
    const s = f.footSize;
    if (o.boots !== 'sandals') {
      const top0 = o.boots === 'shoes' ? 0.95 : o.boots === 'boots' ? 0.74 : 0.6;
      add(
        // On a real body the boot is a last of the foot itself, with a rounded cap over the toes.
        ...legs(f, l, { puff: 0.013 * T, layer: 'boots.L', from: top0, to: f.hulls ? 1.5 : 1 }),
        {
          ...l,
          layer: 'boots.L',
          kind: 'limb',
          a: f.hulls ? [lerp(f.ankle[0], f.toe[0], 0.55), 0.026 * T, lerp(f.ankle[2], f.toe[2], 0.5)] : [f.ankle[0], 0.036 * T, f.ankle[2] - 0.006 * T],
          b: f.hulls ? [f.toe[0] - 0.006 * T, 0.024 * T, f.toe[2] - s * 0.34] : [f.toe[0], 0.03 * T, f.toe[2] - s * 0.3],
          ra: s * (f.hulls ? 0.46 : 0.52),
          rb: s * (f.hulls ? 0.5 : 0.6),
          scale: [1, 0.94, 1],
          bone: 'foot.L',
          blend: 0.035 * T,
          mirror: true,
        },
        // The sole.
        {
          ...hide('#2c211a'),
          layer: 'boots.L',
          op: 'paint',
          kind: 'box',
          at: [0, 0, 0],
          size: [2 * T, 0.03 * T, 2 * T],
          round: 0.001,
          bone: 'root',
          blend: 0.002 * T,
        },
      );
      if (o.boots === 'boots' || o.boots === 'tall') {
        const c = mix3(f.knee, f.ankle, (top0 - 0.5) * 2);
        add({
          ...hide(shade(o.leather, 1.3)),
          layer: 'cuffs.L',
          kind: 'cone',
          a: add3(c, [0, 0.012 * T, -0.006 * T]),
          b: add3(c, [0, -0.03 * T, -0.006 * T]),
          ra: f.rCalf + 0.026 * T,
          rb: f.rCalf + 0.02 * T,
          round: 0.008 * T,
          bone: 'shin.L',
          blend: 0,
          mirror: true,
        });
      }
      if (o.boots === 'plate') {
        const c = mix3(f.knee, f.ankle, 0.2);
        add({
          ...metal,
          layer: 'boots.L',
          kind: 'limb',
          a: add3(c, [0, 0, f.rCalf * 0.8]),
          b: add3(f.ankle, [0, 0.02 * T, f.rAnkle * 1.1]),
          ra: 0.012 * T,
          rb: 0.01 * T,
          bone: 'shin.L',
          blend: 0.02 * T,
          mirror: true,
        });
      }
      cover.feet = true;
      cover.legs = Math.max(cover.legs, cover.legs > top0 - 0.1 ? 1 : cover.legs);
    } else {
      both(
        (m) => {
          const mid2: V3 = [
            (m * (f.ankle[0] + f.toe[0])) / 2,
            0.006 * T,
            (f.ankle[2] + f.toe[2]) / 2 - s * 0.1,
          ];
          return place(
            block([s * 1.36, 0.014 * T, f.toe[2] - f.ankle[2] + s * 1.1], 0.005 * T),
            mid2,
            [0, m * 0.08, 0],
          );
        },
        belt,
        'foot',
      );
      for (const t of [0.3, 0.72]) {
        both(
          (m) => {
            const c = mix3(f.ankle, f.toe, t);
            const pts: V3[] = [];
            for (let i = 0; i <= 6; i++) {
              const a = (i / 6) * Math.PI;
              pts.push([
                m * c[0] + Math.cos(a) * s * 0.66,
                0.008 * T + Math.sin(a) * s * (0.98 - t * 0.34),
                c[2] - 0.01 * T,
              ]);
            }
            return sweep(
              pts,
              pts.map(() => 0.009 * T),
              { sides: 5, steps: 2, flat: 0.4, up: [0, 0, 1] },
            );
          },
          belt,
          'foot',
        );
      }
    }
  } else if (o.boots === 'plate' && !hoofed) {
    add(
      ...legs(f, metal, {
        puff: 0.014 * T,
        layer: 'boots.L',
        from: 0.58,
        to: 0.92,
        shape: look.extras.legs,
      }),
    );
  }

  // Forearms and hands.
  if (o.gloves === 'bracers' || o.gloves === 'gauntlets' || o.gloves === 'gloves') {
    const l = o.gloves === 'gauntlets' ? metal : belt;
    if (o.gloves !== 'gloves') {
      add(
        ...arms(f, l, { puff: 0.02 * T, layer: 'bracers', from: 0.66, to: 0.93, flare: 0.002 * T }),
      );
      for (const t of [0.66, 0.955]) {
        const c = mix3(f.shoulder, f.wrist, t);
        add({
          ...(o.gloves === 'gauntlets' ? steel('#c9a227') : hide(shade(o.leather, 1.35))),
          layer: 'bracers',
          op: 'paint',
          kind: 'cone',
          a: add3(c, f.armDir, -0.014 * T),
          b: add3(c, f.armDir, 0.014 * T),
          ra: 0.1 * T,
          rb: 0.1 * T,
          bone: 'fore.L',
          blend: 0.002 * T,
          mirror: true,
        });
      }
    } else {
      add(
        ...arms(f, l, { puff: 0.02 * T, layer: 'bracers', from: 0.8, to: 0.96, flare: 0.006 * T }),
      );
    }
    if (o.gloves !== 'bracers') cover.gloves = l;
  } else if (o.gloves === 'wraps') {
    const l = cloth('#e4d8bf');
    cover.gloves = undefined;
    for (let i = 0; i < (fine ? 9 : 5); i++) {
      const t = lerp(0.62, 0.96, i / (fine ? 8 : 4));
      const c = mix3(f.shoulder, f.wrist, t);
      const r = lerp(f.rFore, f.rWrist, clamp((t - 0.62) / 0.34)) + 0.009 * T;
      both(
        (m) => {
          const q: V3 = [m * c[0], c[1], c[2]];
          return place(
            hoop(r, 0.008 * T, 14, 5),
            q,
            [0.12 * (i % 2 ? 1 : -1), 0, m * f.armAngle],
            [1, 1.7, 1],
          );
        },
        l,
        'fore',
      );
    }
  }

  shoulderPieces(look, f, fine, shapes, solids);
  if (look.extras.wings === 'none' && !look.extras.shell)
    cape(look, f, fine, bones, shapes, solids);
  else if (o.cape === 'scarf') scarf(look, f, fine, shapes, solids);
  return { bones, shapes, solids, cover };
}

function closed(points: readonly V3[], r: number, sides = 5): RawGeometry {
  return sweep([...points, points[0]!, points[1]!], new Array<number>(points.length + 2).fill(r), {
    sides,
    steps: 2,
    cap: false,
  });
}

/** Tufts that break up the outline of a pelt. */
function shag(
  solids: Solid[],
  l: Look,
  spots: readonly { at: V3; out: V3; bone: string }[],
  len: number,
  seed: number,
) {
  const rnd = seeded(seed);
  for (const { at, out, bone } of spots) {
    const n = Math.hypot(...out) || 1;
    const k = len * (0.75 + rnd() * 0.6);
    const d: V3 = [out[0] / n + (rnd() - 0.5) * 0.5, out[1] / n, out[2] / n + (rnd() - 0.5) * 0.5];
    const mid = add3(at, d, k * 0.55);
    const tip: V3 = [at[0] + d[0] * k, at[1] + d[1] * k - k * 0.55, at[2] + d[2] * k];
    solids.push({
      ...l,
      color: shade(l.color, 0.82 + rnd() * 0.34),
      tex: 'hair',
      bone,
      geo: sweep([add3(at, d, -k * 0.25), mid, tip], [k * 0.26, k * 0.24, k * 0.02], {
        sides: 5,
        steps: 2,
        flat: 0.6,
        up: out,
      }),
    });
  }
}

function shoulderPieces(
  look: HumanoidLook,
  f: Frame,
  fine: boolean,
  shapes: Shape[],
  solids: Solid[],
) {
  const o = look.outfit;
  const T = f.T;
  const kind = o.shoulders;
  if (kind === 'none') return;
  const c = add3(f.shoulder, [0.012 * T, 0.014 * T, 0]);
  if (kind === 'fur') {
    const l = pelt(o.cape === 'none' ? shade(o.leather, 1.15) : o.capeColor);
    shapes.push(
      {
        ...l,
        layer: 'mantle',
        kind: 'limb',
        a: [-f.shoulder[0] * 0.95, f.shoulder[1] + 0.03 * T, -0.02 * T],
        b: [f.shoulder[0] * 0.95, f.shoulder[1] + 0.03 * T, -0.02 * T],
        ra: 0.062 * T * f.bulk,
        rb: 0.062 * T * f.bulk,
        bone: 'chest',
        blend: 0,
      },
      {
        ...l,
        layer: 'mantle',
        kind: 'ball',
        at: c,
        r: f.rUpper + 0.044 * T,
        bone: 'upper.L',
        blend: 0.05 * T,
        mirror: true,
      },
      {
        ...l,
        layer: 'mantle',
        kind: 'ball',
        at: [0, f.shoulderY - 0.02 * T, -f.chestW * 0.5],
        r: [f.chestW * 0.8, 0.07 * T, 0.05 * T],
        bone: 'chest',
        blend: 0.05 * T,
      },
      {
        ...l,
        layer: 'mantle',
        op: 'cut',
        kind: 'ball',
        at: [0, f.neckY + 0.03 * T, 0.05 * T],
        r: [f.rNeck * 1.3 + 0.014 * T, 0.12 * T, f.rNeck + 0.08 * T],
        bone: 'chest',
        blend: 0.02 * T,
      },
    );
    const spots: { at: V3; out: V3; bone: string }[] = [];
    const rows = fine ? 3 : 2;
    for (const m of [1, -1]) {
      for (let r = 0; r < rows; r++) {
        const n = fine ? 9 : 5;
        for (let i = 0; i < n; i++) {
          const a = (i / (n - 1) - 0.5) * 3.6 + (r % 2) * 0.2;
          const h = 0.7 - r * 0.62;
          const out: V3 = [m * Math.cos(a) * Math.cos(h), Math.sin(h), Math.sin(a) * Math.cos(h)];
          const R = f.rUpper + 0.036 * T;
          spots.push({
            at: [m * c[0] + out[0] * R, c[1] + out[1] * R, out[2] * R],
            out,
            bone: m === 1 ? 'upper.L' : 'upper.R',
          });
        }
      }
    }
    shag(solids, l, spots, 0.05 * T, look.seed + 17);
    return;
  }
  const l = kind === 'leather' ? hide(o.leather) : steel(o.metal);
  const edge = kind === 'leather' ? hide(shade(o.leather, 1.4)) : steel('#c9a227');
  const r = f.rUpper + (kind === 'leather' ? 0.026 : 0.034) * T;
  const rows = kind === 'leather' ? 3 : 2;
  for (let i = 0; i < rows; i++) {
    const at = add3(c, f.armDir, i * 0.034 * T);
    const layer = `pauldron${i}`;
    const s = r * (1.08 - i * 0.06);
    // Down the arm the shell ends in a clean edge.
    shapes.push(
      {
        ...l,
        layer,
        kind: 'ball',
        at,
        r: [s * 1.04, s, s * 1.12],
        rot: [0, 0, f.armAngle],
        bone: 'upper.L',
        blend: 0,
        mirror: true,
      },
      {
        ...l,
        layer,
        op: 'cut',
        kind: 'cone',
        a: add3(at, f.armDir, s * (kind === 'leather' ? 0.32 : 0.42)),
        b: add3(at, f.armDir, s * 3),
        ra: s * 2,
        rb: s * 2,
        bone: 'upper.L',
        blend: 0.003 * T,
        mirror: true,
      },
      {
        ...edge,
        layer,
        op: 'paint',
        kind: 'cone',
        a: add3(at, f.armDir, s * (kind === 'leather' ? 0.16 : 0.26)),
        b: add3(at, f.armDir, s * 2),
        ra: s * 2,
        rb: s * 2,
        bone: 'upper.L',
        blend: 0.002 * T,
        mirror: true,
      },
    );
  }
  if (kind === 'spiked') {
    for (const m of [1, -1]) {
      for (const [a, len] of [
        [-0.5, 0.05],
        [0, 0.07],
        [0.5, 0.05],
      ] as const) {
        const d: V3 = [m * 0.62, 0.78, Math.sin(a) * 0.9];
        const n = Math.hypot(...d);
        const from: V3 = [
          m * c[0] + (d[0] / n) * r * 0.92,
          c[1] + (d[1] / n) * r * 0.92,
          c[2] + (d[2] / n) * r * 0.92,
        ];
        solids.push({
          ...l,
          bone: m === 1 ? 'upper.L' : 'upper.R',
          geo: spike(from, add3(from, [d[0] / n, d[1] / n, d[2] / n], (len + 0.02) * T), 0.017 * T),
        });
      }
    }
  }
  void fine;
}

function scarf(look: HumanoidLook, f: Frame, fine: boolean, shapes: Shape[], solids: Solid[]) {
  const T = f.T;
  const l = cloth(look.outfit.capeColor);
  shapes.push(
    {
      ...l,
      layer: 'scarf',
      kind: 'torus',
      at: [0, f.neckY + 0.012 * T, 0.002 * T],
      R: f.rNeck * 1.15 + 0.026 * T,
      r: 0.03 * T,
      rot: [0.16, 0, 0.06],
      bone: 'neck',
      blend: 0,
    },
    {
      ...l,
      layer: 'scarf',
      kind: 'torus',
      at: [0, f.neckY + 0.036 * T, 0],
      R: f.rNeck * 1.05 + 0.022 * T,
      r: 0.024 * T,
      rot: [-0.1, 0, -0.12],
      bone: 'neck',
      blend: 0.008 * T,
    },
  );
  const z = girth(f, f.chestY).front;
  for (const [x, len] of [
    [0.045, 0.26],
    [0.075, 0.19],
  ] as const) {
    solids.push({
      ...l,
      bone: 'chest',
      geo: sweep(
        [
          [x * 0.5 * T, f.neckY, f.rNeck + 0.036 * T],
          [x * T, f.chestY + 0.03 * T, z + 0.036 * T],
          [x * 1.1 * T, f.shoulderY - len * T, z + 0.034 * T],
        ],
        [0.026 * T, 0.034 * T, 0.036 * T],
        { sides: 6, steps: fine ? 5 : 3, flat: 0.28, up: [0, 0, 1] },
      ),
    });
  }
}

function cape(
  look: HumanoidLook,
  f: Frame,
  fine: boolean,
  bones: Bone[],
  shapes: Shape[],
  solids: Solid[],
) {
  const o = look.outfit;
  const T = f.T;
  const kind = o.cape;
  if (kind === 'none') return;
  if (kind === 'scarf') {
    scarf(look, f, fine, shapes, solids);
    return;
  }
  const l: Look = kind === 'leaf' ? { color: o.capeColor, rough: 0.6 } : cloth(o.capeColor);
  const rnd = seeded(look.seed + 47);
  const phase = rnd() * 6.28;
  const hem =
    kind === 'short' || kind === 'half'
      ? f.pelvisY - 0.02 * f.B
      : 0.05 * T + (kind === 'tattered' ? 0.02 * T : 0);
  const back = Math.max(girth(f, f.chestY).back, girth(f, f.shoulderY).back) + 0.034 * T;
  const bulky = o.shoulders === 'plate' || o.shoulders === 'spiked' ? 0.03 * T : 0;
  const shoulderX = f.shoulder[0] * 1.02 + f.rUpper * 0.75 + bulky;
  const neckR = f.rNeck * 1.12 + 0.016 * T;
  const topY = f.neckY + 0.008 * T;
  const chain = [
    { name: 'chest', at: [0, f.shoulderY, -back] as V3 },
    { name: 'cape1', at: [0, lerp(f.shoulderY, hem, 0.3), -back - 0.02 * T] as V3 },
    { name: 'cape2', at: [0, lerp(f.shoulderY, hem, 0.62), -back - 0.045 * T] as V3 },
    { name: 'cape3', at: [0, lerp(f.shoulderY, hem, 0.92), -back - 0.07 * T] as V3 },
  ];
  bones.push(
    { name: 'cape1', parent: 'chest', at: chain[0]!.at },
    { name: 'cape2', parent: 'cape1', at: chain[1]!.at },
    { name: 'cape3', parent: 'cape2', at: chain[2]!.at },
  );
  const nu = fine ? 40 : 18;
  const nv = fine ? 26 : 12;
  const tears = Array.from({ length: nu + 1 }, () => rnd() ** 1.6);
  const point = (u: number, v: number): V3 => {
    // Half capes only cover the left shoulder.
    const s = kind === 'half' ? 1 - 1.18 * u : 1 - 2 * u;
    const bend = 0.16;
    if (v < bend) {
      const t = v / bend;
      const a = s * lerp(2.3, 1.5, smooth(0, 1, t));
      const rx = lerp(neckR, shoulderX, t ** 0.9);
      const rz = lerp(neckR, back, t ** 0.8);
      const y =
        lerp(topY, f.shoulder[1] + 0.04 * T + bulky, smooth(0, 1, t)) - 0.012 * T * t * Math.cos(a);
      return [Math.sin(a) * rx, y, -Math.cos(a) * rz - 0.012 * T];
    }
    const t = (v - bend) / (1 - bend);
    const a = s * lerp(1.5, 1.24, t ** 0.6);
    const folds = Math.sin(s * 8.5 + phase + t * 0.8) * 0.02 * T * smooth(0, 0.35, t);
    const rx = lerp(shoulderX, shoulderX * 1.22, t) + folds * 0.3;
    const rz = back + lerp(0, 0.13 * T, t ** 1.2) + folds;
    const low = kind === 'tattered' ? tears[Math.round(u * nu)]! * 0.2 * T : 0;
    const y = lerp(f.shoulder[1] + 0.04 * T + bulky - 0.012 * T * Math.cos(a), hem + low, t);
    return [Math.sin(a) * rx, y, -Math.cos(a) * rz - 0.012 * T];
  };
  if (kind === 'leaf') {
    const rows = fine ? 9 : 5;
    for (let r = rows - 1; r >= 0; r--) {
      const v = 0.1 + (r / rows) * 0.76;
      const n = fine ? 11 : 6;
      for (let i = 0; i < n; i++) {
        const u = (i + (r % 2 ? 0.5 : 0.1)) / n;
        if (u > 1) continue;
        const a = point(u, v);
        const b = point(u, Math.min(1, v + (fine ? 0.17 : 0.26)));
        const mid = mix3(a, b, 0.5);
        const out = add3(mid, [0, 0, -0.02 * T]);
        const w = (fine ? 0.036 : 0.058) * T;
        const geo = sweep([a, out, b], [w * 0.7, w, w * 0.08], {
          sides: 6,
          steps: 2,
          flat: 0.2,
          up: [a[0], 0, a[2]],
        });
        const tone = ['#ffffff', '#cfe0b0', '#e8d9a0'][Math.floor(rnd() * 3)]!;
        solids.push({
          ...l,
          color: mixHex(o.capeColor, tone, 0.22),
          bone: 'chest',
          geo,
          weights: chainWeights(geo.position, chain),
        });
      }
    }
  } else {
    const geo = sheet(point, nu, nv, 0.009 * T);
    const lined = dye(geo, (q) =>
      kind !== 'tattered' && q[1] < hem + 0.028 * T ? o.second : o.capeColor,
    );
    solids.push({
      ...l,
      color: '#ffffff',
      bone: 'chest',
      geo: lined,
      weights: chainWeights(geo.position, chain),
    });
  }
  if (kind === 'fur') {
    const p = pelt(shade(o.second, 1.1));
    shapes.push(
      {
        ...p,
        layer: 'mantle',
        kind: 'torus',
        at: [0, f.neckY + 0.002 * T, -0.014 * T],
        R: f.rNeck * 1.2 + 0.044 * T,
        r: 0.042 * T,
        rot: [0.2, 0, 0],
        bone: 'chest',
        blend: 0,
      },
      {
        ...p,
        layer: 'mantle',
        kind: 'limb',
        a: [f.shoulder[0] * 0.3, f.shoulderY + 0.022 * T, -0.03 * T],
        b: [f.shoulder[0] * 0.96, f.shoulderY + 0.012 * T, -0.028 * T],
        ra: 0.052 * T,
        rb: 0.046 * T,
        bone: 'chest',
        blend: 0.04 * T,
        mirror: true,
      },
    );
  }
  // Two clasps and a chain hold it at the collar.
  const m = steel(o.metal);
  const z = girth(f, f.shoulderY).front + 0.03 * T;
  const y = f.shoulderY + 0.012 * T;
  const w = kind === 'half' ? 0.06 : 0.066;
  for (const s of [1, -1])
    solids.push({
      ...m,
      bone: 'chest',
      geo: place(orb([0.016 * T, 0.016 * T, 0.008 * T], 6, 10), [s * w * T, y, z]),
    });
  solids.push({
    ...m,
    bone: 'chest',
    geo: sweep(
      [
        [w * T, y, z],
        [0, y - 0.018 * T, z + 0.012 * T],
        [-w * T, y, z],
      ],
      [0.005 * T, 0.005 * T, 0.005 * T],
      { sides: 5, steps: 5 },
    ),
  });
}

/** Hats that hide the top of the hair. */
export const coversHair = (hat: HumanoidLook['outfit']['hat']) =>
  !['none', 'crown', 'circlet', 'headband', 'laurel', 'goggles'].includes(hat);

export function hat(
  look: HumanoidLook,
  f: Frame,
  fine: boolean,
): { shapes: Shape[]; solids: Solid[]; hidesFace: boolean } {
  const o = look.outfit;
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const out = { shapes, solids, hidesFace: false };
  const kind = o.hat;
  if (kind === 'none') return out;
  const T = f.T;
  const [cx, cy, cz] = f.skull;
  const grow =
    look.head.shape === 'mushroom'
      ? 1.3
      : ['cat', 'wolf', 'dragon', 'human', 'shade'].includes(look.head.shape)
        ? 1
        : 1.06;
  const rx = f.skullR[0] * grow;
  const ry = f.skullR[1];
  const rz = f.skullR[2] * grow;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const main = cloth(o.hatColor);
  const trim = cloth(o.second);
  const metal = steel(o.metal);
  const lea = hide(o.leather);
  const add = (...s: Shape[]) => shapes.push(...s);
  const H = { layer: 'hat', bone: 'head' } as const;
  const solid = (l: Look, geo: RawGeometry) => solids.push({ ...l, bone: 'head', geo });
  const head: V3 = [rx * 1.12, ry * 1.12, rz * 1.12];
  /** A ring that sits on the skull like a headband. */
  const rim = (y: number, puff: number, n = 24, tilt = 0): V3[] => {
    const r = Math.sqrt(Math.max(0.05, 1 - y * y));
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return p(Math.sin(a) * (r + puff), y + tilt * Math.cos(a), Math.cos(a) * (r + puff));
    });
  };
  const brim = (y: number, inner: number, width: number, curl: (a: number) => number, l: Look) =>
    solid(
      l,
      sheet(
        (u, v) => {
          const a = u * Math.PI * 2;
          const r = inner + width * v;
          return p(-Math.sin(a) * r, y + curl(a) * v ** 1.6 - 0.02 * v, -Math.cos(a) * r);
        },
        fine ? 40 : 20,
        fine ? 5 : 3,
        0.012 * T,
      ),
    );
  /** A pointed cap that bends over. */
  const cone = (l: Look, y: number, r: number, h: number, lean: V3, layer = 'hat') => {
    const pts = [
      p(0, y, 0.02),
      p(lean[0] * 0.12, y + h * 0.42, -0.03 + lean[2] * 0.14),
      p(lean[0] * 0.5, y + h * 0.8, lean[2] * 0.52),
      p(lean[0], y + h * lean[1], lean[2]),
    ];
    add({
      ...l,
      layer,
      bone: 'head',
      kind: 'tube',
      pts,
      r: [r * rx, r * 0.7 * rx, r * 0.36 * rx, 0.06 * rx],
      blend: 0,
    });
  };
  switch (kind) {
    case 'hood': {
      add(
        {
          ...main,
          ...H,
          kind: 'ball',
          at: p(0, 0.06, -0.12),
          r: [rx * 1.36, ry * 1.24, rz * 1.28],
          blend: 0,
        },
        {
          ...main,
          ...H,
          kind: 'limb',
          a: p(0, 0.35, -0.6),
          b: p(0, 0.2, -1.42),
          ra: rx * 0.72,
          rb: rx * 0.2,
          blend: 0.3 * rx,
        },
        {
          ...main,
          ...H,
          bone: 'neck',
          kind: 'cone',
          a: [0, f.neckY - 0.02 * T, -0.014 * T],
          b: p(0, -0.7, -0.1),
          ra: f.rNeck * 1.5 + 0.048 * T,
          rb: rx * 1.08,
          round: 0.02 * T,
          blend: 0.2 * rx,
        },
        {
          ...main,
          layer: 'mantle',
          bone: 'chest',
          kind: 'limb',
          a: [-f.shoulder[0] * 0.78, f.shoulder[1] + 0.014 * T, -0.004],
          b: [f.shoulder[0] * 0.78, f.shoulder[1] + 0.014 * T, -0.004],
          ra: 0.056 * T * f.bulk,
          rb: 0.056 * T * f.bulk,
          blend: 0,
        },
        {
          ...main,
          layer: 'mantle',
          bone: 'chest',
          kind: 'cone',
          a: [0, f.shoulderY - 0.025 * T, -0.006],
          b: [0, f.neckY + 0.03 * T, -0.01 * T],
          ra: 0.12 * T * f.bulk,
          rb: f.rNeck * 1.4 + 0.04 * T,
          round: 0.01 * T,
          scale: [1, 1, 0.86],
          blend: 0.05 * T,
        },
        {
          ...main,
          ...H,
          op: 'cut',
          kind: 'ball',
          at: p(0, -0.1, 0.92),
          r: [rx * 0.98, ry * 1.0, rz * 1.02],
          blend: 0.03 * rx,
        },
        {
          ...trim,
          ...H,
          op: 'paint',
          kind: 'ball',
          at: p(0, -0.1, 0.92),
          r: [rx * 1.07, ry * 1.09, rz * 1.11],
          blend: 0.01 * rx,
        },
      );
      break;
    }
    case 'wizard':
      cone(main, 0.42, 1.12, 2.5, [0.42, 0.92, -0.7]);
      brim(0.44, 0.92, 0.82, (a) => 0.16 * Math.cos(a * 2) - 0.05, main);
      solid(trim, closed(rim(0.46, 0.17), 0.075 * rx));
      solid(metal, place(gem(0.15 * rx, 0.2 * rx, 5, 0.5), p(0, 0.56, 1.06), [Math.PI / 2, 0, 0]));
      break;
    case 'witch':
      cone(main, 0.42, 1.12, 2.2, [-0.75, 0.86, -0.4]);
      brim(0.42, 0.92, 1.06, (a) => 0.12 * Math.cos(a * 2) - 0.14, main);
      solid(trim, closed(rim(0.46, 0.17), 0.1 * rx));
      solid(
        metal,
        place(
          extrude(
            [
              [-0.17, -0.13],
              [0.17, -0.13],
              [0.17, 0.13],
              [-0.17, 0.13],
            ],
            0.05,
            0.01,
            [
              [
                [-0.1, -0.07],
                [0.1, -0.07],
                [0.1, 0.07],
                [-0.1, 0.07],
              ],
            ],
          ),
          p(0, 0.52, 1.1),
          [-0.3, 0, 0],
          rx,
        ),
      );
      break;
    case 'pointed-cap':
      cone(main, 0.34, 1.16, 2.1, [0.72, 0.8, -0.5]);
      add({
        ...trim,
        ...H,
        layer: 'cuff',
        kind: 'torus',
        at: p(0, 0.34, -0.02),
        R: rx * 1.02,
        r: 0.15 * rx,
        scale: [1, 1, rz / rx],
        blend: 0,
      });
      break;
    case 'crown': {
      const n = 9;
      const y = 0.6;
      const pts = rim(y, 0.12, 36);
      solid(
        steel('#e0b23a'),
        sheet(
          (u, v) => {
            const i = Math.round(u * 36) % 36;
            const q = pts[(i + 18) % 36]!;
            const w = Math.abs(((u * n) % 1) - 0.5) * 2;
            return [
              q[0] * (1 + 0.05 * (1 - v)),
              q[1] + ry * (0.14 + 0.3 * w ** 1.2) * (1 - v) - 0.04 * ry * v,
              cz + (q[2] - cz) * (1 + 0.05 * (1 - v)),
            ];
          },
          36,
          3,
          0.016 * T,
        ),
      );
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = Math.sqrt(1 - y * y) + 0.19;
        solid(
          { color: i % 2 ? '#c2263f' : '#2f6fd0', rough: 0.08, glow: 0.12 },
          place(gem(0.075 * rx, 0.08 * rx, 6, 0.4), p(Math.sin(a) * r, y + 0.04, Math.cos(a) * r), [
            Math.PI / 2,
            0,
            -a,
          ]),
        );
      }
      break;
    }
    case 'circlet':
      solid(metal, closed(rim(0.42, 0.1, 24, 0.06), 0.036 * rx));
      solid(
        { color: look.gear.magic, rough: 0.06, glow: 0.4 },
        place(gem(0.12 * rx, 0.16 * rx, 6, 0.45), p(0, 0.5, 1.02), [Math.PI / 2 - 0.4, 0, 0]),
      );
      break;
    case 'headband':
      solid(main, closed(rim(0.4, 0.1, 24, 0.04), 0.085 * rx));
      for (const [x, l] of [
        [0.16, 1.0],
        [-0.14, 0.78],
      ] as const)
        solid(
          main,
          sweep(
            [p(x * 0.3, 0.34, -1.04), p(x, 0.1, -1.36), p(x * 1.8, 0.3 - l, -1.5)],
            [0.07 * rx, 0.12 * rx, 0.1 * rx],
            { sides: 6, steps: 4, flat: 0.3, up: [0, 0, 1] },
          ),
        );
      break;
    case 'bandana':
      add(
        { ...main, ...H, kind: 'ball', at: p(0, 0.05, -0.02), r: head, blend: 0 },
        {
          ...main,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0, -0.82, 0.3),
          size: [rx * 4, ry * 2.3, rz * 4],
          rot: [0.16, 0, 0],
          round: 0.01,
          blend: 0.02 * rx,
        },
      );
      solid(main, place(orb(0.14 * rx, 6, 8), p(0, 0.2, -1.1)));
      for (const x of [0.2, -0.24])
        solid(
          main,
          sweep(
            [p(0, 0.2, -1.12), p(x, -0.1, -1.34), p(x * 1.8, -0.55, -1.36)],
            [0.06 * rx, 0.14 * rx, 0.05 * rx],
            { sides: 6, steps: 4, flat: 0.3, up: [0, 0, 1] },
          ),
        );
      break;
    case 'cap':
      add(
        {
          ...main,
          ...H,
          kind: 'ball',
          at: p(0.12, 0.72, -0.06),
          r: [rx * 1.3, ry * 0.42, rz * 1.24],
          rot: [0, 0, -0.16],
          blend: 0,
        },
        {
          ...main,
          ...H,
          kind: 'cone',
          a: p(0, 0.36, 0),
          b: p(0, 0.66, 0),
          ra: rx * 1.02,
          rb: rx * 1.06,
          scale: [1, 1, rz / rx],
          round: 0.03 * rx,
          blend: 0.06 * rx,
        },
        {
          ...trim,
          ...H,
          op: 'paint',
          kind: 'cone',
          a: p(0, 0.2, 0),
          b: p(0, 0.5, 0),
          ra: rx * 1.6,
          rb: rx * 1.6,
          blend: 0.01 * rx,
        },
      );
      break;
    case 'feather-cap':
      add(
        {
          ...main,
          ...H,
          kind: 'limb',
          a: p(0, 0.62, 0.55),
          b: p(0, 0.9, -0.55),
          ra: rx * 0.74,
          rb: rx * 0.86,
          scale: [1.16, 0.8, 1],
          blend: 0,
        },
        {
          ...main,
          ...H,
          kind: 'cone',
          a: p(0, 0.34, 0),
          b: p(0, 0.7, 0),
          ra: rx * 1.04,
          rb: rx * 1.02,
          scale: [1, 1, rz / rx],
          round: 0.03 * rx,
          blend: 0.1 * rx,
        },
      );
      solid(
        trim,
        sheet(
          (u, v) => {
            const a = u * Math.PI * 2;
            const long = 1 + 0.62 * Math.max(0, -Math.cos(a)) ** 3;
            const r = 1.04 + 0.16 * v;
            return p(
              -Math.sin(a) * r,
              0.36 + 0.3 * v - 0.12 * Math.max(0, -Math.cos(a)) ** 2 * v,
              -Math.cos(a) * -1 * r * (Math.cos(a) < 0 ? long * 0.5 + 0.5 : 1) * -1,
            );
          },
          fine ? 32 : 16,
          2,
          0.014 * T,
        ),
      );
      feather(solids, p(0.98, 0.66, -0.1), p(1.24, 1.5, -1.2), 0.17 * rx, '#e8e2d2');
      break;
    case 'tricorn':
      add(
        {
          ...main,
          ...H,
          kind: 'ball',
          at: p(0, 0.52, -0.02),
          r: [rx * 1.05, ry * 0.72, rz * 1.05],
          blend: 0,
        },
        {
          ...main,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0, -0.66, 0),
          size: [rx * 4, ry * 2, rz * 4],
          round: 0.01,
          blend: 0.01,
        },
      );
      brim(
        0.38,
        0.94,
        0.72,
        (a) => 0.62 * Math.max(0, 0.42 + 0.72 * Math.cos((a - Math.PI) * 3 + Math.PI)),
        main,
      );
      solid(trim, closed(rim(0.42, 0.13), 0.05 * rx));
      feather(solids, p(-0.92, 0.6, 0.2), p(-1.5, 1.5, -0.7), 0.17 * rx, '#f2eee2');
      break;
    case 'straw':
      solid(
        { color: o.hatColor, rough: 0.9, tex: 'wood' },
        sheet(
          (u, v) => {
            const a = u * Math.PI * 2;
            const r = 0.04 + 1.9 * v;
            return p(-Math.sin(a) * r, 1.42 - 1.02 * v ** 0.86, -Math.cos(a) * r);
          },
          fine ? 40 : 20,
          fine ? 9 : 5,
          0.016 * T,
        ),
      );
      solid(trim, closed(rim(0.62, 0.42), 0.04 * rx));
      break;
    case 'turban':
      add(
        {
          ...main,
          ...H,
          kind: 'ball',
          at: p(0, 0.6, -0.08),
          r: [rx * 1.22, ry * 0.72, rz * 1.22],
          blend: 0,
        },
        {
          ...main,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0, -0.78, 0.2),
          size: [rx * 4, ry * 2.1, rz * 4],
          rot: [0.12, 0, 0],
          round: 0.01,
          blend: 0.02 * rx,
        },
      );
      for (let i = 0; i < (fine ? 6 : 4); i++) {
        const t = i / (fine ? 5 : 3);
        const a = -0.6 + 1.2 * t;
        solid(
          main,
          place(
            hoop(1.12 * rx, 0.16 * rx, 24, 6),
            p(0, 0.6, -0.08),
            [0.35 * Math.cos(t * 3.1), 0, a],
            [1, 1, rz / rx],
          ),
        );
      }
      solid(
        { color: look.gear.magic, rough: 0.06, glow: 0.3 },
        place(gem(0.15 * rx, 0.2 * rx, 6, 0.45), p(0, 0.78, 1.18), [Math.PI / 2 - 0.2, 0, 0]),
      );
      feather(solids, p(0, 0.86, 1.14), p(0.1, 1.9, 0.86), 0.15 * rx, '#f2eee2');
      break;
    case 'laurel': {
      const n = fine ? 13 : 8;
      for (const m of [1, -1]) {
        for (let i = 0; i < n; i++) {
          const a = 0.16 + (i / n) * 2.5;
          const q = p(m * Math.sin(a) * 1.02, 0.5, Math.cos(a) * 1.02);
          const e = p(
            m * Math.sin(a - 0.34) * 1.2,
            0.5 + (i % 2 ? 0.26 : -0.02),
            Math.cos(a - 0.34) * 1.2,
          );
          solid(
            { color: i % 2 ? '#d9b445' : '#e6c768', metal: 0.8, rough: 0.35 },
            sweep([q, mix3(q, e, 0.55), e], [0.02 * rx, 0.09 * rx, 0.01 * rx], {
              sides: 6,
              steps: 2,
              flat: 0.3,
              up: [q[0], 0, q[2]],
            }),
          );
        }
      }
      break;
    }
    case 'goggles':
      solid(lea, closed(rim(0.42, 0.09), 0.075 * rx));
      for (const m of [1, -1]) {
        const c = p(m * 0.36, 0.5, 0.98);
        solid(
          steel('#c9a227'),
          place(hoop(0.27 * rx, 0.07 * rx, 20, 8), c, [Math.PI / 2 - 0.36, 0, 0]),
        );
        solid(
          { color: look.gear.magic, rough: 0.05, glow: 0.22 },
          place(orb([0.25 * rx, 0.08 * rx, 0.25 * rx], 6, 14), c, [Math.PI / 2 - 0.36, 0, 0]),
        );
      }
      break;
    case 'helm':
    case 'winged-helm':
    case 'horned-helm':
      add(
        {
          ...metal,
          ...H,
          kind: 'ball',
          at: p(0, 0.08, -0.04),
          r: [rx * 1.17, ry * 1.17, rz * 1.17],
          blend: 0,
        },
        {
          ...metal,
          ...H,
          kind: 'cone',
          a: p(0, -0.62, -0.12),
          b: p(0, 0.1, -0.06),
          ra: rx * 1.1,
          rb: rx * 1.17,
          scale: [1, 1, rz / rx],
          round: 0.02 * rx,
          blend: 0.05 * rx,
        },
        // The open face, with a bar over the nose.
        {
          ...metal,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0, -0.52, 1.0),
          size: [rx * 1.5, ry * 1.62, rz * 1.7],
          round: 0.22 * rx,
          blend: 0.015 * rx,
        },
        {
          ...metal,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0, -1.36, 0),
          size: [rx * 4, ry * 1.3, rz * 4],
          round: 0.01,
          blend: 0.01,
        },
        {
          ...steel('#c9a227'),
          ...H,
          op: 'paint',
          kind: 'box',
          at: p(0, -0.52, 1.0),
          size: [rx * 1.68, ry * 1.82, rz * 2.4],
          round: 0.26 * rx,
          blend: 0.006 * rx,
        },
      );
      solid(
        metal,
        place(block([0.17 * rx, 0.86 * ry, 0.07 * rx], 0.015 * rx), p(0, -0.02, 1.12), [0.1, 0, 0]),
      );
      solid(
        steel('#c9a227'),
        sweep(
          [p(0, 0.3, 1.14), p(0, 0.9, 0.86), p(0, 1.26, -0.05), p(0, 0.86, -0.94), p(0, 0.0, -1.2)],
          [0.03 * rx, 0.05 * rx, 0.06 * rx, 0.05 * rx, 0.03 * rx],
          { sides: 6, steps: 4 },
        ),
      );
      if (kind === 'winged-helm') {
        for (const m of [1, -1])
          for (let i = 0; i < 4; i++)
            feather(
              solids,
              p(m * 1.16, 0.1 + i * 0.13, -0.1),
              p(m * (1.62 + i * 0.1), 0.9 + i * 0.36, -0.9 - i * 0.1),
              0.15 * rx,
              '#f5f1e6',
            );
      }
      if (kind === 'horned-helm') {
        for (const m of [1, -1])
          solid(
            { color: '#e6dcc4', rough: 0.4 },
            sweep(
              [
                p(m * 1.0, 0.42, -0.04),
                p(m * 1.66, 0.62, 0),
                p(m * 2.0, 1.2, 0.1),
                p(m * 1.86, 1.78, 0.2),
              ],
              [0.24 * rx, 0.21 * rx, 0.13 * rx, 0.015 * rx],
              { sides: 8, steps: 5, ridges: [0.06, 10] },
            ),
          );
      }
      break;
    case 'great-helm':
      out.hidesFace = true;
      add(
        {
          ...metal,
          ...H,
          kind: 'cone',
          a: p(0, -1.02, 0.06),
          b: p(0, 0.92, -0.02),
          ra: rx * 1.18,
          rb: rx * 1.06,
          scale: [1, 1, (rz / rx) * 1.04],
          round: 0.13 * rx,
          blend: 0,
        },
        {
          ...metal,
          ...H,
          kind: 'ball',
          at: p(0, 0.72, -0.02),
          r: [rx * 1.06, ry * 0.5, rz * 1.06],
          blend: 0.08 * rx,
        },
        {
          ...metal,
          ...H,
          kind: 'limb',
          a: p(0, -0.95, 1.12),
          b: p(0, 0.6, 1.06),
          ra: 0.1 * rx,
          rb: 0.08 * rx,
          blend: 0.14 * rx,
        },
        {
          color: '#0b0c10',
          rough: 1,
          ...H,
          op: 'cut',
          kind: 'box',
          at: p(0.5, 0.1, 1.1),
          size: [rx * 0.66, ry * 0.12, rz * 0.7],
          round: 0.02 * rx,
          blend: 0.01 * rx,
          mirror: true,
        },
        {
          ...steel('#c9a227'),
          ...H,
          op: 'paint',
          kind: 'limb',
          a: p(0, -1, 1.2),
          b: p(0, 0.8, 1.16),
          ra: 0.1 * rx,
          rb: 0.1 * rx,
          blend: 0.004 * rx,
        },
        {
          ...steel('#c9a227'),
          ...H,
          op: 'paint',
          kind: 'box',
          at: p(0, 0.3, 0.9),
          size: [rx * 2.6, ry * 0.12, rz * 1.4],
          round: 0.01 * rx,
          blend: 0.004 * rx,
        },
      );
      if (fine)
        for (const m of [1, -1])
          for (let i = 0; i < 6; i++)
            solid(
              { color: '#0b0c10', rough: 1 },
              place(
                orb(0.035 * rx, 4, 6),
                p(
                  m * (0.34 + (i % 2) * 0.2),
                  -0.34 - Math.floor(i / 2) * 0.2,
                  1.1 - (i % 2) * 0.06,
                ),
              ),
            );
      break;
  }
  return out;
}

function feather(solids: Solid[], a: V3, b: V3, w: number, color: string) {
  const m: V3 = [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2 + Math.abs(b[2] - a[2]) * 0.22,
    (a[2] + b[2]) / 2,
  ];
  solids.push({
    color,
    rough: 0.7,
    tex: 'feathers',
    bone: 'head',
    geo: sweep([a, m, b], [w * 0.3, w, w * 0.1], { sides: 6, steps: 5, flat: 0.2, up: [1, 0, 0] }),
  });
}
