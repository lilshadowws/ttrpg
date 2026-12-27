/**
 * Shapes of dice.
 *
 * Every die is described by its face planes: a list of outward unit normals plus the distance of each
 * plane from the centre. The solid is the intersection of those half spaces, found through the polar dual:
 * the hull of the points normal / distance has one facet per corner of the die.
 *
 * All sizes are relative: the largest corner distance of a die is `radius` below, where a d20 has radius 1.
 */
import { add, cross, dot, length, normalize, scale, sub, tangentTowards, type V3 } from './vec';

export interface Polyhedron {
  /** Corner positions. */
  vertices: V3[];
  /** Corner indices per face, counter-clockwise seen from outside. Same order as `normals`. */
  faces: number[][];
  normals: V3[];
  /** Distance of each face plane from the centre. */
  distances: number[];
}

const EPS = 1e-6;

/** One facet per supporting plane of a convex point cloud: unit normal, distance and the points on it. */
function hullFacets(points: V3[]): { normal: V3; h: number; on: number[] }[] {
  const facets: { normal: V3; h: number; on: number[] }[] = [];
  const n = points.length;
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const c = cross(sub(points[j], points[i]), sub(points[k], points[i]));
        const l = length(c);
        if (l < 1e-9) continue;
        let normal: V3 = scale(c, 1 / l);
        let h = dot(normal, points[i]);
        if (h < 0) {
          normal = scale(normal, -1);
          h = -h;
        }
        let supporting = true;
        for (let m = 0; m < n; m++) {
          if (dot(normal, points[m]) > h + EPS) {
            supporting = false;
            break;
          }
        }
        if (!supporting) continue;
        const key = `${Math.round(normal[0] * 1e4)},${Math.round(normal[1] * 1e4)},${Math.round(normal[2] * 1e4)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const on: number[] = [];
        for (let m = 0; m < n; m++) if (Math.abs(dot(normal, points[m]) - h) < 1e-5) on.push(m);
        facets.push({ normal, h, on });
      }
    }
  }
  return facets;
}

/** Intersects the half spaces normal · x <= distance. */
export function fromPlanes(normals: V3[], distances: number[]): Polyhedron {
  const dual = normals.map((n, i) => scale(n, 1 / distances[i]));
  const facets = hullFacets(dual);
  const vertices = facets.map((f) => scale(f.normal, 1 / f.h));
  const faces = normals.map((n, i) => {
    const corners = facets.map((f, v) => (f.on.includes(i) ? v : -1)).filter((v) => v >= 0);
    return sortAround(corners, vertices, n);
  });
  return { vertices, faces, normals, distances };
}

/** Orders corners counter-clockwise around the outward normal. */
function sortAround(corners: number[], vertices: V3[], n: V3): number[] {
  if (corners.length < 3) return corners;
  let centre: V3 = [0, 0, 0];
  for (const c of corners) centre = add(centre, vertices[c]);
  centre = scale(centre, 1 / corners.length);
  const x = tangentTowards(sub(vertices[corners[0]], centre), n);
  const y = cross(n, x);
  return corners
    .map((c) => {
      const d = sub(vertices[c], centre);
      return { c, a: Math.atan2(dot(d, y), dot(d, x)) };
    })
    .sort((p, q) => p.a - q.a)
    .map((p) => p.c);
}

/** Scales the solid so that its farthest corner is at `radius`. */
export function withRadius(p: Polyhedron, radius: number): Polyhedron {
  const max = Math.max(...p.vertices.map(length));
  const s = radius / max;
  return {
    vertices: p.vertices.map((v) => scale(v, s)),
    faces: p.faces,
    normals: p.normals,
    distances: p.distances.map((d) => d * s),
  };
}

/* ------------------------------------------------------------------------------------ face normals */

const PHI = (1 + Math.sqrt(5)) / 2;

/** All sign changes of (a, b, c), without duplicates for zeros. */
function signs(v: V3): V3[] {
  const out: V3[] = [];
  for (const x of v[0] === 0 ? [0] : [v[0], -v[0]])
    for (const y of v[1] === 0 ? [0] : [v[1], -v[1]])
      for (const z of v[2] === 0 ? [0] : [v[2], -v[2]]) out.push([x, y, z]);
  return out;
}
const cyclic = (v: V3): V3[] => [v, [v[1], v[2], v[0]], [v[2], v[0], v[1]]];
const permutations = (v: V3): V3[] => [...cyclic(v), ...cyclic([v[1], v[0], v[2]])];

function unique(points: V3[]): V3[] {
  const out: V3[] = [];
  for (const p of points) if (!out.some((q) => length(sub(p, q)) < 1e-6)) out.push(p);
  return out;
}
const orbit = (seeds: V3[], arrange: (v: V3) => V3[]): V3[] =>
  unique(seeds.flatMap(arrange).flatMap(signs)).map(normalize);

/** Corners of the solid whose dual has the wanted faces. */
const FACE_NORMALS = {
  tetrahedron: (): V3[] =>
    (
      [
        [1, 1, 1],
        [-1, -1, 1],
        [-1, 1, -1],
        [1, -1, -1],
      ] as V3[]
    ).map(normalize),
  cube: (): V3[] => orbit([[1, 0, 0]], permutations),
  octahedron: (): V3[] => orbit([[1, 1, 1]], cyclic),
  dodecahedron: (): V3[] => orbit([[0, 1, PHI]], cyclic),
  icosahedron: (): V3[] =>
    orbit(
      [
        [1, 1, 1],
        [0, 1 / PHI, PHI],
      ],
      cyclic,
    ),
  rhombicDodecahedron: (): V3[] => orbit([[1, 1, 0]], cyclic),
  deltoidalIcositetrahedron: (): V3[] => orbit([[1, 1, 1 + Math.SQRT2]], cyclic),
  rhombicTriacontahedron: (): V3[] =>
    orbit(
      [
        [0, 0, PHI],
        [0.5, PHI / 2, (PHI * PHI) / 2],
      ],
      cyclic,
    ),
  disdyakisDodecahedron: (): V3[] => orbit([[1, 1 + Math.SQRT2, 1 + 2 * Math.SQRT2]], permutations),
  deltoidalHexecontahedron: (): V3[] =>
    orbit(
      [
        [1, 1, PHI ** 3],
        [PHI ** 2, PHI, 2 * PHI],
        [2 + PHI, 0, PHI ** 2],
      ],
      cyclic,
    ),
  disdyakisTriacontahedron: (): V3[] =>
    orbit(
      [
        [1 / PHI, 1 / PHI, 3 + PHI],
        [2 / PHI, PHI, 1 + 2 * PHI],
        [1 / PHI, PHI ** 2, -1 + 3 * PHI],
        [2 * PHI - 1, 2, 2 + PHI],
        [PHI, 3, 2 * PHI],
      ],
      cyclic,
    ),
} as const;

/**
 * 2n kites around an axis: the d10 family, for an odd `n` (only then is each face parallel to another,
 * so that one lies flat on top). `tilt` is the elevation of the face normals in radians.
 */
function trapezohedronNormals(n: number, tilt: number): V3[] {
  const out: V3[] = [];
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  for (let i = 0; i < 2 * n; i++) {
    const a = (i * Math.PI) / n;
    out.push([c * Math.cos(a), i % 2 === 0 ? s : -s, c * Math.sin(a)]);
  }
  return out;
}

/** 2n triangles around an axis: two pyramids base to base. The d8 family, for an even `n`. */
function bipyramidNormals(n: number, tilt: number): V3[] {
  const out: V3[] = [];
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      out.push([c * Math.cos(a), side * s, c * Math.sin(a)]);
    }
  }
  return out;
}

/** Points spread evenly over a sphere, in opposite pairs, for the ball-shaped d100. */
function ballNormals(count: number): V3[] {
  const half = count / 2;
  const golden = Math.PI * (3 - Math.sqrt(5));
  let pts: V3[] = [];
  for (let i = 0; i < half; i++) {
    const y = 1 - (i + 0.5) / half;
    const r = Math.sqrt(1 - y * y);
    pts.push([r * Math.cos(golden * i), y, r * Math.sin(golden * i)]);
  }
  // Let the points push each other apart. Each one also carries its opposite.
  for (let step = 0; step < 220; step++) {
    const rate = 0.05 * (1 - step / 260);
    pts = pts.map((p, i) => {
      let f: V3 = [0, 0, 0];
      for (let j = 0; j < half; j++) {
        for (const s of [1, -1]) {
          if (j === i && s === 1) continue;
          const d = sub(p, scale(pts[j], s));
          const l2 = Math.max(1e-4, dot(d, d));
          f = add(f, scale(d, 1 / (l2 * Math.sqrt(l2))));
        }
      }
      const t = sub(f, scale(p, dot(f, p)));
      const l = length(t);
      return normalize(add(p, scale(t, Math.min(rate, (rate * l) / 40) / Math.max(l, 1e-6))));
    });
  }
  return [...pts, ...pts.map((p) => scale(p, -1))];
}

/* ------------------------------------------------------------------------------------------ bodies */

/** The body of a die, independent of what is printed on it. */
export type BodyId =
  | 'coin'
  | 'tetrahedron'
  | 'cube'
  | 'octahedron'
  | 'dodecahedron'
  | 'icosahedron'
  | 'rhombicDodecahedron'
  | 'deltoidalIcositetrahedron'
  | 'rhombicTriacontahedron'
  | 'disdyakisDodecahedron'
  | 'deltoidalHexecontahedron'
  | 'disdyakisTriacontahedron'
  | 'ball100'
  | `trapezohedron${number}`
  | `bipyramid${number}`
  | `crystal${number}`;

/** Prism with pointed ends that comes to rest on one of its `n` long sides. `n` must be even. */
function crystal(n: number): Polyhedron {
  const normals: V3[] = [];
  const distances: number[] = [];
  const width = n <= 4 ? 0.62 : n <= 6 ? 0.68 : 0.74;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    normals.push([0, Math.cos(a), Math.sin(a)]);
    distances.push(width);
  }
  const capTilt = 0.62;
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n;
      normals.push([
        side * Math.sin(capTilt),
        Math.cos(capTilt) * Math.cos(a),
        Math.cos(capTilt) * Math.sin(a),
      ]);
      distances.push(Math.sin(capTilt) * 1.62);
    }
  }
  return fromPlanes(normals, distances);
}

function coin(): Polyhedron {
  const sides = 36;
  const normals: V3[] = [
    [0, 1, 0],
    [0, -1, 0],
  ];
  const distances = [0.115, 0.115];
  for (let i = 0; i < sides; i++) {
    const a = (i * 2 * Math.PI) / sides;
    normals.push([Math.cos(a), 0, Math.sin(a)]);
    distances.push(1);
  }
  return fromPlanes(normals, distances);
}

const bodyCache = new Map<string, Polyhedron>();

/** Builds (once) the solid of a body, scaled so that its farthest corner is at distance 1. */
export function body(id: BodyId): Polyhedron {
  const cached = bodyCache.get(id);
  if (cached) return cached;
  let solid: Polyhedron;
  if (id === 'coin') solid = coin();
  else if (id.startsWith('crystal')) solid = crystal(Number(id.slice(7)));
  else if (id.startsWith('trapezohedron')) {
    const n = Number(id.slice(13));
    // Few sides look best at the classic d10 slope. Many sides need a steeper top or they turn into a disc.
    const tilt =
      n === 3
        ? Math.asin(1 / Math.sqrt(3))
        : ((42 + Math.min(10, Math.max(0, n - 6) * 0.35)) * Math.PI) / 180;
    const normals = trapezohedronNormals(n, tilt);
    solid = fromPlanes(
      normals,
      normals.map(() => 1),
    );
  } else if (id.startsWith('bipyramid')) {
    const normals = bipyramidNormals(Number(id.slice(9)), (44 * Math.PI) / 180);
    solid = fromPlanes(
      normals,
      normals.map(() => 1),
    );
  } else if (id === 'ball100') {
    const normals = ballNormals(100);
    solid = fromPlanes(
      normals,
      normals.map(() => 1),
    );
  } else {
    const normals = FACE_NORMALS[id as keyof typeof FACE_NORMALS]();
    solid = fromPlanes(
      normals,
      normals.map(() => 1),
    );
  }
  solid = withRadius(solid, 1);
  bodyCache.set(id, solid);
  return solid;
}

/* ------------------------------------------------------------------------------------ measurements */

/** Volume and mean face distance, used for mass and for checks. */
export function volume(p: Polyhedron): number {
  let v = 0;
  p.faces.forEach((f) => {
    for (let i = 1; i + 1 < f.length; i++) {
      v += dot(p.vertices[f[0]], cross(p.vertices[f[i]], p.vertices[f[i + 1]])) / 6;
    }
  });
  return v;
}

/** Centre of the largest circle that fits on the face, and its radius. */
export function faceIncircle(p: Polyhedron, face: number): { centre: V3; radius: number } {
  const pts = p.faces[face].map((i) => p.vertices[i]);
  const n = p.normals[face];
  const inward = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    return { a, m: normalize(cross(n, sub(b, a))) };
  });
  const depth = (c: V3) => Math.min(...inward.map((e) => dot(e.m, sub(c, e.a))));
  let centre: V3 = [0, 0, 0];
  for (const q of pts) centre = add(centre, scale(q, 1 / pts.length));
  const x = tangentTowards(sub(pts[0], centre), n);
  const y = cross(n, x);
  let step = length(sub(pts[0], centre)) * 0.5;
  let best = depth(centre);
  while (step > 1e-7) {
    let moved = false;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const c = add(centre, add(scale(x, step * Math.cos(a)), scale(y, step * Math.sin(a))));
      const d = depth(c);
      if (d > best + 1e-10) {
        best = d;
        centre = c;
        moved = true;
      }
    }
    if (!moved) step /= 2;
  }
  return { centre, radius: best };
}
