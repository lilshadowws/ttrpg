import { seeded, seedFrom } from '@/core/random';
import type { Adventure, Ruleset, RulesetData } from '../types';
import { withReferences } from './references';

/** A ruleset that can be made again from other data. That is how packs are added. */
export interface BuiltRuleset extends Ruleset {
  readonly rebuild: (data: RulesetData) => Ruleset;
  readonly data: RulesetData;
}

export type RulesetFactory = (data: RulesetData) => Ruleset;

/**
 * The heroes of an adventure only say what matters: a dwarf, a fighter. The rest is filled in here, so they are complete
 * and legal with whatever content is loaded. It happens when somebody looks at them for the first time.
 */
function withHeroes(ruleset: Ruleset, adventures: Adventure[]): Adventure[] {
  return adventures.map((adventure) => ({
    ...adventure,
    heroes: adventure.heroes.map((hero) => {
      const random = seeded(seedFrom(hero.id));
      return { ...hero, choices: ruleset.quickBuild((n) => Math.floor(random() * n), { name: hero.name, ...hero.choices }) };
    }),
  }));
}

/** Remembers how a ruleset was made, without showing up in JSON or in loops over its keys. */
export function built(factory: RulesetFactory): RulesetFactory {
  const make: RulesetFactory = (data) => {
    const plainRules = factory(data);
    const ruleset: Ruleset = { ...plainRules, derive: (choices) => withReferences(data, plainRules.derive(choices)) };
    Object.defineProperty(ruleset, 'rebuild', { value: make, enumerable: false });
    Object.defineProperty(ruleset, 'data', { value: data, enumerable: false });
    if (data.adventures?.some((adventure) => adventure.heroes.length)) {
      const plain = data.adventures;
      let ready: Adventure[] | undefined;
      Object.defineProperty(ruleset, 'adventures', { get: () => (ready ??= withHeroes(ruleset, plain)), enumerable: true });
    }
    return ruleset;
  };
  return make;
}

/** Only the data of a ruleset, without its functions. */
export function dataOnly(ruleset: RulesetData): RulesetData {
  const made = (ruleset as Partial<BuiltRuleset>).data;
  if (made) return made;
  const { meta, sources, references, collectionDefs, collections, entities, environments, conditions, rollTypes, play, guide, tables, names, adventures } = ruleset;
  return {
    meta,
    sources,
    ...(references ? { references } : {}),
    collectionDefs,
    collections,
    entities,
    environments,
    conditions,
    rollTypes,
    play,
    guide,
    ...(tables ? { tables } : {}),
    ...(names ? { names } : {}),
    ...(adventures ? { adventures } : {}),
    ...(ruleset.needsPack ? { needsPack: true } : {}),
  };
}
