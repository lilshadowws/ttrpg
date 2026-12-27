import { randomSeed } from '@/core/random';
import { putAsset } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { Choices, Ruleset } from '@/rules/types';
import { newDraft, toCharacter } from './model';
import { randomName } from './names';
import { takePortrait } from './stage/portrait';

const COLORS = ['#e0574f', '#3f8fd6', '#46a36b', '#e09f2d', '#9a63d1', '#d65f9c', '#24a3a3', '#8d8a34', '#c46a3b', '#6b7fe0'];

export interface HeroOptions {
  name?: string;
  color?: string;
  /** The same seed gives the same name, colours and details of the figure. */
  seed?: number;
  /** Leave the picture out when there is no time for it. Default true. */
  portrait?: boolean;
}

/**
 * A complete character from answers to the questions of a game: name, figure in the clothes of the class with the
 * chosen weapon, and a portrait. Not saved yet: `collection('characters').put(…)` or `characters/add` does that.
 */
export async function characterFrom(ruleset: Ruleset, choices: Choices, options: HeroOptions = {}): Promise<Character> {
  const seed = options.seed ?? randomSeed() % 100000;
  const draft = newDraft(ruleset, options.color ?? COLORS[seed % COLORS.length]!, choices, seed);
  const name = options.name?.trim() || randomName(ruleset, draft.choices, seed);
  const character = toCharacter({ ...draft, name }, ruleset);
  if (options.portrait === false) return character;
  try {
    return { ...character, portrait: await putAsset(await takePortrait(character.appearance, character.gameId, character.color)) };
  } catch (error) {
    // Without a picture the initials stand in for it.
    console.error('The portrait could not be made', error);
    return character;
  }
}
