import type { Ruleset, RulesetData } from '../types';

/** A ruleset that can be made again from other data. That is how packs are added. */
export interface BuiltRuleset extends Ruleset {
  readonly rebuild: (data: RulesetData) => Ruleset;
}

export type RulesetFactory = (data: RulesetData) => Ruleset;

/** Remembers how a ruleset was made, without showing up in JSON or in loops over its keys. */
export function built(factory: RulesetFactory): RulesetFactory {
  const make: RulesetFactory = (data) => {
    const ruleset = factory(data);
    Object.defineProperty(ruleset, 'rebuild', { value: make, enumerable: false });
    return ruleset;
  };
  return make;
}

/** Only the data of a ruleset, without its functions. */
export function dataOnly(ruleset: RulesetData): RulesetData {
  const { meta, sources, collectionDefs, collections, entities, environments, conditions, rollTypes, play, guide, tables, names, adventures } = ruleset;
  return {
    meta,
    sources,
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
