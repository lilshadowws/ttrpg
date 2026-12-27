/** Finds what lies under the pointer: ground, figures, props, walls and doors. */

import { Raycaster, Vector2, type PerspectiveCamera, type Ray } from 'three';
import { propDefOr, WALLS } from '../model/catalog';
import { parseEdge } from '../model/grid';
import { toPropSpace } from '../model/props';
import type { Board, EdgeKey, Id, Point, Prop } from '../model/types';
import type { HeightField } from './field';

export interface GroundHit extends Point {
  y: number;
  /** Distance from the camera. */
  far: number;
}

/** Something round that can be picked. */
export interface Pickable {
  id: Id;
  x: number;
  y: number;
  z: number;
  radius: number;
  height: number;
}

const caster = new Raycaster();
const screen = new Vector2();

export function rayAt(camera: PerspectiveCamera, x: number, y: number, width: number, height: number): Ray {
  screen.set((x / width) * 2 - 1, 1 - (y / height) * 2);
  caster.setFromCamera(screen, camera);
  return caster.ray;
}

/** Where the ray meets a level plane. */
export function planeHit(ray: Ray, y: number): GroundHit | null {
  const { origin: o, direction: d } = ray;
  if (Math.abs(d.y) < 1e-6) return null;
  const far = (y - o.y) / d.y;
  return far > 0 ? { x: o.x + d.x * far, y, z: o.z + d.z * far, far } : null;
}

/** Walks along the ray until it dips under the ground. */
export function groundHit(ray: Ray, field: HeightField): GroundHit | null {
  const { origin: o, direction: d } = ray;
  let near = 0;
  let end = Infinity;
  for (const [from, way, size] of [
    [o.x, d.x, field.width],
    [o.z, d.z, field.depth],
  ]) {
    if (Math.abs(way) < 1e-9) {
      if (from < 0 || from > size) return null;
      continue;
    }
    const a = (0 - from) / way;
    const b = (size - from) / way;
    near = Math.max(near, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
  }
  // Nothing is higher than the highest step, so the walk starts there.
  if (d.y < 0) near = Math.max(near, (field.top + 0.4 - o.y) / d.y);
  if (near >= end) return null;
  const steepness = Math.max(0.04, Math.min(0.12, 0.05 / Math.max(0.05, Math.hypot(d.x, d.z))));
  let before = near;
  for (let t = near; t < end; t += steepness) {
    const x = o.x + d.x * t;
    const z = o.z + d.z * t;
    const y = o.y + d.y * t;
    if (y < field.floor) return null;
    const hole = field.isVoid(Math.floor(x), Math.floor(z));
    if (!hole && y <= field.top + 0.4 && y <= field.cover(x, z)) {
      let [a, b] = [before, t];
      for (let i = 0; i < 8; i++) {
        const m = (a + b) / 2;
        const mx = o.x + d.x * m;
        const mz = o.z + d.z * m;
        if (!field.isVoid(Math.floor(mx), Math.floor(mz)) && o.y + d.y * m <= field.cover(mx, mz)) b = m;
        else a = m;
      }
      const at = { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b, far: b };
      at.x = Math.min(field.width - 1e-4, Math.max(0, at.x));
      at.z = Math.min(field.depth - 1e-4, Math.max(0, at.z));
      return at;
    }
    before = t;
  }
  return null;
}

/** The nearest standing thing that the ray passes through. */
export function pickRound<T extends Pickable>(ray: Ray, things: Iterable<T>, before = Infinity): { thing: T; far: number } | null {
  const { origin: o, direction: d } = ray;
  let best: { thing: T; far: number } | null = null;
  for (const thing of things) {
    const far = cylinder(o.x - thing.x, o.y - thing.y, o.z - thing.z, d.x, d.y, d.z, thing.radius, thing.height);
    if (far !== null && far < before && (!best || far < best.far)) best = { thing, far };
  }
  return best;
}

function cylinder(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, r: number, h: number): number | null {
  const a = dx * dx + dz * dz;
  const b = ox * dx + oz * dz;
  const c = ox * ox + oz * oz - r * r;
  let t0 = 0;
  let t1 = Infinity;
  if (a < 1e-9) {
    if (c > 0) return null;
  } else {
    const q = b * b - a * c;
    if (q < 0) return null;
    const root = Math.sqrt(q);
    t0 = (-b - root) / a;
    t1 = (-b + root) / a;
  }
  if (Math.abs(dy) < 1e-9) {
    if (oy < 0 || oy > h) return null;
  } else {
    const [y0, y1] = [(0 - oy) / dy, (h - oy) / dy];
    t0 = Math.max(t0, Math.min(y0, y1));
    t1 = Math.min(t1, Math.max(y0, y1));
  }
  return t0 <= t1 && t1 > 0 ? Math.max(0, t0) : null;
}

/** The prop under the pointer. Flat ones, such as rugs, are found by the ground they cover. */
export function pickProp(ray: Ray, props: Iterable<Prop>, heightOf: (prop: Prop) => number, ground: GroundHit | null): { prop: Prop; far: number } | null {
  let best: { prop: Prop; far: number; flat: boolean } | null = null;
  for (const prop of props) {
    const def = propDefOr(prop.kind);
    const y = heightOf(prop);
    let far: number | null = null;
    const flat = def.height < 0.12;
    if (flat) {
      if (!ground) continue;
      const local = toPropSpace(prop, ground);
      const [w, d] = def.box ? [def.box[0] / 2, def.box[1] / 2] : [def.radius, def.radius];
      const inside = def.box ? Math.abs(local.x) <= w && Math.abs(local.z) <= d : Math.hypot(local.x, local.z) <= w;
      if (inside) far = ground.far;
    } else {
      const wide = (def.box ? Math.max(0.2, Math.min(def.box[0], def.box[1]) / 2) : Math.max(0.18, def.radius)) * prop.scale;
      far = boxed(ray, prop, def.box, wide, y, def.height * prop.scale);
    }
    if (far === null) continue;
    if (!best || (best.flat && !flat) || (best.flat === flat && far < best.far)) best = { prop, far, flat };
  }
  return best;
}

function boxed(ray: Ray, prop: Prop, box: readonly [number, number] | undefined, r: number, y: number, h: number): number | null {
  const { origin: o, direction: d } = ray;
  if (!box) return cylinder(o.x - prop.x, o.y - y, o.z - prop.z, d.x, d.y, d.z, r, h);
  const [s, c] = [Math.sin(-prop.rot), Math.cos(-prop.rot)];
  const [px, pz] = [o.x - prop.x, o.z - prop.z];
  const from = [px * c + pz * s, o.y - y, -px * s + pz * c];
  const way = [d.x * c + d.z * s, d.y, -d.x * s + d.z * c];
  const low = [(-box[0] / 2) * prop.scale, 0, (-box[1] / 2) * prop.scale];
  const high = [(box[0] / 2) * prop.scale, h, (box[1] / 2) * prop.scale];
  return slab(from, way, low, high);
}

function slab(from: number[], way: number[], low: number[], high: number[]): number | null {
  let t0 = 0;
  let t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(way[i]) < 1e-9) {
      if (from[i] < low[i] || from[i] > high[i]) return null;
      continue;
    }
    const a = (low[i] - from[i]) / way[i];
    const b = (high[i] - from[i]) / way[i];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 <= t1 ? t0 : null;
}

/** The wall or door under the pointer. */
export function pickWall(
  ray: Ray,
  board: Board,
  baseOf: (key: EdgeKey) => number,
  options: { openingsOnly?: boolean; before?: number } = {},
): { key: EdgeKey; far: number } | null {
  let best: { key: EdgeKey; far: number } | null = null;
  const { origin: o, direction: d } = ray;
  for (const key in board.walls) {
    const wall = board.walls[key];
    if (options.openingsOnly && !wall.opening) continue;
    const edge = parseEdge(key);
    const def = WALLS[wall.kind];
    const y = baseOf(key);
    const half = Math.max(0.1, def.thick / 2);
    const low = edge.dir === 'h' ? [edge.x, y, edge.z - half] : [edge.x - half, y, edge.z];
    const high = edge.dir === 'h' ? [edge.x + 1, y + def.height, edge.z + half] : [edge.x + half, y + def.height, edge.z + 1];
    const far = slab([o.x, o.y, o.z], [d.x, d.y, d.z], low, high);
    if (far !== null && far < (options.before ?? Infinity) && (!best || far < best.far)) best = { key, far };
  }
  return best;
}
