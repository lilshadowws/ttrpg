import type { RuleOption } from '../types';
import { slug } from '../shared/packs';

/** Gear with the tags and prices of Dungeon World, CC BY 3.0. The words about each are our own. */

export interface GearData {
  coins: number;
  weight: number;
  uses?: number;
  /** Where it reaches: hand, close, reach, near, far. A weapon has at least one. */
  ranges?: string[];
  damage?: number;
  piercing?: number;
  precise?: true;
  thrown?: true;
  ammo?: number;
  armor?: number;
  bonus?: number;
  clumsy?: true;
}

const LIST = `
Weapon | Ragged Bow | 15 | 2 | near, needs ammo | It has seen better days, and so has its owner.
Weapon | Fine Bow | 60 | 2 | near, far, needs ammo | Reaches as far as you can shout.
Weapon | Hunter’s Bow | 100 | 1 | near, far, needs ammo | Light, quiet and very good.
Weapon | Crossbow | 35 | 3 | near, +1 damage, reload, needs ammo | One hard shot, then a moment of winding.
Weapon | Club | 1 | 2 | close | A branch with a purpose.
Weapon | Shillelagh | 1 | 2 | close | A Druid’s club.
Weapon | Staff | 1 | 1 | close, two-handed | For walking, pointing and hitting.
Weapon | Dagger | 2 | 1 | hand | Small, and always near.
Weapon | Throwing Dagger | 1 | 0 | thrown, near | Bring more than one.
Weapon | Short Sword | 8 | 1 | close | Quick and plain.
Weapon | Axe | 8 | 1 | close | Also opens doors.
Weapon | Warhammer | 8 | 1 | close | For skulls and shields.
Weapon | Mace | 8 | 1 | close | Heavy at the right end.
Weapon | Spear | 5 | 1 | reach, thrown, near | Keeps them away, or flies after them.
Weapon | Long Sword | 15 | 2 | close, +1 damage | A knight’s blade.
Weapon | Battle Axe | 15 | 2 | close, +1 damage | More axe.
Weapon | Flail | 15 | 2 | close, +1 damage | Goes around shields.
Weapon | Halberd | 9 | 2 | reach, +1 damage, two-handed | An axe on a long stick.
Weapon | Rapier | 25 | 1 | close, precise | Uses DEX instead of STR.
Weapon | Dueling Rapier | 50 | 2 | close, 1 piercing, precise | Uses DEX, and finds the gaps in the armor.
Ammunition | Bundle of Arrows | 1 | 1 | 3 ammo | For bows and crossbows alike.
Ammunition | Elven Arrows | 20 | 1 | 4 ammo | They sing a little when they fly.
Armor | Leather Armor | 10 | 1 | 1 armor | Light and quiet.
Armor | Chainmail | 10 | 1 | 1 armor | Rings that clink when you sneak.
Armor | Hide Armor | 10 | 1 | 1 armor | It smells of the beast it was.
Armor | Scale Armor | 50 | 3 | 2 armor, clumsy | Good protection, −1 to moving around.
Armor | Plate | 350 | 4 | 3 armor, clumsy | The best there is. −1 to moving around.
Armor | Shield | 15 | 2 | +1 armor | Adds to any armor.
Armor | Wooden Shield | 15 | 1 | +1 armor | Adds to any armor. No metal, for Druids.
Useful | Adventuring Gear | 20 | 1 | 5 uses | Rope, chalk, spikes, poles: if you need something ordinary, you have it. Mark a use.
Useful | Bandages | 5 | 0 | 3 uses, slow | A few quiet minutes, and somebody gets back 4 hit points.
Useful | Poultices and Herbs | 10 | 1 | 2 uses, slow | Careful treatment gives back 7 hit points.
Useful | Healing Potion | 50 | 0 | 1 use | Drink all of it: 10 hit points back, or one debility gone.
Useful | Antitoxin | 10 | 0 | 1 use | Cures one poison.
Useful | Bag of Books | 10 | 2 | 5 uses | The right book for +1 when you spout lore.
Useful | Halfling Pipeleaf | 5 | 0 | 6 uses | Share it, mark two uses, and take +1 to parley with them.
Useful | Keg of Dwarven Stout | 10 | 4 | 1 use | Open it for everybody and take +1 to carouse.
Food | Dungeon Rations | 3 | 1 | 5 uses | Not good. Not bad either.
Food | Personal Feast | 10 | 1 | 1 use | For showing off in front of people with dungeon rations.
Food | Dwarven Hardtack | 3 | 1 | 7 uses | Only Dwarves can eat it. They say it tastes like home.
Food | Elven Bread | 10 | 1 | 7 uses | Only true friends of the Elves ever get some.
Poison | Oil of Tagit | 15 | 0 | dangerous, applied, 3 uses | The target falls into a light sleep.
Poison | Bloodweed | 12 | 0 | dangerous, touch, 3 uses | The target does 1d4 less damage until it is cured.
Poison | Goldenroot | 20 | 0 | dangerous, applied, 3 uses | The target trusts the next creature it sees, until it learns better.
Poison | Serpent’s Tears | 10 | 0 | dangerous, touch, 3 uses | Whoever hurts the target rolls damage twice and takes the better one.
Special | Spellbook | 0 | 1 | | Everything you know, in your own terrible handwriting.
Special | Holy Symbol | 0 | 0 | | The sign of your god. Say what it looks like.
Special | Mark of Faith | 0 | 0 | | It shows whom you serve. Say what it looks like.
Special | Token of the Land | 0 | 0 | | A stone, a feather, a tooth: a piece of where you come from.
Animal | Horse | 75 | 0 | load 10 | Carries you, or what you found.
Animal | Warhorse | 400 | 0 | load 12 | Doesn’t run from a fight.
Animal | Cart and Donkey | 50 | 0 | load 20 | Sworn to carry your burdens.`;

export const GEAR: RuleOption[] = LIST.trim().split('\n').map((line) => {
  const [kind, name, coins, weight, tags, summary] = line.split('|').map((part) => part.trim());
  const number = (pattern: RegExp) => { const found = pattern.exec(tags)?.[1]; return found ? Number(found) : undefined; };
  const ranges = tags.split(', ').filter((tag) => ['hand', 'close', 'reach', 'near', 'far'].includes(tag));
  const data = {
    coins: Number(coins), weight: Number(weight), uses: number(/(\d+) uses?/), damage: number(/\+(\d+) damage/), piercing: number(/(\d+) piercing/), ammo: number(/(\d+) ammo/), armor: number(/(?<!\+)\b(\d+) armor/), bonus: number(/\+(\d+) armor/),
    ...(ranges.length ? { ranges } : {}), ...(/precise/.test(tags) ? { precise: true } : {}), ...(/thrown/.test(tags) ? { thrown: true } : {}), ...(/clumsy/.test(tags) ? { clumsy: true } : {}),
  };
  return {
    id: slug(name), name, summary, text: `${summary}${tags ? `\n\n*${tags}*` : ''}\n\n${coins === '0' ? 'Not for sale' : `${coins} coins`}, weight ${weight}`, source: 'dungeon-world', tags: tags ? tags.split(', ') : [],
    facets: { kind, coins: Number(coins), ...(ranges.length ? { range: ranges } : {}) }, data: Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)),
  };
});
