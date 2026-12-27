import type { IconType } from 'react-icons';
import {
  GiBackpack,
  GiBookshelf,
  GiBrokenShield,
  GiCastle,
  GiCharacter,
  GiCheckedShield,
  GiCrossedSwords,
  GiDragonHead,
  GiDwarfFace,
  GiMagicSwirl,
  GiNotebook,
  GiOpenBook,
  GiPotionBall,
  GiRollingDices,
  GiScrollUnfurled,
  GiSpellBook,
  GiTiedScroll,
  GiVillage,
  GiWolfHead,
} from 'react-icons/gi';
import type { CollectionDef, Condition, Entity, Environment, RuleOption, Ruleset } from '@/rules/types';

export type Thing =
  | { kind: 'option'; option: RuleOption; def: CollectionDef }
  | { kind: 'creature'; entity: Entity }
  | { kind: 'place'; place: Environment }
  | { kind: 'condition'; condition: Condition }
  | { kind: 'word'; meaning: string };

type FacetValue = string | number | boolean | string[];

export interface Entry {
  id: string;
  name: string;
  summary: string;
  /** Short text at the end of the line: "Level 3", "Tier 1". */
  mark?: string;
  facets: Record<string, FacetValue>;
  homebrew?: boolean;
  thing: Thing;
  /** Everything searchable, in lower case. */
  words: string;
}

export interface Shelf {
  id: string;
  label: string;
  singular: string;
  help: string;
  icon: IconType;
  facets: CollectionDef['facets'];
  entries: Entry[];
}

const ICONS: [RegExp, IconType][] = [
  [/^class(es)?$|playbook|calling|archetype/, GiCharacter],
  [/subclass|path|background|advancement/, GiCheckedShield],
  [/ancestr|species|race|kin|people|folk/, GiDwarfFace],
  [/communit|culture|origin/, GiVillage],
  [/domain|school|element/, GiMagicSwirl],
  [/card|spell|song|power|move|magic|prayer/, GiSpellBook],
  [/weapon/, GiCrossedSwords],
  [/armou?r|shield/, GiCheckedShield],
  [/potion|consumable/, GiPotionBall],
  [/item|gear|equipment|treasure|kit/, GiBackpack],
  [/beast|companion|animal|form/, GiWolfHead],
  [/dice/, GiRollingDices],
  [/feat|stance|talent|skill/, GiTiedScroll],
  [/rule/, GiOpenBook],
  [/frame|adventure|campaign/, GiScrollUnfurled],
];
const iconFor = (id: string): IconType => ICONS.find(([pattern]) => pattern.test(id))?.[1] ?? GiBookshelf;

const plain = (text: string) => text.toLowerCase();

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "arcana" becomes "Arcana", and an id that belongs to another shelf becomes its name. */
export function facetName(ruleset: Ruleset, key: string, value: string | number | boolean): string {
  if (typeof value !== 'string') return typeof value === 'number' ? String(value) : value ? 'Yes' : 'No';
  for (const id of [key, `${key}s`, `${key}es`]) {
    const found = ruleset.collections[id]?.find((option) => option.id === value);
    if (found) return found.name;
  }
  return capital(value.replace(/-/g, ' '));
}

export const CREATURES = 'creatures';
export const PLACES = 'places';
export const CONDITIONS = 'conditions';
export const WORDS = 'words';

type Challenged = { name: string; challenge: { value: number } };
const byChallenge = (a: Challenged, b: Challenged) => a.challenge.value - b.challenge.value || a.name.localeCompare(b.name);

const known = new WeakMap<Ruleset, Shelf[]>();

/** Everything a game knows, sorted into shelves. */
export function catalogue(ruleset: Ruleset): Shelf[] {
  let shelves = known.get(ruleset);
  if (!shelves) known.set(ruleset, (shelves = sort(ruleset)));
  return shelves;
}

function sort(ruleset: Ruleset): Shelf[] {
  const shelves: Shelf[] = [];
  for (const def of ruleset.collectionDefs) {
    const options = ruleset.collections[def.id] ?? [];
    if (!options.length) continue;
    // A filter that would leave everything in or has nothing to choose from only takes up room.
    const facets = def.facets.filter((facet) => new Set(options.flatMap((option) => option.facets[facet.key] ?? [])).size > 1);
    const number = facets.find((facet) => facet.type === 'number');
    shelves.push({
      id: def.id,
      label: def.label,
      singular: def.singular,
      help: def.help,
      icon: iconFor(def.id),
      facets,
      entries: options.map((option) => {
        const value = number ? option.facets[number.key] : undefined;
        return {
          id: option.id,
          name: option.name,
          summary: option.summary,
          ...(number && value !== undefined && { mark: `${number.label} ${String(value)}` }),
          facets: option.facets,
          homebrew: option.homebrew,
          thing: { kind: 'option', option, def },
          words: plain([option.name, option.summary, ...option.tags].join(' ')),
        };
      }),
    });
  }

  if (ruleset.entities.length) {
    const challenge = ruleset.entities[0]!.challenge.label;
    const creatures: Shelf = {
      id: CREATURES,
      label: 'Creatures',
      singular: 'Creature',
      help: 'Everyone the heroes can meet or fight.',
      icon: GiDragonHead,
      facets: [
        { key: 'challenge', label: challenge, type: 'number' },
        { key: 'category', label: 'Kind', type: 'choice' },
        { key: 'role', label: 'Role', type: 'choice' },
        { key: 'size', label: 'Size', type: 'choice' },
      ],
      entries: ruleset.entities.toSorted(byChallenge).map((entity) => ({
        id: entity.id,
        name: entity.name,
        summary: entity.summary,
        mark: `${entity.challenge.label} ${entity.challenge.text}`,
        facets: { challenge: entity.challenge.value, category: entity.category, ...(entity.role && { role: entity.role }), size: entity.size },
        homebrew: entity.homebrew,
        thing: { kind: 'creature', entity },
        words: plain([entity.name, entity.summary, entity.category, entity.role ?? '', ...entity.tags].join(' ')),
      })),
    };
    const roles = (key: string) => new Set(creatures.entries.map((entry) => entry.facets[key]));
    // Some games say the same thing twice.
    creatures.facets = creatures.facets.filter((facet) => roles(facet.key).size > 1 && !(facet.key === 'role' && creatures.entries.every((entry) => entry.facets.role === undefined || entry.facets.role === entry.facets.category)));
    shelves.push(creatures);
  }

  if (ruleset.environments.length) {
    shelves.push({
      id: PLACES,
      label: 'Places',
      singular: 'Place',
      help: 'Places with a will of their own, ready for a scene.',
      icon: GiCastle,
      facets: [
        { key: 'challenge', label: ruleset.environments[0]!.challenge.label, type: 'number' },
        { key: 'category', label: 'Kind', type: 'choice' },
      ],
      entries: ruleset.environments.toSorted(byChallenge).map((place) => ({
        id: place.id,
        name: place.name,
        summary: place.summary,
        mark: `${place.challenge.label} ${place.challenge.text}`,
        facets: { challenge: place.challenge.value, category: place.category },
        thing: { kind: 'place', place },
        words: plain([place.name, place.summary, place.category, ...place.boardTags].join(' ')),
      })),
    });
  }
  if (ruleset.conditions.length) {
    shelves.push({
      id: CONDITIONS,
      label: 'Conditions',
      singular: 'Condition',
      help: 'States that change what someone can do.',
      icon: GiBrokenShield,
      facets: [],
      entries: ruleset.conditions.map((condition) => ({
        id: condition.id,
        name: condition.name,
        summary: condition.summary,
        facets: {},
        thing: { kind: 'condition', condition },
        words: plain(`${condition.name} ${condition.summary}`),
      })),
    });
  }
  if (ruleset.guide.glossary.length) {
    shelves.push({
      id: WORDS,
      label: 'Words',
      singular: 'Word',
      help: 'What the words at the table mean.',
      icon: GiNotebook,
      facets: [],
      entries: ruleset.guide.glossary.map(({ term, meaning }) => ({
        id: plain(term).replace(/[^a-z0-9]+/g, '-'),
        name: term,
        summary: meaning,
        facets: {},
        thing: { kind: 'word', meaning },
        words: plain(`${term} ${meaning}`),
      })),
    });
  }
  return shelves;
}

export type Filters = Record<string, string>;

export function matches(entry: Entry, filters: Filters): boolean {
  return Object.entries(filters).every(([key, wanted]) => {
    if (!wanted) return true;
    const value = entry.facets[key];
    return Array.isArray(value) ? value.includes(wanted) : String(value) === wanted;
  });
}

/** Best matches first: names that start with it, names that contain it, then everything else that mentions it. */
export function search(entries: readonly Entry[], query: string): Entry[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...entries];
  const whole = words.join(' ');
  const rank = (entry: Entry) => {
    const name = plain(entry.name);
    if (name === whole) return 0;
    if (name.startsWith(whole)) return 1;
    if (words.every((word) => name.includes(word))) return 2;
    return words.every((word) => entry.words.includes(word)) ? 3 : 9;
  };
  return entries
    .map((entry) => ({ entry, order: rank(entry) }))
    .filter(({ order }) => order < 9)
    .sort((a, b) => a.order - b.order)
    .map(({ entry }) => entry);
}
