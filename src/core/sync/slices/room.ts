import type { Id, SessionAction, Slice, Visibility } from '../../session/types';
import { ALLOWED, refuse } from '../../session/types';
import { canSee } from '../../session/visibility';
import type { AssetId } from '../../storage/assets';

/** Something the game master hands to the players: a letter, a map, a portrait. */
export interface Handout {
  id: Id;
  at: number;
  title: string;
  text?: string;
  image?: AssetId;
  visibility: Visibility;
}

/** Who may come in, and what lies open on the table for everyone. */
export interface RoomState {
  /** Nobody new can join. People who were here before still can. */
  locked: boolean;
  /** New people wait until the game master lets them in. */
  askFirst: boolean;
  handouts: Record<Id, Handout>;
  /** The handout that is held up right now. `turn` counts up, so the same one can be shown twice. */
  showing: { id: Id; turn: number } | null;
}

export interface RoomActions {
  'room/settings': Partial<Pick<RoomState, 'locked' | 'askFirst'>>;
  'room/putHandout': { handout: Handout };
  'room/removeHandout': { id: Id };
  /** Puts a handout in front of everyone who may see it. null puts it away. */
  'room/show': { id: Id | null };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends RoomActions {}
  interface SessionSlices {
    room: RoomState;
  }
}

const views = new WeakMap<RoomState, Map<Id, RoomState>>();

export const roomSlice: Slice<RoomState> = {
  key: 'room',
  initial: () => ({ locked: false, askFirst: false, handouts: {}, showing: null }),
  reduce(slice, action) {
    const known = action as {
      [T in keyof RoomActions]: SessionAction<T, RoomActions[T]>;
    }[keyof RoomActions];
    switch (known.type) {
      case 'room/settings': {
        const { locked = slice.locked, askFirst = slice.askFirst } = known.payload;
        if (locked === slice.locked && askFirst === slice.askFirst) return slice;
        return { ...slice, locked, askFirst };
      }
      case 'room/putHandout': {
        const { handout } = known.payload;
        return { ...slice, handouts: { ...slice.handouts, [handout.id]: handout } };
      }
      case 'room/removeHandout': {
        const { id } = known.payload;
        if (!slice.handouts[id]) return slice;
        const { [id]: _removed, ...handouts } = slice.handouts;
        return { ...slice, handouts, showing: slice.showing?.id === id ? null : slice.showing };
      }
      case 'room/show': {
        const { id } = known.payload;
        if (id === null) return slice.showing ? { ...slice, showing: null } : slice;
        if (!slice.handouts[id]) return slice;
        return { ...slice, showing: { id, turn: (slice.showing?.turn ?? 0) + 1 } };
      }
      default:
        return slice;
    }
  },
  redact(slice, viewer) {
    const all = Object.values(slice.handouts);
    if (all.every((handout) => canSee(handout.visibility, viewer))) return slice;
    let known = views.get(slice);
    if (!known) views.set(slice, (known = new Map()));
    let view = known.get(viewer.id);
    if (!view) {
      const handouts = Object.fromEntries(
        all
          .filter((handout) => canSee(handout.visibility, viewer))
          .map((handout) => [handout.id, handout]),
      );
      const showing = slice.showing && handouts[slice.showing.id] ? slice.showing : null;
      known.set(viewer.id, (view = { ...slice, handouts, showing }));
    }
    return view;
  },
  canPerform: (_slice, actor) =>
    actor.role === 'gm' ? ALLOWED : refuse('Only the game master decides this.'),
};
