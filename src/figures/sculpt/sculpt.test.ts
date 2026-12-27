import { describe, expect, it } from 'vitest';
import {
  blade,
  block,
  extrude,
  gem,
  hoop,
  lathe,
  makeMesh,
  orb,
  posed,
  sculpt,
  sheet,
  sweep,
} from '.';
import type { Bone, RawGeometry, SculptData, Shape } from '.';

const bones: Bone[] = [
  { name: 'root', at: [0, 0, 0] },
  { name: 'arm.L', parent: 'root', at: [0.2, 0.5, 0] },
  { name: 'arm.R', parent: 'root', at: [-0.2, 0.5, 0] },
];

/** Every edge of a closed surface belongs to exactly two triangles that run it in opposite ways. */
function isClosed(index: ArrayLike<number>, name = (i: number) => String(i)): boolean {
  const edges = new Map<string, number>();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = name(index[i + k]!);
      const b = name(index[i + ((k + 1) % 3)]!);
      if (a === b) continue;
      edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
    }
  }
  for (const [edge, n] of edges) {
    const [a, b] = edge.split('>');
    if (edges.get(`${b}>${a}`) !== n) return false;
  }
  return edges.size > 0;
}

function volume(position: ArrayLike<number>, index: ArrayLike<number>): number {
  let v = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const p = (o: number, k: number) => position[o + k]!;
    v +=
      p(a, 0) * (p(b, 1) * p(c, 2) - p(b, 2) * p(c, 1)) -
      p(a, 1) * (p(b, 0) * p(c, 2) - p(b, 2) * p(c, 0)) +
      p(a, 2) * (p(b, 0) * p(c, 1) - p(b, 1) * p(c, 0));
  }
  return v / 6;
}

const ball: Shape = { kind: 'ball', at: [0, 0.5, 0], r: 0.2, bone: 'root', color: '#ff0000' };

describe('sculpt', () => {
  it('makes a closed ball of the right size, with outward triangles and normals', () => {
    const d = sculpt({ bones, shapes: [ball], cell: 0.02 });
    expect(isClosed(d.index)).toBe(true);
    expect(volume(d.position, d.index)).toBeCloseTo((4 / 3) * Math.PI * 0.2 ** 3, 3);
    for (let i = 0; i < d.position.length; i += 3) {
      const r = Math.hypot(d.position[i]!, d.position[i + 1]! - 0.5, d.position[i + 2]!);
      expect(Math.abs(r - 0.2)).toBeLessThan(0.0015);
      const out = d.position[i]! * d.normal[i]! + (d.position[i + 1]! - 0.5) * d.normal[i + 1]!;
      expect(out + d.position[i + 2]! * d.normal[i + 2]!).toBeGreaterThan(0.19);
    }
  });

  it.each<[string, Shape]>([
    ['ellipsoid', { ...ball, r: [0.3, 0.1, 0.15], rot: [0.4, 0.2, 0.9] }],
    [
      'limb',
      {
        kind: 'limb',
        a: [0, 0, 0],
        b: [0.2, 0.5, 0.1],
        ra: 0.1,
        rb: 0.03,
        bone: 'root',
        color: '#fff',
      },
    ],
    [
      'cone',
      {
        kind: 'cone',
        a: [0, 0, 0],
        b: [0, 0.4, 0],
        ra: 0.2,
        rb: 0.1,
        round: 0.02,
        bone: 'root',
        color: '#fff',
      },
    ],
    [
      'box',
      {
        kind: 'box',
        at: [0, 0, 0],
        size: [0.3, 0.2, 0.4],
        round: 0.03,
        rot: [0, 0.5, 0],
        bone: 'root',
        color: '#fff',
      },
    ],
    ['torus', { kind: 'torus', at: [0, 0, 0], R: 0.2, r: 0.05, bone: 'root', color: '#fff' }],
    [
      'tube',
      {
        kind: 'tube',
        pts: [
          [0, 0, 0],
          [0.2, 0.2, 0],
          [0, 0.4, 0.2],
          [0.1, 0.6, 0],
        ],
        r: [0.06, 0.05, 0.04, 0.03],
        bone: 'root',
        color: '#fff',
      },
    ],
    [
      'plate',
      {
        kind: 'plate',
        pts: [
          [0, 0, 0],
          [0.5, 0, 0],
          [0.4, 0.3, 0],
          [0, 0.4, 0],
        ],
        thick: 0.05,
        bone: 'root',
        color: '#fff',
      },
    ],
    ['stretched', { ...ball, scale: [2, 1, 0.5] }],
  ])('meshes a %s without holes', (_name, shape) => {
    const d = sculpt({ bones, shapes: [shape], cell: 0.012 });
    expect(d.index.length).toBeGreaterThan(300);
    expect(isClosed(d.index)).toBe(true);
    expect(volume(d.position, d.index)).toBeGreaterThan(0);
  });

  it('melts shapes of one layer together and keeps layers apart', () => {
    const second: Shape = { ...ball, at: [0.25, 0.5, 0] };
    const one = sculpt({ bones, shapes: [ball, { ...second, blend: 0.1 }], cell: 0.02 });
    const two = sculpt({
      bones,
      shapes: [ball, { ...second, layer: 'other' }],
      cell: 0.02,
      cull: false,
    });
    expect(isClosed(one.index)).toBe(true);
    expect(volume(one.position, one.index)).toBeLessThan(volume(two.position, two.index));
  });

  it('cuts holes in the colour of the cutter and paints without changing the shape', () => {
    const cut: Shape = {
      ...ball,
      at: [0, 0.5, 0.2],
      r: 0.1,
      op: 'cut',
      color: '#0000ff',
      blend: 0.01,
    };
    const d = sculpt({ bones, shapes: [ball, cut], cell: 0.015 });
    const solid = sculpt({ bones, shapes: [ball], cell: 0.015 });
    expect(volume(d.position, d.index)).toBeLessThan(volume(solid.position, solid.index) - 0.001);
    const blues = Array.from({ length: d.color.length / 4 }, (_, i) => d.color[i * 4 + 2]!);
    expect(Math.max(...blues)).toBeGreaterThan(200);
    const paint: Shape = { ...cut, op: 'paint' };
    const painted = sculpt({ bones, shapes: [ball, paint], cell: 0.015 });
    expect(painted.position).toEqual(solid.position);
    expect(painted.color).not.toEqual(solid.color);
  });

  it('mirrors shapes and swaps the bones of the two sides', () => {
    const arm: Shape = {
      kind: 'limb',
      a: [0.2, 0.5, 0],
      b: [0.5, 0.3, 0],
      ra: 0.05,
      rb: 0.04,
      bone: 'arm.L',
      mirror: true,
      color: '#fff',
    };
    const d = sculpt({ bones, shapes: [arm], cell: 0.015 });
    for (let i = 0; i < d.position.length / 3; i++) {
      expect(d.skinIndex[i * 4]).toBe(d.position[i * 3]! > 0 ? 1 : 2);
    }
    expect(d.min[0]).toBeCloseTo(-d.max[0], 2);
  });

  it('gives every vertex weights that add up to one', () => {
    const arm: Shape = {
      kind: 'limb',
      a: [0.1, 0.5, 0],
      b: [0.5, 0.5, 0],
      ra: 0.08,
      rb: 0.05,
      bone: 'arm.L',
      color: '#fff',
      blend: 0.05,
    };
    const d = sculpt({ bones, shapes: [ball, arm], cell: 0.02 });
    let shared = 0;
    for (let i = 0; i < d.skinWeight.length; i += 4) {
      const w = d.skinWeight.slice(i, i + 4);
      expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
      if (w[1]! > 0.2) shared++;
    }
    expect(shared).toBeGreaterThan(5);
  });

  it('gives the same mesh for the same input', () => {
    const a = sculpt({ bones, shapes: [ball], cell: 0.02 });
    const b = sculpt({ bones, shapes: [ball], cell: 0.02 });
    expect(a).toEqual(b);
  });

  it('names the missing bone', () => {
    expect(() => sculpt({ bones, shapes: [{ ...ball, bone: 'tail' }] })).toThrow(
      'no bone named "tail"',
    );
  });

  it('moves the skin with the bones', () => {
    const arm: Shape = {
      kind: 'limb',
      a: [0.2, 0.5, 0],
      b: [0.6, 0.5, 0],
      ra: 0.05,
      rb: 0.05,
      bone: 'arm.L',
      color: '#fff',
    };
    const data: SculptData = sculpt({ bones, shapes: [arm], cell: 0.02 });
    const { mesh, bones: joints } = makeMesh(data);
    joints['arm.L']!.rotation.z = Math.PI / 2;
    const p = posed(mesh).position;
    let top = 0;
    for (let i = 1; i < p.length; i += 3) top = Math.max(top, p[i]!);
    expect(top).toBeCloseTo(0.95, 1);
  });
});

describe('solids', () => {
  const at = (g: RawGeometry) => (i: number) =>
    [0, 1, 2].map((k) => Math.round(g.position[i * 3 + k]! * 1e4)).join();

  it.each<[string, RawGeometry]>([
    [
      'sweep',
      sweep(
        [
          [0, 0, 0],
          [0.1, 0.3, 0],
          [0.3, 0.4, 0.1],
        ],
        [0.05, 0.04, 0.01],
      ),
    ],
    ['blade', blade(1, 0.1, 0.02)],
    ['gem', gem(0.1, 0.3)],
    ['block', block([0.2, 0.1, 0.3])],
    ['hoop', hoop(0.2, 0.03)],
    ['orb', orb(0.1)],
    [
      'shield',
      extrude(
        [
          [-0.2, 0.2],
          [0.2, 0.2],
          [0.2, -0.1],
          [0, -0.3],
          [-0.2, -0.1],
        ].reverse() as [number, number][],
        0.04,
        0.01,
      ),
    ],
    ['sheet', sheet((u, v) => [u - 0.5, 1 - v, Math.sin(u * 6) * 0.05], 8, 6, 0.01)],
    [
      'lathe',
      lathe(
        [
          [0, 0],
          [0.1, 0],
          [0.1, 0.2],
          [0, 0.2],
        ],
        12,
      ),
    ],
  ])('%s is closed and faces outward', (_name, g) => {
    expect(isClosed(g.index, at(g))).toBe(true);
    expect(volume(g.position, g.index)).toBeGreaterThan(0);
    // Normals point the same way as the triangles they belong to.
    let agree = 0;
    for (let i = 0; i < g.index.length; i += 3) {
      const [a, b, c] = [g.index[i]! * 3, g.index[i + 1]! * 3, g.index[i + 2]! * 3];
      const u = [0, 1, 2].map((k) => g.position[b + k]! - g.position[a + k]!);
      const v = [0, 1, 2].map((k) => g.position[c + k]! - g.position[a + k]!);
      const n = [
        u[1]! * v[2]! - u[2]! * v[1]!,
        u[2]! * v[0]! - u[0]! * v[2]!,
        u[0]! * v[1]! - u[1]! * v[0]!,
      ];
      const dot = [0, 1, 2].reduce((s, k) => s + n[k]! * g.normal[a + k]!, 0);
      if (dot >= -1e-9) agree++;
    }
    expect(agree / (g.index.length / 3)).toBeGreaterThan(0.98);
  });
});

describe('a sheet that runs into a point', () => {
  it('has a direction at every corner', () => {
    const wing = sheet((u, v) => [u * v, v, 0.1 * u * v], 6, 5, 0.01);
    for (let i = 0; i < wing.normal!.length; i += 3) {
      expect(Math.hypot(wing.normal![i]!, wing.normal![i + 1]!, wing.normal![i + 2]!)).toBeCloseTo(1, 3);
    }
  });
});
