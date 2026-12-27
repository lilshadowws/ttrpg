/** Cell, edge and hex maths. Pure functions, no board content. */

import type { EdgeKey, GridKind, Point, TableRules } from './types';

export interface Size {
  width: number;
  depth: number;
}

export function cellIndex(size: Size, x: number, z: number): number {
  return z * size.width + x;
}

export function cellAt(size: Size, index: number): Point {
  return { x: index % size.width, z: Math.floor(index / size.width) };
}

export function inside(size: Size, x: number, z: number): boolean {
  return x >= 0 && z >= 0 && x < size.width && z < size.depth;
}

/** The cell a point falls in, or null outside the board. */
export function cellOf(size: Size, p: Point): Point | null {
  const x = Math.floor(p.x);
  const z = Math.floor(p.z);
  return inside(size, x, z) ? { x, z } : null;
}

/* ----------------------------------------------------------------- edges */

export interface Edge {
  dir: 'h' | 'v';
  x: number;
  z: number;
}

export function edgeKey(dir: 'h' | 'v', x: number, z: number): EdgeKey {
  return `${dir}:${x}:${z}`;
}

export function parseEdge(key: EdgeKey): Edge {
  const [dir, x, z] = key.split(':');
  return { dir: dir === 'v' ? 'v' : 'h', x: Number(x), z: Number(z) };
}

export function isEdgeKey(key: string): boolean {
  return /^[hv]:\d+:\d+$/.test(key);
}

export function edgeInside(size: Size, edge: Edge): boolean {
  return edge.dir === 'h'
    ? edge.x >= 0 && edge.x < size.width && edge.z >= 0 && edge.z <= size.depth
    : edge.x >= 0 && edge.x <= size.width && edge.z >= 0 && edge.z < size.depth;
}

/** End points of an edge, west to east or north to south. */
export function edgeEnds(edge: Edge): [Point, Point] {
  return edge.dir === 'h'
    ? [
        { x: edge.x, z: edge.z },
        { x: edge.x + 1, z: edge.z },
      ]
    : [
        { x: edge.x, z: edge.z },
        { x: edge.x, z: edge.z + 1 },
      ];
}

export function edgeMiddle(edge: Edge): Point {
  return edge.dir === 'h' ? { x: edge.x + 0.5, z: edge.z } : { x: edge.x, z: edge.z + 0.5 };
}

/** The two cells an edge separates; either may lie outside the board. */
export function edgeCells(edge: Edge): [Point, Point] {
  return edge.dir === 'h'
    ? [
        { x: edge.x, z: edge.z - 1 },
        { x: edge.x, z: edge.z },
      ]
    : [
        { x: edge.x - 1, z: edge.z },
        { x: edge.x, z: edge.z },
      ];
}

/** Edge between two cells that share a side, or null when they don't. */
export function edgeBetween(ax: number, az: number, bx: number, bz: number): EdgeKey | null {
  if (ax === bx && Math.abs(az - bz) === 1) return edgeKey('h', ax, Math.max(az, bz));
  if (az === bz && Math.abs(ax - bx) === 1) return edgeKey('v', Math.max(ax, bx), az);
  return null;
}

/** North, east, south, west. */
export function edgesOfCell(x: number, z: number): [EdgeKey, EdgeKey, EdgeKey, EdgeKey] {
  return [edgeKey('h', x, z), edgeKey('v', x + 1, z), edgeKey('h', x, z + 1), edgeKey('v', x, z)];
}

export function nearestEdge(p: Point): Edge {
  const x = Math.floor(p.x);
  const z = Math.floor(p.z);
  const fx = p.x - x;
  const fz = p.z - z;
  const north = fz;
  const south = 1 - fz;
  const west = fx;
  const east = 1 - fx;
  const best = Math.min(north, south, west, east);
  if (best === north) return { dir: 'h', x, z };
  if (best === south) return { dir: 'h', x, z: z + 1 };
  if (best === west) return { dir: 'v', x, z };
  return { dir: 'v', x: x + 1, z };
}

export function nearestCorner(p: Point): Point {
  return { x: Math.round(p.x), z: Math.round(p.z) };
}

/** Edges along an L-shaped or straight run between two corners. */
export function edgesBetweenCorners(a: Point, b: Point): EdgeKey[] {
  const out: EdgeKey[] = [];
  const straight = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z);
  const corner = straight ? { x: b.x, z: a.z } : { x: a.x, z: b.z };
  const run = (p: Point, q: Point) => {
    if (p.z === q.z) {
      for (let x = Math.min(p.x, q.x); x < Math.max(p.x, q.x); x++) out.push(edgeKey('h', x, p.z));
    } else {
      for (let z = Math.min(p.z, q.z); z < Math.max(p.z, q.z); z++) out.push(edgeKey('v', p.x, z));
    }
  };
  run(a, corner);
  run(corner, b);
  return out;
}

/* ------------------------------------------------------------- rectangles */

export interface Rect {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export function rectFrom(a: Point, b: Point): Rect {
  const x = Math.min(a.x, b.x);
  const z = Math.min(a.z, b.z);
  return { x, z, width: Math.abs(a.x - b.x) + 1, depth: Math.abs(a.z - b.z) + 1 };
}

export function rectCells(size: Size, rect: Rect): Point[] {
  const out: Point[] = [];
  for (let z = rect.z; z < rect.z + rect.depth; z++)
    for (let x = rect.x; x < rect.x + rect.width; x++) if (inside(size, x, z)) out.push({ x, z });
  return out;
}

export function rectEdges(rect: Rect): EdgeKey[] {
  const out: EdgeKey[] = [];
  for (let x = rect.x; x < rect.x + rect.width; x++) {
    out.push(edgeKey('h', x, rect.z), edgeKey('h', x, rect.z + rect.depth));
  }
  for (let z = rect.z; z < rect.z + rect.depth; z++) {
    out.push(edgeKey('v', rect.x, z), edgeKey('v', rect.x + rect.width, z));
  }
  return out;
}

/** Cells on a line from one cell to another. */
export function lineCells(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  let x = a.x;
  let z = a.z;
  const dx = Math.abs(b.x - a.x);
  const dz = Math.abs(b.z - a.z);
  const sx = a.x < b.x ? 1 : -1;
  const sz = a.z < b.z ? 1 : -1;
  let err = dx - dz;
  for (;;) {
    out.push({ x, z });
    if (x === b.x && z === b.z) return out;
    const e2 = err * 2;
    if (e2 > -dz) {
      err -= dz;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      z += sz;
    }
  }
}

/** Cells of a round or square brush. `radius` 0 is a single cell. */
export function brushCells(size: Size, at: Point, radius: number, round = true): Point[] {
  const out: Point[] = [];
  const r = Math.ceil(radius);
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) {
      if (round && dx * dx + dz * dz > (radius + 0.35) * (radius + 0.35)) continue;
      if (inside(size, at.x + dx, at.z + dz)) out.push({ x: at.x + dx, z: at.z + dz });
    }
  return out;
}

/* ------------------------------------------------------------------- hex */

/**
 * Hexes have a point to the north and are one unit wide, so that neighbours are
 * one unit apart like square cells. Odd rows sit half a unit to the east.
 */
export const HEX_ROW = Math.sqrt(3) / 2;
export const HEX_RADIUS = 1 / Math.sqrt(3);

export interface Hex {
  col: number;
  row: number;
}

export function hexCentre(hex: Hex): Point {
  return { x: hex.col + 0.5 + (hex.row & 1) * 0.5, z: hex.row * HEX_ROW + HEX_RADIUS };
}

interface Cube {
  q: number;
  r: number;
}

function toCube(hex: Hex): Cube {
  return { q: hex.col - (hex.row - (hex.row & 1)) / 2, r: hex.row };
}

export function hexAt(p: Point): Hex {
  const pz = p.z - HEX_RADIUS;
  const px = p.x - 0.5;
  const r = pz / HEX_ROW;
  const q = px - r / 2;
  // Round to the nearest hex in cube coordinates.
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(-q - r);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - (-q - r));
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { col: rq + (rr - (rr & 1)) / 2, row: rr };
}

export function hexDistance(a: Hex, b: Hex): number {
  const ca = toCube(a);
  const cb = toCube(b);
  const dq = ca.q - cb.q;
  const dr = ca.r - cb.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function hexNeighbours(hex: Hex): Hex[] {
  const odd = hex.row & 1;
  const { col, row } = hex;
  return odd
    ? [
        { col: col + 1, row },
        { col: col - 1, row },
        { col, row: row - 1 },
        { col: col + 1, row: row - 1 },
        { col, row: row + 1 },
        { col: col + 1, row: row + 1 },
      ]
    : [
        { col: col + 1, row },
        { col: col - 1, row },
        { col: col - 1, row: row - 1 },
        { col, row: row - 1 },
        { col: col - 1, row: row + 1 },
        { col, row: row + 1 },
      ];
}

/* -------------------------------------------------------------- positions */

/** Where a figure of this size comes to rest when dropped near a point. */
export function snap(kind: GridKind, size: number, p: Point): Point {
  if (kind === 'none') return { x: round2(p.x), z: round2(p.z) };
  if (kind === 'hex') {
    const c = hexCentre(hexAt(p));
    return { x: round4(c.x), z: round4(c.z) };
  }
  if (size < 1) return { x: Math.floor(p.x * 2) / 2 + 0.25, z: Math.floor(p.z * 2) / 2 + 0.25 };
  const n = Math.max(1, Math.round(size));
  // Odd sizes centre on a cell, even sizes on a corner.
  return n % 2 === 1
    ? { x: Math.floor(p.x) + 0.5, z: Math.floor(p.z) + 0.5 }
    : { x: Math.round(p.x), z: Math.round(p.z) };
}

/** Keeps a figure of this size on the board. */
export function clampTo(size: Size, footprint: number, p: Point): Point {
  const half = Math.min(footprint, size.width, size.depth) / 2;
  return {
    x: Math.min(size.width - half, Math.max(half, p.x)),
    z: Math.min(size.depth - half, Math.max(half, p.z)),
  };
}

/** Cells a figure covers. Small figures cover the cell they stand in. */
export function footprint(size: Size, p: Point, across: number): Point[] {
  const n = Math.max(1, Math.round(across));
  const x0 = n === 1 ? Math.floor(p.x) : Math.round(p.x - n / 2);
  const z0 = n === 1 ? Math.floor(p.z) : Math.round(p.z - n / 2);
  const out: Point[] = [];
  for (let z = z0; z < z0 + n; z++)
    for (let x = x0; x < x0 + n; x++) if (inside(size, x, z)) out.push({ x, z });
  return out;
}

/* --------------------------------------------------------------- distance */

/**
 * Distance in cells between two figures, the way the chosen grid and table rule
 * count it. Measured from the nearest parts of the two footprints.
 */
export function gridDistance(
  kind: GridKind,
  diagonals: TableRules['diagonals'],
  a: Point & { size?: number; y?: number },
  b: Point & { size?: number; y?: number },
): number {
  const ra = (Math.max(1, a.size ?? 1) - 1) / 2;
  const rb = (Math.max(1, b.size ?? 1) - 1) / 2;
  const dy = Math.abs((a.y ?? 0) - (b.y ?? 0));
  if (kind === 'hex') {
    const flat = Math.max(0, hexDistance(hexAt(a), hexAt(b)) - Math.round(ra + rb));
    return Math.max(flat, Math.round(dy));
  }
  const dx = Math.max(0, Math.abs(a.x - b.x) - ra - rb);
  const dz = Math.max(0, Math.abs(a.z - b.z) - ra - rb);
  if (kind === 'none' || diagonals === 'true') return Math.sqrt(dx * dx + dz * dz + dy * dy);
  const sorted = [Math.round(dx), Math.round(dz), Math.round(dy)].sort((m, n) => n - m) as [
    number,
    number,
    number,
  ];
  if (diagonals === 'equal') return sorted[0];
  return sorted[0] + Math.floor(sorted[1] / 2);
}

/** Straight-line distance between two points, in cells. */
export function flatDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function facingTo(from: Point, to: Point): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

export function normalAngle(a: number): number {
  const t = Math.PI * 2;
  return ((a % t) + t) % t;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
