import { describe, expect, it } from 'vitest';
import { edgeKey } from '../model/grid';
import { terrainByCode } from '../model/terrain';
import type { Board } from '../model/types';
import { propDef } from '../model/catalog';
import { propCovers } from '../model/props';
import { drawPreset } from '../presets';
import { MAKERS } from './index';

const isFloor = (board: Board, x: number, z: number) => x >= 0 && z >= 0 && x < board.width && z < board.depth && terrainByCode(board.ground[z * board.width + x]).id !== 'void';

/** Cells that can be walked to from the start, through doors of every kind and around solid things. */
function reached(board: Board): Set<number> {
  const solid = Object.values(board.props).filter((prop) => propDef(prop.kind)?.solid);
  const first = board.starts[0];
  const queue = [{ x: Math.floor(first.x), z: Math.floor(first.z) }];
  const seen = new Set([queue[0].z * board.width + queue[0].x]);
  for (const { x, z } of queue)
    for (const [nx, nz, key] of [[x, z - 1, edgeKey('h', x, z)], [x, z + 1, edgeKey('h', x, z + 1)], [x - 1, z, edgeKey('v', x, z)], [x + 1, z, edgeKey('v', x + 1, z)]] as const) {
      const wall = board.walls[key];
      if (!isFloor(board, nx, nz) || seen.has(nz * board.width + nx) || (wall && (!wall.opening || wall.opening === 'window'))) continue;
      if (solid.some((prop) => propCovers(prop, propDef(prop.kind)!, { x: nx + 0.5, z: nz + 0.5 }))) continue;
      seen.add(nz * board.width + nx);
      queue.push({ x: nx, z: nz });
    }
  return seen;
}

describe.each(MAKERS)('$name', (maker) => {
  const boards = Array.from({ length: 40 }, (_, seed) => drawPreset(maker, 'dnd5e-2024', seed * 7919 + 3));

  it('gives the same board for the same seed', () => {
    const [a, b] = [drawPreset(maker, 'cairn', 5), drawPreset(maker, 'cairn', 5)];
    expect(a.name).toBe(b.name);
    expect(a.ground).toEqual(b.ground);
    expect(Object.keys(a.walls)).toEqual(Object.keys(b.walls));
    expect(Object.values(a.props).map(({ kind, x, z }) => [kind, x, z])).toEqual(Object.values(b.props).map(({ kind, x, z }) => [kind, x, z]));
    expect(new Set(boards.map((board) => JSON.stringify(board.ground))).size).toBeGreaterThan(35);
  });

  it('uses only things that exist, inside the board', () => {
    for (const board of boards)
      for (const prop of Object.values(board.props)) {
        expect(propDef(prop.kind), prop.kind).toBeDefined();
        expect(prop.x >= 0 && prop.z >= 0 && prop.x <= board.width && prop.z <= board.depth, `${prop.kind} at ${prop.x}, ${prop.z}`).toBe(true);
      }
  });

  it('lets the heroes start and walk almost everywhere', () => {
    boards.forEach((board, i) => {
      expect(board.starts.length, `board ${i}`).toBeGreaterThanOrEqual(5);
      const seen = reached(board);
      for (const { x, z } of board.starts) expect(seen.has(Math.floor(z) * board.width + Math.floor(x)), `start of board ${i}`).toBe(true);
      const floor = board.ground.filter((code) => terrainByCode(code).id !== 'void').length;
      expect(floor).toBeGreaterThan(80);
      expect(seen.size / floor, `board ${i}`).toBeGreaterThan(0.72);
    });
  });
});
