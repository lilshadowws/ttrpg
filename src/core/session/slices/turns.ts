import type { Id, SessionAction, Slice, Visibility } from '../types';
import { ALLOWED, refuse } from '../types';
import { canSee } from '../visibility';

/**
 * Whose turn it is. `initiative` goes down a list, `spotlight` jumps to whoever acts next
 * (Daggerheart), `sides` alternates between groups, `free` has no order at all.
 */
export type TurnMode = 'initiative' | 'spotlight' | 'sides' | 'free';

export interface TurnEntry {
  id: Id;
  name: string;
  /** The participant who plays it. null means the game master. */
  playerId: Id | null;
  characterId?: Id;
  /** The figure on the board, when there is one. */
  tokenId?: Id;
  initiative?: number;
  color?: string;
  /** Hidden figures stay off the players' list. */
  visibility?: Visibility;
  /** Has acted this round. */
  done?: boolean;
}

export interface TurnsState {
  mode: TurnMode;
  running: boolean;
  round: number;
  order: TurnEntry[];
  activeId: Id | null;
  /** In some games the lowest initiative goes first. */
  lowFirst?: boolean;
}

export interface TurnsActions {
  /** Starts or replaces the order. Keeps the active entry when it is still there. */
  'turns/setOrder': { order: TurnEntry[]; mode?: TurnMode; activeId?: Id | null; round?: number; lowFirst?: boolean };
  'turns/setMode': { mode: TurnMode };
  /** Adds an entry or changes one with the same id. */
  'turns/put': { entry: TurnEntry };
  'turns/remove': { id: Id };
  /** Gives the turn, or the spotlight, to one entry. */
  'turns/focus': { id: Id | null };
  'turns/next': Record<string, never>;
  'turns/previous': Record<string, never>;
  'turns/end': Record<string, never>;
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends TurnsActions {}
  interface SessionSlices {
    turns: TurnsState;
  }
}

/** By initiative. Whoever has no number yet comes last, and on a tie the old order stays. */
function sorted(order: TurnEntry[], lowFirst = false): TurnEntry[] {
  const place = ({ initiative }: TurnEntry) => (initiative === undefined ? Infinity : lowFirst ? initiative : -initiative);
  return order
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (place(a.entry) === place(b.entry) ? a.index - b.index : place(a.entry) - place(b.entry)))
    .map(({ entry }) => entry);
}

function step(slice: TurnsState, direction: 1 | -1): TurnsState {
  const { order, activeId } = slice;
  if (order.length === 0) return slice;
  const index = order.findIndex((entry) => entry.id === activeId);
  if (index === -1) return { ...slice, activeId: order[direction === 1 ? 0 : order.length - 1].id };
  const wraps = direction === 1 ? index === order.length - 1 : index === 0;
  if (wraps && direction === -1 && slice.round <= 1) return slice;
  const target = (index + direction + order.length) % order.length;
  const round = wraps ? slice.round + direction : slice.round;
  return {
    ...slice,
    round,
    activeId: order[target].id,
    order: order.map((entry, i) => {
      if (wraps) return entry.done ? { ...entry, done: false } : entry;
      if (direction === 1 && i === index) return { ...entry, done: true };
      if (direction === -1 && i === target) return { ...entry, done: false };
      return entry;
    }),
  };
}

/** Takes an entry out. If it was their turn, the next one is on. */
function without(slice: TurnsState, id: Id): TurnsState {
  const index = slice.order.findIndex((entry) => entry.id === id);
  if (index === -1) return slice;
  const order = slice.order.filter((entry) => entry.id !== id);
  return { ...slice, order, activeId: slice.activeId === id ? (order[index % order.length]?.id ?? null) : slice.activeId };
}

const EMPTY: TurnsState = { mode: 'free', running: false, round: 0, order: [], activeId: null };

export const turnsSlice: Slice<TurnsState> = {
  key: 'turns',
  initial: () => EMPTY,
  reduce(slice, action) {
    const known = action as { [T in keyof TurnsActions]: SessionAction<T, TurnsActions[T]> }[keyof TurnsActions];
    switch (known.type) {
      case 'turns/setOrder': {
        const mode = known.payload.mode ?? slice.mode;
        const lowFirst = known.payload.lowFirst ?? slice.lowFirst;
        const order = mode === 'initiative' ? sorted(known.payload.order, lowFirst) : known.payload.order;
        const wanted = known.payload.activeId === undefined ? slice.activeId : known.payload.activeId;
        const activeId = order.some((entry) => entry.id === wanted)
          ? wanted
          : mode === 'initiative' && order.length
            ? order[0].id
            : null;
        return { mode, order, activeId, running: true, round: known.payload.round ?? Math.max(1, slice.round), ...(lowFirst ? { lowFirst } : {}) };
      }
      case 'turns/setMode':
        return slice.mode === known.payload.mode ? slice : { ...slice, mode: known.payload.mode };
      case 'turns/put': {
        const { entry } = known.payload;
        const exists = slice.order.some((old) => old.id === entry.id);
        const order = exists ? slice.order.map((old) => (old.id === entry.id ? entry : old)) : [...slice.order, entry];
        return { ...slice, order: slice.mode === 'initiative' ? sorted(order, slice.lowFirst) : order };
      }
      case 'turns/remove':
        return without(slice, known.payload.id);
      case 'turns/focus': {
        const { id } = known.payload;
        if (id === slice.activeId || (id !== null && !slice.order.some((entry) => entry.id === id))) return slice;
        const order = slice.order.map((entry) =>
          entry.id === slice.activeId && !entry.done ? { ...entry, done: true } : entry,
        );
        return { ...slice, order, activeId: id };
      }
      case 'turns/next':
        return step(slice, 1);
      case 'turns/previous':
        return step(slice, -1);
      case 'turns/end':
        return { ...EMPTY, mode: slice.mode };
      default:
        if (action.type === 'session/removeParticipant') {
          const { id } = action.payload as { id: Id };
          if (!slice.order.some((entry) => entry.playerId === id)) return slice;
          return { ...slice, order: slice.order.map((e) => (e.playerId === id ? { ...e, playerId: null } : e)) };
        }
        // A hero who changes hands takes their place in the order along, and one who leaves gives it up.
        if (action.type === 'characters/assign') {
          const { id, ownerId } = action.payload as { id: Id; ownerId: Id | null };
          if (!slice.order.some((entry) => entry.characterId === id && entry.playerId !== ownerId)) return slice;
          return { ...slice, order: slice.order.map((e) => (e.characterId === id ? { ...e, playerId: ownerId } : e)) };
        }
        if (action.type === 'characters/remove') {
          const gone = slice.order.find((entry) => entry.characterId === (action.payload as { id: Id }).id);
          return gone ? without(slice, gone.id) : slice;
        }
        return slice;
    }
  },
  redact(slice, viewer) {
    if (slice.order.every((entry) => canSee(entry.visibility, viewer))) return slice;
    const order = slice.order.filter((entry) => canSee(entry.visibility, viewer));
    const activeId = order.some((entry) => entry.id === slice.activeId) ? slice.activeId : null;
    return { ...slice, order, activeId };
  },
  canPerform(slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    const active = slice.order.find((entry) => entry.id === slice.activeId);
    if (action.type === 'turns/next') {
      return active?.playerId === actor.id ? ALLOWED : refuse('It is not your turn.');
    }
    if (action.type === 'turns/focus' && slice.mode !== 'initiative') {
      const { id } = action.payload as TurnsActions['turns/focus'];
      const target = slice.order.find((entry) => entry.id === id);
      if (target?.playerId === actor.id || active?.playerId === actor.id) return ALLOWED;
    }
    return refuse('Only the game master changes the turn order.');
  },
};
