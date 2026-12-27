import { autoFill, checkSteps, lookup, picks, type Lookup } from '../shared/creation';
import { built } from '../shared/ruleset';
import type { Choices, CreationStep, GameId, Problem, Ruleset, RulesetData } from '../types';
import { encounter, interpret, takeDamage, withEdge } from './core';
import { EFFECTS_2014 } from './effects-2014';
import { EFFECTS_2024, TRAIT_LEVEL } from './effects-2024';
import { type Hero, readHero } from './hero';
import { deriveSheet, type Edition, remarks } from './sheet';
import { steps2014 } from './steps-2014';
import { steps2024 } from './steps-2024';

/** The same engine for both editions. What differs is in the steps, the effects and the data. */

interface Book {
  year: Hero['year'];
  gameId: GameId;
  steps: (hero: Hero, names: string[]) => CreationStep[];
  effects: Edition['effects'];
  traitLevel: Edition['traitLevel'];
}

export function trickOf(look: Lookup): (id: string) => string {
  return (id) => {
    const text = look.get('properties', id)?.text ?? '';
    return text.replace(/\n+/g, ' ');
  };
}

function check(book: Book, look: Lookup, choices: Choices, stepsOf: (choices: Choices) => CreationStep[]): Problem[] {
  const hero = readHero(book.year, book.gameId, look, choices);
  const problems = checkSteps(stepsOf(choices), choices, look);
  // The same skill twice is a waste: say so, wherever it was chosen.
  const chosen = picks(choices, 'skills').filter((id) => hero.givenSkills.has(id));
  for (const id of chosen) problems.push({ stepId: 'training', fieldId: 'skills', severity: 'error', message: `You already have ${look.get('skills', id)?.name ?? 'one of these skills'}. Choose another one.` });
  for (const message of remarks(hero)) problems.push({ stepId: 'equipment', severity: 'warning', message });
  return problems;
}

const fifthEdition = (book: Book) =>
  built((data: RulesetData): Ruleset => {
    const look = lookup(data.collections);
    const edition: Edition = { effects: book.effects, traitLevel: book.traitLevel, trick: trickOf(look) };
    const read = (choices: Choices) => readHero(book.year, book.gameId, look, choices);
    const namesOf = (hero: Hero) => {
      const fits = (data.names ?? []).filter((list) => list.for?.some((id) => id === hero.species?.id || id === hero.lineage?.id));
      return fits.flatMap((list) => list.first);
    };
    const stepsOf = (choices: Choices) => {
      const hero = read(choices);
      return book.steps(hero, namesOf(hero));
    };
    return {
      ...data,
      steps: stepsOf,
      check: (choices) => check(book, look, choices, stepsOf),
      derive: (choices) => deriveSheet(read(choices), edition),
      quickBuild: (pick, fixed = {}) => autoFill(stepsOf, pick, { level: 1, ...fixed }),
      interpret,
      withEdge,
      takeDamage,
      encounter,
    };
  });

export const createFifthEdition2024 = fifthEdition({ year: '2024', gameId: 'dnd5e-2024', steps: steps2024, effects: EFFECTS_2024, traitLevel: TRAIT_LEVEL });

export const createFifthEdition2014 = fifthEdition({ year: '2014', gameId: 'dnd5e-2014', steps: steps2014, effects: EFFECTS_2014, traitLevel: {} });
