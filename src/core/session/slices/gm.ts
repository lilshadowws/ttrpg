import type { SessionAction, Slice } from '../types';
import { ALLOWED, refuse } from '../types';

/** What only the game master may know. It never leaves their device. */
export interface GmState {
  notes: string;
  /** Anything else a feature wants to keep from the players. */
  extra: Record<string, unknown>;
}

export interface GmActions {
  'gm/notes': { notes: string };
  'gm/extra': { key: string; value: unknown };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends GmActions {}
  interface SessionSlices {
    gm: GmState | null;
  }
}

export const gmSlice: Slice<GmState> = {
  key: 'gm',
  initial: () => ({ notes: '', extra: {} }),
  reduce(slice, action) {
    const known = action as { [T in keyof GmActions]: SessionAction<T, GmActions[T]> }[keyof GmActions];
    switch (known.type) {
      case 'gm/notes':
        return known.payload.notes === slice.notes ? slice : { ...slice, notes: known.payload.notes };
      case 'gm/extra':
        return { ...slice, extra: { ...slice.extra, [known.payload.key]: known.payload.value } };
      default:
        return slice;
    }
  },
  redact: () => null,
  canPerform: (_slice, actor) => (actor.role === 'gm' ? ALLOWED : refuse('Only the game master sees this.')),
};
