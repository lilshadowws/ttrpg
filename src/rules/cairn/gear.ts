import type { RuleOption } from '../types';
import { slug } from '../shared/packs';

/** What a hero can carry. Adapted from Cairn, CC BY-SA 4.0. See README.md. */

/** Name | cost in gold (0 = not for sale) | slots (s = small, three of them share a slot) | what it does | more. */
const ARMOR = `
Shield | 10 | 1 | Held in one hand. | +1
Helmet | 10 | 1 | Keeps your head on. | +1
Gambeson | 15 | 1 | A thick, quilted jacket. Goes under other armor. | +1
Brigandine | 20 | 2 | Leather with small plates inside. | 1
Chainmail | 40 | 2 | Rings of iron. You will be heard. | 2
Plate | 60 | 2 | A suit of steel. As safe as it gets. | 3
Gauntlets | 0 | s | Steel gloves. | +1
Patchwork Doublet | 0 | 1 | Sewn from twelve other jackets. | +1
Pinecone Lattice | 0 | 1 | Scales of pinecone, tied with hair. | 1
Gilt Clothing | 0 | 1 | Thin, golden and stronger than it looks. | 1
Deceptive Robes | 0 | 1 | A robe with a coat of rings underneath. | +1
Hooded Jerkin | 0 | 1 | Dark leather with a deep hood. | 1
Padded Leathers | 0 | 1 | Made for long days in thorns. | 1`;

const WEAPONS = `
Dagger | 5 | 1 | Small enough for a boot. | d6
Cudgel | 5 | 1 | A stick with an opinion. | d6
Staff | 5 | 1 | Also good for leaning on. | d6
Sickle | 5 | 1 | For herbs, and for trouble. | d6
Spear | 10 | 1 | Keeps things at a distance. | d8
Sword | 10 | 1 | The usual answer. | d8
Mace | 10 | 1 | Good against bones. | d8
Axe | 10 | 1 | Opens doors, too. | d8
Flail | 10 | 1 | Goes around shields. | d8
Halberd | 20 | 2 | An axe on a very long pole. | d10
War Hammer | 20 | 2 | Slow, heavy and convincing. | d10
Battleaxe | 20 | 2 | Two hands, one swing. | d10
Long Sword | 20 | 2 | A blade for both hands. | d10
Sling | 5 | s | Stones are free. | d4 | far
Bow | 20 | 2 | Quiet, and it reaches far. | d6 | far
Crossbow | 30 | 2 | Slow to load, hits hard. | d8 | far
Shortsword | 0 | 1 | Light enough for a pair. | d6
Glaive | 0 | 2 | A blade on a pole. | d10
Scimitar | 0 | 1 | Curved and quick. | d8
Cleansing Blade | 0 | 1 | Blessed, and very clean. | d6
Prickly Root | 0 | 1 | It grew this way. | d6
Elegant Sword | 0 | 1 | Older than your village. | d8
Recurve Bow | 0 | 1 | Made of horn. No taller than your arm. | d8 | far
Scepter | 0 | 1 | A sign of peace, and quite heavy. | d6
Fizzled Staff | 0 | 2 | Something went wrong with it once. It still hums. | d8
Hatchet | 0 | 1 | For firewood. Mostly. | d6
Longbow | 0 | 2 | As tall as you are. | d8 | far`;

const EXPEDITION = `
Air Bladder | 5 | 1 | A few breaths of air under water.
Antitoxin | 10 | s | Helps against one poison.
Cart | 30 | 2 | Carries 4 slots more. You need both hands to pull it.
Chain (10 ft) | 10 | 1 | Holds what a rope can’t.
Dowsing Rod | 10 | 1 | Dips where water runs below.
Fire Oil | 10 | 1 | Burns on everything, even on water.
Grappling Hook | 25 | 1 | Throw it up, and hope.
Large Sack | 5 | s | For whatever you find.
Large Trap | 20 | 1 | Snaps shut on a leg.
Lockpicks | 25 | s | For doors that say no.
Manacles | 10 | 1 | Iron cuffs, with a key. Don’t lose it.
Pick | 10 | 1 | Goes through rock, slowly.
Pole (10 ft) | 5 | 1 | Touch it with this first.
Pulley | 10 | 1 | Lifts what you can’t.
Repellent | 10 | s | Keeps small creatures away.
Rope (25 ft) | 5 | 1 | Nobody ever regretted bringing it.
Spirit Ward | 10 | s | A charm that ghosts don’t like.
Spyglass | 40 | s | Shows far things near.
Tinderbox | 5 | s | Makes fire in the rain. Nearly always.
Wolfsbane | 10 | s | A flower. Ask a werewolf about it.`;

const TOOLS = `
Bellows | 10 | 1 | Blows air at a fire, or dust at a wall.
Bucket | 5 | 1 | Holds water, sand or frogs.
Caltrops | 10 | s | Little iron spikes for whoever follows you.
Chalk | 1 | s | So you know that you have been here before.
Chisel | 5 | s | Takes small pieces out of big stones.
Cook Pots | 10 | 1 | A hot meal, and a lot of noise.
Crowbar | 10 | 1 | Opens what is stuck.
Drill (Manual) | 10 | 1 | Makes a hole to look through.
Fishing Rod | 10 | 1 | Dinner, or a key on the other side of the bars.
Glue | 5 | s | Holds. Your fingers, too.
Grease | 10 | s | Makes doors quiet and floors slippery.
Hammer | 5 | 1 | For nails, and for getting attention.
Hourglass | 50 | s | Counts one hour. It is made of glass.
Metal File | 5 | s | Goes through a bar in one long night.
Nails | 5 | s | A bag of forty.
Net | 10 | 1 | Catches fish, birds and slow people.
Saw | 5 | 1 | For wood. It is not quiet.
Sealant | 5 | s | Closes holes in boats and barrels.
Shovel | 5 | 1 | Digs up what should have stayed there.
Tongs | 5 | 1 | Hold hot, sharp or disgusting things.`;

const TRINKETS = `
Bottle | 1 | s | Empty, with a cork.
Card Deck | 5 | s | One card is missing. You know which.
Dice Set | 5 | s | One of them always shows a 3.
Face Paint | 10 | s | Be somebody else for an evening.
Fake Jewels | 5 | s | Good enough for bad light.
Horn | 10 | 1 | Heard from one hill to the next.
Incense | 10 | s | Covers other smells.
Instrument | 10 | 1 | You choose which one.
Lens | 10 | s | Makes small things big, and sunlight hot.
Marbles | 5 | s | They roll downhill, and so do guards.
Mirror | 5 | s | Look around corners, or at a basilisk.
Perfume | 10 | s | Somebody will remember you.
Quill & Ink | 10 | s | Write it down before you forget it.
Salt Pack | 5 | s | For food, slugs and spirits.
Small Bell | 5 | s | Tells you when a door opens.
Soap | 1 | s | Rarer than magic.
Sponge | 5 | s | Drinks up a whole puddle.
Tar Pot | 10 | 1 | Black, sticky, and it burns.
Twine | 1 | s | Fifty feet of thin string.
Whistle | 5 | s | Loud, or only for dogs.`;

const OTHER = `
Rations | 10 | 1 | Food for three days.
Torch | 1 | 1 | Light for about an hour.
Bedroll | 5 | 1 | A good night on bad ground.
Book | 50 | 1 | About one thing you want to know more about.
Holy Water | 25 | s | Burns the unholy.
Horse | 75 | 0 | Carries 4 slots more, and you.
Ladder (10 ft) | 10 | 2 | Bulky, but it is never the wrong idea.
Lantern & Oil | 10 | 1 | Light that you can close.
Mule (slow) | 30 | 0 | Carries 6 slots more. It decides when.
Oilskin Bag | 5 | s | Keeps things dry.
Spike | 1 | s | Holds a door open, or shut.
Spiked Boots | 5 | 1 | For ice and steep slopes.
Tent (for 2) | 20 | 2 | Rain stays outside.
Wagon (slow) | 200 | 0 | Carries 8 slots more. It needs an animal and a road.`;

const SPECIAL = `
Holy Symbol | 0 | s | Works like the spell Ward, once a day.
Cloak of the Order | 0 | s | Some doors open when they see it. Some close.
Eyestone | 0 | s | Lay it in fresh water, and it works like the spell Sense.
Worn Map | 0 | s | Of a place that you have not found yet.
Trowel | 0 | s | For planting, or for tunnels.
Jar of Forest Ants | 0 | s | They are angry.
Poisonous Mushroom | 0 | s | Red, with white dots. A real classic.
Golden Flute | 0 | s | Animals stop and listen.
Tobacco Pouch & Pipe | 0 | s | For thinking.
Censer & Holy Water | 0 | 1 | Smoke and drops that evil things hate.
Jug of Honey Wine | 0 | 1 | Makes friends.
Folk Songbook | 0 | s | Every village knows at least one of them.
Heraldic Cape | 0 | s | Shows whom you serve, or served.
Fine Rope | 0 | s | Thin as a finger, and it holds a horse.
Ragged Clothing | 0 | s | Full of hidden pockets.
Thundering Horn | 0 | 1 | Birds fall silent for a mile.`;

export type GearKind = 'Armor' | 'Weapon' | 'Expedition' | 'Tool' | 'Trinket' | 'Supplies' | 'Special';
export interface GearData {
  cost: number;
  slots: number;
  small?: true;
  /** A number of its own, or a bonus that is added to whatever else is worn. */
  armor?: number;
  bonus?: number;
  sides?: number;
  far?: true;
  extra?: number;
}

/** Slots that something carries for you. */
const EXTRA: Record<string, number> = { cart: 4, horse: 4, 'mule-slow': 6, 'wagon-slow': 8 };

function read(kind: GearKind, block: string): RuleOption[] {
  return block
    .trim()
    .split('\n')
    .map((line) => {
      const [name, cost, slots, summary, value = '', far] = line.split('|').map((part) => part.trim());
      const id = slug(name);
      const data: GearData = {
        cost: Number(cost),
        slots: slots === 's' ? 0 : Number(slots),
        ...(slots === 's' ? { small: true as const } : {}),
        ...(kind === 'Armor' ? (value.startsWith('+') ? { bonus: Number(value) } : { armor: Number(value) }) : {}),
        ...(kind === 'Weapon' ? { sides: Number(value.slice(1)) } : {}),
        ...(far ? { far: true as const } : {}),
        ...(EXTRA[id] ? { extra: EXTRA[id] } : {}),
      };
      const facts = [
        data.armor ? `${data.armor} Armor` : '',
        data.bonus ? `+${data.bonus} Armor` : '',
        data.sides ? `d${data.sides} damage` : '',
        data.far ? 'shoots' : '',
        data.slots === 2 ? 'bulky, 2 slots' : data.small ? 'small' : data.slots ? '1 slot' : 'takes no slot',
        data.cost ? `${data.cost} gold` : 'not for sale',
      ].filter(Boolean);
      return {
        id,
        name,
        summary,
        text: `${summary}\n\n${facts.join(' · ')}`,
        source: 'cairn',
        tags: [kind.toLowerCase()],
        facets: { kind, cost: data.cost, slots: data.small ? 'Small' : String(data.slots), ...(data.sides ? { damage: `d${data.sides}` } : {}) },
        data: { ...data },
      };
    });
}

export const GEAR: RuleOption[] = [
  ...read('Armor', ARMOR),
  ...read('Weapon', WEAPONS),
  ...read('Expedition', EXPEDITION),
  ...read('Tool', TOOLS),
  ...read('Trinket', TRINKETS),
  ...read('Supplies', OTHER),
  ...read('Special', SPECIAL),
];

/** The names of a block in their order, for the d20 tables. */
const names = (block: string) => block.trim().split('\n').map((line) => line.split('|')[0].trim());
export const EXPEDITION_NAMES = names(EXPEDITION);
export const TOOL_NAMES = names(TOOLS);
export const TRINKET_NAMES = names(TRINKETS);

/* ----------------------------------------------------------------- packages */

const pack = (id: string, name: string, summary: string, items: string, playstyle: string, difficulty: 1 | 2 | 3, data: Record<string, unknown> = {}): RuleOption => ({
  id,
  name,
  summary,
  source: 'cairn',
  tags: [],
  facets: {},
  beginner: { difficulty, playstyle },
  data: { items: items.split(' ').filter(Boolean), ...data },
});

/** Optional sets of gear that come close to a class. */
export const PACKAGES: RuleOption[] = [
  pack('fighter', 'Fighter', 'A blade for every occasion, and a pipe for afterwards.', 'glaive scimitar shortsword shortsword tobacco-pouch-pipe dice-set', 'Hit things', 1),
  pack('knight', 'Knight', 'Chainmail, helmet and a sword that needs both hands.', 'long-sword chainmail helmet heraldic-cape manacles fine-rope', 'Stand in front', 1),
  pack('ranger', 'Ranger', 'A longbow, a trap and a loyal dog.', 'longbow hatchet padded-leathers large-trap thundering-horn', 'Shoot, track, and send the dog', 1, { hound: true }),
  pack('thief', 'Thief', 'Two daggers and everything you need for other people’s doors.', 'dagger dagger hooded-jerkin lockpicks caltrops grappling-hook metal-file', 'Sneak and open things', 1),
  pack('cleric', 'Cleric', 'A heavy hammer, heavier armor and a symbol that wards off magic.', 'war-hammer chainmail gauntlets cleansing-blade holy-symbol cloak-of-the-order', 'Protect the others', 1),
  pack('magic-user', 'Magic User', 'Two spellbooks, and no idea yet what is in them.', 'fizzled-staff dagger ragged-clothing', 'Surprise everybody, yourself included', 2, { books: 2, relics: ['leycap', 'leycap'] }),
  pack('elf', 'Elf', 'Beautiful, old and well armed, with one spell.', 'elegant-sword recurve-bow gilt-clothing golden-flute air-bladder', 'Sword, bow and a little magic', 2, { books: 1, bookChoice: ['charm', 'detect-magic'] }),
  pack('dwarf', 'Dwarf', 'Tools, poison and a jar of angry ants.', 'prickly-root pinecone-lattice trowel jar-of-forest-ants poisonous-mushroom drill-manual', 'Odd tools, clever plans', 2),
  pack('friar', 'Friar', 'Wine, songs and a cart. Armor under the robe.', 'scepter deceptive-robes censer-holy-water jug-of-honey-wine folk-songbook cart', 'Make friends, carry things', 2),
  pack('dowser', 'Dowser', 'Finds water, ways and other hidden things.', 'sickle patchwork-doublet dowsing-rod eyestone worn-map spyglass', 'Explore and find', 2),
  pack('own', 'One of each', 'Put your own gear together, one thing from each list. This is how the rules do it when you don’t want a set.', '', 'Surprise yourself', 3, { own: true }),
];

/* ------------------------------------------------------------------- relics */

const relic = (id: string, name: string, summary: string, text: string, uses: number, small = true): RuleOption => ({
  id,
  name,
  summary,
  text,
  source: 'cairn',
  tags: ['relic'],
  facets: { uses },
  data: { uses, slots: small ? 0 : 1, ...(small ? { small: true } : {}) },
});

export const RELICS: RuleOption[] = [
  relic('honeyclasp', 'Honeyclasp', 'A rusted ring that shrinks you to the size of a hand.', '**3 charges.** A rusted ring that shrinks the bearer to 6 inches tall.\n\n**Recharge:** place in a thimble-sized cup of royal jelly.', 3),
  relic('falconers-friend', 'Falconer’s Friend', 'A wand that looks like a bolt and holds the spell Haste.', '**1 charge.** A bolt-shaped wand carrying the *Haste* spell.\n\n**Recharge:** fire from a crossbow and recover.', 1),
  relic('staff-of-silence', 'Staff of Silence', 'Turns off all magic nearby for a while.', '**1 charge.** This blackened rod temporarily disables all magic within 50 ft.\n\n**Recharge:** bathe in the light of a full moon.', 1, false),
  relic('leycap', 'Leycap', 'A mushroom that takes away a Fatigue, and wants to be eaten again.', '**1 use.** Anyone ingesting this green-flecked mushroom loses a Fatigue, but is then required to make a WIL save to avoid its addictive properties. A fail leaves the PC deprived and unable to focus until they can eat another leycap, providing only a brief reprieve from the addiction.', 1),
];
