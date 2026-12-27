import type { Character } from '@/core/types/character';
import { seedFrom } from '@/core/random';
import type { Adventure, Choices, Ruleset } from '@/rules/types';

/** A finished hero for somebody who wants to play right away. */
export interface Ready {
  id: string;
  name: string;
  pitch: string;
  choices: Choices;
  /** Makes the same figure every time. */
  seed: number;
}

const load = () => import('@/features/characters');
let tools: ReturnType<typeof load> | null = null;
/** The part of the character creator that makes finished heroes. It loads when it is needed. */
export const heroTools = () => (tools ??= load());

/** The heroes of the adventure, or eight that show what the game has to offer. */
export function readyFor({ readyHeroes }: Awaited<ReturnType<typeof load>>, ruleset: Ruleset, adventure?: Adventure): Ready[] {
  if (adventure?.heroes.length) return adventure.heroes.map((hero) => ({ ...hero, seed: seedFrom(hero.id) % 100000 }));
  const seen = new Set<string>();
  return [...readyHeroes(ruleset, 0), ...readyHeroes(ruleset, 1)]
    .filter((hero) => !seen.has(hero.id) && seen.add(hero.id))
    .map((hero) => ({ id: hero.id, name: hero.name, pitch: hero.headline, choices: hero.draft.choices, seed: Number(hero.id.split('-').at(-1)) || seedFrom(hero.id) % 100000 }));
}

/** Makes a complete character of a ready hero, with figure and portrait. It is not saved yet. */
export async function readyCharacter(ruleset: Ruleset, hero: Ready, color: string): Promise<Character> {
  const { characterFrom } = await heroTools();
  return characterFrom(ruleset, hero.choices, { name: hero.name, color, seed: hero.seed });
}
