/** Where a figure can go, by which way, and what it costs. */

import { OPENINGS, propDefOr, WALLS } from './catalog';
import { cellIndex, footprint, gridDistance, hexAt, hexCentre, hexNeighbours, inside, parseEdge, round2 } from './grid';
import { decksOf, propCovers, propReach, surfaceY } from './props';
import { terrainByCode, VOID } from './terrain';
import {
  STEP,
  type AreaEffect,
  type Board,
  type GridKind,
  type MoveMode,
  type Point,
  type Scene,
  type TableRules,
  type Token,
  type Wall,
} from './types';
import { areaContains } from './areas';

/* -------------------------------------------------------------- obstacles */

const FREE = 0;
const LOW = 1;
const SHUT = 2;

export interface MoveGrid {
  width: number;
  depth: number;
  /** For each edge: 0 free, 1 low fence, 2 shut. */
  h: Uint8Array;
  v: Uint8Array;
  /** Height of the wall on each edge, for flyers. */
  hTop: Float32Array;
  vTop: Float32Array;
  /** Something solid stands here. */
  solid: Uint8Array;
  /** 1 normal, 2 difficult. */
  rough: Uint8Array;
  terrain: Uint8Array;
  /** Height figures stand at, in units. */
  floor: Float32Array;
  /** A stair, ladder or bridge makes the way up easy. */
  easy: Uint8Array;
}

/** Whether walkers can pass this wall as it is now. */
export function wallStops(wall: Wall): 0 | 1 | 2 {
  if (wall.opening && !wall.secret) {
    const opening = OPENINGS[wall.opening];
    if (!opening.passable) return SHUT;
    if (!opening.moves) return FREE;
    if (wall.opening === 'curtain') return FREE;
    return wall.state === 'open' || wall.state === 'broken' ? FREE : SHUT;
  }
  return WALLS[wall.kind].low ? LOW : SHUT;
}

const grids = new WeakMap<Board, MoveGrid>();

export function moveGridOf(board: Board): MoveGrid {
  let grid = grids.get(board);
  if (!grid) {
    grid = buildMoveGrid(board);
    grids.set(board, grid);
  }
  return grid;
}

function buildMoveGrid(board: Board): MoveGrid {
  const { width, depth } = board;
  const cells = width * depth;
  const grid: MoveGrid = {
    width,
    depth,
    h: new Uint8Array(width * (depth + 1)),
    v: new Uint8Array((width + 1) * depth),
    hTop: new Float32Array(width * (depth + 1)),
    vTop: new Float32Array((width + 1) * depth),
    solid: new Uint8Array(cells),
    rough: new Uint8Array(cells),
    terrain: new Uint8Array(cells),
    floor: new Float32Array(cells),
    easy: new Uint8Array(cells),
  };
  for (let i = 0; i < cells; i++) {
    const terrain = terrainByCode(board.ground[i]);
    grid.terrain[i] = board.ground[i];
    grid.rough[i] = terrain.move === 'difficult' ? 1 : 0;
    grid.floor[i] = board.height[i] * STEP;
    if (terrain.move === 'blocked') grid.solid[i] = 1;
  }
  for (const [key, wall] of Object.entries(board.walls)) {
    const edge = parseEdge(key);
    const stop = wallStops(wall);
    const top = WALLS[wall.kind].height;
    if (edge.dir === 'h') {
      grid.h[edge.z * width + edge.x] = stop;
      grid.hTop[edge.z * width + edge.x] = top;
    } else {
      grid.v[edge.z * (width + 1) + edge.x] = stop;
      grid.vTop[edge.z * (width + 1) + edge.x] = top;
    }
  }
  for (const zone of Object.values(board.zones)) {
    if (zone.effect?.difficult) for (const i of zone.cells) if (i < cells) grid.rough[i] = 1;
  }
  for (const deck of decksOf(board)) {
    eachCellNear(board, deck.prop, propReach(deck.prop, deck.def) + 1, (x, z, i) => {
      if (!propCovers(deck.prop, deck.def, { x: x + 0.5, z: z + 0.5 }, 0.05)) return;
      // A bridge carries walkers over water and gaps.
      if (deck.def.span) {
        grid.solid[i] = 0;
        grid.rough[i] = 0;
        grid.terrain[i] = 255;
        grid.floor[i] = Math.max(grid.floor[i], deck.top);
      }
      grid.easy[i] = 1;
    });
  }
  for (const prop of Object.values(board.props)) {
    const def = propDefOr(prop.kind);
    if (prop.kind === 'ladder') {
      eachCellNear(board, prop, 1, (x, z, i) => {
        if (Math.hypot(x + 0.5 - prop.x, z + 0.5 - prop.z) < 0.9) grid.easy[i] = 1;
      });
    }
    if (def.onWall || (!def.solid && !def.rough)) continue;
    // An open cage, or a statue tucked into a corner, leaves room to stand.
    if (prop.state === 'open' && def.id === 'cage') continue;
    eachCellNear(board, prop, propReach(prop, def) + 1, (x, z, i) => {
      const centre = { x: x + 0.5, z: z + 0.5 };
      const own = Math.floor(prop.x) === x && Math.floor(prop.z) === z;
      const covered = propCovers(prop, def, centre, own ? 0.12 : 0.02);
      if (!covered) return;
      if (def.solid) grid.solid[i] = 1;
      else grid.rough[i] = 1;
    });
  }
  return grid;
}

function eachCellNear(board: Board, at: Point, reach: number, visit: (x: number, z: number, i: number) => void) {
  const r = Math.ceil(reach);
  const cx = Math.floor(at.x);
  const cz = Math.floor(at.z);
  for (let z = cz - r; z <= cz + r; z++)
    for (let x = cx - r; x <= cx + r; x++) if (inside(board, x, z)) visit(x, z, cellIndex(board, x, z));
}

/* -------------------------------------------------------------- searching */

export interface MoveOptions {
  mode: MoveMode;
  /** How far it may go, in feet. Infinity for no limit. */
  budget: number;
  diagonals: TableRules['diagonals'];
  /** Ignores figures and other obstacles that can be moved past in the story. */
  ghost?: boolean;
  /** Has its own climbing or swimming speed, so that ground costs nothing extra. */
  climbs?: boolean;
  swims?: boolean;
}

export interface ReachNode {
  /** Where the middle of the figure ends up. */
  x: number;
  z: number;
  /** Feet of movement used to get here. */
  cost: number;
  /** Index of the node it comes from, or -1. */
  from: number;
  /** Something stands here, so the figure can pass but not stop. */
  pass: boolean;
}

export interface Reach {
  nodes: Map<number, ReachNode>;
  /** Node nearest to a point, if the figure can stop there. */
  at(p: Point): ReachNode | undefined;
  /** The way from the start to a node, both included. */
  path(node: ReachNode): Point[];
}

/** A small binary heap of [cost, state]. */
class Queue {
  private costs: number[] = [];
  private items: number[] = [];

  get size() {
    return this.items.length;
  }

  push(cost: number, item: number) {
    let i = this.items.length;
    this.costs.push(cost);
    this.items.push(item);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.costs[parent] <= cost) break;
      this.costs[i] = this.costs[parent];
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.costs[i] = cost;
    this.items[i] = item;
  }

  pop(): [number, number] {
    const top: [number, number] = [this.costs[0], this.items[0]];
    const cost = this.costs.pop() as number;
    const item = this.items.pop() as number;
    const n = this.items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= n) break;
        if (child + 1 < n && this.costs[child + 1] < this.costs[child]) child++;
        if (this.costs[child] >= cost) break;
        this.costs[i] = this.costs[child];
        this.items[i] = this.items[child];
        i = child;
      }
      this.costs[i] = cost;
      this.items[i] = item;
    }
    return top;
  }
}

interface Lattice {
  /** Middle of the figure at a node. */
  point(node: number): Point;
  nearest(p: Point): number;
  /** Calls back with the next node and how many cells away it is. */
  each(node: number, visit: (next: number, cells: number, diagonal: boolean) => void): void;
}

/** Points a figure can stand on: cells, hexes, or a fine mesh when there is no grid. */
function latticeFor(board: Board, kind: GridKind, size: number): Lattice {
  const n = Math.max(1, Math.round(size));
  if (kind === 'hex') {
    const cols = board.width + 1;
    const rows = Math.ceil(board.depth / 0.866) + 1;
    return {
      point: (node) => hexCentre({ col: node % cols, row: Math.floor(node / cols) }),
      nearest: (p) => {
        const hex = hexAt(p);
        return Math.min(rows - 1, Math.max(0, hex.row)) * cols + Math.min(cols - 1, Math.max(0, hex.col));
      },
      each: (node, visit) => {
        for (const next of hexNeighbours({ col: node % cols, row: Math.floor(node / cols) })) {
          if (next.col < 0 || next.row < 0 || next.col >= cols || next.row >= rows) continue;
          const c = hexCentre(next);
          if (c.x < 0 || c.z < 0 || c.x > board.width || c.z > board.depth) continue;
          visit(next.row * cols + next.col, 1, false);
        }
      },
    };
  }
  const fine = kind === 'none' ? 2 : 1;
  const cols = (board.width - n) * fine + 1;
  const rows = (board.depth - n) * fine + 1;
  const half = n / 2;
  const steps: [number, number, number, boolean][] = [];
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++)
      if (dx || dz) steps.push([dx, dz, Math.hypot(dx, dz) / fine, dx !== 0 && dz !== 0]);
  if (kind === 'none') {
    // Knight's moves make long ways nearly as short as the crow flies.
    for (const [a, b] of [
      [1, 2],
      [2, 1],
    ])
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) steps.push([a * sx, b * sz, Math.hypot(a, b) / fine, false]);
  }
  return {
    point: (node) => ({ x: (node % cols) / fine + half, z: Math.floor(node / cols) / fine + half }),
    nearest: (p) => {
      const x = Math.min(cols - 1, Math.max(0, Math.round((p.x - half) * fine)));
      const z = Math.min(rows - 1, Math.max(0, Math.round((p.z - half) * fine)));
      return z * cols + x;
    },
    each: (node, visit) => {
      const x = node % cols;
      const z = Math.floor(node / cols);
      for (const [dx, dz, cells, diagonal] of steps) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
        visit(nz * cols + nx, cells, diagonal);
      }
    },
  };
}

/** Everywhere the figure can get to, with the cheapest way to each place. */
export function reachOf(scene: Scene, token: Token, options: MoveOptions): Reach {
  const { board } = scene;
  const kind = board.grid.kind;
  const grid = moveGridOf(board);
  const feet = board.grid.cellFeet;
  const lattice = latticeFor(board, kind, token.size);
  const n = Math.max(1, Math.round(token.size));
  const flying = options.mode === 'fly' || options.mode === 'teleport' || options.mode === 'burrow';
  const altitude = options.mode === 'fly' ? Math.max(token.lift ?? 0, 1) : 0;
  const { body, difficult } = othersOn(scene, token, options.ghost === true);

  const best = new Map<number, number>();
  const nodes = new Map<number, ReachNode>();
  const queue = new Queue();
  const start = lattice.nearest(token);
  const startPoint = { x: round2(token.x), z: round2(token.z) };
  nodes.set(start, { ...startPoint, cost: 0, from: -1, pass: false });
  // The parity bit remembers whether the next diagonal is the dear one (5-10-5).
  const parity = options.diagonals === 'alternate' && kind === 'square';
  const startState = start * 2 + (parity ? (token.turn.diagonals ?? 0) % 2 : 0);
  best.set(startState, 0);
  queue.push(0, startState);

  while (queue.size) {
    const [cost, state] = queue.pop();
    if (cost > (best.get(state) ?? Infinity)) continue;
    const node = state >> 1;
    const odd = state & 1;
    const from = lattice.point(node);
    lattice.each(node, (next, cells, diagonal) => {
      const to = lattice.point(next);
      const step = stepCost(grid, from, to, n, diagonal, flying, altitude, options);
      if (step === Infinity) return;
      let length = cells;
      let nextOdd = odd;
      if (kind === 'square' && diagonal) {
        if (options.diagonals === 'equal') length = 1;
        else if (options.diagonals === 'alternate') {
          length = odd ? 2 : 1;
          nextOdd = odd ? 0 : 1;
        }
      }
      const landing = footprint(board, to, token.size).map((c) => cellIndex(board, c.x, c.z));
      let slow = step;
      let pass = false;
      for (const i of landing) {
        const who = body[i];
        if (who === BLOCKED) return;
        if (who === FRIEND) pass = true;
        if (!flying && difficult[i]) slow = Math.max(slow, 2);
      }
      const total = cost + length * feet * slow + climbCost(grid, from, to, flying, options) * feet;
      if (total > options.budget + 0.01) return;
      const nextState = next * 2 + nextOdd;
      if (total >= (best.get(nextState) ?? Infinity) - 1e-6) return;
      best.set(nextState, total);
      queue.push(total, nextState);
      const old = nodes.get(next);
      if (!old || total < old.cost - 1e-6) {
        nodes.set(next, { x: to.x, z: to.z, cost: total, from: node, pass });
      }
    });
  }

  return {
    nodes,
    at(p) {
      const node = nodes.get(lattice.nearest(p));
      return node && !node.pass ? node : undefined;
    },
    path(node) {
      const way: Point[] = [];
      let current: ReachNode | undefined = node;
      for (let guard = 0; current && guard < 5000; guard++) {
        way.push({ x: current.x, z: current.z });
        current = current.from < 0 ? undefined : nodes.get(current.from);
      }
      return kind === 'none' ? straighten(grid, way.reverse(), n) : way.reverse();
    },
  };
}

const FRIEND = 1;
const BLOCKED = 2;

/** Cells taken by other figures, and ground made difficult by effects. */
function othersOn(scene: Scene, token: Token, ghost: boolean) {
  const { board } = scene;
  const body = new Uint8Array(board.width * board.depth);
  const difficult = new Uint8Array(board.width * board.depth);
  if (!ghost) {
    for (const other of Object.values(scene.tokens)) {
      if (other.id === token.id || other.status !== 'up' || other.size < 0.75) continue;
      // Figures far above or below each other don't get in the way.
      if (Math.abs((other.lift ?? 0) - (token.lift ?? 0)) >= 1) continue;
      const hostile = isHostile(token, other) && Math.abs(other.size - token.size) < 2;
      for (const c of footprint(board, other, other.size)) {
        const i = cellIndex(board, c.x, c.z);
        body[i] = Math.max(body[i], hostile ? BLOCKED : FRIEND);
      }
    }
  }
  for (const effect of Object.values(scene.effects)) {
    if (!effect.effect?.difficult) continue;
    markArea(board, effect, difficult);
  }
  return { body, difficult };
}

function markArea(board: Board, effect: AreaEffect, out: Uint8Array) {
  for (let i = 0; i < out.length; i++) {
    const p = { x: (i % board.width) + 0.5, z: Math.floor(i / board.width) + 0.5 };
    if (areaContains(effect, p)) out[i] = 1;
  }
}

/** Whether two figures would fight each other. */
export function isHostile(a: Pick<Token, 'side'>, b: Pick<Token, 'side'>): boolean {
  const good = (side: Token['side']) => side === 'party' || side === 'ally';
  return (good(a.side) && b.side === 'foe') || (a.side === 'foe' && good(b.side));
}

/** 1 for open ground, 2 for difficult, Infinity when there is no way through. */
function stepCost(
  grid: MoveGrid,
  from: Point,
  to: Point,
  n: number,
  diagonal: boolean,
  flying: boolean,
  altitude: number,
  options: MoveOptions,
): number {
  if (options.mode === 'teleport' || options.mode === 'burrow') return 1;
  const half = n / 2;
  const x0 = Math.floor(Math.min(from.x, to.x) - half + 0.01);
  const z0 = Math.floor(Math.min(from.z, to.z) - half + 0.01);
  const x1 = Math.ceil(Math.max(from.x, to.x) + half - 0.01) - 1;
  const z1 = Math.ceil(Math.max(from.z, to.z) + half - 0.01) - 1;
  let slow = 1;
  // Corners can't be cut: every cell and wall between the old and the new space must be free.
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || z < 0 || x >= grid.width || z >= grid.depth) {
        if (diagonal || n > 1) continue;
        return Infinity;
      }
      const i = z * grid.width + x;
      const lands =
        x + 0.5 > to.x - half - 0.01 && x + 0.5 < to.x + half + 0.01 && z + 0.5 > to.z - half - 0.01 && z + 0.5 < to.z + half + 0.01;
      const open = flying && grid.terrain[i] === VOID;
      if (grid.solid[i] && !open) {
        if (flying && altitude >= 2) continue;
        if (grid.terrain[i] !== VOID || lands) return Infinity;
      }
      if (lands && !flying) {
        if (grid.rough[i]) slow = 2;
        const terrain = grid.terrain[i] === 255 ? undefined : terrainByCode(grid.terrain[i]);
        if (terrain?.liquid === 'deep') {
          if (options.mode !== 'swim' && !options.swims) slow = 2;
          else slow = Math.max(slow, 1);
        } else if (terrain?.liquid === 'water' && (options.mode === 'swim' || options.swims)) slow = 1;
      }
      if (x < x1) {
        const e = z * (grid.width + 1) + x + 1;
        if (grid.v[e] === SHUT && altitude < grid.vTop[e]) return Infinity;
        if (grid.v[e] === LOW && !flying) slow = 2;
      }
      if (z < z1) {
        const e = (z + 1) * grid.width + x;
        if (grid.h[e] === SHUT && altitude < grid.hTop[e]) return Infinity;
        if (grid.h[e] === LOW && !flying) slow = 2;
      }
    }
  return slow;
}

/** Cells of extra movement for going up or down between two places. Infinity when it is too steep. */
function climbCost(grid: MoveGrid, from: Point, to: Point, flying: boolean, options: MoveOptions): number {
  if (flying) return 0;
  const a = floorAt(grid, from);
  const b = floorAt(grid, to);
  const up = b - a;
  if (Math.abs(up) <= STEP + 0.01) return 0;
  const easy = grid.easy[index(grid, from)] || grid.easy[index(grid, to)];
  if (easy && Math.abs(up) <= STEP * 3 + 0.01) return 0;
  if (options.climbs || options.mode === 'climb') return Math.abs(up);
  if (up > 0) return up <= STEP * 6 ? up * 2 : Infinity;
  // Hopping down one square's height is free; more than that needs care.
  if (-up <= STEP * 2 + 0.01) return 0;
  return -up <= STEP * 6 ? -up : Infinity;
}

function index(grid: MoveGrid, p: Point): number {
  const x = Math.min(grid.width - 1, Math.max(0, Math.floor(p.x)));
  const z = Math.min(grid.depth - 1, Math.max(0, Math.floor(p.z)));
  return z * grid.width + x;
}

function floorAt(grid: MoveGrid, p: Point): number {
  return grid.floor[index(grid, p)];
}

/** Leaves out points on the way that a straight line doesn't need. */
function straighten(grid: MoveGrid, way: Point[], n: number): Point[] {
  if (way.length < 3) return way;
  const out: Point[] = [way[0]];
  let i = 0;
  while (i < way.length - 1) {
    let j = way.length - 1;
    while (j > i + 1 && !straightClear(grid, way[i], way[j], n)) j--;
    out.push(way[j]);
    i = j;
  }
  return out;
}

function straightClear(grid: MoveGrid, a: Point, b: Point, n: number): boolean {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.max(1, Math.ceil(length * 4));
  const options: MoveOptions = { mode: 'walk', budget: Infinity, diagonals: 'true' };
  let last = a;
  const base = grid.rough[index(grid, a)];
  for (let i = 1; i <= steps; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps };
    if (stepCost(grid, last, p, n, false, false, 0, options) === Infinity) return false;
    if (grid.rough[index(grid, p)] !== base) return false;
    if (Math.abs(floorAt(grid, p) - floorAt(grid, last)) > STEP + 0.01) return false;
    last = p;
  }
  return true;
}

/* ------------------------------------------------------------------ speeds */

/** Feet a figure can still move this turn in the given way. */
export function movementLeft(token: Token, mode: MoveMode): number {
  const speed = speedOf(token, mode);
  return Math.max(0, speed + (token.turn.extra ?? 0) - token.turn.moved);
}

export function speedOf(token: Token, mode: MoveMode): number {
  if (mode === 'teleport') return Infinity;
  const { speeds } = token.stats;
  // Without a speed of its own, climbing and swimming go at walking speed and cost double.
  return speeds[mode] ?? (mode === 'climb' || mode === 'swim' ? (speeds.walk ?? 30) : 0);
}

/** The way a figure moves unless it is told otherwise. */
export function defaultMode(token: Token): MoveMode {
  const { speeds } = token.stats;
  if ((token.lift ?? 0) > 0 && speeds.fly) return 'fly';
  if ((speeds.walk ?? 0) >= (speeds.fly ?? 0)) return 'walk';
  return 'fly';
}

export function moveOptionsFor(scene: Scene, token: Token, rules: TableRules, mode = defaultMode(token)): MoveOptions {
  return {
    mode,
    budget: movementLeft(token, mode),
    diagonals: scene.board.grid.kind === 'none' ? 'true' : rules.diagonals,
    climbs: (token.stats.speeds.climb ?? 0) > 0,
    swims: (token.stats.speeds.swim ?? 0) > 0,
  };
}

/** Length of a path in feet, counted the way the table counts, without extra costs. */
export function pathFeet(board: Board, points: readonly Point[], diagonals: TableRules['diagonals']): number {
  let cells = 0;
  let turns = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (board.grid.kind === 'square' && diagonals === 'alternate') {
      const dx = Math.round(Math.abs(a.x - b.x));
      const dz = Math.round(Math.abs(a.z - b.z));
      const slant = Math.min(dx, dz);
      cells += Math.max(dx, dz) + Math.floor((turns + slant) / 2) - Math.floor(turns / 2);
      turns += slant;
    } else cells += gridDistance(board.grid.kind, diagonals, a, b);
  }
  return Math.round(cells * board.grid.cellFeet);
}

/* ------------------------------------------------------------- leaving reach */

/** Enemies that get a chance to strike because the path leaves their reach. */
export function opportunities(scene: Scene, token: Token, path: readonly Point[], rules: TableRules): Token[] {
  if (token.turn.disengaged || path.length < 2) return [];
  const { board } = scene;
  const out: Token[] = [];
  const lift = token.lift ?? 0;
  for (const other of Object.values(scene.tokens)) {
    if (other.id === token.id || other.status !== 'up' || other.turn.reaction || !isHostile(token, other)) continue;
    const reach = (other.stats.reach ?? 5) / board.grid.cellFeet;
    const y = surfaceY(board, other) + (other.lift ?? 0);
    const near = (p: Point) =>
      gridDistance(
        board.grid.kind,
        rules.diagonals === 'true' ? 'true' : 'equal',
        { ...p, size: token.size, y: surfaceY(board, p) + lift },
        { x: other.x, z: other.z, size: other.size, y },
      ) <=
      reach + 0.01;
    let was = near(path[0]);
    for (let i = 1; i < path.length; i++) {
      const is = near(path[i]);
      if (was && !is) {
        out.push(other);
        break;
      }
      was = is;
    }
  }
  return out;
}

/** Free places around a point for a figure of this size, nearest first. */
export function freeSpots(scene: Scene, around: Point, size: number, count: number, ignore: readonly string[] = []): Point[] {
  const { board } = scene;
  const grid = moveGridOf(board);
  const n = Math.max(1, Math.round(size));
  const taken = new Uint8Array(board.width * board.depth);
  for (const token of Object.values(scene.tokens)) {
    if (token.status === 'dead' || ignore.includes(token.id)) continue;
    for (const c of footprint(board, token, token.size)) taken[cellIndex(board, c.x, c.z)] = 1;
  }
  const spots: { p: Point; d: number }[] = [];
  for (let z = 0; z <= board.depth - n; z++)
    for (let x = 0; x <= board.width - n; x++) {
      const p = { x: x + n / 2, z: z + n / 2 };
      spots.push({ p, d: Math.hypot(p.x - around.x, p.z - around.z) });
    }
  spots.sort((a, b) => a.d - b.d);
  const out: Point[] = [];
  for (const { p } of spots) {
    if (out.length >= count) break;
    const cells = footprint(board, p, n);
    if (cells.some((c) => taken[cellIndex(board, c.x, c.z)] || grid.solid[cellIndex(board, c.x, c.z)])) continue;
    for (const c of cells) taken[cellIndex(board, c.x, c.z)] = 1;
    if (board.grid.kind === 'hex') {
      const c = hexCentre(hexAt(p));
      out.push({ x: round2(c.x), z: round2(c.z) });
    } else out.push(p);
  }
  return out;
}
