import type { RuleOption } from '../types';
import type { PlainPage } from './options';
import { plain } from './make';

/** The small choices inside a class, and a few lines in our own words that tell the options apart. */

export const SUBCLASSES_2024: Record<string, [summary: string, data?: Record<string, unknown>]> = {
  'path-of-the-berserker': ['Pure fury. Your Rage hits harder every time you throw caution away.'],
  'college-of-lore': ['Know everything, say it at the right moment, and steal spells from others.'],
  'life-domain': ['The best healer there is. Your healing always gives a little more.'],
  'circle-of-the-land': ['Magic from a landscape: desert, ice, meadow or jungle, new every day.'],
  champion: ['Simple and deadly. You land critical hits more often.'],
  'warrior-of-the-open-hand': ['Push, trip and stun with bare hands, and heal yourself.'],
  'oath-of-devotion': ['The knight from the stories: honest, brave, with a glowing weapon.'],
  hunter: ['Bring down whatever threatens the people behind you.'],
  thief: ['Quick fingers, quiet feet, and a way up every wall.'],
  'draconic-sorcery': ['Dragon blood in your veins: tough skin, strong fire, one day wings.'],
  'fiend-patron': ['A bargain with something from below. You grow stronger when others fall.'],
  evoker: ['Fireballs that miss your friends and never miss your enemies.'],
};

export const FEATS_ABOUT: Record<string, string> = {
  alert: 'You act early in every fight, and may swap places in the order with a friend.',
  'magic-initiate': 'Two cantrips and a level 1 spell from another list, even if you are no caster.',
  'savage-attacker': 'Once a turn you roll your weapon damage twice and take the better one.',
  skilled: 'Three more skills or tools.',
  'ability-score-improvement': 'Two points for your abilities: 2 on one, or 1 on two of them.',
  grappler: '1 point of Strength or Dexterity, and you punch and grab in one go.',
  archery: '+2 to hit with bows, crossbows and other ranged weapons.',
  defense: '+1 Armor Class while you wear armor.',
  'great-weapon-fighting': 'With a weapon in both hands, a 1 or 2 on a damage die counts as a 3.',
  'two-weapon-fighting': 'Your second blade hits as hard as the first.',
  'boon-of-combat-prowess': '1 ability point, and once a turn a miss becomes a hit.',
  'boon-of-dimensional-travel': '1 ability point, and you step 30 feet through the air after attacking or casting.',
  'boon-of-fate': '1 ability point, and 2d4 to make a roll near you better or worse.',
  'boon-of-irresistible-offense': '1 point of Strength or Dexterity, and your blows ignore resistance.',
  'boon-of-spell-recall': '1 point of Intelligence, Wisdom or Charisma, and sometimes a spell costs no slot.',
  'boon-of-the-night-spirit': '1 ability point, and shadows hide and protect you.',
  'boon-of-truesight': '1 ability point, and nothing hidden escapes you within 60 feet.',
};

const option = (id: string, name: string, summary: string, parent: string, group: string, text?: string): RuleOption =>
  plain(id, name, summary, { source: 'srd', parent, tags: [group], ...(text ? { text } : {}) });

export const CLASS_OPTIONS_2024: RuleOption[] = [
  option('protector', 'Protector', 'Martial weapons and heavy armor. Good if you want to stand in front.', 'cleric', 'order'),
  option('thaumaturge', 'Thaumaturge', 'One more cantrip, and your Wisdom also helps with Arcana and Religion.', 'cleric', 'order'),
  option('magician', 'Magician', 'One more cantrip, and your Wisdom also helps with Arcana and Nature.', 'druid', 'order'),
  option('warden', 'Warden', 'Martial weapons and medium armor. Good if you want to stand in front.', 'druid', 'order'),
  option('cleric-divine-strike', 'Divine Strike', '1d8 more damage with a weapon, once a turn.', 'cleric', 'strikes'),
  option('cleric-potent-spellcasting', 'Potent Spellcasting', 'Your cantrips do more damage: add your Wisdom.', 'cleric', 'strikes'),
  option('druid-primal-strike', 'Primal Strike', '1d8 more damage with a weapon or as an animal, once a turn.', 'druid', 'strikes'),
  option('druid-potent-spellcasting', 'Potent Spellcasting', 'Your cantrips do more damage: add your Wisdom.', 'druid', 'strikes'),
  option('arid-land', 'Arid Land', 'Deserts and dry hills: fire, later stone walls.', 'circle-of-the-land', 'land'),
  option('polar-land', 'Polar Land', 'Snow and ice: fog, frost, later storms of ice.', 'circle-of-the-land', 'land'),
  option('temperate-land', 'Temperate Land', 'Forests and meadows: sleep, mist, lightning.', 'circle-of-the-land', 'land'),
  option('tropical-land', 'Tropical Land', 'Jungle and swamp: webs, acid, later insects.', 'circle-of-the-land', 'land'),
  ...['Acid', 'Cold', 'Fire', 'Lightning', 'Poison'].map((name) =>
    option(`affinity-${name.toLowerCase()}`, name, `${name} hurts you half as much, and your ${name.toLowerCase()} spells do more damage.`, 'draconic-sorcery', 'affinity'),
  ),
];

/** Styles that are not feats of their own: they belong to one class. */
export const OWN_STYLES: RuleOption[] = [
  plain('blessed-warrior', 'Blessed Warrior', 'Two cleric cantrips instead of a style with weapons.', { source: 'srd', parent: 'paladin', tags: ['fighting-style'], text: 'You learn two cantrips from the list of the cleric. You cast them with Charisma, and they count as paladin spells. With each new paladin level you may trade one of them.' }),
  plain('druidic-warrior', 'Druidic Warrior', 'Two druid cantrips instead of a style with weapons.', { source: 'srd', parent: 'ranger', tags: ['fighting-style'], text: 'You learn two cantrips from the list of the druid. You cast them with Wisdom, and they count as ranger spells. With each new ranger level you may trade one of them.' }),
];

/** What each invocation is good for, in a few words. */
const INVOCATION: Record<string, string> = {
  'agonizing-blast': 'Add your Charisma to the damage of a cantrip. The classic for Eldritch Blast.',
  'armor-of-shadows': 'Mage Armor on yourself as often as you like.',
  'ascendant-step': 'Float up into the air as often as you like.',
  'devils-sight': 'See 120 feet in any darkness, even a magical one.',
  'devouring-blade': 'Three attacks with your pact weapon instead of two.',
  'eldritch-mind': 'Advantage on the saves that keep a spell going.',
  'eldritch-smite': 'Spend a slot on a hit for a lot of force damage.',
  'eldritch-spear': 'One of your cantrips reaches much further.',
  'fiendish-vigor': 'Temporary Hit Points as often as you like.',
  'gaze-of-two-minds': 'See and hear through somebody else.',
  'gift-of-the-depths': 'Breathe under water and swim like a fish.',
  'gift-of-the-protectors': 'Friends whose names are in your book drop to 1 instead of 0.',
  'investment-of-the-chain-master': 'Your familiar becomes a real fighter.',
  lifedrinker: 'Your pact weapon does more damage and gives you life back.',
  'mask-of-many-faces': 'Look like somebody else as often as you like.',
  'master-of-myriad-forms': 'Change your body as often as you like.',
  'misty-visions': 'Silent illusions as often as you like.',
  'one-with-shadows': 'Turn invisible in dim light.',
  'otherworldly-leap': 'Jump very far as often as you like.',
  'pact-of-the-blade': 'Call a weapon into your hand and fight with your Charisma.',
  'pact-of-the-chain': 'A familiar that is a little out of the ordinary.',
  'pact-of-the-tome': 'A book with three more cantrips and two rituals.',
  'repelling-blast': 'A hit with your cantrip pushes the target 10 feet away.',
  'thirsting-blade': 'Two attacks with your pact weapon instead of one.',
  'visions-of-distant-realms': 'Send out an invisible eye as often as you like.',
  'whispers-of-the-grave': 'Talk to the dead as often as you like.',
  'witch-sight': 'See through every disguise within 30 feet.',
};

const idOf = (name: string) => name.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-');

export function invocationOptions(rows: PlainPage[], spellExists: (id: string) => boolean): RuleOption[] {
  const made = rows.filter((row) => row.of === 'warlock').map((row) => {
    const needs = row.t.match(/^\*Prerequisite: ([^*]+)\*/)?.[1] ?? '';
    const other = needs.match(/(Pact of the \w+|Thirsting Blade) Invocation/)?.[1];
    // "You can cast *Levitate* on yourself without expending a spell slot."
    const spell = idOf(row.t.match(/You can cast \*([^*]+)\*[^.]*without expending a spell slot/)?.[1] ?? (row.id === 'pact-of-the-chain' ? 'Find Familiar' : ''));
    const level = Number(needs.match(/Level (\d+)/)?.[1] ?? 1);
    return plain(row.id, row.n, INVOCATION[row.id] ?? row.t, {
      source: 'srd',
      text: row.t,
      facets: { level },
      data: { level, ...(other ? { needs: idOf(other) } : {}), ...(spell && spellExists(spell) ? { spell } : {}), ...(needs.includes('Cantrip') ? { cantrip: true } : {}) },
    });
  });
  made.push(
    plain('lessons-of-the-first-ones', 'Lessons of the First Ones', 'An Origin feat of your choice, from something very old.', {
      source: 'app',
      text: 'From level 2. Something older than your patron taught you a trick: choose an Origin feat. You may take this more than once in the full rules. Here it counts once.',
      facets: { level: 2 },
      data: { level: 2 },
    }),
  );
  return made.sort((a, b) => a.name.localeCompare(b.name));
}

const META: Record<string, string> = {
  'careful-spell': 'Friends in the middle of your spell pass their saving throw.',
  'distant-spell': 'Twice the range, or 30 feet instead of touch.',
  'empowered-spell': 'Roll some of the damage dice again.',
  'extended-spell': 'The spell lasts twice as long.',
  'heightened-spell': 'One target rolls its saving throw with Disadvantage.',
  'quickened-spell': 'Cast a spell as a Bonus Action.',
  'seeking-spell': 'Roll again when a spell attack misses.',
  'transmuted-spell': 'Turn fire into cold, or acid into thunder.',
  'twinned-spell': 'A spell for one more target.',
};

export function metamagicOptions(rows: PlainPage[]): RuleOption[] {
  const made = rows.filter((row) => row.of === 'sorcerer').map((row) =>
    plain(row.id, row.n, META[row.id] ?? row.t, { source: 'srd', text: row.t, facets: { cost: Number(row.t.match(/Cost: (\d+)/)?.[1] ?? 1) } }),
  );
  made.push(
    plain('subtle-spell', 'Subtle Spell', 'Nobody notices that you cast it.', {
      source: 'app',
      text: 'Costs 1 Sorcery Point. You cast without words and without gestures, and without the material as long as it costs nothing and is not used up. Good when you are tied up, silenced or being watched.',
      facets: { cost: 1 },
    }),
  );
  return made.sort((a, b) => a.name.localeCompare(b.name));
}
