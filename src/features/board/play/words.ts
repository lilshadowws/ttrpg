/** Distances, health and turns in the words of the chosen game. */

import type { PlayRules, Ruleset } from '@/rules/types';
import { boardProfile } from '../model/games';
import { gridDistance } from '../model/grid';
import { surfaceY } from '../model/props';
import type { Board, Scene, TableRules, Token } from '../model/types';

type Ranges = PlayRules['grid']['ranges'];

/** The named range a distance falls in, such as "Close". */
export function rangeOf(feet: number, ranges: Ranges): Ranges[number] | undefined {
  return ranges.find((range) => feet <= range.feet + 0.01) ?? ranges.at(-1);
}

/** "25 ft", or "Close" in games that measure in words. */
export function distanceWords(feet: number, ruleset: Pick<Ruleset, 'play' | 'meta'>): string {
  const round = Math.round(feet);
  if (boardProfile(ruleset.meta.id).movement === 'speed') return `${round} ft`;
  const { ranges, feetPerSquare } = ruleset.play.grid;
  const squares = Math.max(0, Math.round(feet / feetPerSquare));
  const range = rangeOf(feet, ranges);
  const count = `${squares} ${squares === 1 ? 'square' : 'squares'}`;
  return range ? `${range.label}, ${count}` : count;
}

/** Feet between the edges of two figures, counted as the table counts, with height. */
export function feetBetween(scene: Scene, a: Token, b: Token, rules: TableRules): number {
  const { board } = scene;
  const cells = gridDistance(
    board.grid.kind,
    rules.diagonals === 'alternate' ? 'equal' : rules.diagonals,
    { x: a.x, z: a.z, size: a.size, y: surfaceY(board, a) + (a.lift ?? 0) },
    { x: b.x, z: b.z, size: b.size, y: surfaceY(board, b) + (b.lift ?? 0) },
  );
  return Math.max(0, cells) * board.grid.cellFeet;
}

/** How far a text such as "Very Close", "80/320 ft" or "5 feet" reaches, in feet. */
export function reachOfText(text: string | undefined, ranges: Ranges): { normal: number; long?: number } | null {
  if (!text) return null;
  const low = text.toLowerCase();
  const named = [...ranges].sort((a, b) => b.label.length - a.label.length).find((range) => low.includes(range.label.toLowerCase()) || low.includes(range.id));
  if (named) return { normal: named.feet };
  const pair = /(\d+)\s*\/\s*(\d+)/.exec(low);
  if (pair) return { normal: Number(pair[1]), long: Number(pair[2]) };
  const one = /(\d+)\s*(?:-?\s*(?:ft|feet|foot|'))/.exec(low) ?? /^\s*(\d+)\s*$/.exec(low);
  if (one) return { normal: Number(one[1]) };
  return low.includes('melee') || low.includes('touch') || low.includes('reach') ? { normal: 5 } : null;
}

export const HEALTH_WORDS = { fresh: 'unhurt', hurt: 'hurt', bloodied: 'badly hurt', dying: 'nearly down', gone: 'down' } as const;
export const HEALTH_PARTS = { fresh: 1, hurt: 0.8, bloodied: 0.45, dying: 0.18, gone: 0 } as const;

export function signed(value: number): string {
  return value < 0 ? `−${-value}` : `+${value}`;
}

/** Names of places on the board: "C7", like on a map. */
export function cellName(board: Pick<Board, 'width'>, x: number, z: number): string {
  let column = Math.floor(x);
  let letters = '';
  do {
    letters = String.fromCharCode(65 + (column % 26)) + letters;
    column = Math.floor(column / 26) - 1;
  } while (column >= 0);
  return `${letters}${Math.floor(z) + 1}`;
}

/** "Ana, Bo and Cy". A long list ends with how many are left out. */
export function listWords(names: readonly string[], most = 8): string {
  if (names.length < 2) return names[0] ?? '';
  if (names.length > most) return `${names.slice(0, most - 1).join(', ')} and ${names.length - most + 1} more`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
