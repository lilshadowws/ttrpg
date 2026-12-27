/** A small box of building blocks. Every prop and wall is put together from these, by rules and a seed. */

import { BufferAttribute, BufferGeometry, Color, Euler, Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { seeded } from '@/core/random';
import { block, extrude, gem, hoop, lathe, orb, sheet, spike, sweep, type SweepOptions } from '../sculpt/solids';
import type { RawGeometry, V3 } from '../sculpt/types';
import type { PropMaterial } from './materials';

export type { V3 };
export type Tint = string | readonly [r: number, g: number, b: number];

export interface Flame {
  x: number;
  y: number;
  z: number;
  /** Height of the flame. */
  size: number;
  color?: string;
}

/** One mesh of a finished model. */
export interface Part {
  material: PropMaterial;
  geometry: BufferGeometry;
  /** Set for parts that take the colour the game master chooses; this is their own colour. */
  dye?: string;
}

export interface Model {
  parts: Part[];
  flames: Flame[];
  /** Pieces that move on their own, such as sails or a pendulum. */
  moving: { parts: Part[]; at: V3; kind: 'spin' | 'swing' | 'float' | 'turn'; axis: 'x' | 'y' | 'z'; speed: number; phase: number }[];
}

export interface Place {
  /** Turns in radians, around the point the shape stands on. */
  rx?: number;
  ry?: number;
  rz?: number;
  color?: Tint;
  /** Cuts the edges. */
  bevel?: number;
  /** Width and depth at the top compared to the foot. */
  taper?: number;
  /** Stands around its middle instead of on its foot. */
  mid?: boolean;
  sides?: number;
}

interface Bucket {
  material: PropMaterial;
  dye?: string;
  position: number[];
  normal: number[];
  color: number[];
  index: number[];
}

const colorCache = new Map<string, readonly [number, number, number]>();
export function rgb(tint: Tint): readonly [number, number, number] {
  if (typeof tint !== 'string') return tint;
  let known = colorCache.get(tint);
  if (!known) {
    const c = new Color(tint);
    known = [c.r, c.g, c.b];
    colorCache.set(tint, known);
  }
  return known;
}

/** Mixes two colours; `t` from 0 to 1. */
export function mixed(a: Tint, b: Tint, t: number): Tint {
  const [p, q] = [rgb(a), rgb(b)];
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
}

/** The same colour, lighter or darker. */
export function shade(a: Tint, k: number): Tint {
  const p = rgb(a);
  return [p[0] * k, p[1] * k, p[2] * k];
}

const vector = new Vector3();
const turner = new Quaternion();
const euler = new Euler();
const WHITE = [1, 1, 1] as const;

export class Kit {
  /** Chance from 0 to 1, always the same for one seed. */
  readonly random: () => number;
  readonly state: string | undefined;
  readonly flames: Flame[] = [];
  readonly moving: Model['moving'] = [];
  private buckets = new Map<string, Bucket>();
  private matrix = new Matrix4();
  private dyed: string | undefined;
  private paintColor: readonly [number, number, number] = WHITE;

  constructor(random: () => number, state?: string) {
    this.random = random;
    this.state = state;
  }

  /** A number between two others. */
  range(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.min(items.length - 1, Math.floor(this.random() * items.length))];
  }

  /** Draws something in a moved, turned and scaled space. */
  in(at: V3, draw: () => void, turn: number | V3 = 0, scale: number | V3 = 1): this {
    const before = this.matrix.clone();
    const [rx, ry, rz] = typeof turn === 'number' ? [0, turn, 0] : turn;
    const s = typeof scale === 'number' ? ([scale, scale, scale] as const) : scale;
    this.matrix.multiply(
      new Matrix4().compose(
        new Vector3(...at),
        new Quaternion().setFromEuler(euler.set(rx, ry, rz, 'YXZ')),
        new Vector3(...s),
      ),
    );
    draw();
    this.matrix = before;
    return this;
  }

  /** The same thing several times around the upright axis. */
  ring(count: number, radius: number, draw: (i: number, angle: number) => void, start = 0): this {
    for (let i = 0; i < count; i++) {
      const a = start + (i / count) * Math.PI * 2;
      this.in([Math.sin(a) * radius, 0, Math.cos(a) * radius], () => draw(i, a), a);
    }
    return this;
  }

  /** Everything drawn inside takes the colour chosen for the prop. */
  dye(color: string, draw: () => void): this {
    const before = this.dyed;
    this.dyed = color;
    draw();
    this.dyed = before;
    return this;
  }

  /** Colour of the next shapes that don't name one. */
  tint(color: Tint, draw: () => void): this {
    const before = this.paintColor;
    this.paintColor = rgb(color);
    draw();
    this.paintColor = before;
    return this;
  }

  /** Puts parts into a piece that moves by itself. */
  move(kind: Model['moving'][number]['kind'], at: V3, axis: 'x' | 'y' | 'z', speed: number, draw: () => void): this {
    const { buckets, matrix } = this;
    const place = new Vector3(...at).applyMatrix4(matrix);
    this.buckets = new Map();
    this.matrix = new Matrix4().extractRotation(matrix);
    draw();
    const parts = this.finish();
    this.buckets = buckets;
    this.matrix = matrix;
    this.moving.push({ parts, at: [place.x, place.y, place.z], kind, axis, speed, phase: this.random() * 6 });
    return this;
  }

  flame(x: number, y: number, z: number, size: number, color?: string): this {
    vector.set(x, y, z).applyMatrix4(this.matrix);
    this.flames.push({ x: vector.x, y: vector.y, z: vector.z, size: size * this.matrix.getMaxScaleOnAxis(), color });
    return this;
  }

  /** Adds any triangles. `paint` colours each corner by its place. */
  add(material: PropMaterial, geometry: RawGeometry & { colors?: readonly (readonly number[])[] }, color?: Tint, paint?: (x: number, y: number, z: number) => number): this {
    const key = `${material}|${this.dyed ?? ''}`;
    let bucket = this.buckets.get(key);
    if (!bucket) this.buckets.set(key, (bucket = { material, dye: this.dyed, position: [], normal: [], color: [], index: [] }));
    const start = bucket.position.length / 3;
    const { position, normal, index } = geometry;
    const turn = new Matrix3().getNormalMatrix(this.matrix);
    const tone = color === undefined ? this.paintColor : rgb(color);
    for (let i = 0; i < position.length; i += 3) {
      const [x, y, z] = [position[i], position[i + 1], position[i + 2]];
      vector.set(x, y, z).applyMatrix4(this.matrix);
      bucket.position.push(vector.x, vector.y, vector.z);
      vector.set(normal[i], normal[i + 1], normal[i + 2]).applyMatrix3(turn).normalize();
      // A corner without a direction would shine as a white spot.
      if (vector.lengthSq() < 0.5) vector.set(0, 1, 0);
      bucket.normal.push(vector.x, vector.y, vector.z);
      const k = paint ? paint(x, y, z) : 1;
      const own = geometry.colors?.[i / 3] ?? tone;
      bucket.color.push(own[0] * k, own[1] * k, own[2] * k);
    }
    const flip = this.matrix.determinant() < 0;
    for (let i = 0; i < index.length; i += 3) {
      bucket.index.push(start + index[i], start + index[i + (flip ? 2 : 1)], start + index[i + (flip ? 1 : 2)]);
    }
    return this;
  }

  private put(material: PropMaterial, geometry: RawGeometry, x: number, y: number, z: number, o: Place) {
    this.in([x, y, z], () => this.add(material, geometry, o.color), [o.rx ?? 0, o.ry ?? 0, o.rz ?? 0]);
    return this;
  }

  /** A block standing on (x, y, z). */
  box(material: PropMaterial, w: number, h: number, d: number, x: number, y: number, z: number, o: Place = {}): this {
    const raw = o.bevel === 0 ? cube(w, h, d) : block([w, h, d], o.bevel ?? Math.min(0.02, w * 0.12, h * 0.12, d * 0.12));
    const lift = o.mid ? 0 : h / 2;
    const position = Array.from(raw.position);
    for (let i = 0; i < position.length; i += 3) {
      if (o.taper !== undefined) {
        const k = 1 + (o.taper - 1) * (position[i + 1] / h + 0.5);
        position[i] *= k;
        position[i + 2] *= k;
      }
      position[i + 1] += lift;
    }
    return this.put(material, { ...raw, position }, x, y, z, o);
  }

  /** A round post standing on (x, y, z), `r0` wide at the foot and `r1` at the top. */
  post(material: PropMaterial, r0: number, r1: number, h: number, x: number, y: number, z: number, o: Place = {}): this {
    const b = Math.min(o.bevel ?? Math.min(r0, r1) * 0.16, h * 0.3);
    const lift = o.mid ? -h / 2 : 0;
    const profile: [number, number][] = [
      [0, lift],
      [Math.max(0, r0 - b), lift],
      [r0, lift + b],
      [r1, lift + h - b],
      [Math.max(0, r1 - b), lift + h],
      [0, lift + h],
    ];
    return this.put(material, lathe(profile, o.sides ?? 12, 0.5), x, y, z, o);
  }

  /** A bar from one point to another. */
  rod(material: PropMaterial, a: V3, b: V3, r0: number, r1 = r0, color?: Tint, sides = 7): this {
    return this.add(material, sweep([a, b], [r0, r1], { sides, steps: 1 }), color);
  }

  /** A square beam from one point to another. */
  beam(material: PropMaterial, a: V3, b: V3, w: number, d = w, color?: Tint): this {
    const from = new Vector3(...a);
    const to = new Vector3(...b);
    const length = from.distanceTo(to);
    if (length < 1e-4) return this;
    turner.setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize());
    const raw = block([w, length, d], Math.min(0.015, w * 0.15, d * 0.15));
    const before = this.matrix.clone();
    this.matrix.multiply(new Matrix4().compose(from.lerp(to, 0.5), turner, new Vector3(1, 1, 1)));
    this.add(material, raw, color);
    this.matrix = before;
    return this;
  }

  /** A bent, tapering tube: branches, ropes, horns. */
  tube(material: PropMaterial, points: readonly V3[], radii: readonly number[], color?: Tint, o: SweepOptions = {}): this {
    return this.add(material, sweep(points, radii, { sides: 7, steps: 4, ...o }), color);
  }

  spike(material: PropMaterial, a: V3, b: V3, r: number, color?: Tint, sides = 6): this {
    return this.add(material, spike(a, b, r, sides), color);
  }

  /** Turned on a lathe: pots, pillars, bells. Points are [radius, height]. */
  lathe(material: PropMaterial, profile: readonly (readonly [number, number])[], x = 0, y = 0, z = 0, o: Place = {}): this {
    return this.put(material, lathe(profile, o.sides ?? 16, 0.6), x, y, z, o);
  }

  ball(material: PropMaterial, r: number | V3, x: number, y: number, z: number, o: Place = {}): this {
    return this.put(material, orb(r, 7, o.sides ?? 11), x, y, z, o);
  }

  /** A flat outline in the XY plane with thickness. */
  plate(
    material: PropMaterial,
    outline: readonly (readonly [number, number])[],
    thick: number,
    x: number,
    y: number,
    z: number,
    o: Place & { holes?: readonly (readonly (readonly [number, number])[])[] } = {},
  ): this {
    return this.put(material, extrude(outline, thick, o.bevel ?? 0, o.holes), x, y, z, o);
  }

  hoop(material: PropMaterial, R: number, r: number, x: number, y: number, z: number, o: Place = {}): this {
    return this.put(material, hoop(R, r, o.sides ?? 18, 6), x, y, z, o);
  }

  gem(material: PropMaterial, r: number, h: number, x: number, y: number, z: number, o: Place = {}): this {
    return this.put(material, gem(r, h, o.sides ?? 6), x, y, z, o);
  }

  /** Cloth, sails and wings: `at(u, v)` gives the point. */
  cloth(material: PropMaterial, at: (u: number, v: number) => V3, nu: number, nv: number, thick = 0.012, color?: Tint): this {
    return this.add(material, sheet(at, nu, nv, thick), color);
  }

  /** A broken stone, standing on its lowest point. */
  rock(material: PropMaterial, w: number, h: number, d: number, x: number, y: number, z: number, o: Place & { rough?: number; detail?: number } = {}): this {
    const raw = rockShape(this.random() * 1000, o.rough ?? 0.28, o.detail ?? 2);
    const position = Array.from(raw.position);
    for (let i = 0; i < position.length; i += 3) {
      position[i] *= w / 2;
      position[i + 1] = position[i + 1] * (h / 2) + (o.mid ? 0 : h * 0.42);
      position[i + 2] *= d / 2;
    }
    return this.put(material, flatNormals(position, raw.index), x, y, z, o);
  }

  /** Leaves spread over a round shape. Lighter on top, darker inside. */
  leaves(
    material: PropMaterial,
    centre: V3,
    radius: V3,
    count: number,
    size: number,
    colors: readonly Tint[],
    o: { droop?: number; fill?: number; shape?: 'leaf' | 'needle' | 'round' } = {},
  ): this {
    const { droop = 0.25, fill = 0.35, shape = 'leaf' } = o;
    const position: number[] = [];
    const normal: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const n = new Vector3();
    const u = new Vector3();
    const v = new Vector3();
    const p = new Vector3();
    for (let i = 0; i < count; i++) {
      // Even spread over a ball, a little inside its skin.
      const h = 1 - (2 * (i + 0.5)) / count;
      const a = i * 2.39996 + this.random() * 0.8;
      const s = Math.sqrt(Math.max(0, 1 - h * h));
      n.set(Math.cos(a) * s, h, Math.sin(a) * s);
      const depth = 1 - this.random() * fill;
      p.set(centre[0] + n.x * radius[0] * depth, centre[1] + n.y * radius[1] * depth, centre[2] + n.z * radius[2] * depth);
      u.set(this.random() - 0.5, this.random() * 0.5 - droop, this.random() - 0.5).addScaledVector(n, 0.7).normalize();
      v.crossVectors(u, n);
      if (v.lengthSq() < 0.01) v.set(1, 0, 0);
      v.normalize();
      const length = size * (0.75 + this.random() * 0.5);
      const width = length * (shape === 'needle' ? 0.12 : shape === 'round' ? 0.5 : 0.36);
      const start = position.length / 3;
      const corners: [number, number][] = [
        [0, 0],
        [0.45, -1],
        [0.45, 1],
        [1, 0],
      ];
      const tone = rgb(colors[Math.floor(this.random() * colors.length)]);
      const light = (0.5 + 0.32 * (n.y * 0.5 + 0.5) + 0.3 * depth) * (0.85 + this.random() * 0.3);
      for (const [along, across] of corners) {
        position.push(
          p.x + u.x * length * along + v.x * width * across,
          p.y + u.y * length * along + v.y * width * across - droop * length * along * along * 0.5,
          p.z + u.z * length * along + v.z * width * across,
        );
        normal.push(n.x, n.y * 0.8 + 0.35, n.z);
        const k = light * (along === 0 ? 0.8 : 1);
        color.push(tone[0] * k, tone[1] * k, tone[2] * k);
      }
      index.push(start, start + 1, start + 3, start, start + 3, start + 2);
    }
    const before = this.paintColor;
    const key = `${material}|${this.dyed ?? ''}`;
    this.add(material, { position, normal, index }, WHITE);
    const bucket = this.buckets.get(key)!;
    const from = bucket.color.length - color.length;
    for (let i = 0; i < color.length; i++) bucket.color[from + i] = color[i];
    this.paintColor = before;
    return this;
  }

  private finish(): Part[] {
    return [...this.buckets.values()].map(({ material, dye, position, normal, color, index }) => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
      geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
      geometry.setIndex(new BufferAttribute(position.length / 3 > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
      return { material, geometry, dye };
    });
  }

  /** `shadeTo` darkens everything towards the ground, up to this height, as dirt and shadow would. */
  build(shadeTo = 0): Model {
    if (shadeTo > 0) {
      for (const { position, color } of this.buckets.values())
        for (let i = 0; i < position.length; i += 3) {
          const t = Math.min(1, Math.max(0, position[i + 1] / shadeTo));
          const k = 0.62 + 0.38 * t * (2 - t);
          color[i] *= k;
          color[i + 1] *= k;
          color[i + 2] *= k;
        }
    }
    return { parts: this.finish(), flames: this.flames, moving: this.moving };
  }
}

const models = new Map<string, Model>();

/** Builds a model once and hands out the same one from then on. */
export function modelOf(key: string, seed: number, draw: (k: Kit) => void, options: { state?: string; shadeTo?: number } = {}): Model {
  let known = models.get(key);
  if (!known) {
    const kit = new Kit(seeded(seed), options.state);
    draw(kit);
    known = kit.build(options.shadeTo);
    models.set(key, known);
  }
  return known;
}

/** A plain block of twelve triangles, for small or many pieces. */
export function cube(w: number, h: number, d: number): RawGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const side = (n: V3, a: V3, b: V3, c: V3, e: V3) => {
    const s = position.length / 3;
    position.push(...a, ...b, ...c, ...e);
    for (let i = 0; i < 4; i++) normal.push(...n);
    index.push(s, s + 1, s + 2, s, s + 2, s + 3);
  };
  side([0, 0, 1], [-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]);
  side([0, 0, -1], [x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]);
  side([1, 0, 0], [x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]);
  side([-1, 0, 0], [-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]);
  side([0, 1, 0], [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]);
  side([0, -1, 0], [-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]);
  return { position, normal, index };
}

/** Triangles with one normal each, for broken stone and cut gems. */
export function flatNormals(position: ArrayLike<number>, index: ArrayLike<number>): RawGeometry {
  const p: number[] = [];
  const n: number[] = [];
  const i2: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    const e1 = [position[b] - position[a], position[b + 1] - position[a + 1], position[b + 2] - position[a + 2]];
    const e2 = [position[c] - position[a], position[c + 1] - position[a + 1], position[c + 2] - position[a + 2]];
    const m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const length = Math.hypot(m[0], m[1], m[2]) || 1;
    for (const q of [a, b, c]) {
      i2.push(p.length / 3);
      p.push(position[q], position[q + 1], position[q + 2]);
      n.push(m[0] / length, m[1] / length, m[2] / length);
    }
  }
  return { position: p, normal: n, index: i2 };
}

const balls = new Map<number, { position: number[]; index: number[] }>();

/** A ball of triangles of about the same size. */
function geodesic(detail: number) {
  const known = balls.get(detail);
  if (known) return known;
  const t = (1 + Math.sqrt(5)) / 2;
  let points: V3[] = (
    [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
      [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ] as V3[]
  ).map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  });
  let faces: number[] = [
    0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
    3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1,
  ];
  for (let d = 0; d < detail; d++) {
    const middles = new Map<string, number>();
    const next: number[] = [];
    points = [...points];
    const middle = (a: number, b: number) => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      let m = middles.get(key);
      if (m === undefined) {
        const [p, q] = [points[a], points[b]];
        const v: V3 = [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
        const l = Math.hypot(...v);
        m = points.push([v[0] / l, v[1] / l, v[2] / l]) - 1;
        middles.set(key, m);
      }
      return m;
    };
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]];
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca);
    }
    faces = next;
  }
  const result = { position: points.flat(), index: faces };
  balls.set(detail, result);
  return result;
}

/** A ball cut by random planes, which gives the flat faces of broken stone. */
export function rockShape(seed: number, rough: number, detail: number): { position: number[]; index: number[] } {
  const { position, index } = geodesic(detail);
  const out = [...position];
  const wild = (k: number) => {
    const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const cuts = Array.from({ length: 9 }, (_, i) => {
    const h = wild(i) * 2 - 1;
    const a = wild(i + 40) * Math.PI * 2;
    const s = Math.sqrt(1 - h * h);
    return [Math.cos(a) * s, h, Math.sin(a) * s, 1 - rough * (0.5 + wild(i + 80))] as const;
  });
  for (let i = 0; i < out.length; i += 3) {
    const jitter = 1 + (wild(i * 3.1 + 200) - 0.5) * rough * 0.35;
    let [x, y, z] = [out[i] * jitter, out[i + 1] * jitter, out[i + 2] * jitter];
    for (const [nx, ny, nz, d] of cuts) {
      const over = x * nx + y * ny + z * nz - d;
      if (over > 0) {
        x -= nx * over;
        y -= ny * over;
        z -= nz * over;
      }
    }
    [out[i], out[i + 1], out[i + 2]] = [x, y, z];
  }
  return { position: out, index };
}
