import type { NameList, RuleOption } from '../types';
import { SPECIES_LOOKS } from '../dnd5e/species-looks';
import { slug } from '../shared/packs';
import classes from './data/classes.json';
import type { StatId } from './rolls';

/** Classes, peoples and everything that is chosen once. Adapted from Dungeon World, CC BY 3.0. Summaries are our own. */

export interface Move { id: string; name: string; t: string; stat?: StatId; replaces?: string; requires?: string; high?: number }
export interface PlainClass { id: string; hp: number; die: number; load: number; names: Record<string, string[]>; looks: string[][]; races: Move[]; moves: Move[]; alignments: Move[]; bonds: string[]; advanced: Move[] }
export const PLAIN = classes as unknown as PlainClass[];
export const plainOf = (id: string | undefined) => PLAIN.find((entry) => entry.id === id);

const ABOUT: Record<string, { name: string; summary: string; play: string; difficulty: 1 | 2 | 3; rank: StatId[] }> = {
  bard: { name: 'Bard', summary: 'Songs that heal, old stories, and an open ear for everybody.', play: 'Talk, sing, and help the others shine.', difficulty: 2, rank: ['cha', 'dex', 'con', 'wis', 'int', 'str'] },
  cleric: { name: 'Cleric', summary: 'Serves a god of your own making, heals, and scares the undead.', play: 'Pray in the morning, and stand by your friends.', difficulty: 2, rank: ['wis', 'con', 'str', 'cha', 'dex', 'int'] },
  druid: { name: 'Druid', summary: 'Turns into animals and talks with them.', play: 'Be a bear. Then a bird. Then a bear again.', difficulty: 3, rank: ['wis', 'dex', 'con', 'str', 'int', 'cha'] },
  fighter: { name: 'Fighter', summary: 'One weapon that is yours alone, and nobody hits harder.', play: 'Walk in front. The easiest class to begin with.', difficulty: 1, rank: ['str', 'con', 'dex', 'wis', 'cha', 'int'] },
  paladin: { name: 'Paladin', summary: 'Armor, a quest, and a voice that people obey.', play: 'Protect the weak, and keep your vows.', difficulty: 2, rank: ['str', 'cha', 'con', 'wis', 'dex', 'int'] },
  ranger: { name: 'Ranger', summary: 'Follows every trail, shoots well, and is never alone.', play: 'You and your animal, a little ahead of the others.', difficulty: 2, rank: ['dex', 'wis', 'con', 'str', 'cha', 'int'] },
  thief: { name: 'Thief', summary: 'Locks, traps, poison and a knife in the back.', play: 'Find the danger before it finds the others.', difficulty: 2, rank: ['dex', 'wis', 'cha', 'con', 'int', 'str'] },
  wizard: { name: 'Wizard', summary: 'A book full of spells, and hardly any hit points.', play: 'Prepare well, and stay behind the Fighter.', difficulty: 3, rank: ['int', 'dex', 'con', 'wis', 'cha', 'str'] },
};

export const CLASSES: RuleOption[] = PLAIN.map((entry) => {
  const about = ABOUT[entry.id];
  return {
    id: entry.id, name: about.name, summary: about.summary, source: 'dungeon-world', tags: ['class'], facets: { damage: `d${entry.die}` },
    text: `${about.summary}\n\nHit points: **${entry.hp} and your Constitution**. Damage: **d${entry.die}**. Load: **${entry.load}** and STR.\n\nBegins with: ${entry.moves.map(({ name }) => name).join(', ')}.`,
    beginner: { difficulty: about.difficulty, playstyle: about.play },
    data: { rank: about.rank },
  };
});

const PEOPLE: [id: string, name: string, summary: string][] = [
  ['human', 'Human', 'At home everywhere, and good at being many things.'],
  ['elf', 'Elf', 'Old, graceful, and close to magic and woods.'],
  ['dwarf', 'Dwarf', 'One with stone, and a good friend over a drink.'],
  ['halfling', 'Halfling', 'Small, quick, and easy to overlook.'],
];
export const RACES: RuleOption[] = PEOPLE.map(([id, name, summary]) => {
  const gifts = PLAIN.flatMap((entry) => entry.races.filter((race) => race.id === id).map((race) => `**${ABOUT[entry.id].name}:** ${race.t}`));
  return { id, name, summary, text: `What it gives you depends on your class.\n\n${gifts.join('\n\n')}`, source: 'dungeon-world', tags: ['race'], facets: { classes: PLAIN.filter((entry) => entry.races.some((race) => race.id === id)).map((entry) => ABOUT[entry.id].name) }, look: SPECIES_LOOKS[id] };
});

const short = (text: string) => { const line = text.replace(/[*_]/g, '').replace(/\s*\n+-\s*/g, ' ').replace(/\s+/g, ' ').trim(); return /^.{12,}?[.!?](?= |$)/.exec(line)?.[0] ?? line; };

export const moveId = (cls: string, id: string) => `${cls}-${id}`;
export const MOVES: RuleOption[] = PLAIN.flatMap((entry) => {
  const nameOf = (id: string) => [...entry.moves, ...entry.advanced].find((move) => move.id === id)?.name ?? id;
  const option = (move: Move, kind: string): RuleOption => ({
    id: moveId(entry.id, move.id), name: move.name, summary: short(move.t),
    text: [move.replaces ? `*Takes the place of ${nameOf(move.replaces)}.*` : '', move.requires ? `*Only with ${nameOf(move.requires)}.*` : '', move.t].filter(Boolean).join('\n\n'),
    source: 'dungeon-world', tags: ['move'], facets: { class: ABOUT[entry.id].name, kind, ...(move.stat ? { stat: move.stat.toUpperCase() } : {}) }, parent: entry.id, data: { ...move },
  });
  return [...entry.moves.map((move) => option(move, 'From the start')), ...entry.advanced.map((move) => option(move, move.high ? 'From level 6' : 'From level 2'))];
});

export const ALIGNMENTS: RuleOption[] = PLAIN.flatMap((entry) => entry.alignments.map((line) => ({ id: moveId(entry.id, line.id), name: line.name, summary: line.t, text: `${line.t}\n\nDo this at least once in an evening, and mark 1 experience at the end.`, source: 'dungeon-world', tags: [], facets: { class: ABOUT[entry.id].name }, parent: entry.id })));
export const BONDS: RuleOption[] = PLAIN.flatMap((entry) => entry.bonds.map((line, index) => ({ id: `${entry.id}-bond-${index + 1}`, name: line, summary: 'A bond with one of the other heroes.', source: 'dungeon-world', tags: [], facets: { class: ABOUT[entry.id].name }, parent: entry.id })));

const LOOK_LABELS: Record<string, string[]> = { fighter: ['Eyes', 'Head', 'Skin', 'Body'], paladin: ['Eyes', 'Head', 'Holy symbol', 'Body'] };
export const lookFields = (entry: PlainClass) => entry.looks.map((names, index) => ({ id: `look-${index + 1}`, label: (LOOK_LABELS[entry.id] ?? ['Eyes', 'Head', 'Clothes', 'Body'])[index], options: names.map((name) => `${entry.id}-${index + 1}-${slug(name)}`) }));
export const LOOKS: RuleOption[] = PLAIN.flatMap((entry) => lookFields(entry).flatMap((field, index) => field.options.map((id, place) => ({ id, name: entry.looks[index][place], summary: `${field.label} of a ${ABOUT[entry.id].name}.`, source: 'dungeon-world', tags: [], facets: { class: ABOUT[entry.id].name, kind: field.label } }))));

/* ------------------------------------------------------- choices that belong to one class */

export interface Choice { cls: string; field: string; label: string; count: number; help: string; options: string[] }
const CHOICE = `
bard | lore | What do you know most about? | 1 | When you first meet something important of this kind, ask the Game Master one question about it. | Spells and Magic: Who made it, and what does it cost? ; The Dead and Undead: What still walks, and why. ; Grand Histories: Kings, wars and what really happened. ; Unusual Creatures: What it eats, and what it fears. ; The Planes: Worlds beside this one. ; Heroes of the Past: What they did, and where it ended. ; Gods and Their Servants: Who prays to whom.
bard | instrument | What do you play? | 1 | It weighs nothing for you. | Your Father’s Mandolin: Repaired more than once. ; A Fine Lute: A gift from a noble. ; Pipes: You courted your first love with them. ; A Stolen Horn: Somebody wants it back. ; A Fiddle: Never played before. ; A Songbook: In a tongue that nobody remembers.
cleric | domain | What does your god stand for? | 1 | You make up the god. This is what it cares about. | Healing: Mending what is broken. ; Conquest: Blood and victory. ; Civilization: Walls, laws and roads. ; Hidden Things: Knowledge that others fear. ; The Forgotten: Those whom nobody helps. ; What Lies Beneath: The dark under your feet.
cleric | precept | How do you ask for help? | 1 | When you ask in this way, your god tells you something or gives you something. | Suffering: Pain is holy. ; Gaining Secrets: Your faith keeps to itself. ; Offering: Give something up. ; Personal Victory: Win a fight on your own.
druid | land | Which land raised you? | 1 | You can take the shape of any animal that lives there. | The Great Forests: Wolf, bear, owl, stag. ; The Whispering Plains: Horse, hawk, lion. ; The Vast Desert: Scorpion, snake, camel. ; The Stinking Mire: Toad, crocodile, heron. ; The River Delta: Otter, pike, kingfisher. ; The Depths of the Earth: Bat, mole, blind fish. ; The Sapphire Islands: Parrot, turtle, monkey. ; The Open Sea: Whale, shark, gull. ; The Towering Mountains: Eagle, goat, snow leopard. ; The Frozen North: Polar bear, seal, white fox. ; The Blasted Wasteland: Vulture, rat, giant beetle.
fighter | weapon-kind | What is your weapon? | 1 | There are many like it, but this one is yours. | Sword: The classic. ; Axe: Simple and honest. ; Hammer: Opens everything. ; Spear: One step further than theirs. ; Flail: Nobody blocks it for long. ; Fists: You are the weapon.
fighter | weapon-range | How far does it reach? | 1 | | Hand: Only what is right in front of you. ; Close: An arm’s length and a little more. ; Reach: Several feet.
fighter | weapon-extras | What makes it special? | 2 | | Hooks and Spikes: 1 more damage, but 1 more weight. ; Sharp: Goes through 2 armor. ; Perfectly Weighted: You may use DEX instead of STR. ; Serrated Edges: 1 more damage. ; Glowing: It shines when one kind of creature is near. You choose which. ; Huge: Knocks them back and makes a mess. ; Versatile: Also reaches one range further. ; Well Crafted: 1 less weight.
fighter | weapon-look | What does it look like? | 1 | | Ancient: Older than your family. ; Unblemished: Not a scratch. ; Ornate: Somebody took their time. ; Bloodstained: It doesn’t wash off. ; Sinister: Children hide from it.
ranger | animal | Who walks beside you? | 1 | It understands what you want. | Wolf ; Cougar ; Bear ; Eagle ; Dog ; Hawk ; Cat ; Owl ; Pigeon ; Rat ; Mule
ranger | animal-kind | What is it like? | 1 | Ferocity adds to your damage when you attack together. Cunning adds to tracking, noticing and talking. | Tough: Ferocity 2, cunning 1, armor 1, instinct 1. ; Quick: Ferocity 2, cunning 2, armor 0, instinct 1. ; Clever: Ferocity 1, cunning 2, armor 1, instinct 1. ; Wild: Ferocity 3, cunning 1, armor 1, instinct 2.
ranger | animal-strengths | What is it good at? | 0 | One for each point of ferocity. | Fast ; Burly ; Huge ; Calm ; Adaptable ; Quick Reflexes ; Tireless ; Camouflage ; Ferocious ; Intimidating ; Keen Senses ; Stealthy
ranger | animal-training | What has it learned? | 0 | One for each point of cunning. It can already fight people. | Hunt ; Search ; Scout ; Guard ; Fight Monsters ; Perform ; Labor ; Travel
ranger | animal-weakness | What is its trouble? | 0 | One for each point of instinct. | Flighty ; Savage ; Slow ; Broken ; Frightening ; Forgetful ; Stubborn ; Lame`;

const HELP: Record<string, string> = { animal: 'Your companion.', 'animal-strengths': 'It is good at this.', 'animal-training': 'You two have practiced this.', 'animal-weakness': 'It gets you into trouble now and then.' };
const lines = CHOICE.trim().split('\n').map((line) => line.split(' | ').map((part) => part.trim().replace(/^\|\s*/, '')));
const parts = lines.map((line) => { const [cls, field, label, count, ...rest] = line; const [help, options] = rest.length > 1 ? rest : ['', rest[0]]; return { cls, field, label, count: Number(count), help, list: options.split(' ; ').map((entry) => { const [name, ...about] = entry.split(': '); return { id: `${field}-${slug(name)}`, name, about: about.join(': ') }; }) }; });

export const FIELDS: Choice[] = parts.map(({ cls, field, label, count, help, list }) => ({ cls, field, label, count, help, options: list.map(({ id }) => id) }));
export const CHOICES: RuleOption[] = parts.flatMap(({ cls, field, label, list }) => list.map(({ id, name, about }) => ({ id, name, summary: about || HELP[field] || label, source: 'dungeon-world', tags: [], facets: { class: ABOUT[cls].name }, data: numbers(about) })));

function numbers(about: string): Record<string, number> {
  return Object.fromEntries([...about.matchAll(/(ferocity|cunning|armor|instinct) (\d)/gi)].map(([, key, value]) => [key.toLowerCase(), Number(value)]));
}

/* ------------------------------------------------------------------------ gear to begin with */

/** Class | field | question | how many | name = things ; name = things. "=" alone has nothing you could list. */
const START = `
bard | defense | What do you wear? | 1 | Leather armor = leather-armor ; Ostentatious clothes =
bard | arms | How do you fight? | 1 | Dueling rapier = dueling-rapier ; Worn bow, arrows and a short sword = ragged-bow bundle-of-arrows short-sword
bard | extra | And one more thing | 1 | Adventuring gear = adventuring-gear ; Bandages = bandages ; Halfling pipeleaf = halfling-pipeleaf ; 3 coins = coins:3
cleric | defense | What protects you? | 1 | Chainmail = chainmail ; Shield = shield
cleric | arms | How do you fight? | 1 | Warhammer = warhammer ; Mace = mace ; Staff and bandages = staff bandages
cleric | extra | And one more thing | 1 | Adventuring gear and more rations = adventuring-gear dungeon-rations ; Healing potion = healing-potion
druid | defense | What protects you? | 1 | Hide armor = hide-armor ; Wooden shield = wooden-shield
druid | arms | How do you fight? | 1 | Shillelagh = shillelagh ; Staff = staff ; Spear = spear
druid | extra | And one more thing | 1 | Adventuring gear = adventuring-gear ; Poultices and herbs = poultices-and-herbs ; Halfling pipeleaf = halfling-pipeleaf ; 3 antitoxins = antitoxin antitoxin antitoxin
fighter | defense | What protects you? | 1 | Chainmail and adventuring gear = chainmail adventuring-gear ; Scale armor = scale-armor
fighter | extra | And two more things | 2 | 2 healing potions = healing-potion healing-potion ; Shield = shield ; Antitoxin, rations, poultices and herbs = antitoxin dungeon-rations poultices-and-herbs ; 22 coins = coins:22
paladin | arms | How do you fight? | 1 | Halberd = halberd ; Long sword and shield = long-sword shield
paladin | extra | And one more thing | 1 | Adventuring gear = adventuring-gear ; Rations and a healing potion = dungeon-rations healing-potion
ranger | arms | How do you fight? | 1 | Hunter’s bow and short sword = hunters-bow short-sword ; Hunter’s bow and spear = hunters-bow spear
ranger | extra | And one more thing | 1 | Adventuring gear and rations = adventuring-gear dungeon-rations ; Adventuring gear and arrows = adventuring-gear bundle-of-arrows
thief | arms | What is up your sleeve? | 1 | Dagger and short sword = dagger short-sword ; Rapier = rapier
thief | far | And from afar? | 1 | 3 throwing daggers = throwing-dagger throwing-dagger throwing-dagger ; Ragged bow and arrows = ragged-bow bundle-of-arrows
thief | extra | And one more thing | 1 | Adventuring gear = adventuring-gear ; Healing potion = healing-potion
wizard | defense | What protects you? | 1 | Leather armor = leather-armor ; Bag of books and 3 healing potions = bag-of-books healing-potion healing-potion healing-potion
wizard | arms | How do you fight? | 1 | Dagger = dagger ; Staff = staff
wizard | extra | And one more thing | 1 | Healing potion = healing-potion ; 3 antitoxins = antitoxin antitoxin antitoxin`;

export const ALWAYS: Record<string, string[]> = { bard: ['dungeon-rations'], cleric: ['dungeon-rations', 'holy-symbol'], druid: ['token-of-the-land'], fighter: ['dungeon-rations'], paladin: ['dungeon-rations', 'scale-armor', 'mark-of-faith'], ranger: ['dungeon-rations', 'leather-armor', 'bundle-of-arrows'], thief: ['dungeon-rations', 'leather-armor'], wizard: ['dungeon-rations', 'spellbook'] };
const sets = START.trim().split('\n').map((line) => { const [cls, field, label, count, options] = line.split(' | ').map((part) => part.trim()); return { cls, field: `gear-${field}`, label, count: Number(count), list: options.split(' ; ').map((entry) => { const [name, items] = entry.split('=').map((part) => part.trim()); return { id: `${cls}-${slug(name)}`, name, items: (items || '').split(' ').filter(Boolean) }; }) }; });
export const SET_FIELDS: Choice[] = sets.map(({ cls, field, label, count, list }) => ({ cls, field, label, count, help: '', options: list.map(({ id }) => id) }));
export const SETS: RuleOption[] = sets.flatMap(({ cls, list }) => list.map(({ id, name, items }) => ({ id, name, summary: `For a ${ABOUT[cls].name} who is just starting out.`, source: 'dungeon-world', tags: [], facets: { class: ABOUT[cls].name }, data: { items: items.filter((item) => !item.startsWith('coins')), coins: Number(items.find((item) => item.startsWith('coins'))?.slice(6) ?? 0) } })));

export const NAMES: NameList[] = PEOPLE.map(([id, name]) => ({ id, label: name, for: [id], first: [...new Set(PLAIN.flatMap((entry) => entry.names[id] ?? []))] }));
