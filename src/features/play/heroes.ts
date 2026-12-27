import { newId } from '@/core/ids';
import { emptySheet, type Character } from '@/core/types/character';
import type { Adventure, Ruleset } from '@/rules/types';

export type ReadyHero = Adventure['heroes'][number];

/** Makes a complete character from the choices of a ready hero. It is not saved yet. */
export async function readyCharacter(ruleset: Ruleset, hero: ReadyHero, color: string): Promise<Character> {
  const sheet = ruleset.derive(hero.choices);
  const at = Date.now();
  return {
    v: 1,
    id: newId(),
    name: hero.name,
    gameId: ruleset.meta.id,
    createdAt: at,
    updatedAt: at,
    level: sheet.level,
    headline: sheet.headline,
    choices: hero.choices,
    sheet: emptySheet(),
    appearance: { builder: 'humanoid', params: {} },
    color,
  };
}
