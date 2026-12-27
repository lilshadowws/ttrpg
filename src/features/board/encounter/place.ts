/** Turns drawings, creatures and characters into scenes and figures. */

import { newId } from '@/core/ids';
import type { Character } from '@/core/types/character';
import type { FigureSpec } from '@/figures/types';
import type { DerivedSheet, Entity, Size, Vital } from '@/rules/types';
import { clampTo, snap } from '../model/grid';
import { freeSpots } from '../model/movement';
import type { Board, Id, Point, Scene, Side, Speeds, Token, TokenStats, TokenVital } from '../model/types';
import { daylight } from '../model/sight';

const CELLS: Record<Size, number> = { tiny: 0.5, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4 };

export function sizeInCells(size: Size): number {
  return CELLS[size] ?? 1;
}

function shortVital(vital: Vital): TokenVital {
  const { id, label, max, start, style, display, color } = vital;
  return { id, label, max, start, style, display, color };
}

interface StatLike {
  id: string;
  label: string;
  value: string;
}

const firstNumber = (text: string | undefined): number | undefined => {
  const match = text?.match(/-?\d+/);
  return match ? Number(match[0]) : undefined;
};

const words = (text: string | undefined): string[] | undefined => {
  const list = text
    ?.split(/[,;]|\band\b/)
    .map((word) => word.trim().toLowerCase())
    .filter((word) => word && word !== 'none' && word !== '-' && word !== '—');
  return list?.length ? list : undefined;
};

/** Finds a stat by any of the ids or words that the games use for it. */
function stat(stats: readonly StatLike[], ...ids: string[]): StatLike | undefined {
  return stats.find((entry) => ids.includes(entry.id)) ?? stats.find((entry) => ids.includes(entry.label.toLowerCase()));
}

function statsFrom(
  vitals: readonly Vital[],
  stats: readonly StatLike[],
  speedFeet: number,
  extra: Record<string, number> = {},
): TokenStats {
  const out: TokenStats = { vitals: vitals.map(shortVital), speeds: { walk: speedFeet } };
  const defence = stat(stats, 'ac', 'armor-class', 'armour-class', 'evasion', 'difficulty', 'defence', 'defense');
  const value = firstNumber(defence?.value);
  if (defence && value !== undefined) out.defence = { label: defence.label, value };
  const speeds: Speeds = out.speeds;
  for (const [mode, feet] of Object.entries(extra)) {
    if (mode === 'fly' || mode === 'swim' || mode === 'climb' || mode === 'burrow' || mode === 'walk') {
      if (feet > 0 || mode === 'walk') speeds[mode] = feet;
    }
  }
  const initiative = firstNumber(stat(stats, 'initiative')?.value);
  if (initiative !== undefined) out.initiative = initiative;
  const thresholds = stat(stats, 'thresholds', 'damage-thresholds')?.value.match(/\d+/g)?.map(Number);
  if (thresholds && thresholds.length >= 2) out.thresholds = { major: thresholds[0], severe: thresholds[1] };
  else {
    const major = firstNumber(stat(stats, 'major')?.value);
    const severe = firstNumber(stat(stats, 'severe')?.value);
    if (major !== undefined && severe !== undefined) out.thresholds = { major, severe };
  }
  const soak = firstNumber(stat(stats, 'soak', 'armour', 'armor')?.value);
  if (soak && !out.thresholds && defence?.id !== 'armor' && defence?.id !== 'armour') out.soak = soak;
  if (vitals.some((vital) => vital.id === 'str' && vital.style === 'pool')) out.overflow = 'str';
  const resist = words(stat(stats, 'resistances', 'resistance', 'damage-resistances')?.value);
  if (resist) out.resist = resist;
  const immune = words(stat(stats, 'immunities', 'immunity', 'damage-immunities')?.value);
  if (immune) out.immune = immune;
  const vulnerable = words(stat(stats, 'vulnerabilities', 'vulnerability', 'damage-vulnerabilities')?.value);
  if (vulnerable) out.vulnerable = vulnerable;
  const senses = stats.find((entry) => /darkvision|night/i.test(`${entry.id} ${entry.label} ${entry.value}`));
  const night = senses?.value.match(/darkvision\D*(\d+)/i)?.[1] ?? (senses?.id === 'darkvision' ? senses.value : undefined);
  const range = firstNumber(night);
  if (range) out.darkvision = range;
  return out;
}

export function statsFromEntity(entity: Entity): TokenStats {
  const stats = statsFrom(entity.vitals, entity.stats, entity.speedFeet, entity.speeds);
  const reach = Math.max(0, ...entity.actions.filter((a) => a.kind !== 'trait').map((a) => a.reachFeet ?? 0));
  if (reach > 5) stats.reach = reach;
  const { turnsPerRound } = entity as Entity & { turnsPerRound?: number };
  if (turnsPerRound && turnsPerRound > 1) stats.turns = turnsPerRound;
  return stats;
}

export function statsFromSheet(sheet: DerivedSheet): TokenStats {
  return statsFrom(sheet.vitals, sheet.stats, sheet.speedFeet);
}

export function figureOf(entity: Entity): FigureSpec {
  return { builder: 'creature', params: { id: entity.id, name: entity.name, hint: entity.model } };
}

export interface PlaceOptions {
  side?: Side;
  facing?: number;
  hidden?: boolean;
  /** Written after the name when there are several of a kind. */
  number?: number;
  name?: string;
  now?: number;
  notes?: string;
}

export function tokenFromEntity(entity: Entity, at: Point, options: PlaceOptions = {}): Token {
  const stats = statsFromEntity(entity);
  const vitals: Record<string, number> = {};
  for (const vital of stats.vitals) vitals[vital.id] = vital.start;
  const token: Token = {
    id: newId(),
    name: options.name ?? (options.number ? `${entity.name} ${options.number}` : entity.name),
    kind: 'creature',
    entityId: entity.id,
    side: options.side ?? 'foe',
    x: at.x,
    z: at.z,
    facing: options.facing ?? 0,
    size: entity.size === 'tiny' ? 0.5 : Math.max(1, entity.squares),
    figure: figureOf(entity),
    stats,
    vitals,
    conditions: {},
    status: 'up',
    turn: { moved: 0 },
    addedAt: options.now ?? Date.now(),
  };
  if (entity.homebrew) token.entity = entity;
  if (options.hidden) token.visibility = 'gm';
  if (options.notes) token.notes = options.notes;
  // Things that hardly walk are in the air from the start.
  if ((stats.speeds.fly ?? 0) > 0 && (stats.speeds.walk ?? 0) <= 10) token.lift = 1;
  return token;
}

export function tokenFromCharacter(
  character: Character,
  sheet: DerivedSheet | undefined,
  at: Point,
  options: PlaceOptions = {},
): Token {
  return {
    id: newId(),
    name: character.name,
    kind: 'character',
    characterId: character.id,
    side: options.side ?? 'party',
    x: at.x,
    z: at.z,
    facing: options.facing ?? 0,
    size: sheet ? sizeInCells(sheet.size) : 1,
    color: character.color,
    stats: sheet ? statsFromSheet(sheet) : { vitals: [], speeds: { walk: 30 } },
    vitals: {},
    conditions: {},
    status: 'up',
    turn: { moved: 0 },
    addedAt: options.now ?? Date.now(),
  };
}

/** The next free number for a kind of creature: "Goblin 3". */
export function nextNumber(tokens: Iterable<Token>, entityId: string): number {
  let highest = 0;
  let any = 0;
  for (const token of tokens) {
    if (token.entityId !== entityId) continue;
    any++;
    const n = Number(token.name.match(/(\d+)$/)?.[1] ?? 1);
    highest = Math.max(highest, n);
  }
  return any ? highest + 1 : 1;
}

/** Puts a drawing on the table, with the creatures that were planned for it. */
export function sceneFromBoard(board: Board, entities: ReadonlyMap<string, Entity>, now = Date.now()): Scene {
  const counts = new Map<string, number>();
  for (const entry of Object.values(board.roster)) counts.set(entry.entityId, (counts.get(entry.entityId) ?? 0) + 1);
  const numbers = new Map<string, number>();
  const tokens: Record<Id, Token> = {};
  for (const entry of Object.values(board.roster)) {
    const entity = entities.get(entry.entityId);
    if (!entity) continue;
    const several = (counts.get(entry.entityId) ?? 0) > 1;
    const number = (numbers.get(entry.entityId) ?? 0) + 1;
    numbers.set(entry.entityId, number);
    const token = tokenFromEntity(entity, entry, {
      side: entry.side,
      facing: entry.facing,
      hidden: entry.hidden,
      ...(entry.name ? { name: entry.name } : several ? { number } : {}),
      ...(entry.notes ? { notes: entry.notes } : {}),
      now,
    });
    const spot = clampTo(board, token.size, snap(board.grid.kind, token.size, entry));
    token.x = spot.x;
    token.z = spot.z;
    tokens[token.id] = token;
  }
  return {
    id: newId(),
    name: board.name,
    board,
    tokens,
    effects: {},
    // Dark places are explored step by step; open ones lie in full view.
    fog: { enabled: daylight(board) === 0, mode: 'sight', seen: '0'.repeat(board.width * board.depth) },
    beats: [],
    addedAt: now,
  };
}

/** Good places for newcomers: the marked start, or the free ground closest to it. */
export function startSpots(scene: Scene, count: number, size = 1): Point[] {
  const { board } = scene;
  const starts = board.starts.length ? board.starts : [{ x: board.width / 2, z: board.depth - 2 }];
  const middle = {
    x: starts.reduce((sum, p) => sum + p.x, 0) / starts.length,
    z: starts.reduce((sum, p) => sum + p.z, 0) / starts.length,
  };
  return freeSpots(scene, middle, size, count);
}
