import type { Binding, Talent } from '../adventures';
import { type AbilityId, ABILITIES, abilityRoll, GAME } from './rolls';

/** What our own adventures mean in this game. */

const ABILITY: Record<Talent, AbilityId> = {
  strength: 'str', agility: 'dex', endure: 'con', notice: 'wis', search: 'int', lore: 'int', magic: 'int', nature: 'wis',
  persuade: 'cha', read: 'wis', bluff: 'cha', scare: 'cha', sneak: 'dex', fingers: 'dex', perform: 'cha',
};
/** An ability roll needs 17 at level 1, which is hard for a story. So the scene itself helps a little. */
const HELP = { easy: 8, normal: 5, hard: 2 };

export const STORY: Binding = {
  gameId: GAME,
  level: 1,
  roll(talent, hard, label) {
    const ability = ABILITIES.find(({ id }) => id === ABILITY[talent])!;
    return { name: `${ability.short} roll`, trait: ability.id, roll: abilityRoll(ability.id, HELP[hard], 1, label) };
  },
  foes: { toad: 'well-toad', rat: 'giant-rat', wolf: 'normal-wolf', mother: 'hippogriff', bandit: 'bandit', boss: 'bandit-captain' },
  crowd: { wolf: 0.5, bandit: 0.5 },
  words: {
    coins: '30 gold',
    group: 'Everybody makes one ability roll with the ability that fits their idea. **If at least half of them make it, it works.**',
    armor: 'Stone Living Statue',
    scrape: 'loses 1 hit point',
    water: 'At the end of every round it stands a hand higher. From the third round on, everybody moves at half speed in the middle of the hall. In the fifth round it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'take 4 of its hit points away before it begins.',
    pay: '50 gold for each hero, and a Potion of Healing for all of them together',
    grow: 'Give every hero 500 experience for the adventure. That is not a new level yet for most of them, but after two or three evenings it is. If you want it quicker, let everybody rise to level 2 now.',
  },
  lessons: {
    roll: '**Your first ability roll.** Somebody tries something risky, so say which ability it is: *Wisdom.* The player rolls a d20 and adds the bonus. At level 1 the number to reach is 17, which is hard, so the scene helps: add 5 for something ordinary, 8 for something easy, 2 for something hard. The buttons here already have that in them. The hero’s own bonus comes on top.\n\nDon’t ask for a roll when the idea is simply good. In this game a clever plan just works.',
    group: '**Good ideas need no dice.** If somebody has the right tool or the right plan, let it work without a roll. For a Thief, use the percent numbers on the sheet instead, when they are better.',
    secret: '**Looking for hidden things** is a d6: with a 1 the hero finds it. Elves need a 1 or a 2. Searching takes ten minutes. If somebody looks in exactly the right place, they find it without a roll.',
    fight: `**How a fight works.** Everybody rolls a d6 and adds DEX. You roll one d6 for the foes. High numbers go first, and in the next round you all roll again.

**A turn** is moving and then attacking. To hit, roll a d20 and add the bonus. If it reaches the Armor Class, roll the damage.

**Morale.** Roll 2d6 when the first foe falls, and again when half of them are down. If it is more than their morale, they run. Heroes at level 1 have few hit points, so this rule saves lives. At 0 hit points a hero is dead. For a first evening, be kinder: let a friend stop the bleeding with one round of help.`,
    rest: '**A night of sleep** gives back one hit point, and the casters prepare new spells. That is not much. For a first evening, let a warm bed and a good soup give back 1d6.',
    hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, ask for a save: Death Ray or Poison against cold and smoke, Dragon Breath against rocks. Whoever fails takes 1d4 damage.',
    boss: '**A foe who thinks.** As long as the captain stands, all of them use a morale of 9. When the captain falls or gives up, roll again with 7. Most fights end before everybody is dead.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna Harkness', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { level: 1, race: ['human'], class: ['fighter'], abilities: { str: 16, con: 14, dex: 13, wis: 11, cha: 10, int: 8 }, kit: ['sword-and-shield'] } },
    { id: 'pip', name: 'Pip Candlewick', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { level: 1, race: ['halfling'], class: ['thief'], abilities: { dex: 16, con: 14, int: 13, str: 11, cha: 10, wis: 8 }, kit: ['burglar'] } },
    { id: 'josune', name: 'Josune Abernathy', pitch: 'Protects everybody, and scolds them while doing it.', choices: { level: 1, race: ['dwarf'], class: ['cleric'], abilities: { wis: 16, con: 14, str: 13, dex: 11, int: 10, cha: 8 }, kit: ['mace-and-mail'] } },
    { id: 'ithiel', name: 'Ithiel Glass', pitch: 'Has a spell for that. Only one, so the moment has to be right.', choices: { level: 1, race: ['elf'], class: ['magic-user'], abilities: { int: 16, dex: 14, con: 13, wis: 11, cha: 10, str: 8 }, 'book-1': ['sleep'], 'prepared-1': ['sleep'], kit: ['scholar'] } },
  ],
};
