import {
  type Look,
  orb,
  place,
  probe,
  type Shape,
  type Solid,
  spike,
  sweep,
  type V3,
} from '../sculpt';
import { add3 } from './body';
import { clamp, type Frame } from './frame';
import type { EarShape, HumanoidLook } from './types';

/** Where the painted face goes, in model units, seen from the front. */
export interface FaceMap {
  /** Middle of the painted area and half its size. */
  cx: number;
  cy: number;
  half: number;
  z: [number, number];
  /** Positions relative to the middle, in units of `half`. */
  eyeX: number;
  eyeY: number;
  eyeR: number;
  noseY: number;
  mouthY: number;
  mouthW: number;
  /** Eyes that are real balls instead of paint. */
  ballEyes: boolean;
  /** False when the mouth is modelled. */
  paintMouth: boolean;
  /** No painted face at all, such as a helmeted machine. */
  none?: boolean;
}

export interface HeadParts {
  shapes: Shape[];
  solids: Solid[];
  face: FaceMap;
}

export interface Tones {
  skin: Look;
  second: Look;
  /** Inside of ears, nose, tongue. */
  flesh: Look;
  dark: Look;
  horn: Look;
  claw: Look;
}

const mirrorX = (p: V3): V3 => [-p[0], p[1], p[2]];

/** `real` leaves out what the anatomical head already has, and says where its lower lip is. */
export function head(look: HumanoidLook, f: Frame, t: Tones, fine: boolean, real?: { lip: V3 }): HeadParts {
  const h = look.head;
  const [cx, cy, cz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const skin = { ...t.skin, layer: 'head', bone: 'head' };
  const second = { ...t.second, layer: 'head', bone: 'head' };
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const ball = (at: V3, r: V3 | number, blend: number, more: Partial<Shape> = {}) =>
    shapes.push({
      ...skin,
      kind: 'ball',
      at,
      r: typeof r === 'number' ? r * rx : [r[0] * rx, r[1] * ry, r[2] * rz],
      blend: blend * rx,
      ...more,
    } as Shape);
  const limb = (a: V3, b: V3, ra: number, rb: number, blend: number, more: Partial<Shape> = {}) =>
    shapes.push({
      ...skin,
      kind: 'limb',
      a,
      b,
      ra: ra * rx,
      rb: rb * rx,
      blend: blend * rx,
      ...more,
    } as Shape);
  const M = { mirror: true } as const;
  const face: FaceMap = {
    cx: 0,
    cy: cy - 0.12 * ry,
    half: rx * 1.02,
    z: [cz + 0.05 * rz, cz + 2.6 * rz],
    eyeX: 0.4,
    eyeY: 0.05,
    eyeR: 0.2,
    noseY: -0.3,
    mouthY: -0.52,
    mouthW: 0.26,
    ballEyes: false,
    paintMouth: true,
  };
  /**
   * Glossy eyeballs with iris and pupil, one per side. They sit in the surface of the head built so
   * far, inside lids with an almond-shaped opening. `out` lifts them, for frogs.
   */
  const eyes = (at: V3, r: number, dir: V3, sleepy = 0.2, out = 0, lids = true) => {
    face.ballEyes = true;
    const e = look.face;
    const size = r * (1 + 0.22 * e.eyeSize) * rx;
    const l = Math.hypot(...dir);
    const d: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
    const skull = probe(shapes.filter((s) => s.layer === 'head'));
    const hit = skull(add3(at, d, 1.4 * rx), [-d[0], -d[1], -d[2]], 3 * rx) ?? at;
    const c = add3(hit, d, size * (out - 0.34));
    const yaw = Math.atan2(d[0], d[2]);
    const pitch = -Math.asin(d[1]);
    for (const m of [1, -1] as const) {
      const iris = m === -1 && e.eyeColor2 ? e.eyeColor2 : e.eyeColor;
      solids.push({
        color: '#ffffff',
        rough: 0.06,
        glow: e.eyeGlow,
        bone: 'head',
        geo: eyeball(
          m === 1 ? c : mirrorX(c),
          m === 1 ? d : mirrorX(d),
          size,
          iris,
          e.eyeWhite,
          e.pupils,
          fine,
        ),
      });
    }
    if (!lids) return;
    const shut = e.eyes === 'sleepy' ? 0.35 : e.eyes === 'narrow' || e.eyes === 'fierce' ? 0.22 : 0;
    shapes.push(
      {
        ...skin,
        kind: 'ball',
        at: c,
        r: size * 1.17,
        blend: 0.1 * rx,
        mirror: true,
      } as Shape,
      {
        ...skin,
        op: 'cut',
        kind: 'ball',
        at: add3(add3(c, d, size * 1.02), [0, -size * 0.24 * (sleepy + shut), 0]),
        r: [size * 0.92, size * (0.8 - 0.4 * clamp(sleepy + shut)), size * 0.74],
        rot: [pitch, yaw, 0],
        blend: 0.022 * rx,
        mirror: true,
      } as Shape,
    );
  };

  /** A thin dark line that hugs the head built so far, for wide mouths. */
  const crease = (pts: readonly V3[], r: number) => {
    const skull = probe(shapes.filter((s) => s.layer === 'head' && s.op !== 'cut'));
    const mid = p(0, -0.1, 0);
    const line = pts.map((q): V3 => {
      const out: V3 = [q[0] - mid[0], 0, q[2] - mid[2]];
      const l = Math.hypot(...out) || 1;
      const d: V3 = [out[0] / l, 0, out[2] / l];
      return skull(add3(q, d, rx), [-d[0], 0, -d[2]], 2.4 * rx) ?? q;
    });
    solids.push({
      color: '#2a1a18',
      rough: 0.7,
      bone: 'head',
      geo: sweep(
        line,
        line.map((_, i) => (i === 0 || i === line.length - 1 ? 0.3 : 1) * r * rx),
        { sides: 5, steps: 4 },
      ),
    });
  };

  // The neck runs into the head on every sculpted shape. A real body has its own.
  if (!real) shapes.push({
    ...skin,
    bone: 'neck',
    kind: 'limb',
    a: [0, f.neckY - 0.035 * f.T, -0.014 * f.T],
    b: p(0, h.shape === 'turtle' ? -0.2 : -0.5, -0.16),
    ra: f.rNeck * 1.08,
    rb: f.rNeck,
    blend: 0,
  } as Shape);

  switch (real ? 'real' : h.shape) {
    case 'human':
    case 'shade':
    case 'insect': {
      const jaw = 1 + 0.28 * h.jaw;
      ball(p(0, 0.18, -0.08), [0.97, 0.82, 0.97], 0.3);
      ball(p(0, 0.02, 0.26), [0.84, 0.72, 0.72], 0.4);
      limb(p(0, -0.22, 0.2), p(0, -0.68, 0.36), 0.66 * (0.9 + 0.1 * jaw), 0.35 * jaw, 0.4);
      limb(p(0.42 * jaw, -0.46, 0.02), p(0.16, -0.78, 0.5), 0.2 * jaw, 0.17, 0.34, M);
      ball(p(0, -0.83, 0.5), 0.17 * (1 + 0.4 * h.chin), 0.24);
      if (h.shape === 'shade') {
        face.paintMouth = false;
        face.eyeR = 0.27;
        face.eyeX = 0.42;
        break;
      }
      ball(p(0.45, -0.24, 0.48), 0.32 * (1 + 0.26 * h.cheeks), 0.34, M);
      if (h.shape === 'insect') {
        eyes(p(0.6, 0.02, 0.56), 0.42, [0.62, 0.1, 0.78], -0.4);
        face.eyeR = 0;
      } else {
        // Shallow sockets with a gentle bulge for the eyeball under the painted eye.
        ball(p(0.4, -0.05, 1.12), [0.3, 0.2, 0.3], 0.26, { op: 'cut', ...M });
        ball(p(0.4, -0.06, 0.66), 0.25, 0.06, M);
        limb(
          p(0.1, 0.16, 0.86),
          p(0.56, 0.18, 0.66),
          0.09 * (1 + h.brow),
          0.08 * (1 + h.brow),
          0.16,
          M,
        );
        if (h.brow > 0.3)
          limb(p(-0.3, 0.13, 0.86), p(0.3, 0.13, 0.86), 0.16 * h.brow, 0.16 * h.brow, 0.16);
      }
      const nose = 1 + 0.55 * h.nose;
      limb(p(0, -0.02, 0.9), p(0, -0.31, 0.98 + 0.1 * nose), 0.06, 0.092 * nose, 0.12);
      ball(p(0.085 * nose, -0.34, 0.95 + 0.04 * nose), 0.07 * nose, 0.07, M);
      limb(p(-0.13, -0.575, 0.83), p(0.13, -0.575, 0.83), 0.05, 0.05, 0.1);
      break;
    }
    case 'cat':
    case 'wolf':
    case 'rat': {
      const long = h.shape === 'cat' ? 0.12 : h.shape === 'wolf' ? 0.62 : 0.5;
      const reach = 0.98 + long * (1 + 0.6 * h.snout) + 0.1 * h.snout;
      const thin = h.shape === 'rat' ? 0.72 : 1;
      ball(p(0, 0.14, -0.04), [1.0, 0.84, 0.94], 0.3);
      ball(p(0, -0.12, 0.28), [0.88, 0.7, 0.68], 0.35);
      ball(p(0.52, -0.34, 0.26), 0.44 * (1 + 0.2 * h.cheeks) * thin, 0.3, M);
      limb(p(0, 0.02, 0.8), p(0, -0.24, reach), 0.24 * thin, 0.15, 0.2);
      limb(p(0, -0.3, 0.6), p(0, -0.42, reach - 0.12), 0.42 * thin, 0.22, 0.2);
      ball(p(0.13, -0.42, reach - 0.06), [0.2, 0.17, 0.18], 0.08, { ...second, ...M });
      ball(p(0, -0.6, reach - 0.24), [0.2, 0.14, 0.2], 0.1, { ...second });
      ball(p(0, -0.23, reach + 0.1), [0.115, 0.075, 0.08], 0, {
        ...t.flesh,
        layer: 'nose',
        rough: 0.3,
      });
      face.eyeX = 0.44;
      face.eyeY = 0.1;
      face.eyeR = 0.23;
      face.noseY = -0.18;
      face.mouthY = -0.38;
      face.mouthW = 0.24;
      face.paintMouth = false;
      if (fine) {
        const line = { color: '#2a1a18', rough: 0.7, bone: 'head' };
        const z = cz + (reach + 0.09) * rz;
        for (const m of [1, -1]) {
          solids.push({
            ...line,
            geo: sweep(
              [
                [0, cy - 0.33 * ry, z],
                [m * 0.05 * rx, cy - 0.46 * ry, z + 0.02 * rz],
                [m * 0.19 * rx, cy - 0.5 * ry, z - 0.06 * rz],
                [m * 0.32 * rx, cy - 0.42 * ry, z - 0.24 * rz],
              ],
              [0.014 * rx, 0.018 * rx, 0.016 * rx, 0.006 * rx],
              { sides: 5, steps: 3 },
            ),
          });
        }
      }
      break;
    }
    case 'dragon': {
      const reach = 1.42 + 0.3 * h.snout;
      ball(p(0, 0.18, -0.12), [0.88, 0.74, 0.96], 0.3);
      ball(p(0.46, -0.28, 0.02), 0.44 * (1 + 0.2 * h.jaw), 0.3, M);
      limb(p(0, 0.0, 0.42), p(0, -0.2, reach), 0.54, 0.32, 0.25, { scale: [1, 0.86, 1] });
      ball(p(0.18, -0.16, reach + 0.04), [0.18, 0.13, 0.17], 0.12, M);
      limb(p(0, -0.52, 0.2), p(0, -0.55, reach - 0.2), 0.42 * (1 + 0.15 * h.jaw), 0.24, 0.05, {
        scale: [1, 0.72, 1],
      });
      limb(
        p(0.24, 0.3, 0.72),
        p(0.66, 0.34, 0.05),
        0.13 * (1 + 0.5 * h.brow),
        0.15 * (1 + 0.5 * h.brow),
        0.14,
        M,
      );
      ball(p(0.15, -0.06, reach + 0.24), 0.052, 0.03, { ...t.dark, op: 'cut', ...M });
      shapes.push({
        ...second,
        op: 'paint',
        kind: 'limb',
        a: p(0, -0.78, 0.0),
        b: p(0, -0.72, reach),
        ra: 0.36 * rx,
        rb: 0.24 * rx,
        blend: 0.12 * rx,
      } as Shape);
      eyes(p(0.55, 0.12, 0.54), 0.2, [0.72, 0.1, 0.68]);
      face.none = true;
      if (h.teeth !== 'none') {
        for (const m of [1, -1]) {
          for (const [z, l] of [
            [reach - 0.02, 0.24],
            [reach - 0.3, 0.17],
            [reach - 0.58, 0.13],
          ] as const) {
            const x = 0.21 + (reach - z) * 0.18;
            const a = p(m * x, -0.36, z);
            solids.push({
              ...t.claw,
              color: '#f4ead2',
              bone: 'head',
              geo: spike(a, add3(a, [m * 0.03, -l, 0.03], rx), 0.055 * rx),
            });
          }
        }
      }
      break;
    }
    case 'frog': {
      const wide = 1.22 + 0.12 * h.jaw;
      ball(p(0, -0.1, 0.05), [wide, 0.72, 1.06], 0.3);
      ball(p(0, -0.34, 0.16), [wide * 0.96, 0.52, 1.06], 0.26, second);
      ball(p(0.62, 0.44, 0.3), 0.42, 0.24, M);
      eyes(p(0.68, 0.52, 0.44), 0.36, [0.56, 0.16, 0.8], 0.1, 0.06);
      crease(
        [
          p(-wide * 0.98, -0.1, 0.3),
          p(-wide * 0.82, -0.24, 0.7),
          p(-wide * 0.44, -0.29, 1.0),
          p(0, -0.3, 1.12),
          p(wide * 0.44, -0.29, 1.0),
          p(wide * 0.82, -0.24, 0.7),
          p(wide * 0.98, -0.1, 0.3),
        ],
        0.03,
      );
      ball(p(0.13, -0.02, 1.08), 0.032, 0.02, { ...t.dark, op: 'cut', ...M });
      face.none = true;
      break;
    }
    case 'turtle': {
      ball(p(0, 0.08, -0.04), [0.86, 0.78, 0.98], 0.3);
      limb(p(0, -0.12, 0.42), p(0, -0.26, 1.04 + 0.2 * h.snout), 0.56, 0.3, 0.3);
      ball(p(0.4, -0.36, 0.2), 0.36, 0.3, M);
      limb(
        p(0, -0.16, 1.1 + 0.2 * h.snout),
        p(0, -0.44, 1.3 + 0.2 * h.snout),
        0.2,
        0.05,
        0.12,
        second,
      );
      limb(p(0, -0.52, 0.4), p(0, -0.5, 1.0 + 0.2 * h.snout), 0.32, 0.18, 0.04, second);
      limb(p(0.2, 0.28, 0.76), p(0.56, 0.26, 0.42), 0.1, 0.12, 0.14, M);
      eyes(p(0.5, 0.08, 0.66), 0.2, [0.62, 0.05, 0.78], 0.45);
      ball(p(0.08, -0.12, 1.3 + 0.2 * h.snout), 0.03, 0.02, { ...t.dark, op: 'cut', ...M });
      for (let i = 0; i < 3; i++) {
        shapes.push({
          ...skin,
          bone: 'neck',
          kind: 'torus',
          at: [0, f.neckY + 0.012 * f.T * (i * 1.6 + 1), -0.014 * f.T],
          R: f.rNeck * 0.92,
          r: 0.011 * f.T,
          blend: 0.012 * f.T,
        } as Shape);
      }
      face.none = true;
      break;
    }
    case 'ape': {
      ball(p(0, 0.16, -0.08), [0.98, 0.8, 0.94], 0.3);
      ball(p(0, -0.16, 0.24), [0.86, 0.7, 0.7], 0.35);
      ball(p(0, -0.42, 0.66), [0.66, 0.42, 0.5 + 0.12 * h.snout], 0.24);
      limb(
        p(-0.38, 0.14, 0.78),
        p(0.38, 0.14, 0.78),
        0.15 * (1 + 0.5 * h.brow),
        0.15 * (1 + 0.5 * h.brow),
        0.18,
      );
      ball(p(0, -0.4, 1.0), [0.66, 0.46, 0.44], 0.1, { ...second, op: 'paint' });
      ball(p(0.32, 0.0, 0.92), [0.36, 0.26, 0.4], 0.1, { ...second, op: 'paint', ...M });
      limb(
        p(-0.07, -0.2, 1.06),
        p(0.07, -0.2, 1.06),
        0.1 * (1 + 0.3 * h.nose),
        0.1 * (1 + 0.3 * h.nose),
        0.08,
        second,
      );
      ball(p(0.08, -0.22, 1.2), 0.04, 0.02, { ...t.dark, op: 'cut', ...M });
      ball(p(0.31, -0.02, 0.66), 0.2, 0.06, M);
      face.eyeX = 0.32;
      face.eyeY = 0.08;
      face.eyeR = 0.16;
      face.mouthY = -0.5;
      face.mouthW = 0.42;
      break;
    }
    case 'cow': {
      const reach = 1.12 + 0.24 * h.snout;
      ball(p(0, 0.18, -0.06), [0.95, 0.76, 0.92], 0.3);
      limb(p(0, 0.0, 0.42), p(0, -0.44, reach), 0.62, 0.42, 0.3);
      ball(p(0.4, -0.34, 0.3), 0.42 * (1 + 0.2 * h.jaw), 0.3, M);
      ball(p(0, -0.42, reach + 0.18), [0.46, 0.3, 0.3], 0.12, { ...t.flesh, layer: 'head' });
      ball(p(0.2, -0.36, reach + 0.46), [0.085, 0.07, 0.07], 0.04, { ...t.dark, op: 'cut', ...M });
      crease(
        [
          p(-0.5, -0.54, reach - 0.1),
          p(-0.3, -0.6, reach + 0.24),
          p(0, -0.62, reach + 0.38),
          p(0.3, -0.6, reach + 0.24),
          p(0.5, -0.54, reach - 0.1),
        ],
        0.022,
      );
      limb(p(0.22, 0.26, 0.76), p(0.62, 0.22, 0.4), 0.12 * (1 + 0.4 * h.brow), 0.12, 0.14, M);
      eyes(p(0.53, 0.06, 0.6), 0.18, [0.6, 0.02, 0.8], 0.35);
      face.none = true;
      break;
    }
    case 'penguin':
    case 'duck':
    case 'owl': {
      ball(p(0, 0.02, 0), [0.98, 0.92, 0.98], 0.3);
      ball(p(0, -0.44, 0.02), [0.84, 0.6, 0.82], 0.4);
      const beak = { ...t.horn, layer: 'beak', bone: 'head' } as const;
      if (h.shape === 'penguin') {
        const l = 0.44 * (1 + 0.4 * h.snout);
        ball(p(0.4, -0.06, 0.66), [0.4, 0.46, 0.5], 0.1, { ...second, op: 'paint', ...M });
        ball(p(0, -0.62, 0.7), [0.62, 0.4, 0.6], 0.1, { ...second, op: 'paint' });
        limb(p(0, -0.16, 0.86), p(0, -0.24, 1.02 + l), 0.22, 0.06, 0, beak);
        limb(p(0, -0.27, 0.8), p(0, -0.31, 0.92 + l), 0.17, 0.05, 0.02, beak);
        eyes(p(0.42, 0.06, 0.8), 0.13, [0.42, 0.04, 0.9], 0);
      } else if (h.shape === 'duck') {
        const l = 1.2 + 0.24 * h.snout;
        ball(p(0, -0.2, l), [0.42, 0.13, 0.52], 0, { ...beak });
        ball(p(0, -0.09, l - 0.24), [0.26, 0.17, 0.3], 0.14, { ...beak });
        ball(p(0, -0.33, l - 0.06), [0.36, 0.08, 0.42], 0.03, { ...beak });
        ball(p(0.09, -0.02, l - 0.02), 0.03, 0.01, { ...t.dark, layer: 'beak', op: 'cut', ...M });
        eyes(p(0.48, 0.16, 0.7), 0.17, [0.5, 0.04, 0.86], 0.15);
      } else {
        ball(p(0.42, 0.02, 0.62), [0.5, 0.52, 0.34], 0.12, { ...second, ...M });
        limb(p(0, 0.02, 1.0), p(0, -0.26, 1.16), 0.13, 0.03, 0, beak);
        eyes(p(0.42, 0.04, 0.84), 0.29, [0.22, 0.02, 0.97], -0.2);
      }
      face.none = true;
      break;
    }
    case 'machine': {
      const metal = { ...skin };
      shapes.push({
        ...metal,
        kind: 'box',
        at: p(0, 0.06, -0.02),
        size: [1.72 * rx, 1.5 * ry, 1.74 * rz],
        round: 0.42 * rx,
        blend: 0,
      } as Shape);
      shapes.push({
        ...metal,
        kind: 'box',
        at: p(0, -0.62, 0.12),
        size: [1.26 * rx * (1 + 0.2 * h.jaw), 0.62 * ry, 1.4 * rz],
        round: 0.2 * rx,
        blend: 0.05 * rx,
      } as Shape);
      shapes.push({
        ...t.dark,
        layer: 'head',
        bone: 'head',
        op: 'cut',
        kind: 'box',
        at: p(0, 0.05, 0.96),
        size: [1.36 * rx, 0.5 * ry, 0.5 * rz],
        round: 0.2 * rx,
        blend: 0.02 * rx,
      } as Shape);
      for (let i = -2; i <= 2; i++) {
        shapes.push({
          ...t.dark,
          layer: 'head',
          bone: 'head',
          op: 'cut',
          kind: 'box',
          at: p(i * 0.2, -0.64, 0.86),
          size: [0.07 * rx, 0.34 * ry, 0.24 * rz],
          round: 0.03 * rx,
          blend: 0.01 * rx,
        } as Shape);
      }
      const ring = { ...t.horn, metal: 1, rough: 0.35, layer: 'trim', bone: 'head' } as const;
      shapes.push({
        ...ring,
        kind: 'torus',
        at: p(0.36, 0.05, 0.78),
        R: 0.23 * rx,
        r: 0.05 * rx,
        rot: [Math.PI / 2, 0, 0],
        blend: 0,
        mirror: true,
      } as Shape);
      shapes.push({
        ...ring,
        kind: 'cone',
        a: p(0.8, 0.0, 0),
        b: p(1.06, 0.0, 0),
        ra: 0.3 * rx,
        rb: 0.24 * rx,
        round: 0.04 * rx,
        blend: 0,
        mirror: true,
      } as Shape);
      eyes(p(0.36, 0.05, 0.7), 0.2, [0, 0, 1], 0, 0.1, false);
      face.none = true;
      break;
    }
    case 'mushroom': {
      ball(p(0, -0.18, 0.0), [0.86, 0.74, 0.84], 0.3);
      ball(p(0, -0.55, 0.06), [0.7, 0.42, 0.68], 0.3);
      const cap = {
        ...t.skin,
        color: look.hair.color,
        rough: 0.42,
        layer: 'cap',
        bone: 'head',
      } as const;
      const r = 1.75 + 0.3 * h.brow;
      shapes.push({
        ...cap,
        kind: 'ball',
        at: p(0, 0.2, -0.06),
        r: [r * rx, 1.35 * ry, r * rz],
        blend: 0,
      } as Shape);
      shapes.push({
        ...t.skin,
        color: '#d9c7a3',
        layer: 'cap',
        bone: 'head',
        op: 'cut',
        kind: 'ball',
        at: p(0, -0.5, -0.06),
        r: [r * 1.06 * rx, 0.92 * ry, r * 1.06 * rz],
        blend: 0.12 * rx,
      } as Shape);
      const spots: [number, number, number][] = [
        [0.3, 0.95, 0.44],
        [1.9, 0.8, 0.36],
        [3.3, 0.95, 0.42],
        [4.6, 0.75, 0.3],
        [5.5, 0.62, 0.4],
        [1.1, 0.42, 0.34],
        [2.7, 0.4, 0.28],
        [0.0, 1.45, 0.36],
      ];
      for (const [a, e, s] of spots) {
        const at = p(
          Math.sin(a) * Math.cos(e) * r,
          0.2 + Math.sin(e) * 1.35,
          -0.06 + Math.cos(a) * Math.cos(e) * r,
        );
        shapes.push({
          ...t.second,
          layer: 'cap',
          bone: 'head',
          kind: 'ball',
          at,
          r: [s * rx, s * 0.5 * ry, s * rz],
          blend: 0.05 * rx,
        } as Shape);
      }
      face.cy = cy - 0.3 * ry;
      face.half = rx * 0.86;
      face.eyeR = 0.2;
      face.eyeY = 0.1;
      face.mouthY = -0.3;
      break;
    }
    case 'skull': {
      ball(p(0, 0.2, -0.08), [0.95, 0.78, 0.96], 0.3);
      ball(p(0, -0.12, 0.4), [0.72, 0.5, 0.6], 0.3);
      limb(p(0.5, -0.24, 0.42), p(0.66, -0.12, -0.05), 0.13, 0.1, 0.12, M);
      limb(p(0.42, -0.6, 0.1), p(0.12, -0.84, 0.66), 0.13, 0.15, 0.12, M);
      limb(p(-0.18, -0.52, 0.8), p(0.18, -0.52, 0.8), 0.17, 0.17, 0.12);
      ball(p(0.36, 0.02, 0.92), [0.26, 0.24, 0.42], 0.06, { ...t.dark, op: 'cut', ...M });
      ball(p(0, -0.26, 0.98), [0.1, 0.13, 0.2], 0.05, { ...t.dark, op: 'cut' });
      for (let i = -3; i <= 3; i++) {
        const w = 0.09;
        ball(p(i * 0.085, -0.62, 0.92 - Math.abs(i) * 0.03), [w * 0.5, 0.085, 0.05], 0.01, {
          color: '#f3ecd6',
          rough: 0.4,
        });
      }
      solids.push(
        ...[1, -1].map((m) => ({
          color: look.face.eyeColor,
          glow: Math.max(0.6, look.face.eyeGlow),
          rough: 0.4,
          bone: 'head',
          geo: place(orb(0.085 * rx, 6, 8), p(m * 0.36, 0.01, 0.72)),
        })),
      );
      face.none = true;
      break;
    }
  }

  if (!real || !['round', 'big-round', 'pointed', 'long', 'huge'].includes(h.ears)) ears(h.ears, h.earSize, look, f, t, shapes, p);
  horns(look, f, t, solids, shapes, p, fine);
  if (h.teeth === 'tusks' || h.teeth === 'big-tusks') {
    const big = h.teeth === 'big-tusks' ? 1.6 : 1;
    const z = h.shape === 'human' ? 0.8 : 1.0;
    for (const m of [1, -1]) {
      const a: V3 = real ? [m * real.lip[0], real.lip[1], real.lip[2]] : p(m * 0.2, -0.62, z);
      solids.push({
        ...t.claw,
        color: '#f1e6cb',
        bone: 'head',
        geo: sweep(
          [a, add3(a, [m * 0.05, 0.12 * big, 0.08], rx), add3(a, [m * 0.07, 0.3 * big, 0.06], rx)],
          [0.068 * rx * big ** 0.5, 0.056 * rx * big ** 0.5, 0.008 * rx],
          { sides: 7, steps: 3 },
        ),
      });
    }
  }
  return { shapes, solids, face };
}

/** An eyeball whose colours run in rings around the direction it looks. */
function eyeball(
  c: V3,
  dir: V3,
  r: number,
  iris: string,
  white: string,
  pupil: string,
  fine: boolean,
) {
  // Only the part that can be seen, with rings right at the edges of pupil and iris.
  const E = 0.03;
  const edges = fine
    ? [0, 0.1, 0.2, 0.3, 0.33 - E / 2, 0.33 + E / 2, 0.42, 0.52, 0.62, 0.7 - E, 0.7, 0.76, 0.79]
    : [0, 0.33 - E, 0.33 + E, 0.7 - E, 0.72, 0.8];
  const angles = [...edges.map((v) => Math.asin(v)), 1.1, 1.35, 1.65, 2.0];
  const sides = fine ? 44 : 14;
  const l = Math.hypot(...dir);
  const z: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  const xl = Math.hypot(z[0], z[2]) || 1;
  const x: V3 = [z[2] / xl, 0, -z[0] / xl];
  const y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const hex = (s: string) => {
    const n = Number.parseInt(s.replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255].map(
      (v) => v ** 2.2,
    ) as unknown as V3;
  };
  const ci = hex(iris);
  const cw = hex(white);
  angles.forEach((a, i) => {
    for (let j = 0; j < sides; j++) {
      const t = (j / sides) * Math.PI * 2;
      const px = Math.sin(a) * Math.cos(t);
      const py = Math.sin(a) * Math.sin(t);
      const pz = Math.cos(a);
      const n: V3 = [
        x[0] * px + y[0] * py + z[0] * pz,
        x[1] * px + y[1] * py + z[1] * pz,
        x[2] * px + y[2] * py + z[2] * pz,
      ];
      position.push(c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r);
      normal.push(...n);
      const out = Math.sin(a);
      let k = cw;
      if (pz > 0) {
        const hole =
          pupil === 'slit'
            ? Math.hypot(px * 2.6, py * 0.62)
            : pupil === 'square'
              ? Math.max(Math.abs(px) * 0.8, Math.abs(py) * 2.2)
              : out;
        if (pupil !== 'none' && hole < 0.33 && out < 0.66) k = [0.004, 0.003, 0.006];
        else if (out < 0.705)
          k = [ci[0] * (0.55 + out * 0.9), ci[1] * (0.55 + out * 0.9), ci[2] * (0.55 + out * 0.9)];
        else if (out < 0.77) k = [ci[0] * 0.18, ci[1] * 0.18, ci[2] * 0.18];
      }
      color.push(...k);
      if (i > 0) {
        const m = (j + 1) % sides;
        const a0 = (i - 1) * sides + j;
        const a1 = (i - 1) * sides + m;
        index.push(a0, a0 + sides, a1 + sides, a0, a1 + sides, a1);
      }
    }
  });
  return { position, normal, index, color };
}

function ears(
  kind: EarShape,
  size: number,
  look: HumanoidLook,
  f: Frame,
  t: Tones,
  shapes: Shape[],
  p: (x: number, y: number, z: number) => V3,
) {
  if (kind === 'none') return;
  const rx = f.skullR[0];
  const k = rx * (1 + 0.35 * size);
  const wide =
    look.head.shape === 'human' || look.head.shape === 'insect' || look.head.shape === 'shade'
      ? 0.9
      : 0.86;
  /** An ear from an outline: `u` runs out along `dir`, `v` across. The inside is hollowed out. */
  const flap = (
    base: V3,
    dir: V3,
    across: V3,
    outline: readonly (readonly [number, number])[],
    thick: number,
    hollow = 0.62,
  ) => {
    const d = norm(dir);
    const c = norm(across);
    const n = norm([
      d[1] * c[2] - d[2] * c[1],
      d[2] * c[0] - d[0] * c[2],
      d[0] * c[1] - d[1] * c[0],
    ]);
    // The hollow faces forward.
    const s = n[2] < 0 ? -1 : 1;
    const at = (u: number, v: number, off: number): V3 => [
      base[0] + (d[0] * u + c[0] * v) * k + n[0] * s * off,
      base[1] + (d[1] * u + c[1] * v) * k + n[1] * s * off,
      base[2] + (d[2] * u + c[2] * v) * k + n[2] * s * off,
    ];
    const mu = outline.reduce((a, o) => a + o[0], 0) / outline.length;
    const mv = outline.reduce((a, o) => a + o[1], 0) / outline.length;
    shapes.push(
      {
        ...t.skin,
        layer: 'head',
        bone: 'head',
        kind: 'plate',
        pts: outline.map(([u, v]) => at(u, v, 0)),
        thick: thick * k,
        blend: 0.1 * rx,
        mirror: true,
      },
      {
        ...t.flesh,
        layer: 'head',
        bone: 'head',
        op: 'cut',
        kind: 'plate',
        pts: outline.map(([u, v]) =>
          at(mu + (u - mu) * hollow, mv + (v - mv) * hollow, thick * k * 0.62),
        ),
        thick: thick * k * 0.7,
        blend: 0.05 * rx,
        mirror: true,
      },
    );
  };
  const side = p(wide, -0.1, -0.06);
  switch (kind) {
    case 'round':
      flap(
        side,
        [0.55, 0.1, -0.5],
        [0, 1, 0.1],
        [
          [-0.1, -0.2],
          [0.12, -0.24],
          [0.26, 0],
          [0.26, 0.22],
          [0.1, 0.32],
          [-0.1, 0.22],
        ],
        0.12,
      );
      break;
    case 'big-round':
      flap(
        p(wide, 0, -0.1),
        [0.86, 0.12, -0.34],
        [0, 1, 0.1],
        [
          [-0.1, -0.34],
          [0.26, -0.4],
          [0.5, -0.14],
          [0.52, 0.18],
          [0.3, 0.42],
          [-0.1, 0.34],
        ],
        0.12,
        0.68,
      );
      break;
    case 'mouse':
      flap(
        p(0.62, 0.62, -0.1),
        [0.62, 0.8, -0.1],
        [0.8, -0.6, 0.1],
        [
          [-0.15, -0.26],
          [0.3, -0.48],
          [0.76, -0.36],
          [0.95, 0],
          [0.76, 0.36],
          [0.3, 0.48],
          [-0.15, 0.26],
        ],
        0.1,
        0.74,
      );
      break;
    case 'pointed':
      flap(
        side,
        [0.62, 0.62, -0.5],
        [-0.3, 0.75, 0.3],
        [
          [-0.12, -0.24],
          [0.14, -0.2],
          [0.42, -0.02],
          [0.66, 0.1],
          [0.34, 0.22],
          [0.05, 0.26],
          [-0.12, 0.2],
        ],
        0.11,
      );
      break;
    case 'long':
      flap(
        side,
        [0.84, 0.36, -0.5],
        [-0.26, 0.9, 0.2],
        [
          [-0.12, -0.24],
          [0.2, -0.22],
          [0.7, -0.05],
          [1.22, 0.12],
          [0.62, 0.2],
          [0.1, 0.26],
          [-0.12, 0.2],
        ],
        0.11,
      );
      break;
    case 'huge':
      flap(
        p(wide, 0, -0.06),
        [0.93, 0.18, -0.26],
        [-0.1, 0.96, 0.24],
        [
          [-0.14, -0.34],
          [0.35, -0.46],
          [0.9, -0.26],
          [1.75, 0.1],
          [0.95, 0.3],
          [0.3, 0.38],
          [-0.14, 0.3],
        ],
        0.12,
        0.74,
      );
      break;
    case 'cat':
      flap(
        p(0.56, 0.62, 0.02),
        [0.34, 0.92, 0.02],
        [0.92, -0.34, 0.3],
        [
          [-0.2, -0.42],
          [0.35, -0.24],
          [0.86, 0.06],
          [0.4, 0.34],
          [-0.2, 0.44],
        ],
        0.16,
        0.66,
      );
      break;
    case 'wolf':
      flap(
        p(0.52, 0.66, -0.06),
        [0.24, 0.96, -0.02],
        [0.95, -0.24, 0.34],
        [
          [-0.2, -0.34],
          [0.4, -0.26],
          [1.06, 0.02],
          [0.45, 0.28],
          [-0.2, 0.34],
        ],
        0.17,
        0.64,
      );
      break;
    case 'goat':
      flap(
        p(wide, 0.06, -0.1),
        [0.86, -0.3, -0.26],
        [0.1, 0.8, 0.5],
        [
          [-0.12, -0.12],
          [0.3, -0.24],
          [0.76, -0.14],
          [1.0, 0],
          [0.72, 0.14],
          [0.3, 0.22],
          [-0.12, 0.12],
        ],
        0.12,
      );
      break;
    case 'cow':
      flap(
        p(wide * 0.94, 0.12, -0.1),
        [0.92, -0.22, -0.16],
        [0.06, 0.84, 0.5],
        [
          [-0.12, -0.14],
          [0.35, -0.34],
          [0.8, -0.3],
          [1.12, -0.04],
          [0.84, 0.22],
          [0.35, 0.28],
          [-0.12, 0.14],
        ],
        0.14,
        0.7,
      );
      break;
    case 'fin': {
      flap(
        p(wide, 0, -0.1),
        [0.84, 0.2, -0.5],
        [-0.1, 0.96, 0.2],
        [
          [-0.12, -0.3],
          [0.4, -0.5],
          [0.42, -0.3],
          [0.78, -0.24],
          [0.66, -0.04],
          [1.0, 0.12],
          [0.7, 0.2],
          [0.82, 0.48],
          [0.36, 0.4],
          [-0.12, 0.3],
        ],
        0.07,
        0.8,
      );
      break;
    }
  }
}

const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

function horns(
  look: HumanoidLook,
  f: Frame,
  t: Tones,
  solids: Solid[],
  shapes: Shape[],
  p: (x: number, y: number, z: number) => V3,
  fine: boolean,
) {
  const h = look.head;
  if (h.horns === 'none') return;
  const rx = f.skullR[0];
  const k = rx * (1 + 0.45 * h.hornSize);
  const opts = { sides: fine ? 10 : 6, steps: fine ? 6 : 3 };
  /** Points in skull radii, relative to the first one, which sits on the skull. */
  const pair = (
    root: V3,
    path: readonly V3[],
    radii: readonly number[],
    more: Parameters<typeof sweep>[2] = {},
  ) => {
    for (const m of [1, -1]) {
      const pts = [root, ...path.map((q) => add3(root, q, k))].map(([x, y, z]): V3 => [
        m * x,
        y,
        z,
      ]);
      solids.push({
        ...t.horn,
        bone: 'head',
        geo: sweep(
          pts,
          radii.map((r) => r * k),
          { ...opts, ...more },
        ),
      });
    }
    shapes.push({
      ...t.skin,
      layer: 'head',
      bone: 'head',
      kind: 'ball',
      at: root,
      r: radii[0]! * k * 1.16,
      blend: 0.12 * rx,
      mirror: true,
    });
  };
  const ridges = (n: number) => (fine ? { ridges: [0.16, n] as const, steps: 12 } : {});
  switch (h.horns) {
    case 'curled':
      pair(
        p(0.48, 0.66, 0.3),
        [
          [0.2, 0.34, -0.14],
          [0.52, 0.5, -0.5],
          [0.82, 0.36, -0.82],
          [0.9, 0.62, -1.02],
        ],
        [0.18, 0.16, 0.12, 0.08, 0.008],
        ridges(9),
      );
      break;
    case 'swept':
      pair(
        p(0.44, 0.7, 0.34),
        [
          [0.1, 0.36, -0.26],
          [0.2, 0.6, -0.72],
          [0.24, 0.96, -1.18],
        ],
        [0.17, 0.14, 0.09, 0.008],
        ridges(8),
      );
      break;
    case 'ram':
      pair(
        p(0.6, 0.5, 0.1),
        [
          [0.3, 0.3, -0.4],
          [0.62, 0.02, -0.72],
          [0.8, -0.5, -0.5],
          [0.86, -0.66, 0.02],
          [0.92, -0.36, 0.24],
        ],
        [0.24, 0.23, 0.2, 0.16, 0.1, 0.01],
        ridges(14),
      );
      break;
    case 'straight':
      pair(
        p(0.42, 0.72, 0.28),
        [
          [0.08, 0.4, 0.02],
          [0.18, 0.86, -0.02],
        ],
        [0.15, 0.11, 0.008],
        ridges(6),
      );
      break;
    case 'goat':
      pair(
        p(0.34, 0.76, 0.3),
        [
          [0.06, 0.4, -0.06],
          [0.16, 0.78, -0.34],
          [0.32, 0.98, -0.74],
        ],
        [0.15, 0.12, 0.08, 0.008],
        ridges(10),
      );
      break;
    case 'bull':
      pair(
        p(0.72, 0.54, 0.04),
        [
          [0.42, 0.06, 0.04],
          [0.82, 0.3, 0.14],
          [0.92, 0.72, 0.16],
        ],
        [0.2, 0.17, 0.11, 0.008],
        ridges(4),
      );
      break;
    case 'antlers': {
      pair(
        p(0.4, 0.74, 0.1),
        [
          [0.24, 0.42, -0.1],
          [0.5, 0.82, -0.16],
          [0.52, 1.3, 0.0],
        ],
        [0.1, 0.085, 0.07, 0.01],
      );
      const root = p(0.4, 0.74, 0.1);
      for (const [a, b] of [
        [
          [0.24, 0.42, -0.1],
          [0.26, 0.72, 0.28],
        ],
        [
          [0.44, 0.72, -0.15],
          [0.86, 0.98, 0.06],
        ],
        [
          [0.5, 0.9, -0.14],
          [0.36, 1.3, -0.3],
        ],
      ] as [V3, V3][]) {
        for (const m of [1, -1]) {
          const flip = (q: V3): V3 => [m * q[0], q[1], q[2]];
          solids.push({
            ...t.horn,
            bone: 'head',
            geo: sweep([flip(add3(root, a, k)), flip(add3(root, b, k))], [0.062 * k, 0.008 * k], {
              ...opts,
              steps: 2,
            }),
          });
        }
      }
      break;
    }
    case 'unicorn':
    case 'twin-front': {
      const xs = h.horns === 'unicorn' ? [0] : [0.34, -0.34];
      for (const x of xs) {
        const a = p(x, 0.52, 0.76);
        solids.push({
          ...t.horn,
          bone: 'head',
          geo: sweep(
            [a, add3(a, [x * 0.2, 0.3, 0.2], k), add3(a, [x * 0.3, 0.74, 0.3], k)],
            [0.135 * k, 0.095 * k, 0.008 * k],
            { ...opts, ...ridges(6) },
          ),
        });
        shapes.push({
          ...t.skin,
          layer: 'head',
          bone: 'head',
          kind: 'ball',
          at: a,
          r: 0.15 * k,
          blend: 0.1 * rx,
        });
      }
      break;
    }
    case 'nubs':
      pair(
        p(0.4, 0.72, 0.4),
        [
          [0.04, 0.16, 0.04],
          [0.06, 0.26, 0.04],
        ],
        [0.13, 0.1, 0.03],
      );
      break;
    case 'crown':
      for (const [x, y, l] of [
        [0.24, 0.84, 0.5],
        [0.56, 0.68, 0.6],
        [0.8, 0.4, 0.66],
      ] as const) {
        const a = p(x, y, 0.05);
        for (const m of [1, -1]) {
          const flip = (q: V3): V3 => [m * q[0], q[1], q[2]];
          solids.push({
            ...t.horn,
            bone: 'head',
            geo: sweep(
              [
                flip(a),
                flip(add3(a, [x * 0.5, 0.24, -0.3], k)),
                flip(add3(a, [x * 0.8, l, -0.7], k)),
              ],
              [0.11 * k, 0.08 * k, 0.008 * k],
              opts,
            ),
          });
        }
      }
      break;
    case 'crystal':
      for (const [x, y, z, l] of [
        [0.2, 0.86, 0.1, 0.6],
        [0.5, 0.74, -0.1, 0.8],
        [0.72, 0.5, -0.2, 0.5],
      ] as const) {
        const a = p(x, y, z);
        for (const m of [1, -1]) {
          const flip = (q: V3): V3 => [m * q[0], q[1], q[2]];
          solids.push({
            ...t.horn,
            rough: 0.12,
            glow: 0.35,
            tex: 'none',
            bone: 'head',
            geo: sweep(
              [
                flip(a),
                flip(add3(a, [x * 0.5, l * 0.8, z], k)),
                flip(add3(a, [x * 0.62, l, z * 1.2], k)),
              ],
              [0.1 * k, 0.11 * k, 0.006 * k],
              { sides: 5, steps: 1 },
            ),
          });
        }
      }
      break;
  }
}
