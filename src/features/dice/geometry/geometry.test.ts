import { describe, expect, it } from 'vitest';
import { dieMesh } from './dieMesh';
import { body, volume } from './polyhedra';
import { bodySymmetries, cutsFor, dieShape, outcomesFor, readOutcome, steeringTurn } from './shapes';
import { dot, qRandom, qRotate, type V3 } from './vec';

const SIDES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 30, 48, 50, 60, 100, 120];
const shapes = SIDES.flatMap((s) => cutsFor(s).map((cut) => dieShape(s, cut)));

describe.each(shapes.map((s) => [s.id, s] as const))('%s', (_id, shape) => {
  it('is a closed solid', () => {
    const { vertices, faces } = shape.solid;
    const edges = faces.reduce((sum, f) => sum + f.length, 0) / 2;
    expect(vertices.length - edges + faces.length).toBe(2);
    expect(volume(shape.solid)).toBeGreaterThan(0);
  });

  it('shows every value equally often, with a flat face or corner on top', () => {
    const counts = new Map<number, number>();
    for (const o of shape.outcomes) counts.set(o.value, (counts.get(o.value) ?? 0) + 1);
    expect(counts.size).toBe(shape.sides);
    expect(new Set(counts.values()).size).toBe(1);
    // Opposite every readable direction the die has something to stand on.
    for (const o of shape.outcomes) {
      const low = Math.min(...shape.solid.vertices.map((v) => dot(v, o.up)));
      expect(shape.solid.vertices.filter((v) => dot(v, o.up) < low + 1e-3).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('puts opposite numbers on opposite sides', () => {
    if (shape.sides === 4 && shape.cut === 'classic') return;
    for (const o of shape.outcomes) {
      const other = shape.outcomes.find((p) => dot(p.up, o.up) < -0.9999)!;
      expect(o.value + other.value).toBe(shape.sides + 1);
    }
  });

  it('can be steered to any value', () => {
    const start = qRandom(0.3, 0.7, 0.1);
    const landed = readOutcome(shape, start).index;
    for (let v = 1; v <= shape.sides; v += Math.max(1, Math.floor(shape.sides / 12))) {
      const [wanted] = outcomesFor(shape, v);
      const turn = steeringTurn(shape, wanted, landed, 0.4);
      expect(dot(qRotate(turn, shape.outcomes[wanted].up), shape.outcomes[landed].up)).toBeGreaterThan(0.9999);
    }
  });

  it('has a watertight rounded surface with outward normals', () => {
    const mesh = dieMesh(shape, 0.4);
    const seen = new Map<string, number>();
    const key = (i: number) =>
      [0, 1, 2].map((k) => Math.round(mesh.position[i * 3 + k] * 2e4)).join();
    for (let t = 0; t < mesh.index.length; t += 3) {
      const tri = [mesh.index[t], mesh.index[t + 1], mesh.index[t + 2]];
      for (let k = 0; k < 3; k++) {
        const [a, b] = [key(tri[k]), key(tri[(k + 1) % 3])];
        if (a === b) continue;
        seen.set(`${a}|${b}`, (seen.get(`${a}|${b}`) ?? 0) + 1);
      }
      const n: V3 = [mesh.normal[tri[0] * 3], mesh.normal[tri[0] * 3 + 1], mesh.normal[tri[0] * 3 + 2]];
      const p: V3 = [mesh.position[tri[0] * 3], mesh.position[tri[0] * 3 + 1], mesh.position[tri[0] * 3 + 2]];
      expect(dot(n, p)).toBeGreaterThan(0);
    }
    let open = 0;
    for (const edge of seen.keys()) {
      const [a, b] = edge.split('|');
      if (!seen.has(`${b}|${a}`)) open++;
    }
    expect(open).toBe(0);
  });
});

describe('symmetries', () => {
  it('finds the full rotation group of the classic solids', () => {
    expect(bodySymmetries('tetrahedron')).toHaveLength(12);
    expect(bodySymmetries('cube')).toHaveLength(24);
    expect(bodySymmetries('icosahedron')).toHaveLength(60);
  });
  it('gives the d20 its usual neighbours', () => {
    const d20 = dieShape(20);
    const faces = body('icosahedron').faces;
    const twenty = d20.outcomes.findIndex((o) => o.value === 20);
    const near = faces.flatMap((f, i) => (f.filter((v) => faces[twenty].includes(v)).length === 2 ? [d20.outcomes[i].value] : []));
    expect(near.sort((a, b) => a - b)).toEqual([2, 8, 14]);
  });
});
