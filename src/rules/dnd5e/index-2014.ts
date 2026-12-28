import { REFERENCES } from '../books';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { OWN, SRD_51, SRD_521 } from '../licences';
import { mergePacks } from '../shared/packs';
import type { CollectionDef, ContentPack, RulesetData } from '../types';
import { ABILITY_OPTIONS, classOptions, COLLECTION, equipmentOf, featOptions, kitOptions, type PlainClass, type PlainFeat, propertyOptions, SIZES, SKILL_OPTIONS, subclassOptions } from './catalog';
import { classOptions2014, invocations2014, metamagic2014, type PlainChoice, styles2014 } from './choices-2014';
import { CLASSES_2014, SUBCLASSES_2014 } from './classes-2014';
import { rollTypes } from './core';
import classes from './data/2014/classes.json?raw';
import conditions from './data/2014/conditions.json?raw';
import equipment from './data/2014/equipment.json?raw';
import feats from './data/2014/feats.json?raw';
import magicItems from './data/2014/magic-items.json?raw';
import monsters from './data/2014/monsters.json?raw';
import options from './data/2014/options.json?raw';
import properties from './data/2014/properties.json?raw';
import rules from './data/2014/rules.json?raw';
import species from './data/2014/species.json?raw';
import spells from './data/2014/spells.json?raw';
import { createFifthEdition2014 } from './engine';
import { guide, playRules } from './guide';
import { plain } from './make';
import { type PlainMonster, readMonster } from './monsters';
import { conditionOf, magicItemOption, pageOption, type PlainMagicItem, type PlainPage, type PlainSpell, type PlainThing, spellOption } from './options';
import { ALIGNMENTS } from './people-2024';
import { backgrounds2014, LANGUAGES_2014, peopleOptions } from './people-2014';
import { rows } from './raw';
import { storyBinding } from './story';
import { NAMES, tablesFor } from './tables';

const GAME = 'dnd5e-2014';
const meta = GAMES.find((game) => game.id === GAME)!;

/** The words of this edition: peoples are "races" in the book, and there are no tricks for weapons. */
const DEFS: Partial<Record<string, Partial<CollectionDef>>> = {
  species: { label: 'Peoples', singular: 'People' },
  lineages: { label: 'Subraces', singular: 'Subrace', help: 'Branches of a people.' },
  backgrounds: { facets: [{ key: 'skills', label: 'Skills', type: 'choice' }] },
  feats: { facets: [] },
  weapons: { facets: COLLECTION.weapons.facets.filter((facet) => facet.key !== 'mastery') },
  properties: { facets: [] },
};

/** The one background that is free in this edition, with what it opens. */
const SHELTER = [
  {
    id: 'acolyte',
    n: 'Shelter of the Faithful',
    t: 'As an acolyte, you command the respect of those who share your faith, and you can perform the religious ceremonies of your deity. You and your adventuring companions can expect to receive free healing and care at a temple, shrine, or other established presence of your faith, though you must provide any material components needed for spells. Those who share your religion will support you (but only you) at a modest lifestyle.\n\nYou might also have ties to a specific temple dedicated to your chosen deity or pantheon, and you have a residence there. While near your temple, you can call upon the priests for assistance, provided the assistance you ask for is not hazardous and you remain in good standing with your temple.',
  },
];

function build(): RulesetData {
  const things = equipmentOf(rows<PlainThing>(equipment));
  const classRows = rows<PlainClass>(classes);
  const optionRows = rows<PlainChoice>(options);
  const spellRows = rows<PlainSpell>(spells);
  const names = new Map([...things.weapons, ...things.armor, ...things.gear].map((thing) => [thing.id, thing.name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  const { species: peoples, lineages } = peopleOptions(rows(species));
  const inOrder = ['classes', 'subclasses', 'species', 'lineages', 'backgrounds', 'feats', 'spells', 'weapons', 'armor', 'gear', 'magic-items', 'magic-weapons', 'magic-armor', 'invocations', 'metamagic', 'styles', 'languages', 'properties', 'rules'];
  return {
    meta,
    references: REFERENCES['dnd5e-2014'],
    sources: {
      srd: { label: 'System Reference Document 5.1', licence: SRD_51 },
      srd24: { label: 'System Reference Document 5.2.1', licence: SRD_521 },
      app: { label: 'Made for this app', licence: OWN },
    },
    collectionDefs: inOrder.map((id) => ({ ...COLLECTION[id], ...DEFS[id] })),
    collections: {
      classes: classOptions(CLASSES_2014, classRows, nameOf),
      subclasses: subclassOptions(classRows, SUBCLASSES_2014, CLASSES_2014),
      species: peoples,
      lineages,
      backgrounds: backgrounds2014(SHELTER, nameOf, (id) => names.has(id)),
      feats: [
        plain('ability-score-improvement', 'Two ability points', 'Two points for your abilities: 2 on one, or 1 on two of them.', { text: 'Raise one ability by 2, or two abilities by 1 each. No ability goes above 20 this way.', data: { kind: 'general', again: true } }),
        ...featOptions(rows<PlainFeat>(feats), { grappler: 'You hold on to people better, and can pin them down. Needs Strength 13.' }),
      ],
      styles: styles2014(optionRows),
      spells: spellRows.map((spell) => spellOption(spell, 'srd')),
      ...things,
      'magic-items': rows<PlainMagicItem>(magicItems).map((item) => magicItemOption(item, 'srd')),
      invocations: invocations2014(optionRows, spellRows),
      metamagic: metamagic2014(optionRows),
      'class-options': classOptions2014(optionRows),
      languages: LANGUAGES_2014,
      alignments: ALIGNMENTS,
      kits: kitOptions(CLASSES_2014, nameOf),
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
    play: playRules('2014', GAME),
    guide: guide('2014', GAME),
    tables: tablesFor(GAME),
    names: NAMES,
    adventures: adventuresFor(storyBinding('2014', GAME)),
  };
}

export default function load(packs: ContentPack[]) {
  return createFifthEdition2014(mergePacks(build(), packs));
}
