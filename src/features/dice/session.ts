/**
 * Dice at a shared table. A device never picks its own numbers: it asks with 'dice/roll', the authority decides
 * and writes the result to the log, and every device that may see that entry throws the same dice.
 * No React, no three.js, no DOM: the online host runs this file.
 */
import type { RollRequest } from '@/core/dice/types';
import { registerIntentResolver } from '@/core/session/engine';
import type { LogEntry, LogState } from '@/core/session/slices/log';
import type { SessionAction, Slice, Visibility } from '@/core/session/types';
import { ALLOWED, refuse } from '@/core/session/types';
import { resolveRequest } from './engine/resolve';

export interface DiceState {
  /** When set, every roll at this table uses this tray instead of the roller's own. */
  tableTray: unknown;
}

export interface DiceActions {
  'dice/roll': { request: RollRequest };
  'dice/setTableTray': { tray: unknown };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends DiceActions {}
  interface SessionSlices {
    dice: DiceState;
  }
}

export const diceSlice: Slice<DiceState> = {
  key: 'dice',
  initial: () => ({ tableTray: null }),
  reduce(slice, action) {
    const known = action as SessionAction<'dice/setTableTray', DiceActions['dice/setTableTray']>;
    return known.type === 'dice/setTableTray'
      ? { ...slice, tableTray: known.payload.tray ?? null }
      : slice;
  },
  redact: (slice) => slice,
  canPerform(_slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    if (action.type !== 'dice/roll')
      return refuse('Only the game master changes the tray for everyone.');
    const { request } = action.payload as DiceActions['dice/roll'];
    return !request.playerId || request.playerId === actor.id
      ? ALLOWED
      : refuse('You can only roll for yourself.');
  },
};

registerIntentResolver('dice/roll', (action, state) => {
  const { request } = action.payload as DiceActions['dice/roll'];
  const log = (state.slices.log ?? []) as LogState;
  // The same request may arrive twice on a bad connection. It is only rolled once.
  if (request.id && log.some((entry) => entry.id === request.id)) return ALLOWED;
  const byId = request.playerId ?? action.actorId;
  const person = state.participants[byId];
  let roll;
  try {
    roll = resolveRequest(
      { ...request, gameId: request.gameId || state.gameId, playerId: byId },
      { at: action.at },
    );
  } catch (error) {
    return refuse(error instanceof Error ? error.message : 'This roll cannot be read.');
  }
  const entry: LogEntry = {
    id: roll.id,
    at: action.at,
    kind: 'roll',
    byId,
    name: request.actorName || person?.name || 'Someone',
    ...(person?.color ? { color: person.color } : {}),
    roll,
    visibility: visibilityOf(request, byId, person?.role === 'gm'),
  };
  return { type: 'log/add', payload: { entry }, actorId: action.actorId };
});

/** The game master sees every roll, so a player's private roll is for the two of them. */
function visibilityOf(request: RollRequest, byId: string, byGm: boolean): Visibility {
  if (!request.visibility || request.visibility === 'everyone') return 'all';
  return byGm ? 'gm' : [byId];
}
