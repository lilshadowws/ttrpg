import type { Condition, PlayRules, RuleOption } from '../types';
import { group, spec } from '../shared/roll';
import { DIFFICULTIES } from './rolls';

const fear = () => spec({ label: 'Fear', gameId: 'daggerheart', rollType: 'd4', dice: [group(1, 4)] });

/** How the game runs at the table, in our own words. */
export const PLAY: PlayRules = {
  turns: 'spotlight',
  turnHelp:
    'There is no turn order. Whoever has the spotlight says what they do. It passes to the Game Master when a roll fails or comes with Fear, and back to the players afterwards. Make sure everyone gets their moment.',
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'melee', label: 'Melee', feet: 5, help: 'Close enough to touch. 1 square.' },
      { id: 'very-close', label: 'Very Close', feet: 15, help: 'A few steps away. Up to 3 squares.' },
      { id: 'close', label: 'Close', feet: 30, help: 'Across a room. Up to 6 squares. You can move this far as part of a roll.' },
      { id: 'far', label: 'Far', feet: 60, help: 'Across a courtyard. Up to 12 squares. Getting there in danger takes an Agility roll.' },
      { id: 'very-far', label: 'Very Far', feet: 300, help: 'You can see that someone is there, but no details. More than 12 squares.' },
    ],
  },
  tableResources: [
    {
      id: 'fear',
      label: 'Fear',
      owner: 'game-master',
      start: 0,
      max: 12,
      help: 'The Game Master gains it when players roll with Fear or take a rest, and spends it on extra moves and nasty surprises. Start a campaign with 1 for each player.',
    },
  ],
  rests: [
    {
      id: 'short',
      label: 'Short rest',
      help: 'About an hour. Everyone chooses two moves: patch up Hit Points, Stress or Armor Slots for 1d4 + tier each, or prepare and gain Hope. After three short rests in a row you need a long one. The Game Master gains 1d4 Fear.',
      restores: ['rest', 'short rest'],
      gains: [{ resource: 'fear', amount: fear() }],
    },
    {
      id: 'long',
      label: 'Long rest',
      help: 'A night in a safe place. Everyone chooses two moves: clear all Hit Points, all Stress or all Armor Slots, prepare and gain Hope, or work on a project. The Game Master gains 1d4 Fear plus 1 for each player.',
      restores: ['rest', 'short rest', 'long rest'],
      gains: [{ resource: 'fear', amount: fear(), perHero: 1 }],
    },
  ],
  difficulties: DIFFICULTIES,
  actions: [
    {
      id: 'attack',
      name: 'Attack',
      summary: 'Roll against the Difficulty of the enemy.',
      text: 'Roll the duality dice, add the trait of your weapon and compare with the Difficulty of your target. On a hit, roll damage. You can move up to Close range as part of the attack.',
    },
    {
      id: 'spell',
      name: 'Cast a spell',
      summary: 'Use a domain card from your loadout.',
      text: 'The card says what happens. If it asks for a Spellcast Roll, roll the duality dice and add the Spellcast trait of your subclass.',
    },
    {
      id: 'move',
      name: 'Move',
      summary: 'Up to Close range comes free with a roll.',
      text: 'With any action roll you can also move within Close range. To go farther while in danger, make an Agility roll.',
    },
    {
      id: 'help',
      name: 'Help an ally',
      summary: 'Spend 1 Hope: they roll with your d6.',
      text: 'Say how you help and spend a Hope. Roll a d6, and your friend adds it to their roll. If several people help, only the best die counts.',
    },
    {
      id: 'experience',
      name: 'Use an Experience',
      summary: 'Spend 1 Hope: add its bonus.',
      text: 'When something from your past fits the situation, spend a Hope and add the bonus of that Experience to your roll. Say so before you roll.',
    },
    {
      id: 'tag-team',
      name: 'Tag team',
      summary: 'Spend 3 Hope: two heroes, one big moment.',
      text: 'Once per session you can start a combined move with one friend. Both roll, and you use the better roll for both. If you attack, add both damage rolls together.',
    },
    {
      id: 'armor',
      name: 'Use your armor',
      summary: 'Mark 1 Armor Slot when you take damage.',
      text: 'When you are hit, mark an Armor Slot if you like and the damage gets one step lighter: Severe becomes Major, Major becomes minor, minor becomes nothing.',
    },
    {
      id: 'clear',
      name: 'Shake something off',
      summary: 'Roll to end a temporary condition.',
      text: 'A condition that says "temporary" ends when you make a move against it. That usually takes an action roll with a fitting trait.',
    },
    {
      id: 'death',
      name: 'Death move',
      summary: 'When no Hit Points are left.',
      text: 'Choose one. Go out in a blaze of glory: one last action that is a critical success. Avoid death: you drop unconscious and may get a scar. Risk it all: roll the duality dice, and Hope must be higher.',
    },
  ],
};

export const CONDITIONS: Condition[] = [
  {
    id: 'hidden',
    name: 'Hidden',
    summary: 'Nobody hostile can see you or knows where you are.',
    text: 'Rolls against you have disadvantage. It ends when an enemy moves to where they can see you, when you step into view, or when you attack.',
    icon: 'eye-off',
    color: '#5a6b8c',
    good: true,
  },
  {
    id: 'restrained',
    name: 'Restrained',
    summary: 'You are held in place.',
    text: 'You can’t move, but you can still act from where you are.',
    icon: 'link',
    color: '#a0733c',
  },
  {
    id: 'vulnerable',
    name: 'Vulnerable',
    summary: 'You are an easy target.',
    text: 'Every roll that targets you has advantage. You also become Vulnerable when your last Stress box is marked, until you clear at least one.',
    icon: 'shield-off',
    color: '#c0483f',
  },
  {
    id: 'unconscious',
    name: 'Unconscious',
    summary: 'You avoided death, but you are out of the fight.',
    text: 'You can’t move, act or be targeted. You wake up when a friend clears one of your Hit Points, or after a long rest.',
    icon: 'moon',
    color: '#4b4858',
  },
  {
    id: 'temporary',
    name: 'Temporary effect',
    summary: 'Something is on you that you can shake off.',
    text: 'Use this marker for any effect a card or an enemy puts on you for a while. A hero ends it with a successful roll, an enemy by using its turn.',
    icon: 'hourglass',
    color: '#8a6fd1',
  },
];

const option = (id: string, name: string, summary: string, rest: Partial<RuleOption> = {}): RuleOption => ({
  id,
  name,
  summary,
  source: 'app',
  tags: [],
  facets: {},
  ...rest,
});

export const TRAITS: { id: string; label: string; short: string; help: string }[] = [
  { id: 'agility', label: 'Agility', short: 'AGI', help: 'Run, leap and dodge. Used when speed and balance matter.' },
  { id: 'strength', label: 'Strength', short: 'STR', help: 'Lift, smash and wrestle. Used when raw power matters.' },
  { id: 'finesse', label: 'Finesse', short: 'FIN', help: 'Hide, tinker and aim. Used when you need a steady hand.' },
  { id: 'instinct', label: 'Instinct', short: 'INS', help: 'Notice, sense and find your way. Used when your gut knows first.' },
  { id: 'presence', label: 'Presence', short: 'PRE', help: 'Charm, perform and deceive. Used when you want to move people.' },
  { id: 'knowledge', label: 'Knowledge', short: 'KNO', help: 'Remember, analyse and understand. Used when you need to know things.' },
];

export const TRAIT_OPTIONS: RuleOption[] = TRAITS.map((trait) => option(trait.id, trait.label, trait.help));

/** What a level brings. `slots` is how often you can take it in each tier, `cost` how many of your two choices it uses. */
export const ADVANCEMENTS: RuleOption[] = [
  option('traits', 'Raise two traits', 'Two traits you have not raised in this tier each go up by 1.', { data: { slots: 3, from: 2, cost: 1 } }),
  option('hp', 'One more Hit Point', 'You can take more before you fall. The most you can have is 12.', { data: { slots: 2, from: 2, cost: 1 } }),
  option('stress', 'One more Stress', 'More room for costs and shocks. The most you can have is 12.', { data: { slots: 2, from: 2, cost: 1 } }),
  option('experience', 'Sharpen two Experiences', 'Two of your Experiences each go up by 1.', { data: { slots: 1, from: 2, cost: 1 } }),
  option('card', 'One more domain card', 'An extra card of your level or lower, on top of the one you get anyway.', { data: { slots: 1, from: 2, cost: 1 } }),
  option('evasion', 'Raise your Evasion', 'You get harder to hit: Evasion goes up by 1.', { data: { slots: 1, from: 2, cost: 1 } }),
  option('subclass', 'Better subclass', 'Take the next card of your subclass: first the specialization, later the mastery.', { data: { slots: 1, from: 3, cost: 1 } }),
  option('proficiency', 'Raise your Proficiency', 'Roll one more damage die with every weapon. Uses both of your choices.', { data: { slots: 1, from: 3, cost: 2 } }),
  option('multiclass', 'Second class', 'Learn the basics of another class and open one of its domains. Uses both of your choices.', { data: { slots: 1, from: 3, cost: 2 } }),
  option('combo-die', 'Bigger Combo Die', 'Your Combo Die goes up one size.', { data: { slots: 1, from: 2, cost: 1, class: 'brawler' } }),
];

export const EXPERIENCE_SLOTS: RuleOption[] = [1, 2, 3, 4, 5].map((number) =>
  option(`experience-${number}`, `Experience ${number}`, `The Experience you wrote down as number ${number}.`),
);

export const GEAR_BASICS = [
  { name: 'Torch', quantity: 1 },
  { name: 'Rope, 50 feet', quantity: 1 },
  { name: 'Food and small things for the road', quantity: 1 },
];

export const RANGE_OPTIONS: RuleOption[] = PLAY.grid.ranges.map((range) => option(range.id, range.label, range.help));

export const DIE_OPTIONS: RuleOption[] = [4, 6, 8, 10, 12, 20].map((sides) =>
  option(`d${sides}`, `d${sides}`, `A ${sides}-sided die.`, { data: { sides } }),
);

export const DAMAGE_TYPES: RuleOption[] = [
  option('physical', 'Physical', 'Blades, clubs, claws and falling rocks.'),
  option('magic', 'Magic', 'Spells and enchanted weapons. You need a Spellcast trait to use magic weapons.'),
];
