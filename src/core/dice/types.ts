/**
 * DICE CONTRACT (v1)
 * Public surface of the dice module. Owner: "Build 3D dice roller and trays".
 * Everything that crosses a boundary (sheet, board, storage, network) is plain JSON.
 *
 * In short
 *  - The sheet and the board call `dice.roll(request)` and get a `RollResult` back.
 *  - The dice module never touches character data. It reports `outcome.effects`
 *    (for example "+1 hope for the roller") and the caller applies them.
 *  - Values are decided first with crypto randomness, then the 3D throw is steered so that
 *    the dice physically come to rest on those values. So a `RollResult` is all that has to be
 *    shared or saved: any device that calls `dice.show(result)` ends on the same faces.
 */

import type { GameId } from '@/rules/types';

export type { GameId };

export interface RollRequest {
  /** Stable id, generated when left out. Reusing an id never rolls twice. */
  id?: string;
  /** Whose rules read the roll. */
  gameId: GameId;
  /**
   * What sort of roll it is in that game: 'action', 'reaction', 'attack', 'damage', 'check',
   * 'save', 'initiative', 'death', 'gm' … `dice.kinds(gameId)` lists them with their options.
   * 'formula' rolls plain dice in any game.
   */
  kind: string;
  /** Shown on the tray and in the log, e.g. "Longsword attack". */
  label?: string;
  /** Dice formula for kinds that need one: "2d8+3", "4d6kh3", "1d10[fire]+1d6[cold]". */
  formula?: string;
  /** Flat bonuses with where each comes from: [{ label: 'Agility', value: 2 }]. */
  modifiers?: RollModifier[];
  /** Above 0 is advantage, below 0 disadvantage. Pass the net number, each game reads it its own way. */
  advantage?: number;
  /** DC, AC, Difficulty, Evasion … Leave it out when the GM keeps it secret. */
  target?: number;
  /** Game-specific switches, documented per kind (critRange, proficiency, critical, …). */
  options?: Record<string, string | number | boolean | null>;
  /** The character or board entity that rolls. */
  actorId?: string;
  actorName?: string;
  /** The seat or online player who rolls. Picks whose dice collection and tray are used. */
  playerId?: string;
  /** Who may see the result. The dice module only labels it, the session enforces it. */
  visibility?: 'everyone' | 'gm' | 'roller';
}

export interface RollModifier { label: string; value: number }

export interface RolledDie {
  id: string;
  /** 2 to 120. A percentile roll is two dice: role 'tens' and role 'ones'. */
  sides: number;
  /** Number that counts towards the total. */
  value: number;
  /** What is printed on the face when it is not just the number ("Hope", a rune, a pip). */
  face?: string;
  /** Part this die plays: 'hope', 'fear', 'advantage', 'disadvantage', 'd20', 'damage', 'tens', … */
  role?: string;
  /** Text from [brackets] in the formula, such as a damage type. */
  tag?: string;
  /** False when it was dropped or rerolled away. */
  kept: boolean;
  /** -1 when the die is subtracted (Daggerheart disadvantage). */
  sign: 1 | -1;
  /** 0 for the first throw. Explosions and rerolls land in later waves. */
  wave: number;
  marks?: Array<'dropped' | 'exploded' | 'rerolled' | 'success' | 'failure' | 'critical' | 'fumble'>;
}

export interface RollEffect {
  /** 'hope', 'fear', 'stress', 'hp' … in the vocabulary of the game. */
  resource: string;
  delta: number;
  on: 'actor' | 'gm' | 'target';
  note?: string;
}

export interface RollOutcome {
  /** Stable key: 'critical-success', 'success-hope', 'success-fear', 'failure-hope', 'failure-fear', 'success', 'failure', 'critical-failure', 'total' … */
  key: string;
  /** Undefined when there was no target to compare with. */
  success?: boolean;
  critical?: boolean;
  /** "Success with Hope" */
  title: string;
  /** One sentence on what happens next in this game. */
  detail?: string;
  tone: 'triumph' | 'good' | 'neutral' | 'bad' | 'disaster' | 'hope' | 'fear';
  margin?: number;
  /** For the caller to apply. The dice module never changes a character. */
  effects: RollEffect[];
}

export interface RollResult {
  v: 1;
  id: string;
  request: RollRequest;
  /** What was really rolled, in standard notation. */
  formula: string;
  dice: RolledDie[];
  total: number;
  /** "8 + 11 + 2 Agility" */
  breakdown: string;
  outcome: RollOutcome;
  /** Drives the tumble, so each device shows the same kind of throw. */
  seed: number;
  /** Epoch milliseconds. */
  at: number;
  /** The look of the dice and tray used, so other devices can show them without owning them. */
  look?: RollLook;
}

/** Snapshot of designs. Shapes live in the dice module; treat it as opaque JSON (a few kB). */
export interface RollLook { collection: unknown; tray: unknown }

export interface DiceApi {
  /** Opens the tray, throws, and resolves when the dice lie still (at once when animations are off). */
  roll(request: RollRequest): Promise<RollResult>;
  /** Decides a roll without showing it. No DOM, no WebGL: works on a host, in a worker, in tests. */
  resolve(request: RollRequest): RollResult;
  /** Plays back a roll that was decided elsewhere. Always ends on the values in `result`. */
  show(result: RollResult): Promise<void>;
  /** Fires the moment the values are fixed, before the throw. Send the result to other players here. */
  onDecided(listener: (result: RollResult) => void): () => void;
  /** Fires when the dice lie still. Write the shared log and apply effects here. */
  onSettled(listener: (result: RollResult) => void): () => void;
  /** Roll kinds and their options for a game, for building buttons on a sheet or a board. */
  kinds(gameId: GameId): RollKind[];
}

export interface RollKind { kind: string; label: string; hint: string; needsFormula?: boolean; options?: RollKindOption[] }
export interface RollKindOption { key: string; label: string; type: 'number' | 'boolean' | 'choice'; choices?: string[]; default?: string | number | boolean }

/* ------------------------------------------------------------------------------------------------
 * Saved by the dice module through the shared storage, one record each, all plain JSON with
 * { id, name, createdAt, updatedAt }:
 *   'dice.dies'         single die designs (shape, material, colors, numbers, custom faces)
 *   'dice.collections'  named sets: which design to use for d4, d6 … d20, for roles such as hope and fear
 *   'dice.trays'        tray designs (shape, surface, rim, light, sound)
 *   'dice.macros'       saved rolls (a RollRequest with a name and an icon)
 *   'dice.log'          roll history (RollResult)
 * and one small preference per player: { collectionId, trayId, volume, animation }.
 * ---------------------------------------------------------------------------------------------- */
