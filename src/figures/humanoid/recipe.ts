import { seeded } from '@/core/random';
import {
  type Bone,
  drape,
  type DrapeData,
  type Look,
  type SculptInput,
  type Shape,
  type Solid,
  type V3,
} from '../sculpt';
import { add3, arms, feet, hands, legs, mix3, torso, traps } from './body';
import { type BeastEye, isBeast } from './beast';
import { bits, parts, shell, tail, wings } from './extras';
import { clamp, type Frame, lerp, measure, skeleton } from './frame';
import { type Carry, CARRY, gear, handFor } from './gear';
import type { BodyData } from './real/data';
import { fitBody } from './real/fit';
import { makeHulls } from './real/hull';
import { feminine, weightsOf } from './real/shape';
import { smoothNormals } from './real/tessellate';
import { skinMesh } from './real/skin';
import { type FaceMap, head, solidEyes, type Tones } from './head';
import { hair } from './hair';
import { mixHex, shade } from './color';
import { coversHair, girth, hat, outfit } from './outfit';
import type { HumanoidLook, SkinTexture } from './types';

export type Detail = 'preview' | 'board';

/** Everything needed to build one figure, as plain data. Runs without a DOM, so a worker can do it. */
export interface Recipe {
  input: SculptInput;
  frame: Frame;
  /** Where the painted face goes, or nothing for helmets and faceless heads. */
  face?: { map: FaceMap; drape: DrapeData };
  /** Real eyeballs, left and right, when the head is a real one. */
  eyes?: (Pick<BeastEye, 'at' | 'r'> & Partial<BeastEye>)[];
  /** A helmet or mask hides the whole head. */
  covered: boolean;
  carry: { main: Carry; off: Carry };
  /** Bones that swing by themselves, from root to tip. */
  chains: { tail: string[]; cape: string[]; wings: string[] };
  height: number;
  radius: number;
  /** Where a figure with real skin wears underwear, because it has no clothes there. */
  under?: { torso: boolean; hips: boolean };
}

const TEXTURE: Record<SkinTexture, Pick<Look, 'rough' | 'tex' | 'metal'>> = {
  skin: { rough: 0.56, tex: 'none' },
  scales: { rough: 0.42, tex: 'fine-scales' },
  fur: { rough: 0.9, tex: 'fur' },
  feathers: { rough: 0.8, tex: 'down' },
  stone: { rough: 0.86, tex: 'stone' },
  bark: { rough: 0.88, tex: 'bark' },
  metal: { rough: 0.36, metal: 0.9, tex: 'metal' },
  wood: { rough: 0.6, tex: 'wood' },
  slime: { rough: 0.16, tex: 'slime' },
};

export function tones(look: HumanoidLook): Tones {
  const s = look.skin;
  // Amphibians are wet, but their skin has a grain. Slime alone would look like glass.
  const t = look.head.shape === 'frog' && s.texture === 'slime' ? { rough: 0.34, tex: 'leather' as const } : TEXTURE[s.texture];
  const pattern = s.pattern === 'cracks' || s.pattern === 'runes' ? s.glow : 0;
  return {
    skin: { color: s.color, ...t },
    second: { color: s.second, ...t, glow: pattern },
    flesh: { color: mixHex(s.color, '#c0525f', 0.55), rough: 0.5 },
    dark: { color: mixHex(shade(s.color, 0.25), '#1a1210', 0.6), rough: 0.7 },
    horn: { color: look.head.hornColor, rough: 0.42 },
    claw: { color: mixHex(look.head.hornColor, '#241c18', 0.62), rough: 0.36 },
  };
}

/** Markings: bands, spots, cracks and runes, painted onto the skin of body, hands and head. */
function markings(look: HumanoidLook, f: Frame, t: Tones, fine: boolean): Shape[] {
  const out: Shape[] = [];
  const kind = look.skin.pattern;
  if (kind === 'none') return out;
  const T = f.T;
  const rnd = seeded(look.seed + 3);
  const c = { ...t.second, op: 'paint' as const };
  const [cx, cy, cz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const onTrunk = (a: number, y: number): V3 => {
    const g = girth(f, y);
    const k = Math.cos(a);
    return [Math.sin(a) * g.x, y, k * (k > 0 ? g.front : g.back)];
  };
  const soft = 0.012 * T;
  switch (kind) {
    case 'belly':
      out.push(
        {
          ...c,
          layer: 'body',
          kind: 'ball',
          at: [0, lerp(f.waistY, f.chestY, 0.3), f.chestW * 1.05],
          r: [f.chestW * 0.74, 0.24 * f.B, f.chestW * 0.86],
          bone: 'spine',
          blend: soft * 1.4,
        },
        {
          ...c,
          layer: 'body',
          kind: 'limb',
          a: add3(f.hip, [-0.03 * T, -0.03 * f.B, 0.008]),
          b: add3(f.knee, [-0.03 * T, 0, 0]),
          ra: 0.03 * T,
          rb: 0.018 * T,
          bone: 'thigh.L',
          blend: soft,
          mirror: true,
        },
        {
          ...c,
          layer: 'head',
          kind: 'limb',
          a: [0, f.neckY - 0.03 * T, 0.09 * T],
          b: p(0, -0.86, 0.5),
          ra: 0.05 * T,
          rb: 0.4 * rx,
          bone: 'neck',
          blend: soft,
        },
      );
      break;
    case 'stripes': {
      const n = fine ? 5 : 4;
      for (let i = 0; i < n; i++) {
        const y = lerp(f.waistY - 0.03 * f.B, f.shoulderY, (i + 0.4) / n);
        for (const m of [1, -1]) {
          const a = onTrunk(m * 1.25, y);
          const b = onTrunk(m * 2.2, y + 0.018 * f.B);
          const e = onTrunk(Math.PI * m * 0.98, y - 0.004 * f.B);
          out.push({
            ...c,
            layer: 'body',
            kind: 'tube',
            pts: [a, b, e],
            r: [0.002 * T, 0.013 * T, 0.009 * T],
            bone: 'spine',
            blend: 0.004 * T,
          });
        }
      }
      for (const t0 of [0.28, 0.46, 0.68, 0.84]) {
        const q = mix3(f.shoulder, f.wrist, t0);
        out.push({
          ...c,
          layer: 'body',
          kind: 'cone',
          a: add3(q, f.armDir, -0.008 * T),
          b: add3(q, f.armDir, 0.01 * T),
          ra: 0.075 * T,
          rb: 0.075 * T,
          bone: 'upper.L',
          blend: 0.004 * T,
          mirror: true,
        });
      }
      for (const t0 of [0.3, 0.62, 0.86]) {
        const q = mix3(f.hip, f.knee, t0);
        out.push({
          ...c,
          layer: 'body',
          kind: 'cone',
          a: add3(q, [0, 0.01 * T, 0]),
          b: add3(q, [0, -0.01 * T, 0]),
          ra: 0.09 * T,
          rb: 0.09 * T,
          bone: 'thigh.L',
          blend: 0.004 * T,
          mirror: true,
        });
      }
      for (const [y, w] of [
        [0.86, 0.5],
        [0.62, 0.36],
      ] as const) {
        out.push({
          ...c,
          layer: 'head',
          kind: 'tube',
          pts: [p(w, y, 0.52), p(0, y + 0.16, 0.46), p(-w, y, 0.52)],
          r: [0.01 * rx, 0.055 * rx, 0.01 * rx],
          bone: 'head',
          blend: 0.03 * rx,
        });
      }
      for (const y of [0.08, -0.2]) {
        out.push({
          ...c,
          layer: 'head',
          kind: 'tube',
          pts: [p(1.05, y + 0.1, -0.1), p(0.98, y, 0.3), p(0.72, y - 0.06, 0.72)],
          r: [0.07 * rx, 0.06 * rx, 0.005 * rx],
          bone: 'head',
          blend: 0.03 * rx,
          mirror: true,
        });
      }
      break;
    }
    case 'spots':
    case 'speckles': {
      const small = kind === 'speckles';
      const n = (small ? 34 : 20) * (fine ? 1 : 0.6);
      const size = small ? 0.0075 : 0.017;
      for (let i = 0; i < n; i++) {
        const y = lerp(f.pelvisY, f.shoulderY, rnd());
        const a = (rnd() * 1.6 + (small ? 0.4 : 1.1)) * (i % 2 ? 1 : -1);
        out.push({
          ...c,
          layer: 'body',
          kind: 'ball',
          at: onTrunk(a, y),
          r: size * T * (0.6 + rnd() * 0.9),
          bone: 'spine',
          blend: 0.004 * T,
        });
      }
      for (let i = 0; i < n * 0.5; i++) {
        const t0 = rnd();
        const a = rnd() * 6.28;
        const q = mix3(f.shoulder, f.wrist, t0);
        out.push({
          ...c,
          layer: 'body',
          kind: 'ball',
          at: add3(q, [Math.cos(a), 0.2, Math.sin(a)], f.rUpper * 0.95),
          r: size * T * (0.5 + rnd() * 0.6),
          bone: 'upper.L',
          blend: 0.004 * T,
          mirror: true,
        });
        const l = mix3(f.hip, f.knee, rnd() * 1.1);
        out.push({
          ...c,
          layer: 'body',
          kind: 'ball',
          at: add3(l, [Math.cos(a), 0, Math.sin(a)], f.rThigh * 0.92),
          r: size * T * (0.6 + rnd() * 0.8),
          bone: 'thigh.L',
          blend: 0.004 * T,
          mirror: true,
        });
      }
      for (let i = 0; i < (small ? 14 : 8); i++) {
        const a = 0.9 + rnd() * 1.9;
        const e = 0.1 + rnd() * 1.1;
        const m = i % 2 ? 1 : -1;
        out.push({
          ...c,
          layer: 'head',
          kind: 'ball',
          at: p(m * Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)),
          r: (small ? 0.06 : 0.13) * rx * (0.6 + rnd() * 0.8),
          bone: 'head',
          blend: 0.03 * rx,
        });
      }
      break;
    }
    case 'patches':
      for (const [a, y, r] of [
        [2.4, 0.75, 0.085],
        [-1.5, 0.35, 0.075],
        [-2.6, 0.95, 0.06],
        [0.9, 0.12, 0.07],
      ] as const) {
        out.push({
          ...c,
          layer: 'body',
          kind: 'ball',
          at: onTrunk(a, lerp(f.pelvisY, f.shoulderY, y)),
          r: [r * T, r * 1.3 * T, r * T],
          rot: [0, 0, a],
          bone: 'spine',
          blend: 0.006 * T,
        });
      }
      out.push(
        {
          ...c,
          layer: 'body',
          kind: 'ball',
          at: add3(mix3(f.shoulder, f.wrist, 0.42), [0.02 * T, 0, 0]),
          r: [0.045 * T, 0.07 * T, 0.05 * T],
          bone: 'upper.L',
          blend: 0.006 * T,
        },
        {
          ...c,
          layer: 'body',
          kind: 'ball',
          at: [-f.knee[0] - 0.03 * T, lerp(f.hip[1], f.knee[1], 0.6), 0.02 * T],
          r: [0.05 * T, 0.08 * T, 0.06 * T],
          bone: 'thigh.R',
          blend: 0.006 * T,
        },
        {
          ...c,
          layer: 'head',
          kind: 'ball',
          at: p(0.62, 0.42, 0.6),
          r: [0.56 * rx, 0.5 * ry, 0.5 * rz],
          bone: 'head',
          blend: 0.05 * rx,
        },
        {
          ...c,
          layer: 'head',
          kind: 'ball',
          at: p(-0.8, 0.5, -0.4),
          r: [0.6 * rx, 0.4 * ry, 0.5 * rz],
          bone: 'head',
          blend: 0.05 * rx,
        },
      );
      break;
    case 'socks':
      for (const layer of ['body', 'hands']) {
        const q = mix3(f.shoulder, f.wrist, 0.72);
        out.push({
          ...c,
          layer,
          kind: 'cone',
          a: q,
          b: add3(q, f.armDir, 0.6 * T),
          ra: 0.12 * T,
          rb: 0.12 * T,
          bone: 'fore.L',
          blend: 0.014 * T,
          mirror: true,
        });
      }
      out.push({
        ...c,
        layer: 'body',
        kind: 'cone',
        a: mix3(f.knee, f.ankle, 0.3),
        b: [f.ankle[0], -0.05 * T, 0.03 * T],
        ra: 0.14 * T,
        rb: 0.16 * T,
        bone: 'shin.L',
        blend: 0.014 * T,
        mirror: true,
      });
      break;
    case 'mask':
      out.push(
        {
          ...c,
          layer: 'head',
          kind: 'ball',
          at: p(0.42, 0.06, 0.9),
          r: [0.42 * rx, 0.3 * ry, 0.5 * rz],
          rot: [0, 0, -0.25],
          bone: 'head',
          blend: 0.05 * rx,
          mirror: true,
        },
        {
          ...c,
          layer: 'body',
          kind: 'ball',
          at: [0, f.chestY, -f.chestW],
          r: [f.chestW * 0.5, 0.2 * f.B, f.chestW * 0.7],
          bone: 'chest',
          blend: soft,
        },
      );
      break;
    case 'cracks': {
      const crack = (
        layer: string,
        bone: string,
        from: V3,
        step: (i: number, prev: V3) => V3,
        n: number,
        r: number,
      ) => {
        const pts: V3[] = [from];
        for (let i = 1; i < n; i++) pts.push(step(i, pts[i - 1]!));
        out.push({
          ...c,
          layer,
          kind: 'tube',
          pts,
          r: pts.map((_, i) => r * (1 - (i / n) * 0.75)),
          bone,
          blend: 0.004 * T,
        });
      };
      const w = 0.0058 * T;
      const lines = fine ? 9 : 6;
      for (let i = 0; i < lines; i++) {
        let a = (i / lines) * Math.PI * 2 + rnd() * 0.5;
        let y = lerp(f.waistY, f.shoulderY, 0.2 + rnd() * 0.75);
        crack(
          'body',
          'spine',
          onTrunk(a, y),
          () => {
            a += (rnd() - 0.5) * 0.8;
            y -= (0.02 + rnd() * 0.03) * f.B;
            return onTrunk(a, y);
          },
          5,
          w,
        );
      }
      for (const m of [1, -1]) {
        for (const [from, to, r, bone] of [
          [f.shoulder, f.wrist, f.rUpper, 'upper'],
          [f.hip, f.ankle, f.rThigh * 0.86, 'thigh'],
        ] as const) {
          for (let k = 0; k < 2; k++) {
            let a = rnd() * 6.28;
            const start = rnd() * 0.3 + k * 0.34;
            const point = (t0: number): V3 => {
              const q = mix3(from as V3, to as V3, t0);
              const rr = r * lerp(1, 0.62, t0);
              return [
                m * (q[0] + Math.cos(a) * rr),
                q[1] + (bone === 'upper' ? Math.cos(a) * rr * 0.6 : 0),
                q[2] + Math.sin(a) * rr,
              ];
            };
            crack(
              'body',
              `${bone}.${m === 1 ? 'L' : 'R'}`,
              point(start),
              (i) => {
                a += (rnd() - 0.5) * 1.3;
                return point(Math.min(1, start + i * 0.09));
              },
              5,
              w,
            );
          }
        }
      }
      for (const m of [1, -1]) {
        crack(
          'head',
          'head',
          p(m * 0.86, 0.5, 0.3),
          (i) =>
            p(m * (0.86 - i * 0.05 + rnd() * 0.1), 0.5 - i * 0.24, 0.42 + i * 0.05 + rnd() * 0.08),
          5,
          0.05 * rx,
        );
        crack(
          'head',
          'head',
          p(m * 0.3, 0.92, 0.45),
          (i) => p(m * (0.3 + rnd() * 0.16), 0.92 - i * 0.1, 0.45 + i * 0.13),
          4,
          0.045 * rx,
        );
      }
      break;
    }
    case 'runes': {
      const w = 0.0056 * T;
      const y0 = f.chestY + 0.02 * f.B;
      const line = (layer: string, bone: string, pts: V3[], r = w) =>
        out.push({ ...c, layer, kind: 'tube', pts, r: pts.map(() => r), bone, blend: 0.003 * T });
      line('body', 'chest', [
        onTrunk(0.05, y0 + 0.05 * f.B),
        onTrunk(0.5, y0 + 0.01 * f.B),
        onTrunk(0.05, y0 - 0.05 * f.B),
        onTrunk(-0.5, y0 + 0.01 * f.B),
        onTrunk(-0.05, y0 + 0.05 * f.B),
      ]);
      line('body', 'chest', [onTrunk(0, y0 + 0.08 * f.B), onTrunk(0, y0 - 0.1 * f.B)]);
      for (const m of [1, -1]) {
        line('body', 'spine', [
          onTrunk(m * 0.7, y0 - 0.05 * f.B),
          onTrunk(m * 0.95, f.waistY + 0.03 * f.B),
          onTrunk(m * 0.55, f.waistY - 0.01 * f.B),
        ]);
        for (const t0 of [0.2, 0.36, 0.62, 0.78]) {
          const q = mix3(f.shoulder, f.wrist, t0);
          out.push({
            ...c,
            layer: 'body',
            kind: 'cone',
            a: add3([m * q[0], q[1], 0], [m * f.armDir[0], f.armDir[1], 0], -0.0042 * T),
            b: add3([m * q[0], q[1], 0], [m * f.armDir[0], f.armDir[1], 0], 0.0042 * T),
            ra: 0.08 * T,
            rb: 0.08 * T,
            bone: `upper.${m === 1 ? 'L' : 'R'}`,
            blend: 0.002 * T,
          });
        }
        const side = (t0: number, z: number): V3 => {
          const q = mix3(f.hip, f.knee, t0);
          return [m * (q[0] + f.rThigh * 0.86), q[1], z * T];
        };
        line('body', `thigh.${m === 1 ? 'L' : 'R'}`, [
          side(0.2, 0),
          side(0.45, 0.024),
          side(0.7, 0),
          side(0.45, -0.024),
          side(0.2, 0),
        ]);
        line(
          'head',
          'head',
          [p(m * 0.8, -0.1, 0.62), p(m * 0.7, -0.3, 0.72), p(m * 0.78, -0.5, 0.56)],
          0.045 * rx,
        );
        line(
          'head',
          'head',
          [p(m * 0.62, 0.52, 0.66), p(m * 0.36, 0.66, 0.72), p(m * 0.2, 0.54, 0.86)],
          0.04 * rx,
        );
      }
      line('head', 'head', [p(0, 0.44, 1.0), p(0, 0.78, 0.76)], 0.05 * rx);
      break;
    }
    case 'plates': {
      const seam = (layer: string, bone: string, a: V3, b: V3, r: number) =>
        out.push({ ...c, layer, kind: 'cone', a, b, ra: r, rb: r, bone, blend: 0.0015 * T });
      for (const y of [f.waistY - 0.02 * f.B, f.waistY + 0.035 * f.B, f.waistY + 0.09 * f.B])
        seam('body', 'spine', [0, y - 0.003 * T, 0], [0, y + 0.003 * T, 0], 0.4 * T);
      for (const m of [1, -1]) {
        for (const t0 of [0.16, 0.44, 0.56, 0.92]) {
          const q = mix3(f.shoulder, f.wrist, t0);
          const at: V3 = [m * q[0], q[1], 0];
          const d: V3 = [m * f.armDir[0], f.armDir[1], 0];
          seam('body', 'upper.L', add3(at, d, -0.004 * T), add3(at, d, 0.004 * T), 0.085 * T);
        }
      }
      for (const y of [
        lerp(f.hip[1], f.knee[1], 0.35),
        f.knee[1] + 0.045 * T,
        f.knee[1] - 0.045 * T,
        f.ankle[1] + 0.05 * T,
      ]) {
        out.push({
          ...c,
          layer: 'body',
          kind: 'cone',
          a: [f.knee[0], y - 0.004 * T, 0],
          b: [f.knee[0], y + 0.004 * T, 0],
          ra: 0.1 * T,
          rb: 0.1 * T,
          bone: 'thigh.L',
          blend: 0.0015 * T,
          mirror: true,
        });
      }
      out.push({
        ...c,
        layer: 'body',
        kind: 'limb',
        a: [0, f.waistY + 0.09 * f.B, f.chestW],
        b: [0, f.neckY, f.chestW * 0.5],
        ra: 0.004 * T,
        rb: 0.004 * T,
        scale: [1, 1, 12],
        bone: 'chest',
        blend: 0.0015 * T,
      } as Shape);
      break;
    }
  }
  return out;
}

/**
 * With `body` the figure has real anatomy under its clothes. Without it everything is sculpted from simple shapes.
 * With `strandy` the hair is left out, because strands will grow there (see `real/strands.ts`).
 */
export function humanoidRecipe(look: HumanoidLook, detail: Detail, body?: BodyData, strandy = false, solid = false): Recipe {
  const fine = detail === 'preview';
  const realHead = body !== undefined && look.head.shape === 'human';
  const realHands = body !== undefined && (realHead || ['shade', 'mushroom', 'ape', 'cow', 'wolf', 'rat', 'skull', 'insect'].includes(look.head.shape));
  const realLegs = body !== undefined && look.extras.legs === 'human';
  const fit = body && fitBody(body, look, weightsOf(look), { left: look.gear.main === 'lute' ? 'cradle' : handFor(look.gear.off), right: handFor(look.gear.main) });
  const f = fit?.frame ?? measure(look);
  if (body && fit) {
    const [from, to] = body.ranges.body;
    const flat = Array.from(fit.position.subarray(from * 3, to * 3));
    const faces: number[] = [];
    const q = body.quads.body!;
    for (let i = 0; i < q.length; i += 4) faces.push(q[i]! - from, q[i + 1]! - from, q[i + 2]! - from, q[i]! - from, q[i + 2]! - from, q[i + 3]! - from);
    f.hulls = makeHulls(body, fit.position, smoothNormals(flat, faces), f, fine, look.seed);
  }
  const T = f.T;
  const t = tones(look);
  const beastLegs = look.extras.legs;
  const clothes = outfit(look, f, fine);
  const cap = hat(look, f, fine);
  const bare: HumanoidLook = cap.hidesFace
    ? {
        ...look,
        head: { ...look.head, ears: 'none', horns: look.head.horns },
        hair: { ...look.hair, style: 'bald', beard: 'none' },
      }
    : strandy
      ? { ...look, hair: { ...look.hair, style: 'bald', beard: 'none' } }
      : look;
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const bones: Bone[] = [...skeleton(f), ...clothes.bones];
  const { cover } = clothes;

  // Skin under the clothes is only modelled where it can be seen.
  if (!body && !cover.torso) shapes.push(...torso(f, t.skin), ...traps(f, t.skin));
  if (!body && cover.arms < 0.88) shapes.push(...arms(f, t.skin, { from: cover.arms, to: 0.96 }));
  if (!realLegs && cover.legs < 0.95)
    shapes.push(...legs(f, t.skin, { from: cover.legs, to: 1, shape: beastLegs }));
  if (!realLegs && !cover.feet) {
    const furry = beastLegs === 'hooves';
    const foot = feet(f, t.skin, furry ? { ...t.claw, rough: 0.3 } : t.claw, beastLegs, fine);
    shapes.push(...foot.shapes);
    solids.push(...foot.solids);
    if (beastLegs === 'hooves') {
      // Shaggy hair over the hooves.
      shapes.push({
        ...t.skin,
        tex: 'fur',
        rough: 0.92,
        layer: 'body',
        kind: 'cone',
        a: [f.toe[0], 0.05 * T, 0.006],
        b: [f.ankle[0], f.ankle[1] * 0.7, -0.02 * T],
        ra: f.rAnkle * 1.95,
        rb: f.rAnkle * 1.2,
        round: 0.012 * T,
        bone: 'foot.L',
        blend: 0.03 * T,
        mirror: true,
      });
    }
  }
  if (beastLegs === 'bird') {
    // Feathers end above the ankle. Below, the legs have the colour of the beak.
    shapes.push({
      ...t.horn,
      layer: 'body',
      op: 'paint',
      kind: 'cone',
      a: mix3(f.knee, f.ankle, 0.42),
      b: [f.ankle[0], -0.06 * T, 0.04 * T],
      ra: 0.09 * T,
      rb: 0.26 * T,
      bone: 'shin.L',
      blend: 0.006 * T,
      mirror: true,
    });
  }
  // Furry legs on top of bare skin.
  if (beastLegs === 'hooves' && look.skin.texture === 'skin') {
    const fur: Look = { color: look.hair.color, rough: 0.92, tex: 'fur' };
    for (const s of shapes)
      if (s.layer === 'body' && /thigh|shin|foot/.test(s.bone)) Object.assign(s, fur);
  }
  const g = gear(look, f, fine);
  const glove = cover.gloves;
  const paw =
    ['cat', 'wolf', 'rat', 'dragon', 'lizard', 'cow', 'ape'].includes(look.head.shape) ||
    look.skin.texture === 'scales';
  const hand = hands(f, glove ?? t.skin, {
    left: g.left,
    right: g.right,
    fingers: ['frog', 'turtle', 'dragon', 'lizard', 'penguin', 'duck', 'owl', 'machine', 'cat'].includes(
      look.head.shape,
    )
      ? 3
      : 4,
    ...(paw && !glove && look.head.shape !== 'ape' ? { claws: t.claw } : {}),
    web: look.head.shape === 'frog' && !glove,
    puff: glove ? 0.003 * T : 0,
    fine,
  });
  if (!realHands) {
    shapes.push(...hand.shapes);
    solids.push(...hand.solids);
  }

  const top = head(bare, f, t, fine, realHead && fit ? { lip: fit.lip } : undefined);
  shapes.push(...top.shapes);
  solids.push(...top.solids);
  const sight = cap.hidesFace ? undefined : realHead ? fit?.eyes : top.eyes;
  if (solid && sight) solids.push(...solidEyes(sight, look, true));
  const under = coversHair(look.outfit.hat);
  const locks = hair(bare, f, fine, under, look.outfit.hat === 'hood');
  shapes.push(...locks.shapes);
  if (under && look.outfit.hat !== 'hood' && locks.shapes.some((s) => s.layer === 'hair')) {
    // Nothing may poke through the hat.
    shapes.push({
      color: look.hair.color,
      layer: 'hair',
      op: 'cut',
      kind: 'box',
      at: [0, f.skull[1] + f.skullR[1] * 1.42, 0],
      size: [f.skullR[0] * 4, f.skullR[1] * 2, f.skullR[2] * 4],
      round: 0,
      bone: 'head',
      blend: 0.01 * T,
    });
  }
  shapes.push(...cap.shapes);
  solids.push(...locks.solids, ...cap.solids, ...g.solids);

  const extra = [
    tail(look, f, t, fine),
    wings(look, f, t, fine),
    shell(look, f, t, fine),
    bits(look, f, t, fine, top.settle),
  ];
  const all = parts();
  for (const e of extra) {
    all.bones.push(...e.bones);
    all.shapes.push(...e.shapes);
    all.solids.push(...e.solids);
  }
  bones.push(...all.bones);
  shapes.push(...clothes.shapes, ...all.shapes, ...markings(look, f, t, fine));
  solids.push(...clothes.solids, ...all.solids);

  // Everything that touches the ground is flat underneath.
  const layers = new Set(shapes.map((s) => s.layer ?? 'body'));
  for (const layer of ['body', 'boots.L', 'boots.R', 'hoof']) {
    if (layers.has(layer)) {
      shapes.push({
        color: '#000000',
        layer,
        op: 'cut',
        kind: 'box',
        at: [0, -0.5 * T, 0],
        size: [4 * T, T, 4 * T],
        round: 0,
        bone: 'root',
        blend: 0,
      });
    }
  }

  const size = clamp(T, 0.42, 2.6) ** 0.8;
  const cell = (fine ? 0.0104 : 0.021) * size;
  const small = (fine ? 0.0074 : 0.0155) * size;
  // Animal heads have lips, nostrils and folds that a coarse grid would lose.
  const head0 = isBeast(look.head.shape) || look.head.shape === 'skull' ? (fine ? 0.005 : 0.0092) * size : small;
  const input: SculptInput = {
    bones,
    shapes,
    solids,
    cell,
    cells: {
      head: head0,
      jaw: head0,
      nose: top.eyes ? 0.0036 * size : head0,
      beak: head0,
      hands: (fine ? 0.0056 : 0.0135) * size,
      hat: small * 1.15,
      cuff: small * 1.15,
      hair: small * 1.2,
      knot: small * 1.2,
      beard: small,
      spade: small,
      hoof: small * 1.2,
      collar: small * 1.1,
      scarf: small * 1.2,
      'boots.L': cell * 0.92,
      'boots.R': cell * 0.92,
      plate: cell * 0.9,
      mantle: cell * 1.1,
      under: cell * 1.25,
      trousers: cell * 1.15,
      sleeve: cell * 1.1,
    },
    weld: 0.055 * T,
    beneath: { under: ['trousers', 'shirt', 'plate'] },
    ...(body && fit
      ? {
          skin: (boneIndex: (name: string) => number) =>
            skinMesh(
              body,
              fit,
              look,
              {
                skin: t.skin,
                ...(glove ? { gloves: glove } : {}),
                glovePuff: 0.0035 * T,
                head: realHead,
                hands: realHands,
                legs: realLegs,
                bareTorso: !cover.torso,
                bareHips: cover.legs < 0.3,
              },
              f,
              fine,
              fit.blink,
              boneIndex,
            ),
          loose: ['hair', 'beard', 'knot', 'spade'],
          tuck: fine ? { reach: 0.016 * T, below: 0.004 * T } : { reach: 0.024 * T, below: 0.008 * T, drop: 0.004 * T },
        }
      : {}),
  };

  const map = top.face;
  let face: Recipe['face'];
  if (!map.none && !cap.hidesFace && !realHead) {
    const n = fine ? 44 : 16;
    face = {
      map,
      drape: drape(
        top.shapes.filter((s) => (s.layer ?? 'body') === 'head'),
        {
          x: [map.cx - map.half, map.cx + map.half],
          y: [map.cy - map.half, map.cy + map.half],
          z: map.z,
          nu: n,
          nv: n,
          lift: (fine ? 0.0022 : 0.0045) * T,
        },
      ),
    };
  }
  const chain = (prefix: string) =>
    bones.filter((b) => b.name.startsWith(prefix)).map((b) => b.name);
  // The volumes have done their work. They are too big to send around.
  delete f.hulls;
  return {
    input,
    frame: f,
    ...(face ? { face } : {}),
    covered: cap.hidesFace,
    carry: {
      main: CARRY[look.gear.main],
      off: look.gear.main === 'lute' ? 'empty' : CARRY[look.gear.off],
    },
    chains: { tail: chain('tail'), cape: chain('cape'), wings: chain('wing') },
    ...(sight && !solid ? { eyes: sight } : {}),
    height: f.H,
    ...(body ? { under: { torso: !cover.torso && feminine(look) > 0.3, hips: cover.legs < 0.3 } } : {}),
    radius: clamp(Math.max(f.shoulder[0] * 1.5, 0.22 * T), 0.16, 1.2),
  };
}
