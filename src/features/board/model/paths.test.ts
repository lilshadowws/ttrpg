import { describe, expect, it } from 'vitest';
import { applyPatch, createBoard, invertPatch, stepsAt } from './board';
import { cellIndex } from './grid';
import { bandCells, cornerTrail, cutOut, drawMound, drawPath, drawShapedRoom, PATH_KINDS, shapeCells, smoothLine, trailEdges, type PathOptions } from './paths';
import { terrainByCode, terrainCode, VOID } from './terrain';
import type { Board } from './types';

const options = (change: Partial<PathOptions>): PathOptions => ({ kind: 'gravel', width: 1, winding: 0, side: 'none', seed: 7, even: true, bridge: true, ...change });
const field = () => createBoard({ gameId: 'freeform', width: 30, depth: 20 });
const at = (board: Board, x: number, z: number) => terrainByCode(board.ground[cellIndex(board, x, z)]).id;
const count = (board: Board, id: string) => board.ground.filter((code) => terrainByCode(code).id === id).length;

/** Whether all cells hang together over their sides or corners. */
function together(cells: readonly { x: number; z: number }[]) {
  const left = new Set(cells.map((c) => `${c.x},${c.z}`));
  const queue = [cells[0]];
  left.delete(`${cells[0].x},${cells[0].z}`);
  for (const c of queue) for (const dx of [-1, 0, 1]) for (const dz of [-1, 0, 1]) if (left.delete(`${c.x + dx},${c.z + dz}`)) queue.push({ x: c.x + dx, z: c.z + dz });
  return left.size === 0;
}

describe('paths', () => {
  it('begin and end where they were asked to, however much they wind', () => {
    const points = [{ x: 2.5, z: 3.5 }, { x: 14, z: 15 }, { x: 27.5, z: 4.5 }];
    for (const winding of [0, 0.5, 1]) {
      const line = smoothLine(points, { winding, seed: 3 });
      expect(Math.hypot(line[0].x - 2.5, line[0].z - 3.5)).toBeLessThan(0.05);
      expect(Math.hypot(line.at(-1)!.x - 27.5, line.at(-1)!.z - 4.5)).toBeLessThan(0.05);
    }
  });

  it('have no gaps, not even one square wide', () => {
    const board = field();
    for (let seed = 0; seed < 20; seed++) expect(together(bandCells(board, smoothLine([{ x: 1, z: 1 }, { x: 12, z: 18 }, { x: 29, z: 2 }], { winding: 1, seed }), 1))).toBe(true);
  });

  it('get as wide as asked', () => {
    const board = applyPatch(field(), drawPath(field(), [{ x: 2.5, z: 10 }, { x: 27.5, z: 10 }], options({ width: 4 })));
    expect([7, 8, 9, 10, 11, 12].map((z) => at(board, 15, z))).toEqual(['grass', 'gravel', 'gravel', 'gravel', 'gravel', 'grass']);
  });

  it('are one step for undo, whatever they are made of', () => {
    const board = field();
    for (const { id } of PATH_KINDS)
      for (const side of ['none', 'trees', 'fence', 'lamps'] as const) {
        const patch = drawPath(board, [{ x: 3, z: 3 }, { x: 25, z: 16 }], options({ kind: id, width: 3, side, winding: 0.6 }));
        expect(applyPatch(applyPatch(board, patch), invertPatch(board, patch))).toEqual(board);
      }
  });

  it('cross a river on a bridge, and leave the water below', () => {
    const river = applyPatch(field(), drawPath(field(), [{ x: 15, z: 0.5 }, { x: 15, z: 19.5 }], options({ kind: 'river', width: 3 })));
    expect(at(river, 15, 10)).toBe('deep-water');
    expect(at(river, 17, 10)).toBe('shallows');
    const road = applyPatch(river, drawPath(river, [{ x: 2, z: 10 }, { x: 28, z: 10 }], options({ width: 2 })));
    expect(at(road, 15, 10)).toBe('deep-water');
    expect(at(road, 6, 10)).toBe('gravel');
    const bridges = Object.values(road.props).filter((prop) => prop.kind === 'bridge');
    expect(bridges).toHaveLength(1);
    expect(bridges[0].x).toBeCloseTo(15, 0);
    const ford = applyPatch(river, drawPath(river, [{ x: 2, z: 10 }, { x: 28, z: 10 }], options({ width: 2, bridge: false })));
    expect(at(ford, 15, 10)).toBe('gravel');
  });

  it('climb a hill without a jump', () => {
    const hill = field();
    for (let z = 0; z < 20; z++) for (let x = 14; x < 30; x++) hill.height[cellIndex(hill, x, z)] = 3;
    const road = applyPatch(hill, drawPath(hill, [{ x: 2, z: 10 }, { x: 28, z: 10 }], options({ width: 2 })));
    for (let x = 3; x < 27; x++) expect(Math.abs(stepsAt(road, x, 10) - stepsAt(road, x + 1, 10))).toBeLessThanOrEqual(2);
  });

  it('put rivers downhill only', () => {
    const hill = field();
    for (let z = 0; z < 20; z++) for (let x = 0; x < 30; x++) hill.height[cellIndex(hill, x, z)] = x % 7 === 3 ? 4 : Math.floor(x / 10);
    const river = applyPatch(hill, drawPath(hill, [{ x: 29, z: 10.5 }, { x: 1, z: 10.5 }], options({ kind: 'stream', width: 1 })));
    for (let x = 2; x < 28; x++) expect(stepsAt(river, x, 10)).toBeLessThanOrEqual(stepsAt(river, x + 1, 10));
  });

  it('dig corridors that open into the rooms they meet', () => {
    const dark = createBoard({ gameId: 'freeform', width: 30, depth: 20, fill: 'void', ambience: { time: 'underground' } });
    const room = (board: Board, x: number) => applyPatch(board, drawShapedRoom(board, shapeCells(board, { x, z: 7, width: 6, depth: 6 }, 'box'), { floor: terrainCode('flagstone'), wall: 'stone' }));
    const rooms = room(room(dark, 2), 22);
    const joined = applyPatch(rooms, drawPath(rooms, [{ x: 5, z: 10 }, { x: 25, z: 10 }], options({ kind: 'corridor', width: 2, side: 'wall' })));
    expect(joined.walls['v:8:9']).toBeUndefined();
    expect(joined.walls['v:8:7']).toEqual({ kind: 'stone' });
    expect(joined.walls['h:15:9']).toEqual({ kind: 'stone' });
    expect(joined.walls['h:15:11']).toEqual({ kind: 'stone' });
    // No walls inside the rooms.
    expect(joined.walls['h:5:9']).toBeUndefined();
    expect(Object.keys(joined.props)).toHaveLength(0);
  });

  it('keep a fence open at both ends', () => {
    const board = applyPatch(field(), drawPath(field(), [{ x: 5.5, z: 10 }, { x: 25.5, z: 10 }], options({ width: 2, side: 'fence' })));
    expect(board.walls['h:15:9']).toEqual({ kind: 'fence' });
    expect(board.walls['v:26:10']).toBeUndefined();
    expect(board.walls['v:5:10']).toBeUndefined();
  });
});

describe('shapes', () => {
  it('stay inside what was pulled up, and hang together', () => {
    const board = field();
    const rect = { x: 3, z: 2, width: 17, depth: 13 };
    for (const shape of ['box', 'round', 'cave', 'cross'] as const)
      for (let seed = 1; seed < 15; seed++) {
        const cells = shapeCells(board, rect, shape, seed);
        expect(cells.length).toBeGreaterThan(40);
        expect(together(cells)).toBe(true);
        for (const c of cells) expect(c.x >= 3 && c.x < 20 && c.z >= 2 && c.z < 15).toBe(true);
      }
  });

  it('wall a round room without holes', () => {
    const board = field();
    const cells = shapeCells(board, { x: 5, z: 4, width: 9, depth: 9 }, 'round');
    const room = applyPatch(board, drawShapedRoom(board, cells, { floor: terrainCode('marble'), wall: 'stone' }));
    const own = new Set(cells.map((c) => cellIndex(board, c.x, c.z)));
    let rim = 0;
    for (const c of cells) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!own.has(cellIndex(board, c.x + dx, c.z + dz))) rim++;
    expect(Object.keys(room.walls)).toHaveLength(rim);
  });

  it('heap up hills that can be walked', () => {
    const board = field();
    const cells = shapeCells(board, { x: 4, z: 2, width: 18, depth: 14 }, 'round');
    const hill = applyPatch(board, drawMound(board, cells, 5));
    expect(Math.max(...hill.height)).toBe(5);
    for (let z = 1; z < 19; z++) for (let x = 1; x < 29; x++) expect(Math.abs(stepsAt(hill, x, z) - stepsAt(hill, x + 1, z))).toBeLessThanOrEqual(1);
    expect(Math.min(...applyPatch(board, drawMound(board, cells, -3)).height)).toBe(-3);
  });

  it('cut a board and take away what lay outside', () => {
    const board = field();
    board.starts = [{ x: 0.5, z: 0.5 }, { x: 15, z: 10 }];
    board.props = { a: { id: 'a', kind: 'oak', x: 0.5, z: 0.5, rot: 0, scale: 1, seed: 1 }, b: { id: 'b', kind: 'oak', x: 15, z: 10, rot: 0, scale: 1, seed: 1 } };
    const cut = applyPatch(board, cutOut(board, shapeCells(board, { x: 0, z: 0, width: 30, depth: 20 }, 'round')));
    expect(cut.ground[0]).toBe(VOID);
    expect(Object.keys(cut.props)).toEqual(['b']);
    expect(cut.starts).toHaveLength(1);
    expect(count(cut, 'grass')).toBeGreaterThan(400);
  });
});

describe('walls by hand', () => {
  it('follow the grid, and going back takes them away again', () => {
    const trail = cornerTrail([{ x: 2.1, z: 2 }, { x: 5, z: 4.2 }]);
    expect(trailEdges(trail)).toHaveLength(5);
    expect(cornerTrail([{ x: 2, z: 2 }, { x: 6, z: 2 }, { x: 4, z: 2 }])).toEqual([{ x: 2, z: 2 }, { x: 3, z: 2 }, { x: 4, z: 2 }]);
  });
});
