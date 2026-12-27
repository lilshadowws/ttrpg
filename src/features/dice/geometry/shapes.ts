/**
 * Dice as things you can read: which body a die has, what each face is worth, where the print goes and
 * which direction points up for each outcome.
 */
import { FACE_VALUES, ringValues } from './layouts';
import { body, faceIncircle, type BodyId, type Polyhedron } from './polyhedra';
import {
  add,
  cross,
  distance,
  dot,
  length,
  normalize,
  qConj,
  qFromBasis,
  qFromTo,
  qMul,
  qRotate,
  scale,
  sub,
  tangentTowards,
  type Q4,
  type V3,
} from './vec';

/** Body styles a player can choose for the same number of sides. */
export type CutId = 'classic' | 'crystal' | 'rhombic' | 'ball';

export interface Outcome {
  /** 1 to sides. */
  value: number;
  /** Direction in the die's own frame that points up when this value is rolled. */
  up: V3;
}

/** One place where something is printed. Lengths are in units of the die radius. */
export interface PrintSlot {
  face: number;
  /** Value printed here. */
  value: number;
  centre: V3;
  /** Points to the top of the print, along the face. */
  up: V3;
  /** Height of a two-digit number that fits here. */
  size: number;
}

/** A square window on a face that gets its own cell in the print texture. */
export interface PrintWindow {
  face: number;
  centre: V3;
  up: V3;
  right: V3;
  /** Half the width of the window. */
  half: number;
  slots: PrintSlot[];
}

export interface DieShape {
  id: string;
  sides: number;
  cut: CutId;
  body: BodyId;
  solid: Polyhedron;
  outcomes: Outcome[];
  windows: PrintWindow[];
  /** How big this die is next to a d20 of radius 1. */
  scale: number;
}

/** Cuts that exist for a number of sides, the usual one first. */
export function cutsFor(sides: number): CutId[] {
  if (sides === 2) return ['classic'];
  if (sides === 4 || sides === 6 || sides === 8 || sides === 10) return ['classic', 'crystal'];
  if (sides === 12) return ['classic', 'rhombic', 'crystal'];
  if (sides === 100) return ['ball'];
  return ['classic'];
}

/** Sides that have a body of their own. Any other whole number from 2 to 50 also works. */
export const COMMON_SIDES = [
  2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 24, 30, 48, 60, 100, 120,
] as const;
export const MAX_SIDES = 1000;

interface BodyPlan {
  body: BodyId;
  /** Value of each face of the body, 0 for a face that carries nothing. */
  values: number[];
  scale: number;
}

function plan(sides: number, cut: CutId): BodyPlan {
  if (cut === 'crystal' && sides >= 4 && sides <= 12 && sides % 2 === 0) {
    const id: BodyId = `crystal${sides}`;
    const values = [...ringValues('crystal', sides), ...new Array<number>(2 * sides).fill(0)];
    return { body: id, values, scale: 1.12 };
  }
  switch (sides) {
    case 2:
      return { body: 'coin', values: [2, 1, ...new Array<number>(36).fill(0)], scale: 0.86 };
    case 3:
      // A cube with every number twice, opposite faces adding up to 4.
      return { body: 'cube', values: cubeValues().map((v) => (v > 3 ? v - 3 : v)), scale: 0.98 };
    case 4:
      return { body: 'tetrahedron', values: [1, 2, 3, 4], scale: 1.12 };
    case 6:
      return { body: 'cube', values: cubeValues(), scale: 0.98 };
    case 8:
      return { body: 'octahedron', values: [...FACE_VALUES.octahedron!], scale: 1 };
    case 12:
      if (cut === 'rhombic') {
        return {
          body: 'rhombicDodecahedron',
          values: [...FACE_VALUES.rhombicDodecahedron!],
          scale: 1.02,
        };
      }
      return { body: 'dodecahedron', values: [...FACE_VALUES.dodecahedron!], scale: 0.96 };
    case 20:
      return { body: 'icosahedron', values: [...FACE_VALUES.icosahedron!], scale: 1 };
    case 24:
      return {
        body: 'deltoidalIcositetrahedron',
        values: [...FACE_VALUES.deltoidalIcositetrahedron!],
        scale: 1.04,
      };
    case 30:
      return {
        body: 'rhombicTriacontahedron',
        values: [...FACE_VALUES.rhombicTriacontahedron!],
        scale: 1.1,
      };
    case 48:
      return {
        body: 'disdyakisDodecahedron',
        values: [...FACE_VALUES.disdyakisDodecahedron!],
        scale: 1.25,
      };
    case 60:
      return {
        body: 'deltoidalHexecontahedron',
        values: [...FACE_VALUES.deltoidalHexecontahedron!],
        scale: 1.3,
      };
    case 100:
      return { body: 'ball100', values: [...FACE_VALUES.ball100!], scale: 1.42 };
    case 120:
      return {
        body: 'disdyakisTriacontahedron',
        values: [...FACE_VALUES.disdyakisTriacontahedron!],
        scale: 1.6,
      };
  }
  if (sides > 50) {
    // Rare sizes borrow the ball. Its faces are printed with a spread of the possible values.
    const values = FACE_VALUES.ball100!.map((v) => Math.max(1, Math.round((v / 100) * sides)));
    return { body: 'ball100', values, scale: 1.42 };
  }
  if (sides % 2 === 1) {
    // An odd die has twice the faces, with every value on two of them.
    const values = ringValues('trapezohedron', sides).map((v) => Math.ceil(v / 2));
    return { body: `trapezohedron${sides}`, values, scale: sizeOf(2 * sides) };
  }
  const half = sides / 2;
  if (half % 2 === 1) {
    return {
      body: `trapezohedron${half}`,
      values: ringValues('trapezohedron', half),
      scale: sizeOf(sides),
    };
  }
  return { body: `bipyramid${half}`, values: ringValues('bipyramid', half), scale: sizeOf(sides) };
}

const sizeOf = (faces: number): number => Math.min(1.4, 1 + Math.max(0, faces - 10) * 0.014);

/** Values for the cube normals: 1 opposite 6, 2 opposite 5, 3 opposite 4, turning the Western way. */
function cubeValues(): number[] {
  const wanted: [V3, number][] = [
    [[0, 0, 1], 1],
    [[0, 0, -1], 6],
    [[1, 0, 0], 2],
    [[-1, 0, 0], 5],
    [[0, 1, 0], 3],
    [[0, -1, 0], 4],
  ];
  return body('cube').normals.map((n) => wanted.find(([d]) => dot(d, n) > 0.99)![1]);
}

/* --------------------------------------------------------------------------------- where print goes */

/** Largest upright box (width = aspect × height) on a face, with the way up that reads best. */
function bestBox(
  solid: Polyhedron,
  face: number,
  aspect: number,
): { centre: V3; up: V3; size: number } {
  const n = solid.normals[face];
  const pts = solid.faces[face].map((i) => solid.vertices[i]);
  const middle = faceIncircle(solid, face).centre;
  const edges = pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    return { a, m: normalize(cross(n, sub(b, a))), mid: scale(add(a, b), 0.5) };
  });
  const candidates: { up: V3; bonus: number }[] = [
    ...pts.map((p) => ({ up: tangentTowards(sub(p, middle), n), bonus: 1.06 })),
    ...edges.map((e) => ({ up: tangentTowards(sub(e.mid, middle), n), bonus: 1 })),
  ];
  let best = { centre: middle, up: candidates[0].up, size: 0 };
  let bestScore = 0;
  // On the d10 family the sharp end points at the pole. Prefer that way up when two are equally large.
  const reach = pts.map((p) => distance(p, middle));
  const far = Math.max(...reach);
  for (const c of candidates) {
    const right = cross(c.up, n);
    for (let k = -14; k <= 14; k++) {
      const shift = (k / 14) * far * 0.6;
      const centre = add(middle, scale(c.up, shift));
      let h = Infinity;
      for (const e of edges) {
        const room = dot(e.m, sub(centre, e.a));
        const need = (Math.abs(dot(e.m, right)) * aspect + Math.abs(dot(e.m, c.up))) / 2;
        h = Math.min(h, room / need);
      }
      const tip = pts.reduce(
        (s, p, i) =>
          reach[i] > far * 0.98 ? Math.max(s, dot(normalize(sub(p, middle)), c.up)) : s,
        -1,
      );
      const score = h * c.bonus * (1 + 0.01 * tip) * (1 - 0.04 * Math.abs(k / 14));
      if (score > bestScore) {
        bestScore = score;
        best = { centre, up: c.up, size: h };
      }
    }
  }
  return best;
}

function printWindows(p: BodyPlan, solid: Polyhedron, sides: number): PrintWindow[] {
  if (p.body === 'tetrahedron') return tetrahedronWindows(solid, p.values);
  const windows: PrintWindow[] = [];
  const digits = String(sides).length;
  const aspect = digits <= 1 ? 0.86 : digits === 2 ? 1.28 : 1.8;
  const boxes = new Map<string, ReturnType<typeof bestBox>>();
  p.values.forEach((value, face) => {
    if (value === 0) return;
    void boxes;
    const box = bestBox(solid, face, aspect);
    const n = solid.normals[face];
    const size = box.size * 0.8;
    windows.push({
      face,
      centre: box.centre,
      up: box.up,
      right: cross(box.up, n),
      half: windowHalf(solid, face, box.centre, size),
      slots: [{ face, value, centre: box.centre, up: box.up, size }],
    });
  });
  return windows;
}

/** Wide enough for a picture that fills the face, but no larger than the face itself. */
function windowHalf(solid: Polyhedron, face: number, centre: V3, size: number): number {
  const reach = Math.max(...solid.faces[face].map((i) => distance(solid.vertices[i], centre)));
  const circle = faceIncircle(solid, face).radius;
  return Math.min(reach, Math.max(size * 1.15, circle * 1.12));
}

/** A d4 is read at its top corner, so each face carries the numbers of its three corners. */
function tetrahedronWindows(solid: Polyhedron, values: number[]): PrintWindow[] {
  return solid.faces.map((corners, face) => {
    const n = solid.normals[face];
    const middle = faceIncircle(solid, face).centre;
    const up = tangentTowards(sub(solid.vertices[corners[0]], middle), n);
    const slots = corners.map((c) => {
      const corner = solid.vertices[c];
      return {
        face,
        value: values[c],
        centre: add(middle, scale(sub(corner, middle), 0.43)),
        up: tangentTowards(sub(corner, middle), n),
        size: 0.36,
      };
    });
    const half = Math.max(...corners.map((c) => distance(solid.vertices[c], middle)));
    return { face, centre: middle, up, right: cross(up, n), half, slots };
  });
}

/* ------------------------------------------------------------------------------------------- shapes */

const shapeCache = new Map<string, DieShape>();

/** The die with this many sides. Any whole number from 2 to 1000 works. */
export function dieShape(sides: number, cut: CutId = 'classic'): DieShape {
  const n = Math.min(MAX_SIDES, Math.max(2, Math.round(sides)));
  const useCut = cutsFor(n).includes(cut) ? cut : cutsFor(n)[0];
  const id = useCut === 'classic' ? `d${n}` : `d${n}-${useCut}`;
  const cached = shapeCache.get(id);
  if (cached) return cached;

  const p = plan(n, useCut);
  const solid = body(p.body);
  const outcomes: Outcome[] =
    p.body === 'tetrahedron'
      ? solid.vertices.map((v, i) => ({ value: p.values[i], up: normalize(v) }))
      : p.values.map((value, i) => ({ value, up: solid.normals[i] })).filter((o) => o.value > 0);
  const shape: DieShape = {
    id,
    sides: n,
    cut: useCut,
    body: p.body,
    solid,
    outcomes,
    windows: printWindows(p, solid, n),
    scale: p.scale,
  };
  shapeCache.set(id, shape);
  return shape;
}

/** Distance from the centre of a resting die to the floor, for a radius of 1. */
export function restHeight(shape: DieShape, outcome: number): number {
  const down = scale(shape.outcomes[outcome].up, -1);
  let h = 0;
  for (const v of shape.solid.vertices) h = Math.max(h, dot(v, down));
  return h;
}

/** The outcome that points up when the die has this orientation, and how squarely it does so (1 = flat). */
export function readOutcome(shape: DieShape, orientation: Q4): { index: number; flatness: number } {
  const up = qRotate(qConj(orientation), [0, 1, 0]);
  let index = 0;
  let flatness = -2;
  shape.outcomes.forEach((o, i) => {
    const d = dot(o.up, up);
    if (d > flatness) {
      flatness = d;
      index = i;
    }
  });
  return { index, flatness };
}

/* ----------------------------------------------------------------------------------------- symmetry */

const symmetryCache = new Map<BodyId, Q4[]>();

/** Every rotation that leaves the body looking the same. */
export function bodySymmetries(id: BodyId): Q4[] {
  const cached = symmetryCache.get(id);
  if (cached) return cached;
  const p = body(id);
  const v = p.vertices;
  const neighbours = v.map(() => new Set<number>());
  for (const f of p.faces) {
    f.forEach((a, i) => {
      const b = f[(i + 1) % f.length];
      neighbours[a].add(b);
      neighbours[b].add(a);
    });
  }
  const frame = (a: V3, b: V3): Q4 => {
    const x = normalize(a);
    const y = tangentTowards(b, x);
    return qFromBasis(x, y, cross(x, y));
  };
  // Start from the rarest kind of corner, so that few candidates have to be checked.
  const kind = (i: number) => `${neighbours[i].size}:${length(v[i]).toFixed(4)}`;
  const counts = new Map<string, number>();
  v.forEach((_, i) => counts.set(kind(i), (counts.get(kind(i)) ?? 0) + 1));
  let start = 0;
  v.forEach((_, i) => {
    if (counts.get(kind(i))! < counts.get(kind(start))!) start = i;
  });
  const [mate] = neighbours[start];
  const from = frame(v[start], v[mate]);
  const edge = distance(v[start], v[mate]);
  const out: Q4[] = [];
  v.forEach((a, i) => {
    if (kind(i) !== kind(start)) return;
    for (const j of neighbours[i]) {
      if (kind(j) !== kind(mate) || Math.abs(distance(a, v[j]) - edge) > 1e-4) continue;
      const q = qMul(frame(a, v[j]), qConj(from));
      const fits = v.every((c) => {
        const r = qRotate(q, c);
        return v.some((d) => distance(d, r) < 2e-3);
      });
      if (fits) out.push(q);
    }
  });
  symmetryCache.set(id, out);
  return out;
}

/**
 * A turn of the die in its own frame after which outcome `wanted` sits where outcome `landed` was, while the
 * body itself looks unchanged. `pick` (0 to 1) chooses between equal options.
 *
 * With this a throw can be simulated first and the wanted value put on top afterwards: the tumble stays
 * exactly the same, only the print is somewhere else. Bodies whose faces are not all alike (ball, d48, d120)
 * get the nearest turn, which still leaves a face flat on top.
 */
export function steeringTurn(shape: DieShape, wanted: number, landed: number, pick: number): Q4 {
  const a = shape.outcomes[wanted].up;
  const b = shape.outcomes[landed].up;
  const options = bodySymmetries(shape.body).filter((q) => dot(qRotate(q, a), b) > 0.9999);
  if (options.length > 0)
    return options[Math.min(options.length - 1, Math.floor(pick * options.length))];
  return qFromTo(a, b);
}

const printCache = new WeakMap<DieShape, (V3 | null)[]>();

/** Where the top of the number points when this outcome is up, in the die's own frame. Null for a d4. */
export function printUp(shape: DieShape, outcome: number): V3 | null {
  let known = printCache.get(shape);
  if (!known) {
    known = shape.outcomes.map((o) => {
      for (const w of shape.windows) {
        const slot = w.slots.find((s) => s.value === o.value && dot(shape.solid.normals[s.face], o.up) > 0.999);
        if (slot) return slot.up;
      }
      return null;
    });
    printCache.set(shape, known);
  }
  return known[outcome] ?? null;
}

/**
 * Of all turns that put `wanted` on top, the one that leaves its number closest to upright for someone at the near
 * side of the table. `orientation` is how the die came to rest. Also tells how upright it is, from -1 to 1.
 */
export function readableTurn(shape: DieShape, wanted: number, landed: number, orientation: Q4, pick: number): { turn: Q4; upright: number } {
  const a = shape.outcomes[wanted].up;
  const b = shape.outcomes[landed].up;
  const up = printUp(shape, wanted);
  if (!up) return { turn: steeringTurn(shape, wanted, landed, pick), upright: 0.5 };
  let best: Q4 | null = null;
  let upright = -2;
  for (const q of bodySymmetries(shape.body)) {
    if (dot(qRotate(q, a), b) < 0.9999) continue;
    const away = -qRotate(orientation, qRotate(q, up))[2];
    if (away > upright) {
      upright = away;
      best = q;
    }
  }
  return best ? { turn: best, upright } : { turn: qFromTo(a, b), upright: 0 };
}

/** Outcome indices that show this value. Most dice have one, a d3 has two. */
export function outcomesFor(shape: DieShape, value: number): number[] {
  const exact = shape.outcomes.flatMap((o, i) => (o.value === value ? [i] : []));
  if (exact.length > 0) return exact;
  // Rare sizes on the ball: the nearest printed value. The caller reprints that face with the real value.
  let best = 0;
  shape.outcomes.forEach((o, i) => {
    if (Math.abs(o.value - value) < Math.abs(shape.outcomes[best].value - value)) best = i;
  });
  return [best];
}
