/** Finds the room around a cell: everything that can be reached without going through a wall or a shut door. */

import { cellIndex, edgeBetween, inside } from './grid';
import { VOID } from './terrain';
import type { Board, Point } from './types';

const LARGEST = 900;

/** Cells of the room, or only the cells close by when there are no walls around it. */
export function roomCells(board: Board, from: Point, openRadius = 6): number[] {
  const x0 = Math.floor(from.x);
  const z0 = Math.floor(from.z);
  if (!inside(board, x0, z0)) return [];
  const seen = new Uint8Array(board.width * board.depth);
  const list = [cellIndex(board, x0, z0)];
  seen[list[0]] = 1;
  let edge = false;
  for (let i = 0; i < list.length; i++) {
    const x = list[i] % board.width;
    const z = Math.floor(list[i] / board.width);
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (!inside(board, nx, nz)) {
        edge = true;
        continue;
      }
      const next = cellIndex(board, nx, nz);
      if (seen[next] || board.ground[next] === VOID) continue;
      const key = edgeBetween(x, z, nx, nz);
      if (key && board.walls[key]) continue;
      seen[next] = 1;
      list.push(next);
    }
    if (list.length > LARGEST) break;
  }
  // Open ground has no walls to stop at, so take what lies around instead.
  if (!edge && list.length <= LARGEST) return list;
  if (list.length < 140) return list;
  return list.filter((cell) => Math.hypot((cell % board.width) - x0, Math.floor(cell / board.width) - z0) <= openRadius);
}
