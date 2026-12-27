import { REFERENCES } from '../books';
import type { ContentPack, DamageHit, DamageResult, DamageTarget, Entity, Ruleset, RulesetData } from '../types';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { BASIC_FANTASY, OWN } from '../licences';
import { autoFill, dataOf, lookup, picked, recordOf } from '../shared/creation';
import { mergePacks } from '../shared/packs';
import { built } from '../shared/ruleset';
import { FOES } from './foes';
import { ARMOR, GEAR, KITS, MAGIC, WEAPONS } from './gear';
import { CONDITIONS, GUIDE, PLAY } from './guide';
import { check, derive, most, needs, steps } from './hero';
import { CLASSES, NAMES, RACES } from './people';
import { ABILITIES, type AbilityId, GAME, interpret, ROLL_TYPES, withEdge } from './rolls';
import { SPELLS } from './spells';
import { STORY } from './story';
import { TABLES } from './tables';

const DATA: RulesetData = {
  meta: GAMES.find((game) => game.id === GAME)!,
  references: REFERENCES['basic-fantasy'],
  sources: { 'basic-fantasy': { label: 'Basic Fantasy', licence: BASIC_FANTASY }, app: { label: 'This app', licence: OWN } },
  collectionDefs: [
    { id: 'races', label: 'Peoples', singular: 'People', help: 'Four of them, each with something they do better.', facets: [] },
    { id: 'classes', label: 'Classes', singular: 'Class', help: 'What a hero does best. Elves can be two at once.', facets: [{ key: 'prime', label: 'Needs', type: 'choice' }] },
    { id: 'spells', label: 'Spells', singular: 'Spell', help: 'The prayers of Clerics and the magic of Magic-Users.', facets: [{ key: 'class', label: 'Class', type: 'choice' }, { key: 'level', label: 'Level', type: 'number' }, { key: 'reversible', label: 'Can be reversed', type: 'toggle' }] },
    { id: 'weapons', label: 'Weapons', singular: 'Weapon', help: 'Large ones need both hands.', facets: [{ key: 'use', label: 'Use', type: 'choice' }, { key: 'size', label: 'Size', type: 'choice' }, { key: 'damage', label: 'Damage', type: 'choice' }, { key: 'cost', label: 'Gold', type: 'number' }] },
    { id: 'armor', label: 'Armor', singular: 'Armor', help: 'The higher the Armor Class, the harder you are to hit.', facets: [{ key: 'cost', label: 'Gold', type: 'number' }] },
    { id: 'gear', label: 'Gear', singular: 'Thing', help: 'Rope, light, food and everything else.', facets: [{ key: 'kind', label: 'Kind', type: 'choice' }, { key: 'cost', label: 'Gold', type: 'number' }] },
    { id: 'magic-items', label: 'Magic things', singular: 'Magic thing', help: 'What makes the way down worth it.', facets: [{ key: 'kind', label: 'Kind', type: 'choice' }] },
  ],
  collections: { races: RACES, classes: CLASSES, spells: SPELLS, weapons: WEAPONS, armor: ARMOR, gear: GEAR, 'magic-items': MAGIC, kits: KITS },
  entities: FOES,
  environments: [],
  conditions: CONDITIONS,
  rollTypes: ROLL_TYPES,
  play: PLAY,
  guide: GUIDE,
  tables: TABLES,
  names: NAMES,
  adventures: adventuresFor(STORY),
};

export function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  const amount = Math.max(0, Math.floor(hit.amount * factor));
  const hp = Math.max(0, target.vitals.hp ?? 0);
  const off = Math.min(hp, amount);
  if (!off) return { changes: [], title: 'No damage', detail: amount ? 'There is nothing left to lose.' : 'Nothing gets through.', down: hp === 0 };
  const left = hp - off;
  return {
    changes: [{ vital: 'hp', delta: -off }],
    title: left ? `Lose ${off} hit points` : 'No hit points left',
    detail: left ? `${left} left.` : 'At 0 this is the end. If your table is kinder, a friend can stop the bleeding with one round of help.',
    down: left === 0,
  };
}

export const createBasicFantasy = built((data: RulesetData): Ruleset => {
  const look = lookup(data.collections);
  return {
    ...data,
    steps: (choices) => steps(look, choices),
    check: (choices) => check(data, choices),
    derive: (choices) => derive(data, choices),
    quickBuild: (pick, fixed = {}) => {
      // People and class first, then the dice, sorted so that the class works.
      const who = autoFill((choices) => steps(look, choices).slice(0, 1), pick, fixed);
      const race = look.get('races', picked(who, 'race'));
      const cls = look.get('classes', picked(who, 'class'));
      const roll = () => pick(6) + pick(6) + pick(6) + 3;
      const rolled = ABILITIES.map(roll).sort((a, b) => b - a);
      const abilities = Object.fromEntries(dataOf<AbilityId[]>(cls, 'rank', ABILITIES.map(({ id }) => id)).map((id, index) => [id, rolled[index]]));
      for (const [id, least] of Object.entries(needs(race, cls))) abilities[id] = Math.max(abilities[id], least);
      for (const [id, limit] of Object.entries(most(race))) abilities[id] = Math.min(abilities[id], limit);
      return autoFill((choices) => steps(look, choices), pick, { ...who, abilities: { ...abilities, ...recordOf(fixed, 'abilities') } });
    },
    interpret,
    withEdge,
    takeDamage,
    encounter: (party, foes: Entity[]) => {
      const points = foes.reduce((sum, foe) => sum + foe.challenge.value + (foe.challenge.text.split('*').length - 1) * 0.5, 0);
      const budget = Math.max(1, party.reduce((sum, hero) => sum + hero.level, 0));
      const ratio = points / budget;
      return {
        label: !foes.length ? 'Nobody here yet' : ratio <= 0.5 ? 'They will manage' : ratio <= 1 ? 'A fair fight' : ratio <= 1.6 ? 'Dangerous' : 'Run',
        detail: 'The Hit Dice of the foes against the levels of the heroes. Only a rough guess: terrain, surprise and a good plan count for more.',
        points: Math.round(points * 10) / 10,
        budget,
        ratio,
      };
    },
  };
});

export default function load(packs: ContentPack[]) {
  return createBasicFantasy(mergePacks(DATA, packs));
}
