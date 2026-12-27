/**
 * Draws a board with a few words: rooms, rivers, hills, rows of trees. Ready boards and the random makers
 * are written with it. The same seed always gives the same board.
 */

import { newId } from '@/core/ids';
import { seeded } from '@/core/random';
import { createBoard } from '../model/board';
import { OPENINGS, propDefOr } from '../model/catalog';
import { drawFloorPlan, drawRoom, hangOnWall, propFits, scatterProps, wallsAroundFloor } from '../model/edit';
import { brushCells, cellIndex, edgeKey, edgesBetweenCorners, inside, rectCells } from '../model/grid';
import { fbm2, noise2, type Rng } from '../model/rng';
import { terrainByCode, terrainCode, type TerrainId } from '../model/terrain';
import { MAX_STEPS, MIN_STEPS, type Ambience, type Board, type BoardPatch, type DoorState, type GridSettings, type LightSpec, type OpeningKind, type Pin, type Point, type Prop, type Side, type WallKind, type Zone } from '../model/types';

/** Which way a thing looks. South is towards the bottom of the map. */
export const S = 0;
export const E = Math.PI / 2;
export const N = Math.PI;
export const W = -Math.PI / 2;

export type Spot = readonly [x: number, z: number];

export interface SketchOptions {
  name: string;
  gameId: string;
  seed: number;
  width: number;
  depth: number;
  fill?: TerrainId;
  ambience?: Partial<Ambience>;
  grid?: Partial<GridSettings>;
  description?: string;
  tags?: string[];
}

type PropOptions = Partial<Omit<Prop, 'id' | 'kind' | 'x' | 'z'>>;

export class Sketch {
  readonly board: Board;
  readonly rng: Rng;
  readonly seed: number;

  constructor({ seed, description, tags, ...options }: SketchOptions) {
    this.seed = seed;
    this.rng = seeded(seed);
    this.board = createBoard(options);
    if (description) this.board.description = description;
    if (tags) this.board.tags = tags;
  }

  get width() {
    return this.board.width;
  }

  get depth() {
    return this.board.depth;
  }

  /** Nobody else has this board yet, so changes go straight into it. */
  apply(patch: BoardPatch): this {
    const { board } = this;
    for (const key of ['ground', 'height'] as const) for (const [i, value] of Object.entries(patch[key] ?? {})) board[key][Number(i)] = value;
    for (const key of ['walls', 'props', 'lights', 'zones', 'pins', 'strokes', 'roster'] as const) {
      const map = board[key] as Record<string, unknown>;
      for (const [id, value] of Object.entries(patch[key] ?? {})) {
        if (value === null) delete map[id];
        else map[id] = value;
      }
    }
    return this;
  }

  chance(p: number): boolean {
    return this.rng() < p;
  }

  int(min: number, max: number): number {
    return min + Math.floor(this.rng() * (max - min + 1));
  }

  between(min: number, max: number): number {
    return min + this.rng() * (max - min);
  }

  one<T>(items: readonly T[]): T {
    return items[Math.min(items.length - 1, Math.floor(this.rng() * items.length))];
  }

  /* ---------------------------------------------------------------- cells */

  all(): Point[] {
    return this.rect(0, 0, this.width, this.depth);
  }

  rect(x: number, z: number, width: number, depth: number): Point[] {
    return rectCells(this.board, { x, z, width, depth });
  }

  disc(x: number, z: number, radius: number): Point[] {
    return brushCells(this.board, { x: Math.floor(x), z: Math.floor(z) }, radius);
  }

  /** A round patch with an uneven rim. */
  blob(x: number, z: number, radius: number, wobble = 0.35, salt = 0): Point[] {
    const out: Point[] = [];
    const most = radius * (1 + wobble);
    for (let cz = Math.floor(z - most); cz <= Math.ceil(z + most); cz++)
      for (let cx = Math.floor(x - most); cx <= Math.ceil(x + most); cx++) {
        if (!inside(this.board, cx, cz)) continue;
        const [dx, dz] = [cx + 0.5 - x, cz + 0.5 - z];
        const angle = Math.atan2(dz, dx);
        const rim = radius * (1 + wobble * 2 * (noise2(Math.cos(angle) * 1.6 + 5, Math.sin(angle) * 1.6 + 5, this.seed + salt + Math.round(x * 7 + z * 13)) - 0.5));
        if (Math.hypot(dx, dz) <= rim) out.push({ x: cx, z: cz });
      }
    return out;
  }

  /** Cells along a smooth curve through the points, for rivers and roads. */
  along(points: readonly Spot[], width: number, wobble = 0): Point[] {
    const found = new Map<number, Point>();
    const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
    for (let i = 0; i < points.length - 1; i++) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * 3));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
        const [x, z] = [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
        const r = (width / 2) * (1 + wobble * 2 * (noise2(x * 0.45, z * 0.45, this.seed + 91) - 0.5));
        for (let cz = Math.floor(z - r); cz <= Math.ceil(z + r); cz++)
          for (let cx = Math.floor(x - r); cx <= Math.ceil(x + r); cx++)
            if (inside(this.board, cx, cz) && Math.hypot(cx + 0.5 - x, cz + 0.5 - z) <= Math.max(0.6, r)) found.set(cellIndex(this.board, cx, cz), { x: cx, z: cz });
      }
    }
    return [...found.values()];
  }

  where(test: (ground: TerrainId, x: number, z: number) => boolean): Point[] {
    return this.all().filter(({ x, z }) => test(this.at(x, z), x, z));
  }

  /** Cells of the first list that are not in the second. */
  minus(cells: readonly Point[], without: readonly Point[]): Point[] {
    const out = new Set(without.map((c) => cellIndex(this.board, c.x, c.z)));
    return cells.filter((c) => !out.has(cellIndex(this.board, c.x, c.z)));
  }

  /** Cells where the noise is high: patches of the second ground in a wood or a field. */
  patches(cells: readonly Point[], share: number, size = 5, salt = 0): Point[] {
    return cells.filter((c) => fbm2(c.x / size, c.z / size, this.seed + salt, 3) > 1 - share);
  }

  at(x: number, z: number): TerrainId {
    return (inside(this.board, x, z) ? terrainByCode(this.board.ground[cellIndex(this.board, x, z)]).id : 'void') as TerrainId;
  }

  /* --------------------------------------------------------------- ground */

  ground(id: TerrainId, cells: readonly Point[]): this {
    const code = terrainCode(id);
    for (const c of cells) if (inside(this.board, c.x, c.z)) this.board.ground[cellIndex(this.board, c.x, c.z)] = code;
    return this;
  }

  /** Paints only where a certain ground is now. */
  over(old: readonly TerrainId[], id: TerrainId, cells: readonly Point[]): this {
    return this.ground(
      id,
      cells.filter((c) => old.includes(this.at(c.x, c.z))),
    );
  }

  level(cells: readonly Point[], steps: number): this {
    for (const c of cells) if (inside(this.board, c.x, c.z)) this.board.height[cellIndex(this.board, c.x, c.z)] = Math.min(MAX_STEPS, Math.max(MIN_STEPS, steps));
    return this;
  }

  raise(cells: readonly Point[], steps = 1): this {
    for (const c of cells) {
      if (!inside(this.board, c.x, c.z)) continue;
      const i = cellIndex(this.board, c.x, c.z);
      this.board.height[i] = Math.min(MAX_STEPS, Math.max(MIN_STEPS, this.board.height[i] + steps));
    }
    return this;
  }

  /** A hill in terraces. Every terrace is one step high, so that it can be walked up. */
  hill(x: number, z: number, radius: number, steps: number, wobble = 0.3): this {
    for (let i = 0; i < steps; i++) this.raise(this.blob(x, z, radius * (1 - i / (steps + 0.6)), wobble, i * 17));
    return this;
  }

  /** Gentle ups and downs over the whole board, away from laid floors. */
  roll(steps = 1, size = 8, salt = 0): this {
    for (const c of this.all()) {
      if (terrainByCode(terrainCode(this.at(c.x, c.z))).laid) continue;
      const wave = fbm2(c.x / size + 40, c.z / size + 40, this.seed + 300 + salt, 2);
      const up = Math.round((wave - 0.42) * 3.2 * steps);
      if (up > 0) this.raise([c], up);
    }
    return this;
  }

  /* ---------------------------------------------------------------- walls */

  room(x: number, z: number, width: number, depth: number, options: { floor: TerrainId; wall?: WallKind | null; level?: number }): this {
    return this.apply(drawRoom(this.board, { x, z, width, depth }, { floor: terrainCode(options.floor), wall: options.wall === undefined ? 'stone' : options.wall, ...(options.level === undefined ? {} : { level: options.level }) }));
  }

  /** Floor of any shape with walls where it borders on nothing. */
  plan(cells: readonly Point[], floor: TerrainId, wall: WallKind | null = 'stone'): this {
    return this.apply(drawFloorPlan(this.board, cells, { floor: terrainCode(floor), wall }));
  }

  /** A wall from corner to corner. */
  wall(from: Spot, to: Spot, kind: WallKind): this {
    for (const key of edgesBetweenCorners({ x: from[0], z: from[1] }, { x: to[0], z: to[1] })) this.board.walls[key] = { kind };
    return this;
  }

  /** Walls around a rectangle, the ground stays as it is. */
  fence(x: number, z: number, width: number, depth: number, kind: WallKind): this {
    return this.wall([x, z], [x + width, z], kind).wall([x + width, z], [x + width, z + depth], kind).wall([x + width, z + depth], [x, z + depth], kind).wall([x, z + depth], [x, z], kind);
  }

  /** An opening in the north ('h') or west ('v') edge of a cell. Keeps the material of the wall. */
  door(dir: 'h' | 'v', x: number, z: number, opening: OpeningKind = 'door', options: { state?: DoorState; secret?: boolean; dc?: number; kind?: WallKind } = {}): this {
    const key = edgeKey(dir, x, z);
    const { kind, state, ...rest } = options;
    this.board.walls[key] = { kind: kind ?? this.board.walls[key]?.kind ?? 'stone', opening, ...(OPENINGS[opening].moves ? { state: state ?? 'closed' } : {}), ...rest };
    return this;
  }

  /** Leaves out a piece of wall. */
  gap(dir: 'h' | 'v', x: number, z: number, length = 1): this {
    for (let i = 0; i < length; i++) delete this.board.walls[dir === 'h' ? edgeKey('h', x + i, z) : edgeKey('v', x, z + i)];
    return this;
  }

  /** Knocks holes into walls and lets others crumble. */
  ruin(share: number): this {
    for (const [key, wall] of Object.entries(this.board.walls)) {
      const luck = this.rng();
      if (luck < share * 0.45) delete this.board.walls[key];
      else if (luck < share && !wall.opening) this.board.walls[key] = { kind: 'ruin' };
    }
    return this;
  }

  enclose(kind: WallKind): this {
    return this.apply(wallsAroundFloor(this.board, kind));
  }

  /* ---------------------------------------------------------------- props */

  put(kind: string, x: number, z: number, options: PropOptions = {}): this {
    const prop: Prop = { id: newId(), kind, x: round(x), z: round(z), rot: 0, scale: 1, seed: Math.floor(this.rng() * 1e6), ...options };
    this.board.props[prop.id] = prop;
    return this;
  }

  /** Several of a kind at the given places. */
  each(kind: string, places: readonly Spot[], options: PropOptions = {}): this {
    for (const [x, z] of places) this.put(kind, x, z, options);
    return this;
  }

  /** Copies at even distances from one place to another. */
  row(kind: string, from: Spot, to: Spot, count: number, options: PropOptions = {}): this {
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      this.put(kind, from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, options);
    }
    return this;
  }

  /** Copies in a ring, looking at its middle. */
  ring(kind: string, x: number, z: number, radius: number, count: number, options: PropOptions & { from?: number } = {}): this {
    const { from = 0, ...rest } = options;
    for (let i = 0; i < count; i++) {
      const a = from + (i / count) * Math.PI * 2;
      this.put(kind, x + Math.sin(a) * radius, z + Math.cos(a) * radius, { rot: a + Math.PI, ...rest });
    }
    return this;
  }

  /** A table with seats around it. */
  seats(kind: 'table' | 'round-table' | 'long-table', x: number, z: number, rot = 0, seat = 'chair'): this {
    this.put(kind, x, z, { rot });
    const add = (dx: number, dz: number, look: number) => {
      const [c, s] = [Math.cos(rot), Math.sin(rot)];
      if (this.chance(0.88)) this.put(seat, x + dx * c + dz * s, z - dx * s + dz * c, { rot: look + rot + this.between(-0.25, 0.25) });
    };
    if (kind === 'round-table') for (let i = 0; i < 4; i++) add(Math.sin((i * Math.PI) / 2 + 0.4) * 0.72, Math.cos((i * Math.PI) / 2 + 0.4) * 0.72, (i * Math.PI) / 2 + 0.4 + Math.PI);
    else {
      const [across, along] = kind === 'table' ? [0.32, 0.66] : [0.72, 0.72];
      for (const dx of kind === 'table' ? [-across, across] : [-across, 0, across]) {
        add(dx, along, N);
        add(dx, -along, S);
      }
    }
    return this;
  }

  /** On the nearest wall. */
  hang(kind: string, x: number, z: number, options: PropOptions = {}): this {
    const spot = hangOnWall(this.board, { x, z });
    return spot ? this.put(kind, spot.x, spot.z, { rot: spot.rot, ...options }) : this;
  }

  /** At a free place close to where it was asked for. */
  near(kind: string, x: number, z: number, options: PropOptions = {}): this {
    for (let i = 0; i < 24; i++) {
      const at = { x: x + this.between(-1, 1) * i * 0.12, z: z + this.between(-1, 1) * i * 0.12 };
      if (propFits(this.board, kind, at, options.scale)) return this.put(kind, at.x, at.z, options);
    }
    return this;
  }

  scatter(kinds: readonly string[], cells: readonly Point[], density = 1): this {
    return this.apply(scatterProps(this.board, cells, kinds, { density, seed: Math.floor(this.rng() * 1e9) }));
  }

  /** Removes props of some kinds, or all of them, from cells: a road through the wood. */
  clear(cells: readonly Point[], margin = 0.35): this {
    for (const [id, prop] of Object.entries(this.board.props)) {
      const reach = Math.min(0.5, propDefOr(prop.kind).radius * prop.scale) + margin;
      if (cells.some((c) => prop.x > c.x - reach && prop.x < c.x + 1 + reach && prop.z > c.z - reach && prop.z < c.z + 1 + reach)) delete this.board.props[id];
    }
    return this;
  }

  /* --------------------------------------------------------------- others */

  light(x: number, z: number, light: LightSpec): this {
    const id = newId();
    this.board.lights[id] = { id, x, z, on: true, ...light };
    return this;
  }

  pin(x: number, z: number, title: string, options: Partial<Omit<Pin, 'id' | 'x' | 'z' | 'title'>> = {}): this {
    const id = newId();
    this.board.pins[id] = { id, x, z, icon: 'note', color: '#ffd166', title, hidden: true, ...options };
    return this;
  }

  zone(name: string, color: string, cells: readonly Point[], options: Partial<Omit<Zone, 'id' | 'name' | 'color' | 'cells'>> = {}): this {
    const id = newId();
    this.board.zones[id] = { id, name, color, cells: cells.map((c) => cellIndex(this.board, c.x, c.z)), ...options };
    return this;
  }

  start(...spots: Spot[]): this {
    this.board.starts.push(...spots.map(([x, z]) => ({ x, z })));
    return this;
  }

  creature(entityId: string, x: number, z: number, options: { side?: Side; facing?: number; name?: string; hidden?: boolean } = {}): this {
    const id = newId();
    this.board.roster[id] = { id, entityId, x, z, facing: options.facing ?? 0, side: options.side ?? 'foe', ...(options.name ? { name: options.name } : {}), ...(options.hidden ? { hidden: true } : {}) };
    return this;
  }
}

const round = (n: number) => Math.round(n * 100) / 100;
