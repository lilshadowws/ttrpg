import { REFERENCES } from '../books';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { OWN, TWILIGHT_SWORD } from '../licences';
import { mergePacks } from '../shared/packs';
import type { ContentPack, RulesetData } from '../types';
import { createTwilightSword } from './engine';
import { FEATS } from './feats';
import { FOES } from './foes';
import { ARMOUR, CONSUMABLES, INGREDIENTS, ITEMS, KITS, OWN_KIT, SHIELDS, WEAPONS } from './gear';
import { CONDITIONS, GUIDE, PLAY } from './guide';
import { SPELLS } from './magic';
import { option } from './make';
import { ANIMALS, KIN, ORIGINS, WAYS } from './people';
import { readPlaces } from './places';
import { ABILITIES, ROLL_TYPES } from './rolls';
import { STORY } from './story';
import { NAMES, TABLES } from './tables';

const meta = GAMES.find((game) => game.id === 'twilight-sword')!;
const choice = (key: string, label: string) => ({ key, label, type: 'choice' as const });
const number = (key: string, label: string) => ({ key, label, type: 'number' as const });
const toggle = (key: string, label: string) => ({ key, label, type: 'toggle' as const });

/**
 * Twilight Sword has no open licence. Nothing in this folder is copied from the book: the rules are explained in our
 * own words, the names of Kin and Ways are the ones shown in public, and every feat, spell, item, foe and place is
 * made for this app. Please keep it that way.
 */
export const TWILIGHT_SWORD_DATA: RulesetData = {
  meta,
  references: REFERENCES['twilight-sword'],
  sources: {
    app: { label: 'Made for this app', licence: OWN },
    preview: { label: 'Shown in public, in our own words', licence: TWILIGHT_SWORD },
  },
  collectionDefs: [
    { id: 'kin', label: 'Kin', singular: 'Kin', help: 'The peoples of the world.', facets: [] },
    { id: 'ways', label: 'Ways', singular: 'Way', help: 'What a champion is good at.', facets: [] },
    { id: 'feats', label: 'Feats', singular: 'Feat', help: 'Special moves. You begin with one.', facets: [choice('way', 'Way'), choice('cost', 'Cost')] },
    { id: 'spells', label: 'Spells and songs', singular: 'Spell', help: 'Arcane spells, blessings and songs. Each one is free once between two rests.', facets: [choice('kind', 'Kind'), choice('element', 'Element'), choice('range', 'Reach')] },
    { id: 'weapons', label: 'Weapons', singular: 'Weapon', help: 'From the frying pan to the glass sword.', facets: [choice('damage', 'Damage'), choice('range', 'Reach'), choice('keywords', 'Good at'), number('price', 'Price'), toggle('treasure', 'Treasure')] },
    { id: 'armour', label: 'Armour', singular: 'Armour', help: 'Takes a bit off every hit.', facets: [number('armour', 'Armour'), choice('weight', 'Weight'), number('price', 'Price'), toggle('treasure', 'Treasure')] },
    { id: 'shields', label: 'Shields', singular: 'Shield', help: 'Makes you better at parrying.', facets: [number('price', 'Price')] },
    { id: 'items', label: 'Useful things', singular: 'Thing', help: 'Tools, travel gear and instruments.', facets: [choice('kind', 'Kind'), number('price', 'Price')] },
    { id: 'consumables', label: 'Things to use up', singular: 'Thing', help: 'Tonics, cakes and bombs.', facets: [number('price', 'Price')] },
    { id: 'ingredients', label: 'Ingredients', singular: 'Ingredient', help: 'Throw up to three into the pot when you make camp.', facets: [choice('region', 'Region')] },
    { id: 'kits', label: 'Ready sets', singular: 'Set', help: 'Equipment to start with, two for each Way.', facets: [choice('way', 'Way')] },
    { id: 'origins', label: 'Origins', singular: 'Origin', help: 'Where a champion comes from, or doesn’t.', facets: [] },
    { id: 'animals', label: 'Animal friends', singular: 'Animal', help: 'They come along if you ask nicely.', facets: [] },
  ],
  collections: {
    kin: KIN,
    ways: WAYS,
    feats: FEATS,
    spells: SPELLS,
    weapons: WEAPONS,
    armour: ARMOUR,
    shields: SHIELDS,
    items: ITEMS,
    consumables: CONSUMABLES,
    ingredients: INGREDIENTS,
    kits: [...KITS, OWN_KIT],
    origins: ORIGINS,
    animals: ANIMALS,
    abilities: ABILITIES.map((ability) => option(ability.id, ability.label, ability.help)),
  },
  entities: FOES,
  environments: readPlaces(FOES),
  conditions: CONDITIONS,
  rollTypes: ROLL_TYPES,
  play: PLAY,
  guide: GUIDE,
  tables: TABLES,
  names: NAMES,
  adventures: adventuresFor(STORY),
};

export default function load(packs: ContentPack[]) {
  return createTwilightSword(mergePacks(TWILIGHT_SWORD_DATA, packs));
}
