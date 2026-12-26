import type { Choices, GameId } from '@/rules/types';
import type { FigureSpec } from '@/figures/types';
import type { StoredDoc } from '../storage/collection';
import type { AssetId } from '../storage/assets';

/**
 * One player character, for any game. Plain JSON.
 *
 *  - `choices` is what was picked in the creator. The rules turn it into every number on the sheet
 *    with ruleset.derive(choices), so derived numbers are never stored.
 *  - `sheet` is what changes while playing: wounds, spent slots, coins, notes.
 *
 * Owner: character creator. Add fields here freely, and keep old saves readable.
 */
export interface Character extends StoredDoc {
  v: 1;
  gameId: GameId;
  pronouns?: string;
  /** Who plays it, for people sharing one device. */
  playerName?: string;
  level: number;
  /** One line under the name, such as "Level 1 Clank Guardian". Kept here so lists need no rules data. */
  headline?: string;
  choices: Choices;
  sheet: CharacterSheetState;
  /** The 3D figure, as plain JSON. */
  appearance: FigureSpec;
  /** A picture: an id in the asset store or a data: address. */
  portrait?: AssetId;
  /** Ring, name and dice colour on the table. */
  color: string;
}

/** The changing part of a sheet. Every key is optional in old saves, so read it with a fallback. */
export interface CharacterSheetState {
  /** Current value of each Vital, by Vital.id. A missing one means "at its start value". */
  vitals: Record<string, number>;
  /** Used-up uses of a feature, by Feature.id. */
  uses: Record<string, number>;
  conditions: { id: string; note?: string; level?: number }[];
  inventory: InventoryItem[];
  coins: Record<string, number>;
  /** Powers that are ready now: prepared spells, the loadout. Ids by group. */
  ready: Record<string, string[]>;
  notes: string;
  /** Anything else one game needs. */
  extra: Record<string, unknown>;
}

export interface InventoryItem {
  id: string;
  /** Id of the rules option, when it is not a custom thing. */
  optionId?: string;
  name: string;
  quantity: number;
  equipped?: boolean;
  note?: string;
}

export function emptySheet(): CharacterSheetState {
  return { vitals: {}, uses: {}, conditions: [], inventory: [], coins: {}, ready: {}, notes: '', extra: {} };
}
