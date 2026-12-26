import type { RollResult } from '../../dice/types';
import type { Id, SessionAction, Slice, Visibility } from '../types';
import { ALLOWED, refuse } from '../types';
import { canSee } from '../visibility';

/** What happened at the table: rolls and events. Chat has its own slice. */
export interface LogEntry {
  id: Id;
  at: number;
  kind: 'roll' | 'event';
  /** The participant it is about. */
  byId: Id;
  /** Name shown in the log, for example the character's. */
  name: string;
  color?: string;
  text?: string;
  roll?: RollResult;
  visibility: Visibility;
}
export type LogState = LogEntry[];

export interface LogActions {
  'log/add': { entry: LogEntry };
  'log/clear': Record<string, never>;
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends LogActions {}
  interface SessionSlices {
    log: LogState;
  }
}

/** Late joiners download the log, so it has an end. */
export const LOG_LIMIT = 500;
/** The look of dice and tray is up to 6 kB for each roll, so only the newest keep it. */
const LOOK_LIMIT = 10;

const redactions = new WeakMap<LogState, Map<string, LogState>>();

export const logSlice: Slice<LogState> = {
  key: 'log',
  initial: () => [],
  reduce(slice, action) {
    const known = action as { [T in keyof LogActions]: SessionAction<T, LogActions[T]> }[keyof LogActions];
    switch (known.type) {
      case 'log/add': {
        const { entry } = known.payload;
        if (slice.some((old) => old.id === entry.id)) return slice;
        const next = [...slice, entry].slice(-LOG_LIMIT);
        const old = next[next.length - 1 - LOOK_LIMIT];
        if (old?.roll?.look) {
          const { look: _look, ...roll } = old.roll;
          next[next.length - 1 - LOOK_LIMIT] = { ...old, roll };
        }
        return next;
      }
      case 'log/clear':
        return slice.length ? [] : slice;
      default:
        return slice;
    }
  },
  redact(slice, viewer) {
    if (slice.every((entry) => entry.byId === viewer.id || canSee(entry.visibility, viewer))) return slice;
    let views = redactions.get(slice);
    if (!views) redactions.set(slice, (views = new Map()));
    let view = views.get(viewer.id);
    if (!view) {
      view = slice.filter((entry) => entry.byId === viewer.id || canSee(entry.visibility, viewer));
      views.set(viewer.id, view);
    }
    return view;
  },
  canPerform(_slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    if (action.type === 'log/add') {
      const { entry } = action.payload as LogActions['log/add'];
      return entry.byId === actor.id ? ALLOWED : refuse('You can only log your own rolls.');
    }
    return refuse('Only the game master clears the log.');
  },
};
