/**
 * Turns a die shape into triangles with softly rounded edges.
 *
 * The outside of a real die is a slightly smaller solid with a small ball rolled over it: flat faces, a strip of
 * a cylinder along each edge and a patch of the ball at each corner. Building it that way gives exact normals, so
 * light runs over the edges without any seams.
 */
import type { DieShape } from './shapes';
import { faceIncircle, fromPlanes, type Polyhedron } from './polyhedra';
import { add, cross, distance, dot, length, normalize, scale, slerpUnit, sub, type V3 } from './vec';

export interface DieMeshData {
  position: Float32Array;
  normal: Float32Array;
  /** Place inside the print window of the face, -1 to 1 across it. Far outside on edges and corners. */
  local: Float32Array;
  /** Print window (cell of the print texture) of each corner, or -1. */
  cell: Float32Array;
  /** Distance to the nearest edge of the flat face, in die radii. Below 0 on the rounded part. */
  rim: Float32Array;
  /** Place along that edge, -1 and 1 at its two corners. */
  along: Float32Array;
  index: Uint32Array;
}

const OUTSIDE = 9;

class Builder {
  position: number[] = [];
  normal: number[] = [];
  local: number[] = [];
  cell: number[] = [];
  rim: number[] = [];
  along: number[] = [];
  index: number[] = [];

  corner(p: V3, n: V3, x = OUTSIDE, y = OUTSIDE, cell = -1, rim = -1, along = 0): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.local.push(x, y);
    this.cell.push(cell);
    this.rim.push(rim);
    this.along.push(along);
    return this.cell.length - 1;
  }

  /** Adds a triangle, turned so that it faces along its normals. */
  triangle(a: number, b: number, c: number) {
    const at = (i: number): V3 => [this.position[i * 3], this.position[i * 3 + 1], this.position[i * 3 + 2]];
    const nn: V3 = [this.normal[a * 3], this.normal[a * 3 + 1], this.normal[a * 3 + 2]];
    const f = cross(sub(at(b), at(a)), sub(at(c), at(a)));
    if (length(f) < 1e-12) return;
    if (dot(f, nn) >= 0) this.index.push(a, b, c);
    else this.index.push(a, c, b);
  }
}

/** `d` is the distance to the nearest edge, `s` the place along that edge from -1 to 1. */
interface SkeletonPoint {
  x: number;
  y: number;
  d: number;
  s: number;
}

/** Splits a convex polygon so that the distance to its nearest edge is linear on every piece. */
export function skeleton(points: [number, number][]): SkeletonPoint[][] {
  const n = points.length;
  const lines = points.map((p, i) => {
    const q = points[(i + 1) % n];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const m: [number, number] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    return { m, c: m[0] * p[0] + m[1] * p[1] };
  });
  const meet = (a: number, b: number, t: number): [number, number] => {
    const [l, k] = [lines[a], lines[b]];
    const det = l.m[0] * k.m[1] - l.m[1] * k.m[0];
    const u = l.c + t;
    const v = k.c + t;
    return [(u * k.m[1] - v * l.m[1]) / det, (l.m[0] * v - k.m[0] * u) / det];
  };
  /** Inset at which edge e shrinks to nothing between its neighbours. */
  const collapse = (a: number, e: number, b: number): number => {
    const p0 = meet(a, e, 0);
    const p1 = meet(e, b, 0);
    const q0 = meet(a, e, 1);
    const q1 = meet(e, b, 1);
    const along: [number, number] = [-lines[e].m[1], lines[e].m[0]];
    const l0 = Math.abs((p1[0] - p0[0]) * along[0] + (p1[1] - p0[1]) * along[1]);
    const s0 = (p1[0] - p0[0]) * along[0] + (p1[1] - p0[1]) * along[1];
    const s1 = (q1[0] - q0[0]) * along[0] + (q1[1] - q0[1]) * along[1];
    const rate = (s0 - s1) * Math.sign(s0 || 1);
    return rate > 1e-9 ? l0 / rate : Infinity;
  };
  const parallel = (a: number, b: number) =>
    Math.abs(lines[a].m[0] * lines[b].m[1] - lines[a].m[1] * lines[b].m[0]) < 1e-9;

  const along = (e: number, [x, y]: [number, number]): number => {
    const p = points[e];
    const q = points[(e + 1) % n];
    const [dx, dy] = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2];
    return ((x - p[0] - dx) * dx + (y - p[1] - dy) * dy) / (dx * dx + dy * dy || 1);
  };

  const out: SkeletonPoint[][] = [];
  let active = lines.map((_, i) => i);
  let t = 0;
  for (let guard = 0; guard < n && active.length >= 3; guard++) {
    const k = active.length;
    let next = Infinity;
    for (let i = 0; i < k; i++) next = Math.min(next, collapse(active[(i + k - 1) % k], active[i], active[(i + 1) % k]));
    if (!Number.isFinite(next)) break;
    next = Math.max(next, t);
    const start = active.map((e, i) => meet(active[(i + k - 1) % k], e, t));
    const end = active.map((e, i) => meet(active[(i + k - 1) % k], e, next));
    for (let i = 0; i < k; i++) {
      const j = (i + 1) % k;
      const point = (p: [number, number], d: number): SkeletonPoint => ({ x: p[0], y: p[1], d, s: along(active[i], p) });
      out.push([point(start[i], t), point(start[j], t), point(end[j], next), point(end[i], next)]);
    }
    active = active.filter((_, i) => {
      const j = (i + 1) % k;
      return Math.hypot(end[j][0] - end[i][0], end[j][1] - end[i][1]) > 1e-6;
    });
    t = next;
    if (active.length >= 3 && active.some((e, i) => parallel(e, active[(i + 1) % active.length]))) break;
  }
  return out;
}

const cache = new Map<string, DieMeshData>();

/**
 * @param edge 0 is a sharp casino edge, 1 is as round as a pebble
 * @param detail 1 for dice on a tray, 2 for a close look
 */
export function dieMesh(shape: DieShape, edge: number, detail: 1 | 2 = 1): DieMeshData {
  const key = `${shape.id}:${edge.toFixed(3)}:${detail}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const data = build(shape, edge, detail);
  if (cache.size > 120) cache.delete(cache.keys().next().value!);
  cache.set(key, data);
  return data;
}

function build(shape: DieShape, edge: number, detail: 1 | 2): DieMeshData {
  const outer = shape.solid;
  const thin = Math.min(...outer.distances);
  const share = 0.02 + 0.3 * Math.min(1, Math.max(0, edge));
  const r = Math.min(thin * (outer.distances.some((d) => Math.abs(d - thin) > 1e-6) ? Math.min(0.5, share * 1.6) : share), 0.3);
  const same = outer.distances.every((d) => Math.abs(d - outer.distances[0]) < 1e-9);
  const inner: Polyhedron = same
    ? { ...outer, vertices: outer.vertices.map((v) => scale(v, (thin - r) / thin)), distances: outer.distances.map((d) => d - r) }
    : fromPlanes(outer.normals, outer.distances.map((d) => d - r));

  const b = new Builder();
  const windowOf = new Map(shape.windows.map((w, i) => [w.face, { w, i }]));

  // Flat faces.
  inner.faces.forEach((corners, face) => {
    if (corners.length < 3) return;
    const n = inner.normals[face];
    const found = windowOf.get(face);
    const circle = faceIncircle(inner, face);
    const wide = faceIncircle(outer, face);
    const shrink = circle.radius / wide.radius;
    const foot = add(circle.centre, scale(n, r));
    const centre = found ? add(foot, scale(sub(found.w.centre, wide.centre), shrink)) : foot;
    const up = found ? found.w.up : normalize(sub(inner.vertices[corners[0]], circle.centre));
    const right = found ? found.w.right : cross(up, n);
    const half = found ? found.w.half * shrink : 1;
    const flat = corners.map((c): [number, number] => {
      const d = sub(add(inner.vertices[c], scale(n, r)), centre);
      return [dot(d, right), dot(d, up)];
    });
    for (const quad of skeleton(flat)) {
      const ids = quad.map((q) =>
        b.corner(
          add(centre, add(scale(right, q.x), scale(up, q.y))),
          n,
          found ? q.x / half : OUTSIDE,
          found ? q.y / half : OUTSIDE,
          found ? found.i : -1,
          q.d,
          q.s,
        ),
      );
      b.triangle(ids[0], ids[1], ids[2]);
      b.triangle(ids[0], ids[2], ids[3]);
    }
  });

  // Edges.
  const edges = new Map<string, { a: number; b: number; faces: number[] }>();
  inner.faces.forEach((f, face) => {
    f.forEach((a, i) => {
      const c = f[(i + 1) % f.length];
      const id = a < c ? `${a},${c}` : `${c},${a}`;
      const e = edges.get(id) ?? { a: Math.min(a, c), b: Math.max(a, c), faces: [] };
      e.faces.push(face);
      edges.set(id, e);
    });
  });
  const stepsFor = (n1: V3, n2: V3) => {
    const angle = Math.acos(Math.min(1, Math.max(-1, dot(n1, n2))));
    const size = Math.sqrt(r / 0.1);
    return Math.max(1, Math.min(detail === 2 ? 10 : 5, Math.round(angle * (detail === 2 ? 5 : 2.6) * Math.max(0.6, size))));
  };
  for (const e of edges.values()) {
    const [n1, n2] = [inner.normals[e.faces[0]], inner.normals[e.faces[1]]];
    const m = stepsFor(n1, n2);
    let last: [number, number] | null = null;
    for (let k = 0; k <= m; k++) {
      const n = slerpUnit(n1, n2, k / m);
      const now: [number, number] = [
        b.corner(add(inner.vertices[e.a], scale(n, r)), n),
        b.corner(add(inner.vertices[e.b], scale(n, r)), n),
      ];
      if (last) {
        b.triangle(last[0], last[1], now[1]);
        b.triangle(last[0], now[1], now[0]);
      }
      last = now;
    }
  }

  // Corners.
  inner.vertices.forEach((v, i) => {
    const around = inner.faces.map((f, face) => (f.includes(i) ? face : -1)).filter((f) => f >= 0);
    let middle: V3 = [0, 0, 0];
    for (const f of around) middle = add(middle, inner.normals[f]);
    middle = normalize(middle);
    const x = normalize(sub(inner.normals[around[0]], scale(middle, dot(inner.normals[around[0]], middle))));
    const y = cross(middle, x);
    around.sort((p, q) => {
      const a = inner.normals[p];
      const c = inner.normals[q];
      return Math.atan2(dot(a, y), dot(a, x)) - Math.atan2(dot(c, y), dot(c, x));
    });
    const ring: V3[] = [];
    around.forEach((f, k) => {
      const [n1, n2] = [inner.normals[f], inner.normals[around[(k + 1) % around.length]]];
      const m = stepsFor(n1, n2);
      for (let s = 0; s < m; s++) ring.push(slerpUnit(n1, n2, s / m));
    });
    const levels = Math.max(1, Math.round(ring.length / around.length / 1.5));
    let previous: number[] = ring.map((n) => b.corner(add(v, scale(n, r)), n));
    for (let l = 1; l <= levels; l++) {
      if (l === levels) {
        const tip = b.corner(add(v, scale(middle, r)), middle);
        previous.forEach((p, k) => b.triangle(p, previous[(k + 1) % previous.length], tip));
        break;
      }
      const now = ring.map((n) => {
        const m = slerpUnit(n, middle, l / levels);
        return b.corner(add(v, scale(m, r)), m);
      });
      previous.forEach((p, k) => {
        const q = (k + 1) % previous.length;
        b.triangle(p, previous[q], now[q]);
        b.triangle(p, now[q], now[k]);
      });
      previous = now;
    }
  });

  return {
    position: new Float32Array(b.position),
    normal: new Float32Array(b.normal),
    local: new Float32Array(b.local),
    cell: new Float32Array(b.cell),
    rim: new Float32Array(b.rim),
    along: new Float32Array(b.along),
    index: new Uint32Array(b.index),
  };
}

/** Largest gap between the rounded surface and the true solid, for tests. */
export function reach(data: DieMeshData): number {
  let far = 0;
  for (let i = 0; i < data.position.length; i += 3) {
    far = Math.max(far, distance([0, 0, 0], [data.position[i], data.position[i + 1], data.position[i + 2]]));
  }
  return far;
}
