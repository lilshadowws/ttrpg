import type { SessionAction, Slice } from '../types';
import { ALLOWED, refuse } from '../types';

/** What only the game master may know. It never leaves their device. */
export interface GmState {
  /** Anything a feature wants to keep from the players, under a key of its own. */
  extra: Record<string, unknown>;
}

export interface GmActions {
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
  initial: () => ({ extra: {} }),
  reduce(slice, action) {
    const known = action as { [T in keyof GmActions]: SessionAction<T, GmActions[T]> }[keyof GmActions];
    switch (known.type) {
      case 'gm/extra':
        return { ...slice, extra: { ...slice.extra, [known.payload.key]: known.payload.value } };
      default:
        return slice;
    }
  },
  redact: () => null,
  canPerform: (_slice, actor) => (actor.role === 'gm' ? ALLOWED : refuse('Only the game master sees this.')),
};
