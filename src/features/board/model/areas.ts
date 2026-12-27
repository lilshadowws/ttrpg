/** Shapes laid over the board: blasts, cones, lines and squares. */

import { footprint } from './grid';
import { surfaceY } from './props';
import { clearLine, eyeHeight, sightGridOf } from './sight';
import type { AreaShape, Board, Point, Scene, Token } from './types';

export interface Area {
  shape: AreaShape;
  x: number;
  z: number;
  facing: number;
  /** Radius of a circle, length of a cone or line, side of a square, in cells. */
  size: number;
  /** Width of a line, in cells. */
  width?: number;
}

/** A cone is as wide at any point as it is long up to there. */
export const CONE_HALF = Math.atan(0.5);

export function areaContains(area: Area, p: Point, margin = 0): boolean {
  const dx = p.x - area.x;
  const dz = p.z - area.z;
  if (area.shape === 'circle') return Math.hypot(dx, dz) <= area.size + margin;
  const s = Math.sin(area.facing);
  const c = Math.cos(area.facing);
  const along = dx * s + dz * c;
  const across = dx * c - dz * s;
  if (area.shape === 'cone') {
    if (along < -margin) return false;
    return Math.hypot(dx, dz) <= area.size + margin && Math.abs(across) <= along / 2 + margin + 0.05;
  }
  if (area.shape === 'line') {
    return along >= -margin && along <= area.size + margin && Math.abs(across) <= (area.width ?? 1) / 2 + margin;
  }
  // A square is laid down around its middle.
  return Math.abs(along) <= area.size / 2 + margin && Math.abs(across) <= area.size / 2 + margin;
}

/** Whether the effect can get from its origin to a point without going through a wall. */
function reaches(board: Board, area: Area, p: Point): boolean {
  const grid = sightGridOf(board);
  const ay = surfaceY(board, area) + 0.6;
  const by = surfaceY(board, p) + 0.6;
  return clearLine(grid, area.x, ay, area.z, p.x, by, p.z);
}

/** Cells whose middle lies in the area. */
export function areaCells(board: Board, area: Area, throughWalls = false): number[] {
  const out: number[] = [];
  const r = area.size + (area.width ?? 1) + 1;
  const x0 = Math.max(0, Math.floor(area.x - r));
  const x1 = Math.min(board.width - 1, Math.ceil(area.x + r));
  const z0 = Math.max(0, Math.floor(area.z - r));
  const z1 = Math.min(board.depth - 1, Math.ceil(area.z + r));
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const p = { x: x + 0.5, z: z + 0.5 };
      if (!areaContains(area, p, 0.02)) continue;
      if (!throughWalls && !reaches(board, area, p)) continue;
      out.push(z * board.width + x);
    }
  return out;
}

/** Figures with any part of their space in the area. */
export function tokensIn(scene: Scene, area: Area, options: { throughWalls?: boolean; ignore?: readonly string[] } = {}): Token[] {
  const { board } = scene;
  const out: Token[] = [];
  for (const token of Object.values(scene.tokens)) {
    if (token.status === 'dead' || options.ignore?.includes(token.id)) continue;
    const spots: Point[] = [{ x: token.x, z: token.z }];
    if (token.size > 1) for (const c of footprint(board, token, token.size)) spots.push({ x: c.x + 0.5, z: c.z + 0.5 });
    const margin = token.size <= 1 ? 0.1 : 0.02;
    if (spots.some((p) => areaContains(area, p, margin) && (options.throughWalls || reaches(board, area, p)))) out.push(token);
  }
  return out;
}

/** Whether a figure's eyes can reach the middle of an area. */
export function canTarget(scene: Scene, from: Token, area: Point): boolean {
  const { board } = scene;
  const ay = surfaceY(board, from) + (from.lift ?? 0) + eyeHeight(from.size);
  return clearLine(sightGridOf(board), from.x, ay, from.z, area.x, surfaceY(board, area) + 0.4, area.z);
}
