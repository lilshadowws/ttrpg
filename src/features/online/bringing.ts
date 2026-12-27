import { getBackend, refuse, type Verdict } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { SessionBackend } from '@/core/session/types';
import { putAsset } from '@/core/storage';
import type { Character } from '@/core/types/character';

/** How a character gets to the table, and who plays it. Works the same at one device and online. */

/** Puts this character first among those the person plays. */
async function makeMain(
  backend: SessionBackend,
  ownerId: string,
  characterId: string,
): Promise<Verdict> {
  const state = backend.getState();
  const person = state.participants[ownerId];
  if (!person) return refuse('This person is no longer at the table.');
  const characters = sliceOf(state, 'characters');
  const others = person.characterIds.filter(
    (id) => id !== characterId && characters[id]?.ownerId === ownerId,
  );
  return backend.dispatch({
    type: 'session/updateParticipant',
    payload: { id: ownerId, patch: { characterIds: [characterId, ...others] } },
  });
}

/** Pictures travel on their own, so that a change to the character stays small. */
async function withPictureAside(character: Character): Promise<Character> {
  if (!character.portrait?.startsWith('data:')) return character;
  try {
    const blob = await (await fetch(character.portrait)).blob();
    return { ...character, portrait: await putAsset(blob) };
  } catch (error) {
    console.error('The picture of this character could not be read', error);
    const { portrait: _unreadable, ...rest } = character;
    return rest;
  }
}

/**
 * Brings a character from the library of this device to the open table: for whoever holds the device, for someone
 * else, or with null for nobody yet.
 */
export async function bringCharacter(saved: Character, ownerId?: string | null): Promise<Verdict> {
  const backend = getBackend();
  if (!backend) return refuse('You are not at a table.');
  const owner = ownerId === undefined ? backend.getViewer().id : ownerId;
  const character = await withPictureAside(saved);
  if (backend.kind === 'client') {
    try {
      const { sharePacksFor } = await import('./packs');
      await sharePacksFor(backend, character);
    } catch (error) {
      console.error('Could not share the packs of this character', error);
    }
  }
  const verdict = await backend.dispatch({
    type: 'characters/add',
    payload: { character, ownerId: owner },
  });
  return verdict.ok && owner ? makeMain(backend, owner, character.id) : verdict;
}

/** Takes a character that is at the table already and that nobody plays. */
export async function takeCharacter(characterId: string, ownerId?: string): Promise<Verdict> {
  const backend = getBackend();
  if (!backend) return refuse('You are not at a table.');
  const viewer = backend.getViewer();
  const owner = ownerId ?? viewer.id;
  const verdict = await backend.dispatch(
    owner === viewer.id && viewer.role !== 'gm'
      ? { type: 'room/takeCharacter', payload: { id: characterId } }
      : { type: 'characters/assign', payload: { id: characterId, ownerId: owner } },
  );
  return verdict.ok ? makeMain(backend, owner, characterId) : verdict;
}
