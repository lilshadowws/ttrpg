import { REFERENCES } from '../books';
import type { ContentPack, DamageHit, DamageResult, DamageTarget, Entity, Ruleset, RulesetData } from '../types';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { CAIRN, OWN } from '../licences';
import { autoFill, lookup, recordOf } from '../shared/creation';
import { mergePacks } from '../shared/packs';
import { built } from '../shared/ruleset';
import { FOES } from './foes';
import { GEAR, PACKAGES, RELICS } from './gear';
import { CONDITIONS, GUIDE, PLAY } from './guide';
import { BONUS, check, derive, steps } from './hero';
import { BACKGROUNDS, NAMES, TRAITS } from './people';
import { ABILITIES, GAME, interpret, ROLL_TYPES, withEdge } from './rolls';
import { SPELLS } from './spells';
import { STORY } from './story';
import { TABLES } from './tables';

const DATA: RulesetData = {
  meta: GAMES.find((game) => game.id === GAME)!,
  references: REFERENCES.cairn,
  sources: { cairn: { label: 'Cairn', licence: CAIRN }, app: { label: 'This app', licence: OWN } },
  collectionDefs: [
    { id: 'backgrounds', label: 'Backgrounds', singular: 'Background', help: 'What a hero did before. It says what they know.', facets: [] },
    { id: 'packages', label: 'Gear sets', singular: 'Gear set', help: 'Ready gear that comes close to a class in other games.', facets: [] },
    { id: 'gear', label: 'Gear', singular: 'Thing', help: 'Everything that fits into ten slots.', facets: [{ key: 'kind', label: 'Kind', type: 'choice' }, { key: 'slots', label: 'Slots', type: 'choice' }, { key: 'damage', label: 'Damage', type: 'choice' }, { key: 'cost', label: 'Gold', type: 'number' }] },
    { id: 'spells', label: 'Spells', singular: 'Spell', help: 'One hundred spells. Each lives in its own book.', facets: [{ key: 'group', label: 'What it changes', type: 'choice' }] },
    { id: 'relics', label: 'Relics', singular: 'Relic', help: 'Magic things with a few uses.', facets: [] },
    { id: 'character-traits', label: 'Traits', singular: 'Trait', help: 'What people see, and who you are.', facets: [{ key: 'kind', label: 'Kind', type: 'choice' }] },
  ],
  collections: { backgrounds: BACKGROUNDS, packages: PACKAGES, gear: GEAR, spells: SPELLS, relics: RELICS, 'character-traits': TRAITS, bonus: BONUS },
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

/** Armor comes off first. Then HP goes down, and what is left hits STR. */
export function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const armor = Math.max(0, Math.min(3, Number.parseInt(target.stats?.armor ?? '0', 10) || 0));
  const factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  const amount = Math.max(0, Math.floor(hit.amount * factor));
  const through = Math.max(0, amount - armor);
  if (!through) return { changes: [], title: 'No damage', detail: amount ? `Armor ${armor} stops all of it.` : 'Nothing gets through.', down: false };
  const hp = Math.max(0, target.vitals.hp ?? 0);
  const str = Math.max(0, target.vitals.str ?? 0);
  const blocked = armor ? `Armor stops ${armor}. ` : '';
  const offHp = Math.min(hp, through);
  const offStr = Math.min(str, through - offHp);
  const changes = [
    ...(offHp ? [{ vital: 'hp', delta: -offHp }] : []),
    ...(offStr ? [{ vital: 'str', delta: -offStr }] : []),
  ];
  const left = str - offStr;
  if (through > hp) {
    if (left <= 0) return { changes, title: 'STR is gone', detail: `${blocked}Nothing is left. This was the end.`, down: true };
    return { changes, title: `${offStr} off STR, now a STR save`, detail: `${blocked}Roll a d20: ${left} or less, or it is critical damage. Then they can only crawl and need help within the hour.`, down: false };
  }
  if (through === hp) return { changes, title: 'Exactly 0 HP', detail: `${blocked}A hero gets a scar now: number ${Math.min(12, through)} in the table of scars. A lone foe makes a WIL save or runs.`, down: false };
  return { changes, title: `Lose ${offHp} HP`, detail: `${blocked}${hp - offHp} left.`, down: false };
}

/** What one ordinary hero counts for, on the same scale as `Entity.challenge`. */
const HERO = 2.7;
/** Half as strong as the group is already a serious fight here. */
const FAIR = 0.6;

export const createCairn = built((data: RulesetData): Ruleset => {
  const look = lookup(data.collections);
  return {
    ...data,
    steps: (choices) => steps(look, choices),
    check: (choices) => check(data, choices),
    derive: (choices) => derive(data, choices),
    quickBuild: (pick, fixed = {}) => {
      // The dice of the rules: 3d6 for each ability, one d6 for HP, 3d6 gold.
      const roll = (count: number, sides: number) => Array.from({ length: count }, () => pick(sides) + 1).reduce((sum, value) => sum + value, 0);
      const abilities = Object.fromEntries(ABILITIES.map(({ id }) => [id, roll(3, 6)]));
      const given = recordOf(fixed, 'abilities');
      return autoFill((choices) => steps(look, choices), pick, { hp: roll(1, 6), age: roll(2, 20) + 10, gold: roll(3, 6), ...fixed, abilities: { ...abilities, ...given } });
    },
    interpret,
    withEdge,
    takeDamage,
    encounter: (party, foes: Entity[]) => {
      const points = foes.reduce((sum, foe) => sum + foe.challenge.value, 0);
      const budget = Math.max(HERO, party.length * HERO) * FAIR;
      const ratio = points / budget;
      return {
        label: !foes.length ? 'Nobody here yet' : ratio <= 0.6 ? 'They will manage' : ratio <= 1.1 ? 'Dangerous' : ratio <= 1.8 ? 'Somebody may die' : 'Run',
        detail: 'Only a rough guess, because this game has no such numbers. A clever plan changes everything, and running away is always allowed.',
        points: Math.round(points * 10) / 10,
        budget: Math.round(budget * 10) / 10,
        ratio,
      };
    },
  };
});

export default function load(packs: ContentPack[]) {
  return createCairn(mergePacks(DATA, packs));
}
