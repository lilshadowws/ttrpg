import type { Look, RawGeometry, Solid, V3 } from '../sculpt';
import { sweep } from '../sculpt';
import { sheet } from './model';
import { add, flat, lerp, type Model, pair } from './model';
import { type Brief, darker, lighter } from './words';

export type Foot = 'paw' | 'hoof' | 'claw' | 'talon' | 'flipper' | 'stump' | 'point' | 'web';

/** Bends a hard piece softly over a chain of joints. */
export function weightsAlong(m: Model, geo: RawGeometry, chain: readonly string[], reach = 0.5): Solid['weights'] {
  const at = chain.map((name) => m.bones.find((b) => b.name === name)!.at);
  const out: (readonly [string, number])[][] = [];
  for (let i = 0; i < geo.position.length; i += 3) {
    const v = m.point([geo.position[i], geo.position[i + 1], geo.position[i + 2]]);
    // Which stretch between two joints is nearest.
    let best = Infinity;
    let where = 0;
    for (let k = 0; k < at.length; k++) {
      const a = at[k];
      const b = at[k + 1];
      let d: number;
      let t = 0;
      if (b) {
        const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        t = Math.max(0, Math.min(1, ((v[0] - a[0]) * ab[0] + (v[1] - a[1]) * ab[1] + (v[2] - a[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)));
        d = Math.hypot(v[0] - a[0] - ab[0] * t, v[1] - a[1] - ab[1] * t, v[2] - a[2] - ab[2] * t);
      } else d = Math.hypot(v[0] - a[0], v[1] - a[1], v[2] - a[2]);
      if (d < best - 1e-6) {
        best = d;
        where = k + t;
      }
    }
    const k = Math.min(chain.length - 1, Math.floor(where));
    const f = where - k;
    const next = Math.max(0, (f - (1 - reach)) / reach);
    out.push(chain[k + 1] && next > 0 ? [[chain[k], 1 - next * 0.5], [chain[k + 1], next * 0.5]] : [[chain[k], 1]]);
  }
  return out;
}

export function skinned(m: Model, look: Look, geo: RawGeometry, chain: readonly string[]) {
  m.solid(look, geo, chain[0], weightsAlong(m, geo, chain));
}

/** A leg from the hip down. The points are the hip, the knee, perhaps a hock, and the ankle. */
export function leg(m: Model, b: Brief, o: { name: string; parent: string; pts: V3[]; r: number[]; foot: Foot; size: number; phase: number; front?: boolean; look?: Look; layer?: string; out?: 1 | -1 }) {
  const { claw, belly } = b.looks;
  const look = o.look ?? b.looks.skin;
  const dot = o.name.endsWith('.L') || o.name.endsWith('.R') ? o.name.slice(-2) : '';
  const base = dot ? o.name.slice(0, -2) : o.name;
  const names: string[] = [];
  o.pts.forEach((p, i) => {
    names.push(m.bone(`${base}${i}${dot}`, p, i ? names[i - 1] : o.parent));
  });
  const layer = o.layer ?? 'body';
  const body = { layer, blend: 0.07 };
  for (let i = 0; i < o.pts.length - 1; i++) m.limb(look, o.pts[i], o.pts[i + 1], o.r[i], o.r[i + 1], { ...body, bone: names[i], blend: i === 0 ? 0.09 : 0.04 });
  const end = o.pts[o.pts.length - 1];
  const s = o.size;
  m.use(names[names.length - 1]);
  const claws = b.words.has('claws', 'talons');
  switch (o.foot) {
    case 'paw':
    case 'claw':
    case 'web': {
      const y = Math.max(0.03 * s, end[1] * 0.45);
      m.ball(look, [end[0], y + s * 0.12, end[2] + s * 0.35], [s * 0.62, s * 0.4, s * 0.85], { layer, blend: 0.05 });
      const wide = o.foot === 'web' ? 1.25 : 0.52;
      for (const t of o.foot === 'web' ? [-1, 0, 1] : [-0.9, -0.3, 0.3, 0.9]) {
        const toe: V3 = [end[0] + t * s * wide, s * 0.2, end[2] + s * (1.12 + (o.foot === 'web' ? 0.7 : 0.1) - Math.abs(t) * 0.22)];
        m.limb(look, [end[0] + t * s * 0.35, s * 0.25, end[2] + s * 0.5], toe, s * 0.24, s * (o.foot === 'web' ? 0.17 : 0.24), { layer, blend: 0.02 });
        if (claws || o.foot === 'claw') m.sweep(claw, [toe, add(toe, [t * s * 0.05, s * 0.1, s * 0.35]), add(toe, [t * s * 0.08, -s * 0.16, s * 0.62])], [s * 0.13, s * 0.1, s * 0.01], { sides: 5, steps: 2 });
      }
      if (o.foot === 'web') m.solid({ ...belly, tex: 'none' }, sheet((u, v) => [end[0] + (u * 2 - 1) * s * wide * v, s * 0.16, end[2] + s * (0.4 + v * 1.25 - Math.abs(u * 2 - 1) * 0.2 * v)], 6, 3, 0.03 * s));
      break;
    }
    case 'hoof':
      m.cone(claw, [end[0], 0, end[2] + s * 0.18], [end[0], s * 0.72, end[2]], s * 0.6, s * 0.42, s * 0.06, { layer: `${layer}-hoof` });
      m.limb(look, end, [end[0], s * 0.68, end[2]], o.r[o.r.length - 1], s * 0.45, { layer, blend: 0.03 });
      if (b.words.has('shaggy')) for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.sweep(b.looks.hair, [[end[0] + Math.sin(a) * s * 0.3, s * 1.1, end[2] + Math.cos(a) * s * 0.3], [end[0] + Math.sin(a) * s * 0.75, s * 0.35, end[2] + Math.cos(a) * s * 0.75]], [s * 0.25, s * 0.03], { sides: 5 });
      }
      break;
    case 'talon': {
      const yellow: Look = b.words.has('stone', 'metal', 'bone') ? look : { color: '#c79a42', tex: 'scales', rough: 0.55 };
      for (const [x, z] of [[0, 1], [0.75, 0.72], [-0.75, 0.72], [0, -0.75]] as const) {
        const tip: V3 = [end[0] + x * s, s * 0.14, end[2] + z * s * 1.15];
        m.tube(yellow, [[end[0], end[1] + s * 0.1, end[2]], [end[0] + x * s * 0.5, s * 0.36, end[2] + z * s * 0.6], tip], [s * 0.2, s * 0.2, s * 0.15], undefined, { layer: 'toes', blend: 0.03 });
        const d = flat([x, 0, z]);
        m.sweep(claw, [tip, add(tip, [d[0] * s * 0.32, s * 0.08, d[2] * s * 0.32]), add(tip, [d[0] * s * 0.55, -s * 0.13, d[2] * s * 0.55])], [s * 0.13, s * 0.1, 0.004], { sides: 5, steps: 2 });
      }
      break;
    }
    case 'flipper':
      m.ball(look, [end[0], end[1], end[2]], [s, s * 0.22, s * 0.6], { layer });
      break;
    case 'stump':
      m.cone(look, [end[0], 0, end[2] + s * 0.05], [end[0], s * 0.8, end[2]], s * 0.72, s * 0.58, s * 0.12, { layer, blend: 0.05 });
      for (const t of [-0.8, 0, 0.8]) m.ball(claw, [end[0] + t * s * 0.42, s * 0.14, end[2] + s * (0.7 - Math.abs(t) * 0.15)], [s * 0.19, s * 0.15, s * 0.13], { layer: 'nails' });
      break;
    case 'point':
      break;
  }
  m.motion.legs.push({ bones: names, phase: o.phase, front: o.front, out: o.out });
  m.use(names[0]);
  return names;
}

/** Joints along a curve, and a soft tube over them. Returns the names of the joints. */
export function chain(m: Model, look: Look, o: { name: string; parent: string; pts: readonly V3[]; r: readonly number[]; kind: Model['motion']['chains'][number]['kind']; amp?: number; speed?: number; phase?: number; layer?: string; blend?: number; belly?: Look; track?: boolean }) {
  const names = o.pts.map((_, i) => (i === 0 ? o.parent : ''));
  for (let i = 1; i < o.pts.length; i++) names[i] = m.bone(`${o.name}${i}`, o.pts[i - 1], names[i - 1]);
  m.tube(look, o.pts, o.r, names, { layer: o.layer ?? 'body', blend: o.blend ?? 0.06 });
  if (o.belly) m.tube(o.belly, o.pts.map((p, i) => add(p, [0, -o.r[i] * 0.85, 0])), o.r.map((r) => r * 0.62), undefined, { layer: o.layer ?? 'body', op: 'paint', blend: 0.03 });
  if (o.track !== false) m.motion.chains.push({ bones: names.slice(1), kind: o.kind, amp: o.amp ?? 0.1, speed: o.speed ?? 1.4, phase: o.phase ?? 0 });
  return names;
}

/** Any tail the words ask for. `r` is how thick it starts. */
export function tail(m: Model, b: Brief, o: { parent: string; at: V3; r: number; long: number; usual: string; bend?: number }) {
  const { words, looks } = b;
  const { skin, belly, horn, hair } = looks;
  const kinds = [...words.all('tail').filter((k) => k !== 'none'), ...(words.has('tail') ? [o.usual] : [])];
  if (words.has('tail:none')) return;
  if (!kinds.length) kinds.push(o.usual);
  if (kinds[0] === 'none') return;
  const L = o.long;
  const two = kinds.includes('two');
  const kind = kinds.find((k) => k !== 'two') ?? o.usual;
  const count = two ? 2 : 1;
  for (let c = 0; c < count; c++) {
    const swing = two ? (c ? -1 : 1) * 0.35 : 0;
    const p = (x: number, y: number, z: number): V3 => add(o.at, [x + swing * Math.abs(z), y, z], L);
    const name = `tail${two ? 'ab'[c] : ''}`;
    const make = (pts: V3[], r: number[], look = skin, amp = 0.12, under = true) => chain(m, look, { name, parent: o.parent, pts, r: r.map((v) => v * o.r), kind: kind === 'stinger' ? 'stinger' : 'tail', amp, phase: c * 0.5, ...(under && skin.tex === 'scales' ? { belly } : {}) });
    switch (kind) {
      case 'bushy': {
        make([p(0, 0, 0), p(0, 0.02, -0.25), p(0.02, -0.12, -0.6), p(0.05, -0.22, -0.95), p(0.05, -0.16, -1.25)], [0.6, 0.95, 1.35, 1.15, 0.12]);
        m.ball(belly, p(0.05, -0.16, -1.2), L * 0.2, { layer: 'body', op: 'paint', blend: 0.06 });
        break;
      }
      case 'thin':
        make([p(0, 0, 0), p(0, -0.08, -0.35), p(0.12, -0.28, -0.75), p(0.02, -0.34, -1.15), p(-0.15, -0.22, -1.5)], [0.6, 0.42, 0.32, 0.22, 0.08], words.has('fur') ? { ...belly, tex: 'none' } : skin);
        break;
      case 'lion': {
        const pts = [p(0, 0, 0), p(0, -0.05, -0.3), p(0.1, -0.3, -0.62), p(0.2, -0.25, -0.98), p(0.18, 0.05, -1.15)];
        const n = make(pts, [0.6, 0.4, 0.34, 0.3, 0.26]);
        m.use(n[4]);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const e = pts[4];
          m.sweep(hair, [e, add(e, [Math.sin(a) * 0.07, 0.08, Math.cos(a) * 0.07], L), add(e, [Math.sin(a) * 0.03, 0.24, Math.cos(a) * 0.03 - 0.03], L)], [0.045 * L, 0.05 * L, 0.005], { sides: 6 });
        }
        break;
      }
      case 'horse': {
        m.bone(`${name}1`, o.at, o.parent);
        for (let i = 0; i < 11; i++) {
          const x = (b.random() - 0.5) * 0.16;
          const z = b.random() * 0.1;
          const look = words.has('flames') ? looks.glow : { ...hair, color: i % 3 ? hair.color : darker(hair.color, 0.2) };
          m.sweep(look, [p(x * 0.3, 0.02, 0.02), p(x * 0.8, 0.02, -0.16 - z), p(x * 1.3, -0.35, -0.3 - z), p(x * 1.1, -0.82 - z, -0.26 - z)], [0.035 * L, 0.05 * L, 0.045 * L, 0.006], { sides: 6 });
        }
        m.motion.chains.push({ bones: [`${name}1`], kind: 'tail', amp: 0.14, speed: 1.2, phase: 0 });
        break;
      }
      case 'short':
        make([p(0, 0, 0), p(0, 0.06, -0.13), p(0, 0.02, -0.26)], [0.7, 0.75, 0.2]);
        break;
      case 'stub':
        m.use(o.parent).ball(belly, p(0, 0.02, -0.06), [0.09 * L, 0.1 * L, 0.1 * L]);
        break;
      case 'stinger': {
        const pts = [p(0, 0, 0), p(0, 0.05, -0.35), p(0, 0.35, -0.68), p(0, 0.78, -0.62), p(0, 1.02, -0.3)];
        const n = make(pts, [0.8, 0.7, 0.58, 0.46, 0.3]);
        m.use(n[4]).ball(skin, pts[4], [0.1 * L, 0.1 * L, 0.13 * L]);
        m.sweep(horn, [pts[4], add(pts[4], [0, 0.02, 0.16], L), add(pts[4], [0, -0.13, 0.3], L)], [0.07 * L, 0.05 * L, 0.004], { sides: 6 });
        break;
      }
      case 'fish': {
        const pts = [p(0, 0, 0), p(0, -0.05, -0.35), p(0.06, 0.02, -0.7), p(0.04, 0.12, -0.95)];
        const n = make(pts, [1, 0.72, 0.42, 0.2]);
        m.use(n[3]);
        fluke(m, { ...belly, tex: 'none' }, pts[3], 0.45 * L);
        break;
      }
      case 'snake': {
        const pts = [p(0, 0, 0), p(0, 0.05, -0.35), p(0.12, 0.35, -0.62), p(0.02, 0.72, -0.55), p(0.05, 0.92, -0.25)];
        const look = words.has('fur', 'feathers') ? { ...belly, tex: 'scales' as const, rough: 0.5 } : skin;
        const n = make(pts, [0.55, 0.5, 0.45, 0.42, 0.4], look);
        const q = 0.095 * L;
        m.use(n[4]).ball(look, add(pts[4], [0, 0, 0.08], L), [q * 0.95, q * 0.62, q * 1.5]);
        pair((k) => m.eye(looks.eye, add(pts[4], [k * q * 0.7, q * 0.4, 0.08 * L + q * 0.6]), q * 0.26, [k, 0.2, 0.7], 'slit'));
        break;
      }
      case 'club':
      case 'blade':
      case 'hand':
      case 'spiked': {
        const pts = [p(0, 0, 0), p(0, -0.1, -0.35), p(0.05, -0.2, -0.72), p(0.12, -0.12, -1.1), p(0.15, 0.02, -1.42)];
        const n = make(pts, [0.95, 0.78, 0.58, 0.42, 0.26]);
        const e = pts[4];
        m.use(n[4]);
        if (kind === 'club') {
          m.ball(horn, add(e, [0, 0, -0.08], L), [0.24 * L, 0.15 * L, 0.2 * L], { layer: 'club' });
          pair((k) => m.ball(horn, add(e, [k * 0.17, 0, -0.1], L), 0.13 * L, { layer: 'club', blend: 0.05 }));
        } else if (kind === 'blade') m.solid(horn, sheet((u, v) => add(e, [(v - 0.5) * 0.34 * Math.sin(Math.PI * Math.min(1, 0.15 + u * 0.85)), 0.02, 0.05 - u * 0.62], L), 8, 4, 0.03 * L));
        else if (kind === 'hand') {
          m.ball(skin, add(e, [0, 0.02, -0.08], L), [0.12 * L, 0.05 * L, 0.12 * L]);
          for (const a of [-0.9, -0.35, 0.1, 0.55, 1.5]) m.tube(skin, [add(e, [0, 0.02, -0.08], L), add(e, [Math.sin(a) * 0.17, 0.1, -0.1 - Math.cos(a) * 0.17], L), add(e, [Math.sin(a) * 0.24, 0.06, -0.12 - Math.cos(a) * 0.28], L)], [0.04 * L, 0.035 * L, 0.022 * L], undefined, { blend: 0.02 });
        } else for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          m.spike(horn, add(e, [0, 0, 0.12 - (i % 3) * 0.1], L), add(e, [Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0.02 - (i % 3) * 0.14], L), 0.04 * L);
        }
        if (kind === 'spiked') m.spike(horn, e, add(e, [0.02, 0.05, -0.3], L), 0.05 * L);
        break;
      }
      case 'bird':
        m.use(m.bone(`${name}1`, o.at, o.parent));
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.17;
          m.sweep({ ...(i % 2 ? skin : belly), tex: 'feathers' }, [p(a * 0.1, 0, 0.06), p(a * 0.5, -0.05, -0.35), p(a * 1.1, -0.12, -0.8 + Math.abs(i) * 0.05)], [0.05 * L, 0.095 * L, 0.03 * L], { sides: 6, flat: 0.2, up: [0, 1, 0] });
        }
        m.motion.chains.push({ bones: [`${name}1`], kind: 'tail', amp: 0.05, speed: 1.3, phase: 0 });
        break;
      case 'lizard':
      case 'dragon':
      default: {
        const g = o.bend ?? 0.35;
        make([p(0, 0, 0), p(0, -0.12, -0.35), p(g * 0.25, -0.22, -0.75), p(g * 0.8, -0.26, -1.12), p(g * 1.6, -0.22, -1.4), p(g * 2.5, -0.12, -1.55)], [1, 0.82, 0.62, 0.42, 0.25, 0.06]);
        break;
      }
    }
  }
  m.use(o.parent);
}

/** The tail fin of a fish: upright, or flat like a whale's. */
export function fluke(m: Model, look: Look, at: V3, size: number, lying = false) {
  for (const k of [1, -1]) {
    m.solid(look, sheet((u, v) => {
      const out = k * u * size;
      const back = -(0.25 * u + v * (0.62 - 0.42 * u)) * size - u * u * size * 0.25;
      return lying ? [at[0] + out, at[1], at[2] + back + size * 0.1] : [at[0], at[1] + out * 0.95, at[2] + back + size * 0.1];
    }, 6, 4, size * 0.035));
  }
}

/** A fin that stands on the back or sticks out at the side. */
export function fin(m: Model, look: Look, from: V3, to: V3, back: V3, tip: V3, thick: number) {
  m.solid(look, sheet((u, v) => {
    const low = lerp(from, back, u);
    const high = lerp(tip, lerp(back, tip, 0.35), u);
    return add(lerp(low, high, v), [0, 0, 0]);
  }, 6, 5, thick));
  void to;
}

export type WingKind = 'feather' | 'bat' | 'insect' | 'moth' | 'fire';
export const wingKind = (b: Brief): WingKind | null => {
  for (const k of ['feather', 'bat', 'insect', 'moth', 'fire'] as const) if (b.words.has(`wings:${k}`)) return k;
  return null;
};

/** A pair of wings. `size` is how far one reaches to the side, roughly. */
export function wings(m: Model, b: Brief, kind: WingKind, o: { parent: string; at: V3; size: number; lift?: number; suffix?: string; rate?: number; sweep?: number }) {
  const { skin, belly, horn, claw, accent, glow } = b.looks;
  const { size: S, lift = 0.35, suffix = '' } = o;
  const back = o.sweep ?? 0.2;
  pair((k, side) => {
    const n = (i: number) => `wing${i}${suffix}.${side}`;
    const P = (x: number, y: number, z: number): V3 => add(o.at, [k * x, y, z], S);
    const shoulder = P(0, 0, 0);
    if (kind === 'insect' || kind === 'moth') {
      m.bone(n(0), shoulder, o.parent);
      const big = kind === 'moth';
      const membrane: Look = big ? { ...skin, tex: 'down', rough: 0.8 } : { color: lighter(belly.color, 0.45), rough: 0.12, metal: 0.1, glow: b.words.has('glow') ? 0.35 : 0.05 };
      const four = big || b.words.has('wings:4');
      for (const [w, up, l, wide] of four ? [[0, lift + 0.25, 1, 0.3], [1, lift - 0.35, 0.72, 0.3]] : [[0, lift + 0.05, 1, 0.2]]) {
        const dir = flat([1, up, -0.35 - w * 0.35]);
        const wideR = wide * (big ? 1.5 : 1);
        const shape = (u: number, v: number): V3 => {
          // u runs out from the shoulder, v across the wing.
          const swell = Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92) ** (big ? 1.25 : 0.95)) + 0.04;
          const c = (v - 0.32) * wideR * 2 * swell;
          return P(dir[0] * u * l, dir[1] * u * l - c * 0.35, dir[2] * u * l - c);
        };
        const g = sheet(shape, 12, 6, 0.012 * S);
        if (big) {
          // A coloured rim and an eye spot.
          const count = g.position.length / 3;
          const color: number[] = [];
          const nu = 13;
          for (let i = 0; i < count; i++) {
            const q = i % (nu * 7);
            const u = (q % nu) / 12;
            const v = Math.floor(q / nu) / 6;
            const eye = Math.hypot((u - 0.62) * 1.6, v - 0.45);
            const c = eye < 0.12 ? [0.05, 0.04, 0.05] : eye < 0.26 ? [1.6, 1.3, 0.6] : u > 0.88 || v > 0.86 || v < 0.05 ? [0.35, 0.3, 0.35] : [1, 1, 1];
            color.push(...c);
          }
          g.color = color;
        }
        m.solid(membrane, g, n(0));
        const vein: Look = { ...horn, color: darker(big ? skin.color : belly.color, 0.4) };
        m.sweep(vein, [shape(0, 0.32), shape(0.5, 0.06), shape(1, 0.3)], [0.02 * S, 0.014 * S, 0.004 * S], { sides: 5 }, n(0));
        if (!big) for (const v of [0.35, 0.65]) m.sweep(vein, [shape(0.02, 0.32), shape(0.5, v), shape(0.96, v)], [0.009 * S, 0.006 * S, 0.003 * S], { sides: 4 }, n(0));
      }
      m.motion.wings.push({ bones: [n(0)], side: k, rate: o.rate ?? (big ? 7 : 42) });
      return;
    }
    const elbow = P(0.38, lift * 0.9 + 0.12, -0.16 - back * 0.3);
    const wrist = P(0.72, lift * 1.6 + 0.28, 0.02 - back * 0.5);
    m.bone(n(0), shoulder, o.parent);
    m.bone(n(1), elbow, n(0));
    m.bone(n(2), wrist, n(1));
    const names = [n(0), n(1), n(2)];
    if (kind === 'bat') {
      const arm = 0.05 * S;
      m.limb(skin, shoulder, elbow, arm * 1.3, arm * 0.8, { bone: n(0), layer: 'wing', blend: 0.03 });
      m.limb(skin, elbow, wrist, arm * 0.8, arm * 0.62, { bone: n(1), layer: 'wing', blend: 0.03 });
      m.use(n(2)).sweep(claw, [wrist, add(wrist, [k * 0.02, 0.09, 0.03], S), add(wrist, [k * -0.01, 0.15, 0.08], S)], [arm * 0.5, arm * 0.35, arm * 0.05], { sides: 5 });
      const tips = [P(1.5, lift * 1.75 + 0.02, -0.42 - back), P(1.36, lift * 0.9 - 0.18, -0.62 - back), P(1.02, lift * 0.2 - 0.32, -0.72 - back), P(0.6, -0.36, -0.7 - back)];
      const bow = (t: V3, i: number): V3 => add(lerp(wrist, t, 0.5), [k * 0.04, 0.12 - i * 0.015, 0.02], S);
      const finger = (t: V3, i: number, s: number): V3 => {
        // A quadratic curve through the bowed middle.
        const c = add(bow(t, i), [0, 0, 0]);
        const a = lerp(wrist, c, s);
        return lerp(a, lerp(c, t, s), s);
      };
      tips.forEach((t, i) => m.sweep(skin, [wrist, finger(t, i, 0.5), t], [arm * 0.5, arm * 0.36, arm * 0.08], { sides: 6, steps: 5 }, n(2)));
      const root = P(0.02, -0.2, -0.42);
      const inner = (s: number): V3 => (s < 0.5 ? lerp(wrist, elbow, s * 2) : lerp(elbow, root, (s - 0.5) * 2));
      const skinLook: Look = { ...belly, tex: 'leather', rough: 0.6 };
      const panels: [(s: number) => V3, (s: number) => V3, number][] = tips.slice(0, 3).map((t, i) => [(s) => finger(t, i, s), (s) => finger(tips[i + 1], i + 1, s), 0.13]);
      panels.push([(s) => finger(tips[3], 3, s), inner, 0.2]);
      for (const [f, g, scallop] of panels) {
        const geo = sheet((u, v) => {
          const s = v * (1 - scallop * Math.sin(Math.PI * u) * v);
          const p = lerp(f(s), g(s), u);
          return add(p, [0, -Math.sin(Math.PI * u) * v * 0.05, 0], S);
        }, 6, 9, 0.012 * S);
        skinned(m, skinLook, geo, names);
      }
    } else {
      const fire = kind === 'fire';
      const arm = 0.055 * S;
      const down: Look = fire ? { ...accent, glow: 0.6 } : { ...skin, tex: 'feathers', rough: 0.8 };
      m.limb(down, shoulder, elbow, arm * 1.7, arm * 1.2, { bone: n(0), layer: 'wing', blend: 0.04 });
      m.limb(down, elbow, wrist, arm * 1.25, arm * 0.9, { bone: n(1), layer: 'wing', blend: 0.04 });
      const main = b.fine ? 10 : 8;
      const rest = b.fine ? 9 : 7;
      const tone = (i: number): Look => (fire ? { ...glow, color: i % 2 ? glow.color : lighter(glow.color, 0.15), glow: 0.4 } : { ...skin, color: i % 2 ? darker(skin.color, 0.14) : skin.color, tex: 'down', rough: 0.75 });
      // Long flight feathers fan out from the wrist.
      for (let i = 0; i < main; i++) {
        const t = i / (main - 1);
        const a = 0.42 - t * 1.75;
        const l = 0.86 - 0.14 * Math.abs(t - 0.3) - t * 0.14;
        const start = lerp(wrist, elbow, t * 0.12);
        const dir: V3 = [k * Math.cos(a) * l, Math.sin(a) * l * 0.92, -0.18 - back - t * 0.18];
        m.sweep(tone(i), [start, add(start, [dir[0] * 0.5, dir[1] * 0.5 + 0.04, dir[2] * 0.4], S), add(start, dir, S)], [0.05 * S, 0.072 * S, 0.02 * S], { sides: 6, flat: 0.16, up: [0, 0, 1], steps: 4 }, n(2));
      }
      for (let i = 0; i < rest; i++) {
        const t = (i + 0.5) / rest;
        const start = t < 0.55 ? lerp(wrist, elbow, t / 0.55) : lerp(elbow, shoulder, (t - 0.55) / 0.45);
        const l = 0.62 - t * 0.16;
        const dir: V3 = [k * (0.12 - t * 0.12), -l, -0.22 - back];
        m.sweep(tone(i + 1), [start, add(start, [dir[0] * 0.5, dir[1] * 0.5, dir[2] * 0.6], S), add(start, dir, S)], [0.055 * S, 0.078 * S, 0.024 * S], { sides: 6, flat: 0.16, up: [0, 0, 1], steps: 4 }, t < 0.55 ? n(1) : n(0));
      }
      // Short covering feathers in a second colour.
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        const start = add(t < 0.5 ? lerp(wrist, elbow, t * 2) : lerp(elbow, shoulder, (t - 0.5) * 2), [0, 0.01, 0.025], S);
        const l = 0.34 - t * 0.06;
        const a = -0.7 - t * 0.8;
        m.sweep(fire ? { ...glow, color: lighter(glow.color, 0.3), glow: 0.45 } : { ...belly, tex: 'down', rough: 0.8 }, [start, add(start, [k * Math.cos(a) * l * 0.5, Math.sin(a) * l * 0.5, 0.01 - back * 0.3], S), add(start, [k * Math.cos(a) * l, Math.sin(a) * l, -0.08 - back * 0.5], S)], [0.045 * S, 0.062 * S, 0.02 * S], { sides: 6, flat: 0.24, up: [0, 0, 1], steps: 3 }, t < 0.5 ? n(1) : n(0));
      }
    }
    m.motion.wings.push({ bones: names, side: k, rate: o.rate ?? 5 });
  });
  m.use(o.parent);
}

/** An arm with a hand: for apes, golems, treefolk and everything that hits. */
export function arm(m: Model, b: Brief, o: { side: 1 | -1; name?: string; parent: string; pts: [V3, V3, V3]; r: [number, number, number]; hand: 'fist' | 'claw' | 'open' | 'pincer' | 'none'; size: number; look?: Look; layer?: string; main?: boolean }) {
  const look = o.look ?? b.looks.skin;
  const { claw, horn } = b.looks;
  const s = o.side > 0 ? 'L' : 'R';
  const base = o.name ?? 'arm';
  const names = o.pts.map((p, i) => m.bone(`${base}${i}.${s}`, p, i ? `${base}${i - 1}.${s}` : o.parent));
  const layer = o.layer ?? 'body';
  m.limb(look, o.pts[0], o.pts[1], o.r[0], o.r[1], { bone: names[0], layer, blend: 0.06 });
  m.limb(look, o.pts[1], o.pts[2], o.r[1] * 1.08, o.r[2], { bone: names[1], layer, blend: 0.04 });
  const h = o.pts[2];
  const d = flat(add(h, o.pts[1], -1));
  const q = o.size;
  m.use(names[2]);
  const at = (f: number, x = 0, z = 0): V3 => [h[0] + d[0] * f * q + x * q, h[1] + d[1] * f * q, h[2] + d[2] * f * q + z * q];
  if (o.hand === 'fist') {
    m.ball(look, at(0.45), [q * 0.72, q * 0.72, q * 0.78], { layer, blend: 0.05 });
    for (const t of [-0.45, -0.15, 0.15, 0.45]) m.ball(look, at(0.85, 0, t), [q * 0.34, q * 0.3, q * 0.2], { layer, blend: 0.015 });
    m.ball(look, at(0.5, -o.side * 0.2, 0.7), [q * 0.26, q * 0.4, q * 0.26], { layer, blend: 0.03 });
  } else if (o.hand === 'claw' || o.hand === 'open') {
    m.ball(look, at(0.4), [q * 0.45, q * 0.5, q * 0.6], { layer, blend: 0.05 });
    for (const t of [-0.6, -0.2, 0.2, 0.6]) {
      const mid = at(1.05, o.side * 0.05, t * 0.95);
      const end = at(1.5, -o.side * 0.15, t * 1.2);
      m.tube(look, [at(0.6, 0, t * 0.7), mid, end], [q * 0.2, q * 0.17, q * 0.12], undefined, { layer, blend: 0.02 });
      if (o.hand === 'claw' || b.words.has('claws')) m.sweep(claw, [end, add(end, [-o.side * 0.08 + d[0] * 0.3, d[1] * 0.3, d[2] * 0.3], q), add(end, [-o.side * 0.3 + d[0] * 0.6, d[1] * 0.6, d[2] * 0.6], q)], [q * 0.12, q * 0.1, q * 0.01], { sides: 5 });
    }
  } else if (o.hand === 'pincer') {
    pincer(m, horn, at(0.2), d, q * 1.6, names[2], o.side);
  }
  m.motion.arms.push({ bones: names, side: o.side, main: o.main });
  return names;
}

/** A crab's claw: a round palm, a fixed finger and one that snaps. */
export function pincer(m: Model, look: Look, at: V3, dir: V3, s: number, bone: string, side: 1 | -1) {
  const d = flat(dir);
  const out: V3 = Math.abs(d[1]) > 0.8 ? [side, 0, 0] : flat([d[2] * side, 0.15, -d[0] * side]);
  const p = (f: number, o: number): V3 => [at[0] + (d[0] * f + out[0] * o) * s, at[1] + (d[1] * f + out[1] * o) * s, at[2] + (d[2] * f + out[2] * o) * s];
  m.use(bone).tube(look, [p(0, 0), p(0.45, 0.05), p(0.95, 0.22), p(1.45, 0.08)], [0.2 * s, 0.36 * s, 0.2 * s, 0.03 * s], undefined, { layer: `pincer${side}`, blend: 0.03 });
  const thumb = m.bone(`${bone}-thumb`, p(0.55, -0.22), bone);
  m.tube(look, [p(0.5, -0.2), p(0.9, -0.36), p(1.35, -0.12)], [0.17 * s, 0.14 * s, 0.03 * s], undefined, { layer: `thumb${side}`, blend: 0.03 });
  m.motion.jaws.push({ bone: thumb, open: 0 });
  m.use(bone);
}

export const straight = (a: V3, b: V3, r1: number, r2: number) => sweep([a, b], [r1, r2]);
