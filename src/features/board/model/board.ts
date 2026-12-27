/** Making, reading and checking board documents. */

import { newId } from '@/core/ids';
import { edgeInside, inside, isEdgeKey, parseEdge, type Size } from './grid';
import { terrainCode, type TerrainId } from './terrain';
import {
  MAX_BOARD,
  MAX_STEPS,
  MIN_BOARD,
  MIN_STEPS,
  STEP,
  type Ambience,
  type Board,
  type BoardPatch,
  type GridSettings,
  type Point,
} from './types';
import { WALLS } from './catalog';

export interface NewBoard {
  name?: string;
  gameId: string;
  width?: number;
  depth?: number;
  fill?: TerrainId;
  grid?: Partial<GridSettings>;
  ambience?: Partial<Ambience>;
  now?: number;
}

export function clampSize(n: number): number {
  if (!Number.isFinite(n)) return 24;
  return Math.min(MAX_BOARD, Math.max(MIN_BOARD, Math.round(n)));
}

export function createBoard(options: NewBoard): Board {
  const width = clampSize(options.width ?? 28);
  const depth = clampSize(options.depth ?? 20);
  const now = options.now ?? Date.now();
  return {
    v: 1,
    id: newId(),
    name: options.name ?? 'New board',
    gameId: options.gameId,
    width,
    depth,
    grid: { kind: 'square', visible: true, cellFeet: 5, ...options.grid },
    ground: new Array<number>(width * depth).fill(terrainCode(options.fill ?? 'grass')),
    height: new Array<number>(width * depth).fill(0),
    walls: {},
    props: {},
    lights: {},
    zones: {},
    pins: {},
    strokes: {},
    roster: {},
    starts: [],
    ambience: { time: 'day', weather: 'clear', table: 'wood', ...options.ambience },
    createdAt: now,
    updatedAt: now,
  };
}

/** A copy with its own id, for "save as" and for starting from a preset. */
export function copyBoard(board: Board, changes: Partial<Board> = {}, now = Date.now()): Board {
  return { ...board, id: newId(), createdAt: now, updatedAt: now, ...changes };
}

export function groundAt(board: Board, x: number, z: number): number {
  return inside(board, x, z) ? (board.ground[z * board.width + x] ?? 0) : 0;
}

/** Elevation in steps. Outside the board counts as level ground. */
export function stepsAt(board: Board, x: number, z: number): number {
  return inside(board, x, z) ? (board.height[z * board.width + x] ?? 0) : 0;
}

/** Height of the ground under a point, in units. */
export function groundY(board: Board, p: Point): number {
  const x = Math.min(board.width - 1, Math.max(0, Math.floor(p.x)));
  const z = Math.min(board.depth - 1, Math.max(0, Math.floor(p.z)));
  return (board.height[z * board.width + x] ?? 0) * STEP;
}

/* ---------------------------------------------------------------- patches */

type Keyed<T> = Record<string, T>;

function patchMap<T>(map: Keyed<T>, patch: Keyed<T | null> | undefined): Keyed<T> {
  if (!patch) return map;
  const keys = Object.keys(patch);
  if (keys.length === 0) return map;
  const out = { ...map };
  for (const key of keys) {
    const value = patch[key];
    if (value === null || value === undefined) delete out[key];
    else out[key] = value;
  }
  return out;
}

function patchCells(cells: number[], patch: Record<number, number> | undefined): number[] {
  if (!patch) return cells;
  const keys = Object.keys(patch);
  if (keys.length === 0) return cells;
  const out = cells.slice();
  for (const key of keys) {
    const i = Number(key);
    if (i >= 0 && i < out.length) out[i] = patch[i];
  }
  return out;
}

export function applyPatch(board: Board, patch: BoardPatch): Board {
  if (patch.replace) return patch.replace;
  const next: Board = {
    ...board,
    ground: patchCells(board.ground, patch.ground),
    height: patchCells(board.height, patch.height),
    walls: patchMap(board.walls, patch.walls),
    props: patchMap(board.props, patch.props),
    lights: patchMap(board.lights, patch.lights),
    zones: patchMap(board.zones, patch.zones),
    pins: patchMap(board.pins, patch.pins),
    strokes: patchMap(board.strokes, patch.strokes),
    roster: patchMap(board.roster, patch.roster),
  };
  if (patch.meta) {
    const { backdrop, ...rest } = patch.meta;
    Object.assign(next, rest);
    if (backdrop === null) delete next.backdrop;
    else if (backdrop) next.backdrop = backdrop;
  }
  return next;
}

function invertMap<T>(map: Keyed<T>, patch: Keyed<T | null> | undefined): Keyed<T | null> | undefined {
  if (!patch) return undefined;
  const out: Keyed<T | null> = {};
  for (const key of Object.keys(patch)) out[key] = map[key] ?? null;
  return out;
}

function invertCells(
  cells: number[],
  patch: Record<number, number> | undefined,
): Record<number, number> | undefined {
  if (!patch) return undefined;
  const out: Record<number, number> = {};
  for (const key of Object.keys(patch)) {
    const i = Number(key);
    if (i >= 0 && i < cells.length) out[i] = cells[i];
  }
  return out;
}

/** The patch that undoes `patch` when applied to the result. */
export function invertPatch(board: Board, patch: BoardPatch): BoardPatch {
  if (patch.replace) return { replace: board };
  const out: BoardPatch = {};
  const ground = invertCells(board.ground, patch.ground);
  if (ground) out.ground = ground;
  const height = invertCells(board.height, patch.height);
  if (height) out.height = height;
  const walls = invertMap(board.walls, patch.walls);
  if (walls) out.walls = walls;
  const props = invertMap(board.props, patch.props);
  if (props) out.props = props;
  const lights = invertMap(board.lights, patch.lights);
  if (lights) out.lights = lights;
  const zones = invertMap(board.zones, patch.zones);
  if (zones) out.zones = zones;
  const pins = invertMap(board.pins, patch.pins);
  if (pins) out.pins = pins;
  const strokes = invertMap(board.strokes, patch.strokes);
  if (strokes) out.strokes = strokes;
  const roster = invertMap(board.roster, patch.roster);
  if (roster) out.roster = roster;
  if (patch.meta) {
    const meta: NonNullable<BoardPatch['meta']> = {};
    for (const key of Object.keys(patch.meta) as (keyof typeof patch.meta)[]) {
      if (key === 'backdrop') meta.backdrop = board.backdrop ?? null;
      else (meta as Record<string, unknown>)[key] = board[key];
    }
    out.meta = meta;
  }
  return out;
}

export function isEmptyPatch(patch: BoardPatch): boolean {
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    if (key === 'replace') return false;
    if (Object.keys(value as object).length > 0) return false;
  }
  return true;
}

/** Joins two patches; `b` wins where both change the same thing. */
export function mergePatches(a: BoardPatch, b: BoardPatch): BoardPatch {
  if (b.replace) return b;
  if (a.replace) return { replace: applyPatch(a.replace, b) };
  const out: BoardPatch = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof BoardPatch>;
  for (const key of keys) {
    (out as Record<string, unknown>)[key] = {
      ...(a[key] as object | undefined),
      ...(b[key] as object | undefined),
    };
  }
  return out;
}

/* ---------------------------------------------------------------- resizing */

/** Grows or crops the board. `dx` and `dz` shift the existing drawing. */
export function resizeBoard(board: Board, width: number, depth: number, dx = 0, dz = 0): Board {
  const size: Size = { width: clampSize(width), depth: clampSize(depth) };
  const edge = (x: number, z: number) => {
    const cx = Math.min(board.width - 1, Math.max(0, x));
    const cz = Math.min(board.depth - 1, Math.max(0, z));
    return cz * board.width + cx;
  };
  const ground: number[] = [];
  const height: number[] = [];
  for (let z = 0; z < size.depth; z++)
    for (let x = 0; x < size.width; x++) {
      const i = edge(x - dx, z - dz);
      ground.push(board.ground[i]);
      height.push(inside(board, x - dx, z - dz) ? board.height[i] : 0);
    }
  const keep = (p: Point) => p.x >= 0 && p.z >= 0 && p.x <= size.width && p.z <= size.depth;
  const shift = <T extends Point>(map: Record<string, T>): Record<string, T> => {
    const out: Record<string, T> = {};
    for (const [id, item] of Object.entries(map)) {
      const moved = { ...item, x: item.x + dx, z: item.z + dz };
      if (keep(moved)) out[id] = moved;
    }
    return out;
  };
  const walls: Board['walls'] = {};
  for (const [key, wall] of Object.entries(board.walls)) {
    const e = parseEdge(key);
    const moved = { dir: e.dir, x: e.x + dx, z: e.z + dz };
    if (edgeInside(size, moved)) walls[`${moved.dir}:${moved.x}:${moved.z}`] = wall;
  }
  const zones: Board['zones'] = {};
  for (const [id, zone] of Object.entries(board.zones)) {
    const cells = zone.cells
      .map((i) => ({ x: (i % board.width) + dx, z: Math.floor(i / board.width) + dz }))
      .filter((c) => inside(size, c.x, c.z))
      .map((c) => c.z * size.width + c.x);
    if (cells.length) zones[id] = { ...zone, cells };
  }
  const strokes: Board['strokes'] = {};
  for (const [id, stroke] of Object.entries(board.strokes)) {
    strokes[id] = { ...stroke, points: stroke.points.map((n, i) => n + (i % 2 === 0 ? dx : dz)) };
  }
  return {
    ...board,
    ...size,
    ground,
    height,
    walls,
    zones,
    strokes,
    props: shift(board.props),
    lights: shift(board.lights),
    pins: shift(board.pins),
    roster: shift(board.roster),
    starts: board.starts.map((p) => ({ x: p.x + dx, z: p.z + dz })).filter(keep),
    ...(board.backdrop
      ? { backdrop: { ...board.backdrop, x: board.backdrop.x + dx, z: board.backdrop.z + dz } }
      : {}),
  };
}

/* --------------------------------------------------------------- importing */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

function text(value: unknown, fallback = '', max = 4000): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback;
}

const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && SAFE_COLOR.test(value) ? value : fallback;
}

/**
 * Turns an imported file into a safe board, dropping anything that isn't right.
 * Throws with a readable message when it isn't a board at all.
 */
export function readBoard(input: unknown, now = Date.now()): Board {
  if (!isRecord(input)) throw new Error('This file does not hold a board.');
  if (!Array.isArray(input.ground) || !Array.isArray(input.height))
    throw new Error('This file does not hold a board.');
  if (typeof input.v === 'number' && input.v > 1)
    throw new Error('This board was made with a newer version of the app.');
  const width = num(input.width, 0);
  const depth = num(input.depth, 0);
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(depth) ||
    width < 1 ||
    depth < 1 ||
    width > MAX_BOARD ||
    depth > MAX_BOARD ||
    input.ground.length !== width * depth ||
    input.height.length !== width * depth
  )
    throw new Error('The size of this board does not match its contents.');

  const base = createBoard({ gameId: text(input.gameId, 'freeform', 80), now });
  const size: Size = { width, depth };
  const onBoard = (item: Record<string, unknown>) => ({
    x: num(item.x, width / 2, 0, width),
    z: num(item.z, depth / 2, 0, depth),
  });
  const map = <T>(
    value: unknown,
    read: (item: Record<string, unknown>, id: string) => T | null,
  ): Record<string, T> => {
    const out: Record<string, T> = {};
    if (!isRecord(value)) return out;
    for (const [id, item] of Object.entries(value).slice(0, 4000)) {
      if (!isRecord(item) || id.length > 80) continue;
      const result = read(item, id);
      if (result) out[id] = result;
    }
    return out;
  };

  const walls: Board['walls'] = {};
  if (isRecord(input.walls)) {
    for (const [key, value] of Object.entries(input.walls)) {
      if (!isEdgeKey(key) || !edgeInside(size, parseEdge(key)) || !isRecord(value)) continue;
      if (typeof value.kind !== 'string' || !(value.kind in WALLS)) continue;
      walls[key] = value as unknown as Board['walls'][string];
    }
  }
  const gridKind = isRecord(input.grid) ? input.grid.kind : 'square';
  const grid = isRecord(input.grid) ? input.grid : {};
  const ambience = isRecord(input.ambience) ? input.ambience : {};
  const board: Board = {
    ...base,
    name: text(input.name, 'Imported board', 120) || 'Imported board',
    description: text(input.description),
    tags: Array.isArray(input.tags) ? input.tags.filter((t) => typeof t === 'string').slice(0, 30) : [],
    width,
    depth,
    grid: {
      kind: gridKind === 'hex' || gridKind === 'none' ? gridKind : 'square',
      visible: grid.visible !== false,
      cellFeet: num(grid.cellFeet, 5, 1, 1000),
    },
    ground: input.ground.map((n) => Math.round(num(n, 1, 0, 255))),
    height: input.height.map((n) => Math.round(num(n, 0, MIN_STEPS, MAX_STEPS))),
    walls,
    props: map(input.props, (p, id) =>
      typeof p.kind === 'string'
        ? {
            ...(p as object),
            id,
            kind: p.kind,
            ...onBoard(p),
            rot: num(p.rot, 0),
            scale: num(p.scale, 1, 0.1, 6),
            seed: Math.round(num(p.seed, 1)),
          }
        : null,
    ),
    lights: map(input.lights, (l, id) => ({
      id,
      ...onBoard(l),
      color: color(l.color, '#ffb866'),
      bright: num(l.bright, 3, 0, 40),
      dim: num(l.dim, 6, 0, 60),
      y: num(l.y, 1, 0, 20),
      flicker: l.flicker === true,
      on: l.on !== false,
    })),
    zones: map(input.zones, (zone, id) =>
      Array.isArray(zone.cells)
        ? {
            ...(zone as object),
            id,
            name: text(zone.name, 'Area', 120),
            color: color(zone.color, '#7dd3fc'),
            cells: zone.cells.filter(
              (c): c is number => Number.isInteger(c) && (c as number) >= 0 && (c as number) < width * depth,
            ),
          }
        : null,
    ),
    pins: map(input.pins, (pin, id) => ({
      ...(pin as object),
      id,
      ...onBoard(pin),
      icon: text(pin.icon, 'pin', 40),
      color: color(pin.color, '#fbbf24'),
      title: text(pin.title, 'Note', 200),
    })),
    strokes: map(input.strokes, (s, id) =>
      Array.isArray(s.points)
        ? {
            id,
            color: color(s.color, '#fbbf24'),
            width: num(s.width, 0.08, 0.02, 2),
            points: s.points.filter((n): n is number => Number.isFinite(n)).slice(0, 4000),
            by: text(s.by, 'gm', 80),
            hidden: s.hidden === true,
          }
        : null,
    ),
    roster: map(input.roster, (r, id) =>
      typeof r.entityId === 'string'
        ? {
            ...(r as object),
            id,
            entityId: r.entityId,
            ...onBoard(r),
            facing: num(r.facing, 0),
            side: r.side === 'ally' || r.side === 'neutral' || r.side === 'party' ? r.side : 'foe',
          }
        : null,
    ),
    starts: Array.isArray(input.starts)
      ? input.starts.filter(isRecord).map(onBoard).slice(0, 40)
      : [],
    ambience: { ...base.ambience, ...(ambience as Partial<Ambience>) },
  };
  if (isRecord(input.origin) && typeof input.origin.presetId === 'string')
    board.origin = { presetId: input.origin.presetId, seed: num(input.origin.seed, 0) };
  return board;
}

/* ------------------------------------------------------------------ search */

/** Middle of the ground that isn't empty, where the camera starts. */
export function centreOf(board: Board): Point {
  let sx = 0;
  let sz = 0;
  let n = 0;
  for (let i = 0; i < board.ground.length; i++) {
    if (board.ground[i] === 0) continue;
    sx += (i % board.width) + 0.5;
    sz += Math.floor(i / board.width) + 0.5;
    n++;
  }
  return n ? { x: sx / n, z: sz / n } : { x: board.width / 2, z: board.depth / 2 };
}
