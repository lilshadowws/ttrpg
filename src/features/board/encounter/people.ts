/** Links figures on the board to the people and characters at the table. */

import { sliceOf } from '@/core/session/engine';
import type { CharactersState, SessionCharacter } from '@/core/session/slices/characters';
import type { TurnEntry, TurnsState } from '@/core/session/slices/turns';
import type { Id, SessionState, Viewer } from '@/core/session/types';
import type { EncounterState, Scene, Token, TokenCondition } from '../model/types';
import type { Values } from './health';

export function charactersOf(state: SessionState): CharactersState {
  return sliceOf(state, 'characters');
}

export function characterOf(state: SessionState, token: Token): SessionCharacter | undefined {
  return token.characterId ? charactersOf(state)[token.characterId] : undefined;
}

/** Everyone who may move this figure, apart from the game master. */
export function controllersOf(state: SessionState, token: Token): Id[] {
  const owner = characterOf(state, token)?.ownerId;
  return owner ? [owner, ...(token.controllers ?? [])] : (token.controllers ?? []);
}

export function controls(state: SessionState, person: Viewer, token: Token): boolean {
  return person.role === 'gm' || (person.role === 'player' && controllersOf(state, token).includes(person.id));
}

/** Current numbers, from the sheet for characters and from the figure for creatures. */
export function valuesOf(state: SessionState, token: Token): Values {
  return characterOf(state, token)?.character.sheet.vitals ?? token.vitals;
}

export function conditionsOf(state: SessionState, token: Token): TokenCondition[] {
  const character = characterOf(state, token);
  if (!character) return Object.values(token.conditions);
  return character.character.sheet.conditions.map((condition) => ({
    id: condition.id,
    name: token.conditions[condition.id]?.name ?? nameFromId(condition.id),
    ...(condition.level === undefined ? {} : { level: condition.level }),
    ...(token.timers?.[condition.id] ? { until: token.timers[condition.id] } : {}),
  }));
}

export function nameFromId(id: string): string {
  const words = id.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/* ------------------------------------------------------------------ scenes */

export function shownScene(slice: EncounterState): Scene | undefined {
  return slice.activeId ? slice.scenes[slice.activeId] : undefined;
}

export function sceneOf(slice: EncounterState, sceneId: Id | undefined): Scene | undefined {
  return sceneId ? slice.scenes[sceneId] : shownScene(slice);
}

/** The scene a figure stands in. The shown scene is looked at first. */
export function sceneWith(slice: EncounterState, tokenId: Id): Scene | undefined {
  const shown = shownScene(slice);
  if (shown?.tokens[tokenId]) return shown;
  return Object.values(slice.scenes).find((scene) => scene.tokens[tokenId]);
}

export function sceneWithEffect(slice: EncounterState, effectId: Id): Scene | undefined {
  const shown = shownScene(slice);
  if (shown?.effects[effectId]) return shown;
  return Object.values(slice.scenes).find((scene) => scene.effects[effectId]);
}

/* ------------------------------------------------------------------- turns */

export function turnsOf(state: SessionState): TurnsState {
  return sliceOf(state, 'turns');
}

export function activeEntry(turns: TurnsState): TurnEntry | undefined {
  return turns.running ? turns.order.find((entry) => entry.id === turns.activeId) : undefined;
}

/** Figures whose eyes the players look through. */
export function lookers(scene: Scene, state: SessionState, viewer: Viewer, shared: boolean): Token[] {
  const party = Object.values(scene.tokens).filter(
    (token) => token.status !== 'dead' && (token.side === 'party' || controllersOf(state, token).length > 0),
  );
  if (shared || viewer.role !== 'player') return party;
  const own = party.filter((token) => controls(state, viewer, token));
  return own.length ? own : party;
}
