import type { Id, SessionAction, Slice, Visibility } from '../types';
import { ALLOWED, refuse } from '../types';
import { canSee } from '../visibility';

/** A track that fills up segment by segment: a countdown, a ritual, an alarm. */
export interface Clock {
  id: Id;
  name: string;
  segments: number;
  filled: number;
  /** 'up' fills towards the end, 'down' empties towards zero. */
  direction: 'up' | 'down';
  visibility: Visibility;
  color?: string;
  note?: string;
}

/** Numbers that belong to the whole table: the game master's Fear, a tension pool, clocks. */
export interface CountersState {
  /** By id of the ruleset's table resource, such as "fear". */
  values: Record<string, number>;
  clocks: Record<Id, Clock>;
}

export interface CountersActions {
  'counters/set': { key: string; value: number };
  'counters/add': { key: string; delta: number; min?: number; max?: number };
  'counters/putClock': { clock: Clock };
  'counters/tickClock': { id: Id; delta: number };
  'counters/removeClock': { id: Id };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends CountersActions {}
  interface SessionSlices {
    counters: CountersState;
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export const countersSlice: Slice<CountersState> = {
  key: 'counters',
  initial: () => ({ values: {}, clocks: {} }),
  reduce(slice, action) {
    const known = action as { [T in keyof CountersActions]: SessionAction<T, CountersActions[T]> }[keyof CountersActions];
    switch (known.type) {
      case 'counters/set': {
        const { key, value } = known.payload;
        if (slice.values[key] === value) return slice;
        return { ...slice, values: { ...slice.values, [key]: value } };
      }
      case 'counters/add': {
        const { key, delta, min = 0, max = Number.MAX_SAFE_INTEGER } = known.payload;
        const old = slice.values[key] ?? 0;
        const value = clamp(old + delta, min, max);
        return value === old ? slice : { ...slice, values: { ...slice.values, [key]: value } };
      }
      case 'counters/putClock':
        return { ...slice, clocks: { ...slice.clocks, [known.payload.clock.id]: known.payload.clock } };
      case 'counters/tickClock': {
        const clock = slice.clocks[known.payload.id];
        if (!clock) return slice;
        const filled = clamp(clock.filled + known.payload.delta, 0, clock.segments);
        if (filled === clock.filled) return slice;
        return { ...slice, clocks: { ...slice.clocks, [clock.id]: { ...clock, filled } } };
      }
      case 'counters/removeClock': {
        if (!slice.clocks[known.payload.id]) return slice;
        const { [known.payload.id]: _removed, ...clocks } = slice.clocks;
        return { ...slice, clocks };
      }
      default:
        return slice;
    }
  },
  redact(slice, viewer) {
    const all = Object.values(slice.clocks);
    if (all.every((clock) => canSee(clock.visibility, viewer))) return slice;
    const clocks = Object.fromEntries(all.filter((clock) => canSee(clock.visibility, viewer)).map((c) => [c.id, c]));
    return { ...slice, clocks };
  },
  canPerform(_slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    // A player's own roll can hand the game master a point, such as Fear. It can never take one away.
    if (action.type === 'counters/add' && (action.payload as CountersActions['counters/add']).delta === 1) return ALLOWED;
    return refuse('Only the game master changes this.');
  },
};
