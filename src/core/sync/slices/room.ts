import { registerIntentResolver, sliceOf } from '../../session/engine';
import type {
  ActionInput,
  Id,
  SessionAction,
  SessionState,
  Slice,
  Verdict,
  Viewer,
  Visibility,
} from '../../session/types';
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

/** Extra rules content that somebody brought to the table, so that everyone can read what it is about. */
export interface SharedPack {
  id: Id;
  name: string;
  gameId: string;
  /** The content itself, packed, in the asset store. */
  asset: AssetId;
  /** The participant who brought it. */
  byId: Id;
}

/** Who may come in, and what lies open on the table for everyone. */
export interface RoomState {
  /** Nobody new can join. People who were here before still can. */
  locked: boolean;
  /** New people wait until the game master lets them in. */
  askFirst: boolean;
  /** Players may take a character that nobody plays, or that waits for them at a seat of this device. */
  freeCharacters: boolean;
  packs: Record<Id, SharedPack>;
  handouts: Record<Id, Handout>;
  /** The handout that is held up right now. `turn` counts up, so the same one can be shown twice. */
  showing: { id: Id; turn: number } | null;
  /** Who would like to say or do something, by participant, with the time they raised their hand. */
  hands: Record<Id, number>;
}

export interface RoomActions {
  'room/settings': Partial<Pick<RoomState, 'locked' | 'askFirst' | 'freeCharacters'>>;
  /** Takes a character that nobody plays from their own device. Becomes 'characters/assign' on the host. */
  'room/takeCharacter': { id: Id };
  'room/sharePack': { pack: SharedPack };
  'room/dropPack': { id: Id };
  'room/putHandout': { handout: Handout };
  'room/removeHandout': { id: Id };
  /** Puts a handout in front of everyone who may see it. null puts it away. */
  'room/show': { id: Id | null };
  /** Raises or lowers a hand. Without an id it is the hand of whoever does it. */
  'room/hand': { up: boolean; id?: Id };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends RoomActions {}
  interface SessionSlices {
    room: RoomState;
  }
}

const MOST_PACKS = 30;
const views = new WeakMap<RoomState, Map<Id, RoomState>>();

export const roomSlice: Slice<RoomState> = {
  key: 'room',
  initial: () => ({
    locked: false,
    askFirst: false,
    freeCharacters: true,
    packs: {},
    handouts: {},
    showing: null,
    hands: {},
  }),
  reduce(slice, action, state) {
    const known = action as {
      [T in keyof RoomActions]: SessionAction<T, RoomActions[T]>;
    }[keyof RoomActions];
    switch (known.type) {
      case 'room/settings': {
        const {
          locked = slice.locked,
          askFirst = slice.askFirst,
          freeCharacters = slice.freeCharacters,
        } = known.payload;
        if (
          locked === slice.locked &&
          askFirst === slice.askFirst &&
          freeCharacters === slice.freeCharacters
        ) {
          return slice;
        }
        return { ...slice, locked, askFirst, freeCharacters };
      }
      case 'room/sharePack': {
        const { pack } = known.payload;
        if (slice.packs[pack.id]?.asset === pack.asset) return slice;
        return { ...slice, packs: { ...slice.packs, [pack.id]: pack } };
      }
      case 'room/dropPack': {
        if (!slice.packs[known.payload.id]) return slice;
        const { [known.payload.id]: _removed, ...packs } = slice.packs;
        return { ...slice, packs };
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
      case 'room/hand': {
        const { up, id = action.actorId } = known.payload;
        if (!up) return lower(slice, id);
        if (slice.hands?.[id] || !state.participants[id]) return slice;
        return { ...slice, hands: { ...slice.hands, [id]: action.at } };
      }
      default:
        return lower(slice, whoHadTheirWish(action, state));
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
  canPerform(slice, actor, action, state) {
    if (action.type === 'room/takeCharacter') {
      const { id } = action.payload as RoomActions['room/takeCharacter'];
      return mayTake(id, actor, slice, state);
    }
    if (actor.role === 'gm') return ALLOWED;
    if (action.type === 'room/hand') {
      const { id = actor.id } = action.payload as RoomActions['room/hand'];
      return id === actor.id ? ALLOWED : refuse('You can only raise your own hand.');
    }
    if (action.type === 'room/sharePack') {
      const { pack } = action.payload as RoomActions['room/sharePack'];
      const known = slice.packs[pack.id];
      if (pack.byId !== actor.id || (known && known.byId !== actor.id))
        return refuse('Someone else brought this pack.');
      return known || Object.keys(slice.packs).length < MOST_PACKS
        ? ALLOWED
        : refuse('There are too many packs at this table.');
    }
    return refuse('Only the game master decides this.');
  },
};

function lower(slice: RoomState, id: Id | null | undefined): RoomState {
  // Tables that were saved before hands existed have none.
  if (!id || !slice.hands?.[id]) return slice;
  const { [id]: _lowered, ...hands } = slice.hands;
  return { ...slice, hands };
}

/** Whoever gets the spotlight, or leaves, no longer needs a raised hand. */
function whoHadTheirWish(action: SessionAction, state: SessionState): Id | null | undefined {
  const { id } = action.payload as { id?: Id | null };
  if (action.type === 'session/removeParticipant') return id;
  if (action.type !== 'turns/focus') return null;
  return sliceOf(state, 'turns').order.find((entry) => entry.id === id)?.playerId;
}

/** Characters that wait for a player: nobody has them, or only a seat on the game master's device. */
export function isWaiting(state: SessionState, characterId: Id): boolean {
  const entry = sliceOf(state, 'characters')[characterId];
  if (!entry) return false;
  const owner = entry.ownerId === null ? null : state.participants[entry.ownerId];
  return !owner || (owner.role === 'player' && owner.via === 'seat');
}

function mayTake(id: Id, actor: Viewer, room: RoomState, state: SessionState): Verdict {
  if (actor.role === 'spectator') return refuse('A shared screen can only watch.');
  const entry = sliceOf(state, 'characters')[id];
  if (!entry) return refuse('This character is not at the table.');
  if (entry.ownerId === actor.id) return refuse('You already play this character.');
  if (!isWaiting(state, id)) return refuse('Someone else plays this character.');
  if (room.freeCharacters || actor.role === 'gm') return ALLOWED;
  return refuse('Ask the game master for this character.');
}

registerIntentResolver('room/takeCharacter', (action, state) => {
  const { id } = action.payload as RoomActions['room/takeCharacter'];
  const characters = sliceOf(state, 'characters');
  const before = characters[id]?.ownerId ?? null;
  const steps: ActionInput[] = [
    { type: 'characters/assign', payload: { id, ownerId: action.actorId } },
    ...sliceOf(state, 'turns')
      .order.filter((entry) => entry.characterId === id)
      .map(
        (entry): ActionInput => ({
          type: 'turns/put',
          payload: { entry: { ...entry, playerId: action.actorId } },
        }),
      ),
  ];
  // The seat on the game master's device was kept for this person. Now they sit on their own.
  const others = Object.values(characters).filter(
    (entry) => entry.ownerId === before && entry.character.id !== id,
  );
  if (before && others.length === 0)
    steps.push({ type: 'session/removeParticipant', payload: { id: before } });
  return steps;
});
