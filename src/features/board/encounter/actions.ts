/** Everything that can happen to a board in play. */

import type { Id } from '@/core/session/types';
import type {
  AreaEffect,
  Beat,
  Board,
  BoardPatch,
  DoorState,
  EdgeKey,
  EncounterState,
  FogState,
  MoveMode,
  Point,
  Scene,
  Stroke,
  TableRules,
  Token,
  TokenCondition,
  TokenStatus,
  TurnUse,
} from '../model/types';

/** One figure that is hit. The amount is what the dice said, before resistances. */
export interface HitInput {
  id: Id;
  amount: number;
  type?: string;
  /** Made its save: takes half. */
  half?: boolean;
  /** Ignores armour. */
  direct?: boolean;
  /** Takes twice as much. */
  double?: boolean;
  /** Marks exactly this many hit points, whatever the thresholds say (Daggerheart). */
  marks?: number;
  /** Armour slots it marks to soften the blow (Daggerheart). */
  armor?: number;
}

export interface EncounterActions {
  /* scenes */
  'encounter/addScene': { scene: Scene; show?: boolean };
  'encounter/removeScene': { id: Id };
  /** Picks the scene the players see. */
  'encounter/showScene': { id: Id | null };
  'encounter/renameScene': { id: Id; name: string };
  'encounter/rules': { patch: Partial<TableRules> };

  /* the board itself; `sceneId` is the shown scene when left out */
  'encounter/editBoard': { sceneId?: Id; patch: BoardPatch };
  /** Opens or shuts a door. Players can do it next to their figure. */
  'encounter/door': { sceneId?: Id; edge: EdgeKey; state: DoorState };
  /** Works a prop, such as opening a chest. */
  'encounter/prop': { sceneId?: Id; id: Id; state: string };
  'encounter/fog': { sceneId?: Id; patch: Partial<FogState> };
  /** Uncovers cells, or covers them again. */
  'encounter/reveal': { sceneId?: Id; cells: number[]; on: boolean };
  'encounter/draw': { sceneId?: Id; stroke: Stroke };
  'encounter/erase': { sceneId?: Id; ids: Id[] };

  /* figures */
  'encounter/addTokens': { sceneId?: Id; tokens: Token[] };
  'encounter/removeTokens': { ids: Id[] };
  /** Asks to walk somewhere. The authority finds the way and turns it into `encounter/moved`. */
  'encounter/move': { id: Id; to: Point; mode?: MoveMode; lift?: number };
  'encounter/moved': { id: Id; path: Point[]; feet: number; diagonals?: number; lift?: number };
  /** Puts figures down anywhere, without rules. Game master only. */
  'encounter/place': { places: { id: Id; x: number; z: number; facing?: number; lift?: number }[] };
  'encounter/face': { id: Id; facing: number };
  'encounter/patchToken': { id: Id; patch: Partial<Omit<Token, 'id'>> };
  /** Marks actions as used, adds a dash and so on. */
  'encounter/useTurn': { id: Id; patch: Partial<TurnUse> };

  /* health; the first three are requests that the authority works out */
  'encounter/attack': {
    from: Id;
    to: Id[];
    name: string;
    style: 'melee' | 'ranged' | 'magic';
    type?: string;
    /** Total of the attack roll, compared with the target's defence. */
    total?: number;
    /** Decided by the dice alone, as with a natural 20 or a roll-under test. */
    result?: 'hit' | 'miss' | 'crit';
  };
  'encounter/damage': { hits: HitInput[]; from?: Id; label?: string };
  'encounter/heal': { ids: Id[]; amount: number; vital?: string; label?: string };
  /** New values for a figure. Characters keep theirs on their sheet. */
  'encounter/vitals': { id: Id; vitals: Record<string, number>; status?: TokenStatus };
  'encounter/condition': { id: Id; condition: TokenCondition; on: boolean };
  'encounter/beats': { sceneId?: Id; beats: Beat[] };

  /* areas */
  'encounter/addEffect': { sceneId?: Id; effect: AreaEffect };
  'encounter/patchEffect': { id: Id; patch: Partial<Omit<AreaEffect, 'id' | 'byId'>> };
  'encounter/removeEffect': { id: Id };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends EncounterActions {}
  interface SessionSlices {
    encounter: EncounterState;
  }
}

/* ------------------------------------------------ short-lived messages */

/** Sent with `sendEvent`. None of them changes the session. */
export interface BoardSignals {
  /** Someone points at a place. */
  'encounter/ping': { sceneId: Id; x: number; z: number; color: string };
  /** A figure is being dragged; null when it is let go. */
  'encounter/drag': { sceneId: Id; id: Id; to: Point | null };
  /** Someone holds a ruler over the board; no points when they put it away. */
  'encounter/ruler': { sceneId: Id; points: Point[]; color: string };
  /** The game master turns everyone's camera to a place. */
  'encounter/look': { sceneId: Id; x: number; z: number; zoom?: number };
}

export type { Board };
