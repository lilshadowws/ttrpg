import type { RuleOption } from '../types';
import { option, rows } from './make';

export const KEYWORDS: Record<string, string> = {
  accurate: 'You have +1 to hit.',
  finesse: 'You may use Agility instead of Strength.',
  thrown: 'You can throw it up to Near.',
  'two-handed': 'Takes both hands, so there is none left for a shield.',
  defensive: 'You have +1 when you parry with it.',
};
const TITLES: Record<string, string> = { accurate: 'Accurate', finesse: 'Finesse', thrown: 'Thrown', 'two-handed': 'Two-handed', defensive: 'Defensive' };
export const REACH: Record<string, string> = { close: 'Close', near: 'Near', far: 'Far' };

export interface WeaponData {
  die: number;
  range: 'close' | 'near' | 'far';
  keywords: string[];
  slots: number;
  price: number;
  durability: number;
  type?: string;
}

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
const list = (cell: string) => cell.split(',').map((word) => word.trim()).filter(Boolean);
const priceOf = (price: number) => (price ? `${price} Zin` : 'Not for sale');

/** id | name | die | reach | keywords | slots | price | durability | summary | more | element. A price of 0 means treasure. */
const WEAPONS_TABLE = `
wooden-sword|Wooden sword|4|close|finesse,defensive|1|3|6|Everybody starts somewhere.||
short-sword|Short sword|6|close|finesse|1|10|9|Light, quick and easy to hide under a cloak.||
long-sword|Long sword|8|close|accurate|1|20|9|The one from the stories.||
great-sword|Great sword|12|close|two-handed|2|35|10|Taller than some of its owners.||
dagger|Dagger|4|close|finesse,thrown|1|5|8|Cuts bread, rope and the occasional purse.||
rapier|Rapier|6|close|finesse,accurate|1|22|7|For people with good manners and better aim.||
sickle|Sickle|6|close|finesse|1|8|7|Made for the harvest. Also good for thorns.||
hand-axe|Hand axe|6|close|thrown|1|8|9|Firewood first, trouble second.||
battle-axe|Battle axe|10|close|two-handed|2|25|9|Subtle as a falling tree.||
spear|Spear|8|close|thrown|2|12|7|Keeps things at a polite distance.||
halberd|Halberd|10|close|two-handed,defensive|2|30|8|An axe that wanted to be a spear.|It reaches foes who are two squares away.|
mace|Mace|8|close||1|14|10|Simple. Heavy. Convincing.||
war-hammer|War hammer|10|close|two-handed|2|24|11|Opens armour, walls and conversations.||
bell-hammer|Bell hammer|12|close|two-handed|2|36|11|Rings when it hits. The whole valley knows.||
staff|Walking staff|6|close|two-handed,defensive|1|4|7|Good for long roads and short arguments.||
whip|Whip|4|near|finesse|1|10|8|Cracks, wraps and swings.|You can swing across a gap with it when there is a beam or a branch.|
iron-claws|Iron claws|6|close|finesse|1|12|9|For climbing walls and winning fights.|You have advantage when you climb with them.|
frying-pan|Frying pan|4|close|defensive|1|3|10|Also makes breakfast.||
battle-lute|Battle lute|6|close|two-handed|1|16|6|Still in tune, more or less.|You can play songs on it.|
lantern-flail|Lantern flail|8|close||1|22|7|A lantern on a chain, and it is lit.||fire
fishing-rod|Fishing rod|2|near|accurate|1|6|6|Patience, with a hook at the end.|When you hit something small, you pull it to your feet.|
bug-net|Bug net|2|close|accurate|1|2|5|For fireflies, fairies and flying keys.|It catches tiny things alive.|
slingshot|Slingshot|4|near|accurate|1|4|7|Every pebble counts.|It fits in one hand.|
throwing-knives|Throwing knives|4|near|finesse|1|9|8|A belt with six of them.||
boomerang|Boomerang|4|near|accurate|1|14|7|Comes back when it feels like it, which is always.|It also brings back small things you could reach by hand.|
short-bow|Short bow|6|far|two-handed,accurate|1|15|7|Quick to draw.||
long-bow|Long bow|8|far|two-handed|2|25|7|The answer to problems on the other side of the river.||
crossbow|Crossbow|10|far|two-handed|2|32|8|Slow to load, hard to argue with.|Loading it takes your movement.|
moon-sickle|Moon sickle|8|close|finesse,accurate|1|0|10|Glows when creatures of the night are near.|Treasure.|light
sun-bow|Bow of the sun|8|far|two-handed,accurate|1|0|10|Its arrows are made of morning.|Treasure. It never runs out of arrows while the sun shines.|light
thunder-hammer|Hammer of the first storm|12|close|two-handed|2|0|11|The sky growls when you lift it.|Treasure. When the damage die shows 12, everyone Close to the target loses 3 Hearts too.|thunder
leaf-blade|Leaf blade|8|close|finesse|1|0|5|A sword that grew on a tree.|Treasure. If it breaks, plant the hilt. A new blade grows until morning.|earth
glass-sword|Glass sword|20|close||1|0|2|Beautiful, terrible and not for long.|Treasure. After every hit, roll to see if it breaks.|
frost-spear|Spear of the long winter|10|close|thrown|2|0|9|Never warm, not even in the forge.|Treasure. Water that it touches turns into ice.|ice
twilight-sword|A sword from the edge of night|12|close|accurate,finesse|1|0|12|Half of it is always in shadow.|Treasure for the end of a long story. Its edge hurts everything, whatever it is made of.|twilight
`;

export const WEAPONS: RuleOption[] = rows(WEAPONS_TABLE).map(([id, name, die, range, keywords, slots, price, durability, summary, more, type]) => {
  const words = list(keywords);
  const data: WeaponData = { die: Number(die), range: range as WeaponData['range'], keywords: words, slots: Number(slots), price: Number(price), durability: Number(durability), ...(type ? { type } : {}) };
  return option(id, name, summary, {
    text: [
      `**Damage:** 1d${die}${type ? ` ${type}` : ''}. **Reach:** ${REACH[range]}. **Slots:** ${slots}. **Durability:** ${durability}. **Price:** ${priceOf(data.price)}.`,
      ...words.map((word) => `**${TITLES[word]}:** ${KEYWORDS[word]}`),
      more,
    ].filter(Boolean).join('\n\n'),
    tags: data.price ? [] : ['treasure'],
    facets: { damage: `d${die}`, range: REACH[range], keywords: words.map((word) => TITLES[word]), price: data.price, treasure: !data.price },
    data: { ...data },
  });
});

export interface ArmourData {
  armour: number;
  weight: 'none' | 'light' | 'medium' | 'heavy';
  slots: number;
  price: number;
}

const WEIGHTS: Record<string, string> = {
  none: 'It protects you from the rain.',
  light: 'You can move and sneak as usual.',
  medium: 'It rattles: tests to sneak have disadvantage.',
  heavy: 'It is loud and stiff: tests to sneak and to dodge have disadvantage.',
};

const ARMOUR_TABLE = `
clothes|Everyday clothes|0|none|0|2|Comfortable, with good pockets.
padded-coat|Padded coat|1|light|1|12|Warm, quiet and patched in three colours.
leather-vest|Leather vest|1|light|1|15|Smells like adventure. And like cow.
chain-shirt|Chain shirt|2|medium|2|40|A thousand little rings and one very patient smith.
scale-coat|Scale coat|2|medium|2|45|The scales come from something that lost.
plate|Suit of plate|3|heavy|3|90|You are a very small castle.
bark-mail|Bark mail|2|light|1|0|Treasure. Grown, not made. It smells of rain.
star-cloak|Cloak of the evening star|1|light|1|0|Treasure. At night it looks like a piece of the sky.
`;

export const ARMOUR: RuleOption[] = rows(ARMOUR_TABLE).map(([id, name, armour, weight, slots, price, summary]) =>
  option(id, name, summary, {
    text: `**Armour:** ${armour}. Take this much off every hit.\n\n${WEIGHTS[weight]}\n\n**Slots:** ${slots}. **Price:** ${priceOf(Number(price))}.`,
    tags: Number(price) ? [] : ['treasure'],
    facets: { armour: Number(armour), weight: cap(weight), price: Number(price), treasure: !Number(price) },
    data: { armour: Number(armour), weight: weight as ArmourData['weight'], slots: Number(slots), price: Number(price) } satisfies ArmourData,
  }),
);

const SHIELDS_TABLE = `
pot-lid|Pot lid|1|1|2|Your grandmother would be proud. Or furious.|
round-shield|Round shield|1|1|12|Wood, iron and a painted animal of your choice.|
tower-shield|Tower shield|2|2|30|A door that you carry with you.|Tests to sneak have disadvantage while you carry it.
mirror-shield|Mirror shield|1|1|0|Treasure. You look good in it, and rays of light bounce off.|When you parry a spell or a ray, it flies back to whoever sent it.
`;

export const SHIELDS: RuleOption[] = rows(SHIELDS_TABLE).map(([id, name, parry, slots, price, summary, more]) =>
  option(id, name, summary, {
    text: [`You have +${parry} when you parry, and one hand less for other things.`, more, `**Slots:** ${slots}. **Price:** ${priceOf(Number(price))}.`].filter(Boolean).join('\n\n'),
    tags: Number(price) ? [] : ['treasure'],
    facets: { price: Number(price), treasure: !Number(price) },
    data: { parry: Number(parry), slots: Number(slots), price: Number(price), loud: id === 'tower-shield' },
  }),
);

/** id | name | kind | slots | price | summary | text */
const ITEMS_TABLE = `
glider|Glider|Travel|2|40|Two poles, a big piece of cloth and a lot of trust.|Jump from something high and glide. Every long stretch costs 1 Stamina. Below 1 you come down where you are.
hook|Hook on a rope|Travel|1|35|Shoot it, hold on, fly.|It shoots up to Far. If it catches something solid, you fly there. If it catches something loose, that comes to you.
board|Riding board|Travel|1|30|Down dunes, slopes and waves.|You slide down sand, snow and water faster than anyone can run. An Agility test keeps you on it when it gets rough.
rope|Rope|Travel|1|3|Twenty steps long. You always need five more.|Tests to climb with it have advantage.
lantern|Lantern|Travel|1|8|Light for a whole night.|It lights up everything that is Near. Some foes don’t like that at all.
torches|Three torches|Travel|1|2|They burn, they glow, they drip.|Each one burns for an hour. A burning torch does 1d4 fire damage.
tent|Tent|Travel|2|15|Room for three who like each other.|It counts as shelter for a camp.
blanket|Warm blanket|Travel|1|4|Scratchy and wonderful.|You sleep well outside, unless it is freezing.
snow-shoes|Snow shoes|Travel|1|10|Like tennis rackets, but useful.|Deep snow doesn’t slow you down.
flippers|Flippers|Travel|1|14|Walk like a duck, swim like a fish.|You swim as fast as you walk.
winter-cloak|Winter cloak|Travel|1|16|Lined with the softest goat.|Cold weather does not bother you.
sun-hat|Wide sun hat|Travel|1|10|A small roof for your head.|Hot weather does not bother you, and nobody recognises you from above.
cook-pot|Cooking pot|Camp|1|6|Everything tastes better out of it.|Lets you cook a meal in a camp with up to three ingredients.
fishing-line|Line and hooks|Camp|1|3|A quiet hour by the water.|A Will test at the water brings a fish home.
healers-bag|Healer’s bag|Camp|1|18|Bandages, needles and calming words.|During a short rest one person gets 1d6 more Hearts back.
repair-kit|Repair kit|Camp|1|14|Glue, wire, leather and hope.|During a rest you raise the durability of one thing by 2, never above what it had when it was new.
lockpicks|Lockpicks|Tools|1|12|For when you lost your own key.|You can open locks with an Agility test.
crowbar|Crowbar|Tools|1|7|The other kind of key.|Tests to break something open have advantage. It is not quiet.
spyglass|Spyglass|Tools|1|20|Brings the far side near.|You see things that are Too Far as if they were Near.
magnet-glove|Magnet glove|Tools|1|45|Click.|It pulls iron things that are Near into your hand, or pulls you to iron things that don’t move.
small-mirror|Small mirror|Tools|1|5|For corners, signals and hair.|Look around corners, or send light where it is dark.
chalk|Coloured chalk|Tools|1|1|Mark the way, or draw a door.|Nobody in your group gets lost in a place where you leave marks.
bell|Little bell|Tools|1|2|Ting.|Hang it on a string, and nobody walks through there without a sound.
whistle|Bird whistle|Tools|1|3|Answers come back, now and then.|It sounds like any bird you have heard before.
notebook|Notebook and pencil|Tools|1|4|For maps, monsters and jokes.|When you have drawn a kind of foe, your next test against it has advantage.
flute|Flute|Music|1|9|Fits in a pocket. Reaches a whole valley.|You can play songs on it.
drum|Drum|Music|1|9|You feel it in your belly.|You can play songs on it.
harp|Small harp|Music|1|18|Even bad days sound nice on it.|You can play songs on it.
old-book|Old book|Magic|1|12|Half of it is recipes. The other half is not.|You have advantage on one test about old things between two rests.
holy-lantern|Lantern of the first morning|Magic|1|25|The flame leans towards people who need help.|It shows you where somebody is in trouble, as long as it is not Too Far.
`;

export const ITEMS: RuleOption[] = rows(ITEMS_TABLE).map(([id, name, kind, slots, price, summary, text]) =>
  option(id, name, summary, {
    text: `${text}\n\n**Slots:** ${slots}. **Price:** ${price} Zin.`,
    facets: { kind, price: Number(price) },
    data: { slots: Number(slots), price: Number(price) },
  }),
);

/** id | name | price | summary | text | dice | heal */
const CONSUMABLES_TABLE = `
berry-jam|Jar of berry jam|4|Red, sweet and good for you.|You get 1d6 Hearts back.|1d6|heal
red-tonic|Red tonic|12|Tastes like summer.|You get 1d12 Hearts back.|1d12|heal
green-tonic|Green tonic|12|Tastes like grass. Works like a holiday.|You get 2 Stamina back.||
blue-tonic|Blue tonic|14|Cold, clear and a little bit fizzy.|One bad status ends.||
gold-tonic|Golden tonic|40|One sip and the world is in order.|You get all Hearts and all Stamina back.||
honey-cake|Honey cake|5|Sticky fingers, light feet.|You get 1 Stamina back.||
smelling-salts|Smelling salts|8|Nobody sleeps through this.|Somebody who was knocked out wakes with 1 Heart.||
firecracker|Firecracker|6|Light it, throw it, cover your ears.|Throw it up to Near. Everyone Close to it loses Hearts.|1d6|
bomb|Round bomb|15|You know what it does.|Throw it up to Near. Everyone Close to it loses Hearts, and cracked walls fall down.|2d6|
smoke-egg|Smoke egg|8|Crack it and be gone.|Everyone Close to it can’t be seen until the next round.||
frost-flask|Frost flask|10|Do not drink.|Throw it up to Near. Whoever it hits is Frozen.||
oil-flask|Flask of oil|4|Slippery, and it loves fire.|A puddle as big as a room. Whoever runs through it falls over. A spark sets it on fire.||
star-dust|Pinch of star dust|18|Sparkles even in the dark.|Everything invisible that is Near glitters for an hour.||
bait|Smelly bait|3|Some creatures call this dinner.|A hungry animal follows the smell instead of you.||
`;

export const CONSUMABLES: RuleOption[] = rows(CONSUMABLES_TABLE).map(([id, name, price, summary, text, dice, heal]) =>
  option(id, name, summary, {
    text: `${text}\n\nThree of them fit into one slot. **Price:** ${price} Zin.`,
    facets: { price: Number(price) },
    data: { price: Number(price), ...(dice ? { dice, heal: heal === 'heal' } : {}) },
  }),
);

/** What it does when you cook it in a camp. Found in the region behind the name. */
const INGREDIENTS_TABLE = `
sun-pepper|Sun pepper|Fire|So hot that it glows.|Cold weather does not bother you until your next rest.
frost-mint|Frost mint|Ice|Breathe out and it snows.|Hot weather does not bother you until your next rest.
honeycomb|Wild honeycomb|Meadow|The bees want it back.|You have 1 more Stamina until you use it.
brave-radish|Brave radish|Meadow|It fights back a little.|Your next Will test has advantage.
owl-mushroom|Owl mushroom|Forest|It turns its hat to look at you.|You see in the dark until your next rest.
quick-beans|Quick beans|Forest|Hold the lid down.|Your next dodge has advantage.
river-trout|River trout|Sea|Fresh, shiny and offended.|You have 4 more Hearts until you lose them.
mountain-egg|Mountain egg|Sky|Big enough for four.|You have 6 more Hearts until you lose them.
cloud-cheese|Cloud cheese|Sky|You have to tie it down.|The next time you fall, you float.
thunder-onion|Thunder onion|Swamp|Makes you cry sparks.|Your next hit does 1d6 more thunder damage.
moon-apple|Moon apple|Night|Only ripe for one hour.|Your next test to hide or sneak has advantage.
cactus-pear|Cactus pear|Desert|Worth every sting.|You need no water until your next rest, and one bad status ends.
old-boot|Old boot|Everywhere|It was in the river. It was free.|You get 1 Heart and a story that you can tell for years.
`;

export const INGREDIENTS: RuleOption[] = rows(INGREDIENTS_TABLE).map(([id, name, region, summary, text]) =>
  option(id, name, summary, { text: `**In a meal:** ${text}`, facets: { region }, data: { region } }),
);

/** Ready-made equipment, two sets for each Way. */
export interface KitData {
  way: string;
  weapons: string[];
  armour: string;
  shield?: string;
  items: string[];
  extras: string[];
}

const kit = (way: string, id: string, name: string, summary: string, data: Omit<KitData, 'way'>): RuleOption => option(id, name, summary, { parent: way, facets: { way }, data: { way, ...data } });

export const KITS: RuleOption[] = [
  kit('blade', 'blade-knight', 'Sword and shield', 'Long sword, round shield, chain shirt.', { weapons: ['long-sword'], armour: 'chain-shirt', shield: 'round-shield', items: ['lantern', 'rope'], extras: ['berry-jam'] }),
  kit('blade', 'blade-dancer', 'Light on your feet', 'Rapier, throwing knives, leather vest.', { weapons: ['rapier', 'throwing-knives'], armour: 'leather-vest', items: ['hook'], extras: ['honey-cake'] }),
  kit('light', 'light-warden', 'Warden of the road', 'Mace, round shield for hard days, padded coat for the rest.', { weapons: ['mace'], armour: 'padded-coat', shield: 'round-shield', items: ['holy-lantern', 'healers-bag'], extras: ['red-tonic'] }),
  kit('light', 'light-pilgrim', 'Pilgrim', 'Walking staff, no armour, and blessings at any time.', { weapons: ['staff'], armour: 'clothes', items: ['holy-lantern', 'healers-bag', 'cook-pot'], extras: ['red-tonic', 'berry-jam'] }),
  kit('magic', 'magic-scholar', 'Scholar', 'Walking staff, an old book and warm socks.', { weapons: ['staff'], armour: 'clothes', items: ['old-book', 'lantern', 'notebook'], extras: ['star-dust'] }),
  kit('magic', 'magic-wanderer', 'Wandering mage', 'Dagger, glider and too many pockets.', { weapons: ['dagger', 'slingshot'], armour: 'clothes', items: ['glider', 'old-book'], extras: ['green-tonic'] }),
  kit('shadow', 'shadow-thief', 'Roofs and windows', 'Two blades, lockpicks and a hook.', { weapons: ['short-sword', 'dagger'], armour: 'leather-vest', items: ['lockpicks', 'hook'], extras: ['smoke-egg'] }),
  kit('shadow', 'shadow-scout', 'Scout', 'Short bow, dagger and a spyglass.', { weapons: ['short-bow', 'dagger'], armour: 'padded-coat', items: ['spyglass', 'whistle'], extras: ['smoke-egg'] }),
  kit('song', 'song-minstrel', 'Minstrel', 'Flute, rapier and a good hat.', { weapons: ['rapier'], armour: 'clothes', items: ['flute', 'sun-hat', 'glider'], extras: ['honey-cake'] }),
  kit('song', 'song-drummer', 'Loud and proud', 'Drum, battle lute and somebody to carry them.', { weapons: ['battle-lute'], armour: 'clothes', items: ['drum', 'cook-pot', 'board'], extras: ['berry-jam', 'firecracker'] }),
  kit('wild', 'wild-hunter', 'Hunter', 'Long bow, hand axe and a tent.', { weapons: ['long-bow', 'hand-axe'], armour: 'leather-vest', items: ['tent', 'cook-pot'], extras: ['bait'] }),
  kit('wild', 'wild-wanderer', 'Wanderer', 'Spear, boomerang and a warm blanket.', { weapons: ['spear', 'boomerang'], armour: 'padded-coat', items: ['blanket', 'fishing-line', 'board'], extras: ['berry-jam'] }),
  kit('hammer', 'hammer-smith', 'Smith', 'War hammer, chain shirt and a repair kit.', { weapons: ['war-hammer'], armour: 'chain-shirt', items: ['repair-kit', 'crowbar'], extras: ['oil-flask'] }),
  kit('hammer', 'hammer-builder', 'Builder', 'Mace, magnet glove and three round bombs.', { weapons: ['mace'], armour: 'padded-coat', items: ['magnet-glove', 'repair-kit', 'rope'], extras: ['bomb', 'bomb', 'bomb'] }),
  kit('shield', 'shield-wall', 'Wall', 'Mace, tower shield, chain shirt.', { weapons: ['mace'], armour: 'chain-shirt', shield: 'tower-shield', items: ['lantern'], extras: ['red-tonic'] }),
  kit('shield', 'shield-guard', 'Travelling guard', 'Spear, round shield, leather vest.', { weapons: ['spear'], armour: 'leather-vest', shield: 'round-shield', items: ['rope', 'board'], extras: ['berry-jam', 'berry-jam'] }),
  kit('beast', 'beast-loner', 'Loner', 'Iron claws, a blanket and a map of the woods.', { weapons: ['iron-claws'], armour: 'clothes', items: ['blanket', 'notebook', 'rope'], extras: ['bait', 'red-tonic'] }),
  kit('beast', 'beast-pack', 'Pack animal', 'You carry everything for everyone.', { weapons: ['iron-claws'], armour: 'clothes', items: ['tent', 'cook-pot', 'lantern', 'healers-bag'], extras: ['berry-jam', 'berry-jam'] }),
];
export const OWN_KIT = option('own', 'Choose it yourself', 'Pick every weapon, tool and tonic on your own.', { facets: { way: 'any' } });
