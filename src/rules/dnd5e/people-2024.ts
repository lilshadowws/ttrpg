import type { Feature, RuleOption } from '../types';
import type { PlainPage } from './options';
import { capital, skillName } from './core';
import { plain, readItems, words } from './make';
import { SPECIES_LOOKS } from './species-looks';

/** What the engine needs to know about a species or one of its lineages, next to the texts of its traits. */
export interface PeopleData {
  speed?: number;
  sizes?: ('small' | 'medium')[];
  darkvision?: number;
  /** One of these skills comes with it. */
  skillFrom?: string[];
  resist?: string[];
  /** Extra Hit Points for each level. */
  hpPerLevel?: number;
  /** Spells that come with it, and from which level on. */
  spells?: [level: number, id: string][];
  /** Which abilities may be used to cast them. */
  casting?: boolean;
  damageType?: string;
}

interface PlainSpecies {
  id: string;
  n: string;
  f: { id: string; n: string; t: string }[];
}

const SUMMARY: Record<string, [text: string, playstyle: string, difficulty: 1 | 2 | 3, data: PeopleData]> = {
  dragonborn: ['Scales, a dragon’s head and a breath that hurts.', 'Breathe fire, frost or lightning at a whole group.', 2, { speed: 30, sizes: ['medium'], darkvision: 60 }],
  dwarf: ['Short, broad and very hard to kill.', 'More Hit Points than anybody else, and poison hardly bothers you.', 1, { speed: 30, sizes: ['medium'], darkvision: 120, hpPerLevel: 1, resist: ['poison'] }],
  elf: ['Graceful, long-lived and a little bit magical.', 'Sharp senses and a few spells of your own.', 1, { speed: 30, sizes: ['medium'], darkvision: 60, skillFrom: ['perception', 'insight', 'survival'] }],
  gnome: ['Small, curious and hard to fool.', 'Magic slides off your quick mind.', 2, { speed: 30, sizes: ['small'], darkvision: 60 }],
  goliath: ['A giant’s grandchild, two heads taller than the rest.', 'Fast, strong, with a gift from the giants.', 1, { speed: 35, sizes: ['medium'] }],
  halfling: ['Small, brave and suspiciously lucky.', 'You may roll every 1 again.', 1, { speed: 30, sizes: ['small'] }],
  human: ['Everywhere, and good at everything.', 'One more skill, one more feat, one more try.', 1, { speed: 30, sizes: ['medium', 'small'] }],
  orc: ['Strong and stubborn. You refuse to fall.', 'Charge in, and get up once when you should be down.', 1, { speed: 30, sizes: ['medium'], darkvision: 120 }],
  tiefling: ['Horns, a tail and a drop of something from below.', 'Fire does little to you, and you know some dark magic.', 2, { speed: 30, sizes: ['medium', 'small'], darkvision: 60, spells: [[1, 'thaumaturgy']] }],
};

/** The name of the choice inside a species. */
export const LINEAGE_LABEL: Record<string, [label: string, help: string]> = {
  dragonborn: ['Dragon ancestor', 'Your scales, your breath and what can’t hurt you much.'],
  elf: ['Lineage', 'Where your family comes from. It brings a little magic.'],
  gnome: ['Lineage', 'Friend of animals or maker of clever little things.'],
  goliath: ['Gift of the giants', 'Something that your giant ancestors left you.'],
  tiefling: ['Legacy', 'Which of the lower planes left its mark on you.'],
};

const dragon = (color: string, damage: string): RuleOption =>
  plain(`dragonborn-${color}`, `${capital(color)} dragon`, `You breathe ${damage}, and ${damage} hurts you only half as much.`, { parent: 'dragonborn', source: 'srd', data: { resist: [damage], damageType: damage } });

const giant = (id: string, name: string, summary: string, text: string): RuleOption =>
  plain(`goliath-${id}`, name, summary, { parent: 'goliath', source: 'srd', features: [{ id: `goliath-gift-${id}`, name, text }] });

const ANY = 'You choose Intelligence, Wisdom or Charisma as the ability for these spells.';

export const LINEAGES_2024: RuleOption[] = [
  dragon('black', 'acid'), dragon('blue', 'lightning'), dragon('brass', 'fire'), dragon('bronze', 'lightning'), dragon('copper', 'acid'),
  dragon('gold', 'fire'), dragon('green', 'poison'), dragon('red', 'fire'), dragon('silver', 'cold'), dragon('white', 'cold'),
  plain('elf-drow', 'Drow', 'From below the earth. You see twice as far in the dark, and light and darkness obey you.', { parent: 'elf', source: 'srd', data: { darkvision: 120, casting: true, spells: [[1, 'dancing-lights'], [3, 'faerie-fire'], [5, 'darkness']] } }),
  plain('elf-high-elf', 'High elf', 'Magic is part of growing up. You know a wizard’s trick and can step through the air.', { parent: 'elf', source: 'srd', data: { casting: true, spells: [[1, 'prestidigitation'], [3, 'detect-magic'], [5, 'misty-step']] } }),
  plain('elf-wood-elf', 'Wood elf', 'Quick and quiet. You are faster than others, and the forest hides you.', { parent: 'elf', source: 'srd', data: { speed: 35, casting: true, spells: [[1, 'druidcraft'], [3, 'longstrider'], [5, 'pass-without-trace']] } }),
  plain('gnome-forest-gnome', 'Forest gnome', 'You talk to animals and make small illusions.', { parent: 'gnome', source: 'srd', data: { casting: true, spells: [[1, 'minor-illusion'], [1, 'speak-with-animals']] } }),
  plain('gnome-rock-gnome', 'Rock gnome', 'You mend what is broken and build tiny machines.', { parent: 'gnome', source: 'srd', data: { casting: true, spells: [[1, 'mending'], [1, 'prestidigitation']] } }),
  giant('cloud', 'Cloud’s Jaunt', 'Teleport 30 feet as a Bonus Action.', 'As a Bonus Action, you magically teleport up to 30 feet to an unoccupied space you can see.'),
  giant('fire', 'Fire’s Burn', 'Add 1d10 fire damage to a hit.', 'When you hit a target with an attack roll and deal damage to it, you can also deal 1d10 Fire damage to that target.'),
  giant('frost', 'Frost’s Chill', 'Add 1d6 cold damage to a hit and slow the target.', 'When you hit a target with an attack roll and deal damage to it, you can also deal 1d6 Cold damage to that target and reduce its Speed by 10 feet until the start of your next turn.'),
  giant('hill', 'Hill’s Tumble', 'Knock over what you hit.', 'When you hit a Large or smaller creature with an attack roll and deal damage to it, you can give that target the Prone condition.'),
  giant('stone', 'Stone’s Endurance', 'Shrug off part of a hit.', 'When you take damage, you can take a Reaction to roll 1d12. Add your Constitution modifier to the number rolled and reduce the damage by that total.'),
  giant('storm', 'Storm’s Thunder', 'Whoever hurts you hears thunder.', 'When you take damage from a creature within 60 feet of you, you can take a Reaction to deal 1d8 Thunder damage to that creature.'),
  plain('tiefling-abyssal', 'Abyssal', 'Poison hurts you less. You know Poison Spray and more.', { parent: 'tiefling', source: 'srd', data: { resist: ['poison'], casting: true, spells: [[1, 'poison-spray'], [3, 'ray-of-sickness'], [5, 'hold-person']] } }),
  plain('tiefling-chthonic', 'Chthonic', 'Death has little hold on you. You know Chill Touch and more.', { parent: 'tiefling', source: 'srd', data: { resist: ['necrotic'], casting: true, spells: [[1, 'chill-touch'], [3, 'false-life'], [5, 'ray-of-enfeeblement']] } }),
  plain('tiefling-infernal', 'Infernal', 'Fire hurts you less. You know Fire Bolt and more.', { parent: 'tiefling', source: 'srd', data: { resist: ['fire'], casting: true, spells: [[1, 'fire-bolt'], [3, 'hellish-rebuke'], [5, 'darkness']] } }),
].map((option) => (option.data?.casting ? { ...option, text: `${option.summary}\n\n${ANY}` } : option));

export function speciesOptions(rows: PlainSpecies[]): RuleOption[] {
  return rows.map((row) => {
    const [summary, playstyle, difficulty, data] = SUMMARY[row.id];
    const features: Feature[] = row.f.map((trait) => ({ id: trait.id, name: trait.n, text: trait.t, source: row.n }));
    return plain(row.id, row.n, summary, {
      source: 'srd',
      text: [summary, ...features.map((feature) => `**${feature.name}.** ${feature.text}`)].join('\n\n'),
      tags: difficulty === 1 ? ['beginner'] : [],
      facets: { speed: data.speed ?? 30, size: (data.sizes ?? ['medium']).map(capital), darkvision: Boolean(data.darkvision) },
      features,
      beginner: { difficulty, playstyle },
      ...(SPECIES_LOOKS[row.id] ? { look: SPECIES_LOOKS[row.id] } : {}),
      data: { ...data },
    });
  });
}

/* ----------------------------------------------------------------------------------------- backgrounds */

interface Past {
  id: string;
  name: string;
  summary: string;
  abilities: string;
  feat: string;
  /** For Magic Initiate: whose spells. */
  list?: string;
  skills: string;
  tool?: string;
  toolGroup?: string;
  items: string;
  gold: number;
  source: 'srd' | 'app';
}

export const PASTS: Past[] = [
  { id: 'acolyte', name: 'Acolyte', summary: 'You grew up in a temple, between candles and prayers.', abilities: 'int wis cha', feat: 'magic-initiate', list: 'cleric', skills: 'insight religion', tool: 'calligraphers-supplies', items: 'calligraphers-supplies, book, amulet, parchment*10, robe', gold: 8, source: 'srd' },
  { id: 'criminal', name: 'Criminal', summary: 'You learned to be quick, quiet and gone.', abilities: 'dex con int', feat: 'alert', skills: 'sleight-of-hand stealth', tool: 'thieves-tools', items: 'dagger*2, thieves-tools, crowbar, pouch*2, clothes-travelers', gold: 16, source: 'srd' },
  { id: 'sage', name: 'Sage', summary: 'You spent years among books, scrolls and odd questions.', abilities: 'con int wis', feat: 'magic-initiate', list: 'wizard', skills: 'arcana history', tool: 'calligraphers-supplies', items: 'quarterstaff, calligraphers-supplies, book, parchment*8, robe', gold: 8, source: 'srd' },
  { id: 'soldier', name: 'Soldier', summary: 'You marched, fought and learned to sleep anywhere.', abilities: 'str dex con', feat: 'savage-attacker', skills: 'athletics intimidation', toolGroup: 'Gaming sets', items: 'spear, shortbow, arrows*20, dice, healers-kit, quiver, clothes-travelers', gold: 14, source: 'srd' },
  // Made for this app, with the same measure: three abilities, an origin feat, two skills, a tool, and things worth 50 gold.
  { id: 'river-trader', name: 'River trader', summary: 'You carried goods, letters and gossip up and down the river.', abilities: 'dex wis cha', feat: 'skilled', skills: 'persuasion perception', tool: 'navigators-tools', items: 'dagger, navigators-tools, rope, clothes-travelers, pouch*2', gold: 18, source: 'app' },
  { id: 'hedge-healer', name: 'Hedge healer', summary: 'People came to your door with coughs, burns and broken hearts.', abilities: 'con int wis', feat: 'magic-initiate', list: 'druid', skills: 'medicine nature', tool: 'herbalism-kit', items: 'herbalism-kit, healers-kit, sickle, pot-iron, clothes-travelers', gold: 32, source: 'app' },
  { id: 'monster-hunter', name: 'Monster hunter’s apprentice', summary: 'You carried the traps, the bait and once, the master.', abilities: 'str dex wis', feat: 'savage-attacker', skills: 'survival investigation', tool: 'leatherworkers-tools', items: 'handaxe, hunting-trap*2, leatherworkers-tools, rope, clothes-travelers', gold: 23, source: 'app' },
  { id: 'travelling-player', name: 'Travelling player', summary: 'A new town every week, and always somebody in the front row who throws things.', abilities: 'str dex cha', feat: 'skilled', skills: 'performance acrobatics', toolGroup: 'Musical instruments', items: 'costume*2, lute, mirror, clothes-travelers', gold: 6, source: 'app' },
  { id: 'night-watch', name: 'Night watch', summary: 'You know every sound a town makes after midnight, and which ones are wrong.', abilities: 'str con wis', feat: 'alert', skills: 'perception intimidation', toolGroup: 'Gaming sets', items: 'club, lantern-hooded, bell, signal-whistle, playing-cards, clothes-travelers', gold: 40, source: 'app' },
  { id: 'fallen-noble', name: 'Fallen noble', summary: 'The house is gone. The manners stayed.', abilities: 'int wis cha', feat: 'skilled', skills: 'history persuasion', toolGroup: 'Gaming sets', items: 'clothes-fine, perfume, three-dragon-ante, book', gold: 5, source: 'app' },
  { id: 'smiths-child', name: 'Smith’s child', summary: 'You could swing a hammer before you could spell it.', abilities: 'str con int', feat: 'skilled', skills: 'athletics investigation', tool: 'smiths-tools', items: 'light-hammer, smiths-tools, crowbar, clothes-travelers', gold: 24, source: 'app' },
  { id: 'temple-foundling', name: 'Foundling', summary: 'Nobody knows where you come from. Strange things happen when you sleep.', abilities: 'dex con cha', feat: 'magic-initiate', list: 'wizard', skills: 'stealth insight', toolGroup: 'Gaming sets', items: 'dagger, dice, blanket, pouch, clothes-travelers', gold: 45, source: 'app' },
];

const LISTS: Record<string, string> = { cleric: 'Cleric', druid: 'Druid', wizard: 'Wizard' };

export function backgroundOptions(featName: (id: string) => string, abilityName: (id: string) => string, itemName: (id: string) => string): RuleOption[] {
  return PASTS.map((past) => {
    const skills = words(past.skills);
    const feat = `${featName(past.feat)}${past.list ? ` (${LISTS[past.list]})` : ''}`;
    const tool = past.tool ? itemName(past.tool) : past.toolGroup === 'Gaming sets' ? 'one gaming set of your choice' : 'one instrument of your choice';
    return plain(past.id, past.name, past.summary, {
      source: past.source,
      text: [
        past.summary,
        `**Abilities:** ${words(past.abilities).map(abilityName).join(', ')}\\\n**Feat:** ${feat}\\\n**Skills:** ${skills.map(skillName).join(', ')}\\\n**Tool:** ${tool}`,
        `**Things:** ${readItems(past.items).map(([id, count]) => `${count > 1 ? `${count} × ` : ''}${itemName(id)}`).join(', ')} and ${past.gold} gold. Or 50 gold instead.`,
      ].join('\n\n'),
      tags: [past.feat, ...skills],
      facets: { feat: featName(past.feat), skills: skills.map(skillName) },
      data: { abilities: words(past.abilities), feat: past.feat, ...(past.list ? { list: past.list } : {}), skills, ...(past.tool ? { tools: [past.tool] } : {}), ...(past.toolGroup ? { toolGroup: past.toolGroup } : {}), items: past.items, gold: past.gold, otherGold: 50 },
    });
  }).concat(
    plain('own-past', 'Your own past', 'None of these? Say what you did before, and choose the rest freely.', {
      text: 'Tell the others what you did before you became an adventurer. Then choose three abilities, a feat and two skills that go with it. Talk it over with your Dungeon Master.',
      facets: { feat: 'Your choice', skills: [] },
      data: { abilities: ['str', 'dex', 'con', 'int', 'wis', 'cha'], free: true, skills: [], items: 'clothes-travelers, pouch', gold: 40, otherGold: 50 },
    }),
  );
}

/* ------------------------------------------------------------------------------- small things to choose */

export const LANGUAGES_2024: RuleOption[] = [
  ['common', 'Common', 'Almost everybody speaks it. You do too.', false],
  ['common-sign-language', 'Common Sign Language', 'Spoken with the hands. Good for silence.', false],
  ['draconic', 'Draconic', 'Hard sounds, old books, dragons.', false],
  ['dwarvish', 'Dwarvish', 'Dwarves, runes, mountain halls.', false],
  ['elvish', 'Elvish', 'Elves, songs, old forests.', false],
  ['giant', 'Giant', 'Loud. Giants, ogres and goliaths.', false],
  ['gnomish', 'Gnomish', 'Gnomes, and a lot of words for screws.', false],
  ['goblin', 'Goblin', 'Goblins, hobgoblins and bugbears.', false],
  ['halfling', 'Halfling', 'Halflings, recipes and family stories.', false],
  ['orc', 'Orc', 'Orcs, and words that carry far.', false],
  ['abyssal', 'Abyssal', 'The language of demons.', true],
  ['celestial', 'Celestial', 'The language of angels.', true],
  ['deep-speech', 'Deep Speech', 'What aboleths whisper in the deep.', true],
  ['druidic', 'Druidic', 'The secret language of druids.', true],
  ['infernal', 'Infernal', 'The language of devils, and of contracts.', true],
  ['primordial', 'Primordial', 'Air, earth, fire and water have words too.', true],
  ['sylvan', 'Sylvan', 'Fey folk, dryads, unicorns.', true],
  ['thieves-cant', 'Thieves’ Cant', 'Half a sentence, half a code.', true],
  ['undercommon', 'Undercommon', 'The trade language below the earth.', true],
].map(([id, name, summary, rare]) => plain(id as string, name as string, summary as string, { source: 'srd', tags: [rare ? 'rare' : 'standard'], facets: { rare: Boolean(rare) } }));

export const ALIGNMENTS: RuleOption[] = [
  ['lawful-good', 'Lawful good', 'You do what is right, the way it should be done.'],
  ['neutral-good', 'Neutral good', 'You help where you can, with rules or without.'],
  ['chaotic-good', 'Chaotic good', 'A kind heart that takes no orders.'],
  ['lawful-neutral', 'Lawful neutral', 'Order, tradition or your own code come first.'],
  ['neutral', 'Neutral', 'You keep out of the big questions.'],
  ['chaotic-neutral', 'Chaotic neutral', 'You follow your mood, and nobody else.'],
  ['lawful-evil', 'Lawful evil', 'You take what you want, within the rules.'],
  ['neutral-evil', 'Neutral evil', 'You take what you want when nobody stops you.'],
  ['chaotic-evil', 'Chaotic evil', 'You take what you want, and break the rest.'],
].map(([id, name, summary]) => plain(id, name, summary));

export type { PlainSpecies, PlainPage };
