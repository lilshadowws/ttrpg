/**
 * How each game wants its board set up. The rules data has the details; this is the little the board must
 * know at once and on the authority, where the rules may not be loaded.
 */

import type { GridKind, TableRules } from './types';

export interface BoardProfile {
  grid: GridKind;
  /** Whether the lines are drawn from the start. */
  gridVisible: boolean;
  /**
   * speed: each figure has feet to spend on its turn.
   * bands: a move goes as far as one named range, and farther takes a roll.
   */
  movement: 'speed' | 'bands';
  /** For `bands`: feet that a move may cover without a roll, and what the game calls that. */
  freeMove?: { feet: number; label: string; beyond: string };
  opportunityAttacks: boolean;
  /** A figure at 0 rolls to stay alive. */
  deathSaves: boolean;
  /** Holding on to a spell takes a save after damage. */
  concentration: boolean;
  /** What a figure can spend once in each turn or round, shown as marks. */
  marks: readonly ('action' | 'bonus' | 'reaction')[];
  /** Dash, dodge and disengage are things you can do on a turn. */
  maneuvers: boolean;
  /** Everything one attack does counts as a single hit, measured against thresholds. */
  oneHit?: boolean;
  /** What the target of a hit may roll to get out of its way. */
  evades?: readonly { label: string; trait: string; rollType: string }[];
  /** Foes at 0 are gone; heroes at 0 are down. */
  rules: Partial<TableRules>;
}

const FIFTH: BoardProfile = {
  grid: 'square',
  gridVisible: true,
  movement: 'speed',
  opportunityAttacks: true,
  deathSaves: true,
  concentration: true,
  marks: ['action', 'bonus', 'reaction'],
  maneuvers: true,
  rules: { diagonals: 'equal', limitMoves: true, turnLock: true, foeHealth: 'words' },
};

const PROFILES: Record<string, BoardProfile> = {
  'dnd5e-2024': FIFTH,
  'dnd5e-2014': FIFTH,
  daggerheart: {
    grid: 'square',
    gridVisible: false,
    movement: 'bands',
    freeMove: { feet: 30, label: 'Close', beyond: 'Moving farther than Close takes an Agility roll.' },
    oneHit: true,
    opportunityAttacks: false,
    deathSaves: false,
    concentration: false,
    marks: [],
    maneuvers: false,
    rules: { diagonals: 'true', limitMoves: false, turnLock: false, foeHealth: 'words' },
  },
  'twilight-sword': {
    grid: 'square',
    gridVisible: false,
    movement: 'bands',
    freeMove: { feet: 25, label: 'Near', beyond: 'Going farther than Near uses your action to dash.' },
    opportunityAttacks: false,
    deathSaves: false,
    concentration: false,
    marks: ['action'],
    maneuvers: false,
    evades: [
      { label: 'Dodge', trait: 'agility', rollType: 'dodge' },
      { label: 'Parry', trait: 'strength', rollType: 'parry' },
    ],
    rules: { diagonals: 'true', limitMoves: false, turnLock: true, foeHealth: 'bar' },
  },
};

const OTHER: BoardProfile = {
  grid: 'square',
  gridVisible: true,
  movement: 'speed',
  opportunityAttacks: false,
  deathSaves: false,
  concentration: false,
  marks: [],
  maneuvers: false,
  rules: { diagonals: 'equal', limitMoves: false, turnLock: false, foeHealth: 'words' },
};

export function boardProfile(gameId: string): BoardProfile {
  return PROFILES[gameId] ?? OTHER;
}
