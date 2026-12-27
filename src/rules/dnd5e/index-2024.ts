import { REFERENCES } from '../books';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { OWN, SRD_521 } from '../licences';
import { mergePacks } from '../shared/packs';
import type { ContentPack, RulesetData } from '../types';
import classes from './data/2024/classes.json?raw';
import conditions from './data/2024/conditions.json?raw';
import equipment from './data/2024/equipment.json?raw';
import feats from './data/2024/feats.json?raw';
import magicItems from './data/2024/magic-items.json?raw';
import monsters from './data/2024/monsters.json?raw';
import options from './data/2024/options.json?raw';
import properties from './data/2024/properties.json?raw';
import rules from './data/2024/rules.json?raw';
import species from './data/2024/species.json?raw';
import spells from './data/2024/spells.json?raw';
import { ABILITY_OPTIONS, classOptions, COLLECTION, equipmentOf, featOptions, kitOptions, type PlainClass, type PlainFeat, propertyOptions, SIZES, SKILL_OPTIONS, subclassOptions } from './catalog';
import { CLASS_OPTIONS_2024, FEATS_ABOUT, invocationOptions, metamagicOptions, OWN_STYLES, SUBCLASSES_2024 } from './choices-2024';
import { CLASSES_2024 } from './classes-2024';
import { abilityName, rollTypes } from './core';
import { createFifthEdition2024 } from './engine';
import { guide, playRules } from './guide';
import { plain } from './make';
import { type PlainMonster, readMonster } from './monsters';
import { conditionOf, magicItemOption, pageOption, type PlainMagicItem, type PlainPage, type PlainSpell, type PlainThing, spellOption } from './options';
import { ALIGNMENTS, backgroundOptions, LANGUAGES_2024, LINEAGES_2024, type PlainSpecies, speciesOptions } from './people-2024';
import { rows } from './raw';
import { storyBinding } from './story';
import { NAMES, tablesFor } from './tables';

const GAME = 'dnd5e-2024';
const meta = GAMES.find((game) => game.id === GAME)!;

function build(): RulesetData {
  const things = equipmentOf(rows<PlainThing>(equipment));
  const classRows = rows<PlainClass>(classes);
  const optionRows = rows<PlainPage>(options);
  const spellRows = rows<PlainSpell>(spells);
  const featRows = featOptions(rows<PlainFeat>(feats), FEATS_ABOUT);
  const names = new Map([...things.weapons, ...things.armor, ...things.gear].map((thing) => [thing.id, thing.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const spellIds = new Set(spellRows.map((spell) => spell.id));
  const featName = (id: string) => featRows.find((feat) => feat.id === id)?.name ?? id;
  const inOrder = ['classes', 'subclasses', 'species', 'lineages', 'backgrounds', 'feats', 'spells', 'weapons', 'armor', 'gear', 'magic-items', 'magic-weapons', 'magic-armor', 'invocations', 'metamagic', 'styles', 'languages', 'properties', 'rules'];
  return {
    meta,
    references: REFERENCES['dnd5e-2024'],
    sources: {
      srd: { label: 'System Reference Document 5.2.1', licence: SRD_521 },
      app: { label: 'Made for this app', licence: OWN },
    },
    collectionDefs: inOrder.map((id) => COLLECTION[id]),
    collections: {
      classes: classOptions(CLASSES_2024, classRows, nameOf),
      subclasses: subclassOptions(classRows, SUBCLASSES_2024, CLASSES_2024),
      species: speciesOptions(rows<PlainSpecies>(species)),
      lineages: LINEAGES_2024,
      backgrounds: backgroundOptions(featName, abilityName, nameOf),
      feats: featRows.filter((feat) => feat.data?.kind !== 'fighting-style'),
      styles: [...featRows.filter((feat) => feat.data?.kind === 'fighting-style'), ...OWN_STYLES],
      spells: spellRows.map((spell) => spellOption(spell, 'srd')),
      ...things,
      'magic-items': rows<PlainMagicItem>(magicItems).map((item) => magicItemOption(item, 'srd')),
      invocations: invocationOptions(optionRows, (id) => spellIds.has(id)),
      metamagic: metamagicOptions(optionRows),
      'class-options': CLASS_OPTIONS_2024,
      languages: LANGUAGES_2024,
      alignments: ALIGNMENTS,
      kits: [
        ...kitOptions(CLASSES_2024, nameOf),
        plain('background-things', 'The things from your past', 'What your background lists, and a little gold.'),
        plain('background-gold', '50 gold pieces', 'You sold it all.'),
      ],
      skills: SKILL_OPTIONS,
      abilities: ABILITY_OPTIONS,
      sizes: SIZES,
      properties: propertyOptions(rows<PlainPage>(properties)),
      rules: rows<PlainPage>(rules).map((page) => pageOption(page, 'srd')),
    },
    entities: rows<PlainMonster>(monsters).map((monster) => readMonster(GAME, 'srd', monster)),
    environments: [],
    conditions: rows<PlainPage>(conditions).map(conditionOf),
    rollTypes: rollTypes(GAME),
    play: playRules('2024', GAME),
    guide: guide('2024', GAME),
    tables: tablesFor(GAME),
    names: NAMES,
    adventures: adventuresFor(storyBinding('2024', GAME)),
  };
}

export default function load(packs: ContentPack[]) {
  return createFifthEdition2024(mergePacks(build(), packs));
}
