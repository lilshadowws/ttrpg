import { seeded } from '@/core/random';
import { type Look, probe, type RawGeometry, type Shape, type Solid, spike, sweep, type V3 } from '../sculpt';
import { add3 } from './body';
import { mixHex, shade } from './color';
import type { Frame } from './frame';
import type { Tones } from './head';
import type { HeadShape, HumanoidLook } from './types';

/**
 * Heads of animal peoples, built the way a sculptor blocks out an animal: skull, cheek bones and jaw muscles first,
 * then the muzzle, then lips, nostrils and lids. The lower jaw is a layer of its own, so the mouth is a true gap
 * between two lips. Places are in skull radii from the middle of the skull.
 */
const BEASTS: ReadonlySet<HeadShape> = new Set<HeadShape>(['cat', 'wolf', 'rat', 'dragon', 'lizard', 'frog', 'turtle', 'ape', 'cow', 'penguin', 'duck', 'owl']);
export const isBeast = (shape: HeadShape) => BEASTS.has(shape);

/** An eyeball in its socket. The lids turn around the line between the two corners of the eye. */
export interface BeastEye {
  at: V3;
  r: number;
  dir: V3;
  /** How far the outer corner is lifted, in radians. */
  tilt: number;
  /** How far the lids are open above and below, in radians. */
  up: number;
  low: number;
  lid: string;
}

export interface BeastParts {
  shapes: Shape[];
  solids: Solid[];
  eyes: BeastEye[];
}

/** One lid: a shell around the eyeball between two corners. `from` is where its edge stands, `to` where it hides. */
export function lidGeometry(from: number, to: number, fine: boolean): RawGeometry {
  const across = fine ? 28 : 10;
  const rows = fine ? 12 : 4;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const s = Math.sign(to - from) || 1;
  // The first rows go around the rounded edge, from the wet inside to the outside.
  const edge = fine ? [[1.005, 0.02], [1.03, -0.012], [1.075, -0.016], [1.11, 0.02], [1.125, 0.09]] : [[1.0, 0.0], [1.1, 0.0]];
  const lines = [...edge.map(([r, a]) => [r!, from + s * a!] as const), ...Array.from({ length: rows }, (_, i) => [1.13, from + s * 0.12 + (to - from - s * 0.12) * ((i + 1) / rows)] as const)];
  for (const [r, a] of lines)
    for (let j = 0; j <= across; j++) {
      const b = (j / across - 0.5) * Math.PI * 0.98;
      const n: V3 = [Math.sin(b), Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)];
      position.push(n[0] * r, n[1] * r, n[2] * r);
      normal.push(...n);
    }
  const w = across + 1;
  for (let i = 0; i + 1 < lines.length; i++)
    for (let j = 0; j < across; j++) {
      const q = i * w + j;
      if (s > 0) index.push(q, q + 1, q + w + 1, q, q + w + 1, q + w);
      else index.push(q, q + w + 1, q + 1, q, q + w, q + w + 1);
    }
  return { position, normal, index };
}

const unit = (d: V3): V3 => {
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
};

export function beastHead(look: HumanoidLook, f: Frame, t: Tones, fine: boolean): BeastParts {
  const h = look.head;
  const e = look.face;
  const [cx, cy, cz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const eyes: BeastEye[] = [];
  const M = { mirror: true } as const;
  const base = { ...t.skin, layer: 'head', bone: 'head' };
  const second = { ...t.second };
  const jaw = { layer: 'jaw' } as const;
  type R = number | readonly [number, number, number];
  type More = Partial<Shape>;
  const ball = (at: V3, r: R, blend: number, more: More = {}) =>
    shapes.push({ ...base, kind: 'ball', at, r: typeof r === 'number' ? r * rx : [r[0] * rx, r[1] * ry, r[2] * rz], blend: blend * rx, ...more } as Shape);
  const limb = (a: V3, b: V3, ra: number, rb: number, blend: number, more: More = {}) =>
    shapes.push({ ...base, kind: 'limb', a, b, ra: ra * rx, rb: rb * rx, blend: blend * rx, ...more } as Shape);
  const tube = (pts: V3[], r: number[], blend: number, more: More = {}) =>
    shapes.push({ ...base, kind: 'tube', pts, r: r.map((v) => v * rx), blend: blend * rx, ...more } as Shape);
  const cut = { op: 'cut' } as const;
  const paint = { op: 'paint' } as const;
  /** Skin without hair: noses, lips, the face of an ape. */
  const bare = (color: string, rough = 0.5): Look => ({ color, rough, tex: 'leather' });
  const nose = bare(mixHex(shade(look.skin.color, 0.25), '#171214', 0.7), 0.3);
  const pink = bare(mixHex(look.skin.color, '#c0626a', 0.65), 0.34);
  const inside = { ...t.dark, color: '#150b0b' };
  /** The dark, soft inside of a mouth, seen where the lips part. */
  const tooth = (a: V3, b: V3, r: number, color = '#efe4c8') => solids.push({ color, rough: 0.25, bone: 'head', geo: spike(a, b, r * rx, fine ? 8 : 5) });
  const both = (make: (m: 1 | -1) => void) => {
    make(1);
    make(-1);
  };

  /** Finds the surface of the head built so far, sinks the eyeball into it and opens a socket. */
  const eye = (at: V3, r: number, dir: V3, o: { tilt?: number; up?: number; low?: number; sunk?: number; rim?: number; lid?: string } = {}) => {
    const d = unit(dir);
    const size = r * (1 + 0.16 * e.eyeSize) * rx;
    const skull = probe(shapes.filter((s) => s.layer === 'head'));
    const hit = skull(add3(at, d, 1.6 * rx), [-d[0], -d[1], -d[2]], 3.4 * rx) ?? at;
    const c = add3(hit, d, -size * (o.sunk ?? 0.5));
    const rim = o.rim ?? 1.3;
    ball(c, 0, 0.13, { r: size * rim, ...M });
    ball(add3(c, d, size * 1.12), 0, 0.03, { ...cut, r: size * 0.98, ...M });
    const shut = e.eyes === 'sleepy' ? 0.3 : e.eyes === 'narrow' || e.eyes === 'fierce' ? 0.16 : e.eyes === 'round' ? -0.08 : 0;
    const lid = o.lid ?? shade(look.skin.color, 0.62);
    for (const m of [1, -1])
      eyes.push({
        at: [m * c[0], c[1], c[2]], r: size, dir: [m * d[0], d[1], d[2]], tilt: m * ((o.tilt ?? 0) + (e.eyes === 'fierce' ? 0.12 : 0)),
        up: Math.max(0.12, (o.up ?? 0.55) - shut), low: Math.max(0.1, (o.low ?? 0.4) - shut * 0.4), lid,
      });
  };

  /** Long stiff hairs in rows, from thick skin on the lip. */
  const whiskers = (at: V3, far: number, color: string) => {
    if (!fine) return;
    const rnd = seeded(look.seed + 23);
    both((m) => {
      for (let row = 0; row < 4; row++)
        for (let i = 0; i < 4; i++) {
          const a: V3 = [m * (at[0] + 0.012 * rx * i), at[1] + (0.075 - row * 0.05) * ry, at[2] - (i * 0.065 + (row % 2) * 0.03) * rz];
          const l = far * (0.55 + 0.16 * i + 0.25 * rnd()) * rx;
          const up = 0.22 - row * 0.17 + (rnd() - 0.5) * 0.16;
          solids.push({ color, rough: 0.35, bone: 'head', geo: sweep([a, add3(a, [m * 0.85, up, 0.16 - i * 0.16], l * 0.5), add3(a, [m * 0.98, up * 0.7 - 0.16, -0.05 - i * 0.24], l)], [0.0085 * rx, 0.006 * rx, 0.0012 * rx], { sides: 4, steps: 4 }) });
        }
    });
  };
  /** Dark, bare lips on both jaws, so that the line of the mouth shows through the fur. */
  const lips = (pts: V3[], r: number, color: Look = nose) => {
    for (const more of [{}, jaw]) for (let i = 0; i + 1 < pts.length; i++) limb(pts[i]!, pts[i + 1]!, r, r, 0.012, { ...color, ...paint, ...more, ...M });
  };
  const long = h.snout;
  switch (h.shape) {
    case 'cat': {
      const z = 0.16 * long;
      ball(p(0, 0.2, -0.08), [0.9, 0.72, 0.88], 0.3);
      ball(p(0, 0.26, 0.42), [0.58, 0.44, 0.5], 0.3);
      ball(p(0.5, -0.12, 0.28), 0.4 * (1 + 0.2 * h.cheeks), 0.3, M);
      ball(p(0.34, -0.5, 0.2), 0.34 * (1 + 0.2 * h.jaw), 0.3, M);
      // Bridge of the nose, straight down from between the eyes.
      limb(p(0, 0.16, 0.8), p(0, -0.1, 1.1 + z), 0.2, 0.15 * (1 + 0.2 * h.nose), 0.16);
      ball(p(0, -0.3, 0.86 + z), [0.42, 0.28, 0.36], 0.18);
      ball(p(0.165, -0.33, 1.08 + z), [0.21, 0.165, 0.2], 0.05, { ...second, ...M });
      // Chin and lower lip.
      limb(p(0.36, -0.52, 0.3), p(0.1, -0.55, 0.84 + z), 0.17, 0.14, 0.12, { ...jaw, ...M });
      ball(p(0, -0.56, 0.9 + z), [0.2 * (1 + 0.2 * h.chin), 0.13, 0.22], 0.1, { ...second, ...jaw });
      limb(p(0, -0.22, 1.32 + z), p(0, -0.44, 1.24 + z), 0.018, 0.022, 0.03, cut);
      ball(p(0, -0.15, 1.2 + z), [0.135 * (1 + 0.25 * h.nose), 0.082, 0.09], 0.025, { ...(look.skin.color < '#6' ? nose : pink), layer: 'nose' });
      limb(p(0.04, -0.19, 1.3 + z), p(0.1, -0.165, 1.26 + z), 0.012, 0.024, 0.01, { ...inside, layer: 'nose', ...cut, ...M });
      // Pale around the mouth and over the eyes, a dark line at the inner corner.
      ball(p(0, -0.5, 0.95 + z), [0.36, 0.28, 0.45], 0.08, { ...second, ...paint });
      lips([p(0, -0.46, 1.3 + z), p(0.16, -0.475, 1.18 + z), p(0.33, -0.43, 0.86 + z)], 0.04);
      whiskers(p(0.27, -0.31, 1.16 + z), 1.15, '#f4f0e6');
      eye(p(0.42, 0.1, 0.8), 0.275, [0.36, 0.06, 0.93], { tilt: 0.24, up: 0.62, low: 0.46, sunk: 0.55, lid: '#2a1d18' });
      break;
    }
    case 'wolf': {
      const hyena = look.species === 'gnoll';
      const reach = (hyena ? 1.42 : 1.62) + 0.26 * long;
      const broad = hyena ? 1.25 : 1;
      ball(p(0, 0.24, -0.1), [0.86, 0.68, 0.9], 0.3);
      ball(p(0, 0.26, 0.38), [0.56, 0.44, 0.46], 0.3);
      ball(p(0.48, -0.1, 0.18), 0.4 * (1 + 0.2 * h.cheeks), 0.3, M);
      ball(p(0.38, -0.42, 0.1), 0.34 * (1 + 0.25 * h.jaw), 0.3, M);
      // Stop, bridge and lips. The lips hang a little over the lower jaw.
      limb(p(0, 0.06, 0.7), p(0, -0.1, reach - 0.12), 0.27 * broad, 0.15 * broad, 0.16);
      limb(p(0.16, -0.22, 0.66), p(0.075, -0.24, reach - 0.12), 0.23 * broad, 0.145 * broad, 0.12, M);
      ball(p(0.3, 0.32, 0.72), [0.2, 0.12, 0.18], 0.16, M);
      limb(p(0.34, -0.45, 0.12), p(0.075, -0.4, reach - 0.28), 0.2 * (1 + 0.2 * h.jaw), 0.1 * broad, 0.12, { ...second, ...jaw, ...M });
      ball(p(0, -0.4, reach - 0.24), [0.13 * broad, 0.09, 0.14], 0.08, { ...second, ...jaw });
      limb(p(0.36, -0.42, 0.62), p(0.12, -0.4, reach - 0.02), 0.09, 0.07, 0.05, { ...second, ...paint, ...M });
      lips([p(0, -0.34, reach + 0.1), p(0.13 * broad, -0.345, reach - 0.1), p(0.3 * broad, -0.36, 0.95), p(0.42, -0.31, 0.6)], 0.05);
      ball(p(0, -0.09, reach + 0.03), [0.15 * broad, 0.105, 0.12], 0.035, { ...nose, layer: 'nose' });
      limb(p(0.045, -0.1, reach + 0.17), p(0.12, -0.085, reach + 0.11), 0.03, 0.022, 0.012, { ...inside, layer: 'nose', ...cut, ...M });
      limb(p(0, -0.16, reach + 0.12), p(0, -0.34, reach + 0.02), 0.014, 0.014, 0.02, cut);
      eye(p(0.36, 0.14, 0.76), 0.2, [0.5, 0.1, 0.86], { tilt: 0.34, up: 0.56, low: 0.38, sunk: 0.5, lid: '#1a1311' });
      if (h.teeth !== 'none')
        both((m) => {
          tooth(p(m * 0.15 * broad, -0.33, reach - 0.12), p(m * 0.16 * broad, -0.54, reach - 0.13), 0.04);
          tooth(p(m * 0.12 * broad, -0.43, reach - 0.06), p(m * 0.13 * broad, -0.27, reach - 0.03), 0.032);
        });
      break;
    }
    case 'rat': {
      const reach = 1.55 + 0.24 * long;
      ball(p(0, 0.16, -0.12), [0.78, 0.64, 0.92], 0.3);
      ball(p(0.4, -0.2, 0.12), 0.42 * (1 + 0.2 * h.cheeks), 0.3, M);
      limb(p(0, 0.04, 0.42), p(0, -0.16, reach - 0.1), 0.5, 0.13, 0.24);
      ball(p(0.1, -0.22, reach - 0.16), [0.13, 0.11, 0.2], 0.08, M);
      limb(p(0.24, -0.4, 0.2), p(0.04, -0.31, reach - 0.5), 0.2 * (1 + 0.2 * h.jaw), 0.08, 0.1, { ...second, ...jaw, ...M });
      ball(p(0, -0.13, reach + 0.05), [0.085, 0.07, 0.07], 0.03, { ...pink, layer: 'nose' });
      limb(p(0.035, -0.15, reach + 0.13), p(0.07, -0.13, reach + 0.08), 0.016, 0.014, 0.01, { ...inside, layer: 'nose', ...cut, ...M });
      limb(p(0, -0.18, reach + 0.12), p(0, -0.36, reach - 0.02), 0.016, 0.018, 0.02, cut);
      ball(p(0, -0.32, reach - 0.3), [0.08, 0.05, 0.16], 0.04, { ...pink });
      both((m) => solids.push({ color: '#e8c070', rough: 0.3, bone: 'head', geo: sweep([p(m * 0.03, -0.24, reach - 0.12), p(m * 0.03, -0.33, reach - 0.08), p(m * 0.03, -0.4, reach - 0.13)], [0.032 * rx, 0.03 * rx, 0.016 * rx], { sides: 6, steps: 2 }) }));
      whiskers(p(0.17, -0.22, reach - 0.12), 1.0, '#cfc4b8');
      eye(p(0.46, 0.12, 0.6), 0.19, [0.8, 0.22, 0.56], { tilt: 0.1, up: 0.8, low: 0.66, sunk: 0.25, rim: 1.24, lid: '#2a1c1a' });
      break;
    }
    case 'dragon':
    case 'lizard': {
      const lizard = h.shape === 'lizard';
      const reach = (lizard ? 1.62 : 1.78) + 0.28 * long;
      ball(p(0, lizard ? 0.12 : 0.18, -0.14), [0.76, lizard ? 0.56 : 0.62, 0.9], 0.3);
      ball(p(0.46, -0.18, -0.02), 0.44 * (1 + 0.25 * h.jaw), 0.28, M);
      // Upper jaw: deep behind the eyes, flat on top, blunt in front.
      limb(p(0, 0.08, 0.34), p(0, -0.1, reach - 0.24), 0.56, lizard ? 0.33 : 0.3, 0.26, { scale: [1, lizard ? 0.74 : 0.82, 1] });
      ball(p(0, -0.08, reach - 0.2), [0.34, 0.2, 0.3], 0.14);
      if (!lizard) {
        limb(p(0, 0.26, 0.6), p(0, 0.08, reach - 0.35), 0.16, 0.1, 0.16);
        limb(p(0.42, -0.1, 0.8), p(0.72, -0.08, 0.05), 0.1, 0.16, 0.12, M);
      }
      // Raised nostrils, open to the side.
      ball(p(0.17, 0.02, reach - 0.12), [0.13, 0.1, 0.17], 0.1, M);
      ball(p(0.255, 0.045, reach - 0.05), [0.055, 0.045, 0.1], 0.03, { ...inside, ...cut, rot: [0.2, 0.5, 0], ...M });
      // Brows: a bony ledge that runs on into the horns.
      const brow = 0.1 * (1 + 0.5 * h.brow) * (lizard ? 0.8 : 1.15);
      limb(p(0.26, 0.3, 0.98), p(0.62, 0.36, 0.36), brow, brow * 1.25, 0.12, M);
      limb(p(0.62, 0.36, 0.36), p(0.72, 0.3, -0.2), brow * 1.2, brow * 0.7, 0.16, M);
      // Upper lip, with the bulges over the fangs.
      tube([p(0.12, -0.29, reach - 0.02), p(0.3, -0.27, reach - 0.24), p(0.4, -0.24, reach - 0.66), p(0.54, -0.32, 0.44), p(0.6, -0.3, 0.14)], [0.085, 0.1, 0.085, 0.1, 0.09], 0.08, M);
      // Lower jaw.
      const deep = 1 + 0.25 * h.jaw;
      tube([p(0.52, -0.42, -0.02), p(0.42, -0.45, 0.5), p(0.27, -0.4, reach - 0.6), p(0.11, -0.39, reach - 0.2)], [0.2 * deep, 0.19 * deep, 0.14, 0.13], 0.12, { ...jaw, ...M });
      limb(p(0, -0.46, 0.1), p(0, -0.41, reach - 0.36), 0.32, 0.16, 0.14, { ...second, ...jaw, scale: [1, 0.7, 1] });
      ball(p(0, -0.6, 0.6), [0.34, 0.12, 0.9], 0.08, { ...second, ...paint, ...jaw });
      eye(p(0.5, 0.14, 0.6), lizard ? 0.215 : 0.205, [0.78, 0.14, 0.62], { tilt: 0.2, up: lizard ? 0.66 : 0.5, low: 0.42, sunk: lizard ? 0.36 : 0.5, rim: 1.26 });
      if (h.teeth !== 'none' || !lizard)
        both((m) => {
          for (const [z, x, l] of [[0.1, 0.21, 0.19], [0.34, 0.35, 0.12], [0.52, 0.38, 0.1], [0.7, 0.41, 0.09]] as const)
            tooth(p(m * x, -0.32, reach - z), p(m * (x + 0.02), -0.34 - l, reach - z - 0.02), 0.045);
        });
      if (!lizard) {
        // Small horns along the jaw, a crest on the snout, a beard of spikes on the chin.
        both((m) => {
          for (const [x, y, z, l] of [[0.66, -0.44, 0.2, 0.3], [0.7, -0.36, -0.12, 0.4], [0.68, -0.2, -0.4, 0.48]] as const) {
            const a = p(m * x, y, z);
            solids.push({ ...t.horn, bone: 'head', geo: sweep([a, add3(a, [m * 0.45, -0.1, -0.5], l * 0.6 * rx), add3(a, [m * 0.75, 0.05, -1], l * rx)], [0.085 * rx, 0.05 * rx, 0.006 * rx], { sides: fine ? 9 : 5, steps: 3 }) });
          }
          const c = p(m * 0.1, -0.52, reach - 0.3);
          solids.push({ ...t.horn, bone: 'head', geo: spike(c, add3(c, [m * 0.03, -0.24, -0.1], rx), 0.045 * rx, 6) });
        });
        for (const [z, y, l] of [[0.95, 0.22, 0.1], [1.16, 0.16, 0.09], [1.36, 0.1, 0.07]] as const) {
          const a = p(0, y, z);
          solids.push({ ...t.horn, bone: 'head', geo: spike(a, add3(a, [0, l, -l * 0.8], rx), 0.055 * rx, 6) });
        }
      }
      break;
    }
    case 'frog': {
      const wide = 1 + 0.08 * h.jaw;
      ball(p(0, 0.0, -0.1), [1.1 * wide, 0.5, 0.92], 0.3);
      ball(p(0, -0.04, 0.44), [0.98 * wide, 0.36, 0.76], 0.26);
      limb(p(0.4, 0.14, 0.6), p(0.16, 0.06, 1.02), 0.16, 0.12, 0.2, M);
      ball(p(0.62, 0.36, 0.2), 0.42, 0.22, M);
      // Lower jaw and the soft pouch under it. The lips run all the way round.
      ball(p(0, -0.26, 0.16), [1.06 * wide, 0.24, 0.98], 0.2, { ...second, ...jaw });
      ball(p(0, -0.42, 0.14), [0.74, 0.32, 0.7], 0.24, { ...second, ...jaw });
      tube([p(0, -0.21, 1.17), p(0.5 * wide, -0.2, 0.98), p(0.92 * wide, -0.16, 0.5), p(1.08 * wide, -0.12, 0.0)], [0.05, 0.055, 0.06, 0.05], 0.06, M);
      ball(p(0.17, 0.12, 1.08), 0.05, 0.05, M);
      ball(p(0.19, 0.15, 1.13), 0.022, 0.01, { ...inside, ...cut, ...M });
      // Eardrum and the fold of skin above it.
      const drum = p(0.98 * wide, 0.06, -0.24);
      shapes.push({ ...base, ...second, kind: 'torus', at: drum, R: 0.17 * rx, r: 0.028 * rx, rot: [0, 0, Math.PI / 2 - 0.16], blend: 0.05 * rx, ...M } as Shape);
      tube([p(0.82, 0.36, 0.0), p(1.0, 0.26, -0.3), p(0.98, 0.02, -0.56)], [0.05, 0.055, 0.03], 0.08, M);
      const rnd = seeded(look.seed + 17);
      for (let i = 0; i < (fine ? 26 : 8); i++) {
        const a = rnd() * Math.PI * 2;
        const q = 0.25 + rnd() * 0.6;
        const x = Math.cos(a) * q;
        const z = -0.1 + Math.sin(a) * q;
        ball(p(x, 0.5 * Math.sqrt(Math.max(0, 1 - q * q)) - 0.01, z), 0.03 + 0.04 * rnd(), 0.05);
      }
      eye(p(0.68, 0.42, 0.36), 0.36, [0.66, 0.2, 0.74], { tilt: 0.05, up: 0.8, low: 0.6, sunk: 0.1, rim: 1.14 });
      break;
    }
    case 'turtle': {
      const reach = 1.12 + 0.18 * long;
      ball(p(0, 0.1, -0.12), [0.74, 0.56, 0.96], 0.3);
      ball(p(0.4, -0.22, 0.0), 0.4 * (1 + 0.2 * h.jaw), 0.3, M);
      limb(p(0, 0.02, 0.4), p(0, -0.1, reach - 0.1), 0.52, 0.3, 0.28);
      const beak = { ...bare(mixHex(look.head.hornColor, '#5a4a34', 0.5), 0.42), layer: 'beak' };
      tube([p(0, -0.02, reach - 0.2), p(0, -0.1, reach + 0.02), p(0, -0.3, reach + 0.08)], [0.29, 0.22, 0.05], 0, beak);
      tube([p(0, -0.18, reach + 0.02), p(0.2, -0.22, reach - 0.1), p(0.36, -0.24, reach - 0.4)], [0.15, 0.13, 0.05], 0.06, { ...beak, ...M });
      ball(p(0.07, 0.0, reach + 0.18), 0.026, 0.01, { ...inside, layer: 'beak', ...cut, ...M });
      tube([p(0.42, -0.46, 0.05), p(0.28, -0.48, 0.55), p(0.06, -0.44, reach - 0.1)], [0.22, 0.2, 0.15], 0.14, { ...jaw, ...M });
      ball(p(0, -0.5, 0.45), [0.36, 0.2, 0.6], 0.14, { ...second, ...jaw });
      limb(p(0.24, 0.26, 0.76), p(0.6, 0.26, 0.3), 0.09, 0.11, 0.12, M);
      eye(p(0.46, 0.08, 0.64), 0.21, [0.78, 0.1, 0.62], { tilt: -0.05, up: 0.36, low: 0.46, sunk: 0.4 });
      // Loose folds around the neck.
      for (let i = 0; i < 5; i++)
        shapes.push({ ...base, bone: 'neck', kind: 'torus', at: [0, f.neckY + 0.014 * f.T * (i * 1.3 + 0.4), -0.016 * f.T], R: f.rNeck * (1.0 - 0.02 * i), r: 0.009 * f.T, rot: [0.18 * (i % 2 ? 1 : -1), 0, 0.1 * (i % 2 ? 1 : -1)], blend: 0.011 * f.T } as Shape);
      break;
    }
    case 'ape': {
      const z = 0.14 * long;
      const face = bare(look.skin.second, 0.52);
      ball(p(0, 0.24, -0.12), [0.88, 0.72, 0.9], 0.3);
      ball(p(0, -0.06, 0.3), [0.76, 0.6, 0.56], 0.3);
      ball(p(0.5, -0.28, 0.1), 0.34 * (1 + 0.3 * h.jaw), 0.3, M);
      const brow = 0.13 * (1 + 0.4 * h.brow);
      tube([p(0, 0.24, 0.86), p(0.3, 0.3, 0.84), p(0.58, 0.18, 0.62)], [brow, brow * 1.12, brow * 0.8], 0.13, M);
      ball(p(0.3, 0.06, 1.0), [0.2, 0.13, 0.18], 0.12, { ...cut, ...M });
      ball(p(0.42, -0.14, 0.66), [0.2, 0.15, 0.18], 0.16, M);
      // The jaws stand far out, with a long upper lip.
      ball(p(0, -0.4, 0.7 + z), [0.52, 0.34, 0.5], 0.2);
      tube([p(0, -0.42, 1.14 + z), p(0.26, -0.44, 1.04 + z), p(0.46, -0.48, 0.74 + z)], [0.13, 0.13, 0.08], 0.1, M);
      limb(p(0, 0.08, 0.84), p(0, -0.14, 1.04 + z), 0.09, 0.09, 0.1);
      // A flat nose with nostrils that open to the front.
      ball(p(0, -0.17, 1.06 + z), [0.12 * (1 + 0.3 * h.nose), 0.08, 0.1], 0.06);
      ball(p(0.11 * (1 + 0.3 * h.nose), -0.2, 1.05 + z), 0.085, 0.05, M);
      ball(p(0.075 * (1 + 0.3 * h.nose), -0.225, 1.15 + z), [0.05, 0.034, 0.06], 0.02, { ...inside, ...cut, rot: [0, 0, 0.5], ...M });
      // Lower jaw and lip.
      tube([p(0.48, -0.58, 0.16), p(0.4, -0.7, 0.6 + z), p(0, -0.72, 0.92 + z)], [0.2, 0.17, 0.17], 0.12, { ...jaw, ...M });
      tube([p(0, -0.6, 1.08 + z), p(0.24, -0.6, 0.98 + z), p(0.42, -0.58, 0.72 + z)], [0.1, 0.09, 0.05], 0.07, { ...jaw, ...M });
      ball(p(0, -0.74, 0.7), [0.34, 0.2 * (1 + 0.3 * h.chin), 0.36], 0.12, jaw);
      // Wrinkles beside the nose and under the eyes.
      if (fine) {
        for (const [a, b] of [[p(0.17, -0.02, 1.1 + z), p(0.36, -0.32, 1.12 + z)], [p(0.2, -0.06, 1.05), p(0.46, -0.06, 0.96)], [p(0.24, -0.11, 1.05), p(0.46, -0.13, 0.96)], [p(0.0, 0.2, 1.06), p(0.05, 0.06, 1.1)], [p(0.08, -0.32, 1.33 + z), p(0.1, -0.5, 1.33 + z)], [p(0.2, -0.33, 1.28 + z), p(0.23, -0.5, 1.27 + z)]] as const)
          limb(a, b, 0.016, 0.012, 0.035, { ...cut, ...M });
      }
      // The bare face: eyes, cheeks and muzzle.
      ball(p(0.28, 0.06, 0.9), [0.32, 0.25, 0.42], 0.02, { ...face, ...paint, ...M });
      ball(p(0, -0.3, 1.1 + z), [0.44, 0.36, 0.52], 0.02, { ...face, ...paint });
      ball(p(0, -0.66, 1.0 + z), [0.42, 0.24, 0.36], 0.02, { ...face, ...paint, ...jaw });
      eye(p(0.3, 0.05, 0.8), 0.185, [0.14, 0, 0.99], { tilt: 0.05, up: 0.46, low: 0.32, sunk: 0.42, rim: 1.24, lid: shade(look.skin.second, 0.72) });
      break;
    }
    case 'cow': {
      const reach = 1.28 + 0.22 * long;
      ball(p(0, 0.24, -0.08), [0.84, 0.66, 0.86], 0.3);
      limb(p(-0.3, 0.72, -0.06), p(0.3, 0.72, -0.06), 0.24, 0.24, 0.24);
      ball(p(0.44, -0.16, 0.24), 0.42 * (1 + 0.2 * h.cheeks), 0.3, M);
      limb(p(0, 0.2, 0.46), p(0, -0.22, reach - 0.1), 0.52, 0.34, 0.26, { scale: [0.94, 1, 1] });
      limb(p(0, 0.32, 0.72), p(0, -0.02, reach - 0.14), 0.18, 0.2, 0.16);
      limb(p(0.28, 0.32, 0.72), p(0.6, 0.3, 0.34), 0.12 * (1 + 0.4 * h.brow), 0.12, 0.14, M);
      // The broad, wet muzzle.
      const wet = bare(mixHex(shade(look.skin.color, 0.5), '#6a4a44', 0.5), 0.22);
      ball(p(0, -0.26, reach + 0.02), [0.42 * (1 + 0.15 * h.nose), 0.27, 0.27], 0.1);
      ball(p(0.24, -0.22, reach + 0.1), [0.17, 0.15, 0.17], 0.08, M);
      ball(p(0, -0.2, reach + 0.32), [0.44, 0.24, 0.3], 0.03, { ...wet, ...paint });
      ball(p(0.25, -0.2, reach + 0.27), [0.085, 0.06, 0.1], 0.03, { ...inside, ...cut, rot: [0, 0, -0.5], ...M });
      limb(p(0, -0.24, reach + 0.32), p(0, -0.46, reach + 0.26), 0.014, 0.016, 0.03, cut);
      tube([p(0.42, -0.38, 0.06), p(0.32, -0.48, 0.6), p(0.13, -0.47, reach - 0.04)], [0.27 * (1 + 0.2 * h.jaw), 0.22, 0.18], 0.16, { ...jaw, ...M });
      ball(p(0, -0.48, reach - 0.02), [0.27, 0.14, 0.24], 0.08, { ...jaw });
      ball(p(0, -0.46, reach + 0.16), [0.3, 0.14, 0.18], 0.03, { ...wet, ...paint, ...jaw });
      lips([p(0.1, -0.4, reach + 0.2), p(0.36, -0.39, reach - 0.1), p(0.5, -0.36, reach - 0.5)], 0.045, wet);
      eye(p(0.54, 0.12, 0.6), 0.21, [0.84, 0.06, 0.54], { tilt: 0.06, up: 0.58, low: 0.46, sunk: 0.4, lid: shade(look.skin.color, 0.4) });
      break;
    }
    case 'owl': {
      ball(p(0, 0.1, -0.08), [0.98, 0.82, 0.92], 0.3);
      ball(p(0, -0.36, 0.0), [0.86, 0.56, 0.84], 0.36);
      // Two shallow dishes around the eyes, with a raised rim, and a ridge between them.
      ball(p(0.42, 0.0, 0.62), [0.54, 0.64, 0.32], 0.12, M);
      ball(p(0.42, 0.02, 1.2), [0.4, 0.5, 0.32], 0.1, { ...cut, ...M });
      ball(p(0.42, 0.0, 0.9), [0.55, 0.66, 0.5], 0.05, { ...t.skin, color: shade(look.skin.color, 0.42), ...paint, ...M });
      ball(p(0.41, 0.0, 1.0), [0.47, 0.57, 0.6], 0.05, { ...second, ...paint, ...M });
      tube([p(0, 0.56, 0.76), p(0, 0.24, 0.96), p(0, 0.02, 0.98)], [0.13, 0.11, 0.09], 0.1);
      tube([p(0.1, 0.42, 0.92), p(0.42, 0.62, 0.72), p(0.72, 0.9, 0.3), p(0.84, 1.14, 0.08)], [0.08, 0.13, 0.15, 0.03], 0.12, M);
      const beak = { ...bare(look.head.hornColor, 0.3), tex: 'none' as const, layer: 'beak' };
      tube([p(0, 0.06, 0.9), p(0, -0.04, 1.14), p(0, -0.24, 1.22), p(0, -0.46, 1.13)], [0.13, 0.12, 0.085, 0.012], 0, beak);
      limb(p(0, -0.24, 0.94), p(0, -0.36, 1.08), 0.09, 0.03, 0.02, beak);
      ball(p(0.075, 0.03, 1.18), 0.024, 0.01, { ...inside, layer: 'beak', ...cut, ...M });
      eye(p(0.41, 0.04, 0.8), 0.3, [0.2, 0.02, 0.98], { tilt: 0.06, up: 0.72, low: 0.62, sunk: 0.34, rim: 1.2, lid: shade(look.skin.second, 0.4) });
      break;
    }
    case 'penguin': {
      const l = 0.5 + 0.2 * long;
      ball(p(0, 0.08, -0.08), [0.82, 0.74, 0.92], 0.3);
      ball(p(0, -0.42, -0.06), [0.8, 0.56, 0.84], 0.4);
      ball(p(0, 0.02, 0.5), [0.5, 0.42, 0.5], 0.3);
      // White patch behind the eye, running down into the chest.
      tube([p(0.8, 0.1, 0.12), p(0.8, -0.24, 0.12), p(0.6, -0.62, 0.46)], [0.16, 0.24, 0.34], 0.05, { ...second, ...paint, ...M });
      ball(p(0, -0.78, 0.6), [0.7, 0.42, 0.7], 0.08, { ...second, ...paint });
      const beak = { ...bare(mixHex('#1a1618', look.head.hornColor, 0.12), 0.3), tex: 'none' as const, layer: 'beak' };
      tube([p(0, 0.04, 0.8), p(0, 0.0, 1.1), p(0, -0.06, 1.2 + l * 0.6), p(0, -0.18, 1.16 + l)], [0.2, 0.13, 0.08, 0.02], 0, beak);
      tube([p(0, -0.1, 0.8), p(0, -0.12, 1.1), p(0, -0.18, 1.08 + l)], [0.14, 0.085, 0.016], 0.02, beak);
      limb(p(0.14, -0.1, 0.96), p(0.03, -0.13, 1.06 + l * 0.6), 0.055, 0.03, 0.02, { ...beak, color: look.head.hornColor, ...paint, ...M });
      eye(p(0.44, 0.14, 0.6), 0.16, [0.8, 0.12, 0.58], { up: 0.68, low: 0.6, sunk: 0.4, lid: shade(look.skin.color, 0.5) });
      break;
    }
    case 'duck': {
      const l = 1.5 + 0.2 * long;
      ball(p(0, 0.18, -0.1), [0.74, 0.68, 0.88], 0.3);
      ball(p(0.3, -0.14, 0.14), 0.46 * (1 + 0.15 * h.cheeks), 0.34, M);
      ball(p(0, 0.02, 0.52), [0.44, 0.38, 0.4], 0.26);
      const horn = { ...bare(look.head.hornColor, 0.34), tex: 'none' as const, layer: 'beak' };
      // The bill: high at the forehead, then broad and flat, with a nail at the tip.
      tube([p(0, 0.1, 0.72), p(0, -0.05, 1.02), p(0, -0.14, l - 0.1)], [0.24, 0.17, 0.1], 0, horn);
      ball(p(0, -0.16, l - 0.24), [0.33, 0.07, 0.42], 0.1, horn);
      ball(p(0, -0.165, l + 0.12), [0.08, 0.05, 0.08], 0.03, { ...horn, color: shade(look.head.hornColor, 0.5), ...paint });
      ball(p(0.1, 0.0, 1.06), [0.03, 0.025, 0.07], 0.01, { ...inside, layer: 'beak', ...cut, ...M });
      const under = { ...horn, layer: 'jaw' };
      limb(p(0, -0.2, 0.62), p(0, -0.24, l - 0.36), 0.22, 0.15, 0, { ...under, scale: [1, 0.55, 1] });
      ball(p(0, -0.245, l - 0.3), [0.27, 0.045, 0.34], 0.05, under);
      if (look.species === 'mallard')
        shapes.push({ ...t.second, color: '#efe9dc', layer: 'head', bone: 'neck', ...paint, kind: 'cone', a: [0, f.neckY + 0.012 * f.T, 0], b: [0, f.neckY + 0.03 * f.T, 0], ra: 0.2 * f.T, rb: 0.2 * f.T, blend: 0.004 * f.T } as Shape);
      eye(p(0.5, 0.24, 0.42), 0.17, [0.84, 0.1, 0.52], { up: 0.66, low: 0.56, sunk: 0.4, lid: shade(look.skin.color, 0.5) });
      break;
    }
  }
  return { shapes, solids, eyes };
}
