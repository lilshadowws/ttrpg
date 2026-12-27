import type { SessionAction, Slice } from '@/core/session/types';
import { ALLOWED, refuse } from '@/core/session/types';

/** What the whole table shares besides the game itself: the sound of the scene, and a pause anyone may call. */
export interface TableState {
  /** Somebody stopped the scene. Who it was is never saved. */
  paused: boolean;
  /** Name of the ambient sound, or null for quiet. */
  sound: string | null;
}

export interface TableActions {
  'table/pause': { paused: boolean };
  'table/sound': { sound: string | null };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends TableActions {}
  interface SessionSlices {
    table: TableState;
  }
}

export const tableSlice: Slice<TableState> = {
  key: 'table',
  keepOnUndo: true,
  initial: () => ({ paused: false, sound: null }),
  reduce(slice, action) {
    const known = action as { [T in keyof TableActions]: SessionAction<T, TableActions[T]> }[keyof TableActions];
    switch (known.type) {
      case 'table/pause':
        return known.payload.paused === slice.paused ? slice : { ...slice, paused: known.payload.paused };
      case 'table/sound':
        return known.payload.sound === slice.sound ? slice : { ...slice, sound: known.payload.sound };
      default:
        return slice;
    }
  },
  redact: (slice) => slice,
  canPerform(_slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    if (action.type === 'table/pause' && actor.role === 'player') return ALLOWED;
    return refuse('Only the game master chooses the sound.');
  },
};
