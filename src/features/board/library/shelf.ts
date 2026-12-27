/** All boards somebody can choose from: ready ones, empty ones, those that are made anew each time, and their own. */

import { collection } from '@/core/storage';
import { randomSeed, seedFrom } from '@/core/random';
import { copyBoard, readBoard } from '../model/board';
import type { Board } from '../model/types';
import { MAKERS } from '../makers';
import { BLANKS, drawPreset, PRESET_GROUPS, suits, type Preset } from '../presets';

export type ShelfKind = 'own' | 'ready' | 'maker' | 'blank';

/** One board on the shelf, before anybody has drawn it. */
export interface ShelfBoard {
  /** Unique on the shelf. */
  key: string;
  kind: ShelfKind;
  /** Id of the preset or of the saved board. */
  id: string;
  name: string;
  summary: string;
  tags: readonly string[];
  width: number;
  depth: number;
  updatedAt: number;
  /** Heading it stands under. */
  group: string;
  /** Has pieces that can fall another way each time. */
  shuffles: boolean;
  /** Draws it, or copies the saved one. The board has its own id. */
  make(seed?: number): Board;
}

export function shelfOfPreset(preset: Preset, gameId: string, kind: ShelfKind, group: string): ShelfBoard {
  return {
    key: `${kind}:${preset.id}`,
    kind,
    id: preset.id,
    name: preset.name,
    summary: preset.summary,
    tags: preset.tags,
    width: preset.width,
    depth: preset.depth,
    updatedAt: 0,
    group,
    shuffles: kind !== 'blank',
    make: (seed = kind === 'maker' ? randomSeed() : seedFrom(preset.id)) => drawPreset(preset, gameId, seed),
  };
}

export function shelfOfBoard(board: Board): ShelfBoard {
  return {
    key: `own:${board.id}`,
    kind: 'own',
    id: board.id,
    name: board.name,
    summary: board.description ?? '',
    tags: board.tags ?? [],
    width: board.width,
    depth: board.depth,
    updatedAt: board.updatedAt,
    group: 'Your boards',
    shuffles: false,
    make: () => copyBoard(board),
  };
}

export const readyShelf = (gameId: string): ShelfBoard[] =>
  PRESET_GROUPS.flatMap(({ label, presets }) => presets.filter((one) => suits(one, gameId)).map((preset) => shelfOfPreset(preset, gameId, 'ready', label)));
export const makerShelf = (gameId: string): ShelfBoard[] =>
  MAKERS.filter((one) => suits(one, gameId)).map((preset) => shelfOfPreset(preset, gameId, 'maker', 'Made new each time'));
export const blankShelf = (gameId: string): ShelfBoard[] => BLANKS.map((preset) => shelfOfPreset(preset, gameId, 'blank', 'Empty, to draw on'));

/** Saved boards that were made for this game, newest first. Broken ones are left out. */
export function ownShelf(boards: readonly Board[], gameId: string): ShelfBoard[] {
  return boards
    .filter((board) => board.gameId === gameId)
    .flatMap((board) => readable(board) ?? [])
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(shelfOfBoard);
}

/** A saved board, or null when it is broken or from a newer version of the app. */
export function readable(board: Board): Board | null {
  try {
    // Reading a file gives a board a new id, and this one keeps its own.
    return { ...readBoard(board), id: board.id, createdAt: board.createdAt, updatedAt: board.updatedAt };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ search */

/** Words that lead to the same kind of place, though not to exactly the same one. */
const KIN: readonly (readonly string[])[] = [
  ['forest', 'wood', 'woods', 'trees', 'grove', 'jungle', 'clearing', 'nature', 'wilderness'],
  ['tavern', 'inn', 'bar', 'pub', 'interior', 'house'],
  ['graveyard', 'cemetery', 'graves', 'undead'],
  ['crypt', 'tomb', 'undead', 'catacombs', 'dungeon', 'underground'],
  ['cave', 'cavern', 'tunnel', 'mine', 'underground', 'grotto'],
  ['dungeon', 'corridor', 'prison', 'trap', 'vault', 'underground'],
  ['castle', 'keep', 'fortress', 'gate', 'wall', 'courtyard', 'hall', 'throne'],
  ['hall', 'feast', 'banquet', 'ballroom', 'throne', 'court'],
  ['town', 'city', 'village', 'street', 'market', 'square', 'festival'],
  ['temple', 'shrine', 'ritual', 'cult', 'altar', 'church', 'chapel', 'sacred'],
  ['ruin', 'ruins', 'ancient', 'temple'],
  ['swamp', 'marsh', 'bog', 'fen', 'fog', 'corrupted'],
  ['river', 'crossing', 'bridge', 'ford', 'stream', 'water'],
  ['coast', 'beach', 'sea', 'harbor', 'harbour', 'ship', 'docks', 'island', 'sand', 'water'],
  ['ship', 'sea', 'deck', 'boat', 'harbour', 'harbor'],
  ['desert', 'sand', 'dunes', 'oasis'],
  ['snow', 'ice', 'winter', 'frozen', 'glacier'],
  ['volcano', 'lava', 'fire', 'forge'],
  ['mountain', 'cliff', 'climb', 'rocks', 'pass'],
  ['road', 'meadow', 'field', 'path', 'ambush', 'travel', 'farm', 'windmill'],
  ['camp', 'bonfire', 'wilderness', 'frontier', 'bandits'],
  ['workshop', 'laboratory', 'machine', 'factory', 'study', 'magic'],
  ['library', 'study', 'books', 'school', 'magic'],
  ['arena', 'duel', 'pit', 'battlefield', 'boss'],
  ['battlefield', 'siege', 'defense', 'war'],
  ['sky', 'clouds', 'floating', 'astral', 'planes'],
];

/** How well a board fits some words. 0 is not at all. */
export function fitOf(board: Pick<ShelfBoard, 'name' | 'summary' | 'tags'>, words: readonly string[]): number {
  let score = 0;
  const text = `${board.name} ${board.summary}`.toLowerCase();
  words.forEach((raw, i) => {
    const word = raw.trim().toLowerCase();
    if (!word) return;
    // What a scene names first matters most.
    const weight = 1 / (1 + i * 0.25);
    const place = board.tags.indexOf(word);
    if (place >= 0) score += weight * (3 - Math.min(place, 6) * 0.15);
    else if (text.includes(word)) score += weight * 1.5;
    else {
      const kin = KIN.reduce((most, group) => (group.includes(word) ? Math.max(most, board.tags.filter((tag) => group.includes(tag)).length) : most), 0);
      if (kin) score += weight * Math.min(1, 0.4 + kin * 0.2);
    }
  });
  return score;
}

/** Everything that contains the typed words, best first. */
export function searchShelf(shelf: readonly ShelfBoard[], query: string): ShelfBoard[] {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (!words.length) return [...shelf];
  return shelf
    .map((board) => {
      const text = `${board.name} ${board.summary} ${board.tags.join(' ')}`.toLowerCase();
      const hits = words.filter((word) => text.includes(word)).length;
      return { board, score: hits === words.length ? 10 + fitOf(board, words) : 0 };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ board }) => board);
}

export interface FoundBoard extends ShelfBoard {
  score: number;
}

/**
 * Boards that fit words like "tavern" or "graveyard", best first: own boards and ready ones. Always finds
 * something, so that a scene never stands without a place.
 */
export async function findBoards(gameId: string, tags: readonly string[], limit = 4): Promise<FoundBoard[]> {
  const own = ownShelf(await collection<Board>('boards').list(), gameId);
  const all = [...own, ...readyShelf(gameId)].map((board) => ({ ...board, score: fitOf(board, tags) + (board.kind === 'own' ? 0.4 : 0) }));
  const fitting = all.filter((board) => board.score >= (tags.length ? 0.45 : 0)).sort((a, b) => b.score - a.score);
  return (fitting.length ? fitting : all).slice(0, limit);
}
