/**
 * Roads, rivers, ravines and ridges drawn along a smooth line, and shapes other than rectangles.
 * Like the rest of the drawing tools, everything here returns a `BoardPatch` and leaves the board alone.
 */

import { seeded } from '@/core/random';
import { groundAt, stepsAt } from './board';
import { makeProp, paint, propFits } from './edit';
import { cellIndex, edgeBetween, edgeInside, edgeKey, edgesOfCell, inside, lineCells, parseEdge, rectCells, round2, type Rect } from './grid';
import { fbm2, noise2 } from './rng';
import { terrainByCode, terrainCode, VOID, type TerrainId } from './terrain';
import { MAX_STEPS, MIN_STEPS, type Board, type BoardPatch, type EdgeKey, type Point, type Prop, type Wall, type WallKind } from './types';

/* ------------------------------------------------------------------- kinds */

export type PathGroup = 'way' | 'water' | 'land';

export interface PathKind {
  id: string;
  name: string;
  group: PathGroup;
  /** Ground along the line. Left out: the ground stays and only its height changes. */
  ground?: TerrainId;
  /** Ground on both sides, for river banks and verges. */
  bank?: { ground: TerrainId; width: number };
  /** Steps up or down in the middle of the line. */
  steps?: number;
  /** Cells, when it is chosen. */
  width: number;
  /** What stands on both sides, when it is chosen. */
  side?: PathSide;
  /** What its walls are made of. */
  wall?: WallKind;
}

const KINDS = [
  { id: 'trail', name: 'Dirt path', group: 'way', ground: 'dirt', width: 1 },
  { id: 'gravel', name: 'Gravel path', group: 'way', ground: 'gravel', width: 2 },
  { id: 'old-road', name: 'Old road', group: 'way', ground: 'old-road', width: 3 },
  { id: 'street', name: 'Paved street', group: 'way', ground: 'flagstone', width: 3 },
  { id: 'boards', name: 'Boardwalk', group: 'way', ground: 'planks', width: 2 },
  { id: 'carpet', name: 'Red carpet', group: 'way', ground: 'carpet', width: 2 },
  { id: 'corridor', name: 'Corridor', group: 'way', ground: 'flagstone', width: 2, side: 'wall' },
  { id: 'tunnel', name: 'Cave tunnel', group: 'way', ground: 'cave', width: 3, side: 'wall', wall: 'cave' },
  { id: 'stream', name: 'Stream', group: 'water', ground: 'shallows', width: 2 },
  { id: 'river', name: 'River', group: 'water', ground: 'deep-water', bank: { ground: 'shallows', width: 1 }, width: 5 },
  { id: 'bog', name: 'Bog', group: 'water', ground: 'swamp', bank: { ground: 'mud', width: 1 }, width: 5 },
  { id: 'frozen', name: 'Frozen river', group: 'water', ground: 'ice', width: 4 },
  { id: 'lava', name: 'Lava flow', group: 'water', ground: 'lava', bank: { ground: 'scorched', width: 1 }, width: 4 },
  { id: 'acid', name: 'Acid stream', group: 'water', ground: 'acid', width: 2 },
  { id: 'trench', name: 'Trench', group: 'land', ground: 'dirt', steps: -2, width: 2 },
  { id: 'ravine', name: 'Ravine', group: 'land', ground: 'rock', steps: -6, width: 4 },
  { id: 'dyke', name: 'Dyke', group: 'land', steps: 2, width: 3 },
  { id: 'ridge', name: 'Rocky ridge', group: 'land', ground: 'rock', steps: 5, width: 5 },
  { id: 'chasm', name: 'Bottomless gap', group: 'land', ground: 'void', width: 3 },
] as const satisfies readonly PathKind[];

export type PathKindId = (typeof KINDS)[number]['id'];
export const PATH_KINDS: readonly (PathKind & { id: PathKindId })[] = KINDS;
export const pathKind = (id: PathKindId): PathKind => PATH_KINDS.find((one) => one.id === id) ?? PATH_KINDS[0];

export type PathSide = 'none' | 'trees' | 'bushes' | 'stones' | 'lamps' | 'fence' | 'hedge' | 'wall';
export const PATH_SIDES: readonly { id: PathSide; name: string }[] = [
  { id: 'none', name: 'Nothing' },
  { id: 'trees', name: 'Trees' },
  { id: 'bushes', name: 'Bushes' },
  { id: 'stones', name: 'Rocks' },
  { id: 'lamps', name: 'Lamp posts' },
  { id: 'fence', name: 'Fence' },
  { id: 'hedge', name: 'Hedge' },
  { id: 'wall', name: 'Walls' },
];
const SIDE_WALLS: Partial<Record<PathSide, WallKind>> = { fence: 'fence', hedge: 'hedge', wall: 'stone' };

export interface PathOptions {
  kind: PathKindId;
  /** Cells across, without the banks. */
  width: number;
  /** 0 goes straight from point to point, 1 winds a lot. */
  winding: number;
  /** The last point joins the first. */
  closed?: boolean;
  /** Ways lie even and climb slowly instead of following every bump. */
  even?: boolean;
  /** Ways get a bridge where they cross water or a gap. */
  bridge?: boolean;
  side: PathSide;
  seed: number;
}

/* -------------------------------------------------------------------- line */

/** Distance between two points of a finished line. */
const GRAIN = 0.25;

/** A smooth line through all points, in short even steps. */
export function smoothLine(points: readonly Point[], { winding = 0, closed = false, seed = 1 }: { winding?: number; closed?: boolean; seed?: number } = {}): Point[] {
  const corners = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) > 0.05);
  if (corners.length < 2) return corners.map((p) => ({ x: p.x, z: p.z }));
  const n = corners.length;
  const ring = closed && n > 2;
  const at = (i: number) => (ring ? corners[((i % n) + n) % n] : corners[Math.min(n - 1, Math.max(0, i))]);
  const fine: Point[] = [];
  for (let i = 0; i < (ring ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.z - b.z) / (GRAIN / 2)));
    const curve = (p: number, q: number, r: number, s: number, t: number) => 0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t);
    for (let s = 0; s < steps; s++) fine.push({ x: curve(a.x, b.x, c.x, d.x, s / steps), z: curve(a.z, b.z, c.z, d.z, s / steps) });
  }
  fine.push({ x: at(ring ? 0 : n - 1).x, z: at(ring ? 0 : n - 1).z });
  const even = resample(fine);
  if (winding <= 0) return even;
  // It swings to both sides, and comes back to where it was asked to begin and end.
  const length = (even.length - 1) * GRAIN;
  return even.map((p, i) => {
    const before = even[Math.max(0, i - 2)];
    const after = even[Math.min(even.length - 1, i + 2)];
    const far = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    const along = i * GRAIN;
    const ends = Math.min(1, along / 3, (length - along) / 3);
    const swing = ((noise2(along * 0.17, seed % 997, 3) - 0.5) * 5 + (noise2(along * 0.45, seed % 991, 4) - 0.5) * 1.8) * winding * ends;
    return { x: p.x - ((after.z - before.z) / far) * swing, z: p.z + ((after.x - before.x) / far) * swing };
  });
}

function resample(line: readonly Point[]): Point[] {
  const out = [line[0]];
  let left = GRAIN;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1];
    const b = line[i];
    let far = Math.hypot(b.x - a.x, b.z - a.z);
    while (far >= left) {
      a = { x: a.x + ((b.x - a.x) * left) / far, z: a.z + ((b.z - a.z) * left) / far };
      out.push(a);
      far = Math.hypot(b.x - a.x, b.z - a.z);
      left = GRAIN;
    }
    left -= far;
  }
  const last = line[line.length - 1];
  if (Math.hypot(out[out.length - 1].x - last.x, out[out.length - 1].z - last.z) > GRAIN / 3) out.push(last);
  return out;
}

export interface BandCell extends Point {
  /** From the middle of the line to the middle of the cell. */
  far: number;
  /** Nearest point of the line. */
  near: number;
}

/** Cells whose middle lies on a line of this width. A line one cell wide has no gaps. */
export function bandCells(board: Board, line: readonly Point[], width: number): BandCell[] {
  const found = new Map<number, BandCell>();
  const reach = width / 2;
  const add = (x: number, z: number, far: number, near: number) => {
    if (!inside(board, x, z)) return;
    const i = cellIndex(board, x, z);
    const known = found.get(i);
    if (!known || far < known.far) found.set(i, { x, z, far, near });
  };
  line.forEach((p, i) => {
    for (let z = Math.floor(p.z - reach); z <= Math.floor(p.z + reach); z++)
      for (let x = Math.floor(p.x - reach); x <= Math.floor(p.x + reach); x++) {
        const far = Math.hypot(x + 0.5 - p.x, z + 0.5 - p.z);
        if (far <= reach) add(x, z, far, i);
      }
    // The cells under the line itself always belong to it.
    const own = { x: Math.floor(p.x), z: Math.floor(p.z) };
    if (width < 2) {
      const next = line[Math.min(line.length - 1, i + 1)];
      for (const c of lineCells(own, { x: Math.floor(next.x), z: Math.floor(next.z) })) add(c.x, c.z, Math.hypot(c.x + 0.5 - p.x, c.z + 0.5 - p.z), i);
    } else add(own.x, own.z, Math.hypot(own.x + 0.5 - p.x, own.z + 0.5 - p.z), i);
  });
  return [...found.values()];
}

/* -------------------------------------------------------------------- path */

const isWater = (board: Board, x: number, z: number) => {
  const terrain = terrainByCode(groundAt(board, x, z));
  return terrain.liquid !== undefined || (terrain.id === 'void' && !isDugOut(board));
};

const dugOut = new WeakMap<readonly number[], boolean>();
/** Under the ground, nothing is solid rock that waits to be dug, and not a gap to fall into. */
function isDugOut(board: Board): boolean {
  if (board.ambience.time !== 'underground') return false;
  let known = dugOut.get(board.ground);
  if (known === undefined) dugOut.set(board.ground, (known = board.ground.filter((code) => code === VOID).length > board.ground.length * 0.15));
  return known;
}

/** The cells a path will change, for a preview. */
export function pathArea(board: Board, points: readonly Point[], options: PathOptions): Point[] {
  const { bank } = pathKind(options.kind);
  return bandCells(board, smoothLine(points, options), options.width + (bank?.width ?? 0) * 2);
}

/** Draws a road, a river or a ravine through the points. */
export function drawPath(board: Board, points: readonly Point[], options: PathOptions): BoardPatch {
  const kind = pathKind(options.kind);
  const line = smoothLine(points, options);
  if (line.length < 2) return {};
  const band = bandCells(board, line, options.width);
  const inBand = new Set(band.map((c) => cellIndex(board, c.x, c.z)));
  const way = kind.group === 'way';
  const patch: BoardPatch = { ground: {}, height: {}, walls: {}, props: {} };

  // Bridges come first: under them the water stays water.
  const spans = way && options.bridge ? spansOf(board, line, options.width) : [];
  const over = new Set<number>();
  for (const span of spans) {
    for (const c of band) if (c.near >= span.from && c.near <= span.to && isWater(board, c.x, c.z)) over.add(cellIndex(board, c.x, c.z));
    if (span.props.length) for (const prop of span.props) patch.props![prop.id] = prop;
  }
  const dry = band.filter((c) => !over.has(cellIndex(board, c.x, c.z)));
  if (kind.ground) Object.assign(patch.ground!, paint(board, dry, terrainCode(kind.ground)).ground);
  if (kind.bank) {
    const { ground, width } = kind.bank;
    const banks = bandCells(board, line, options.width + width * 2).filter((c) => !inBand.has(cellIndex(board, c.x, c.z)) && groundAt(board, c.x, c.z) !== VOID && !isWater(board, c.x, c.z));
    Object.assign(patch.ground!, paint(board, banks, terrainCode(ground)).ground);
  }
  if (kind.steps) Object.assign(patch.height!, carve(board, band, options.width, kind.steps));
  else if (kind.group === 'water') Object.assign(patch.height!, bed(board, line, band));
  else if (way && options.even) Object.assign(patch.height!, flatten(board, line, dry));

  const after: Board = { ...board, ground: mix(board.ground, patch.ground), props: { ...board.props, ...(patch.props as Board['props']) } };
  // Nothing stays standing in the middle of the road, and no wall runs across it.
  for (const [id, prop] of Object.entries(board.props)) if (inBand.has(cellIndex(board, Math.floor(prop.x), Math.floor(prop.z)))) patch.props![id] = null;
  for (const c of band)
    for (const key of edgesOfCell(c.x, c.z)) {
      const wall = board.walls[key];
      if (!wall || wall.opening) continue;
      const e = parseEdge(key);
      const other = e.dir === 'h' ? { x: e.x, z: e.z - 1 } : { x: e.x - 1, z: e.z };
      if (inBand.has(cellIndex(board, e.x, e.z)) && inside(board, other.x, other.z) && inBand.has(cellIndex(board, other.x, other.z))) patch.walls![key] = null;
    }

  const fence = options.side === 'wall' && kind.wall ? kind.wall : SIDE_WALLS[options.side];
  if (fence) Object.assign(patch.walls!, edging(board, line, band, inBand, fence, options.closed === true, over));
  else if (options.side !== 'none') for (const prop of lining(after, line, options, (kind.bank?.width ?? 0) + options.width / 2)) patch.props![prop.id] = prop;
  return patch;
}

function mix(cells: readonly number[], patch: Record<number, number> | undefined): number[] {
  const out = cells.slice();
  for (const [i, value] of Object.entries(patch ?? {})) out[Number(i)] = value;
  return out;
}

const hold = (steps: number) => Math.min(MAX_STEPS, Math.max(MIN_STEPS, Math.round(steps)));

/** Digs along the line, or heaps up: full in the middle, one step at a time towards the rim where there is room. */
function carve(board: Board, band: readonly BandCell[], width: number, steps: number): Record<number, number> {
  const out: Record<number, number> = {};
  const most = Math.abs(steps);
  for (const c of band) {
    const rim = width / 2 - c.far;
    // Ravines have steep sides, dykes a flat top.
    const amount = Math.min(most, Math.max(1, Math.ceil(rim * (most > 4 ? 3.2 : 2))));
    out[cellIndex(board, c.x, c.z)] = hold(stepsAt(board, c.x, c.z) + Math.sign(steps) * amount);
  }
  return out;
}

/** Heights along the line, smoothed, so that it climbs one step at a time. */
function profile(board: Board, line: readonly Point[]): number[] {
  const own = line.map((p) => stepsAt(board, Math.floor(p.x), Math.floor(p.z)));
  const reach = 8;
  return own.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - reach); j <= Math.min(own.length - 1, i + reach); j++) {
      sum += own[j];
      n++;
    }
    return Math.round(sum / n);
  });
}

function flatten(board: Board, line: readonly Point[], band: readonly BandCell[]): Record<number, number> {
  const level = profile(board, line);
  const out: Record<number, number> = {};
  for (const c of band) {
    const i = cellIndex(board, c.x, c.z);
    if (level[c.near] !== board.height[i]) out[i] = hold(level[c.near]);
  }
  return out;
}

/** Water lies level from bank to bank and only ever flows down, towards the lower end. */
function bed(board: Board, line: readonly Point[], band: readonly BandCell[]): Record<number, number> {
  const least = line.map(() => Infinity);
  for (const c of band) least[c.near] = Math.min(least[c.near], stepsAt(board, c.x, c.z));
  const ends = [stepsAt(board, Math.floor(line[0].x), Math.floor(line[0].z)), stepsAt(board, Math.floor(line[line.length - 1].x), Math.floor(line[line.length - 1].z))];
  const back = ends[0] < ends[1];
  let level = Infinity;
  for (let k = 0; k < line.length; k++) {
    const i = back ? line.length - 1 - k : k;
    level = Math.min(level, least[i]);
    least[i] = level;
  }
  const out: Record<number, number> = {};
  for (const c of band) {
    const i = cellIndex(board, c.x, c.z);
    if (least[c.near] !== board.height[i] && least[c.near] !== Infinity) out[i] = hold(least[c.near]);
  }
  return out;
}

/* ----------------------------------------------------------------- bridges */

interface Span {
  from: number;
  to: number;
  props: Prop[];
}

/** The longest gap one bridge reaches over. Longer ones are filled up instead. */
const LONGEST = 9;

function spansOf(board: Board, line: readonly Point[], width: number): Span[] {
  const spans: Span[] = [];
  const wet = line.map((p) => inside(board, Math.floor(p.x), Math.floor(p.z)) && isWater(board, Math.floor(p.x), Math.floor(p.z)));
  for (let i = 0; i < line.length; i++) {
    if (!wet[i]) continue;
    let to = i;
    while (to + 1 < line.length && wet[to + 1]) to++;
    const from = i;
    i = to;
    // A bridge needs both banks.
    if (from === 0 || to === line.length - 1) continue;
    const [a, b] = [line[from], line[to]];
    const far = Math.hypot(b.x - a.x, b.z - a.z);
    if (far > LONGEST) continue;
    const scale = Math.max(0.8, round2((far + 1.3) / 3));
    const rot = round2(Math.atan2(b.x - a.x, b.z - a.z));
    const kind = width >= 3 ? 'stone-bridge' : 'bridge';
    const across = 1.3 * scale;
    const lanes = Math.max(1, Math.round(width / across));
    const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const props = Array.from({ length: lanes }, (_, lane) => {
      const off = (lane - (lanes - 1) / 2) * across;
      return makeProp(kind, { x: round2(middle.x + Math.cos(rot) * off), z: round2(middle.z - Math.sin(rot) * off) }, { rot, scale });
    });
    spans.push({ from, to, props });
  }
  return spans;
}

/* ------------------------------------------------------------------- sides */

/** A fence or a wall along both sides. The ends of the path stay open. */
function edging(board: Board, line: readonly Point[], band: readonly BandCell[], inBand: ReadonlySet<number>, kind: WallKind, closed: boolean, over: ReadonlySet<number>): Record<EdgeKey, Wall> {
  const out: Record<EdgeKey, Wall> = {};
  const last = line.length - 1;
  const solid = isDugOut(board);
  for (const c of band) {
    if (over.has(cellIndex(board, c.x, c.z))) continue;
    for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const [x, z] = [c.x + dx, c.z + dz];
      if (inBand.has(cellIndex(board, x, z)) && inside(board, x, z)) continue;
      // Underground a passage opens into the rooms it meets, and ends in rock.
      if (solid && inside(board, x, z) && groundAt(board, x, z) !== VOID) continue;
      if (!solid && !inside(board, x, z)) continue;
      if (!closed && !solid) {
        const end = c.near <= 1 ? 0 : c.near >= last - 1 ? last : -1;
        if (end >= 0) {
          const back = line[end === 0 ? Math.min(last, 4) : Math.max(0, last - 4)];
          const out2 = { x: line[end].x - back.x, z: line[end].z - back.z };
          if (dx * out2.x + dz * out2.z > 0.3 * Math.hypot(out2.x, out2.z)) continue;
        }
      }
      const key = edgeBetween(c.x, c.z, x, z);
      // Walls that are there already stay.
      if (key && edgeInside(board, parseEdge(key)) && !board.walls[key]) out[key] = { kind };
    }
  }
  return out;
}

const LININGS: Partial<Record<PathSide, { kinds: readonly string[]; gap: number; out: number; loose: number }>> = {
  trees: { kinds: ['oak', 'birch'], gap: 2.2, out: 0.9, loose: 0.5 },
  bushes: { kinds: ['bush', 'berry-bush', 'bush'], gap: 1.2, out: 0.6, loose: 0.35 },
  stones: { kinds: ['rock', 'rock', 'boulder'], gap: 1.5, out: 0.6, loose: 0.5 },
  lamps: { kinds: ['lamp-post'], gap: 5, out: 0.45, loose: 0 },
};
const TREES: Partial<Record<TerrainId, readonly string[]>> = { snow: ['snow-pine'], ice: ['snow-pine'], sand: ['palm'], leaves: ['autumn-tree'], swamp: ['willow'], mud: ['willow'], ash: ['dead-tree'], blight: ['dead-tree'], scorched: ['dead-tree'], crystal: ['crystal-tree'], fungus: ['giant-mushroom'], forest: ['pine', 'oak'], jungle: ['palm', 'oak'] };

function lining(board: Board, line: readonly Point[], options: PathOptions, half: number): Prop[] {
  const spec = LININGS[options.side];
  if (!spec) return [];
  const rng = seeded(options.seed);
  const made: Prop[] = [];
  const step = Math.round(spec.gap / GRAIN);
  let turn = 0;
  for (let i = Math.floor(step / 2); i < line.length; i += options.side === 'lamps' ? step : Math.floor(step / 2)) {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const far = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const side = turn++ % 2 ? 1 : -1;
    const away = half + spec.out + rng() * spec.loose;
    const at = { x: line[i].x - ((b.z - a.z) / far) * away * side, z: line[i].z + ((b.x - a.x) / far) * away * side };
    const cell = { x: Math.floor(at.x), z: Math.floor(at.z) };
    if (!inside(board, cell.x, cell.z) || isWater(board, cell.x, cell.z)) continue;
    // Where the line bends back on itself, the other side may be the path again.
    if (line.some((p) => Math.hypot(p.x - at.x, p.z - at.z) < half + spec.out * 0.7)) continue;
    const terrain = terrainByCode(groundAt(board, cell.x, cell.z));
    const kinds = (options.side === 'trees' && TREES[terrain.id as TerrainId]) || spec.kinds;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const scale = options.side === 'lamps' ? 1 : round2(0.8 + rng() * 0.4);
    if (!propFits(board, kind, at, scale, made)) continue;
    const rot = options.side === 'lamps' ? Math.atan2(line[i].x - at.x, line[i].z - at.z) : rng() * Math.PI * 2;
    made.push(makeProp(kind, { x: round2(at.x), z: round2(at.z) }, { rot: round2(rot), scale, seed: Math.floor(rng() * 1e6) }));
  }
  return made;
}

/* ------------------------------------------------------------------ shapes */

export type Shape = 'box' | 'round' | 'cave' | 'cross';

/** Cells of a shape that fills a rectangle. */
export function shapeCells(board: Board, rect: Rect, shape: Shape, seed = 1): Point[] {
  const cells = rectCells(board, rect);
  if (shape === 'box' || rect.width < 3 || rect.depth < 3) return cells;
  const [cx, cz] = [rect.x + rect.width / 2, rect.z + rect.depth / 2];
  if (shape === 'cross') {
    const [w, d] = [Math.max(1, rect.width / 6), Math.max(1, rect.depth / 6)];
    return cells.filter((c) => Math.abs(c.x + 0.5 - cx) <= w || Math.abs(c.z + 0.5 - cz) <= d);
  }
  const inShape = cells.filter((c) => {
    const [dx, dz] = [(c.x + 0.5 - cx) / (rect.width / 2), (c.z + 0.5 - cz) / (rect.depth / 2)];
    const r = Math.hypot(dx, dz);
    if (shape === 'round') return r <= 1.02;
    const a = Math.atan2(dz, dx);
    // The rim of a cave wanders, and touches the rectangle where it reaches furthest.
    return r <= 0.62 + 0.62 * fbm2(Math.cos(a) * 1.5 + 9, Math.sin(a) * 1.5 + 9, seed % 9973, 3);
  });
  return shape === 'cave' ? connected(board, inShape) : inShape;
}

/** The largest group of cells that hang together. */
function connected(board: Board, cells: readonly Point[]): Point[] {
  const left = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  let best: Point[] = [];
  for (const first of cells) {
    if (!left.delete(cellIndex(board, first.x, first.z))) continue;
    const group = [first];
    for (const c of group)
      for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const next = { x: c.x + dx, z: c.z + dz };
        if (inside(board, next.x, next.z) && left.delete(cellIndex(board, next.x, next.z))) group.push(next);
      }
    if (group.length > best.length) best = group;
  }
  return best;
}

/** A room of any shape: floor inside, walls on every side that borders on something else. */
export function drawShapedRoom(board: Board, cells: readonly Point[], options: { floor: number; wall: WallKind | null }): BoardPatch {
  const patch = paint(board, cells, options.floor);
  const own = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  const walls: Record<EdgeKey, Wall | null> = {};
  for (const c of cells) {
    const around = [[c.x, c.z - 1], [c.x + 1, c.z], [c.x, c.z + 1], [c.x - 1, c.z]] as const;
    edgesOfCell(c.x, c.z).forEach((key, side) => {
      const [x, z] = around[side];
      const old = board.walls[key];
      if (inside(board, x, z) && own.has(cellIndex(board, x, z))) {
        if (old) walls[key] = null;
      } else if (options.wall && edgeInside(board, parseEdge(key)) && !old?.opening) walls[key] = { kind: options.wall };
    });
  }
  return { ...patch, walls };
}

/** A hill, or with fewer than no steps a hollow, that fills a shape in terraces a figure can walk up. */
export function drawMound(board: Board, cells: readonly Point[], steps: number): BoardPatch {
  const own = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  // How many cells it is to the rim.
  const depth = new Map<number, number>();
  let edge = cells.filter((c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => inside(board, c.x + dx, c.z + dz) && !own.has(cellIndex(board, c.x + dx, c.z + dz))));
  for (const c of edge) depth.set(cellIndex(board, c.x, c.z), 1);
  while (edge.length) {
    const next: Point[] = [];
    for (const c of edge) {
      const d = depth.get(cellIndex(board, c.x, c.z))!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = { x: c.x + dx, z: c.z + dz };
        if (!inside(board, p.x, p.z)) continue;
        const i = cellIndex(board, p.x, p.z);
        if (!own.has(i) || depth.has(i)) continue;
        depth.set(i, d + 1);
        next.push(p);
      }
    }
    edge = next;
  }
  const deepest = Math.max(1, ...depth.values());
  const most = Math.abs(steps);
  const height: Record<number, number> = {};
  for (const i of own) {
    const d = depth.get(i) ?? deepest;
    // Small hills are steep, large ones have wide terraces.
    const amount = Math.max(1, Math.round(Math.min(d, (d / deepest) * most)));
    const next = hold(board.height[i] + Math.sign(steps) * Math.min(most, amount));
    if (next !== board.height[i]) height[i] = next;
  }
  return { height };
}

/** Cuts the board to a shape: everything outside becomes nothing. */
export function cutOut(board: Board, cells: readonly Point[]): BoardPatch {
  const own = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
  const patch: BoardPatch = { ground: {}, height: {}, walls: {}, props: {}, lights: {}, roster: {}, pins: {} };
  for (let i = 0; i < board.ground.length; i++) {
    if (own.has(i)) continue;
    if (board.ground[i] !== VOID) patch.ground![i] = VOID;
    if (board.height[i]) patch.height![i] = 0;
  }
  const out = (p: Point) => !own.has(cellIndex(board, Math.min(board.width - 1, Math.floor(p.x)), Math.min(board.depth - 1, Math.floor(p.z))));
  for (const part of ['props', 'lights', 'roster', 'pins'] as const) for (const [id, thing] of Object.entries(board[part])) if (out(thing)) (patch[part] as Record<string, null>)[id] = null;
  for (const key of Object.keys(board.walls)) {
    const e = parseEdge(key);
    const [a, b] = e.dir === 'h' ? [{ x: e.x, z: e.z - 1 }, { x: e.x, z: e.z }] : [{ x: e.x - 1, z: e.z }, { x: e.x, z: e.z }];
    const has = (p: Point) => inside(board, p.x, p.z) && own.has(cellIndex(board, p.x, p.z));
    if (!has(a) && !has(b)) patch.walls![key] = null;
  }
  const starts = board.starts.filter((p) => !out(p));
  if (starts.length !== board.starts.length) patch.meta = { starts };
  return patch;
}

/* ------------------------------------------------------------ walls by hand */

/** The corners a freely drawn wall goes through, one step along the grid at a time. */
export function cornerTrail(points: readonly Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const to = { x: Math.round(p.x), z: Math.round(p.z) };
    let at = out[out.length - 1];
    if (!at) {
      out.push(to);
      continue;
    }
    while (at.x !== to.x || at.z !== to.z) {
      const [dx, dz] = [to.x - at.x, to.z - at.z];
      at = Math.abs(dx) >= Math.abs(dz) ? { x: at.x + Math.sign(dx), z: at.z } : { x: at.x, z: at.z + Math.sign(dz) };
      // Going back takes the last piece away again.
      const before = out[out.length - 2];
      if (before && before.x === at.x && before.z === at.z) out.pop();
      else out.push(at);
    }
  }
  return out;
}

export function trailEdges(corners: readonly Point[]): EdgeKey[] {
  const out = new Set<EdgeKey>();
  for (let i = 1; i < corners.length; i++) {
    const [a, b] = [corners[i - 1], corners[i]];
    out.add(a.z === b.z ? edgeKey('h', Math.min(a.x, b.x), a.z) : edgeKey('v', a.x, Math.min(a.z, b.z)));
  }
  return [...out];
}
