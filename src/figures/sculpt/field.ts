import type { Look, Shape, Texture, V3, Volume } from './types';

/**
 * Signed distance fields. Every shape is compiled to a flat record with one hidden class, so the
 * inner loop of the mesher stays fast. Distances are negative inside.
 */

export const TEXTURES: readonly Texture[] = [
  'none',
  'scales',
  'fur',
  'feathers',
  'bark',
  'stone',
  'cloth',
  'slime',
  'leather',
  'chain',
  'metal',
  'wood',
  'hair',
  'fine-scales',
  'down',
  'skin',
];

const BALL = 0;
const LIMB = 1;
const CONE = 2;
const BOX = 3;
const TORUS = 4;
const TUBE = 5;
const PLATE = 6;
const HULL = 7;

export const ADD = 0;
export const CUT = 1;
export const PAINT = 2;

// Layout of one shape's record in `Field.f`.
const STRIDE = 44;
const CX = 0; // centre of the local frame, 3 numbers
const ROT = 3; // rotation into the local frame, 9 numbers
const SCALE = 12; // 3 numbers, then the smallest of them
const P = 16; // up to 12 parameters, their meaning depends on the kind
const SPHERE = 28; // bounding sphere: centre and radius
const BLEND = 32;
const LOOK = 33; // red, green, blue, roughness, metalness, glow

// Layout of one tube segment in `Field.data`: a round cone, its bounding sphere, and where it lies
// along the curve.
const SEG = 17;

/**
 * A group of shapes, packed into flat arrays. The mesher evaluates these millions of times, and
 * typed arrays keep that several times faster than objects.
 */
export interface Field {
  count: number;
  f: Float64Array;
  kind: Uint8Array;
  op: Uint8Array;
  /** Bit 0: rotated. Bit 1: stretched. */
  flags: Uint8Array;
  tex: Uint8Array;
  bone: Int32Array;
  /** Curve samples of tubes and corners of plates. */
  data: Float64Array;
  dataAt: Int32Array;
  dataCount: Int32Array;
  /** For tubes with several bones: one bone per control point. */
  boneOf: (Int32Array | null)[];
  /** For hulls: the volume they are cut from. `boneOf` then holds the numbers of its bones. */
  volume: (Volume | null)[];
}

export const blendOf = (F: Field, i: number) => F.f[i * STRIDE + BLEND]!;
export const lookAt = (F: Field, i: number, k: number) => F.f[i * STRIDE + LOOK + k]!;
export const sphereOf = (F: Field, i: number, k: number) => F.f[i * STRIDE + SPHERE + k]!;

/** Converts a CSS hex colour to linear RGB. */
export function linearRgb(hex: string): [number, number, number] {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = Number.parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0.5, 0.5, 0.5];
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

export function lookOf(look: Look) {
  const [red, green, blue] = linearRgb(look.color);
  return {
    red,
    green,
    blue,
    rough: look.rough ?? 0.62,
    metal: look.metal ?? 0,
    glow: look.glow ?? 0,
    tex: Math.max(0, TEXTURES.indexOf(look.tex ?? 'none')),
  };
}

type M3 = [number, number, number, number, number, number, number, number, number];

/** Row-major rotation matrix for Euler angles in XYZ order, the same convention as three.js. */
export function eulerMatrix(e: V3): M3 {
  const a = Math.cos(e[0]);
  const b = Math.sin(e[0]);
  const c = Math.cos(e[1]);
  const d = Math.sin(e[1]);
  const f = Math.cos(e[2]);
  const g = Math.sin(e[2]);
  return [
    c * f,
    -c * g,
    d,
    a * g + b * d * f,
    a * f - b * d * g,
    -b * c,
    b * g - a * d * f,
    b * f + a * d * g,
    a * c,
  ];
}

const EMPTY = new Float64Array(0);

function flipName(name: string): string {
  if (name.endsWith('.L')) return `${name.slice(0, -2)}.R`;
  if (name.endsWith('.R')) return `${name.slice(0, -2)}.L`;
  return name;
}
const flipPoint = (p: V3): V3 => [-p[0], p[1], p[2]];

/** The copy of a shape on the other side of the body. */
export function mirrored(shape: Shape): Shape {
  const s = { ...shape, bone: flipName(shape.bone) } as Shape;
  // Pairs that must never melt together, such as boots, use layers named `boots.L` and `boots.R`.
  if (s.layer) s.layer = flipName(s.layer);
  if (s.rot) s.rot = [s.rot[0], -s.rot[1], -s.rot[2]];
  switch (s.kind) {
    case 'ball':
    case 'box':
    case 'torus':
      s.at = flipPoint(s.at);
      break;
    case 'limb':
    case 'cone':
      s.a = flipPoint(s.a);
      s.b = flipPoint(s.b);
      break;
    case 'tube':
      s.pts = s.pts.map(flipPoint);
      if (s.bones) s.bones = s.bones.map(flipName);
      break;
    case 'plate':
      s.pts = s.pts.map(flipPoint).reverse();
      break;
    case 'hull':
      // The volume holds both sides already.
      if (s.between) s.between = [flipPoint(s.between[0]), flipPoint(s.between[1])];
      if (s.side) s.side = s.side === 1 ? -1 : 1;
      break;
  }
  return s;
}

/** Points along a centripetal-like Catmull-Rom curve, with radii and the control position `t`. */
export function curve(
  pts: readonly V3[],
  radii: readonly number[],
  steps: number,
): { p: V3; r: number; t: number }[] {
  const n = pts.length;
  const out: { p: V3; r: number; t: number }[] = [];
  const at = (i: number) => pts[Math.min(n - 1, Math.max(0, i))]!;
  const rad = (i: number) => radii[Math.min(radii.length - 1, Math.max(0, i))] ?? 0.01;
  if (n === 1) return [{ p: at(0), r: rad(0), t: 0 }];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      const u2 = u * u;
      const u3 = u2 * u;
      const w0 = -0.5 * u3 + u2 - 0.5 * u;
      const w1 = 1.5 * u3 - 2.5 * u2 + 1;
      const w2 = -1.5 * u3 + 2 * u2 + 0.5 * u;
      const w3 = 0.5 * u3 - 0.5 * u2;
      const mix = (d: 0 | 1 | 2) => p0[d] * w0 + p1[d] * w1 + p2[d] * w2 + p3[d] * w3;
      const r = rad(i - 1) * w0 + rad(i) * w1 + rad(i + 1) * w2 + rad(i + 2) * w3;
      const lo = Math.min(rad(i), rad(i + 1));
      out.push({ p: [mix(0), mix(1), mix(2)], r: Math.max(r, lo * 0.5), t: i + u });
    }
  }
  out.push({ p: at(n - 1), r: rad(n - 1), t: n - 1 });
  return out;
}

const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/**
 * A round cone as 11 numbers: start, unit axis, length, and the slope of its side. That form needs
 * only one or two square roots to evaluate.
 */
function roundConeRecord(a: V3, b: V3, ra: number, rb: number): number[] {
  const d = sub(b, a);
  const h = len(d);
  if (h <= Math.abs(ra - rb) + 1e-6) {
    // One end swallows the other: a ball, written as a cone without length.
    const big = ra >= rb ? a : b;
    const r = Math.max(ra, rb);
    return [big[0], big[1], big[2], 0, 1, 0, 0, 0, 1, r, r];
  }
  const slope = (ra - rb) / h;
  return [
    a[0],
    a[1],
    a[2],
    d[0] / h,
    d[1] / h,
    d[2] / h,
    h,
    slope,
    Math.sqrt(1 - slope * slope),
    ra,
    rb,
  ];
}

/** Packs shapes for evaluation. `boneIndex` turns a bone name into its number. */
export function compile(shapes: readonly Shape[], boneIndex: (name: string) => number): Field {
  const n = shapes.length;
  const F: Field = {
    count: n,
    f: new Float64Array(n * STRIDE),
    kind: new Uint8Array(n),
    op: new Uint8Array(n),
    flags: new Uint8Array(n),
    tex: new Uint8Array(n),
    bone: new Int32Array(n),
    data: EMPTY,
    dataAt: new Int32Array(n),
    dataCount: new Int32Array(n),
    boneOf: new Array<Int32Array | null>(n).fill(null),
    volume: new Array<Volume | null>(n).fill(null),
  };
  const extra: number[] = [];
  shapes.forEach((shape, i) => compileOne(F, extra, shape, i, boneIndex));
  F.data = Float64Array.from(extra);
  return F;
}

function compileOne(
  F: Field,
  extra: number[],
  shape: Shape,
  i: number,
  boneIndex: (name: string) => number,
) {
  const o = i * STRIDE;
  const f = F.f;
  const look = lookOf(shape);
  F.op[i] = shape.op === 'cut' ? CUT : shape.op === 'paint' ? PAINT : ADD;
  F.tex[i] = look.tex;
  F.bone[i] = boneIndex(shape.bone);
  f[o + BLEND] = Math.max(0, shape.blend ?? 0.03);
  f.set([look.red, look.green, look.blue, look.rough, look.metal, look.glow], o + LOOK);
  f.set([1, 0, 0, 0, 1, 0, 0, 0, 1], o + ROT);

  const s = shape.scale ?? [1, 1, 1];
  const sx = Math.max(1e-4, Math.abs(s[0]));
  const sy = Math.max(1e-4, Math.abs(s[1]));
  const sz = Math.max(1e-4, Math.abs(s[2]));
  f.set([sx, sy, sz, Math.min(sx, sy, sz)], o + SCALE);
  if (sx !== 1 || sy !== 1 || sz !== 1) F.flags[i]! |= 2;
  const smax = Math.max(sx, sy, sz);

  const params = (...v: number[]) => f.set(v, o + P);
  const ballOf = (r: V3) => {
    F.kind[i] = BALL;
    const x = Math.max(1e-4, r[0]);
    const y = Math.max(1e-4, r[1]);
    const z = Math.max(1e-4, r[2]);
    params(x, y, z, Math.min(x, y, z), x === y && y === z ? 1 : 0);
  };

  // The local frame sits at the shape's own centre, so that scale and rotation act around it.
  let centre: V3 = [0, 0, 0];
  let reach = 0;
  switch (shape.kind) {
    case 'ball': {
      centre = shape.at;
      const r: V3 = typeof shape.r === 'number' ? [shape.r, shape.r, shape.r] : shape.r;
      ballOf(r);
      reach = Math.max(r[0], r[1], r[2]);
      break;
    }
    case 'limb': {
      centre = mid(shape.a, shape.b);
      const a = sub(shape.a, centre);
      const b = sub(shape.b, centre);
      const l = len(sub(b, a));
      const ra = Math.max(1e-4, shape.ra);
      const rb = Math.max(1e-4, shape.rb);
      if (l <= Math.abs(ra - rb) + 1e-5) {
        // One end swallows the other, so the shape is just the bigger ball.
        const big = ra >= rb ? a : b;
        const r = Math.max(ra, rb);
        ballOf([r, r, r]);
        centre = [centre[0] + big[0], centre[1] + big[1], centre[2] + big[2]];
        reach = r;
      } else {
        F.kind[i] = LIMB;
        params(...roundConeRecord(a, b, ra, rb));
        reach = l / 2 + Math.max(ra, rb);
      }
      break;
    }
    case 'cone': {
      centre = mid(shape.a, shape.b);
      const a = sub(shape.a, centre);
      const b = sub(shape.b, centre);
      const l = Math.max(1e-4, len(sub(b, a)));
      const round = Math.min(shape.round ?? 0, l * 0.45, Math.max(shape.ra, shape.rb) * 0.9);
      const k = round / l;
      const d = sub(b, a);
      F.kind[i] = CONE;
      params(
        a[0] + d[0] * k,
        a[1] + d[1] * k,
        a[2] + d[2] * k,
        d[0] * (1 - 2 * k),
        d[1] * (1 - 2 * k),
        d[2] * (1 - 2 * k),
        Math.max(1e-4, shape.ra - round),
        Math.max(1e-4, shape.rb - round),
        round,
      );
      reach = Math.hypot(l / 2, Math.max(shape.ra, shape.rb));
      break;
    }
    case 'box': {
      centre = shape.at;
      const [w, h, d] = shape.size;
      const round = Math.min(shape.round, Math.min(w, h, d) / 2);
      F.kind[i] = BOX;
      params(w / 2 - round, h / 2 - round, d / 2 - round, round);
      reach = Math.hypot(w, h, d) / 2;
      break;
    }
    case 'torus': {
      centre = shape.at;
      F.kind[i] = TORUS;
      params(shape.R, shape.r);
      reach = shape.R + shape.r;
      break;
    }
    case 'tube': {
      const samples = curve(shape.pts, shape.r, shape.pts.length > 2 ? 5 : 1);
      let lo: V3 = [Infinity, Infinity, Infinity];
      let hi: V3 = [-Infinity, -Infinity, -Infinity];
      for (const { p, r } of samples) {
        lo = [Math.min(lo[0], p[0] - r), Math.min(lo[1], p[1] - r), Math.min(lo[2], p[2] - r)];
        hi = [Math.max(hi[0], p[0] + r), Math.max(hi[1], p[1] + r), Math.max(hi[2], p[2] + r)];
      }
      centre = mid(lo, hi);
      F.kind[i] = TUBE;
      F.dataAt[i] = extra.length;
      F.dataCount[i] = Math.max(1, samples.length - 1);
      samples.forEach(({ p, r, t }, k) => {
        const q = sub(p, centre);
        reach = Math.max(reach, len(q) + r);
        const next = samples[k + 1] ?? (samples.length === 1 ? samples[0]! : undefined);
        if (!next) return;
        const e = sub(next.p, centre);
        const c = mid(q, e);
        extra.push(...roundConeRecord(q, e, r, next.r));
        extra.push(c[0], c[1], c[2], len(sub(e, q)) / 2 + Math.max(r, next.r), t, next.t - t);
      });
      if (shape.bones) F.boneOf[i] = Int32Array.from(shape.bones, boneIndex);
      break;
    }
    case 'plate': {
      // A frame in the polygon's plane from Newell's normal, then corners in 2D.
      const pts = shape.pts;
      let c: V3 = [0, 0, 0];
      for (const p of pts) {
        c = [c[0] + p[0] / pts.length, c[1] + p[1] / pts.length, c[2] + p[2] / pts.length];
      }
      let nx = 0;
      let ny = 0;
      let nz = 0;
      pts.forEach((p, k) => {
        const q = pts[(k + 1) % pts.length]!;
        nx += (p[1] - q[1]) * (p[2] + q[2]);
        ny += (p[2] - q[2]) * (p[0] + q[0]);
        nz += (p[0] - q[0]) * (p[1] + q[1]);
      });
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      const ref: V3 = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let ux = ref[1] * nz - ref[2] * ny;
      let uy = ref[2] * nx - ref[0] * nz;
      let uz = ref[0] * ny - ref[1] * nx;
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul;
      uy /= ul;
      uz /= ul;
      const vx = ny * uz - nz * uy;
      const vy = nz * ux - nx * uz;
      const vz = nx * uy - ny * ux;
      F.kind[i] = PLATE;
      F.dataAt[i] = extra.length;
      F.dataCount[i] = pts.length;
      for (const p of pts) {
        const d = sub(p, c);
        extra.push(d[0] * ux + d[1] * uy + d[2] * uz, d[0] * vx + d[1] * vy + d[2] * vz);
        reach = Math.max(reach, len(d) + shape.thick);
      }
      params(shape.thick / 2, ux, uy, uz, vx, vy, vz, nx, ny, nz);
      centre = c;
      break;
    }
  }

  if (shape.kind === 'hull') {
    const { volume, between, puff, flare = 0, side = 0 } = shape;
    F.kind[i] = HULL;
    F.volume[i] = volume;
    F.boneOf[i] = Int32Array.from(volume.bones, boneIndex);
    const [nx, ny, nz] = volume.size;
    const half: V3 = [((nx - 1) * volume.cell) / 2, ((ny - 1) * volume.cell) / 2, ((nz - 1) * volume.cell) / 2];
    let ball: V3 = [volume.at[0] + half[0], volume.at[1] + half[1], volume.at[2] + half[2]];
    reach = len(half);
    if (between) {
      const d = sub(between[1], between[0]);
      const l = len(d) || 1;
      params(puff, flare, side, l, between[0][0], between[0][1], between[0][2], d[0] / l, d[1] / l, d[2] / l);
      const own = Math.hypot(l / 2, 0.5 * half[2] + half[2]);
      if (own < reach) {
        ball = mid(between[0], between[1]);
        reach = own;
      }
    } else params(puff, flare, side, 0);
    f.set([0, 0, 0], o + CX);
    f.set([ball[0], ball[1], ball[2], reach], o + SPHERE);
    return;
  }
  f.set(centre, o + CX);
  if (shape.rot) {
    // Going into the local frame takes the inverse rotation, which is the transpose.
    const m = eulerMatrix(shape.rot);
    f.set([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], o + ROT);
    F.flags[i]! |= 1;
  }
  f.set([centre[0], centre[1], centre[2], reach * smax], o + SPHERE);
}

let tubeBest = 0;
let tubeX = 0;
let tubeY = 0;
let tubeZ = 0;

/** Where on its curve a tube was closest in the last call to `distance`, counted in control points. */
export function lastTubeT(F: Field): number {
  const v = F.data;
  const o = tubeBest;
  const h = v[o + 6]!;
  const along =
    (tubeX - v[o]!) * v[o + 3]! + (tubeY - v[o + 1]!) * v[o + 4]! + (tubeZ - v[o + 2]!) * v[o + 5]!;
  const u = h > 0 ? Math.min(1, Math.max(0, along / h)) : 0;
  return v[o + 15]! + u * v[o + 16]!;
}

/** Distance to the round cone stored at `o` in `v`. */
function roundCone(v: Float64Array, o: number, x: number, y: number, z: number): number {
  const px = x - v[o]!;
  const py = y - v[o + 1]!;
  const pz = z - v[o + 2]!;
  const along = px * v[o + 3]! + py * v[o + 4]! + pz * v[o + 5]!;
  const square = px * px + py * py + pz * pz;
  const out = Math.sqrt(Math.max(0, square - along * along));
  const h = v[o + 6]!;
  const slope = v[o + 7]!;
  const side = v[o + 8]!;
  const k = along * side - out * slope;
  if (k < 0) return Math.sqrt(square) - v[o + 9]!;
  if (k > side * h) {
    const past = along - h;
    return Math.sqrt(out * out + past * past) - v[o + 10]!;
  }
  return out * side + along * slope - v[o + 9]!;
}

function cappedCone(
  px: number,
  py: number,
  pz: number,
  bax: number,
  bay: number,
  baz: number,
  ra: number,
  rb: number,
): number {
  const rba = rb - ra;
  const baba = bax * bax + bay * bay + baz * baz;
  const papa = px * px + py * py + pz * pz;
  const paba = (px * bax + py * bay + pz * baz) / baba;
  const x = Math.sqrt(Math.max(0, papa - paba * paba * baba));
  const cax = Math.max(0, x - (paba < 0.5 ? ra : rb));
  const cay = Math.abs(paba - 0.5) - 0.5;
  const k = rba * rba + baba;
  const g = Math.min(1, Math.max(0, (rba * (x - ra) + paba * baba) / k));
  const cbx = x - ra - g * rba;
  const cby = paba - g;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay * baba, cbx * cbx + cby * cby * baba));
}

/**
 * Signed distance from a point to shape `i`. Exact for most shapes, a close estimate for ellipsoids
 * and for anything stretched.
 */
export function distance(F: Field, i: number, x: number, y: number, z: number): number {
  const f = F.f;
  const o = i * STRIDE;
  let qx = x - f[o]!;
  let qy = y - f[o + 1]!;
  let qz = z - f[o + 2]!;
  const flags = F.flags[i]!;
  if (flags & 1) {
    const tx = f[o + 3]! * qx + f[o + 4]! * qy + f[o + 5]! * qz;
    const ty = f[o + 6]! * qx + f[o + 7]! * qy + f[o + 8]! * qz;
    qz = f[o + 9]! * qx + f[o + 10]! * qy + f[o + 11]! * qz;
    qx = tx;
    qy = ty;
  }
  if (flags & 2) {
    qx /= f[o + 12]!;
    qy /= f[o + 13]!;
    qz /= f[o + 14]!;
    return shapeDistance(F, i, o, qx, qy, qz) * f[o + 15]!;
  }
  return shapeDistance(F, i, o, qx, qy, qz);
}

/** Reads a volume between its grid points. Outside the grid the distance only grows. */
function sample(v: Volume, x: number, y: number, z: number): number {
  const [nx, ny, nz] = v.size;
  const gx = (x - v.at[0]) / v.cell;
  const gy = (y - v.at[1]) / v.cell;
  const gz = (z - v.at[2]) / v.cell;
  const cx = Math.min(nx - 1.001, Math.max(0, gx));
  const cy = Math.min(ny - 1.001, Math.max(0, gy));
  const cz = Math.min(nz - 1.001, Math.max(0, gz));
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const iz = Math.floor(cz);
  const tx = cx - ix;
  const ty = cy - iy;
  const tz = cz - iz;
  const d = v.distance;
  const g = (iz * ny + iy) * nx + ix;
  const s = nx;
  const l = nx * ny;
  const a = (d[g]! * (1 - tx) + d[g + 1]! * tx) * (1 - ty) + (d[g + s]! * (1 - tx) + d[g + s + 1]! * tx) * ty;
  const b = (d[g + l]! * (1 - tx) + d[g + l + 1]! * tx) * (1 - ty) + (d[g + l + s]! * (1 - tx) + d[g + l + s + 1]! * tx) * ty;
  const ox = gx - cx;
  const oy = gy - cy;
  const oz = gz - cz;
  const out = ox === 0 && oy === 0 && oz === 0 ? 0 : Math.sqrt(ox * ox + oy * oy + oz * oz) * v.cell;
  return a * (1 - tz) + b * tz + out;
}

/** The joints that move a hull at a point: calls `pull` with the number of the bone and its share. */
export function hullJoints(F: Field, i: number, x: number, y: number, z: number, pull: (bone: number, w: number) => void) {
  const v = F.volume[i]!;
  const bones = F.boneOf[i]!;
  const [nx, ny, nz] = v.size;
  const cx = Math.min(nx - 1.001, Math.max(0, (x - v.at[0]) / v.cell));
  const cy = Math.min(ny - 1.001, Math.max(0, (y - v.at[1]) / v.cell));
  const cz = Math.min(nz - 1.001, Math.max(0, (z - v.at[2]) / v.cell));
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const iz = Math.floor(cz);
  for (let c = 0; c < 8; c++) {
    const a = c & 1;
    const b = (c >> 1) & 1;
    const e = c >> 2;
    const w = (a ? cx - ix : 1 - cx + ix) * (b ? cy - iy : 1 - cy + iy) * (e ? cz - iz : 1 - cz + iz);
    const p = v.near[((iz + e) * ny + iy + b) * nx + ix + a]!;
    if (p < 0 || w <= 0) continue;
    for (let k = 0; k < 4; k++) {
      const s = v.weight[p * 4 + k]!;
      if (s > 0.01) pull(bones[v.joint[p * 4 + k]!]!, s * w);
    }
  }
}

export const isHull = (F: Field, i: number) => F.kind[i] === HULL;

function shapeDistance(F: Field, i: number, o: number, qx: number, qy: number, qz: number): number {
  const f = F.f;
  const p = o + P;
  switch (F.kind[i]) {
    case BALL: {
      if (f[p + 4] === 1) return Math.sqrt(qx * qx + qy * qy + qz * qz) - f[p]!;
      const ax = qx / f[p]!;
      const ay = qy / f[p + 1]!;
      const az = qz / f[p + 2]!;
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const gx = ax / f[p]!;
      const gy = ay / f[p + 1]!;
      const gz = az / f[p + 2]!;
      const k1 = Math.sqrt(gx * gx + gy * gy + gz * gz);
      return k1 < 1e-9 ? -f[p + 3]! : (k0 * (k0 - 1)) / k1;
    }
    case LIMB:
      return roundCone(f, p, qx, qy, qz);
    case CONE:
      return (
        cappedCone(
          qx - f[p]!,
          qy - f[p + 1]!,
          qz - f[p + 2]!,
          f[p + 3]!,
          f[p + 4]!,
          f[p + 5]!,
          f[p + 6]!,
          f[p + 7]!,
        ) - f[p + 8]!
      );
    case BOX: {
      const ax = Math.abs(qx) - f[p]!;
      const ay = Math.abs(qy) - f[p + 1]!;
      const az = Math.abs(qz) - f[p + 2]!;
      const ox = Math.max(ax, 0);
      const oy = Math.max(ay, 0);
      const oz = Math.max(az, 0);
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(ax, ay, az), 0) - f[p + 3]!;
    }
    case TORUS: {
      const m = Math.sqrt(qx * qx + qz * qz) - f[p]!;
      return Math.sqrt(m * m + qy * qy) - f[p + 1]!;
    }
    case HULL: {
      const length = f[p + 3]!;
      let d = sample(F.volume[i]!, qx, qy, qz);
      if (length > 0) {
        const t = (qx - f[p + 4]!) * f[p + 7]! + (qy - f[p + 5]!) * f[p + 8]! + (qz - f[p + 6]!) * f[p + 9]!;
        d -= f[p]! + f[p + 1]! * Math.min(1, Math.max(0, t / length));
        d = Math.max(d, -t, t - length);
      } else d -= f[p]!;
      const side = f[p + 2]!;
      return side === 0 ? d : Math.max(d, -qx * side);
    }
    case TUBE: {
      const v = F.data;
      let at = F.dataAt[i]!;
      const end = at + F.dataCount[i]! * SEG;
      let d = 1e3;
      let best = at;
      for (; at < end; at += SEG) {
        // Skip a segment when even its bounding sphere is farther than what we have.
        const cx = qx - v[at + 11]!;
        const cy = qy - v[at + 12]!;
        const cz = qz - v[at + 13]!;
        const far = d + v[at + 14]!;
        if (far <= 0 || cx * cx + cy * cy + cz * cz >= far * far) continue;
        const e = roundCone(v, at, qx, qy, qz);
        if (e < d) {
          d = e;
          best = at;
        }
      }
      tubeBest = best;
      tubeX = qx;
      tubeY = qy;
      tubeZ = qz;
      return d;
    }
    case PLATE: {
      const u = qx * f[p + 1]! + qy * f[p + 2]! + qz * f[p + 3]!;
      const w = qx * f[p + 4]! + qy * f[p + 5]! + qz * f[p + 6]!;
      const h = Math.abs(qx * f[p + 7]! + qy * f[p + 8]! + qz * f[p + 9]!);
      const v = F.data;
      const at = F.dataAt[i]!;
      const n = F.dataCount[i]!;
      let best = Infinity;
      let sign = 1;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        const ix = v[at + a * 2]!;
        const iy = v[at + a * 2 + 1]!;
        const jx = v[at + b * 2]!;
        const jy = v[at + b * 2 + 1]!;
        const ex = jx - ix;
        const ey = jy - iy;
        const wx = u - ix;
        const wy = w - iy;
        const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
        const bx = wx - ex * t;
        const by = wy - ey * t;
        best = Math.min(best, bx * bx + by * by);
        const c1 = w >= iy;
        const c2 = w < jy;
        const c3 = ex * wy > ey * wx;
        if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) sign = -sign;
      }
      // A rounded sheet: the rim is a half circle as wide as the plate is thick.
      const r = f[p]!;
      const flat = sign * Math.sqrt(best) + r;
      return flat > 0 ? Math.sqrt(flat * flat + h * h) - r : h - r;
    }
  }
  return 1e3;
}

/** A lower bound on how far the surface of shape `i` is from a point, with the right sign. */
export function bound(F: Field, i: number, x: number, y: number, z: number): number {
  const f = F.f;
  const o = i * STRIDE;
  const dx = x - f[o + SPHERE]!;
  const dy = y - f[o + SPHERE + 1]!;
  const dz = z - f[o + SPHERE + 2]!;
  const sphere = Math.sqrt(dx * dx + dy * dy + dz * dz) - f[o + SPHERE + 3]!;
  if (sphere > 0.05) return sphere;
  const p = o + P;
  if (F.kind[i] === BALL && f[p + 4] === 0) {
    let qx = dx;
    let qy = dy;
    let qz = dz;
    if (F.flags[i]! & 1) {
      qx = f[o + 3]! * dx + f[o + 4]! * dy + f[o + 5]! * dz;
      qy = f[o + 6]! * dx + f[o + 7]! * dy + f[o + 8]! * dz;
      qz = f[o + 9]! * dx + f[o + 10]! * dy + f[o + 11]! * dz;
    }
    qx /= f[o + 12]! * f[p]!;
    qy /= f[o + 13]! * f[p + 1]!;
    qz /= f[o + 14]! * f[p + 2]!;
    return (Math.sqrt(qx * qx + qy * qy + qz * qz) - 1) * f[p + 3]! * f[o + 15]!;
  }
  return distance(F, i, x, y, z);
}

/** Polynomial smooth minimum. With k = 0 it is a plain minimum. */
export function smin(a: number, b: number, k: number): number {
  const m = a < b ? a : b;
  if (k <= 0) return m;
  const h = k - Math.abs(a - b);
  return h > 0 ? m - (h * h) / (4 * k) : m;
}

/** The combined field of the first `n` shapes in `list`, at one point. */
export function evaluate(
  F: Field,
  list: Int32Array,
  n: number,
  x: number,
  y: number,
  z: number,
): number {
  let acc = 1e3;
  for (let k = 0; k < n; k++) {
    const i = list[k]!;
    const op = F.op[i];
    if (op === PAINT) continue;
    const d = distance(F, i, x, y, z);
    const blend = F.f[i * STRIDE + BLEND]!;
    acc = op === ADD ? smin(acc, d, blend) : -smin(-acc, d, blend);
  }
  return acc;
}
