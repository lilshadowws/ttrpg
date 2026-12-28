import { REFERENCES } from '../books';
import type { ContentPack, DamageHit, DamageResult, DamageTarget, Entity, RuleOption, Ruleset, RulesetData } from '../types';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { DUNGEON_WORLD, OWN } from '../licences';
import { autoFill, lookup, picked } from '../shared/creation';
import { mergePacks } from '../shared/packs';
import { built } from '../shared/ruleset';
import basics from './data/moves.json';
import { FOES } from './foes';
import { GEAR } from './gear';
import { CONDITIONS, GUIDE, PLAY } from './guide';
import { check, derive, prepare, steps } from './hero';
import { ALIGNMENTS, BONDS, CHOICES, CLASSES, LOOKS, MOVES, NAMES, RACES, SETS } from './people';
import { GAME, interpret, ROLL_TYPES, withEdge } from './rolls';
import { SPELLS } from './spells';
import { STORY } from './story';
import { TABLES } from './tables';

const SHORT: Record<string, string> = {
  'hack-and-slash': 'Attack somebody up close who can fight back.', volley: 'Shoot or throw at somebody.', 'defy-danger': 'Do something although something bad is coming.', defend: 'Stand in front of somebody or something.',
  'spout-lore': 'Find out what you know about something.', 'discern-realities': 'Look closely and ask questions.', parley: 'Get somebody to do something for you.', 'aid-or-interfere': 'Help another hero, or get in their way.',
  'last-breath': 'You are dying. See what Death has to say.', encumbrance: 'You carry too much.', 'make-camp': 'Rest for the night.', 'take-watch': 'Stay awake while the others sleep.', 'undertake-a-perilous-journey': 'Travel through dangerous land.',
  'level-up': 'You have learned enough to rise.', 'end-of-session': 'What to do before you put the dice away.', carouse: 'Throw a big party.', supply: 'Buy something special.', recover: 'Rest in safety.', recruit: 'Look for people to hire.',
  'outstanding-warrants': 'Come back to where you caused trouble.', bolster: 'Practice for something to come.',
};
const BASICS: RuleOption[] = (basics as { id: string; name: string; kind: string; stat?: string; t: string }[]).map((move) => ({
  id: move.id, name: move.name, summary: SHORT[move.id] ?? move.name, text: move.t, source: 'dungeon-world', tags: ['move', 'basic'], facets: { class: 'Everybody', kind: move.kind, ...(move.stat ? { stat: move.stat.toUpperCase() } : {}) }, data: { ...move },
}));

const DATA: RulesetData = {
  meta: GAMES.find((game) => game.id === GAME)!,
  references: REFERENCES['dungeon-world'],
  sources: { 'dungeon-world': { label: 'Dungeon World', licence: DUNGEON_WORLD }, app: { label: 'This app', licence: OWN } },
  collectionDefs: [
    { id: 'classes', label: 'Classes', singular: 'Class', help: 'Eight of them. Each is in the group only once.', facets: [{ key: 'damage', label: 'Damage', type: 'choice' }] },
    { id: 'races', label: 'Peoples', singular: 'People', help: 'What they give you depends on the class.', facets: [{ key: 'classes', label: 'Class', type: 'choice' }] },
    { id: 'moves', label: 'Moves', singular: 'Move', help: 'Everything that has rules. The basic ones are for everybody.', facets: [{ key: 'class', label: 'Class', type: 'choice' }, { key: 'kind', label: 'When', type: 'choice' }, { key: 'stat', label: 'Stat', type: 'choice' }] },
    { id: 'spells', label: 'Spells', singular: 'Spell', help: 'Prayers of the Cleric and spells of the Wizard.', facets: [{ key: 'class', label: 'Class', type: 'choice' }, { key: 'level', label: 'Level', type: 'number' }, { key: 'ongoing', label: 'Keeps going', type: 'toggle' }] },
    { id: 'gear', label: 'Gear', singular: 'Thing', help: 'Weapons, armor and everything else, with their tags.', facets: [{ key: 'kind', label: 'Kind', type: 'choice' }, { key: 'range', label: 'Range', type: 'choice' }, { key: 'coins', label: 'Coins', type: 'number' }] },
  ],
  collections: { classes: CLASSES, races: RACES, moves: [...BASICS, ...MOVES], spells: SPELLS, gear: GEAR, choices: CHOICES, sets: SETS, alignments: ALIGNMENTS, bonds: BONDS, looks: LOOKS },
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

/** Armor comes off first, and at 0 a hero takes the last breath. */
export function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const armor = Math.max(0, Number.parseInt(target.stats?.armor ?? '0', 10) || 0);
  const factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  const amount = Math.max(0, Math.floor(hit.amount * factor));
  const hp = Math.max(0, target.vitals.hp ?? 0);
  const off = Math.min(hp, Math.max(0, amount - armor));
  if (!off) return { changes: [], title: 'No damage', detail: amount && armor ? `Armor ${armor} stops all of it.` : 'Nothing gets through.', down: hp === 0 };
  const left = hp - off;
  const blocked = armor ? `Armor stops ${Math.min(armor, amount)}. ` : '';
  return { changes: [{ vital: 'hp', delta: -off }], title: left ? `Lose ${off} hit points` : 'No hit points left', detail: left ? `${blocked}${left} left.` : `${blocked}A monster is done for. A hero takes the last breath: 2d6, and nothing is added.`, down: left === 0 };
}

/** What one hero at level 1 counts for, on the same scale as the danger of a monster. */
const HERO = 2.5;

export const createDungeonWorld = built((data: RulesetData): Ruleset => {
  const look = lookup(data.collections);
  return {
    ...data,
    steps: (choices) => steps(look, choices),
    check: (choices) => check(data, choices),
    derive: (choices) => derive(data, choices),
    quickBuild: (pick, fixed = {}) => {
      const hero = autoFill((choices) => steps(look, choices), pick, fixed);
      const casts = ['cleric', 'wizard'].includes(picked(hero, 'class') ?? '');
      return casts && !fixed.prepared ? { ...hero, prepared: prepare(look, hero, pick) } : hero;
    },
    interpret,
    withEdge,
    takeDamage,
    encounter: (party, foes: Entity[]) => {
      const points = foes.reduce((sum, foe) => sum + foe.challenge.value, 0);
      const budget = Math.max(HERO, party.reduce((sum, hero) => sum + HERO + (hero.level - 1) * 0.4, 0));
      const ratio = points / budget;
      return {
        label: !foes.length ? 'Nobody here yet' : ratio <= 0.5 ? 'They will manage' : ratio <= 1 ? 'A good fight' : ratio <= 1.7 ? 'Dangerous' : 'Somebody will take a last breath',
        detail: 'Only a rough guess, because this game has no such numbers. What the foes do matters more than how many they are.',
        points: Math.round(points * 10) / 10,
        budget: Math.round(budget * 10) / 10,
        ratio,
      };
    },
  };
});

export default function load(packs: ContentPack[]) {
  return createDungeonWorld(mergePacks(DATA, packs));
}
