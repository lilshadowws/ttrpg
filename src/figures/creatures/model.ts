import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
  type Bone,
  type Look,
  orb,
  type RawGeometry,
  type SculptInput,
  type Shape,
  type Solid,
  spike,
  sweep,
  type SweepOptions,
  type V3,
  sheet as flatSheet,
} from '../sculpt';

export type Gait = 'walk' | 'hop' | 'slither' | 'float' | 'fly' | 'scuttle' | 'ooze' | 'still';
export type Strike = 'bite' | 'slam' | 'sting' | 'charge' | 'lash' | 'swing' | 'claw';

export interface Leg {
  /** From the hip to the foot. */
  bones: string[];
  /** 0 to 1: when in the stride this leg steps. */
  phase: number;
  /** Legs of insects and spiders swing sideways around y instead of forward around x. */
  out?: 1 | -1;
  front?: boolean;
}
export interface Chain {
  bones: string[];
  kind: 'tail' | 'neck' | 'arm' | 'body' | 'hair' | 'stinger';
  /** How far it sways, in radians for each joint. */
  amp: number;
  speed: number;
  phase: number;
}
export interface Wing {
  bones: string[];
  side: 1 | -1;
  rate: number;
}
export interface Arm {
  bones: string[];
  side: 1 | -1;
  /** Holds a weapon, so this is the one that strikes. */
  main?: boolean;
}

/** What the animator needs to know about a model. */
export interface Motion {
  gait: Gait;
  strike: Strike;
  legs: Leg[];
  chains: Chain[];
  wings: Wing[];
  arms: Arm[];
  jaws: { bone: string; open: number }[];
  heads: string[];
  spins: { bone: string; speed: number; axis: 'x' | 'y' | 'z' }[];
  /** Floats this far above the ground. */
  hover: number;
}

/** A person's head or upper body that is put on the model. Built by the character creator's figures. */
export interface Graft {
  part: 'head' | 'torso' | 'rider';
  bone: string;
  /** Where the neck or the waist goes, in the model's own units. */
  at: V3;
  /** Height of the whole person this part belongs to, in the model's own units. */
  tall: number;
  pitch?: number;
}

type Opts = Partial<Look> & { bone?: string; layer?: string; blend?: number; op?: Shape['op']; rot?: V3; scale?: V3 };

/**
 * Collects the bones, shapes and pieces of one creature. Everything is written in units of the
 * creature's height, so 1 is its size and `finish` makes it as big as it should be.
 */
export class Model {
  readonly bones: Bone[] = [];
  readonly shapes: Shape[] = [];
  readonly solids: Solid[] = [];
  readonly grafts: Graft[] = [];
  readonly motion: Motion = { gait: 'walk', strike: 'bite', legs: [], chains: [], wings: [], arms: [], jaws: [], heads: [], spins: [], hover: 0 };
  /** Radius of the place it stands on. 0 means: measure it. */
  footprint = 0;
  /** Round parts of the body that spots, spikes and tufts may be put on. */
  readonly skinAreas: { bone: string; at: V3; r: V3 }[] = [];
  private current = 'root';
  private readonly frames: { m: Matrix4; q: Quaternion; s: number }[] = [{ m: new Matrix4(), q: new Quaternion(), s: 1 }];

  constructor() {
    this.bones.push({ name: 'root', at: [0, 0, 0] });
  }

  private get frame() {
    return this.frames[this.frames.length - 1];
  }
  /** Turns a point of the current frame into model space. */
  point(p: V3): V3 {
    const v = new Vector3(...p).applyMatrix4(this.frame.m);
    return [v.x, v.y, v.z];
  }

  /** Runs `make` in its own space: moved, turned (pitch, yaw, roll) and scaled. */
  within(at: V3, turn: V3, scale: number, make: () => void) {
    const q = new Quaternion().setFromEuler(new Euler(turn[0], turn[1], turn[2], 'YXZ'));
    const m = new Matrix4().compose(new Vector3(...at), q, new Vector3(scale, scale, scale));
    this.frames.push({ m: this.frame.m.clone().multiply(m), q: this.frame.q.clone().multiply(q), s: this.frame.s * scale });
    make();
    this.frames.pop();
  }

  /** Adds a joint. Shapes that follow belong to it until another is chosen. */
  bone(name: string, at: V3, parent = this.current): string {
    this.bones.push({ name, parent, at: this.point(at) });
    this.current = name;
    return name;
  }
  use(bone: string) {
    this.current = bone;
    return this;
  }
  /** The joint that shapes belong to now. */
  get now() {
    return this.current;
  }
  hasBone(name: string) {
    return this.bones.some((b) => b.name === name);
  }

  private common(look: Look, o: Opts) {
    const { bone = this.current, blend = 0.06, rot, ...rest } = o;
    void rot;
    return { ...look, ...rest, bone, blend: blend * this.frame.s };
  }
  private turned(rot?: V3): V3 | undefined {
    const { q } = this.frame;
    if (!rot && Math.abs(q.w) > 0.99999) return undefined;
    const total = rot ? q.clone().multiply(new Quaternion().setFromEuler(new Euler(...rot))) : q;
    const e = new Euler().setFromQuaternion(total);
    return [e.x, e.y, e.z];
  }

  ball(look: Look, at: V3, r: number | V3, o: Opts = {}) {
    const { s } = this.frame;
    const rot = typeof r === 'number' ? undefined : this.turned(o.rot);
    this.shapes.push({ ...this.common(look, o), kind: 'ball', at: this.point(at), r: typeof r === 'number' ? r * s : [r[0] * s, r[1] * s, r[2] * s], ...(rot ? { rot } : {}) } as Shape);
    return this;
  }
  limb(look: Look, a: V3, b: V3, ra: number, rb: number, o: Opts = {}) {
    const { s } = this.frame;
    this.shapes.push({ ...this.common(look, o), kind: 'limb', a: this.point(a), b: this.point(b), ra: ra * s, rb: rb * s } as Shape);
    return this;
  }
  cone(look: Look, a: V3, b: V3, ra: number, rb: number, round = 0, o: Opts = {}) {
    const { s } = this.frame;
    this.shapes.push({ ...this.common(look, o), kind: 'cone', a: this.point(a), b: this.point(b), ra: ra * s, rb: rb * s, round: round * s } as Shape);
    return this;
  }
  box(look: Look, at: V3, size: V3, round: number, o: Opts = {}) {
    const { s } = this.frame;
    const rot = this.turned(o.rot);
    this.shapes.push({ ...this.common(look, o), kind: 'box', at: this.point(at), size: [size[0] * s, size[1] * s, size[2] * s], round: round * s, ...(rot ? { rot } : {}) } as Shape);
    return this;
  }
  torus(look: Look, at: V3, R: number, r: number, o: Opts = {}) {
    const { s } = this.frame;
    const rot = this.turned(o.rot);
    this.shapes.push({ ...this.common(look, o), kind: 'torus', at: this.point(at), R: R * s, r: r * s, ...(rot ? { rot } : {}) } as Shape);
    return this;
  }
  tube(look: Look, pts: readonly V3[], r: readonly number[], bones?: readonly string[], o: Opts = {}) {
    const { s } = this.frame;
    this.shapes.push({ ...this.common(look, o), kind: 'tube', pts: pts.map((p) => this.point(p)), r: r.map((v) => v * s), ...(bones ? { bones } : {}) } as Shape);
    return this;
  }
  plate(look: Look, pts: readonly V3[], thick: number, o: Opts = {}) {
    this.shapes.push({ ...this.common(look, o), kind: 'plate', pts: pts.map((p) => this.point(p)), thick: thick * this.frame.s } as Shape);
    return this;
  }

  /** Adds a hard-edged piece, given in the current frame. */
  solid(look: Look, geo: RawGeometry, bone = this.current, weights?: Solid['weights']) {
    const { m, q } = this.frame;
    const v = new Vector3();
    const position: number[] = [];
    const normal: number[] = [];
    for (let i = 0; i < geo.position.length; i += 3) {
      v.set(geo.position[i], geo.position[i + 1], geo.position[i + 2]).applyMatrix4(m);
      position.push(v.x, v.y, v.z);
      v.set(geo.normal[i], geo.normal[i + 1], geo.normal[i + 2]).applyQuaternion(q);
      // The tip of something very thin has no direction of its own; without one it would glow white.
      if (!(v.lengthSq() > 0.2)) v.set(0, 1, 0);
      normal.push(v.x, v.y, v.z);
    }
    this.solids.push({ ...look, bone, geo: { ...geo, position, normal }, ...(weights ? { weights } : {}) });
    return this;
  }
  spike(look: Look, a: V3, b: V3, r: number, sides = 6, bone = this.current) {
    return this.solid(look, spike(a, b, r, sides), bone);
  }
  sweep(look: Look, pts: readonly V3[], r: readonly number[], o: SweepOptions = {}, bone = this.current) {
    return this.solid(look, sweep(pts, r, o), bone);
  }
  /** A glossy eye that looks along `dir`. Glowing ones have no pupil. */
  eye(look: Look, at: V3, r: number, dir: V3 = [0, 0, 1], pupil: 'round' | 'slit' | 'flat' | 'none' = 'round') {
    this.solid(look, shift(orb(r, 7, 10), at));
    if ((look.glow ?? 0) > 0.5 || pupil === 'none') return this;
    const l = Math.hypot(...dir);
    const d = dir.map((v) => v / l) as unknown as V3;
    const size: V3 = pupil === 'slit' ? [r * 0.24, r * 0.68, r * 0.3] : pupil === 'flat' ? [r * 0.6, r * 0.24, r * 0.3] : [r * 0.5, r * 0.5, r * 0.34];
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...d));
    const g = orb(size, 5, 8);
    const v = new Vector3();
    const position: number[] = [];
    const normal: number[] = [];
    for (let i = 0; i < g.position.length; i += 3) {
      v.set(g.position[i], g.position[i + 1], g.position[i + 2]).applyQuaternion(turn);
      position.push(v.x + at[0] + d[0] * r * 0.76, v.y + at[1] + d[1] * r * 0.76, v.z + at[2] + d[2] * r * 0.76);
      v.set(g.normal[i], g.normal[i + 1], g.normal[i + 2]).applyQuaternion(turn);
      normal.push(v.x, v.y, v.z);
    }
    return this.solid({ color: '#0c0908', rough: 0.05 }, { position, normal, index: g.index });
  }
  /** Remembers a round part of the body for spots, spikes, tufts and the like. */
  area(bone: string, at: V3, r: number | V3) {
    const { s } = this.frame;
    const k: V3 = typeof r === 'number' ? [r, r, r] : r;
    this.skinAreas.push({ bone, at: this.point(at), r: [k[0] * s, k[1] * s, k[2] * s] });
    return this;
  }

  finish(size: number, cell: number): SculptInput {
    const p = (v: V3): V3 => [v[0] * size, v[1] * size, v[2] * size];
    // What is thinner than a cell would fall apart into crumbs.
    const thin = cell * 0.72;
    const least = (r: number, s: Shape) => (s.op === 'cut' || s.op === 'paint' ? r : Math.max(r, thin));
    return {
      cell,
      weld: 0.04 * size,
      bones: this.bones.map((b) => ({ ...b, at: p(b.at) })),
      shapes: this.shapes.map((s): Shape => {
        const c = { ...s, blend: (s.blend ?? 0) * size };
        switch (c.kind) {
          case 'ball':
            return { ...c, at: p(c.at), r: typeof c.r === 'number' ? c.r * size : p(c.r) };
          case 'limb':
            return { ...c, a: p(c.a), b: p(c.b), ra: least(c.ra * size, c), rb: least(c.rb * size, c) };
          case 'cone':
            return { ...c, a: p(c.a), b: p(c.b), ra: c.ra * size, rb: c.rb * size, round: (c.round ?? 0) * size };
          case 'box':
            return { ...c, at: p(c.at), size: p(c.size), round: c.round * size };
          case 'torus':
            return { ...c, at: p(c.at), R: c.R * size, r: c.r * size };
          case 'tube':
            return { ...c, pts: c.pts.map(p), r: c.r.map((v) => least(v * size, c)) };
          case 'plate':
            return { ...c, pts: c.pts.map(p), thick: Math.max(c.thick * size, cell * 1.5) };
          case 'hull':
            return c;
        }
      }),
      solids: this.solids.map((s) => ({ ...s, geo: { ...(s.geo as RawGeometry), position: Array.from((s.geo as RawGeometry).position, (v) => v * size) } })),
    };
  }
}

export function shift(g: RawGeometry, by: V3): RawGeometry {
  return { ...g, position: Array.from(g.position, (v, i) => v + by[i % 3]) };
}

export const pair = (make: (side: 1 | -1, name: 'L' | 'R') => void) => {
  make(1, 'L');
  make(-1, 'R');
};
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const flat = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * A sheet that thins out to nothing at its rim, for fins, wings and ears. The two sides look away from
 * each other, so a rim of any width would have no clear direction and sparkle.
 */
export function sheet(at: (u: number, v: number) => V3, nu: number, nv: number, thick: number): RawGeometry {
  const g = flatSheet(at, nu, nv, thick);
  const position = Array.from(g.position);
  const n = (nu + 1) * (nv + 1);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    if (i > 0 && i < nu && j > 0 && j < nv) continue;
    const q = (j * (nu + 1) + i) * 3;
    for (let k = 0; k < 3; k++) position[q + k] = position[n * 3 + q + k] = (position[q + k] + position[n * 3 + q + k]) / 2;
  }
  return { ...g, position };
}
