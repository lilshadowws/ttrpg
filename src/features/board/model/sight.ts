/** Who can see what: walls, doors, hills, big props, light and darkness. */

import { propDefOr, OPENINGS, WALLS } from './catalog';
import { inside, parseEdge } from './grid';
import { propLight, propReach, propY, surfaceY } from './props';
import { STEP, type Board, type LightSpec, type Point, type Scene, type TableRules, type Token, type Wall } from './types';
import { VOID } from './terrain';

const LOW = -1000;

/** What blocks sight on a board, worked out once for each version of the board. */
export interface SightGrid {
  width: number;
  depth: number;
  /** Ground height of each cell, in units. */
  floor: Float32Array;
  /** Top of the wall on each edge, or LOW. */
  h: Float32Array;
  v: Float32Array;
  /** Tall props by cell. */
  blockers: Map<number, Blocker[]>;
  /** Cells seen from a point, by its key. */
  seen: Map<string, Uint8Array>;
}

interface Blocker {
  x: number;
  z: number;
  r: number;
  top: number;
}

export function wallBlocksSight(wall: Wall): boolean {
  if (wall.opening && !wall.secret) {
    const opening = OPENINGS[wall.opening];
    if (opening.seeThrough) return false;
    if (opening.moves && (wall.state === 'open' || wall.state === 'broken')) return false;
    return true;
  }
  return WALLS[wall.kind].blocksSight;
}

const grids = new WeakMap<Board, SightGrid>();

export function sightGridOf(board: Board): SightGrid {
  let grid = grids.get(board);
  if (!grid) {
    grid = buildSightGrid(board);
    grids.set(board, grid);
  }
  return grid;
}

function buildSightGrid(board: Board): SightGrid {
  const { width, depth } = board;
  const floor = new Float32Array(width * depth);
  for (let i = 0; i < floor.length; i++) floor[i] = board.ground[i] === VOID ? LOW : board.height[i] * STEP;
  const h = new Float32Array(width * (depth + 1)).fill(LOW);
  const v = new Float32Array((width + 1) * depth).fill(LOW);
  const top = (x: number, z: number) =>
    inside(board, x, z) && board.ground[z * width + x] !== VOID ? floor[z * width + x] : LOW;
  for (const [key, wall] of Object.entries(board.walls)) {
    if (!wallBlocksSight(wall)) continue;
    const edge = parseEdge(key);
    const base =
      edge.dir === 'h'
        ? Math.max(top(edge.x, edge.z - 1), top(edge.x, edge.z))
        : Math.max(top(edge.x - 1, edge.z), top(edge.x, edge.z));
    const y = Math.max(base, 0) + WALLS[wall.kind].height;
    if (edge.dir === 'h') h[edge.z * width + edge.x] = y;
    else v[edge.z * (width + 1) + edge.x] = y;
  }
  const blockers = new Map<number, Blocker[]>();
  for (const prop of Object.values(board.props)) {
    const def = propDefOr(prop.kind);
    if (!def.opaque) continue;
    // Tree crowns and such let some light through, so only the solid core counts.
    const r = def.box ? (Math.min(def.box[0], def.box[1]) / 2) * prop.scale : def.radius * prop.scale;
    const blocker = { x: prop.x, z: prop.z, r, top: propY(board, prop) + def.height * prop.scale };
    const reach = Math.ceil(propReach(prop, def));
    const cx = Math.floor(prop.x);
    const cz = Math.floor(prop.z);
    for (let z = cz - reach; z <= cz + reach; z++)
      for (let x = cx - reach; x <= cx + reach; x++) {
        if (!inside(board, x, z)) continue;
        const i = z * width + x;
        const list = blockers.get(i);
        if (list) list.push(blocker);
        else blockers.set(i, [blocker]);
      }
  }
  return { width, depth, floor, h, v, blockers, seen: new Map() };
}

/** Whether nothing stands between two points in space. */
export function clearLine(
  grid: SightGrid,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): boolean {
  const { width, depth } = grid;
  const dx = bx - ax;
  const dz = bz - az;
  const dy = by - ay;
  let x = Math.floor(ax);
  let z = Math.floor(az);
  const endX = Math.floor(bx);
  const endZ = Math.floor(bz);
  const stepX = dx > 0 ? 1 : -1;
  const stepZ = dz > 0 ? 1 : -1;
  const tdx = dx === 0 ? Infinity : Math.abs(1 / dx);
  const tdz = dz === 0 ? Infinity : Math.abs(1 / dz);
  let tx = dx === 0 ? Infinity : (dx > 0 ? x + 1 - ax : ax - x) * tdx;
  let tz = dz === 0 ? Infinity : (dz > 0 ? z + 1 - az : az - z) * tdz;
  for (let guard = 0; guard < 400; guard++) {
    if (x >= 0 && z >= 0 && x < width && z < depth) {
      const list = grid.blockers.get(z * width + x);
      if (list) for (const b of list) if (hitsBlocker(b, ax, ay, az, dx, dy, dz)) return false;
    }
    if (x === endX && z === endZ) return true;
    const t = Math.min(tx, tz);
    if (t > 1) return true;
    const y = ay + dy * t;
    if (tx <= tz) {
      // Crossing a west-east border: a wall that runs north-south.
      const edge = stepX > 0 ? x + 1 : x;
      if (z >= 0 && z < depth && edge >= 0 && edge <= width && grid.v[z * (width + 1) + edge] > y) return false;
      x += stepX;
      tx += tdx;
    } else {
      const edge = stepZ > 0 ? z + 1 : z;
      if (x >= 0 && x < width && edge >= 0 && edge <= depth && grid.h[edge * width + x] > y) return false;
      z += stepZ;
      tz += tdz;
    }
    if (x >= 0 && z >= 0 && x < width && z < depth) {
      const floor = grid.floor[z * width + x];
      // The hill must be lower than the line where it enters the cell and where it leaves.
      if (floor > y + 0.01) return false;
      const out = Math.min(1, Math.min(tx, tz));
      if (floor > ay + dy * out + 0.01) return false;
    }
  }
  return true;
}

function hitsBlocker(
  b: Blocker,
  ax: number,
  ay: number,
  az: number,
  dx: number,
  dy: number,
  dz: number,
): boolean {
  const len2 = dx * dx + dz * dz;
  if (len2 === 0) return false;
  const fx = b.x - ax;
  const fz = b.z - az;
  // Standing in it or looking at it is fine; only what lies behind is hidden.
  if (fx * fx + fz * fz < b.r * b.r) return false;
  const ex = b.x - (ax + dx);
  const ez = b.z - (az + dz);
  if (ex * ex + ez * ez < b.r * b.r * 1.3) return false;
  const t = (fx * dx + fz * dz) / len2;
  if (t <= 0 || t >= 1) return false;
  const px = fx - dx * t;
  const pz = fz - dz * t;
  const near = b.r * 0.85;
  return px * px + pz * pz < near * near && ay + dy * t < b.top;
}

/** Height of the eyes of a figure above its feet. */
export function eyeHeight(size: number): number {
  return size < 1 ? 0.45 : size === 1 ? 1.05 : size * 0.95;
}

const SAMPLES: readonly (readonly [number, number])[] = [
  [0.5, 0.5],
  [0.15, 0.15],
  [0.85, 0.15],
  [0.15, 0.85],
  [0.85, 0.85],
];

/** Every cell a pair of eyes can see: 1 for visible. Reuses the last results. */
export function cellsInView(grid: SightGrid, at: Point, y: number, range = Infinity): Uint8Array {
  const key = `${at.x.toFixed(2)},${at.z.toFixed(2)},${y.toFixed(1)},${range}`;
  const known = grid.seen.get(key);
  if (known) return known;
  const { width, depth, floor } = grid;
  const out = new Uint8Array(width * depth);
  const r2 = range * range;
  for (let z = 0; z < depth; z++)
    for (let x = 0; x < width; x++) {
      const i = z * width + x;
      const ex = x + 0.5 - at.x;
      const ez = z + 0.5 - at.z;
      if (ex * ex + ez * ez > r2) continue;
      const top = floor[i] === LOW ? 0.2 : floor[i] + 0.45;
      for (const [sx, sz] of SAMPLES)
        if (clearLine(grid, at.x, y, at.z, x + sx, top, z + sz)) {
          out[i] = 1;
          break;
        }
    }
  if (grid.seen.size > 160) grid.seen.clear();
  grid.seen.set(key, out);
  return out;
}

/* ------------------------------------------------------------------- light */

export interface PlacedLight extends LightSpec {
  x: number;
  z: number;
  /** Absolute height, in units. */
  at: number;
}

/** Every light on the scene that is burning. */
export function lightsOf(scene: Pick<Scene, 'board' | 'tokens' | 'effects'>): PlacedLight[] {
  const { board } = scene;
  const out: PlacedLight[] = [];
  for (const prop of Object.values(board.props)) {
    const light = propLight(prop);
    if (light) out.push({ ...light, x: prop.x, z: prop.z, at: propY(board, prop) + (light.y ?? 0.8) });
  }
  for (const light of Object.values(board.lights)) {
    if (light.on) out.push({ ...light, at: surfaceY(board, light) + (light.y ?? 1) });
  }
  for (const token of Object.values(scene.tokens)) {
    if (!token.light || token.status === 'dead') continue;
    out.push({
      ...token.light,
      x: token.x,
      z: token.z,
      at: surfaceY(board, token) + (token.lift ?? 0) + (token.light.y ?? 1),
    });
  }
  for (const effect of Object.values(scene.effects)) {
    if (effect.look !== 'fire' && effect.look !== 'holy' && effect.look !== 'lightning') continue;
    out.push({
      x: effect.x,
      z: effect.z,
      at: surfaceY(board, effect) + 1,
      color: effect.color,
      bright: effect.size,
      dim: effect.size + 3,
      flicker: effect.look === 'fire',
    });
  }
  return out;
}

/** 2 bright, 1 dim, 0 dark. */
export type LightLevel = 0 | 1 | 2;

export function daylight(board: Board): LightLevel {
  const { time } = board.ambience;
  return time === 'day' || time === 'dawn' ? 2 : time === 'dusk' ? 1 : 0;
}

/** How bright each cell is. */
export function lightLevels(scene: Pick<Scene, 'board' | 'tokens' | 'effects'>): Uint8Array {
  const { board } = scene;
  const grid = sightGridOf(board);
  const base = daylight(board);
  const out = new Uint8Array(board.width * board.depth).fill(base);
  if (base === 2) return out;
  for (const light of lightsOf(scene)) {
    const view = cellsInView(grid, light, light.at, light.dim + 0.5);
    for (let i = 0; i < out.length; i++) {
      if (!view[i] || out[i] === 2) continue;
      const d = Math.hypot((i % board.width) + 0.5 - light.x, Math.floor(i / board.width) + 0.5 - light.z);
      const level = d <= light.bright + 0.25 ? 2 : 1;
      if (level > out[i]) out[i] = level;
    }
  }
  return out;
}

/* ------------------------------------------------------------- what is seen */

/** Cells one figure sees now, with darkness and its own night sight taken into account. */
export function tokenView(scene: Scene, token: Token, rules: Pick<TableRules, 'darkness'>): Uint8Array {
  const { board } = scene;
  const grid = sightGridOf(board);
  const y = surfaceY(board, token) + (token.lift ?? 0) + eyeHeight(token.size);
  const view = cellsInView(grid, token, y);
  if (!rules.darkness || daylight(board) > 0) return view;
  const light = lightLevels(scene);
  const night = (token.stats.darkvision ?? 0) / board.grid.cellFeet;
  const out = new Uint8Array(view.length);
  for (let i = 0; i < view.length; i++) {
    if (!view[i]) continue;
    if (light[i]) out[i] = 1;
    else {
      const d = Math.hypot((i % board.width) + 0.5 - token.x, Math.floor(i / board.width) + 0.5 - token.z);
      // Everyone can make out the space right around them.
      if (d <= Math.max(night, 1.5 + token.size / 2)) out[i] = 1;
    }
  }
  return out;
}

/** Joins the views of several figures. Null when nobody is looking. */
export function sharedView(scene: Scene, tokens: readonly Token[], rules: Pick<TableRules, 'darkness'>): Uint8Array | null {
  let out: Uint8Array | null = null;
  for (const token of tokens) {
    if (token.status === 'dead') continue;
    const view = tokenView(scene, token, rules);
    if (!out) out = view.slice();
    else for (let i = 0; i < out.length; i++) out[i] |= view[i];
  }
  return out;
}

/** Whether one figure can see another. */
export function canSeeToken(scene: Scene, from: Token, to: Token): boolean {
  const { board } = scene;
  const grid = sightGridOf(board);
  const ay = surfaceY(board, from) + (from.lift ?? 0) + eyeHeight(from.size);
  const by = surfaceY(board, to) + (to.lift ?? 0);
  const half = Math.max(0.3, to.size / 2 - 0.2);
  const spots: [number, number, number][] = [
    [to.x, by + eyeHeight(to.size), to.z],
    [to.x - half, by + 0.4, to.z],
    [to.x + half, by + 0.4, to.z],
    [to.x, by + 0.4, to.z - half],
    [to.x, by + 0.4, to.z + half],
  ];
  return spots.some(([x, y, z]) => clearLine(grid, from.x, ay, from.z, x, y, z));
}

/** How much of the target is hidden behind things: nothing, about half, most of it, or all. */
export function coverBetween(scene: Scene, from: Token, to: Token): 'none' | 'half' | 'most' | 'full' {
  const { board } = scene;
  const grid = sightGridOf(board);
  const ay = surfaceY(board, from) + (from.lift ?? 0) + eyeHeight(from.size);
  const by = surfaceY(board, to) + (to.lift ?? 0);
  const half = Math.max(0.35, to.size / 2 - 0.12);
  let hidden = 0;
  let total = 0;
  for (const [dx, dz] of [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
    [0, 0],
  ] as const)
    for (const y of [0.3, eyeHeight(to.size) * 0.9]) {
      total++;
      if (!clearLine(grid, from.x, ay, from.z, to.x + dx, by + y, to.z + dz)) hidden++;
    }
  if (hidden === total) return 'full';
  if (hidden >= total * 0.65) return 'most';
  if (hidden >= total * 0.35) return 'half';
  return 'none';
}
