import { seeded } from '@/core/random';
import type { SculptData, V3 } from '../../sculpt';
import { linearRgb } from '../../sculpt/field';
import { isBeast } from '../beast';
import type { Frame } from '../frame';
import { coversHair } from '../outfit';
import type { BeardStyle, BrowShape, HeadShape, HairStyle, HumanoidLook } from '../types';

/**
 * Hair as strands, the way films do it: a few hundred guide hairs grow out of the scalp along a direction map, push
 * themselves out of the head, the clothes and the hat, and give in to gravity. Thousands of strands then follow the
 * guides on the graphics card, gathered into clumps (see `strandMaterial.ts`).
 *
 * Places on the head are given on the neutral body in decimetres (`canon`): eyes at y 7.3, hairline at 7.9, crown at 8.5.
 * Runs in the worker.
 */
export interface Strands {
  /** Points per guide. */
  points: number;
  guides: number;
  /** For every guide `points` texels of x, y, z (rest pose, board units) and how much the body holds it, then two of settings. */
  guide: Float32Array;
  strands: number;
  /** Where each strand starts. */
  root: Float32Array;
  /** Two guides and how much of the second. */
  follow: Float32Array;
  /** Colour, linear, as square roots. The fourth is the thickness, 255 is the thickest. */
  tint: Uint8Array;
  /** How the root moves when the eyes shut. Only for lashes. */
  blink: Float32Array;
  /** Where hair is tied together. */
  ties: { at: V3; along: V3; r: number }[];
  /** Decimetre of the neutral body in board units. */
  unit: number;
  /** How much of the scalp shows the colour of the hair. */
  scalp: number;
}

/** Styles that are made of real hair. The rest (flames, leaves, crystals) is sculpted. */
const REAL: ReadonlySet<HairStyle> = new Set<HairStyle>([
  'bald', 'short', 'messy', 'swept', 'curly', 'afro', 'bob', 'long', 'wavy', 'ponytail', 'topknot', 'bun', 'braids', 'braid', 'twintails',
  'mohawk', 'undercut', 'dreads', 'spiky', 'tonsure', 'mane', 'crest',
]);
const BALD_HEADS = new Set<HeadShape>(['mushroom', 'skull', 'machine']);
export const isStrandy = (look: HumanoidLook) => !BALD_HEADS.has(look.head.shape) && REAL.has(look.hair.style);

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sat = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, v: number) => {
  const t = sat((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
type P = [number, number, number];
const len = (a: P) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: P): P => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const sub = (a: V3, b: V3): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: V3, b: V3, k: number): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flat = (a: V3, n: V3): P => along(a, n, -dot(a, n));

/** The finished figure as something to bump into: the closest corner and its normal decide what is inside. */
class Surface {
  private readonly cells = new Map<number, number[]>();
  constructor(
    private readonly data: SculptData,
    private readonly size: number,
    from: number,
    /** Corners that hair does not notice, such as animal ears, which poke out between it. */
    skip?: Uint8Array,
  ) {
    const { position } = data;
    for (let i = 0; i < position.length; i += 3) {
      if (position[i + 1]! < from || skip?.[i / 3]) continue;
      const key = this.key(Math.floor(position[i]! / size), Math.floor(position[i + 1]! / size), Math.floor(position[i + 2]! / size));
      const cell = this.cells.get(key);
      if (cell) cell.push(i);
      else this.cells.set(key, [i]);
    }
  }
  private key(x: number, y: number, z: number) {
    return ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  }
  /** Distance to the surface (negative inside) and the direction away from it, or nothing when it is far away. */
  at(p: V3): { d: number; n: P } | undefined {
    const { position, normal } = this.data;
    const [x, y, z] = [Math.floor(p[0] / this.size), Math.floor(p[1] / this.size), Math.floor(p[2] / this.size)];
    let best = (this.size * 1.5) ** 2;
    let found = -1;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (let k = z - 1; k <= z + 1; k++)
          for (const o of this.cells.get(this.key(i, j, k)) ?? []) {
            const d = (position[o]! - p[0]) ** 2 + (position[o + 1]! - p[1]) ** 2 + (position[o + 2]! - p[2]) ** 2;
            if (d < best) {
              best = d;
              found = o;
            }
          }
    if (found < 0) return undefined;
    const n: P = [normal[found]!, normal[found + 1]!, normal[found + 2]!];
    return { d: (p[0] - position[found]!) * n[0] + (p[1] - position[found + 1]!) * n[1] + (p[2] - position[found + 2]!) * n[2], n };
  }
}

/** Same line as `scalpMask` in the skin shader. */
function scalp(c: V3): number {
  const x = Math.abs(c[0]);
  let line = 7.93 - 0.26 * smooth(0.34, 0.62, x) - 1.0 * smooth(1.02, 0.72, c[2]) * smooth(0.5, 0.66, x);
  line = mix(line, 6.72, smooth(0.42, 0.16, c[2]));
  const ear = smooth(0.2, 0.3, Math.hypot((c[1] - 7.12) * 0.75, c[2] - 0.5));
  return c[1] < 6.3 ? 0 : smooth(-0.03, 0.09, c[1] - line) * (x > 0.6 ? ear : 1);
}
/** Same line as `beardMask` in the skin shader. */
function beardArea(c: V3): number {
  const x = Math.abs(c[0]);
  const cheek = 6.86 - 0.12 * smooth(0.5, 0.25, x) + 0.3 * smooth(0.55, 0.72, x);
  const lips = smooth(1, 1.35, Math.hypot(x / 0.25, (c[1] - 6.6) / 0.11));
  const lip = x < 0.34 ? smooth(6.68, 6.72, c[1]) * smooth(6.86 - x * 0.2, 6.81 - x * 0.2, c[1]) * smooth(1.2, 1.3, c[2]) : 0;
  return Math.max(lip, smooth(0.04, -0.06, c[1] - cheek)) * smooth(6.02, 6.2, c[1]) * lips * smooth(0.55, 0.75, c[2] + (x > 0.55 ? 0.2 : 0));
}

/** How hair grows from one place. Lengths in decimetres of the neutral body. */
interface Comb {
  length: number;
  /** Where it is combed to, before it hangs. */
  flow: P;
  /** 0 lies flat, 1 stands up. */
  lift: number;
  /** How fast it gives in to gravity. */
  fall: number;
  /** How far the comb reaches along the hair. */
  hold: number;
  /** Distance to the head that it keeps. */
  gap: number;
  /** How strongly it is drawn back to the head where it flies off. */
  cling?: number;
  clump: number;
  /** Where along the hair the clump closes. */
  clumpAt: number;
  curl: number;
  turns: number;
  frizz: number;
  thick: number;
  /** Twisted into a round rope instead of a flat lock. */
  rope?: boolean;
  /** Collected here first. */
  knot?: Knot;
}
interface Knot {
  at: P;
  /** The way out of the knot. */
  out: P;
  kind: 'tail' | 'bun' | 'braid';
  r: number;
  length: number;
}

const WHORL: P = [0.12, 8.42, -0.05];

function comb(style: HairStyle, c: V3, rnd: () => number, knots: Knot[], hat: boolean): Comb | undefined {
  const x = c[0];
  const ax = Math.abs(x);
  const top = smooth(7.55, 8.05, c[1]);
  const front = smooth(0.75, 1.25, c[2]) * top;
  const nape = smooth(7.2, 6.75, c[1]);
  const j = (k: number) => (rnd() - 0.5) * 2 * k;
  /** Hair lies flat right at the whorl, or it would stand up like a brush. */
  const crown = smooth(0.05, 0.5, len(sub(c, WHORL)));
  // Hair grows away from the whorl at the back of the crown.
  const natural = unit(sub(c, WHORL));
  const o: Comb = { length: 0.5, flow: natural, lift: 0.4, fall: 0.8, hold: 0.7, gap: 0.03, clump: 0.62, clumpAt: 0.85, curl: 0, turns: 0, frizz: 0.012, thick: 1 };
  const cropped = (l: number) => mix(l, 0.09, nape);
  /** Down over the ears, away from a parting. */
  const parted = (at: number): P => [(x > at ? 1 : -1) * mix(0.12, 1, top), mix(-1, -0.25, top), mix(-0.35, 0.1, front)];
  switch (style) {
    case 'short':
      o.length = mix(cropped(0.2), 0.56, top) * (0.85 + rnd() * 0.3);
      o.flow = unit([natural[0] + 0.9 * front, natural[1] + 0.15 * front, natural[2] * (1 - 0.6 * front)]);
      o.lift = mix(0.25, 0.7, top * crown);
      o.gap = mix(0.015, 0.1, top);
      break;
    case 'messy':
      o.length = mix(cropped(0.5), 0.85, top) * (0.75 + rnd() * 0.5);
      o.flow = unit([natural[0] + j(0.7) + 0.8 * front, natural[1] + j(0.3) + 0.3 * front, natural[2] * (1 - 0.7 * front) + j(0.7)]);
      o.lift = mix(0.5, 0.95, top);
      o.gap = mix(0.04, 0.17, top);
      o.clump = 0.78;
      o.curl = 0.035;
      o.turns = 0.8;
      o.frizz = 0.03;
      break;
    case 'spiky':
      o.length = mix(cropped(0.28), 0.74, top) * (0.85 + rnd() * 0.3);
      o.flow = unit([natural[0] * 0.5 + j(0.3), 0.7, natural[2] * 0.4 + 0.25 * front]);
      o.lift = 1.5;
      o.fall = 0.1;
      o.gap = 0.05;
      o.clump = 0.96;
      o.clumpAt = 1;
      break;
    case 'swept':
    case 'undercut': {
      const long = style === 'undercut' ? smooth(7.86, 7.96, c[1]) : smooth(7.45, 7.9, c[1]);
      o.length = mix(style === 'undercut' ? 0.03 : cropped(0.4), 1.15, long) * (0.88 + rnd() * 0.24);
      o.flow = long > 0.4 ? unit([-0.35, -0.05, -1]) : natural;
      o.lift = mix(0.2, 0.14 + (style === 'undercut' ? 0.45 : 0.6) * front, long);
      o.fall = 0.95;
      o.hold = 0.45;
      o.cling = 0.6 * (1 - 0.6 * front);
      o.gap = mix(0.02, 0.09 + 0.16 * front, long);
      o.clump = 0.7;
      break;
    }
    case 'curly':
      o.length = mix(cropped(0.7), 1.1, top) * (0.8 + rnd() * 0.4) * (1 - 0.25 * front);
      o.flow = unit([natural[0] + j(0.4) + 0.5 * front, natural[1] + 0.2 + 0.3 * front, natural[2] * (1 - 0.6 * front) + j(0.4)]);
      o.lift = 1.1;
      o.fall = 0.65;
      o.gap = mix(0.1, 0.26, top);
      o.clump = 0.86;
      o.clumpAt = 0.4;
      o.curl = 0.085;
      o.turns = 2.6;
      o.frizz = 0.03;
      break;
    case 'afro':
      o.length = mix(cropped(0.75), 1.05, top) * (0.94 + rnd() * 0.12);
      o.flow = unit([c[0], c[1] - 7.5, c[2] - 0.45]);
      o.lift = 2.4;
      o.fall = 0;
      o.clump = 0.45;
      o.curl = 0.05;
      o.turns = 5;
      o.frizz = 0.06;
      break;
    case 'dreads':
      o.length = 3.6 + rnd() * 0.7;
      o.flow = unit([natural[0], natural[1], natural[2] - 1.1 * front]);
      o.lift = 0.7;
      o.fall = 0.8;
      o.hold = 0.8;
      o.gap = 0.1 + 0.12 * top;
      o.clump = 0.97;
      o.clumpAt = 0.09;
      o.curl = 0.075;
      o.turns = 0.8;
      o.frizz = 0.012;
      o.rope = true;
      break;
    case 'bob':
    case 'long':
    case 'wavy':
    case 'mane': {
      const wave = style === 'wavy' || style === 'mane';
      // Measured from the root to where the hair ends.
      const end = style === 'bob' ? 6.25 : style === 'long' ? 3.9 : style === 'wavy' ? 4.25 : 4.5;
      o.length = (c[1] - end) * 1.02 + 0.45 * top + j(style === 'bob' ? 0.04 : 0.28);
      o.flow = unit(parted(0.28));
      o.lift = mix(0.15, 0.5, top);
      o.fall = 1.5;
      o.hold = 0.6;
      o.gap = mix(0.03, 0.12, top) + (wave ? 0.05 : 0) + (style === 'mane' ? 0.12 : 0);
      o.clump = wave ? 0.76 : 0.6;
      o.clumpAt = wave ? 0.7 : 1;
      o.curl = wave ? 0.11 : 0;
      o.turns = style === 'mane' ? 0.75 : 0.55;
      o.frizz = wave ? 0.03 : 0.016;
      break;
    }
    case 'ponytail':
    case 'topknot':
    case 'bun':
    case 'braid':
    case 'twintails':
    case 'braids': {
      const knot = knots.length > 1 ? knots[x >= 0 ? 0 : 1]! : knots[0]!;
      o.knot = knot;
      o.length = knot.length * (0.86 + rnd() * 0.14);
      o.flow = unit(sub(knot.at, c));
      o.lift = 0.25;
      o.gap = 0.05;
      o.fall = 0.5;
      o.clump = 0.8;
      o.clumpAt = 0.35;
      o.frizz = 0.012;
      break;
    }
    case 'mohawk':
    case 'crest': {
      const strip = smooth(0.24, 0.17, ax) * (c[1] > 7.05 ? 1 : 0);
      if (strip < 0.5 && style === 'crest') return undefined;
      o.length = strip > 0.5 ? 0.7 + 0.45 * smooth(-0.5, 0.6, c[2]) * smooth(7.2, 8.2, c[1]) + j(0.06) : 0.03;
      o.flow = strip > 0.5 ? unit([x * 0.3, 1, c[2] - 0.75]) : natural;
      o.lift = strip > 0.5 ? 2.6 : 0.2;
      o.fall = 0.06;
      o.clump = 0.85;
      o.clumpAt = 1;
      break;
    }
    case 'tonsure':
      if (c[1] > 7.86 + 0.05 * Math.sin(x * 9) || (c[2] > 0.85 && ax < 0.6)) return undefined;
      o.length = cropped(0.45);
      o.lift = 0.4;
      o.gap = 0.04;
      break;
    default:
      return undefined;
  }
  if (hat) {
    o.gap = Math.min(o.gap, 0.05);
    if (o.lift > 1) o.lift = 0.6;
  }
  return o;
}

function beardComb(kind: BeardStyle, c: V3, rnd: () => number): Comb | undefined {
  const ax = Math.abs(c[0]);
  const side = Math.sign(c[0] || 1);
  const lip = c[1] > 6.62 && ax < 0.34;
  const chin = smooth(0.34, 0.16, ax);
  const j = (k: number) => (rnd() - 0.5) * 2 * k;
  const o: Comb = { length: 0.2, flow: unit([side * 0.15, -1, 0.1]), lift: 0.35, fall: 0.8, hold: 0.5, gap: 0.02, clump: 0.35, clumpAt: 1, curl: 0.008, turns: 0.9, frizz: 0.02, thick: 0.95 };
  if (kind === 'stubble') return { ...o, length: 0.035, clump: 0, frizz: 0.002, curl: 0 };
  if (lip) {
    if (kind === 'none') return undefined;
    const big = kind === 'moustache' || kind === 'mutton' || kind === 'wizard' || kind === 'long';
    return { ...o, length: (big ? 0.52 : 0.34) - ax * 0.4, flow: unit([side * 1.1, kind === 'moustache' ? -0.22 : -0.55, 0.1]), lift: 0.3, fall: kind === 'moustache' ? 0 : 0.5, gap: 0.03, hold: 0.9, clump: 0.8 };
  }
  switch (kind) {
    case 'goatee':
      return ax < 0.3 && c[2] > 1.05 ? { ...o, length: 0.3 + 0.55 * chin } : undefined;
    case 'mutton':
      return ax > 0.42 ? { ...o, length: 0.5, flow: unit([side * 0.5, -1, 0.35]), lift: 0.7, gap: 0.08 } : undefined;
    case 'short':
      return { ...o, length: 0.16 + 0.14 * chin };
    case 'full':
      return { ...o, length: mix(0.32, 0.95, chin) + j(0.08), gap: 0.05 };
    case 'long':
      return { ...o, length: mix(0.4, 2.0, chin) + j(0.15), flow: unit([-c[0] * 0.5, -1, 0.2]), gap: 0.07, curl: 0.03 };
    case 'wizard':
      return { ...o, length: mix(0.35, 3.3, chin ** 1.5) + j(0.2), flow: unit([-c[0] * 0.6, -1, 0.15]), gap: 0.07, curl: 0.035, turns: 0.8 };
    case 'forked':
      return { ...o, length: mix(0.35, 1.3, chin), flow: unit([side * 0.14, -1, 0.15]), gap: 0.05, fall: 0.5, clump: 0.8 };
    case 'braided':
      return chin > 0.2
        ? { ...o, length: 1.9, gap: 0.05, clump: 0.85, clumpAt: 0.3, knot: { at: [side * 0.13, 5.98, 1.42], out: [side * 0.1, -1, 0.2], kind: 'braid', r: 0.095, length: 1.5 } }
        : { ...o, length: 0.35 };
    default:
      return undefined;
  }
}

/** The path of a plait: three strands that pass over and under each other. */
const plait = (strand: number, s: number, r: number): [across: number, over: number] => {
  const a = s * 2.6 / Math.max(0.05, r) * 0.42 + (strand * 2 * Math.PI) / 3;
  return [Math.sin(a) * r, Math.sin(2 * a) * r * 0.42];
};

/** The middle line of a brow and its height, in decimetres, `t` from the nose outwards. */
export function browAt(kind: Exclude<BrowShape, 'none'>, t: number): { x: number; y: number; w: number } {
  const tall = { soft: 0.05, straight: 0.05, arched: 0.045, thick: 0.08, angry: 0.06, thin: 0.026 }[kind];
  const bow = { soft: 0.05, straight: 0.01, arched: 0.1, thick: 0.045, angry: 0.03, thin: 0.08 }[kind];
  const slope = { soft: 0, straight: 0, arched: 0.02, thick: 0, angry: 0.09, thin: 0.02 }[kind];
  return {
    x: 0.1 + 0.45 * t,
    y: 7.43 + bow * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.02)) + slope * (t - 0.4) - 0.03 * smooth(0.8, 1, t),
    w: tall * (0.5 + 0.7 * smooth(0, 0.25, t)) * (1 - 0.75 * smooth(0.45, 1, t)),
  };
}

/** Down to where a hat holds the hair, as a height on the neutral head. */
const hatLine = (hat: HumanoidLook['outfit']['hat']) =>
  hat === 'hood' ? 6 : hat === 'helm' || hat === 'winged-helm' || hat === 'horned-helm' || hat === 'great-helm' ? 6.95 : 7.86;

/** Neutral places for a sculpted head, and which corners belong to its skin rather than to horns, eyes or a hat. */
function skullMap(look: HumanoidLook, f: Frame, data: SculptData): { canon: Float32Array; onHead: Uint8Array; onEar: Uint8Array } {
  const { position, color, skinIndex, skinWeight, bones, surf } = data;
  const count = position.length / 3;
  const canon = new Float32Array(count * 3);
  const onHead = new Uint8Array(count);
  const onEar = new Uint8Array(count);
  const head = bones.findIndex((b) => b.name === 'head');
  const colors = [look.skin.color, look.skin.second].map((c) => linearRgb(c).map(Math.sqrt));
  for (let i = 0; i < count; i++) {
    for (const k of [0, 1, 2] as const) canon[i * 3 + k] = [0, 7.42, 0.45][k]! + ((position[i * 3 + k]! - f.skull[k]) / f.skullR[k]) * [0.77, 1.07, 1.05][k]!;
    let share = 0;
    for (let k = 0; k < 4; k++) if (skinIndex[i * 4 + k] === head) share += skinWeight[i * 4 + k]!;
    const near = colors.some((c) => Math.hypot(...c.map((v, k) => v - color[i * 4 + k]! / 255)) < 0.16);
    // Hair does not grow on the ears that stand out of the skull.
    const q = [0, 1, 2].map((k) => (position[i * 3 + k]! - f.skull[k]!) / f.skullR[k]!) as P;
    const ear = look.head.ears !== 'none' && q[2] < 0.45 && q[1] > -0.1 && len(q) > (Math.abs(q[0]) > 0.35 ? 1.12 : 1.3);
    onEar[i] = ear && share > 0.4 ? 1 : 0;
    onHead[i] = !ear && share > 0.4 && near && surf[i * 4 + 2]! < 90 ? 1 : 0;
  }
  // Nor right beside them, where it would be pushed up along the ear.
  const ears: number[] = [];
  for (let i = 0; i < count; i++) if (onEar[i]) ears.push(i);
  const some = ears.filter((_, n) => n % Math.ceil(ears.length / 120) === 0);
  const room = (0.34 * f.skullR[0]) ** 2;
  if (some.length)
    for (let i = 0; i < count; i++)
      if (onHead[i] && some.some((e) => (position[e * 3]! - position[i * 3]!) ** 2 + (position[e * 3 + 1]! - position[i * 3 + 1]!) ** 2 + (position[e * 3 + 2]! - position[i * 3 + 2]!) ** 2 < room)) onHead[i] = 0;
  return { canon, onHead, onEar };
}

export function growStrands(look: HumanoidLook, f: Frame, data: SculptData, fine: boolean): Strands | undefined {
  const { surf, position, normal, index } = data;
  const S = f.headH / 2.33;
  const human = look.head.shape === 'human' && data.canon !== undefined;
  // A sculpted head has no neutral body behind it, so places on it are measured from the middle of its skull.
  const { canon, onHead, onEar } = human ? { canon: data.canon!, onHead: undefined, onEar: undefined } : skullMap(look, f, data);
  const blink = data.blink ?? new Float32Array(position.length);
  const rnd = seeded(look.seed + 71);
  const SKIN = 15;
  const points = fine ? 16 : 8;

  // Which way the neutral head became this one: a scale and a shift per axis, plus what is left at the closest corners.
  const face: number[] = [];
  const isSkin = (i: number) => (onHead ? onHead[i] === 1 : surf[i * 4 + 3] === SKIN) && canon[i * 3 + 1]! > 6;
  for (let i = 0; i < canon.length / 3; i++) if (isSkin(i)) face.push(i);
  if (face.length < 60) return undefined;
  const scale: P = [1, 1, 1];
  const shift: P = [0, 0, 0];
  for (const k of [0, 1, 2] as const) {
    let [a, b, ab, bb] = [0, 0, 0, 0];
    for (const i of face) {
      const from = canon[i * 3 + k]!;
      const to = position[i * 3 + k]!;
      a += from;
      b += to;
      ab += from * to;
      bb += from * from;
    }
    const n = face.length;
    const spread = bb - (a * a) / n;
    scale[k] = spread > 1 ? (ab - (a * b) / n) / spread : S;
    // A hood or helmet leaves only a part of the head, too little to measure.
    if (!(scale[k] > S * 0.6 && scale[k] < S * 1.7)) scale[k] = S;
    shift[k] = (b - scale[k] * a) / n;
  }
  const toCanon = (p: V3): P => [(p[0] - shift[0]) / scale[0], (p[1] - shift[1]) / scale[1], (p[2] - shift[2]) / scale[2]];
  const plain = (c: V3): P => [c[0] * scale[0] + shift[0], c[1] * scale[1] + shift[1], c[2] * scale[2] + shift[2]];
  const nearest = (c: V3) => {
    let best = Infinity;
    let at = face[0]!;
    for (const i of face) {
      const d = (canon[i * 3]! - c[0]) ** 2 + (canon[i * 3 + 1]! - c[1]) ** 2 + (canon[i * 3 + 2]! - c[2]) ** 2;
      if (d < best) {
        best = d;
        at = i;
      }
    }
    return at;
  };
  const three = (list: ArrayLike<number>, i: number): P => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!];
  /** From the neutral head to this one, with the shape of the closest skin. */
  const place = (c: V3): P => {
    const i = nearest(c);
    const rest = sub(three(position, i), plain(three(canon, i)));
    const far = len(sub(c, three(canon, i)));
    return along(plain(c), rest, sat(1.4 - far * 1.4));
  };

  const hat = coversHair(look.outfit.hat);
  // Hair goes under a hat, so it must not feel it. Where the hat sits it stays pressed to the head.
  const skip = new Uint8Array(canon.length / 3);
  const headBone = data.bones.findIndex((b) => b.name === 'head');
  for (let i = 0; i < skip.length; i++) {
    if (onEar?.[i]) skip[i] = 1;
    else if (hat && !(onHead ? onHead[i] === 1 : surf[i * 4 + 3] === SKIN)) {
      let share = 0;
      for (let k = 0; k < 4; k++) if (data.skinIndex[i * 4 + k] === headBone) share += data.skinWeight[i * 4 + k]!;
      if (share > 0.4) skip[i] = 1;
    }
  }
  const surface = new Surface(data, 0.3 * S, f.neckY - 6 * S, skip);
  const animal = isBeast(look.head.shape);
  const brim = hat ? hatLine(look.outfit.hat) : Infinity;

  // ------------------------------------------------------------------ Roots, spread evenly over the skin
  interface Root {
    p: P;
    c: P;
    n: P;
  }
  const tri: number[] = [];
  const area: number[] = [];
  let total = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, d] = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (!isSkin(a) || !isSkin(b) || !isSkin(d)) continue;
    const size = len(cross(sub(three(position, b), three(position, a)), sub(three(position, d), three(position, a))));
    tri.push(i);
    area.push((total += size));
  }
  if (!tri.length) return undefined;
  const pick = (): Root => {
    const at = rnd() * total;
    let lo = 0;
    let hi = area.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (area[m]! < at) lo = m + 1;
      else hi = m;
    }
    const i = tri[lo]!;
    let u = rnd();
    let v = rnd();
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const w = 1 - u - v;
    const blend = (list: ArrayLike<number>): P => {
      const [a, b, d] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
      return [0, 1, 2].map((k) => list[a + k]! * w + list[b + k]! * u + list[d + k]! * v) as P;
    };
    return { p: blend(position), c: blend(canon), n: unit(blend(normal)) };
  };
  const gather = (count: number, mask: (c: P) => number): Root[] => {
    const out: Root[] = [];
    for (let tries = 0; out.length < count && tries < count * 40; tries++) {
      const root = pick();
      if (rnd() < mask(root.c)) out.push(root);
    }
    return out;
  };
  /** A few of many, as far apart as possible. */
  const spread = (from: Root[], count: number): Root[] => {
    const out: Root[] = [];
    if (!from.length) return out;
    const far = new Float32Array(from.length).fill(Infinity);
    let next = 0;
    while (out.length < Math.min(count, from.length)) {
      const chosen = from[next]!;
      out.push(chosen);
      let best = -1;
      for (let i = 0; i < from.length; i++) {
        const d = (from[i]!.c[0] - chosen.c[0]) ** 2 + (from[i]!.c[1] - chosen.c[1]) ** 2 + (from[i]!.c[2] - chosen.c[2]) ** 2;
        if (d < far[i]!) far[i] = d;
        if (far[i]! > best) {
          best = far[i]!;
          next = i;
        }
      }
    }
    return out;
  };

  // ------------------------------------------------------------------ Guides
  const guide: number[] = [];
  const starts: Root[] = [];
  const ties: Strands['ties'] = [];

  const grow = (root: Root, o: Comb): P[] => {
    const h = 0.12 * S;
    const path: P[] = [root.p];
    let p = root.p;
    const under = root.c[1] > brim;
    let d = unit(along(flat(o.flow, root.n), root.n, under ? 0.05 : o.lift));
    const whole = (look.outfit.hat === 'hood' ? Math.min(0.75, o.length) : o.length) * S;
    let gone = 0;
    const settle = (q: P, room: number): P => {
      const hit = surface.at(q);
      if (hit && toCanon(q)[1] > brim) return along(q, hit.n, Math.min(room, 0.025 * S) - hit.d);
      if (hit && hit.d < room) return along(q, hit.n, room - hit.d);
      return q;
    };
    if (o.knot) {
      const { knot } = o;
      const at = place(knot.at);
      const way = Math.max(4, Math.ceil(len(sub(at, p)) / h));
      // Combed tight over the head to the knot.
      const inner: P = [(rnd() - 0.5) * knot.r, (rnd() - 0.5) * knot.r, (rnd() - 0.5) * knot.r];
      for (let i = 1; i <= way * 1.6; i++) {
        const to = sub(along(at, inner, S * 0.7), p);
        const left = len(to);
        if (left < h) break;
        const hit = surface.at(p);
        const go = hit && hit.d < 0.3 * S ? unit(flat(to, hit.n)) : unit(to);
        p = settle(along(p, unit(along(go, unit(to), 0.35)), Math.min(h, left)), (0.035 + 0.05 * Math.min(1, i / way)) * S);
        path.push(p);
      }
      const out = unit(knot.out);
      const right = unit(cross(out, Math.abs(out[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
      const upright = cross(right, out);
      if (knot.kind === 'bun') {
        // Wound around itself.
        const spin = rnd() * 6.283;
        const tilt = (rnd() - 0.5) * 1.5;
        const middle = along(at, out, knot.r * S * 0.8);
        const n = 26;
        for (let i = 1; i <= n; i++) {
          const a = spin + (i / n) * 5.6;
          const r = knot.r * S * (0.72 + 0.28 * Math.sin((i / n) * Math.PI)) * (0.9 + 0.1 * Math.sin(spin * 3));
          const [u, v, w] = [Math.cos(a) * r, Math.sin(a) * Math.cos(tilt) * r, Math.sin(a) * Math.sin(tilt) * r];
          path.push([0, 1, 2].map((k) => middle[k]! + right[k]! * u + upright[k]! * v + out[k]! * w) as P);
        }
        return path;
      }
      // A tail or a plait: everyone follows the same line, side by side.
      const turn = rnd() * 6.283;
      const off = Math.sqrt(rnd()) * knot.r * S;
      const strand = Math.floor(rnd() * 3);
      let q: P = at;
      let dir = out;
      // The same side all the way down, or the tail would twist where it turns.
      const bent = cross(out, [0, -1, 0]);
      const across: P = len(bent) > 0.2 ? unit(bent) : [1, 0, 0];
      const steps = Math.ceil(whole / h);
      for (let i = 1; i <= steps; i++) {
        const g = (knot.kind === 'braid' ? 0.3 : 0.26) * Math.min(1, 0.25 + i * 0.09);
        dir = unit([dir[0] * (1 - g * 0.2), dir[1] - g, dir[2] * (1 - g * 0.2)]);
        const room = (knot.r + 0.04) * S;
        const before = q;
        q = settle(along(q, dir, h), room);
        dir = unit(sub(q, before));
        const t = i / steps;
        const over = cross(across, dir);
        let u: number;
        let v: number;
        if (knot.kind === 'braid' && t < 0.86) {
          [u, v] = plait(strand, (i * h) / S, knot.r);
          u = u * S * (1 - 0.35 * t) + Math.cos(turn) * off * 0.42;
          v = v * S * (1 - 0.35 * t) + Math.sin(turn) * off * 0.42;
        } else {
          const fat = knot.kind === 'braid' ? 0.5 * (1 + smooth(0.86, 0.93, t)) * (1 - 0.6 * smooth(0.94, 1, t)) : (0.6 + 0.9 * smooth(0, 0.35, t)) * (1 - 0.7 * smooth(0.6, 1, t));
          u = Math.cos(turn) * off * fat;
          v = Math.sin(turn) * off * fat;
        }
        path.push([0, 1, 2].map((k) => q[k]! + across[k]! * u + over[k]! * v) as P);
      }
      return path;
    }
    for (let i = 0; gone < whole && i < 90; i++) {
      const step = Math.min(h, whole - gone, whole / 5);
      const t = gone / whole;
      const hit = surface.at(p);
      const near = hit !== undefined && hit.d < 0.4 * S;
      const c = toCanon(p);
      const keep = o.hold > 0 ? sat(1 - gone / S / (o.hold * 0.9)) : 0;
      let to: P = near ? flat(o.flow, hit.n) : [...o.flow];
      // Nothing hangs into the eyes: hair in front of the face goes around it.
      if (c[1] < 7.75 && c[2] > 0.95 && c[1] > 6.2 && Math.abs(c[0]) < 0.72 && o.length > 1.3 && root.c[1] > 7) {
        const away = Math.sign(c[0] || root.c[0] || 1);
        to = along(to, [away, 0, -0.6], 1.6);
        d = unit(along(d, [away, 0, -0.5], 0.9));
      }
      d = unit(along(d, to, 0.35 * keep));
      d = unit(along(d, [0, -1, 0], o.fall * (0.25 + t * 0.6) * (step / (0.12 * S)) * 0.55));
      if (o.cling && hit) d = unit(along(d, hit.n, -o.cling * sat((hit.d - o.gap * S) / (0.25 * S))));
      p = along(p, d, step);
      gone += step;
      // Hair from higher up lies on top of the hair below it.
      const room = o.gap * S * smooth(0, 0.35, gone / S) * (1 + 0.35 * sat(gone / S / 2));
      const before = path[path.length - 1]!;
      const q = settle(p, room);
      if (q !== p) {
        p = q;
        d = unit(along(d, unit(sub(p, before)), 0.8));
      }
      path.push(p);
    }
    return path;
  };

  /** Writes a path with evenly spaced points, and how the strands around it behave. */
  const addGuide = (root: Root, o: Comb) => {
    const path = grow(root, o);
    const far = [0];
    for (let i = 1; i < path.length; i++) far.push(far[i - 1]! + len(sub(path[i]!, path[i - 1]!)));
    const whole = far[far.length - 1]!;
    let k = 0;
    for (let i = 0; i < points; i++) {
      const at = (i / (points - 1)) * whole;
      while (k < path.length - 2 && far[k + 1]! < at) k++;
      const t = sat((at - far[k]!) / Math.max(1e-6, far[k + 1]! - far[k]!));
      const [a, b] = [path[k]!, path[k + 1] ?? path[k]!];
      const y = mix(a[1], b[1], t);
      // What lies on the shoulders stays with the body when the head turns.
      const hold = smooth(f.neckY + 0.35 * S, f.shoulderY - 0.1 * S, y);
      guide.push(mix(a[0], b[0], t), y, mix(a[2], b[2], t), hold);
    }
    guide.push(1 - o.clump, o.clumpAt, o.curl * S, (o.turns * whole) / S);
    guide.push(o.frizz * S, whole, o.knot ? 0.3 : 1, o.rope ? 1 : 0);
    starts.push(root);
    return starts.length - 1;
  };

  const root: number[] = [];
  const follow: number[] = [];
  const tint: number[] = [];
  const shut: number[] = [];
  const tone = (hex: string) => linearRgb(hex);
  const strand = (r: Root, a: number, b: number, share: number, color: readonly number[], thick: number, lash?: P) => {
    root.push(...r.p);
    follow.push(a, b, share);
    // No two hairs have quite the same colour.
    const v = 0.78 + rnd() * 0.44;
    const warm = (rnd() - 0.5) * 0.12;
    for (const [i, value] of color.entries()) tint.push(Math.round(255 * Math.sqrt(sat(value * v * (1 + (i === 0 ? warm : i === 2 ? -warm : 0))))));
    tint.push(Math.round(255 * sat(thick)));
    shut.push(...(lash ?? [0, 0, 0]));
  };

  /** Fills an area with strands that follow guides of their own. */
  const cover = (mask: (c: P) => number, how: (c: P) => Comb | undefined, guides: number, strands: number, color: readonly number[], thick: number) => {
    const roots = gather(strands, mask);
    const first = starts.length;
    const mine: Comb[] = [];
    for (const r of spread(roots.length > 5000 ? roots.slice(0, 5000) : roots, guides)) {
      const o = how(r.c);
      if (!o) continue;
      addGuide(r, o);
      mine.push(o);
    }
    if (!mine.length) return;
    for (const r of roots) {
      let [a, b, da, db] = [-1, -1, Infinity, Infinity];
      for (let i = 0; i < mine.length; i++) {
        const g = starts[first + i]!.c;
        const d = (g[0] - r.c[0]) ** 2 + (g[1] - r.c[1]) ** 2 + (g[2] - r.c[2]) ** 2;
        if (d < da) {
          [b, db] = [a, da];
          [a, da] = [i, d];
        } else if (d < db) [b, db] = [i, d];
      }
      if (a < 0 || !how(r.c)) continue;
      // Mix with the neighbour only when both go the same way, never across a parting.
      let share = 0;
      if (b >= 0 && !mine[a]!.knot) {
        const [ta, tb] = [a, b].map((g) => {
          const o = (first + g) * (points + 2) * 4 + (points - 1) * 4;
          return [guide[o]!, guide[o + 1]!, guide[o + 2]!] as P;
        }) as [P, P];
        if (len(sub(ta, tb)) < 0.55 * S) share = 0.5 * (da / Math.max(1e-6, da + db)) * 2 * (0.35 + 0.65 * rnd());
      }
      strand(r, first + a, first + Math.max(0, b), Math.min(0.5, share), color, thick * mine[a]!.thick);
    }
  };

  const hair = tone(look.hair.color);
  const { style } = look.hair;
  // Tied hair needs a place that the hat leaves free.
  const knotted = (): Knot[] => {
    const low = hat;
    switch (style) {
      case 'ponytail':
        return [{ at: low ? [0, 6.95, -0.42] : [0, 7.95, -0.55], out: [0, 0.35, -1], kind: 'tail', r: 0.2, length: 3.3 }];
      case 'twintails':
        return [1, -1].map((s) => ({ at: [s * 0.82, low ? 6.9 : 7.7, -0.1] as P, out: [s, 0.25, -0.2] as P, kind: 'tail' as const, r: 0.17, length: 2.9 }));
      case 'topknot':
        return [{ at: low ? [0, 6.95, -0.45] : [0, 8.62, 0.05], out: low ? [0, 0, -1] : [0, 1, -0.25], kind: 'bun', r: 0.27, length: 1 }];
      case 'bun':
        return [{ at: low ? [0, 6.95, -0.45] : [0, 7.75, -0.55], out: [0, 0.25, -1], kind: 'bun', r: 0.42, length: 1 }];
      case 'braid':
        return [{ at: [0, 6.85, -0.42], out: [0, -0.8, -0.6], kind: 'braid', r: 0.17, length: 3.4 }];
      case 'braids':
        return [1, -1].map((s) => ({ at: [s * 0.7, 6.55, 0.2] as P, out: [s * 0.4, -1, 0.35] as P, kind: 'braid' as const, r: 0.13, length: 2.6 }));
      default:
        return [];
    }
  };
  const knots = knotted();
  const many = fine ? 1 : 0.14;
  if (style !== 'bald' && !(animal && look.outfit.hat === 'hood')) {
    const wild = style === 'dreads' ? 84 : knots.length ? 420 : 520;
    const count = style === 'dreads' ? 15000 : style === 'afro' ? 26000 : 24000;
    const shaved = style === 'undercut' || style === 'mohawk';
    // An animal keeps its face free, and scales and feathers do not go together with stubble.
    const coated = look.skin.texture === 'scales' || look.skin.texture === 'feathers';
    const area = (c: P) => scalp(c) * (animal ? smooth(1.0, 0.72, c[2]) : 1);
    const how = (c: P) => {
      const o = comb(style, c, rnd, knots, hat);
      if (!o || (coated && o.length < 0.12)) return undefined;
      // What starts high under a hat would only push through its front.
      if (hat && c[1] > Math.max(7.5, brim) + 0.1 && c[2] > 0.8 && !o.knot && look.outfit.hat !== 'hood') return undefined;
      if (c[1] > brim) Object.assign(o, { curl: Math.min(o.curl, 0.03), frizz: Math.min(o.frizz, 0.012), lift: Math.min(o.lift, 0.2), gap: look.outfit.hat === 'hood' ? 0.02 : o.gap });
      return animal && !o.knot && o.length > 1.3 ? { ...o, length: Math.min(1.15, o.length * 0.4) * (0.8 + rnd() * 0.4), lift: 0.12, cling: 0.8, gap: o.gap * 0.6, fall: 0.8, flow: unit([c[0] * 0.8, -0.35, -1]) } : o;
    };
    cover(area, how, Math.round(wild * (fine ? 1 : 0.4)), Math.round(count * many), hair, shaved ? 0.75 : 0.8);
    if (starts.length)
      for (const knot of knots) {
        const at = place(knot.at);
        const out = unit(knot.out);
        ties.push({ at: knot.kind === 'bun' ? at : along(at, out, 0.05 * S), along: out, r: knot.r * S * (knot.kind === 'bun' ? 0.8 : 0.62) });
      }
  }
  const { beard } = look.hair;
  const chin = tone(look.hair.beardColor || look.hair.color);
  if (beard !== 'none') {
    const only = beard === 'moustache' ? (c: P) => (c[1] > 6.62 && Math.abs(c[0]) < 0.34 ? beardArea(c) : 0) : beardArea;
    cover(only, (c) => beardComb(beard, c, rnd), fine ? 190 : 70, Math.round((beard === 'stubble' ? 4200 : beard === 'moustache' ? 2000 : 9500) * many), chin, 1);
  }

  // ------------------------------------------------------------------ Brows and lashes
  const dark = hair.map((v) => v * 0.45 + 0.004);
  if (human && look.face.brows !== 'none') {
    const kind = look.face.brows;
    cover(
      (c) => {
        const x = Math.abs(c[0]);
        if (x < 0.1 || x > 0.55 || c[2] < 0.8) return 0;
        const { y, w } = browAt(kind, (x - 0.1) / 0.45);
        return smooth(1, 0.55, Math.abs(c[1] - y) / w);
      },
      (c) => {
        const t = (Math.abs(c[0]) - 0.1) / 0.45;
        const s = Math.sign(c[0]);
        return {
          length: 0.082 - 0.025 * t, flow: unit([s * (0.45 + t), 0.85 - 1.15 * t + (browAt(kind, t).y - c[1]) * 2, 0]), lift: 0.22, fall: 0, hold: 1, gap: 0.006,
          clump: 0, clumpAt: 1, curl: 0, turns: 0, frizz: 0.002, thick: 1,
        };
      },
      fine ? 90 : 20, Math.round(1500 * (fine ? 1 : 0.2)), dark, 0.6,
    );
  }
  if (fine && human) {
    // The skin along the rim of the lids moves most when the eyes shut.
    const long = look.face.lashes ? 0.15 : 0.085;
    for (const s of [1, -1] as const) {
      const rim = face.filter((i) => canon[i * 3]! * s > 0.18 && canon[i * 3]! * s < 0.47 && canon[i * 3 + 1]! > 7.29 && canon[i * 3 + 1]! < 7.4 && Math.hypot(...three(blink, i)) > 0.02 * S);
      if (rim.length < 8) continue;
      const n = look.face.lashes ? 95 : 70;
      for (let i = 0; i < n; i++) {
        const x = s * mix(0.2, 0.445, (i + rnd()) / n);
        // The lowest moving corner near this place is the rim.
        let at = -1;
        let low = Infinity;
        for (const r of rim) {
          const cost = canon[r * 3 + 1]! + Math.abs(canon[r * 3]! - x) * 3;
          if (cost < low) {
            low = cost;
            at = r;
          }
        }
        const p = three(position, at);
        p[0] += (x - canon[at * 3]!) * scale[0];
        const c = three(canon, at);
        const t = Math.abs(x) / 0.445;
        const r: Root = { p, c, n: unit([s * (t - 0.7) * 0.9, 0.05, 1]) };
        const g = addGuide(r, { length: long * (0.75 + rnd() * 0.4) * (0.6 + 0.55 * t), flow: unit([s * (t - 0.72) * 1.4, 0.35, 1]), lift: 1, fall: -0.9, hold: 0, gap: 0, clump: 0, clumpAt: 1, curl: 0, turns: 0, frizz: 0, thick: 1 });
        strand(r, g, g, 0, dark.map((v) => v * 0.4), 0.95, three(blink, at));
      }
    }
  }
  if (!starts.length) return undefined;

  // Shuffled, so that a figure far away can simply draw fewer of them.
  const count = root.length / 3;
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const out: Strands = {
    points, guides: starts.length, guide: Float32Array.from(guide), strands: count, root: new Float32Array(count * 3), follow: new Float32Array(count * 3),
    tint: new Uint8Array(count * 4), blink: new Float32Array(count * 3), ties, unit: S,
    scalp: style === 'bald' ? 0 : style === 'crest' || style === 'tonsure' ? 0.12 : style === 'undercut' || style === 'mohawk' ? 0.85 : 1,
  };
  order.forEach((from, to) => {
    for (let k = 0; k < 3; k++) {
      out.root[to * 3 + k] = root[from * 3 + k]!;
      out.follow[to * 3 + k] = follow[from * 3 + k]!;
      out.blink[to * 3 + k] = shut[from * 3 + k]!;
    }
    for (let k = 0; k < 4; k++) out.tint[to * 4 + k] = tint[from * 4 + k]!;
  });
  return out;
}
