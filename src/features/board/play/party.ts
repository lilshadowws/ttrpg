/** The heroes of the table as figures: who stands on the board, who doesn't yet. */

import { dispatch, type SessionState } from '@/core/session';
import type { Character } from '@/core/types/character';
import type { Ruleset } from '@/rules/types';
import { charactersOf } from '../encounter/people';
import { startSpots, statsFromSheet, tokenFromCharacter } from '../encounter/place';
import type { Scene, Token } from '../model/types';
import { sheetOf } from './deeds';
import type { Now } from './now';

export function partyTokens({ scene }: Now): Token[] {
  return Object.values(scene.tokens).filter((token) => token.kind === 'character' && token.status !== 'dead');
}

export function missingHeroes(session: SessionState, scene: Scene): Character[] {
  const present = new Set(Object.values(scene.tokens).map((token) => token.characterId));
  return Object.values(charactersOf(session))
    .map((entry) => entry.character)
    .filter((character) => !present.has(character.id));
}

/**
 * Figures for heroes who are not in the scene yet, at the marked start. `before` has the figures they had elsewhere:
 * their light and their size come along.
 */
export function heroesFor(scene: Scene, heroes: readonly Character[], ruleset: Ruleset, before: ReadonlyMap<string, Token> = new Map()): Token[] {
  const spots = startSpots(scene, heroes.length);
  return heroes.slice(0, spots.length).map((hero, i) => {
    const token = tokenFromCharacter(hero, sheetOf(hero.choices, ruleset), spots[i], { facing: Math.PI });
    const { light, aura, controllers, status, deathSaves, concentration, timers } = before.get(hero.id) ?? {};
    return { ...token, ...(light ? { light } : {}), ...(aura ? { aura } : {}), ...(controllers ? { controllers } : {}), ...(status ? { status } : {}), ...(deathSaves ? { deathSaves } : {}), ...(concentration ? { concentration } : {}), ...(timers ? { timers } : {}) };
  });
}

export async function bringHeroes(session: SessionState, scene: Scene, ruleset: Ruleset) {
  const tokens = heroesFor(scene, missingHeroes(session, scene), ruleset);
  if (tokens.length) await dispatch({ type: 'encounter/addTokens', payload: { sceneId: scene.id, tokens } });
}

/** The numbers of heroes whose sheet changed since their figure was put down. */
export function outdatedHeroes(session: SessionState, scene: Scene, ruleset: Ruleset): { id: string; stats: Token['stats'] }[] {
  const characters = charactersOf(session);
  return Object.values(scene.tokens).flatMap((token) => {
    const character = token.characterId ? characters[token.characterId]?.character : undefined;
    if (!character) return [];
    const stats = statsFromSheet(sheetOf(character.choices, ruleset));
    return JSON.stringify(stats) === JSON.stringify(token.stats) ? [] : [{ id: token.id, stats }];
  });
}
