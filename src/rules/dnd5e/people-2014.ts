import type { Feature, RuleOption } from '../types';
import { type Ability, abilityName, capital, skillName } from './core';
import { plain, readItems, words } from './make';
import { LANGUAGES_2024, PASTS } from './people-2024';
import { SPECIES_LOOKS } from './species-looks';

/** The peoples and backgrounds of the 2014 rules. Here a people makes you better at some abilities. */

interface PlainPeople {
  id: string;
  n: string;
  of?: string;
  f?: { id: string; n: string; t: string }[];
}

interface Folk {
  bonus: Partial<Record<Ability, number>>;
  /** Extra points on abilities of your choice. */
  boosts?: number;
  speed?: number;
  sizes: ('small' | 'medium')[];
  darkvision?: number;
  hpPerLevel?: number;
  resist?: string[];
  skills?: string[];
  skillChoice?: number;
  weapons?: string[];
  tools?: string[];
  toolChoice?: string[];
  languages: string[];
  /** Languages of your choice. */
  moreLanguages?: number;
  cantripFrom?: string;
  spells?: [number, string][];
  spellAbility?: Ability;
}

const PEOPLE: Record<string, [summary: string, playstyle: string, difficulty: 1 | 2 | 3, folk: Folk]> = {
  dragonborn: ['Scales, a dragon’s head and a breath that hurts.', 'Strong, proud, and once between two rests you breathe fire.', 2, { bonus: { str: 2, cha: 1 }, sizes: ['medium'], languages: ['Draconic'] }],
  dwarf: ['Short, broad and very hard to kill.', 'Tough, and poison hardly bothers you.', 1, { bonus: { con: 2 }, speed: 25, sizes: ['medium'], darkvision: 60, resist: ['poison'], weapons: ['battleaxe', 'handaxe', 'light-hammer', 'warhammer'], toolChoice: ['smiths-tools', 'brewers-supplies', 'masons-tools'], languages: ['Dwarvish'] }],
  elf: ['Graceful, long-lived and a little bit magical.', 'Quick, with sharp senses.', 1, { bonus: { dex: 2 }, sizes: ['medium'], darkvision: 60, skills: ['perception'], languages: ['Elvish'] }],
  gnome: ['Small, curious and hard to fool.', 'Magic slides off your quick mind.', 2, { bonus: { int: 2 }, speed: 25, sizes: ['small'], darkvision: 60, languages: ['Gnomish'] }],
  'half-elf': ['Between two worlds, welcome in both, at home in neither.', 'Charming, with two more skills.', 1, { bonus: { cha: 2 }, boosts: 2, sizes: ['medium'], darkvision: 60, skillChoice: 2, languages: ['Elvish'], moreLanguages: 1 }],
  'half-orc': ['Strong and stubborn. You refuse to fall.', 'Hit hard, and get up once when you should be down.', 1, { bonus: { str: 2, con: 1 }, sizes: ['medium'], darkvision: 60, skills: ['intimidation'], languages: ['Orc'] }],
  halfling: ['Small, brave and suspiciously lucky.', 'You may roll every 1 again.', 1, { bonus: { dex: 2 }, speed: 25, sizes: ['small'], languages: ['Halfling'] }],
  human: ['Everywhere, and good at everything.', 'A little better in all six abilities.', 1, { bonus: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, sizes: ['medium'], languages: [], moreLanguages: 1 }],
  tiefling: ['Horns, a tail and a drop of something from below.', 'Fire does little to you, and you know some dark magic.', 2, { bonus: { int: 1, cha: 2 }, sizes: ['medium'], darkvision: 60, resist: ['fire'], languages: ['Infernal'], spells: [[1, 'thaumaturgy'], [3, 'hellish-rebuke'], [5, 'darkness']], spellAbility: 'cha' }],
};

const BRANCHES: Record<string, [id: string, summary: string, folk: Partial<Folk>]> = {
  'high-elf': ['elf-high-elf', 'Magic is part of growing up. You know one wizard’s trick.', { bonus: { int: 1 }, weapons: ['longsword', 'shortsword', 'shortbow', 'longbow'], cantripFrom: 'wizard', moreLanguages: 1 }],
  'hill-dwarf': ['dwarf-hill-dwarf', 'Wise and even tougher: 1 more Hit Point with every level.', { bonus: { wis: 1 }, hpPerLevel: 1 }],
  lightfoot: ['halfling-lightfoot', 'You can hide behind anybody who is taller than you.', { bonus: { cha: 1 } }],
  'rock-gnome': ['gnome-rock-gnome', 'You know how things work, and build tiny ones yourself.', { bonus: { con: 1 }, tools: ['tinkers-tools'] }],
};

/** Colour, damage, the shape of the breath, and which save helps against it. */
const DRAGONS: [string, string, string, Ability][] = [
  ['black', 'acid', 'a line, 5 feet wide and 30 feet long', 'dex'],
  ['blue', 'lightning', 'a line, 5 feet wide and 30 feet long', 'dex'],
  ['brass', 'fire', 'a line, 5 feet wide and 30 feet long', 'dex'],
  ['bronze', 'lightning', 'a line, 5 feet wide and 30 feet long', 'dex'],
  ['copper', 'acid', 'a line, 5 feet wide and 30 feet long', 'dex'],
  ['gold', 'fire', 'a cone of 15 feet', 'dex'],
  ['green', 'poison', 'a cone of 15 feet', 'con'],
  ['red', 'fire', 'a cone of 15 feet', 'dex'],
  ['silver', 'cold', 'a cone of 15 feet', 'con'],
  ['white', 'cold', 'a cone of 15 feet', 'con'],
];

const bonusText = (folk: Partial<Folk>) =>
  Object.keys(folk.bonus ?? {}).length === 6
    ? 'All abilities +1'
    : [...Object.entries(folk.bonus ?? {}).map(([id, by]) => `${abilityName(id)} +${by}`), ...(folk.boosts ? [`+1 on ${folk.boosts === 2 ? 'two others' : 'another one'}`] : [])].join(', ');

export function peopleOptions(rows: PlainPeople[]): { species: RuleOption[]; lineages: RuleOption[] } {
  const traits = (row: PlainPeople): Feature[] => (row.f ?? []).map((trait) => ({ id: trait.id, name: trait.n, text: trait.t, source: row.n }));
  const textOf = (summary: string, folk: Partial<Folk>, features: Feature[]) =>
    [summary, `**Abilities:** ${bonusText(folk)}${folk.speed || folk.sizes ? `\\\n**Speed:** ${folk.speed ?? 30} feet` : ''}`, ...features.map((feature) => `**${feature.name}.** ${feature.text}`)].join('\n\n');
  const species = rows
    .filter((row) => !row.of && PEOPLE[row.id])
    .map((row) => {
      const [summary, playstyle, difficulty, folk] = PEOPLE[row.id];
      const features = traits(row);
      return plain(row.id, row.n, summary, {
        source: 'srd',
        text: textOf(summary, folk, features),
        tags: difficulty === 1 ? ['beginner'] : [],
        facets: { speed: folk.speed ?? 30, size: folk.sizes.map(capital), darkvision: Boolean(folk.darkvision) },
        features,
        beginner: { difficulty, playstyle },
        ...(SPECIES_LOOKS[row.id] ? { look: SPECIES_LOOKS[row.id] } : {}),
        data: { speed: 30, ...folk },
      });
    });
  const lineages = rows
    .filter((row) => row.of && BRANCHES[row.id])
    .map((row) => {
      const [id, summary, folk] = BRANCHES[row.id];
      const features = traits(row);
      return plain(id, row.id === 'lightfoot' ? 'Lightfoot Halfling' : row.n, summary, { source: 'srd', parent: row.of, text: textOf(summary, folk, features), features, data: { ...folk } });
    });
  const dragons = DRAGONS.map(([color, damage, shape, save]) =>
    plain(`dragonborn-${color}`, `${capital(color)} dragon`, `You breathe ${damage} in ${shape}, and ${damage} hurts you only half as much.`, { parent: 'dragonborn', source: 'srd', data: { resist: [damage], damageType: damage, shape, save } }),
  );
  return { species, lineages: [...lineages, ...dragons] };
}

export const BRANCH_LABEL: Record<string, [label: string, help: string]> = {
  dragonborn: ['Dragon ancestor', 'Your scales, your breath and what can’t hurt you much.'],
  dwarf: ['Subrace', 'The free rules have one kind of dwarf. Your book has more.'],
  elf: ['Subrace', 'The free rules have one kind of elf. Your book has more.'],
  gnome: ['Subrace', 'The free rules have one kind of gnome. Your book has more.'],
  halfling: ['Subrace', 'The free rules have one kind of halfling. Your book has more.'],
};

/* ----------------------------------------------------------------------------------------- backgrounds */

/** What your past opens for you: one line for each, ours except the first. */
const DOORS: Record<string, [name: string, text: string]> = {
  criminal: ['Eye for the exits', 'Within a minute you can tell how many ways lead out of a building, which lock is the weak one, and who in the room is paid to look away.'],
  sage: ['Letters to colleagues', 'You write to three scholars in distant cities. Once a week you may send a question. You get one useful answer back, and a request that is a nuisance.'],
  soldier: ['Sleep anywhere', 'You sleep soundly in rain, noise and saddle, and wake at the first wrong sound. Out of whatever is there you make a good fire and a meal that people can eat.'],
  'river-trader': ['What it is worth', 'You can tell what anything is worth, where it comes from and who would want it. In every harbour somebody owes you a small favour.'],
  'hedge-healer': ['What ails you', 'People tell you things that they tell nobody else. Sit with somebody for a while, and you learn the one worry that the whole village shares.'],
  'monster-hunter': ['Read the signs', 'From tracks, bites and droppings you can tell what kind of creature was here, how big it is and how long ago.'],
  'travelling-player': ['The wardrobe', 'Give you an hour, a candle and somebody’s old coat, and you look, walk and talk like a different person. It holds until someone asks a question that only the real one could answer.'],
  'night-watch': ['Every sound has a name', 'In a town at night you know from the noise alone what is going on two streets away: a fight, a burglary, lovers, cats.'],
  'fallen-noble': ['The right fork', 'You know titles, manners and families. Old servants are still loyal to you, and noble houses let you in, if only out of curiosity.'],
  'smiths-child': ['Honest work', 'Every workshop in the land lets you use its fire for an evening. You see at a glance who made a blade and what it is worth.'],
  'temple-foundling': ['Strange dreams', 'Once in a while you dream of a place before you see it. The Dungeon Master tells you one true thing about it.'],
};

/** The same pasts as in the newer rules, with the things of the older ones. */
const THINGS: Record<string, string> = {
  dice: 'dice-set', 'playing-cards': 'playing-card-set', arrows: 'arrow', 'lantern-hooded': 'lantern-hooded', costume: 'clothes-costume', mirror: 'mirror-steel', parchment: 'parchment-one-sheet', robe: 'clothes-common',
  rope: 'rope-hempen-50-feet', 'pot-iron': 'pot-iron', perfume: 'perfume-vial', 'three-dragon-ante': 'playing-card-set', quiver: '',
};

export function backgrounds2014(rows: { id: string; n: string; t: string }[], itemName: (id: string) => string, exists: (id: string) => boolean): RuleOption[] {
  const shelter = rows[0];
  const made = PASTS.map((past) => {
    const skills = words(past.skills);
    const items = readItems(past.items)
      .map(([id, count]): [string, number] => [THINGS[id] ?? id, count])
      .filter(([id]) => id && exists(id));
    const own = DOORS[past.id];
    const door = past.id === 'acolyte' && shelter ? { id: 'acolyte-shelter', name: shelter.n, text: shelter.t } : own ? { id: `${past.id}-door`, name: own[0], text: own[1] } : undefined;
    const languages = past.id === 'acolyte' ? 2 : 1;
    const tool = past.id === 'acolyte' ? '' : past.tool ? itemName(past.tool) : past.toolGroup === 'Gaming sets' ? 'one gaming set of your choice' : 'one instrument of your choice';
    const gold = past.id === 'acolyte' ? 15 : 10;
    return plain(past.id, past.name, past.summary, {
      source: past.source === 'srd' && past.id !== 'acolyte' ? 'srd24' : past.source,
      text: [
        past.summary,
        `**Skills:** ${skills.map(skillName).join(', ')}\\\n**Languages:** ${languages === 2 ? 'two' : 'one'} of your choice${tool ? `\\\n**Tool:** ${tool}` : ''}`,
        ...(door ? [`**${door.name}.** ${door.text}`] : []),
        `**Things:** ${items.map(([id, count]) => `${count > 1 ? `${count} × ` : ''}${itemName(id)}`).join(', ')} and ${gold} gold.`,
      ].join('\n\n'),
      tags: skills,
      facets: { skills: skills.map(skillName) },
      ...(door ? { features: [{ ...door, source: past.name }] } : {}),
      data: {
        skills,
        languages,
        ...(past.id !== 'acolyte' && past.tool ? { tools: [past.tool] } : {}),
        ...(past.id !== 'acolyte' && past.toolGroup ? { toolGroup: past.toolGroup } : {}),
        items: items.map(([id, count]) => (count > 1 ? `${id}*${count}` : id)).join(', '),
        gold,
      },
    });
  });
  return [
    ...made,
    plain('own-past', 'Your own past', 'None of these? Say what you did before, and choose two skills that go with it.', {
      text: 'Tell the others what you did before you became an adventurer. Choose two skills and two languages that go with it, and talk with your Dungeon Master about what it opens for you.',
      facets: { skills: [] },
      data: { free: true, skills: [], languages: 2, items: 'clothes-travelers, pouch', gold: 10 },
    }),
  ];
}

export const LANGUAGES_2014 = LANGUAGES_2024.filter((language) => !['common-sign-language', 'druidic', 'thieves-cant'].includes(language.id));
