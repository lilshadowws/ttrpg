/**
 * What the drawing tools do. Every function returns a `BoardPatch` and leaves the
 * board alone, so the editor can preview it, undo it, or send it as an action.
 */

import { newId } from '@/core/ids';
import { randomSeed, seeded } from '@/core/random';
import { groundAt, stepsAt } from './board';
import { propDefOr, WALLS } from './catalog';
import {
  brushCells,
  cellIndex,
  edgeBetween,
  edgeCells,
  edgeKey,
  edgesOfCell,
  edgeInside,
  inside,
  lineCells,
  parseEdge,
  rectCells,
  rectEdges,
  type Rect,
} from './grid';
import { fbm2, range } from './rng';
import { terrainByCode, VOID } from './terrain';
import {
  MAX_STEPS,
  MIN_STEPS,
  type Board,
  type BoardPatch,
  type EdgeKey,
  type OpeningKind,
  type Point,
  type Prop,
  type Wall,
  type WallKind,
} from './types';

/* ---------------------------------------------------------------- terrain */

export function paint(board: Board, cells: readonly Point[], code: number): BoardPatch {
  const ground: Record<number, number> = {};
  for (const c of cells) {
    if (!inside(board, c.x, c.z)) continue;
    const i = cellIndex(board, c.x, c.z);
    if (board.ground[i] !== code) ground[i] = code;
  }
  return { ground };
}

export type HeightMode = 'raise' | 'lower' | 'level' | 'smooth' | 'roughen';

export function sculptHeight(
  board: Board,
  cells: readonly Point[],
  mode: HeightMode,
  options: { amount?: number; level?: number; seed?: number } = {},
): BoardPatch {
  const height: Record<number, number> = {};
  const amount = options.amount ?? 1;
  for (const c of cells) {
    if (!inside(board, c.x, c.z)) continue;
    const i = cellIndex(board, c.x, c.z);
    const now = board.height[i] ?? 0;
    let next: number;
    if (mode === 'raise') next = now + amount;
    else if (mode === 'lower') next = now - amount;
    else if (mode === 'level') next = options.level ?? 0;
    else if (mode === 'smooth') {
      let sum = 0;
      let n = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!inside(board, c.x + dx, c.z + dz)) continue;
          sum += stepsAt(board, c.x + dx, c.z + dz);
          n++;
        }
      next = Math.round(sum / n);
    } else {
      const wave = fbm2(c.x * 0.35, c.z * 0.35, options.seed ?? 7, 3);
      next = now + Math.round((wave - 0.5) * 2 * (amount + 1));
    }
    next = Math.min(MAX_STEPS, Math.max(MIN_STEPS, next));
    if (next !== now) height[i] = next;
  }
  return { height };
}

/** Every connected cell with the same ground (and, if asked, the same height). */
export function floodCells(board: Board, from: Point, sameHeight = false): Point[] {
  if (!inside(board, from.x, from.z)) return [];
  const code = groundAt(board, from.x, from.z);
  const level = stepsAt(board, from.x, from.z);
  const seen = new Uint8Array(board.width * board.depth);
  const out: Point[] = [];
  const queue: Point[] = [from];
  seen[cellIndex(board, from.x, from.z)] = 1;
  while (queue.length) {
    const c = queue.pop()!;
    out.push(c);
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = c.x + dx;
      const z = c.z + dz;
      if (!inside(board, x, z)) continue;
      const i = cellIndex(board, x, z);
      if (seen[i] || board.ground[i] !== code) continue;
      if (sameHeight && board.height[i] !== level) continue;
      const edge = edgeBetween(c.x, c.z, x, z);
      if (edge && board.walls[edge]) continue;
      seen[i] = 1;
      queue.push({ x, z });
    }
  }
  return out;
}

/** Cells under a path of points, `width` cells wide, for rivers and roads. */
export function pathCells(board: Board, points: readonly Point[], width: number): Point[] {
  const found = new Map<number, Point>();
  const radius = Math.max(0, (width - 1) / 2);
  const add = (p: Point) => {
    for (const c of brushCells(board, p, radius, width > 2)) found.set(cellIndex(board, c.x, c.z), c);
  };
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (!b) add(a);
    else for (const c of lineCells(a, b)) add(c);
  }
  return [...found.values()];
}

/* ------------------------------------------------------------------ walls */

export function setWalls(
  board: Board,
  edges: readonly EdgeKey[],
  kind: WallKind | null,
  opening?: OpeningKind,
): BoardPatch {
  const walls: Record<EdgeKey, Wall | null> = {};
  for (const key of edges) {
    if (!edgeInside(board, parseEdge(key))) continue;
    if (kind === null) {
      if (board.walls[key]) walls[key] = null;
      continue;
    }
    walls[key] = opening ? { kind, opening, ...(opensAndShuts(opening) ? { state: 'closed' } : {}) } : { kind };
  }
  return { walls };
}

function opensAndShuts(opening: OpeningKind): boolean {
  return opening !== 'arch' && opening !== 'window';
}

/** Puts a door, window or arch in a wall. Keeps the material of the wall it replaces. */
export function setOpening(
  board: Board,
  key: EdgeKey,
  opening: OpeningKind | null,
  fallback: WallKind = 'stone',
): BoardPatch {
  if (!edgeInside(board, parseEdge(key))) return {};
  const kind = board.walls[key]?.kind ?? fallback;
  if (!opening) return { walls: { [key]: { kind } } };
  return {
    walls: { [key]: { kind, opening, ...(opensAndShuts(opening) ? { state: 'closed' as const } : {}) } },
  };
}

/** Floor plus walls around it. Where it touches another floor the shared wall stays. */
export function drawRoom(
  board: Board,
  rect: Rect,
  options: { floor: number; wall: WallKind | null; level?: number },
): BoardPatch {
  const cells = rectCells(board, rect);
  const patch = paint(board, cells, options.floor);
  if (options.level !== undefined) {
    const h = sculptHeight(board, cells, 'level', { level: options.level });
    if (h.height) patch.height = h.height;
  }
  const walls: Record<EdgeKey, Wall | null> = {};
  // Clear walls that would cut through the new room.
  for (const c of cells) {
    for (const key of edgesOfCell(c.x, c.z)) if (board.walls[key]) walls[key] = null;
  }
  if (options.wall) {
    for (const key of rectEdges(rect)) {
      if (!edgeInside(board, parseEdge(key))) continue;
      const old = board.walls[key];
      walls[key] = old?.opening ? old : { kind: options.wall };
    }
  }
  return { ...patch, walls };
}

/** Paints floor cells and walls every side that faces empty space. */
export function drawFloorPlan(
  board: Board,
  cells: readonly Point[],
  options: { floor: number; wall: WallKind | null },
): BoardPatch {
  const patch = paint(board, cells, options.floor);
  if (!options.wall) return patch;
  const inPlan = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  const walls: Record<EdgeKey, Wall | null> = {};
  const isFloor = (x: number, z: number) =>
    inside(board, x, z) &&
    (inPlan.has(cellIndex(board, x, z)) || board.ground[cellIndex(board, x, z)] !== VOID);
  for (const c of cells) {
    if (!inside(board, c.x, c.z)) continue;
    const around = [
      [c.x, c.z - 1],
      [c.x + 1, c.z],
      [c.x, c.z + 1],
      [c.x - 1, c.z],
    ] as const;
    edgesOfCell(c.x, c.z).forEach((key, side) => {
      const [nx, nz] = around[side];
      if (isFloor(nx, nz)) {
        // Digging into an existing floor opens the wall between them.
        const old = board.walls[key];
        if (old && !old.opening && !inPlan.has(cellIndex(board, nx, nz))) walls[key] = null;
      } else if (!board.walls[key]) walls[key] = { kind: options.wall! };
    });
  }
  return { ...patch, walls };
}

/** Walls along every border between floor and empty space, for a whole board. */
export function wallsAroundFloor(board: Board, kind: WallKind): BoardPatch {
  const walls: Record<EdgeKey, Wall | null> = {};
  const solid = (x: number, z: number) => inside(board, x, z) && groundAt(board, x, z) !== VOID;
  for (let z = 0; z <= board.depth; z++)
    for (let x = 0; x <= board.width; x++) {
      if (x < board.width && solid(x, z) !== solid(x, z - 1)) {
        const key = edgeKey('h', x, z);
        if (!board.walls[key]) walls[key] = { kind };
      }
      if (z < board.depth && solid(x, z) !== solid(x - 1, z)) {
        const key = edgeKey('v', x, z);
        if (!board.walls[key]) walls[key] = { kind };
      }
    }
  return { walls };
}

/** Removes walls, props, creatures and notes in the cells and empties the ground. */
export function eraseCells(board: Board, cells: readonly Point[], what: EraseWhat): BoardPatch {
  const inArea = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  const hit = (p: Point) => inArea.has(cellIndex(board, Math.floor(p.x), Math.floor(p.z)));
  const patch: BoardPatch = {};
  if (what.ground) {
    patch.ground = {};
    for (const i of inArea) if (board.ground[i] !== VOID) patch.ground[i] = VOID;
    patch.height = {};
    for (const i of inArea) if (board.height[i] !== 0) patch.height[i] = 0;
  }
  if (what.walls) {
    patch.walls = {};
    for (const c of cells) for (const key of edgesOfCell(c.x, c.z)) if (board.walls[key]) patch.walls[key] = null;
  }
  const drop = <T extends Point>(map: Record<string, T>): Record<string, null> => {
    const out: Record<string, null> = {};
    for (const [id, item] of Object.entries(map)) if (hit(item)) out[id] = null;
    return out;
  };
  if (what.props) {
    patch.props = drop(board.props);
    patch.lights = drop(board.lights);
  }
  if (what.creatures) patch.roster = drop(board.roster);
  if (what.notes) {
    patch.pins = drop(board.pins);
    patch.strokes = {};
    for (const [id, stroke] of Object.entries(board.strokes)) {
      for (let i = 0; i + 1 < stroke.points.length; i += 2)
        if (hit({ x: stroke.points[i], z: stroke.points[i + 1] })) {
          patch.strokes[id] = null;
          break;
        }
    }
    patch.zones = {};
    for (const [id, zone] of Object.entries(board.zones)) {
      const left = zone.cells.filter((c) => !inArea.has(c));
      if (left.length !== zone.cells.length) patch.zones[id] = left.length ? { ...zone, cells: left } : null;
    }
  }
  return patch;
}

export interface EraseWhat {
  ground?: boolean;
  walls?: boolean;
  props?: boolean;
  creatures?: boolean;
  notes?: boolean;
}

/* ------------------------------------------------------------------ props */

export function makeProp(kind: string, at: Point, options: Partial<Prop> = {}): Prop {
  return {
    id: newId(),
    kind,
    x: at.x,
    z: at.z,
    rot: 0,
    scale: 1,
    seed: randomSeed(),
    ...options,
  };
}

/** Whether a prop of this kind would overlap one that is already there. */
export function propFits(board: Board, kind: string, at: Point, scale = 1, extra: readonly Prop[] = []): boolean {
  const r = propDefOr(kind).radius * scale;
  if (at.x < 0 || at.z < 0 || at.x > board.width || at.z > board.depth) return false;
  const tooClose = (p: Prop) => {
    const def = propDefOr(p.kind);
    // Flat things such as rugs and stains may lie under others.
    if (def.height < 0.1 || propDefOr(kind).height < 0.1) return false;
    return Math.hypot(p.x - at.x, p.z - at.z) < (def.radius * p.scale + r) * 0.8;
  };
  for (const p of Object.values(board.props)) if (tooClose(p)) return false;
  for (const p of extra) if (tooClose(p)) return false;
  return true;
}

/** Fills cells with copies of a prop at random places, turns and sizes. */
export function scatterProps(
  board: Board,
  cells: readonly Point[],
  kinds: readonly string[],
  options: { density?: number; seed: number; avoidLaid?: boolean },
): BoardPatch {
  const rng = seeded(options.seed);
  const props: Record<string, Prop> = {};
  const placed: Prop[] = [];
  const total = cells.reduce((sum) => sum + 1, 0);
  for (const kind of kinds) {
    const def = propDefOr(kind);
    const density = ((def.density ?? 0.3) * (options.density ?? 1)) / kinds.length;
    const count = Math.floor(total * density + rng());
    for (let i = 0; i < count; i++) {
      const cell = cells[Math.floor(rng() * cells.length)];
      if (!cell) break;
      const ground = terrainByCode(groundAt(board, cell.x, cell.z));
      if (ground.id === 'void' || (options.avoidLaid && ground.laid)) continue;
      const at = { x: cell.x + rng(), z: cell.z + rng() };
      const [lo, hi] = def.vary ?? [0.9, 1.1];
      const scale = Math.round(range(rng, lo, hi) * 100) / 100;
      if (!propFits(board, kind, at, scale, placed)) continue;
      const prop: Prop = {
        id: newId(),
        kind,
        x: Math.round(at.x * 100) / 100,
        z: Math.round(at.z * 100) / 100,
        rot: Math.round(rng() * 628) / 100,
        scale,
        seed: Math.floor(rng() * 1e6),
      };
      placed.push(prop);
      props[prop.id] = prop;
    }
  }
  return { props };
}

/** For things that hang on a wall: the nearest wall edge, pressed against the side of the point. */
export function hangOnWall(board: Board, at: Point): { x: number; z: number; rot: number } | null {
  let best: { x: number; z: number; rot: number; d: number } | null = null;
  const cx = Math.floor(at.x);
  const cz = Math.floor(at.z);
  for (let z = cz - 1; z <= cz + 2; z++)
    for (let x = cx - 1; x <= cx + 2; x++)
      for (const dir of ['h', 'v'] as const) {
        const wall = board.walls[edgeKey(dir, x, z)];
        if (!wall) continue;
        const thick = WALLS[wall.kind].thick / 2;
        if (dir === 'h') {
          const px = Math.min(x + 0.85, Math.max(x + 0.15, at.x));
          const d = Math.hypot(at.x - px, at.z - z);
          const south = at.z >= z;
          if (!best || d < best.d)
            best = { x: px, z: z + (south ? thick : -thick), rot: south ? 0 : Math.PI, d };
        } else {
          const pz = Math.min(z + 0.85, Math.max(z + 0.15, at.z));
          const d = Math.hypot(at.x - x, at.z - pz);
          const east = at.x >= x;
          if (!best || d < best.d)
            best = { x: x + (east ? thick : -thick), z: pz, rot: east ? Math.PI / 2 : -Math.PI / 2, d };
        }
      }
  return best && best.d < 1.2 ? { x: best.x, z: best.z, rot: best.rot } : null;
}

/* ------------------------------------------------------------------ stamps */

/** A piece of a board that can be placed somewhere else. */
export interface Stamp {
  name: string;
  width: number;
  depth: number;
  ground: (number | null)[];
  height: (number | null)[];
  walls: Record<EdgeKey, Wall>;
  props: Omit<Prop, 'id'>[];
}

export function cutStamp(board: Board, rect: Rect, name = 'Stamp'): Stamp {
  const stamp: Stamp = {
    name,
    width: rect.width,
    depth: rect.depth,
    ground: [],
    height: [],
    walls: {},
    props: [],
  };
  for (let z = 0; z < rect.depth; z++)
    for (let x = 0; x < rect.width; x++) {
      const on = inside(board, rect.x + x, rect.z + z);
      stamp.ground.push(on ? groundAt(board, rect.x + x, rect.z + z) : null);
      stamp.height.push(on ? stepsAt(board, rect.x + x, rect.z + z) : null);
    }
  for (const [key, wall] of Object.entries(board.walls)) {
    const e = parseEdge(key);
    const x = e.x - rect.x;
    const z = e.z - rect.z;
    const ok =
      e.dir === 'h'
        ? x >= 0 && x < rect.width && z >= 0 && z <= rect.depth
        : x >= 0 && x <= rect.width && z >= 0 && z < rect.depth;
    if (ok) stamp.walls[edgeKey(e.dir, x, z)] = wall;
  }
  for (const prop of Object.values(board.props)) {
    if (prop.x < rect.x || prop.z < rect.z || prop.x > rect.x + rect.width || prop.z > rect.z + rect.depth) continue;
    const { id: _id, ...rest } = prop;
    stamp.props.push({ ...rest, x: prop.x - rect.x, z: prop.z - rect.z });
  }
  return stamp;
}

/** Quarter turns clockwise, seen from above. */
export function turnStamp(stamp: Stamp, quarters: number): Stamp {
  let out = stamp;
  for (let q = 0; q < ((quarters % 4) + 4) % 4; q++) {
    const { width: w, depth: d } = out;
    const ground: (number | null)[] = new Array<number | null>(w * d).fill(null);
    const height: (number | null)[] = new Array<number | null>(w * d).fill(null);
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        // (x, z) goes to (d - 1 - z, x) on a board that is d wide.
        const to = x * d + (d - 1 - z);
        ground[to] = out.ground[z * w + x] ?? null;
        height[to] = out.height[z * w + x] ?? null;
      }
    const walls: Record<EdgeKey, Wall> = {};
    for (const [key, wall] of Object.entries(out.walls)) {
      const e = parseEdge(key);
      walls[e.dir === 'h' ? edgeKey('v', d - e.z, e.x) : edgeKey('h', d - 1 - e.z, e.x)] = wall;
    }
    out = {
      ...out,
      width: d,
      depth: w,
      ground,
      height,
      walls,
      props: out.props.map((p) => ({ ...p, x: d - p.z, z: p.x, rot: p.rot - Math.PI / 2 })),
    };
  }
  return out;
}

export function placeStamp(board: Board, stamp: Stamp, at: Point): BoardPatch {
  const patch: Required<Pick<BoardPatch, 'ground' | 'height' | 'walls' | 'props'>> = {
    ground: {},
    height: {},
    walls: {},
    props: {},
  };
  const inArea = new Set<number>();
  for (let z = 0; z < stamp.depth; z++)
    for (let x = 0; x < stamp.width; x++) {
      if (!inside(board, at.x + x, at.z + z)) continue;
      const i = cellIndex(board, at.x + x, at.z + z);
      const ground = stamp.ground[z * stamp.width + x];
      const height = stamp.height[z * stamp.width + x];
      if (ground === null || ground === undefined) continue;
      inArea.add(i);
      patch.ground[i] = ground;
      if (height !== null && height !== undefined) patch.height[i] = height;
      for (const key of edgesOfCell(at.x + x, at.z + z)) if (board.walls[key]) patch.walls[key] = null;
    }
  for (const prop of Object.values(board.props))
    if (inArea.has(cellIndex(board, Math.floor(prop.x), Math.floor(prop.z)))) patch.props[prop.id] = null;
  for (const [key, wall] of Object.entries(stamp.walls)) {
    const e = parseEdge(key);
    const moved = { dir: e.dir, x: e.x + at.x, z: e.z + at.z };
    if (edgeInside(board, moved)) patch.walls[edgeKey(moved.dir, moved.x, moved.z)] = wall;
  }
  for (const prop of stamp.props) {
    const x = prop.x + at.x;
    const z = prop.z + at.z;
    if (x < 0 || z < 0 || x > board.width || z > board.depth) continue;
    const id = newId();
    patch.props[id] = { ...prop, id, x, z };
  }
  return patch;
}

/* ------------------------------------------------------------------- doors */

/** The two cells a wall edge joins, skipping any outside the board. */
export function cellsBeside(board: Board, key: EdgeKey): Point[] {
  return edgeCells(parseEdge(key)).filter((c) => inside(board, c.x, c.z));
}

export function nextDoorState(wall: Wall): Wall['state'] {
  return wall.state === 'open' ? 'closed' : 'open';
}
