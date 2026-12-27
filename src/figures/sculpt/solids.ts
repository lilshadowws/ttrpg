import { ExtrudeGeometry, Shape as Outline, Vector2 } from 'three';
import { curve, eulerMatrix } from './field';
import type { RawGeometry, V3 } from './types';

/**
 * Builders for hard-edged pieces: blades, horns, hair locks, capes, buckles. Each returns plain
 * triangle data around the origin or along the points it is given, ready for `Solid.geo`.
 */

type V2 = readonly [number, number];

const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Normals that stay smooth across soft bends and split along edges sharper than `crease` radians. */
export function withNormals(
  position: ArrayLike<number>,
  index: ArrayLike<number>,
  crease = 0.7,
): RawGeometry {
  const faces = index.length / 3;
  const fn: V3[] = [];
  const key = (i: number) =>
    `${Math.round((position[i * 3] as number) * 1e5)},${Math.round((position[i * 3 + 1] as number) * 1e5)},${Math.round((position[i * 3 + 2] as number) * 1e5)}`;
  const at = (i: number): V3 => [
    position[i * 3] as number,
    position[i * 3 + 1] as number,
    position[i * 3 + 2] as number,
  ];
  const around = new Map<string, number[]>();
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => at(index[f * 3 + k] as number)) as [V3, V3, V3];
    // Left unnormalised on purpose, so that big faces weigh more.
    fn.push(
      cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]),
    );
    for (let k = 0; k < 3; k++) {
      const id = key(index[f * 3 + k] as number);
      const l = around.get(id);
      if (l) l.push(f);
      else around.set(id, [f]);
    }
  }
  const cos = Math.cos(crease);
  const outP: number[] = [];
  const outN: number[] = [];
  const outI: number[] = [];
  const seen = new Map<string, number>();
  for (let f = 0; f < faces; f++) {
    const n = unit(fn[f] as V3);
    if (dot(fn[f] as V3, fn[f] as V3) === 0) continue;
    for (let k = 0; k < 3; k++) {
      const i = index[f * 3 + k] as number;
      const id = key(i);
      let s: V3 = [0, 0, 0];
      for (const g of around.get(id) as number[]) {
        const m = fn[g] as V3;
        if (dot(unit(m), n) >= cos) s = [s[0] + m[0], s[1] + m[1], s[2] + m[2]];
      }
      s = unit(s);
      const full = `${id}|${s.map((v) => Math.round(v * 200)).join()}`;
      let v = seen.get(full);
      if (v === undefined) {
        v = outP.length / 3;
        seen.set(full, v);
        outP.push(...at(i));
        outN.push(...s);
      }
      outI.push(v);
    }
  }
  return { position: outP, normal: outN, index: outI };
}

export interface SweepOptions {
  /** Corners around the cross-section. */
  sides?: number;
  /** Rings between two points. */
  steps?: number;
  /** Width of the cross-section along `up`, relative to its width across. 1 is round. */
  flat?: number;
  /** Which way the flat side faces at the start. */
  up?: V3;
  /** Full turns around the curve from start to end. */
  twist?: number;
  /** Depth of ring grooves, for horns, and how many there are. */
  ridges?: readonly [depth: number, count: number];
  /** Close the ends with a rounded cap. Default true. */
  cap?: boolean;
}

/** A tapered tube along a smooth curve: hair locks, horns, straps, bows, vines. */
export function sweep(
  pts: readonly V3[],
  radii: readonly number[],
  o: SweepOptions = {},
): RawGeometry {
  const { sides = 8, steps = 5, flat = 1, up = [0, 0, 1], twist = 0, ridges, cap = true } = o;
  const path = curve(
    pts,
    radii,
    pts.length > 2 || ridges ? steps : Math.max(1, Math.min(steps, 2)),
  );
  const n = path.length;
  const position: number[] = [];
  const index: number[] = [];
  let side: V3 = [1, 0, 0];
  const rings: { c: V3; r: number; t: V3; u: V3; v: V3 }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (path[Math.max(0, i - 1)] as { p: V3 }).p;
    const b = (path[Math.min(n - 1, i + 1)] as { p: V3 }).p;
    const t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (i === 0) {
      side = cross(up, t);
      if (Math.hypot(...side) < 1e-3) side = cross([1, 0, 0], t);
      side = unit(side);
    } else {
      // Carry the frame along the curve without letting it spin.
      const k = dot(side, t);
      side = unit([side[0] - t[0] * k, side[1] - t[1] * k, side[2] - t[2] * k]);
    }
    const f = i / Math.max(1, n - 1);
    const ang = twist * Math.PI * 2 * f;
    const v0 = cross(t, side);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const u: V3 = [side[0] * c + v0[0] * s, side[1] * c + v0[1] * s, side[2] * c + v0[2] * s];
    const { p, r } = path[i] as { p: V3; r: number };
    const groove = ridges ? 1 - ridges[0] * (0.5 + 0.5 * Math.cos(f * ridges[1] * Math.PI * 2)) : 1;
    rings.push({ c: p, r: r * groove, t, u, v: cross(t, u) });
  }
  const ring = (g: (typeof rings)[number], scale: number, push: number) => {
    const start = position.length / 3;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const cu = Math.cos(a) * g.r * scale;
      const cv = Math.sin(a) * g.r * scale * flat;
      position.push(
        g.c[0] + g.u[0] * cu + g.v[0] * cv + g.t[0] * push,
        g.c[1] + g.u[1] * cu + g.v[1] * cv + g.t[1] * push,
        g.c[2] + g.u[2] * cu + g.v[2] * cv + g.t[2] * push,
      );
    }
    return start;
  };
  const starts: number[] = [];
  const first = rings[0] as (typeof rings)[number];
  const last = rings[n - 1] as (typeof rings)[number];
  if (cap) starts.push(ring(first, 0.6, -first.r * 0.42 * Math.min(1, flat)));
  for (const g of rings) starts.push(ring(g, 1, 0));
  if (cap && last.r > 0.002) starts.push(ring(last, 0.6, last.r * 0.42 * Math.min(1, flat)));
  for (let i = 0; i < starts.length - 1; i++) {
    const a = starts[i] as number;
    const b = starts[i + 1] as number;
    for (let k = 0; k < sides; k++) {
      const m = (k + 1) % sides;
      index.push(a + k, a + m, b + m, a + k, b + m, b + k);
    }
  }
  const tip = (start: number, g: (typeof rings)[number], push: number, end: boolean) => {
    const c = position.length / 3;
    position.push(g.c[0] + g.t[0] * push, g.c[1] + g.t[1] * push, g.c[2] + g.t[2] * push);
    for (let k = 0; k < sides; k++) {
      const m = (k + 1) % sides;
      if (end) index.push(start + k, start + m, c);
      else index.push(start + m, start + k, c);
    }
  };
  tip(starts[0] as number, first, cap ? -first.r * 0.6 * Math.min(1, flat) : 0, false);
  tip(starts[starts.length - 1] as number, last, cap ? last.r * 0.6 * Math.min(1, flat) : 0, true);
  return withNormals(position, index, 1.2);
}

/** A pointed cone from `a` to `b`: claws, teeth, thorns, studs. */
export function spike(a: V3, b: V3, r: number, sides = 6): RawGeometry {
  const m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return sweep([a, m, b], [r, r * 0.62, r * 0.06], { sides, steps: 2, cap: false });
}

/** A surface of revolution around Y. The profile runs from bottom to top as [radius, height]. */
export function lathe(profile: readonly V2[], segments = 16, crease = 0.7): RawGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const [r, y] of profile) {
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      position.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < profile.length - 1; i++) {
    for (let k = 0; k < segments; k++) {
      const m = (k + 1) % segments;
      const a = i * segments + k;
      const b = i * segments + m;
      const c = a + segments;
      const d = b + segments;
      index.push(a, c, d, a, d, b);
    }
  }
  return withNormals(position, index, crease);
}

/**
 * A flat outline in the XY plane, given thickness along Z and a bevelled rim: shields, axe heads,
 * buckles, blades. The result is centred on z = 0.
 */
export function extrude(
  outline: readonly V2[],
  depth: number,
  bevel = 0,
  holes: readonly (readonly V2[])[] = [],
): RawGeometry {
  const shape = new Outline(outline.map(([x, y]) => new Vector2(x, y)));
  for (const h of holes) shape.holes.push(new Outline(h.map(([x, y]) => new Vector2(x, y))));
  const inner = Math.max(1e-4, depth - bevel * 2);
  const g = new ExtrudeGeometry(shape, {
    depth: inner,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
  const p = Array.from(g.getAttribute('position').array);
  for (let i = 2; i < p.length; i += 3) p[i] = (p[i] as number) - inner / 2;
  const index = Array.from({ length: p.length / 3 }, (_, i) => i);
  g.dispose();
  return withNormals(p, index, 0.5);
}

/** A double-edged blade that points up +Y from the origin, with a diamond cross-section. */
export function blade(
  length: number,
  width: number,
  thick: number,
  o: { tip?: number; taper?: number; curve?: number; rings?: number; oneEdge?: boolean } = {},
): RawGeometry {
  const { tip = width * 1.4, taper = 0.75, curve: bend = 0, rings = 8, oneEdge = false } = o;
  const position: number[] = [];
  const index: number[] = [];
  const body = length - tip;
  for (let i = 0; i <= rings; i++) {
    const f = i / rings;
    const y = body * f;
    const w = (width / 2) * (1 + (taper - 1) * f);
    const x = bend * (y / length) ** 2;
    if (oneEdge)
      position.push(
        x - w,
        y,
        0,
        x + w * 0.6,
        y,
        thick / 2,
        x + w,
        y,
        0,
        x + w * 0.6,
        y,
        -thick / 2,
      );
    else position.push(x - w, y, 0, x, y, thick / 2, x + w, y, 0, x, y, -thick / 2);
  }
  for (let i = 0; i < rings; i++) {
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k;
      const b = i * 4 + ((k + 1) % 4);
      index.push(a, b, b + 4, a, b + 4, a + 4);
    }
  }
  const top = position.length / 3;
  position.push(bend + (oneEdge ? (width / 2) * taper * 0.8 : 0), length, 0);
  const base = position.length / 3;
  position.push(0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const m = (k + 1) % 4;
    index.push(rings * 4 + k, rings * 4 + m, top);
    index.push(m, k, base);
  }
  return withNormals(position, index, 0.25);
}

/**
 * A cloth-like sheet with thickness. `at(u, v)` gives the point for u and v from 0 to 1.
 * The outside is the side you see when u runs to the right and v runs down.
 */
export function sheet(
  at: (u: number, v: number) => V3,
  nu: number,
  nv: number,
  thick: number,
): RawGeometry {
  const front: V3[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) front.push(at(i / nu, j / nv));
  const id = (i: number, j: number) => j * (nu + 1) + i;
  const normals = front.map((_, q) => {
    const i = q % (nu + 1);
    const j = Math.floor(q / (nu + 1));
    const l = front[id(Math.max(0, i - 1), j)] as V3;
    const r = front[id(Math.min(nu, i + 1), j)] as V3;
    const u = front[id(i, Math.max(0, j - 1))] as V3;
    const d = front[id(i, Math.min(nv, j + 1))] as V3;
    return unit(
      cross([d[0] - u[0], d[1] - u[1], d[2] - u[2]], [r[0] - l[0], r[1] - l[1], r[2] - l[2]]),
    );
  });
  // Where a whole edge runs into one point there is no direction. Such corners take the one of the nearest row or column.
  const flat = (m: V3) => m[0] ** 2 + m[1] ** 2 + m[2] ** 2 < 0.2;
  const known = normals.map((m) => !flat(m));
  normals.forEach((m, q) => {
    if (known[q]) return;
    const i = q % (nu + 1);
    const j = Math.floor(q / (nu + 1));
    for (let k = 1; k <= Math.max(nu, nv); k++) {
      const near = [[i, j - k], [i, j + k], [i - k, j], [i + k, j], [i - k, j - k], [i + k, j + k], [i - k, j + k], [i + k, j - k]].find(
        ([a, b]) => a! >= 0 && a! <= nu && b! >= 0 && b! <= nv && known[id(a!, b!)],
      );
      if (near) {
        normals[q] = normals[id(near[0]!, near[1]!)]!;
        return;
      }
    }
    normals[q] = [0, 1, 0];
  });
  const n = front.length;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (const p of front) position.push(...p);
  for (const m of normals) normal.push(...m);
  front.forEach((p, i) => {
    const m = normals[i] as V3;
    position.push(p[0] - m[0] * thick, p[1] - m[1] * thick, p[2] - m[2] * thick);
  });
  for (const m of normals) normal.push(-m[0], -m[1], -m[2]);
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = id(i, j);
      const b = id(i + 1, j);
      const c = id(i + 1, j + 1);
      const d = id(i, j + 1);
      index.push(a, d, c, a, c, b);
      index.push(n + a, n + c, n + d, n + a, n + b, n + c);
    }
  }
  const rim = (a: number, b: number) => index.push(a, b, n + b, a, n + b, n + a);
  for (let i = 0; i < nu; i++) {
    rim(id(i, 0), id(i + 1, 0));
    rim(id(i + 1, nv), id(i, nv));
  }
  for (let j = 0; j < nv; j++) {
    rim(id(0, j + 1), id(0, j));
    rim(id(nu, j), id(nu, j + 1));
  }
  return { position, normal, index };
}

/** A faceted crystal: a bipyramid with flat faces. */
export function gem(r: number, height: number, sides = 6, waist = 0.35): RawGeometry {
  const position: number[] = [];
  const index: number[] = [];
  position.push(0, -height * waist, 0, 0, height * (1 - waist), 0);
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * Math.PI * 2;
    position.push(Math.cos(a) * r, 0, Math.sin(a) * r);
  }
  for (let k = 0; k < sides; k++) {
    const a = 2 + k;
    const b = 2 + ((k + 1) % sides);
    index.push(0, a, b, 1, b, a);
  }
  return withNormals(position, index, 0.1);
}

/** A sphere, or an ellipsoid when `r` has three radii. */
export function orb(r: number | V3, rings = 8, sides = 12): RawGeometry {
  const s: V3 = typeof r === 'number' ? [r, r, r] : r;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const b = (j / rings) * Math.PI;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const n: V3 = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)];
      position.push(n[0] * s[0], n[1] * s[1], n[2] * s[2]);
      normal.push(...unit([n[0] / s[0], n[1] / s[1], n[2] / s[2]]));
    }
  }
  const w = sides + 1;
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sides; i++) {
      const a = j * w + i;
      if (j > 0) index.push(a, a + 1, a + w + 1);
      if (j < rings - 1) index.push(a, a + w + 1, a + w);
    }
  }
  return { position, normal, index };
}

/** A block with bevelled edges, centred on the origin. */
export function block(size: V3, bevel = 0.004): RawGeometry {
  const [x, y] = [size[0] / 2, size[1] / 2];
  const b = Math.min(bevel, x * 0.8, y * 0.8, size[2] * 0.4);
  return extrude(
    [
      [-x, -y + b],
      [-x + b, -y],
      [x - b, -y],
      [x, -y + b],
      [x, y - b],
      [x - b, y],
      [-x + b, y],
      [-x, y - b],
    ],
    size[2],
    b,
  );
}

/** A ring around Y. */
export function hoop(R: number, r: number, segments = 20, sides = 6): RawGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    for (let k = 0; k < sides; k++) {
      const b = (k / sides) * Math.PI * 2;
      const n: V3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      position.push(
        Math.cos(a) * (R + r * Math.cos(b)),
        r * Math.sin(b),
        Math.sin(a) * (R + r * Math.cos(b)),
      );
      normal.push(...n);
      const p = i * sides + k;
      const q = i * sides + ((k + 1) % sides);
      const s = ((i + 1) % segments) * sides + k;
      const t = ((i + 1) % segments) * sides + ((k + 1) % sides);
      index.push(p, q, t, p, t, s);
    }
  }
  return { position, normal, index };
}

/** Moves, turns and stretches a piece: scale first, then rotation, then position. */
export function place(
  g: RawGeometry,
  at: V3,
  rot: V3 = [0, 0, 0],
  scale: number | V3 = 1,
): RawGeometry {
  const s: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
  const m = eulerMatrix(rot);
  const turn = (x: number, y: number, z: number): V3 => [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
  const position: number[] = [];
  const normal: number[] = [];
  for (let i = 0; i < g.position.length; i += 3) {
    const p = turn(
      (g.position[i] as number) * s[0],
      (g.position[i + 1] as number) * s[1],
      (g.position[i + 2] as number) * s[2],
    );
    position.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]);
    const n = turn(
      (g.normal[i] as number) / s[0],
      (g.normal[i + 1] as number) / s[1],
      (g.normal[i + 2] as number) / s[2],
    );
    normal.push(...unit(n));
  }
  const flip = s[0] * s[1] * s[2] < 0;
  const index = Array.from(g.index);
  if (flip) {
    for (let i = 0; i < index.length; i += 3) {
      const t = index[i + 1] as number;
      index[i + 1] = index[i + 2] as number;
      index[i + 2] = t;
    }
  }
  return { position, normal, index, ...(g.color ? { color: g.color } : {}) };
}

/** Places a piece that was built along +Y so that it runs from `a` toward `b`. `roll` turns it around that line. */
export function along(g: RawGeometry, a: V3, b: V3, roll = 0, scale: number | V3 = 1): RawGeometry {
  const y = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  let x = cross(y, [0, 0, 1]);
  if (Math.hypot(...x) < 1e-3) x = cross(y, [0, 1, 0]);
  x = unit(x);
  let z = cross(x, y);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const x2: V3 = [x[0] * c + z[0] * s, x[1] * c + z[1] * s, x[2] * c + z[2] * s];
  z = cross(x2, y);
  const k: V3 = typeof scale === 'number' ? [scale, scale, scale] : scale;
  const position: number[] = [];
  const normal: number[] = [];
  for (let i = 0; i < g.position.length; i += 3) {
    const p: V3 = [
      (g.position[i] as number) * k[0],
      (g.position[i + 1] as number) * k[1],
      (g.position[i + 2] as number) * k[2],
    ];
    position.push(
      a[0] + x2[0] * p[0] + y[0] * p[1] + z[0] * p[2],
      a[1] + x2[1] * p[0] + y[1] * p[1] + z[1] * p[2],
      a[2] + x2[2] * p[0] + y[2] * p[1] + z[2] * p[2],
    );
    const n: V3 = [
      (g.normal[i] as number) / k[0],
      (g.normal[i + 1] as number) / k[1],
      (g.normal[i + 2] as number) / k[2],
    ];
    normal.push(
      ...unit([
        x2[0] * n[0] + y[0] * n[1] + z[0] * n[2],
        x2[1] * n[0] + y[1] * n[1] + z[1] * n[2],
        x2[2] * n[0] + y[2] * n[1] + z[2] * n[2],
      ]),
    );
  }
  return { position, normal, index: Array.from(g.index), ...(g.color ? { color: g.color } : {}) };
}

/** The mirror image across x = 0. */
export function flipX(g: RawGeometry): RawGeometry {
  return place(g, [0, 0, 0], [0, 0, 0], [-1, 1, 1]);
}

/** Joins several pieces into one. Colours are kept if any piece has them. */
export function join(...parts: readonly RawGeometry[]): RawGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const color: number[] = [];
  const coloured = parts.some((p) => p.color);
  for (const p of parts) {
    const start = position.length / 3;
    for (let i = 0; i < p.position.length; i++) {
      position.push(p.position[i] as number);
      normal.push(p.normal[i] as number);
      if (coloured) color.push(p.color ? (p.color[i] as number) : 1);
    }
    for (let i = 0; i < p.index.length; i++) index.push((p.index[i] as number) + start);
  }
  return { position, normal, index, ...(coloured ? { color } : {}) };
}
