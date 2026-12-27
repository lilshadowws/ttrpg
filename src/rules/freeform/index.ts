import { REFERENCES } from '../books';
import type { Choices, Condition, ContentPack, CreationStep, DamageHit, DamageResult, DamageTarget, DerivedSheet, Entity, Field, Guide, PlayRules, RolledDie, RollOutcome, RollSpec, RollType, RuleOption, Ruleset, RulesetData, Vital } from '../types';
import { adventuresFor } from '../adventures';
import { GAMES } from '../games';
import { OWN } from '../licences';
import { autoFill, checkSteps, clamp, dataOf, lookup, numberOf, picked, textOf } from '../shared/creation';
import { mergePacks, slug } from '../shared/packs';
import { group, live, parseDice, respec, rollType, signed, spec, sumDice } from '../shared/roll';
import { built } from '../shared/ruleset';
import { FOES } from './foes';
import { storyBinding } from './story';

const GAME = 'freeform';
const meta = GAMES.find((game) => game.id === GAME)!;

const option = (id: string, name: string, summary: string, data?: Record<string, unknown>): RuleOption => ({
  id,
  name,
  summary,
  source: 'app',
  tags: [],
  facets: {},
  ...(data ? { data } : {}),
});

/* --------------------------------------------------------------------- dice */

const CORE: RuleOption[] = [
  option('d20', 'd20', 'One twenty-sided die plus a number. Every result is equally likely, so luck matters a lot.', { dice: [[1, 20]] }),
  option('2d6', '2d6', 'Two ordinary dice. Middling results are common, and you surely have them at home.', { dice: [[2, 6]] }),
  option('3d6', '3d6', 'Three ordinary dice. Your numbers matter more than your luck.', { dice: [[3, 6]] }),
  option('2d10', '2d10', 'Two ten-sided dice. Between the two others.', { dice: [[2, 10]] }),
  option('d12', 'd12', 'One twelve-sided die.', { dice: [[1, 12]] }),
  option('d100', 'd100', 'Roll your number or lower. A trait of 60 works six times out of ten.', { dice: [[1, 100]], under: true }),
  option('4df', '4 fate dice', 'Each die shows plus, minus or nothing. Results stay close to your number.', { dice: [[4, 3]], fate: true }),
];

const FATE: (number | string)[] = [-1, 0, 1];

function coreSpec(core: RuleOption | undefined, label: string, value: number): RollSpec {
  const dice = dataOf<[number, number][]>(core, 'dice', [[1, 20]]).map(([count, sides]) =>
    group(count, sides, 'main', dataOf(core, 'fate', false) ? { faces: FATE } : {}),
  );
  if (dataOf(core, 'under', false)) return spec({ label, gameId: GAME, rollType: 'under', dice, target: { label, value } });
  return spec({ label, gameId: GAME, rollType: 'core', dice, parts: [{ label, value }] });
}

const plain = (count: number, sides: number, label: string, help: string): RollType => rollType(`d${sides}`, 'Single dice', label, help, [group(count, sides)], { edge: 'keep-of-two' });

const ROLL_TYPES: RollType[] = [
  rollType('core', 'Core', 'Your main roll', 'The dice you chose for your game, plus one of your numbers. Reach the target or beat it.', [group(1, 20)], {
    edge: 'keep-of-two',
    compare: 'total-at-least',
    targetLabel: 'Target',
    targets: [
      { label: 'Easy', value: 8 },
      { label: 'Fair', value: 12 },
      { label: 'Hard', value: 16 },
      { label: 'Very hard', value: 20 },
    ],
  }),
  rollType('under', 'Core', 'Roll under', 'Roll your number or lower on a d100.', [group(1, 100)], { edge: 'keep-of-two', compare: 'at-most', targetLabel: 'Your number' }),
  rollType('damage', 'Combat', 'Damage', 'How much it hurts.', [group(1, 8, 'damage')]),
  rollType('exploding', 'Special', 'Exploding d6', 'Every 6 is rolled again and added on.', [group(1, 6, 'main', { explode: 6 })]),
  rollType('pool', 'Special', 'Dice pool', 'Roll a handful and count every 5 and 6.', [group(5, 6, 'main', { success: 5 })], { compare: 'none' }),
  rollType('fate', 'Special', 'Fate dice', 'Four dice with plus, minus and blank sides.', [group(4, 3, 'main', { faces: FATE })]),
  rollType('stats', 'Special', '4d6, drop the lowest', 'The classic way to roll up a hero.', [group(4, 6, 'main', { keep: { mode: 'highest', count: 3 } })]),
  plain(1, 2, 'Coin', 'Heads or tails.'),
  plain(1, 3, 'd3', 'One of three.'),
  plain(1, 4, 'd4', 'One four-sided die.'),
  plain(1, 6, 'd6', 'One six-sided die.'),
  plain(1, 8, 'd8', 'One eight-sided die.'),
  plain(1, 10, 'd10', 'One ten-sided die.'),
  plain(1, 12, 'd12', 'One twelve-sided die.'),
  plain(1, 20, 'd20', 'One twenty-sided die.'),
  plain(1, 100, 'd100', 'Percent.'),
];

export function interpret(roll: RollSpec, dice: RolledDie[]): RollOutcome {
  const total = sumDice(dice) + roll.modifier;
  const kept = live(dice);
  const base = { total, effects: [] };
  const pool = roll.dice.find((entry) => entry.success !== undefined);
  if (pool?.success !== undefined) {
    const hits = kept.filter((die) => die.value >= pool.success!).length;
    return { ...base, total: hits, tone: hits ? 'success' : 'failure', title: hits === 1 ? '1 success' : `${hits} successes`, detail: `Every ${pool.success} or higher counts.` };
  }
  const single = kept.length === 1 ? kept[0] : undefined;
  const under = roll.rollType === 'under';
  if (!roll.target) {
    if (single && single.sides === 20 && single.value === 20) return { ...base, tone: 'critical', title: String(total), detail: 'The highest roll there is.' };
    if (single && single.sides === 20 && single.value === 1) return { ...base, tone: 'fumble', title: String(total), detail: 'The lowest roll there is.' };
    return { ...base, tone: 'neutral', title: String(total), detail: '' };
  }
  const { label, value } = roll.target;
  const good = under ? total <= value : total >= value;
  const best = single && (under ? single.value <= Math.max(1, Math.floor(value / 10)) : single.value === single.sides);
  const worst = single && single.sides >= 12 && (under ? single.value >= 96 : single.value === 1);
  return {
    ...base,
    tone: good && best ? 'critical' : !good && worst ? 'fumble' : good ? 'success' : 'failure',
    title: good ? (best ? 'It works, and how' : 'It works') : worst ? 'It goes badly wrong' : 'It does not work',
    detail: under ? `${total} against ${label} ${value}. Lower is better.` : `${total} against ${label} ${value}.`,
  };
}

/** Better or worse odds work the same for every kind of dice: roll one more and keep the best or the worst. */
export function withEdge(roll: RollSpec, edge: number): RollSpec {
  const first = roll.dice[0];
  if (!edge || !first) return roll;
  const count = first.keep?.count ?? first.count;
  const wantHigh = edge > 0 !== (roll.rollType === 'under');
  const next = { ...first, count: count + Math.abs(edge), keep: { mode: wantHigh ? ('highest' as const) : ('lowest' as const), count } };
  return respec(roll, { dice: [next, ...roll.dice.slice(1)] });
}

/* ---------------------------------------------------------------- characters */

const TRAITS = 'Strength, Agility, Toughness, Wits, Will, Charm';
const lines = (text: string) =>
  text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
const words = (text: string) => [...new Set(text.split(/[,\n]+/).map((word) => word.trim()).filter(Boolean))].slice(0, 10);
const traitNames = (choices: Choices) => words(textOf(choices, 'trait-names') || TRAITS);

function steps(choices: Choices): CreationStep[] {
  const under = picked(choices, 'core') === 'd100';
  return [
    {
      id: 'who',
      title: 'Who are you?',
      help: 'One line is enough. You can make up the rest while you play.',
      fields: [
        { kind: 'text', id: 'concept', label: 'Who you are', placeholder: 'A retired knight who bakes', suggestions: ['A retired knight who bakes', 'A thief with a good heart', 'The last pupil of a lost school', 'A sailor who is afraid of water', 'A very small giant', 'A bard who only knows sad songs'] },
        { kind: 'text', id: 'people', label: 'Your people', optional: true, placeholder: 'Human, fox, living statue…', suggestions: ['Human', 'Elf', 'Dwarf', 'Orc', 'Goblin', 'Cat folk'] },
        { kind: 'number', id: 'level', label: 'Level', min: 1, max: 20, start: 1 },
      ],
    },
    {
      id: 'dice',
      title: 'Which dice do you use?',
      help: 'This is the roll for everything that could go wrong. The whole table should use the same.',
      fields: [
        { kind: 'pick', id: 'core', label: 'Main dice', collection: 'core-dice', options: CORE.map((entry) => entry.id), min: 1, max: 1, layout: 'cards', suggested: ['d20'] },
        { kind: 'text', id: 'trait-names', label: 'Your traits', help: 'Up to ten names with commas between them. Rename them to fit your game.', placeholder: TRAITS, optional: true },
      ],
    },
    {
      id: 'numbers',
      title: 'What are you good at?',
      help: under ? 'Give each trait a number from 1 to 100. You roll that number or lower.' : 'Give each trait a number. It is added to your roll. From −3 to +5 is a good range for most games.',
      fields: traitNames(choices).map(
        (name, index): Field => ({ kind: 'number', id: `trait-${index + 1}`, label: name, min: under ? 0 : -10, max: under ? 100 : 30, start: under ? 50 : [3, 2, 1, 1, 0, 0][index] ?? 0 }),
      ),
    },
    {
      id: 'health',
      title: 'How much can you take?',
      help: 'Hit Points go down when you are hurt. Defence is what an enemy has to roll to hit you.',
      fields: [
        { kind: 'number', id: 'hp', label: 'Hit Points', min: 1, max: 500, start: 12 },
        { kind: 'number', id: 'defence', label: 'Defence', min: 0, max: 60, start: 12 },
        { kind: 'number', id: 'speed', label: 'Speed in feet', min: 0, max: 200, start: 30 },
        { kind: 'text', id: 'tracks', label: 'Other things to count', optional: true, placeholder: 'Mana 6, Luck 3', help: 'A name and a number each, with commas between them. You get a row of boxes for each.' },
      ],
    },
    {
      id: 'actions',
      title: 'What can you do?',
      help: 'One per line. The dice you write here can be rolled from the sheet.',
      optional: true,
      fields: [
        { kind: 'text', id: 'attacks', label: 'Attacks', multiline: true, optional: true, placeholder: 'Old sword, +4, 1d8+2', suggestions: ['Old sword, +4, 1d8+2', 'Frying pan, +3, 1d6+1', 'Crooked bow, +4, 1d8+1'] },
        { kind: 'text', id: 'skills', label: 'Skills', multiline: true, optional: true, placeholder: 'Sneaking +3' },
        { kind: 'text', id: 'abilities', label: 'Special things', multiline: true, optional: true, placeholder: 'Never lost: I always know where north is.' },
        { kind: 'text', id: 'gear', label: 'What you carry', multiline: true, optional: true, placeholder: '3 torches' },
      ],
    },
  ];
}

function derive(data: RulesetData, choices: Choices): DerivedSheet {
  const look = lookup(data.collections);
  const core = look.get('core-dice', picked(choices, 'core')) ?? CORE[0];
  const under = dataOf(core, 'under', false);
  const level = clamp(Math.round(numberOf(choices, 'level', 1)), 1, 20);
  const vitals: Vital[] = [
    { id: 'hp', label: 'Hit Points', max: numberOf(choices, 'hp', 12), start: numberOf(choices, 'hp', 12), style: 'pool', display: 'bar', color: '#d64545', help: 'How much you can take before you are out.', recovers: 'long rest' },
  ];
  for (const track of words(textOf(choices, 'tracks'))) {
    const match = /^(.*?)\s*:?\s*(\d+)$/.exec(track);
    const label = match?.[1] || track;
    const max = clamp(Number(match?.[2] ?? 5), 1, 100);
    vitals.push({ id: slug(label) || 'track', label, max, start: max, style: 'pool', display: max > 12 ? 'bar' : 'pips', color: '#4f8fe0', help: 'You made this one up, so you know best.', recovers: 'long rest' });
  }
  const number = (text: string) => Number(/[+\-−]?\s*\d+/.exec(text)?.[0].replace('−', '-').replace(/\s/g, '') ?? 0);
  const people = textOf(choices, 'people');
  return {
    gameId: data.meta.id,
    level,
    headline: [textOf(choices, 'concept') || 'Adventurer', people].filter(Boolean).join(', '),
    traits: traitNames(choices).map((label, index) => {
      const value = numberOf(choices, `trait-${index + 1}`, 0);
      return { id: slug(label) || `trait-${index + 1}`, label, short: label.slice(0, 3).toUpperCase(), modifier: value, help: under ? 'Roll this number or lower.' : 'Add this to your roll.', roll: coreSpec(core, label, value) };
    }),
    vitals,
    stats: [
      { id: 'defence', label: 'Defence', value: String(numberOf(choices, 'defence', 12)), help: 'What an enemy has to roll to hit you.' },
      { id: 'speed', label: 'Speed', value: `${numberOf(choices, 'speed', 30)} ft`, help: 'How far you get in one turn.' },
    ],
    skills: lines(textOf(choices, 'skills')).map((line, index) => {
      const label = line.replace(/[:,]?\s*[+\-−]?\s*\d+\s*$/, '') || line;
      const modifier = number(line.slice(label.length));
      return { id: `skill-${index + 1}`, label, trait: '', modifier, trained: 1 as const, roll: coreSpec(core, label, modifier) };
    }),
    attacks: lines(textOf(choices, 'attacks')).map((line, index) => {
      const [name, ...rest] = line.split(',').map((part) => part.trim());
      const damage = rest.find((part) => /\dd\d|^d\d/i.test(part));
      const bonus = rest.find((part) => part !== damage && /\d/.test(part));
      const dice = damage ? parseDice(damage, 'damage') : undefined;
      return {
        id: `attack-${index + 1}`,
        name: name || 'Attack',
        range: rest.find((part) => part !== damage && part !== bonus) ?? '',
        attack: coreSpec(core, name || 'Attack', bonus ? number(bonus) : 0),
        ...(dice?.dice.length ? { damage: spec({ label: `${name}, damage`, gameId: data.meta.id, rollType: 'damage', dice: dice.dice, parts: [{ label: 'Bonus', value: dice.modifier }] }) } : {}),
        text: '',
      };
    }),
    features: lines(textOf(choices, 'abilities')).map((line, index) => {
      const split = line.indexOf(':');
      return { id: `ability-${index + 1}`, name: split > 0 ? line.slice(0, split).trim() : line, text: split > 0 ? line.slice(split + 1).trim() : '' };
    }),
    powers: [],
    proficiencies: [],
    inventory: lines(textOf(choices, 'gear')).map((line) => {
      const match = /^(\d+)\s*[x×]?\s+(.*)$/.exec(line);
      return { name: match?.[2] ?? line, quantity: Number(match?.[1] ?? 1) };
    }),
    speedFeet: numberOf(choices, 'speed', 30),
    size: 'medium',
  };
}

export function takeDamage(target: DamageTarget, hit: DamageHit): DamageResult {
  const factor = hit.adjust === 'half' ? 0.5 : hit.adjust === 'double' ? 2 : hit.adjust === 'none' ? 0 : 1;
  const amount = Math.max(0, Math.floor(hit.amount * factor));
  const now = target.vitals.hp ?? 0;
  const left = Math.max(0, now - amount);
  return {
    changes: amount ? [{ vital: 'hp', delta: left - now }] : [],
    title: amount ? `Lose ${amount} Hit Point${amount === 1 ? '' : 's'}` : 'No damage',
    detail: left === 0 && amount ? 'That was the last of them.' : `${left} left.`,
    down: left === 0 && amount > 0,
  };
}

/* ------------------------------------------------------------------ the table */

const mark = (id: string, name: string, summary: string, icon: string, color: string, good = false): Condition => ({ id, name, summary, text: summary, icon, color, ...(good ? { good } : {}) });

const CONDITIONS: Condition[] = [
  mark('down', 'Down', 'Out of the fight for now.', 'skull', '#4b4858'),
  mark('hidden', 'Hidden', 'Nobody knows where you are.', 'eye-off', '#5a6b8c', true),
  mark('held', 'Held', 'You can’t move from here.', 'link', '#a0733c'),
  mark('prone', 'On the ground', 'Getting up takes half your move.', 'arrow-down', '#8a7a6a'),
  mark('stunned', 'Stunned', 'You miss your next turn.', 'zap', '#e0b030'),
  mark('slowed', 'Slowed', 'You move half as far.', 'snail', '#6a9ab0'),
  mark('blinded', 'Blinded', 'You can’t see. Your rolls are worse.', 'eye-off', '#33313d'),
  mark('frightened', 'Frightened', 'You can’t go closer to what scares you.', 'ghost', '#8a6fd1'),
  mark('burning', 'Burning', 'You take damage every turn until someone puts it out.', 'flame', '#f0641e'),
  mark('poisoned', 'Poisoned', 'Your rolls are worse until it passes.', 'flask-conical', '#6fae3a'),
  mark('blessed', 'Blessed', 'Your rolls are better.', 'sparkles', '#f2c14e', true),
  mark('shielded', 'Shielded', 'You take half damage.', 'shield', '#4f8fe0', true),
];

const PLAY: PlayRules = {
  turns: 'initiative',
  turnHelp: 'Everyone rolls once at the start. The highest goes first. Or leave the numbers out and go around the table.',
  initiative: spec({ label: 'Initiative', gameId: GAME, rollType: 'd20', dice: [group(1, 20)] }),
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'close', label: 'Close', feet: 5, help: 'You can touch it.' },
      { id: 'near', label: 'Near', feet: 30, help: 'One move away.' },
      { id: 'far', label: 'Far', feet: 60, help: 'Two moves, or a thrown spear.' },
      { id: 'distant', label: 'Distant', feet: 120, help: 'Only for bows and loud voices.' },
    ],
  },
  tableResources: [
    { id: 'danger', label: 'Danger', owner: 'game-master', start: 0, max: 12, help: 'Goes up when things get worse. Spend it to make them worse still.' },
    { id: 'luck', label: 'Luck', owner: 'party', start: 3, max: 12, help: 'Anyone may spend one to roll again.' },
  ],
  rests: [
    { id: 'breather', label: 'Catch your breath', help: 'Ten quiet minutes.', restores: ['rest', 'short rest'] },
    { id: 'night', label: 'Sleep', help: 'A whole night in a safe place. Everything is full again.', restores: ['rest', 'short rest', 'long rest'] },
  ],
  difficulties: [
    { label: 'Easy', value: 8 },
    { label: 'Fair', value: 12 },
    { label: 'Hard', value: 16 },
    { label: 'Very hard', value: 20 },
  ],
  actions: [
    { id: 'move', name: 'Move', summary: 'Go somewhere.', text: 'Move up to your speed. You can split it up.' },
    { id: 'attack', name: 'Attack', summary: 'Hit something.', text: 'Roll your main dice plus your bonus. Reach the Defence of the target and roll damage.' },
    { id: 'try', name: 'Try something', summary: 'Everything else.', text: 'Say what you want. The Game Master names a target number, or just says yes.' },
    { id: 'help', name: 'Help', summary: 'Make it easier for a friend.', text: 'Your friend rolls one more die and keeps the best.' },
  ],
};

const GUIDE: Guide = {
  sections: [
    { id: 'start', title: 'You need three things', body: 'A place, a problem and somebody who cares. "The mill has been silent for three days, and the miller is your uncle" is a whole evening.' },
    { id: 'roll', title: 'When to roll', body: 'Only roll when it could go wrong **and** both results would be interesting. If either is boring, just say what happens.', tryRoll: spec({ label: 'Sneak past the dog', gameId: GAME, rollType: 'core', dice: [group(1, 20)], parts: [{ label: 'Agility', value: 2 }], target: { label: 'Target', value: 12 } }) },
    { id: 'target', title: 'Choosing a target number', body: 'With a d20, 8 is easy, 12 is fair, 16 is hard. If you are not sure, take 12. Nobody will notice, and the game goes on.' },
    { id: 'fail', title: 'A failed roll moves the story', body: 'Do not say "nothing happens". Say what it costs: time, noise, a broken tool, or a new problem behind the door.' },
    { id: 'rules', title: 'Making your own rules', body: 'Start with almost none. Write a rule down when the same question has come up twice. Throw it out when nobody remembers it.' },
  ],
  glossary: [
    { term: 'Target', meaning: 'The number you have to reach.' },
    { term: 'Defence', meaning: 'The target for hitting somebody.' },
    { term: 'Edge', meaning: 'Roll one more die and keep the best. For being well prepared or helped.' },
    { term: 'Game Master', meaning: 'The person who describes the world and plays everybody you meet.' },
  ],
  playerTips: ['Say what your hero wants, not only what they do.', 'Ask the quiet player what their hero thinks.', 'Write down names. The Game Master will be amazed.'],
  gameMasterTips: ['Prepare people and problems, not solutions.', 'Three rooms are enough for an evening.', 'When you are stuck, let somebody burst in who is in a hurry.'],
  firstSession: [
    { title: 'Agree on a place', body: 'Two minutes. A harbour, a mountain village, a ship between the stars.' },
    { title: 'Make heroes', body: 'Ten minutes. One line each, then the numbers.' },
    { title: 'Ask how they know each other', body: 'Everyone answers one question about the player on their left.' },
    { title: 'Start in the middle', body: 'Something is already happening. What do you do?' },
  ],
};

const DATA: RulesetData = {
  meta,
  references: REFERENCES.freeform,
  sources: { app: { label: 'This app', licence: OWN } },
  collectionDefs: [{ id: 'core-dice', label: 'Main dice', singular: 'Dice', help: 'The roll for everything that could go wrong.', facets: [] }],
  collections: { 'core-dice': CORE },
  entities: FOES,
  environments: [],
  conditions: CONDITIONS,
  rollTypes: ROLL_TYPES,
  play: PLAY,
  guide: GUIDE,
  adventures: adventuresFor(storyBinding(GAME)),
};

const strength = (foe: Entity) => foe.challenge.value;

export const createFreeform = built((data: RulesetData): Ruleset => ({
  ...data,
  steps,
  check: (choices) => checkSteps(steps(choices), choices),
  derive: (choices) => derive(data, choices),
  quickBuild: (pick, fixed = {}) => autoFill(steps, pick, { level: 1, ...fixed }),
  interpret,
  withEdge,
  takeDamage,
  encounter: (party, foes) => {
    const points = foes.reduce((sum, foe) => sum + strength(foe), 0);
    const budget = Math.max(2, party.reduce((sum, hero) => sum + hero.level * 1.5 + 0.5, 0));
    const ratio = points / budget;
    return {
      label: !foes.length ? 'Nobody here yet' : ratio <= 0.6 ? 'Easy' : ratio <= 1.1 ? 'A fair fight' : ratio <= 1.6 ? 'Hard' : 'Very dangerous',
      detail: `Levels of the creatures: ${points}. A fair fight for this group is about ${Math.round(budget)}.`,
      points,
      budget,
      ratio,
    };
  },
}));

/** Other games start from here until their own rules are written. */
export function standIn(gameId: string): Ruleset {
  const own = GAMES.find((game) => game.id === gameId) ?? meta;
  return createFreeform({ ...DATA, meta: own, entities: FOES.map((foe) => ({ ...foe, gameId })), adventures: adventuresFor(storyBinding(gameId)) });
}

export default function load(packs: ContentPack[]) {
  return createFreeform(mergePacks(DATA, packs));
}

export { signed };
