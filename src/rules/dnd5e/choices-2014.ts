import type { RuleOption } from '../types';
import { capital } from './core';
import { plain } from './make';
import { firstSentence } from './options';

/** What you choose inside a class in the 2014 rules. */

export interface PlainChoice {
  id: string;
  n: string;
  of: string;
  l?: number;
  need?: string;
  spell?: string;
  t: string;
}

const option = (id: string, name: string, summary: string, parent: string, group: string, rest: Partial<RuleOption> = {}): RuleOption => plain(id, name, summary, { source: 'srd', parent, tags: [group], ...rest });

const STYLE: Record<string, string> = {
  archery: '+2 to hit with bows, crossbows and other ranged weapons.',
  defense: '+1 Armor Class while you wear armor.',
  dueling: '+2 damage with a weapon in one hand and no weapon in the other.',
  'great-weapon-fighting': 'With a weapon in both hands, roll every 1 and 2 on the damage dice again.',
  protection: 'Use your shield to make an attack on a friend next to you worse.',
  'two-weapon-fighting': 'Your second blade hits as hard as the first.',
};
const STYLE_FOR: Record<string, string[]> = { fighter: Object.keys(STYLE), paladin: ['defense', 'dueling', 'great-weapon-fighting', 'protection'], ranger: ['archery', 'defense', 'dueling', 'two-weapon-fighting'] };
export const stylesFor = (cls: string | undefined) => STYLE_FOR[cls ?? ''] ?? Object.keys(STYLE);

const SMALL: Record<string, string> = {
  'pact-of-the-chain': 'A familiar that is a little out of the ordinary, such as an imp.',
  'pact-of-the-blade': 'Call a weapon into your hand, in any shape you like.',
  'pact-of-the-tome': 'A book with three more cantrips from any class.',
  'colossus-slayer': '1d8 more damage once a turn against anybody who is already hurt.',
  'giant-killer': 'When something big attacks you, hit back at once.',
  'horde-breaker': 'One more attack on somebody who stands next to your target.',
  'escape-the-horde': 'It is hard to hit you when you walk away.',
  'multiattack-defense': '+4 Armor Class against everybody who has just hit you.',
  'steel-will': 'Nothing scares you easily.',
  volley: 'Arrows on everybody within 10 feet of a point.',
  'whirlwind-attack': 'Strike everybody around you.',
  evasion: 'Fireballs do nothing to you if you jump well.',
  'stand-against-the-tide': 'A foe that misses you hits somebody else.',
  'uncanny-dodge': 'Halve one hit in each round.',
};

const LANDS: [string, string][] = [
  ['arctic', 'Ice, storms and slow steps.'], ['coast', 'Mist, water and mirror images.'], ['desert', 'Heat, blur and silence.'], ['forest', 'Bark, spiders and lightning.'],
  ['grassland', 'Speed, dreams and daylight.'], ['mountain', 'Stone, lightning and spikes.'], ['swamp', 'Darkness, acid and insects.'],
];
const FOES = ['Aberrations', 'Beasts', 'Celestials', 'Constructs', 'Dragons', 'Elementals', 'Fey', 'Fiends', 'Giants', 'Monstrosities', 'Oozes', 'Plants', 'Undead', 'Two humanoid peoples'];
const TERRAIN = ['Arctic', 'Coast', 'Desert', 'Forest', 'Grassland', 'Mountain', 'Swamp'];
const DRAGONS: [string, string][] = [['black', 'acid'], ['blue', 'lightning'], ['brass', 'fire'], ['bronze', 'lightning'], ['copper', 'acid'], ['gold', 'fire'], ['green', 'poison'], ['red', 'fire'], ['silver', 'cold'], ['white', 'cold']];

export function classOptions2014(rows: PlainChoice[]): RuleOption[] {
  const from = (group: string, parent: string) => rows.filter((row) => row.of === group).map((row) => option(row.id, row.n, SMALL[row.id] ?? firstSentence(row.t), parent, group, { text: row.t }));
  return [
    ...from('pact', 'warlock'),
    ...from('hunters-prey', 'hunter'),
    ...from('defensive-tactics', 'hunter'),
    ...from('multiattack', 'hunter'),
    ...from('superior-hunters-defense', 'hunter'),
    ...LANDS.map(([id, summary]) => option(`land-${id}`, capital(id), summary, 'circle-of-the-land', 'land')),
    ...DRAGONS.map(([id, damage]) => option(`ancestor-${id}`, `${capital(id)} dragon`, `Your magic likes ${damage}.`, 'draconic-bloodline', 'ancestor', { data: { damageType: damage } })),
    ...FOES.map((name) => option(`foe-${name.toLowerCase().replace(/ /g, '-')}`, name, name.startsWith('Two') ? 'For example orcs and gnolls. Say which.' : `You know ${name.toLowerCase()} better than anybody.`, 'ranger', 'favored-enemy')),
    ...TERRAIN.map((name) => option(`terrain-${name.toLowerCase()}`, name, `You are at home here: ${{ Arctic: 'snow and ice', Coast: 'beaches and cliffs', Desert: 'sand and heat', Forest: 'under trees', Grassland: 'open country', Mountain: 'up high', Swamp: 'where others sink' }[name]}.`, 'ranger', 'terrain')),
  ];
}

export function styles2014(rows: PlainChoice[]): RuleOption[] {
  return rows.filter((row) => row.of === 'style').map((row) => plain(row.id, row.n, STYLE[row.id] ?? firstSentence(row.t), { source: 'srd', tags: ['fighting-style'], text: row.t }));
}

const INVOCATION: Record<string, string> = {
  'agonizing-blast': 'Eldritch Blast does more damage: add your Charisma.',
  'armor-of-shadows': 'Mage Armor on yourself as often as you like.',
  'ascendant-step': 'Float up into the air as often as you like.',
  'beast-speech': 'Talk to animals as often as you like.',
  'beguiling-influence': 'Deception and Persuasion.',
  'bewitching-whispers': 'Compulsion once a day.',
  'book-of-ancient-secrets': 'Write rituals into your Book of Shadows.',
  'chains-of-carceri': 'Hold a celestial, fiend or elemental as often as you like.',
  'devils-sight': 'See 120 feet in any darkness, even a magical one.',
  'dreadful-word': 'Confusion once a day.',
  'eldritch-sight': 'Detect Magic as often as you like.',
  'eldritch-spear': 'Eldritch Blast reaches 300 feet.',
  'eyes-of-the-rune-keeper': 'Read everything that has ever been written.',
  'fiendish-vigor': 'False Life on yourself as often as you like.',
  'gaze-of-two-minds': 'See and hear through somebody else.',
  lifedrinker: 'Your pact weapon does more damage: add your Charisma.',
  'mask-of-many-faces': 'Look like somebody else as often as you like.',
  'master-of-myriad-forms': 'Change your body as often as you like.',
  'minions-of-chaos': 'Call an elemental once a day.',
  'mire-the-mind': 'Slow once a day.',
  'misty-visions': 'Silent illusions as often as you like.',
  'one-with-shadows': 'Turn invisible in dim light while you don’t move.',
  'otherworldly-leap': 'Jump very far as often as you like.',
  'repelling-blast': 'Eldritch Blast pushes the target 10 feet away.',
  'sculptor-of-flesh': 'Polymorph once a day.',
  'sign-of-ill-omen': 'Bestow Curse once a day.',
  'thief-of-five-fates': 'Bane once a day.',
  'thirsting-blade': 'Two attacks with your pact weapon instead of one.',
  'visions-of-distant-realms': 'Send out an invisible eye as often as you like.',
  'voice-of-the-chain-master': 'Speak and see through your familiar.',
  'whispers-of-the-grave': 'Talk to the dead as often as you like.',
  'witch-sight': 'See the true shape of everybody within 30 feet.',
};

export function invocations2014(rows: PlainChoice[], spells: { id: string; n: string }[]): RuleOption[] {
  return rows
    .filter((row) => row.of === 'warlock')
    .map((row) => {
      const text = row.t.toLowerCase();
      // "You can cast levitate on yourself at will" and "You can cast bane once using a warlock spell slot".
      const spell = /^you can cast /.test(text) ? spells.filter((entry) => text.startsWith(`you can cast ${entry.n.toLowerCase()} `)).sort((a, b) => b.n.length - a.n.length)[0]?.id : undefined;
      const level = row.l ?? 2;
      return plain(row.id, row.n, INVOCATION[row.id] ?? firstSentence(row.t), {
        source: 'srd',
        text: `${level > 2 || row.need ? `*From level ${level}${row.need ? `, with the ${row.need.replace(/-/g, ' ').replace(/^pact of the (\w)/, (_all, letter: string) => `Pact of the ${letter.toUpperCase()}`)}` : ''}*\n\n` : ''}${row.t}`,
        facets: { level },
        data: { level, ...(row.need ? { needs: row.need } : {}), ...(spell ? { spell } : {}), ...(row.spell ? { cantrip: true } : {}), ...(row.id === 'beguiling-influence' ? { skills: ['deception', 'persuasion'] } : {}) },
      });
    });
}

const META: Record<string, [cost: number, summary: string]> = {
  'careful-spell': [1, 'Friends in the middle of your spell pass their saving throw.'],
  'distant-spell': [1, 'Twice the range, or 30 feet instead of touch.'],
  'empowered-spell': [1, 'Roll some of the damage dice again.'],
  'extended-spell': [1, 'The spell lasts twice as long.'],
  'heightened-spell': [3, 'One target rolls its first saving throw with Disadvantage.'],
  'quickened-spell': [2, 'Cast a spell as a Bonus Action.'],
  'subtle-spell': [1, 'Nobody notices that you cast it.'],
  'twinned-spell': [1, 'A spell for one more target. Costs as much as the level of the spell.'],
};
export const metamagic2014 = (rows: PlainChoice[]): RuleOption[] =>
  rows.filter((row) => row.of === 'sorcerer').map((row) => plain(row.id, row.n, META[row.id]?.[1] ?? firstSentence(row.t), { source: 'srd', text: row.t, facets: { cost: META[row.id]?.[0] ?? 1 } }));
