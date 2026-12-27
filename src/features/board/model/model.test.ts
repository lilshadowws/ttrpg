import { describe, expect, it } from 'vitest';
import { areaCells, areaContains, tokensIn } from './areas';
import { applyPatch, createBoard, invertPatch, mergePatches, readBoard, resizeBoard } from './board';
import { PROPS, WALLS } from './catalog';
import {
  cutStamp,
  drawFloorPlan,
  drawRoom,
  eraseCells,
  floodCells,
  hangOnWall,
  makeProp,
  paint,
  pathCells,
  placeStamp,
  scatterProps,
  sculptHeight,
  setOpening,
  turnStamp,
} from './edit';
import {
  brushCells,
  edgesBetweenCorners,
  gridDistance,
  hexAt,
  hexCentre,
  hexDistance,
  hexNeighbours,
  nearestEdge,
  rectCells,
  snap,
} from './grid';
import { freeSpots, moveOptionsFor, opportunities, reachOf } from './movement';
import { surfaceY } from './props';
import { cellsInView, coverBetween, lightLevels, sightGridOf, tokenView } from './sight';
import { terrainCode, TERRAINS } from './terrain';
import type { Board, Scene, TableRules, Token } from './types';

const rules: TableRules = {
  diagonals: 'equal',
  limitMoves: true,
  turnLock: true,
  opportunityAttacks: true,
  foeHealth: 'words',
  sharedSight: true,
  darkness: true,
  playerDamage: true,
  playersDraw: true,
};

const board = (width = 12, depth = 12): Board => createBoard({ gameId: 'dnd5e-2024', width, depth, now: 1 });

const token = (id: string, x: number, z: number, extra: Partial<Token> = {}): Token => ({
  id,
  name: id,
  kind: 'creature',
  side: 'party',
  x,
  z,
  facing: 0,
  size: 1,
  stats: { vitals: [], speeds: { walk: 30 } },
  vitals: {},
  conditions: {},
  status: 'up',
  turn: { moved: 0 },
  addedAt: 1,
  ...extra,
});

const scene = (b: Board, ...tokens: Token[]): Scene => ({
  id: 's',
  name: 's',
  board: b,
  tokens: Object.fromEntries(tokens.map((t) => [t.id, t])),
  effects: {},
  fog: { enabled: false, mode: 'sight', seen: '' },
  beats: [],
  addedAt: 1,
});

describe('catalogues', () => {
  it('keeps terrain codes in order and prop ids unique', () => {
    expect(TERRAINS.map((t) => t.code)).toEqual(TERRAINS.map((_, i) => i));
    expect(new Set(PROPS.map((p) => p.id)).size).toBe(PROPS.length);
    for (const wall of Object.values(WALLS)) expect(wall.height).toBeGreaterThan(0);
  });
});

describe('grid', () => {
  it('snaps by size', () => {
    expect(snap('square', 1, { x: 3.2, z: 4.9 })).toEqual({ x: 3.5, z: 4.5 });
    expect(snap('square', 2, { x: 3.4, z: 4.6 })).toEqual({ x: 3, z: 5 });
    expect(snap('square', 0.5, { x: 3.2, z: 4.9 })).toEqual({ x: 3.25, z: 4.75 });
    expect(snap('none', 1, { x: 3.219, z: 4.9 })).toEqual({ x: 3.22, z: 4.9 });
  });

  it('counts diagonals the way the table wants', () => {
    const a = { x: 0.5, z: 0.5 };
    const b = { x: 4.5, z: 4.5 };
    expect(gridDistance('square', 'equal', a, b)).toBe(4);
    expect(gridDistance('square', 'alternate', a, b)).toBe(6);
    expect(gridDistance('square', 'true', a, b)).toBeCloseTo(5.657, 2);
    // Measured from edge to edge for big figures.
    expect(gridDistance('square', 'equal', { ...a, size: 1 }, { x: 5, z: 0.5, size: 4 })).toBe(3);
  });

  it('has hexes that agree with each other', () => {
    for (const hex of [
      { col: 3, row: 4 },
      { col: 5, row: 7 },
      { col: 0, row: 0 },
    ]) {
      expect(hexAt(hexCentre(hex))).toEqual(hex);
      for (const n of hexNeighbours(hex)) {
        expect(hexDistance(hex, n)).toBe(1);
        const a = hexCentre(hex);
        const b = hexCentre(n);
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(1, 5);
      }
    }
  });

  it('finds edges', () => {
    expect(nearestEdge({ x: 3.1, z: 4.5 })).toEqual({ dir: 'v', x: 3, z: 4 });
    expect(nearestEdge({ x: 3.5, z: 4.95 })).toEqual({ dir: 'h', x: 3, z: 5 });
    expect(edgesBetweenCorners({ x: 1, z: 1 }, { x: 3, z: 2 })).toEqual(['h:1:1', 'h:2:1', 'v:3:1']);
  });
});

describe('drawing', () => {
  it('undoes every kind of change', () => {
    const b = board();
    const prop = makeProp('barrel', { x: 2.5, z: 2.5 });
    const patch = mergePatches(drawRoom(b, { x: 1, z: 1, width: 5, depth: 4 }, { floor: terrainCode('flagstone'), wall: 'stone', level: 2 }), {
      props: { [prop.id]: prop },
      meta: { name: 'Cellar', starts: [{ x: 2, z: 2 }] },
    });
    const next = applyPatch(b, patch);
    expect(next.walls['h:1:1']).toEqual({ kind: 'stone' });
    expect(next.height[1 * 12 + 1]).toBe(2);
    expect(applyPatch(next, invertPatch(b, patch))).toEqual(b);
  });

  it('opens the wall between a room and a corridor dug into it', () => {
    let b = createBoard({ gameId: 'x', width: 12, depth: 12, fill: 'void', now: 1 });
    const floor = terrainCode('flagstone');
    b = applyPatch(b, drawFloorPlan(b, rectCells(b, { x: 1, z: 1, width: 3, depth: 3 }), { floor, wall: 'stone' }));
    expect(b.walls['v:4:2']).toEqual({ kind: 'stone' });
    b = applyPatch(b, drawFloorPlan(b, rectCells(b, { x: 4, z: 2, width: 3, depth: 1 }), { floor, wall: 'stone' }));
    expect(b.walls['v:4:2']).toBeUndefined();
    expect(b.walls['v:4:1']).toEqual({ kind: 'stone' });
    expect(b.walls['v:7:2']).toEqual({ kind: 'stone' });
  });

  it('fills up to walls and other ground', () => {
    let b = board(8, 8);
    b = applyPatch(b, drawRoom(b, { x: 2, z: 2, width: 3, depth: 3 }, { floor: terrainCode('grass'), wall: 'wood' }));
    expect(floodCells(b, { x: 3, z: 3 })).toHaveLength(9);
    b = applyPatch(b, setOpening(b, 'h:3:2', null));
    expect(floodCells(b, { x: 0, z: 0 })).toHaveLength(64 - 9);
  });

  it('turns stamps back into themselves after four quarter turns', () => {
    let b = board();
    b = applyPatch(b, drawRoom(b, { x: 1, z: 1, width: 4, depth: 2 }, { floor: terrainCode('planks'), wall: 'wood' }));
    b = applyPatch(b, setOpening(b, 'h:2:1', 'door'));
    b = applyPatch(b, { props: { p: makeProp('table', { x: 2, z: 2 }, { id: 'p', seed: 1 }) } });
    const stamp = cutStamp(b, { x: 1, z: 1, width: 4, depth: 2 });
    const once = turnStamp(stamp, 1);
    expect([once.width, once.depth]).toEqual([2, 4]);
    const back = turnStamp(once, 3);
    expect(back.walls).toEqual(stamp.walls);
    expect(back.ground).toEqual(stamp.ground);
    expect(back.props[0].x).toBeCloseTo(stamp.props[0].x);
    const placed = applyPatch(board(), placeStamp(board(), stamp, { x: 6, z: 6 }));
    expect(placed.walls['h:7:6']).toEqual({ kind: 'wood', opening: 'door', state: 'closed' });
    expect(Object.values(placed.props)[0]).toMatchObject({ kind: 'table', x: 7, z: 7 });
  });

  it('scatters the same way for the same seed, without overlaps', () => {
    const b = board(16, 16);
    const cells = rectCells(b, { x: 0, z: 0, width: 16, depth: 16 });
    const strip = (patch: ReturnType<typeof scatterProps>) =>
      Object.values(patch.props ?? {}).map((p) => (p ? [p.kind, p.x, p.z, p.scale] : null));
    const a = strip(scatterProps(b, cells, ['oak', 'pine'], { seed: 5 }));
    expect(a).toEqual(strip(scatterProps(b, cells, ['oak', 'pine'], { seed: 5 })));
    expect(a.length).toBeGreaterThan(20);
  });

  it('raises, smooths and limits hills, and erases', () => {
    let b = board();
    const cells = brushCells(b, { x: 5, z: 5 }, 1);
    for (let i = 0; i < 40; i++) b = applyPatch(b, sculptHeight(b, cells, 'raise'));
    expect(Math.max(...b.height)).toBe(24);
    b = applyPatch(b, eraseCells(b, cells, { ground: true, walls: true }));
    expect(Math.max(...b.height)).toBe(0);
    expect(b.ground[5 * 12 + 5]).toBe(0);
  });

  it('draws rivers without gaps', () => {
    const b = board(20, 20);
    const cells = pathCells(b, [{ x: 0, z: 3 }, { x: 12, z: 9 }, { x: 19, z: 9 }], 2);
    expect(cells.length).toBeGreaterThan(20);
    const river = applyPatch(b, paint(b, cells, terrainCode('deep-water')));
    expect(floodCells(river, { x: 0, z: 3 }).length).toBe(cells.length);
  });

  it('hangs torches on the side of the wall you point at', () => {
    let b = board();
    b = applyPatch(b, { walls: { 'h:4:4': { kind: 'stone' } } });
    const south = hangOnWall(b, { x: 4.5, z: 4.3 });
    expect(south?.z).toBeGreaterThan(4);
    expect(south?.rot).toBe(0);
    const north = hangOnWall(b, { x: 4.5, z: 3.8 });
    expect(north?.z).toBeLessThan(4);
    expect(hangOnWall(b, { x: 9.5, z: 9.5 })).toBeNull();
  });

  it('keeps the drawing in place when the board grows to the north', () => {
    let b = board();
    b = applyPatch(b, { walls: { 'v:2:3': { kind: 'brick' } }, props: { p: makeProp('barrel', { x: 1, z: 1 }, { id: 'p' }) } });
    b = applyPatch(b, paint(b, [{ x: 0, z: 0 }], terrainCode('sand')));
    const bigger = resizeBoard(b, 14, 16, 2, 4);
    expect(bigger.walls['v:4:7']).toEqual({ kind: 'brick' });
    expect(bigger.props.p).toMatchObject({ x: 3, z: 5 });
    expect(bigger.ground[4 * 14 + 2]).toBe(terrainCode('sand'));
    expect(bigger.ground).toHaveLength(14 * 16);
  });
});

describe('reading a file', () => {
  it('reads its own files back', () => {
    let b = board();
    b = applyPatch(b, drawRoom(b, { x: 1, z: 1, width: 5, depth: 4 }, { floor: terrainCode('flagstone'), wall: 'stone' }));
    const read = readBoard(JSON.parse(JSON.stringify(b)), 1);
    expect(read.walls).toEqual(b.walls);
    expect(read.ground).toEqual(b.ground);
  });

  it('refuses other files and drops what does not fit', () => {
    expect(() => readBoard({ hello: 1 })).toThrow(/does not hold a board/);
    expect(() => readBoard({ ground: [1], height: [1], width: 9, depth: 9 })).toThrow(/size/);
    const b = board() as unknown as Record<string, unknown>;
    const read = readBoard({ ...b, walls: { 'h:1:1': { kind: 'nonsense' }, 'q:1': {} }, pins: { a: { x: 900, z: 1, color: 'url(x)' } } });
    expect(read.walls).toEqual({});
    expect(read.pins.a).toMatchObject({ x: 12, color: '#fbbf24' });
  });
});

describe('movement', () => {
  it('goes around walls and through open doors', () => {
    let b = board();
    for (let z = 0; z < 12; z++) b = applyPatch(b, { walls: { [`v:6:${z}`]: { kind: 'stone' } } });
    b = applyPatch(b, { walls: { 'v:6:0': { kind: 'stone', opening: 'door', state: 'closed' } } });
    const hero = token('hero', 5.5, 5.5);
    const free = { ...moveOptionsFor(scene(b, hero), hero, rules), budget: Infinity };
    expect(reachOf(scene(b, hero), hero, free).at({ x: 6.5, z: 5.5 })).toBeUndefined();
    const open = applyPatch(b, { walls: { 'v:6:0': { kind: 'stone', opening: 'door', state: 'open' } } });
    const reach = reachOf(scene(open, hero), hero, free);
    const node = reach.at({ x: 6.5, z: 5.5 });
    expect(node).toBeDefined();
    const path = node ? reach.path(node) : [];
    expect(path[0]).toEqual({ x: 5.5, z: 5.5 });
    expect(path).toContainEqual({ x: 5.5, z: 0.5 });
    expect(path).toContainEqual({ x: 6.5, z: 0.5 });
  });

  it('counts difficult ground twice and stops at the speed', () => {
    let b = board();
    b = applyPatch(b, paint(b, rectCells(b, { x: 3, z: 0, width: 1, depth: 12 }), terrainCode('mud')));
    const hero = token('hero', 2.5, 5.5);
    const s = scene(b, hero);
    const reach = reachOf(s, hero, moveOptionsFor(s, hero, rules));
    expect(reach.at({ x: 3.5, z: 5.5 })?.cost).toBe(10);
    expect(reach.at({ x: 7.5, z: 5.5 })?.cost).toBe(30);
    expect(reach.at({ x: 8.5, z: 5.5 })).toBeUndefined();
  });

  it('alternates 5 and 10 feet when asked to', () => {
    const b = board();
    const hero = token('hero', 0.5, 0.5);
    const s = scene(b, hero);
    const reach = reachOf(s, hero, { ...moveOptionsFor(s, hero, { ...rules, diagonals: 'alternate' }), budget: 60 });
    expect(reach.at({ x: 4.5, z: 4.5 })?.cost).toBe(30);
  });

  it('passes friends but not foes, and stops on neither', () => {
    let b = board(12, 8);
    b = applyPatch(b, drawRoom(b, { x: 0, z: 3, width: 12, depth: 1 }, { floor: terrainCode('flagstone'), wall: 'stone' }));
    const hero = token('hero', 0.5, 3.5, { stats: { vitals: [], speeds: { walk: 60 } } });
    const friend = token('friend', 3.5, 3.5);
    const withFriend = scene(b, hero, friend);
    const reach = reachOf(withFriend, hero, moveOptionsFor(withFriend, hero, rules));
    expect(reach.at({ x: 3.5, z: 3.5 })).toBeUndefined();
    expect(reach.at({ x: 4.5, z: 3.5 })?.cost).toBe(20);
    const withFoe = scene(b, hero, { ...friend, side: 'foe' });
    expect(reachOf(withFoe, hero, moveOptionsFor(withFoe, hero, rules)).at({ x: 4.5, z: 3.5 })).toBeUndefined();
  });

  it('lets flyers cross gaps and water, and bridges carry walkers', () => {
    let b = board();
    b = applyPatch(b, paint(b, rectCells(b, { x: 5, z: 0, width: 2, depth: 12 }), 0));
    const walker = token('w', 2.5, 5.5);
    const s = scene(b, walker);
    const far = { ...moveOptionsFor(s, walker, rules), budget: Infinity };
    expect(reachOf(s, walker, far).at({ x: 8.5, z: 5.5 })).toBeUndefined();
    expect(reachOf(s, walker, { ...far, mode: 'fly' }).at({ x: 8.5, z: 5.5 })).toBeDefined();
    const bridged = applyPatch(b, { props: { b: makeProp('bridge', { x: 6, z: 5.5 }, { id: 'b', rot: Math.PI / 2 }) } });
    const crossing = reachOf(scene(bridged, walker), walker, far);
    expect(crossing.at({ x: 8.5, z: 5.5 })).toBeDefined();
    expect(surfaceY(bridged, { x: 6, z: 5.5 })).toBeCloseTo(0.12, 5);
  });

  it('needs room for big figures', () => {
    let b = board();
    for (let z = 0; z < 12; z++) if (z !== 5) b = applyPatch(b, { walls: { [`v:6:${z}`]: { kind: 'stone' } } });
    const ogre = token('ogre', 3, 6, { size: 2 });
    const s = scene(b, ogre);
    expect(reachOf(s, ogre, { ...moveOptionsFor(s, ogre, rules), budget: Infinity }).at({ x: 9, z: 6 })).toBeUndefined();
  });

  it('names the foes whose reach is left', () => {
    const b = board();
    const hero = token('hero', 4.5, 4.5);
    const orc = token('orc', 5.5, 4.5, { side: 'foe' });
    const giant = token('giant', 8, 4, { side: 'foe', size: 2, stats: { vitals: [], speeds: { walk: 30 }, reach: 15 } });
    const s = scene(b, hero, orc, giant);
    const away = [4.5, 3.5, 2.5].map((x) => ({ x, z: 4.5 }));
    expect(opportunities(s, hero, away, rules).map((t) => t.id)).toEqual(['orc', 'giant']);
    expect(opportunities(s, { ...hero, turn: { moved: 0, disengaged: true } }, away, rules)).toEqual([]);
  });

  it('works on hexes and without a grid', () => {
    for (const kind of ['hex', 'none'] as const) {
      const b = createBoard({ gameId: 'x', width: 12, depth: 12, grid: { kind }, now: 1 });
      const at = snap(kind, 1, { x: 3.5, z: 3.5 });
      const hero = token('hero', at.x, at.z);
      const s = scene(b, hero);
      const reach = reachOf(s, hero, moveOptionsFor(s, hero, rules));
      const goal = snap(kind, 1, { x: 7.5, z: 3.5 });
      const node = reach.at(goal);
      expect(node?.cost).toBeGreaterThanOrEqual(15);
      expect(node?.cost).toBeLessThanOrEqual(25);
      expect(node && reach.path(node).length).toBeGreaterThan(1);
    }
  });

  it('finds room for newcomers', () => {
    const b = board();
    const spots = freeSpots(scene(b, token('a', 5.5, 5.5)), { x: 5.5, z: 5.5 }, 1, 5);
    expect(spots).toHaveLength(5);
    expect(new Set(spots.map((p) => `${p.x},${p.z}`)).size).toBe(5);
    expect(spots).not.toContainEqual({ x: 5.5, z: 5.5 });
  });
});

describe('sight', () => {
  const walled = () => {
    let b = board();
    for (let z = 0; z < 12; z++) b = applyPatch(b, { walls: { [`v:6:${z}`]: { kind: 'stone' } } });
    return b;
  };

  it('stops at walls and shut doors, not at windows', () => {
    const b = walled();
    const see = (x: Board) => cellsInView(sightGridOf(x), { x: 3.5, z: 5.5 }, 1.05)[5 * 12 + 8];
    expect(see(b)).toBe(0);
    expect(see(applyPatch(b, { walls: { 'v:6:5': { kind: 'stone', opening: 'window' } } }))).toBe(1);
    expect(see(applyPatch(b, { walls: { 'v:6:5': { kind: 'stone', opening: 'door', state: 'closed' } } }))).toBe(0);
    expect(see(applyPatch(b, { walls: { 'v:6:5': { kind: 'stone', opening: 'door', state: 'open' } } }))).toBe(1);
    expect(see(applyPatch(b, { walls: { 'v:6:5': { kind: 'stone', opening: 'door', state: 'open', secret: true } } }))).toBe(0);
  });

  it('is limited by darkness, light and night sight', () => {
    const b = applyPatch(board(20, 20), { meta: { ambience: { time: 'underground', weather: 'clear', table: 'slate' } } });
    const hero = token('hero', 3.5, 3.5);
    const dark = tokenView(scene(b, hero), hero, rules);
    expect(dark[3 * 20 + 4]).toBe(1);
    expect(dark[3 * 20 + 10]).toBe(0);
    const elf = token('elf', 3.5, 3.5, { stats: { vitals: [], speeds: {}, darkvision: 60 } });
    expect(tokenView(scene(b, elf), elf, rules)[3 * 20 + 10]).toBe(1);
    const lit = applyPatch(b, { props: { t: makeProp('brazier', { x: 10.5, z: 3.5 }, { id: 't' }) } });
    expect(lightLevels(scene(lit, hero))[3 * 20 + 10]).toBe(2);
    expect(tokenView(scene(lit, hero), hero, rules)[3 * 20 + 10]).toBe(1);
    const out = applyPatch(lit, { props: { t: { ...lit.props.t, state: 'out' } } });
    expect(tokenView(scene(out, hero), hero, rules)[3 * 20 + 10]).toBe(0);
  });

  it('gives cover behind low walls and hides behind high ones', () => {
    const a = token('a', 2.5, 5.5);
    const c = token('c', 7.5, 5.5);
    expect(coverBetween(scene(board(), a, c), a, c)).toBe('none');
    expect(coverBetween(scene(walled(), a, c), a, c)).toBe('full');
    const boulder = applyPatch(board(), { props: { r: makeProp('boulder', { x: 6.4, z: 5.5 }, { id: 'r', scale: 0.7 }) } });
    expect(['half', 'most']).toContain(coverBetween(scene(boulder, a, c), a, c));
  });

  it('looks over a cliff only from the top', () => {
    let b = board();
    b = applyPatch(b, sculptHeight(b, rectCells(b, { x: 0, z: 0, width: 6, depth: 12 }), 'level', { level: 8 }));
    const down = cellsInView(sightGridOf(b), { x: 5.5, z: 5.5 }, 4 + 1.05);
    expect(down[5 * 12 + 10]).toBe(1);
    const up = cellsInView(sightGridOf(b), { x: 7.5, z: 5.5 }, 1.05);
    expect(up[5 * 12 + 2]).toBe(0);
  });
});

describe('areas', () => {
  it('has the shape it says', () => {
    const cone = { shape: 'cone' as const, x: 0, z: 0, facing: 0, size: 4 };
    expect(areaContains(cone, { x: 0, z: 3 })).toBe(true);
    expect(areaContains(cone, { x: 1.4, z: 3 })).toBe(true);
    expect(areaContains(cone, { x: 2, z: 3 })).toBe(false);
    expect(areaContains(cone, { x: 0, z: -1 })).toBe(false);
    const line = { shape: 'line' as const, x: 0, z: 0, facing: Math.PI / 2, size: 6, width: 1 };
    expect(areaContains(line, { x: 5, z: 0.4 })).toBe(true);
    expect(areaContains(line, { x: 5, z: 0.8 })).toBe(false);
  });

  it('does not reach through walls and finds the figures inside', () => {
    let b = board();
    for (let z = 0; z < 12; z++) b = applyPatch(b, { walls: { [`v:6:${z}`]: { kind: 'stone' } } });
    const blast = { shape: 'circle' as const, x: 5, z: 6, facing: 0, size: 4 };
    const cells = areaCells(b, blast);
    expect(cells.every((i) => i % 12 < 6)).toBe(true);
    const s = scene(b, token('near', 3.5, 6.5), token('behind', 7.5, 6.5), token('far', 0.5, 0.5));
    expect(tokensIn(s, blast).map((t) => t.id)).toEqual(['near']);
    expect(tokensIn(s, blast, { throughWalls: true }).map((t) => t.id)).toEqual(['near', 'behind']);
  });
});
