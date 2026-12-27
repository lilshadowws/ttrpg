import { REFERENCES } from '../books';
import type { ContentPack, RulesetData } from '../types';
import { OWN } from '../licences';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { mergePacks } from '../shared/packs';
import { createDaggerheart } from './engine';
import { OWN_FOES } from './foes';
import { GUIDE } from './guide';
import { ANCESTRIES, CLASSES, COMMUNITIES, DOMAINS, SUBCLASSES, TRANSFORMATIONS } from './names';
import { ADVANCEMENTS, CONDITIONS, DAMAGE_TYPES, DIE_OPTIONS, EXPERIENCE_SLOTS, PLAY, RANGE_OPTIONS, TRAIT_OPTIONS } from './play';
import { ROLL_TYPES } from './rolls';
import { STORY } from './story';

const meta = GAMES.find((game) => game.id === 'daggerheart')!;

const choice = (key: string, label: string) => ({ key, label, type: 'choice' as const });
const number = (key: string, label: string) => ({ key, label, type: 'number' as const });

/** The public part of the game: our own words, names, and no numbers from the book. */
export const DAGGERHEART_DATA: RulesetData = {
  meta,
  references: REFERENCES.daggerheart,
  sources: { app: { label: 'This app', licence: OWN } },
  collectionDefs: [
    { id: 'classes', label: 'Classes', singular: 'Class', help: 'What a hero does best.', facets: [choice('domains', 'Domain')] },
    { id: 'subclasses', label: 'Subclasses', singular: 'Subclass', help: 'Two paths for every class.', facets: [choice('class', 'Class')] },
    { id: 'ancestries', label: 'Ancestries', singular: 'Ancestry', help: 'The peoples of the world.', facets: [] },
    { id: 'communities', label: 'Communities', singular: 'Community', help: 'The place that shaped you.', facets: [] },
    { id: 'transformations', label: 'Transformations', singular: 'Transformation', help: 'A gift with a price. Ask your Game Master.', facets: [] },
    { id: 'domains', label: 'Domains', singular: 'Domain', help: 'Ten themes of power. Every class has two.', facets: [] },
    { id: 'domain-cards', label: 'Domain cards', singular: 'Domain card', help: 'Your powers. You can have five ready at a time.', facets: [choice('domain', 'Domain'), number('level', 'Level'), choice('type', 'Type'), number('recall', 'Recall cost')] },
    { id: 'weapons', label: 'Weapons', singular: 'Weapon', help: 'Main weapons and what you hold in the other hand.', facets: [number('tier', 'Tier'), choice('slot', 'Hand'), choice('trait', 'Trait'), choice('range', 'Range'), choice('damage', 'Damage'), choice('hands', 'Hands')] },
    { id: 'armor', label: 'Armor', singular: 'Armor', help: 'Softens hits and sets your damage thresholds.', facets: [number('tier', 'Tier')] },
    { id: 'items', label: 'Items', singular: 'Item', help: 'Things you find and keep.', facets: [number('roll', 'Roll')] },
    { id: 'consumables', label: 'Consumables', singular: 'Consumable', help: 'Things you use up. Carry five of each at most.', facets: [number('roll', 'Roll')] },
    { id: 'beastforms', label: 'Animal forms', singular: 'Animal form', help: 'What a Druid can turn into.', facets: [number('tier', 'Tier')] },
    { id: 'stances', label: 'Stances', singular: 'Stance', help: 'How a Martial Artist stands in a fight.', facets: [number('tier', 'Tier')] },
    { id: 'companion-upgrades', label: 'Companion training', singular: 'Training', help: 'What an animal companion learns.', facets: [] },
    { id: 'advancements', label: 'Level-up choices', singular: 'Choice', help: 'You take two at every level.', facets: [] },
  ],
  collections: {
    classes: CLASSES,
    subclasses: SUBCLASSES,
    ancestries: ANCESTRIES,
    communities: COMMUNITIES,
    transformations: TRANSFORMATIONS,
    domains: DOMAINS,
    advancements: ADVANCEMENTS,
    'experience-slots': EXPERIENCE_SLOTS,
    traits: TRAIT_OPTIONS,
    ranges: RANGE_OPTIONS,
    dice: DIE_OPTIONS,
    'damage-types': DAMAGE_TYPES,
  },
  entities: OWN_FOES,
  environments: [],
  conditions: CONDITIONS,
  rollTypes: ROLL_TYPES,
  play: PLAY,
  guide: GUIDE,
  adventures: adventuresFor(STORY),
  needsPack: true,
};

/** `packs` are built in when the app is made on a private computer. See private-packs/README.md. */
export default function load(packs: ContentPack[]) {
  return createDaggerheart(mergePacks(DAGGERHEART_DATA, packs));
}
