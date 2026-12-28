/** What an empty board can come with, so that nobody has to start from nothing: a shape, roads and rivers, hills, trees. */

import { seeded } from '@/core/random';
import { applyPatch, resizeBoard } from '../model/board';
import { scatterProps } from '../model/edit';
import { cellIndex } from '../model/grid';
import { cutOut, drawMound, drawPath, shapeCells, type PathKindId, type PathOptions } from '../model/paths';
import { fbm2 } from '../model/rng';
import { terrainByCode, terrainCode, VOID, type TerrainId } from '../model/terrain';
import type { Board, Point } from '../model/types';

export type BlankShape = 'box' | 'round' | 'island' | 'sky';
export type BlankFeature = 'road' | 'crossroads' | 'river' | 'lake' | 'hills' | 'ravine';
export type BlankGrowth = 'none' | 'some' | 'much';

export interface BlankOptions {
  width: number;
  depth: number;
  shape: BlankShape;
  /** Left out: what the empty board is made of. */
  ground?: TerrainId;
  features: readonly BlankFeature[];
  growth: BlankGrowth;
}

export const BLANK_SIZES: readonly { id: string; name: string; help: string; width: number; depth: number }[] = [
  { id: 'small', name: 'Small', help: 'A room or a short fight', width: 16, depth: 12 },
  { id: 'medium', name: 'Medium', help: 'Room to move around each other', width: 28, depth: 20 },
  { id: 'large', name: 'Large', help: 'A village or a long chase', width: 44, depth: 32 },
  { id: 'huge', name: 'Huge', help: 'A battlefield, for a strong computer', width: 72, depth: 48 },
];

export const BLANK_SHAPES: readonly { value: BlankShape; label: string }[] = [
  { value: 'box', label: 'Square' },
  { value: 'round', label: 'Round' },
  { value: 'island', label: 'Island' },
  { value: 'sky', label: 'In the sky' },
];

export const BLANK_FEATURES: readonly { id: BlankFeature; name: string }[] = [
  { id: 'road', name: 'Road' },
  { id: 'crossroads', name: 'Crossroads' },
  { id: 'river', name: 'River' },
  { id: 'lake', name: 'Lake' },
  { id: 'hills', name: 'Hills' },
  { id: 'ravine', name: 'Ravine' },
];

/** Things that suit each kind of ground. */
const GROWS: Partial<Record<TerrainId, readonly string[]>> = {
  grass: ['oak', 'birch', 'bush', 'rock'],
  meadow: ['oak', 'blossom-tree', 'bush', 'flowers'],
  'dry-grass': ['oak', 'bush', 'rock', 'tall-grass'],
  forest: ['oak', 'pine', 'ferns', 'log'],
  jungle: ['palm', 'ferns', 'bush'],
  leaves: ['autumn-tree', 'bush', 'log'],
  moss: ['oak', 'rock', 'ferns'],
  sand: ['palm', 'cactus', 'rock'],
  snow: ['snow-pine', 'snow-pine', 'rock', 'dead-tree'],
  ice: ['icicles', 'rock'],
  rock: ['boulder', 'rock', 'spire'],
  dirt: ['rock', 'dead-tree', 'bush'],
  gravel: ['rock', 'boulder'],
  cave: ['stalagmites', 'rock', 'mushrooms', 'crystals'],
  swamp: ['willow', 'tall-grass'],
  mud: ['willow', 'tall-grass', 'dead-tree'],
  ash: ['dead-tree', 'obsidian', 'rock'],
  scorched: ['dead-tree', 'obsidian', 'rock'],
  blight: ['dead-tree', 'thorns', 'bones'],
  crystal: ['crystals', 'crystal-tree'],
  fungus: ['giant-mushroom', 'mushrooms'],
  flagstone: ['pillar', 'broken-pillar', 'rubble'],
  cobble: ['crates', 'barrel', 'rubble'],
  sandstone: ['pillar', 'broken-pillar', 'urn'],
  marble: ['pillar', 'urn'],
};

/** Which road and which river belong to a ground. */
const ROADS: Partial<Record<TerrainId, PathKindId>> = { sand: 'trail', snow: 'trail', rock: 'gravel', cave: 'gravel', dirt: 'old-road', gravel: 'old-road', swamp: 'boards', mud: 'boards', ice: 'boards', flagstone: 'carpet', marble: 'carpet', sandstone: 'carpet', astral: 'boards' };
const RIVERS: Partial<Record<TerrainId, PathKindId>> = { snow: 'frozen', ash: 'lava', scorched: 'lava', blight: 'acid', swamp: 'bog', mud: 'bog' };

const DENSITY: Record<BlankGrowth, number> = { none: 0, some: 0.16, much: 0.5 };

/** The same options and the same seed always give the same board. */
export function dressBlank(blank: Board, options: BlankOptions, seed: number): Board {
  const rng = seeded(seed);
  let board = options.width === blank.width && options.depth === blank.depth ? blank : resizeBoard(blank, options.width, options.depth);
  const { width: w, depth: d } = board;
  const draw = (patch: Parameters<typeof applyPatch>[1]) => (board = applyPatch(board, patch));
  if (options.ground) board = { ...board, ground: new Array<number>(w * d).fill(terrainCode(options.ground)) };
  const main = terrainByCode(board.ground[0]).id as TerrainId;
  const has = (feature: BlankFeature) => options.features.includes(feature);
  const between = (low: number, high: number) => low + rng() * (high - low);
  const path = (points: Point[], change: Partial<PathOptions> & { kind: PathKindId }) => draw(drawPath(board, points, { width: 2, winding: 0.35, side: 'none', even: true, bridge: true, seed: Math.floor(rng() * 1e6), ...change }));
  // Large boards get wider roads and rivers.
  const wide = Math.max(1, Math.round(Math.min(w, d) / 12));

  if (has('hills')) {
    const count = Math.max(2, Math.round((w * d) / 260));
    for (let i = 0; i < count; i++) {
      const [rw, rd] = [Math.round(between(0.22, 0.42) * Math.min(w, 40)), Math.round(between(0.25, 0.45) * Math.min(d, 32))];
      const rect = { x: Math.round(between(0, w - rw)), z: Math.round(between(0, d - rd)), width: Math.max(4, rw), depth: Math.max(4, rd) };
      draw(drawMound(board, shapeCells(board, rect, 'cave', Math.floor(rng() * 1e6)), Math.floor(between(2, 5))));
    }
  }
  if (has('ravine')) path([{ x: between(0.05, 0.25) * w, z: 0 }, { x: between(0.2, 0.4) * w, z: d * 0.5 }, { x: between(0.05, 0.3) * w, z: d }], { kind: 'ravine', width: wide + 2 });
  if (has('lake')) {
    const [lw, ld] = [Math.max(5, Math.round(w * between(0.3, 0.42))), Math.max(5, Math.round(d * between(0.35, 0.5)))];
    const rect = { x: Math.round(w * 0.56 - lw * 0.1), z: Math.round(d * between(0.06, 0.2)), width: lw, depth: ld };
    const lake = shapeCells(board, rect, 'cave', Math.floor(rng() * 1e6));
    const deep = new Set(shapeCells(board, { x: rect.x + 1, z: rect.z + 1, width: lw - 2, depth: ld - 2 }, 'cave', Math.floor(rng() * 1e6)).map((c) => cellIndex(board, c.x, c.z)));
    const level = Math.min(...lake.map((c) => board.height[cellIndex(board, c.x, c.z)]));
    const hot = RIVERS[main] === 'lava';
    draw({
      ground: Object.fromEntries(lake.map((c) => [cellIndex(board, c.x, c.z), terrainCode(hot ? 'lava' : main === 'snow' || main === 'ice' ? 'ice' : deep.has(cellIndex(board, c.x, c.z)) ? 'deep-water' : 'shallows')])),
      height: Object.fromEntries(lake.map((c) => [cellIndex(board, c.x, c.z), level])),
    });
  }
  if (has('river')) path([{ x: between(0.3, 0.5) * w, z: 0 }, { x: between(0.35, 0.65) * w, z: d * 0.5 }, { x: between(0.45, 0.75) * w, z: d }], { kind: RIVERS[main] ?? 'river', width: wide + 1, winding: 0.6 });
  const road = ROADS[main] ?? 'gravel';
  if (has('road') || has('crossroads')) path([{ x: 0, z: between(0.5, 0.75) * d }, { x: w * 0.5, z: between(0.5, 0.65) * d }, { x: w, z: between(0.4, 0.75) * d }], { kind: road, width: Math.max(2, wide) });
  if (has('crossroads')) path([{ x: between(0.15, 0.4) * w, z: 0 }, { x: w * 0.42, z: d * 0.55 }, { x: between(0.2, 0.45) * w, z: d }], { kind: road, width: Math.max(2, wide) });

  if (options.shape !== 'box') {
    const rect = { x: 0, z: 0, width: w, depth: d };
    draw(cutOut(board, shapeCells(board, rect, options.shape === 'round' ? 'round' : 'cave', Math.floor(rng() * 1e6))));
  }
  if (options.growth !== 'none') {
    const kinds = GROWS[main] ?? ['rock', 'rubble'];
    const starts = board.starts;
    // It grows in groups with open ground between them, never on the road and never where the heroes stand.
    const cells: Point[] = [];
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        const code = board.ground[cellIndex(board, x, z)];
        if (code !== terrainCode(main) || starts.some((p) => Math.hypot(p.x - x - 0.5, p.z - z - 0.5) < 2.5)) continue;
        if (fbm2(x / 6, z / 6, seed % 9973, 3) > (options.growth === 'much' ? 0.38 : 0.46)) cells.push({ x, z });
      }
    draw(scatterProps(board, cells, kinds, { density: DENSITY[options.growth] * 2, seed: Math.floor(rng() * 1e9) }));
  }
  if (options.shape === 'island' || options.shape === 'sky') board = { ...board, ambience: { ...board.ambience, table: options.shape === 'sky' ? 'sky' : 'sea' } };
  return { ...board, starts: startsFor(board) };
}

/** Five places next to each other near the lower edge, on dry level ground. */
function startsFor(board: Board): Point[] {
  const { width: w, depth: d } = board;
  const free = (x: number, z: number) => {
    if (x < 0 || z < 0 || x >= w || z >= d) return false;
    const i = cellIndex(board, x, z);
    const terrain = terrainByCode(board.ground[i]);
    return board.ground[i] !== VOID && !terrain.liquid;
  };
  if (!board.starts.length && !board.ground.some((code) => code !== VOID)) return [];
  const taken = new Set(Object.values(board.props).map((prop) => `${Math.floor(prop.x)},${Math.floor(prop.z)}`));
  const middle = { x: w / 2, z: d - Math.min(4, d * 0.2) };
  const spots: Point[] = [];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) if (free(x, z) && !taken.has(`${x},${z}`)) spots.push({ x: x + 0.5, z: z + 0.5 });
  const first = [...spots].sort((a, b) => Math.hypot(a.x - middle.x, a.z - middle.z) - Math.hypot(b.x - middle.x, b.z - middle.z))[0];
  if (!first) return [];
  const level = board.height[cellIndex(board, Math.floor(first.x), Math.floor(first.z))];
  return spots
    .filter((p) => Math.abs(board.height[cellIndex(board, Math.floor(p.x), Math.floor(p.z))] - level) <= 1)
    .sort((a, b) => Math.hypot(a.x - first.x, a.z - first.z) - Math.hypot(b.x - first.x, b.z - first.z))
    .slice(0, 5);
}
