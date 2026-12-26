import type { Character, CharacterSheetState } from '../../types/character';
import type { Id, SessionAction, Slice } from '../types';
import { ALLOWED, refuse } from '../types';

/**
 * The characters in play. A character is copied from a player's library when it joins the table,
 * and changes during play happen here, so everyone sees the same hit points.
 */
export interface SessionCharacter {
  /** The participant who controls it, or null while nobody does. */
  ownerId: Id | null;
  character: Character;
}
export type CharactersState = Record<Id, SessionCharacter>;

export interface CharactersActions {
  'characters/add': { character: Character; ownerId: Id | null };
  'characters/remove': { id: Id };
  'characters/assign': { id: Id; ownerId: Id | null };
  /** Top-level fields such as name, level, choices, appearance. */
  'characters/patch': { id: Id; patch: Partial<Omit<Character, 'id' | 'sheet'>> };
  /** Fields of the sheet. `vitals`, `uses`, `coins`, `ready` and `extra` are merged, the rest is replaced. */
  'characters/sheet': { id: Id; patch: Partial<CharacterSheetState> };
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends CharactersActions {}
  interface SessionSlices {
    characters: CharactersState;
  }
}

const MERGED = ['vitals', 'uses', 'coins', 'ready', 'extra'] as const;

function mergeSheet(sheet: CharacterSheetState, patch: Partial<CharacterSheetState>): CharacterSheetState {
  const next: CharacterSheetState = { ...sheet, ...patch };
  for (const key of MERGED) {
    if (patch[key]) Object.assign(next, { [key]: { ...sheet[key], ...patch[key] } });
  }
  return next;
}

export const charactersSlice: Slice<CharactersState> = {
  key: 'characters',
  initial: () => ({}),
  reduce(slice, action) {
    const known = action as { [T in keyof CharactersActions]: SessionAction<T, CharactersActions[T]> }[keyof CharactersActions];
    switch (known.type) {
      case 'characters/add': {
        const { character, ownerId } = known.payload;
        return { ...slice, [character.id]: { ownerId, character } };
      }
      case 'characters/remove': {
        if (!slice[known.payload.id]) return slice;
        const { [known.payload.id]: _removed, ...rest } = slice;
        return rest;
      }
      case 'characters/assign': {
        const old = slice[known.payload.id];
        if (!old || old.ownerId === known.payload.ownerId) return slice;
        return { ...slice, [known.payload.id]: { ...old, ownerId: known.payload.ownerId } };
      }
      case 'characters/patch': {
        const old = slice[known.payload.id];
        if (!old) return slice;
        const character = { ...old.character, ...known.payload.patch, id: old.character.id, updatedAt: known.at };
        return { ...slice, [known.payload.id]: { ...old, character } };
      }
      case 'characters/sheet': {
        const old = slice[known.payload.id];
        if (!old) return slice;
        const character = {
          ...old.character,
          sheet: mergeSheet(old.character.sheet, known.payload.patch),
          updatedAt: known.at,
        };
        return { ...slice, [known.payload.id]: { ...old, character } };
      }
      default:
        return releaseRemoved(slice, action);
    }
  },
  // Party members see each other's sheets. Private notes stay with their owner.
  redact(slice, viewer) {
    let next: CharactersState | null = null;
    for (const [id, entry] of Object.entries(slice)) {
      if (entry.ownerId === viewer.id || !entry.character.sheet.notes) continue;
      (next ??= { ...slice })[id] = withoutNotes(entry);
    }
    return next ?? slice;
  },
  canPerform(slice, actor, action) {
    if (actor.role === 'gm') return ALLOWED;
    if (action.type === 'characters/add') {
      const { ownerId, character } = action.payload as CharactersActions['characters/add'];
      const taken = slice[character.id];
      if (ownerId === actor.id && (!taken || taken.ownerId === actor.id)) return ALLOWED;
      return refuse('You can only add your own characters.');
    }
    if (action.type === 'characters/assign') return refuse('Only the game master hands out characters.');
    const { id } = action.payload as { id: Id };
    return slice[id]?.ownerId === actor.id ? ALLOWED : refuse('This character belongs to someone else.');
  },
};

function releaseRemoved(slice: CharactersState, action: SessionAction): CharactersState {
  if (action.type !== 'session/removeParticipant') return slice;
  const { id } = action.payload as { id: Id };
  let next: CharactersState | null = null;
  for (const [key, entry] of Object.entries(slice)) {
    if (entry.ownerId === id) (next ??= { ...slice })[key] = { ...entry, ownerId: null };
  }
  return next ?? slice;
}

// The same entry always gives the same redacted copy, which keeps patches small.
const stripped = new WeakMap<SessionCharacter, SessionCharacter>();
function withoutNotes(entry: SessionCharacter): SessionCharacter {
  let copy = stripped.get(entry);
  if (!copy) {
    copy = {
      ...entry,
      character: { ...entry.character, sheet: { ...entry.character.sheet, notes: '' } },
    };
    stripped.set(entry, copy);
  }
  return copy;
}
