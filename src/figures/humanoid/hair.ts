import { seeded } from '@/core/random';
import {
  type Look,
  orb,
  place,
  type RawGeometry,
  type Shape,
  type Solid,
  sweep,
  type V3,
} from '../sculpt';
import { linearRgb } from '../sculpt/field';
import { add3 } from './body';
import { clamp, type Frame } from './frame';
import type { HumanoidLook } from './types';

const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

interface Lock {
  /** Around the head: 0 is the front, a quarter turn is the left ear, half a turn the back. */
  az: number;
  /** Up the head: 0 is ear height, a quarter turn is the crown. */
  el: number;
  len: number;
  w: number;
  /** Direction the hair is combed, in head axes. */
  flow?: V3;
  /** How fast it gives in to gravity. */
  drop?: number;
  /** Stands out from the head at the root. */
  lift?: number;
  wave?: number;
  flat?: number;
  /** Bends the tip, away from (+) or toward (-) the head. */
  flip?: number;
  /** Falls close to the neck and behind the shoulders. */
  hug?: boolean;
}

export function hair(
  look: HumanoidLook,
  f: Frame,
  fine: boolean,
  underHat: boolean,
  underHood = false,
): { shapes: Shape[]; solids: Solid[] } {
  const shapes: Shape[] = [];
  const solids: Solid[] = [];
  const style = look.hair.style;
  const rnd = seeded(look.seed + 11);
  const [cx, cy, cz] = f.skull;
  const [rx, ry, rz] = f.skullR;
  const p = (x: number, y: number, z: number): V3 => [cx + x * rx, cy + y * ry, cz + z * rz];
  const magic = style === 'flame' || style === 'water' || style === 'cloud';
  const coat: Look = {
    color: look.hair.color,
    rough: style === 'water' ? 0.12 : style === 'cloud' ? 0.95 : 0.46,
    tex: magic ? 'none' : 'hair',
    glow: style === 'flame' ? 0.85 : style === 'water' ? 0.12 : style === 'cloud' ? 0.08 : 0,
  };
  const tips = look.hair.tips;
  const base = linearRgb(look.hair.color);
  const end = linearRgb(tips || look.hair.color);
  /** Colours a lock from its root toward its tip. */
  const tint = (g: RawGeometry, root: V3, len: number): RawGeometry => {
    if (!tips) return g;
    const color: number[] = [];
    for (let i = 0; i < g.position.length; i += 3) {
      const d =
        Math.hypot(
          g.position[i]! - root[0],
          g.position[i + 1]! - root[1],
          g.position[i + 2]! - root[2],
        ) / len;
      const t = clamp((d - 0.35) / 0.55);
      for (let k = 0; k < 3; k++) color.push(1 + (end[k]! / Math.max(0.004, base[k]!) - 1) * t);
    }
    return { ...g, color };
  };
  const sides = fine ? 7 : 5;
  const put = (geo: RawGeometry, more: Partial<Solid> = {}) =>
    solids.push({ ...coat, bone: 'head', geo, ...more });

  /** Pushes a point out of the head, neck and shoulders. */
  const collide = (q: V3, gap: number): V3 => {
    let [x, y, z] = q;
    const e = Math.hypot(
      (x - cx) / (rx * 1.02 + gap),
      (y - cy - 0.06 * ry) / (ry * 0.98 + gap),
      (z - cz) / (rz * 1.02 + gap),
    );
    if (e < 1) {
      x = cx + (x - cx) / e;
      y = cy + 0.06 * ry + (y - cy - 0.06 * ry) / e;
      z = cz + (z - cz) / e;
    }
    // Shoulders and back.
    const by = f.chestY;
    const b = Math.hypot(
      x / (f.shoulder[0] * 1.12 + gap),
      (y - by) / (0.168 * f.B + gap),
      z / (f.chestW * 0.98 + gap),
    );
    if (b < 1) {
      const push = z <= 0.01 ? -1 : 1;
      const room = Math.sqrt(
        Math.max(
          0,
          1 - (x / (f.shoulder[0] * 1.12 + gap)) ** 2 - ((y - by) / (0.168 * f.B + gap)) ** 2,
        ),
      );
      z = push * room * (f.chestW * 0.98 + gap);
    }
    return [x, y, z];
  };

  /** On a snouted head the eyes sit where a fringe would hang, so front hair is combed back. */
  const snouted = !['human', 'shade', 'insect', 'mushroom', 'skull', 'ape'].includes(
    look.head.shape,
  );
  // Nothing grows through a hat.
  const under = p(0, 0.5, 0)[1];
  const lock = (given: Lock, from?: V3) => {
    let o = given;
    if (underHat && (from ? from[1] > under : o.el > 0.62)) return;
    // Locks that would start inside the brim start just below it.
    if (underHat && !from) o = { ...o, el: Math.min(o.el, 0.28) };
    if (snouted && !from && Math.cos(o.az) > 0.3 && o.el < 1.02) {
      if (o.el < 0.5) return;
      o = { ...o, el: 1.06, len: o.len * 0.72, flow: [Math.sin(o.az), 0.55, -0.7], drop: 0.24 };
    }
    const n: V3 = [
      Math.sin(o.az) * Math.cos(o.el),
      Math.sin(o.el),
      Math.cos(o.az) * Math.cos(o.el),
    ];
    const root = from ?? p(n[0] * 1.0, n[1] * 0.98 + 0.06, n[2] * 1.0);
    const flow = norm(o.flow ?? [n[0] * 0.5, -0.4, n[2] * 0.5]);
    const lift = o.lift ?? 0.25;
    let d = norm([flow[0] + n[0] * lift, flow[1] + n[1] * lift, flow[2] + n[2] * lift]);
    const steps = 5;
    const step = (o.len * rx) / steps;
    const pts: V3[] = [add3(root, n, -0.05 * rx)];
    let q = root;
    const drop = o.drop ?? 0.45;
    const phase = rnd() * 6;
    for (let i = 0; i < steps; i++) {
      const g = drop * (0.5 + i * 0.35);
      d = norm([d[0] * (1 - g * 0.3), d[1] - g, d[2] * (1 - g * 0.3)]);
      q = add3(q, d, step);
      if (o.wave)
        q = add3(q, [
          Math.cos(phase + i * 1.9) * o.wave * rx,
          0,
          Math.sin(phase + i * 1.9) * o.wave * rx * 0.6,
        ]);
      if (o.flip && i >= steps - 2) q = add3(q, [n[0], 0.4, n[2]], o.flip * rx * 0.3);
      if (o.hug && q[1] < cy - 0.05 * ry) {
        const side = (q[0] - cx) / rx;
        const most = 1.04 - i * 0.03;
        q = [
          cx + Math.max(-most, Math.min(most, side)) * rx,
          q[1],
          Math.min(q[2], cz + (Math.abs(o.az) < 0.95 ? 0.5 : 0.12) * rz) -
            0.13 * rz * (n[2] > -0.6 ? 1 : 0.2),
        ];
      }
      q = collide(q, 0.05 * rx);
      pts.push(q);
    }
    const w = o.w * rx;
    const geo = sweep(pts, [w * 0.7, w, w * 1.04, w * 0.92, w * 0.62, w * 0.08], {
      sides,
      steps: fine ? 3 : 2,
      flat: o.flat ?? 0.5,
      up: n,
    });
    put(tint(geo, root, o.len * rx));
  };
  const jitter = (k: number) => (rnd() - 0.5) * 2 * k;

  /** The close-fitting layer under the locks. */
  const cap = (thick = 0.05, line = 0) => {
    const c = { ...coat, layer: 'hair', bone: 'head' };
    shapes.push({
      ...c,
      kind: 'ball',
      at: p(0, 0.17, -0.09),
      r: [(0.985 + thick) * rx, (0.85 + thick) * ry, (0.985 + thick) * rz],
      blend: 0,
    });
    shapes.push({
      ...c,
      kind: 'ball',
      at: p(0, -0.18, -0.28),
      r: [(0.8 + thick) * rx, 0.62 * ry, 0.74 * rz],
      blend: 0.2 * rx,
    });
    shapes.push({
      ...c,
      op: 'cut',
      kind: 'ball',
      at: p(0, -0.36 + line, 0.98),
      r: [0.94 * rx, 0.86 * ry, 0.86 * rz],
      blend: 0.05 * rx,
    });
    shapes.push({
      ...c,
      op: 'cut',
      kind: 'box',
      at: p(0, -1.02, 0),
      size: [4 * rx, 0.9 * ry, 4 * rz],
      round: 0.02 * rx,
      blend: 0.05 * rx,
    });
  };
  /** A shaved scalp: colour only. */
  const shaved = () => {
    const c = { ...coat, layer: 'head', bone: 'head', rough: 0.8 };
    shapes.push({
      ...c,
      op: 'paint',
      kind: 'ball',
      at: p(0, 0.36, -0.3),
      r: [1.3 * rx, 0.72 * ry, 1.02 * rz],
      blend: 0.12 * rx,
    });
  };
  const ring = (
    count: number,
    el: number,
    from: number,
    to: number,
    make: (az: number, i: number) => Partial<Lock> & { len: number },
  ) => {
    const n = fine ? count : Math.max(3, Math.round(count * 0.62));
    for (let i = 0; i < n; i++) {
      const az = from + ((to - from) * (i + 0.5)) / n + jitter(0.06);
      const o = make(az, i);
      lock({ az, el: el + jitter(0.05), w: 0.2, ...o });
    }
  };
  const FULL = Math.PI;

  // A hat hides the crown, so only hair that falls below it is worth making.
  const crown = !underHat;
  // A hood lies close all around, so all that shows of any hair is the edge above the forehead.
  const hidden = underHood ? style !== 'bald' : underHat && ['mohawk', 'crest', 'flame', 'crystals'].includes(style);
  switch (hidden ? 'short' : style) {
    case 'bald':
      break;
    case 'short':
      cap(0.06);
      if (crown)
        ring(9, 1.15, -FULL, FULL, () => ({
          len: 0.72,
          w: 0.24,
          flow: [0.2, -0.1, 0.6],
          lift: 0.3,
          drop: 0.3,
        }));
      ring(10, 0.72, -2.9, 2.9, (az) => ({
        len: 0.62,
        w: 0.22,
        flow: [Math.sin(az), -0.7, Math.cos(az) * 0.7 + 0.1],
        lift: 0.22,
      }));
      ring(9, 0.3, 1.5, 4.78, () => ({ len: 0.5, w: 0.19, lift: 0.12 }));
      if (crown)
        ring(6, 0.86, -0.75, 0.75, (az) => ({
          len: 0.55,
          w: 0.19,
          flow: [0.5 + az * 0.2, -0.35, 0.7],
          lift: 0.35,
          drop: 0.35,
        }));
      break;
    case 'messy':
    case 'spiky': {
      const s = style === 'spiky' ? 1 : 0.55;
      cap(0.07);
      if (crown) {
        ring(8, 1.2, -FULL, FULL, (az) => ({
          len: 0.72 + rnd() * 0.3,
          w: 0.23,
          flow: [Math.sin(az) + jitter(0.4), 0.7 * s, Math.cos(az) - 0.2],
          lift: 0.9,
          drop: 0.16,
        }));
        ring(11, 0.72, -FULL, FULL, (az) => ({
          len: 0.62 + rnd() * 0.36,
          w: 0.22,
          flow: [Math.sin(az) + jitter(0.3), 0.15 * s, Math.cos(az)],
          lift: 0.7,
          drop: 0.24,
        }));
      }
      ring(10, 0.28, 1.3, 4.98, (az) => ({
        len: 0.5 + rnd() * 0.25,
        w: 0.19,
        flow: [Math.sin(az), -0.5, Math.cos(az)],
        lift: 0.4,
        flip: 0.24,
      }));
      ring(6, 0.78, -0.8, 0.8, (az) => ({
        len: 0.6 + rnd() * 0.2,
        w: 0.17,
        flow: [az * 0.7 + jitter(0.4), -0.25, 0.6],
        lift: 0.5,
        drop: 0.5,
      }));
      break;
    }
    case 'swept':
    case 'undercut':
      if (style === 'undercut') shaved();
      else {
        cap(0.05);
        ring(10, 0.3, 1.3, 4.98, () => ({ len: 0.5, w: 0.19, lift: 0.12 }));
      }
      for (let i = 0; i < (fine ? 11 : 7); i++) {
        const t = i / (fine ? 10 : 6);
        lock(
          {
            az: -0.62 + t * 0.2,
            el: 0.98 - t * 0.02,
            len: 1.24 - Math.abs(t - 0.3) * 0.4,
            w: 0.23,
            flow: [0.95, 0.34, 0.42 - t * 1.3],
            lift: 0.62,
            drop: 0.36,
          },
          p(-0.42 + t * 0.1, 0.86 + 0.06 * Math.sin(t * 3), 0.52 - t * 1.05),
        );
      }
      break;
    case 'curly': {
      const c = { ...coat, layer: 'hair', bone: 'head' };
      cap(0.08);
      const n = fine ? 74 : 40;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const el = Math.asin(1 - 1.22 * u);
        const az = i * 2.39996 + jitter(0.2);
        const front = Math.cos(az) * Math.cos(el);
        if (front > 0.35 && el < 0.62) continue;
        if (el < -0.12 && front > -0.1) continue;
        const r = (0.2 + rnd() * 0.09) * rx;
        shapes.push({
          ...c,
          kind: 'ball',
          at: p(Math.sin(az) * Math.cos(el) * 1.06, Math.sin(el) * 0.96 + 0.1, front * 1.06 - 0.03),
          r,
          blend: 0.05 * rx,
        });
      }
      break;
    }
    case 'afro':
    case 'cloud': {
      const c = { ...coat, layer: 'hair', bone: 'head' };
      const big = style === 'cloud' ? 1.24 : 1.42;
      shapes.push({
        ...c,
        kind: 'ball',
        at: p(0, 0.3, -0.16),
        r: [big * rx, big * 0.92 * ry, big * rz],
        blend: 0,
      });
      const n = fine ? 52 : 26;
      for (let i = 0; i < n; i++) {
        const el = Math.asin(1 - 1.5 * ((i + 0.5) / n));
        const az = i * 2.39996;
        const r = (style === 'cloud' ? 0.32 + rnd() * 0.3 : 0.24 + rnd() * 0.08) * rx;
        shapes.push({
          ...c,
          kind: 'ball',
          at: p(
            Math.sin(az) * Math.cos(el) * big * 0.95,
            0.3 + Math.sin(el) * big * 0.88,
            -0.16 + Math.cos(az) * Math.cos(el) * big * 0.95,
          ),
          r,
          blend: 0.1 * rx,
        });
      }
      shapes.push({
        ...c,
        op: 'cut',
        kind: 'ball',
        at: p(0, -0.36, 1.02),
        r: [0.96 * rx, 0.94 * ry, 0.96 * rz],
        blend: 0.12 * rx,
      });
      shapes.push({
        ...c,
        op: 'cut',
        kind: 'box',
        at: p(0, -1.05, 0),
        size: [5 * rx, 0.9 * ry, 5 * rz],
        round: 0.02 * rx,
        blend: 0.12 * rx,
      });
      break;
    }
    case 'bob':
    case 'long':
    case 'wavy':
    case 'water': {
      const len = style === 'bob' ? 1.55 : style === 'long' ? 3.1 : 2.8;
      const wave = style === 'wavy' || style === 'water' ? 0.1 : 0.0;
      cap(0.06);
      if (crown)
        ring(10, 1.2, -FULL, FULL, (az) => ({
          len: 0.95,
          w: 0.27,
          flow: [Math.sin(az) + 0.1, -0.1, Math.cos(az) - 0.2],
          lift: 0.2,
          drop: 0.4,
        }));
      ring(15, 0.62, 0.95, 2 * FULL - 0.95, () => ({
        len: len + rnd() * 0.3,
        w: 0.27,
        lift: 0.18,
        hug: true,
        wave,
        flip: style === 'bob' ? -0.35 : 0.1,
      }));
      ring(12, 0.24, 1.25, 2 * FULL - 1.25, () => ({
        len: len * 0.9 + rnd() * 0.3,
        w: 0.24,
        lift: 0.1,
        hug: true,
        wave,
        flip: style === 'bob' ? -0.35 : 0.1,
      }));
      for (const s of [1, -1]) {
        for (const i of [0, 1, 2]) {
          lock({
            az: s * (0.5 + i * 0.22),
            el: 0.86 - i * 0.1,
            len: 0.85 + i * 0.42 * (style === 'bob' ? 0.6 : 1),
            w: 0.19,
            flow: [s * 1.1, -0.25, 0.42 - i * 0.1],
            lift: 0.3,
            drop: 0.52,
            wave: wave * 0.6,
          });
        }
      }
      break;
    }
    case 'ponytail':
    case 'topknot':
    case 'bun':
    case 'twintails': {
      cap(0.05, 0.03);
      const knots =
        style === 'twintails'
          ? [p(0.86, underHat ? 0.1 : 0.5, -0.42), p(-0.86, underHat ? 0.1 : 0.5, -0.42)]
          : // Under a hat the knot sits low, at the back of the neck.
            [underHat ? p(0, -0.12, -1.04) : style === 'ponytail' ? p(0, 0.5, -1.06) : p(0, 1.02, -0.42)];
      if (crown) {
        for (const k of knots) {
          const n = fine ? 13 : 7;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * FULL * 2;
            const from = p(
              Math.sin(a) * 0.92 * (knots.length > 1 ? 0.62 : 1) +
                (knots.length > 1 ? Math.sign(k[0]) * 0.3 : 0),
              0.24 + 0.46 * Math.max(0, Math.cos(a)),
              Math.cos(a) * 0.86 - 0.02,
            );
            const m: V3 = collide(
              [(from[0] + k[0]) / 2, (from[1] + k[1]) / 2 + 0.16 * ry, (from[2] + k[2]) / 2],
              0.07 * rx,
            );
            put(
              sweep([from, m, k], [0.12 * rx, 0.2 * rx, 0.09 * rx], {
                sides,
                steps: 4,
                flat: 0.45,
                up: norm(add3(m, f.skull, -1)),
              }),
            );
          }
        }
      }
      const strap: Look = { color: look.outfit.second, rough: 0.6, tex: 'cloth' };
      for (const k of knots) {
        const out = norm(add3(k, p(0, 0.2, 0), -1));
        if (style === 'bun' || style === 'topknot') {
          const r = style === 'bun' ? 0.44 : 0.3;
          shapes.push({
            ...coat,
            layer: 'knot',
            bone: 'head',
            kind: 'ball',
            at: add3(k, out, r * 0.7 * rx),
            r: [r * rx, r * 0.86 * rx, r * rx],
            blend: 0,
          });
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * FULL * 2;
            shapes.push({
              ...coat,
              layer: 'knot',
              bone: 'head',
              kind: 'ball',
              at: add3(add3(k, out, r * 0.75 * rx), [
                Math.cos(a) * r * 0.62 * rx,
                Math.sin(a * 2) * 0.05 * rx,
                Math.sin(a) * r * 0.62 * rx,
              ]),
              r: r * 0.52 * rx,
              blend: 0.02 * rx,
            });
          }
          solids.push({
            ...strap,
            bone: 'head',
            geo: place(orb([0.24 * rx, 0.09 * rx, 0.24 * rx], 6, 10), add3(k, out, 0.05 * rx)),
          });
        } else {
          solids.push({
            ...strap,
            bone: 'head',
            geo: place(orb(0.17 * rx, 6, 10), add3(k, out, 0.04 * rx)),
          });
          for (let i = 0; i < (fine ? 9 : 5); i++) {
            const a = (i / (fine ? 9 : 5)) * FULL * 2;
            lock(
              {
                az: Math.atan2(out[0], out[2]),
                el: 0.3,
                len: 2.1 + rnd() * 0.5,
                w: 0.2,
                flow: [out[0] + Math.cos(a) * 0.32, 0.5 + Math.sin(a) * 0.32, out[2]],
                lift: 0.4,
                drop: 0.5,
                wave: 0.02,
              },
              add3(k, out, 0.1 * rx),
            );
          }
        }
      }
      for (const s of [1, -1])
        lock({
          az: s * 0.62,
          el: 0.72,
          len: 0.95,
          w: 0.13,
          flow: [s * 0.9, -0.4, 0.5],
          lift: 0.3,
          drop: 0.55,
        });
      break;
    }
    case 'braids':
    case 'braid': {
      cap(0.06);
      if (crown)
        ring(9, 1.12, -FULL, FULL, (az) => ({
          len: 0.95,
          w: 0.27,
          flow: [Math.sin(az), -0.1, Math.cos(az) - 0.4],
          lift: 0.18,
        }));
      ring(12, 0.55, 0.9, 2 * FULL - 0.9, () => ({ len: 0.95, w: 0.25, lift: 0.14 }));
      const roots =
        style === 'braid' ? [p(0, -0.42, -0.96)] : [p(0.78, -0.42, 0.18), p(-0.78, -0.42, 0.18)];
      for (const r of roots)
        plait(
          r,
          style === 'braid' ? [0, -1, -0.34] : [Math.sign(r[0]) * 0.18, -1, 0.42],
          style === 'braid' ? 2.5 : 1.9,
          0.17,
        );
      break;
    }
    case 'mohawk':
    case 'crest': {
      if (style === 'mohawk') shaved();
      const n = fine ? 11 : 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const a = 0.72 - t * 2.7;
        const r = p(0, Math.cos(a - 0.1) * 0.98 + 0.05, Math.sin(a) * 0.98);
        const out: V3 = norm([0, Math.cos(a) * 0.9 + 0.1, Math.sin(a) - 0.42]);
        const l = (0.62 + 0.36 * Math.sin(t * Math.PI)) * rx;
        put(
          tint(
            sweep(
              [
                add3(r, out, -0.08 * rx),
                add3(r, out, l * 0.5),
                add3(add3(r, out, l), [0, 0, -0.14 * rx]),
              ],
              [0.17 * rx, 0.16 * rx, 0.014 * rx],
              { sides, steps: 3, flat: style === 'crest' ? 2.2 : 1.7, up: [1, 0, 0] },
            ),
            r,
            l,
          ),
        );
      }
      break;
    }
    case 'dreads':
      cap(0.06);
      for (const [el, n, len] of [
        [1.0, 8, 1.7],
        [0.55, 14, 1.95],
        [0.2, 11, 1.7],
      ] as const) {
        const from = el > 0.9 ? 0.5 : 0.95;
        for (let i = 0; i < (fine ? n : Math.round(n * 0.7)); i++) {
          const az = from + ((2 * FULL - 2 * from) * (i + 0.5)) / (fine ? n : Math.round(n * 0.7));
          lock({ az, el, len: len + rnd() * 0.4, w: 0.105, flat: 1, lift: 0.3, wave: 0.03 });
        }
      }
      break;
    case 'tonsure':
      ring(16, 0.16, 1.0, 2 * FULL - 1.0, () => ({ len: 0.6, w: 0.2, lift: 0.2 }));
      break;
    case 'flame': {
      const n = fine ? 26 : 15;
      for (let i = 0; i < n; i++) {
        const el = 1.35 - (i / n) * 1.25;
        const az = i * 2.39996;
        if (Math.cos(az) * Math.cos(el) > 0.55) continue;
        const nrm: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
        const r = p(nrm[0] * 0.96, nrm[1] * 0.96 + 0.05, nrm[2] * 0.96);
        const l = (0.9 + rnd() * 0.75) * rx;
        const d: V3 = [nrm[0] * 0.6, 1, nrm[2] * 0.4 - 0.3];
        put(
          tint(
            sweep(
              [
                add3(r, nrm, -0.06 * rx),
                add3(add3(r, d, l * 0.34), nrm, 0.16 * rx),
                add3(add3(r, d, l * 0.7), [jitter(0.12) * rx, 0, jitter(0.12) * rx]),
                add3(r, d, l * 1.1),
              ],
              [0.2 * rx, 0.26 * rx, 0.15 * rx, 0.01 * rx],
              { sides, steps: 3, flat: 0.72, up: nrm },
            ),
            r,
            l,
          ),
        );
      }
      break;
    }
    case 'leaves': {
      cap(0.03);
      const greens = [look.hair.color, tips || look.hair.color];
      const n = fine ? 64 : 34;
      for (let i = 0; i < n; i++) {
        const el = Math.asin(1 - 1.15 * ((i + 0.5) / n));
        const az = i * 2.39996;
        if (Math.cos(az) * Math.cos(el) > 0.42 && el < 0.7) continue;
        if (underHat && el > 0.22) continue;
        const nrm: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
        const r = p(nrm[0] * 1.0, nrm[1] * 0.96 + 0.06, nrm[2] * 1.0);
        const d = norm([nrm[0] * 0.8 + jitter(0.3), -0.5 + nrm[1] * 0.5, nrm[2] * 0.8 - 0.1]);
        const l = (0.42 + rnd() * 0.2) * rx;
        solids.push({
          color: greens[i % 2]!,
          rough: 0.55,
          bone: 'head',
          geo: sweep(
            [r, add3(add3(r, d, l * 0.5), nrm, 0.1 * rx), add3(r, d, l)],
            [0.03 * rx, 0.17 * rx, 0.01 * rx],
            { sides: 6, steps: 2, flat: 0.2, up: nrm },
          ),
        });
      }
      break;
    }
    case 'crystals': {
      const n = fine ? 20 : 13;
      for (let i = 0; i < n; i++) {
        const el = 1.4 - (i / n) * 1.0;
        const az = i * 2.39996;
        if (Math.cos(az) * Math.cos(el) > 0.5) continue;
        const nrm: V3 = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
        const r = p(nrm[0] * 0.9, nrm[1] * 0.9, nrm[2] * 0.9);
        const l = (0.55 + rnd() * 0.5) * rx;
        solids.push({
          color: i % 3 ? look.hair.color : tips || look.hair.color,
          rough: 0.12,
          glow: 0.22,
          bone: 'head',
          geo: sweep(
            [r, add3(r, nrm, l * 0.78), add3(r, nrm, l)],
            [0.13 * rx, 0.15 * rx, 0.008 * rx],
            { sides: 6, steps: 1 },
          ),
        });
      }
      break;
    }
    case 'mane':
      for (const [k, r0] of [
        [0, 0.98],
        [1, 0.82],
      ] as const) {
        const n = fine ? 18 : 11;
        for (let i = 0; i < n; i++) {
          const a = ((i + k * 0.5) / n) * FULL * 2;
          const o: V3 = [Math.sin(a), Math.cos(a), 0];
          if (underHat && o[1] > 0.3) continue;
          const r = p(o[0] * 0.92, o[1] * 0.86 - 0.05, 0.16 - k * 0.34);
          const l = (0.72 + rnd() * 0.22) * rx * (1 + 0.25 * (1 - o[1]) * 0.5);
          const d = norm([o[0], o[1] - 0.22, -0.55]);
          put(
            tint(
              sweep(
                [
                  add3(r, o, -0.1 * rx),
                  add3(r, d, l * 0.5),
                  add3(add3(r, d, l), [0, -0.12 * rx, 0]),
                ],
                [0.18 * rx * r0, 0.22 * rx, 0.012 * rx],
                { sides, steps: 3, flat: 0.55, up: [0, 0, 1] },
              ),
              r,
              l,
            ),
          );
        }
      }
      break;
  }

  /** A plait: two strands of beads that cross over each other, with a band at the end. */
  function plait(
    root: V3,
    dir: V3,
    len: number,
    w: number,
    bone = 'head',
    color = look.hair.color,
  ) {
    const n = Math.round(len / (w * 0.92));
    let q = root;
    let d = norm(dir);
    for (let i = 0; i < n; i++) {
      d = norm([d[0] * 0.9, d[1] - 0.12, d[2] * 0.86]);
      q = collide(add3(q, d, w * 0.86 * rx), 0.04 * rx);
      const s = i % 2 ? 1 : -1;
      const k = 1 - (i / n) * 0.4;
      solids.push({
        ...coat,
        color,
        bone,
        geo: place(
          orb(
            [w * 0.98 * k * rx, w * 0.8 * k * rx, w * 0.72 * k * rx],
            fine ? 7 : 5,
            fine ? 10 : 7,
          ),
          add3(q, [s * w * 0.3 * rx, 0, 0]),
          [0, 0, s * 0.62],
        ),
      });
    }
    solids.push({
      color: look.outfit.metal,
      metal: 1,
      rough: 0.35,
      bone,
      geo: place(
        orb([w * 0.56 * rx, w * 0.42 * rx, w * 0.56 * rx], 5, 8),
        add3(q, d, w * 0.7 * rx),
      ),
    });
    put(
      sweep(
        [add3(q, d, w * 0.9 * rx), add3(q, d, w * 1.7 * rx), add3(q, d, w * 2.5 * rx)],
        [w * 0.34 * rx, w * 0.46 * rx, 0.01 * rx],
        { sides, steps: 2 },
      ),
      { color, bone },
    );
  }

  beard(look, f, fine, p, rx, solids, shapes, plait);
  return { shapes, solids };
}

function beard(
  look: HumanoidLook,
  f: Frame,
  fine: boolean,
  p: (x: number, y: number, z: number) => V3,
  rx: number,
  solids: Solid[],
  shapes: Shape[],
  plait: (root: V3, dir: V3, len: number, w: number, bone?: string, color?: string) => void,
) {
  const kind = look.hair.beard;
  if (kind === 'none' || kind === 'stubble') return;
  const color = look.hair.beardColor || look.hair.color;
  const coat: Look = { color, rough: 0.5, tex: 'hair' };
  const rnd = seeded(look.seed + 23);
  const sides = fine ? 7 : 5;
  const jaw = 1 + 0.28 * look.head.jaw;
  const strand = (pts: V3[], w: number, flat = 0.55) =>
    solids.push({
      ...coat,
      bone: 'head',
      geo: sweep(
        pts,
        pts.map(
          (_, i) =>
            (i === pts.length - 1 ? 0.012 : i === 0 ? w * 0.7 : w * (1 - 0.18 * (i - 1))) * rx,
        ),
        { sides, steps: 3, flat, up: [0, 0, 1] },
      ),
    });
  const moustache = (w = 1, droop = 0.2) => {
    for (const s of [1, -1]) {
      strand(
        [
          p(s * 0.02, -0.43, 1.0),
          p(s * 0.2 * w, -0.47, 0.99),
          p(s * 0.4 * w, -0.52 - droop * 0.4, 0.84),
          p(s * 0.52 * w, -0.5 - droop, 0.76),
        ],
        0.1,
        0.7,
      );
    }
  };
  if (kind === 'moustache') {
    moustache(1.25, -0.12);
    return;
  }
  const mass = { ...coat, layer: 'beard', bone: 'head' };
  const chinY = -0.86;
  if (kind === 'goatee') {
    moustache(0.78, 0.18);
    for (const x of [-0.12, 0, 0.12])
      strand([p(x, -0.74, 0.7), p(x * 0.9, -0.96, 0.78), p(x * 0.4, -1.32, 0.76)], 0.14);
    return;
  }
  if (kind !== 'mutton') {
    shapes.push(
      {
        ...mass,
        kind: 'limb',
        a: p(0, -0.8, 0.5),
        b: p(0, -0.98, 0.46),
        ra: 0.33 * jaw * rx,
        rb: 0.24 * rx,
        blend: 0,
      },
      {
        ...mass,
        kind: 'limb',
        a: p(0.34 * jaw, -0.66, 0.34),
        b: p(0.72 * jaw, -0.3, 0.06),
        ra: 0.26 * rx,
        rb: 0.15 * rx,
        blend: 0.14 * rx,
        mirror: true,
      },
      {
        ...mass,
        op: 'cut',
        kind: 'ball',
        at: p(0, -0.5, 1.02),
        r: [0.34 * rx, 0.13 * rx, 0.4 * rx],
        blend: 0.06 * rx,
      },
    );
    moustache(1, 0.3);
  } else {
    moustache(1.2, 0.05);
  }
  const length = {
    short: 0.32,
    full: 0.62,
    long: 1.35,
    braided: 0.55,
    forked: 0.95,
    mutton: 0.5,
    wizard: 2.3,
  }[kind];
  const n = fine ? 11 : 7;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    if (kind === 'mutton' && Math.abs(t) < 0.62) continue;
    const a = t * 1.25;
    const x = Math.sin(a) * 0.7 * jaw;
    const z = 0.12 + Math.cos(a) * 0.56;
    const y = chinY + 0.5 * Math.abs(t) ** 1.6;
    const l = length * (1 - 0.55 * Math.abs(t)) * (0.9 + rnd() * 0.2);
    const pull = kind === 'forked' ? Math.sign(t || 1) * 0.2 : -x * 0.42;
    const tip = kind === 'wizard' ? -x * 0.86 : pull;
    strand(
      [
        p(x, y + 0.12, z),
        p(x * 1.02, y - l * 0.3, z + 0.1),
        p(x + tip * 0.5, y - l * 0.7, z + 0.12),
        p(x + tip, y - l, z + 0.04),
      ],
      0.19,
    );
  }
  if (kind === 'long' || kind === 'wizard' || kind === 'full') {
    for (let i = 0; i < (fine ? 6 : 4); i++) {
      const x = (i / (fine ? 5 : 3) - 0.5) * 0.5;
      const l = length * (0.86 + rnd() * 0.2);
      strand(
        [
          p(x, -0.72, 0.74),
          p(x, -0.8 - l * 0.35, 0.84),
          p(x * 0.6, -0.8 - l * 0.75, 0.8),
          p(x * 0.2, -0.82 - l, 0.7),
        ],
        0.17,
      );
    }
  }
  if (kind === 'braided') {
    for (const x of [0.2, -0.2])
      plait(p(x, -1.02, 0.6), [x * 0.3, -1, 0.3], 1.05, 0.13, 'head', color);
  }
  void f;
}
