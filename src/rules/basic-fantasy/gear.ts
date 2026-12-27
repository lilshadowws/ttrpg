import type { RuleOption } from '../types';
import { slug } from '../shared/packs';
import items from './data/items.json';

/** Weapons, armor and gear with the prices of the rules, CC BY-SA 4.0. The words about each are our own. */

export interface WeaponData {
  cost: number;
  weight: number;
  dice: string;
  size: 'S' | 'M' | 'L';
  /** Both hands, whoever holds it. */
  two?: true;
  /** Damage in both hands, for a weapon that can be held either way. */
  dice2?: string;
  /** Short, medium and long range in feet. */
  range?: [number, number, number];
  /** Only for shooting, not for hitting. */
  shoots?: true;
}

const WEAPON = `
Hand Axe | 4 | 5 | 1d6 | S | | 10/20/30 | Chops, and flies a short way.
Battle Axe | 7 | 7 | 1d8 | M | | | One hand, one good swing.
Great Axe | 14 | 15 | 1d10 | L | two | | Heavy, and nobody argues with it.
Shortbow | 25 | 2 | 1d6 | M | two shoots | 50/100/150 | For short arms and narrow halls.
Longbow | 60 | 3 | 1d8 | L | two shoots | 70/140/210 | Taller than a Dwarf, and it reaches far.
Light Crossbow | 30 | 7 | 1d6 | M | two shoots | 60/120/180 | One shot in every two rounds. Loading takes time.
Heavy Crossbow | 50 | 14 | 1d8 | L | two shoots | 80/160/240 | One shot in every three rounds, and what a shot.
Dagger | 2 | 1 | 1d4 | S | | 10/20/30 | Everybody has one. Magic-Users have little else.
Silver Dagger | 25 | 1 | 1d4 | S | | 10/20/30 | For werewolves, and others who laugh at steel.
Shortsword | 6 | 3 | 1d6 | S | | | Quick, and small enough for a Halfling.
Longsword or Scimitar | 10 | 4 | 1d8 | M | | | The best friend of most Fighters.
Two-Handed Sword | 18 | 10 | 1d10 | L | two | | Needs room, and makes some.
Warhammer | 4 | 6 | 1d6 | S | | 10/20/30 | Blunt, so Clerics may use it. It can be thrown.
Mace | 6 | 10 | 1d8 | M | | | The classic of all Clerics.
Maul | 10 | 16 | 1d10 | L | two | | A hammer for people without neighbors.
Walking Staff | 0.2 | 1 | 1d4 | M | | | A club, a cudgel, or something to lean on.
Quarterstaff | 2 | 4 | 1d6 | L | two | | A long stick in two trained hands.
Pole Arm | 9 | 15 | 1d10 | L | two | | Reaches over the friend in front of you.
Sling | 1 | 0.1 | 1d4 | S | shoots | 30/60/90 | Costs nothing, weighs nothing, and still hurts.
Spear | 5 | 5 | 1d6 | M | 1d8 | 10/20/30 | Thrown, or held: double damage against somebody who charges into it.`;

const HOW = { S: 'Small', M: 'Medium', L: 'Large' } as const;
export const WEAPONS: RuleOption[] = WEAPON.trim().split('\n').map((line) => {
  const [name, cost, weight, dice, size, rest, range, summary] = line.split('|').map((part) => part.trim());
  const two = rest.includes('two');
  const shoots = rest.includes('shoots');
  const both = /\d+d\d+/.exec(rest)?.[0];
  const data: WeaponData = { cost: Number(cost), weight: Number(weight), dice, size: size as WeaponData['size'], ...(two ? { two } : {}), ...(shoots ? { shoots } : {}), ...(both ? { dice2: both } : {}), ...(range ? { range: range.split('/').map(Number) as [number, number, number] } : {}) };
  const lines = [
    `**${dice}** damage${both ? `, or **${both}** in both hands` : ''}. ${HOW[data.size]}, ${weight} lb.`,
    two ? 'Needs both hands, so no shield.' : '',
    data.range ? `Up to ${data.range[0]} ft you add 1 to the attack, up to ${data.range[1]} ft nothing, up to ${data.range[2]} ft you take off 2.` : '',
  ];
  return { id: slug(name), name, summary, text: `${summary}\n\n${lines.filter(Boolean).join(' ')}`, source: 'basic-fantasy', tags: ['weapon'], facets: { size: HOW[data.size], damage: dice, use: shoots ? 'Shooting' : data.range ? 'Hitting and throwing' : 'Hitting', cost: data.cost }, data: { ...data } };
});

const ARMORS: [name: string, cost: number, weight: number, ac: number, summary: string][] = [
  ['Leather Armor', 20, 15, 13, 'Light and quiet. The only armor a Thief may wear.'],
  ['Chain Mail', 60, 40, 15, 'Good protection for a fair price. You walk 20 ft in it.'],
  ['Plate Mail', 300, 50, 17, 'The best there is, if you can pay for it and carry it.'],
  ['Shield', 7, 5, 1, 'Adds 1, and takes one hand.'],
];
export const ARMOR: RuleOption[] = ARMORS.map(([name, cost, weight, ac, summary]) => ({
  id: slug(name), name, summary, text: `${summary}\n\n${ac === 1 ? 'Armor Class **+1**' : `Armor Class **${ac}**`}, ${weight} lb.`, source: 'basic-fantasy', tags: ['armor'], facets: { armor: ac === 1 ? '+1' : ac, cost }, data: { cost, weight, ac },
}));

const THINGS = `
Backpack | 4 | 0.1 | Holds 40 lb and keeps both hands free.
Belt Pouch | 1 | 0.1 | For coins, and for what you want to find quickly.
Bit and Bridle | 1.5 | 3 | So that the horse goes where you want.
Candles, 12 | 1 | 0.1 | Each burns about an hour and lights 5 ft around you.
Chalk | 2 | 0.1 | Marks the way back.
Cloak | 2 | 1 | Warm, dry, and it hides a lot.
Common Clothing | 4 | 1 | What people wear.
Glass Bottle | 1 | 0.1 | For whatever you find down there.
Grappling Hook | 2 | 4 | Tie it to a rope and throw it over the wall.
Holy Symbol | 25 | 0.1 | A Cleric needs it to turn the undead.
Holy Water | 10 | 0.1 | One vial. Thrown at undead: 1d8 damage.
Horseshoes | 1 | 10 | With the shoeing.
Ink | 8 | 0.5 | One jar.
Iron Spikes, 12 | 1 | 1 | Keep doors shut, or open.
Ladder, 10 ft | 1 | 20 | Simple, and always missing when you need it.
Lantern | 5 | 2 | Light for 30 ft, and 20 ft more of half-light. A flask of oil lasts 18 turns and a few more.
Bullseye Lantern | 14 | 3 | A beam that reaches far, and shows nothing else.
Hooded Lantern | 8 | 2 | Close the hood, and it is dark at once.
Manacles | 6 | 4 | For somebody who should not run away. Without a lock.
Scroll Case | 1 | 0.5 | Keeps maps and scrolls dry.
Small Mirror | 7 | 0.1 | Look around corners, and at things that turn you to stone.
Flask of Oil | 1 | 1 | For the lantern, or lit and thrown: 1d8 damage, and 1d8 more in the next round.
Padlock | 12 | 1 | With two keys.
Paper | 1 | 0 | One sheet, for maps and last wills.
Wooden Pole, 10 ft | 1 | 10 | Touch it with this first.
Quill and Knife | 1.1 | 0.1 | For writing.
Quiver | 1 | 1 | Holds twenty arrows or bolts.
Arrows, 20 | 2 | 2 | For a shortbow.
Long Arrows, 20 | 4 | 2 | For a longbow.
Light Bolts, 20 | 4 | 2 | For a light crossbow.
Heavy Bolts, 20 | 8 | 2 | For a heavy crossbow.
Silver Arrow | 2 | 0.1 | For a shortbow. Hurts lycanthropes.
Sling Bullets, 20 | 2 | 2 | A stone does it too, but only 1d3.
Dry Rations, one week | 10 | 14 | Nobody likes them. Everybody is glad to have them.
Hemp Rope, 50 ft | 1 | 5 | There is no such thing as too much rope.
Silk Rope, 50 ft | 10 | 2 | Lighter than hemp, and just as strong.
Large Sack | 1 | 0.1 | Holds 40 lb of treasure.
Small Sack | 0.5 | 0.1 | Holds 20 lb of treasure.
Pack Saddle | 5 | 15 | For the mule.
Riding Saddle | 10 | 35 | For you.
Saddlebags | 4 | 7 | Two of them, 10 lb each.
Spellbook | 25 | 1 | 128 empty pages.
Large Tent | 25 | 20 | For ten.
Small Tent | 5 | 10 | For one, or for two who like each other.
Thieves’ Tools | 25 | 1 | Without them no lock opens and no trap comes apart.
Tinderbox | 3 | 1 | Flint and steel. In the dark it takes a few tries.
Torches, 6 | 1 | 1 | Each burns 1d4+4 turns. 30 ft of light and 20 ft of half-light.
Whetstone | 1 | 1 | For a sharp edge, and for something to do on watch.
Whistle | 1 | 0 | Louder than shouting.
Waterskin | 1 | 2 | Or wineskin.
Winter Blanket | 1 | 3 | Stone floors are cold.
Riding Horse | 75 | 0 | For travelling.
Draft Horse | 120 | 0 | Pulls and carries.
War Horse | 200 | 0 | Does not run from a fight.
Pony | 40 | 0 | For Dwarves and Halflings.
War Pony | 80 | 0 | Small, and brave.`;

const KIND: [RegExp, string][] = [[/horse|pony|saddle|bridle/i, 'Animals'], [/lantern|torch|candle|oil|tinder/i, 'Light'], [/arrow|bolt|bullet|quiver/i, 'Ammunition'], [/holy|spellbook|thieves|ink|quill|paper|scroll/i, 'Trade']];
export const GEAR: RuleOption[] = THINGS.trim().split('\n').map((line) => {
  const [name, cost, weight, summary] = line.split('|').map((part) => part.trim());
  return { id: slug(name), name, summary, source: 'basic-fantasy', tags: ['gear'], facets: { kind: KIND.find(([test]) => test.test(name))?.[1] ?? 'For the road', cost: Number(cost) }, data: { cost: Number(cost), weight: Number(weight) } };
});

const kit = (id: string, name: string, summary: string, classes: string, races: string, list: string): RuleOption => ({
  id, name, summary, source: 'app', tags: [], facets: {}, data: { classes: classes.split(' '), ...(races ? { races: races.split(' ') } : {}), items: list.split(' ') },
});
const ROAD = 'backpack torches-6 tinderbox dry-rations-one-week waterskin';
export const KITS: RuleOption[] = [
  kit('sword-and-shield', 'Sword and Shield', 'Longsword, shield and chain mail. Stand in front.', 'fighter fighter-magic-user', 'human elf dwarf', `chain-mail shield longsword-or-scimitar dagger ${ROAD}`),
  kit('small-soldier', 'Shortsword and Sling', 'Shortsword, shield, leather armor and a sling. For Halflings who go first.', 'fighter', 'halfling', `leather-armor shield shortsword sling sling-bullets-20 dagger hemp-rope-50-ft ${ROAD}`),
  kit('archer', 'Archer', 'Shortbow, shortsword and leather armor. Stay out of reach.', 'fighter fighter-magic-user', '', `leather-armor shortbow quiver arrows-20 shortsword ${ROAD}`),
  kit('great-axe', 'Great Axe', 'Chain mail and an axe for two hands.', 'fighter', 'human elf', `chain-mail great-axe dagger ${ROAD}`),
  kit('hammer-and-prayer', 'Hammer and Prayer', 'Warhammer, shield, leather armor and a holy symbol.', 'cleric', '', `leather-armor shield warhammer holy-symbol sling sling-bullets-20 ${ROAD}`),
  kit('mace-and-mail', 'Mace and Mail', 'Mace, chain mail and a holy symbol.', 'cleric', 'human elf dwarf', `chain-mail mace holy-symbol ${ROAD}`),
  kit('scholar', 'Scholar', 'A walking staff, daggers, oil, ink and a lantern.', 'magic-user magic-user-thief', '', `walking-staff dagger dagger lantern flask-of-oil flask-of-oil flask-of-oil ink quill-and-knife paper ${ROAD}`),
  kit('burglar', 'Burglar', 'Shortsword, sling, leather armor and thieves’ tools.', 'thief magic-user-thief', '', `leather-armor shortsword dagger sling sling-bullets-20 thieves-tools hemp-rope-50-ft grappling-hook ${ROAD}`),
  kit('own', 'I shop for myself', 'Take your gold and buy what you like, one by one.', 'cleric fighter magic-user thief fighter-magic-user magic-user-thief', '', ''),
];

const sentence = (text: string) => /^.*?[.!?](?= [A-Z]|$)/.exec(text.replace(/[*_]/g, ''))?.[0] ?? text;
export const MAGIC: RuleOption[] = (items as { id: string; name: string; k: string; t: string[] }[]).map((item) => ({
  id: item.id, name: item.name, summary: sentence(item.t[0]), text: item.t.join('\n\n'), source: 'basic-fantasy', tags: ['magic'], facets: { kind: item.k },
}));
