import type { Binding, Talent } from '../adventures';
import { type AbilityId, ABILITIES, GAME, saveRoll } from './rolls';

/** What our own adventures mean in this game. */

const ABILITY: Record<Talent, AbilityId> = {
  strength: 'str',
  agility: 'dex',
  endure: 'str',
  notice: 'wil',
  search: 'wil',
  lore: 'wil',
  magic: 'wil',
  nature: 'wil',
  persuade: 'wil',
  read: 'wil',
  bluff: 'wil',
  scare: 'wil',
  sneak: 'dex',
  fingers: 'dex',
  perform: 'wil',
};

export const STORY: Binding = {
  gameId: GAME,
  level: 1,
  roll(talent, _hard, label) {
    const ability = ABILITIES.find(({ id }) => id === ABILITY[talent])!;
    return { name: `${ability.short} save`, trait: ability.id, roll: saveRoll(label, ability.short) };
  },
  foes: { toad: 'well-toad', rat: 'cellar-rat', wolf: 'wolf', mother: 'cliff-griffon', bandit: 'bandit', boss: 'bandit-leader' },
  crowd: { wolf: 0.5, bandit: 0.5 },
  words: {
    coins: '15 gold',
    group: 'Everybody makes one save, each with the ability that fits their idea. **If at least half of them make it, it works.**',
    armor: 'Bone Construct',
    scrape: 'loses 1 HP',
    water: 'At the end of every round it stands a hand higher. From the third round on, nobody can move and act in the same turn in the middle of the hall. In the fifth round it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'take 3 of its HP away before it begins.',
    pay: '15 gold for each hero, and a scroll of Cure Wounds for all of them together',
    grow: 'There are no levels in this game. Ask everybody what their hero has learned, and write it down. Whoever has a scar rolls for what it changes.',
  },
  lessons: {
    roll: '**Your first save.** Somebody tries something risky, so say which ability it is: *Willpower.* The player rolls a d20, and it works when the die shows that ability **or less**. Low is good. A 1 always works, a 20 never does.\n\nDon’t ask for a save when the idea is simply good. Clever plans work in this game, and the dice are for the rest.',
    group: '**Good ideas need no dice.** If somebody has the right tool or the right trade, a carpenter at the gears for example, let it work without a save.',
    secret: '**Tell them what is there.** There is no roll for finding things. When somebody looks in the right place, they see it. When nobody does, let something small give it away.',
    fight: `**How a fight works.** Say what the foes are about to do. Everybody who wants to act before them makes a DEX save. Then the foes, then the rest.

**Nobody rolls to hit.** Roll the die of the weapon and take off the Armor of the target. The rest comes off its HP. When HP is gone, what is left goes to STR, and then the target makes a STR save. If it fails, it is out of the fight.

If several heroes hit the same target, they all roll and only the highest die counts. A clever attack rolls a d12, one from a bad position a d4. Fights are short and dangerous. Running away is always allowed: make a DEX save.`,
    rest: '**A few quiet minutes** and some water bring all HP back. **A night in a safe bed** takes away Fatigue. Lost STR needs a week and a healer.',
    hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, ask for a save: STR against the cold, DEX against rocks. Whoever fails takes d6 damage, or one Fatigue that fills a slot.',
    boss: '**A foe who thinks.** When their first one falls, and again when half of them are down, the foes make a WIL save or run. They use the WIL of their leader, which is 13. So a fight is often over before anybody is dead.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna Harkness', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { background: ['blacksmith'], package: ['knight'], abilities: { str: 14, dex: 9, wil: 10 }, hp: 5, age: 44 } },
    { id: 'pip', name: 'Pip Candlewick', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { background: ['burglar'], package: ['thief'], abilities: { str: 8, dex: 15, wil: 11 }, hp: 4, age: 23 } },
    { id: 'josune', name: 'Josune Abernathy', pitch: 'Protects everybody, and scolds them while doing it.', choices: { background: ['cleric'], package: ['cleric'], abilities: { str: 12, dex: 8, wil: 14 }, hp: 4, age: 51 } },
    { id: 'ithiel', name: 'Ithiel Glass', pitch: 'Has a spell for that. Maybe not the right one, but a loud one.', choices: { background: ['magician'], package: ['magic-user'], spellbooks: ['push-pull', 'visual-illusion'], abilities: { str: 8, dex: 11, wil: 15 }, hp: 3, age: 29 } },
  ],
};
