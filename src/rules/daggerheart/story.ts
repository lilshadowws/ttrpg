import type { Binding, Talent } from '../adventures';
import { GAME, traitRoll } from './rolls';

/** What our own adventures mean in this game. */

const TRAIT: Record<Talent, string> = {
  strength: 'strength',
  agility: 'agility',
  endure: 'strength',
  notice: 'instinct',
  search: 'finesse',
  lore: 'knowledge',
  magic: 'knowledge',
  nature: 'instinct',
  persuade: 'presence',
  read: 'instinct',
  bluff: 'presence',
  scare: 'presence',
  sneak: 'finesse',
  fingers: 'finesse',
  perform: 'presence',
};

const DIFFICULTY = { easy: 10, normal: 12, hard: 16 };

export const STORY: Binding = {
  gameId: GAME,
  level: 1,
  roll: (talent, hard, label) => ({
    name: TRAIT[talent].charAt(0).toUpperCase() + TRAIT[talent].slice(1),
    trait: TRAIT[talent],
    roll: traitRoll(label, [], { target: { label: 'Difficulty', value: DIFFICULTY[hard] }, ...(talent === 'endure' ? { rollType: 'reaction' } : {}) }),
  }),
  foes: { toad: 'giant-toad', rat: 'rat', wolf: 'wolf', mother: 'hippogriff', bones: 'skeleton', armor: 'living-armor', bandit: 'bandit', boss: 'orc' },
  crowd: 2,
  words: {
    coins: 'two handfuls of gold',
    group: '**One hero leads, the others help.** Everybody else makes a reaction roll first: 1 more for the leader for each success, 1 less for each failure. Then the leader makes the action roll with Strength, against 14.',
    scrape: 'marks a Stress',
    water: 'Put a die with the 6 on top next to the board. Each time the spotlight comes to you, turn it down by one. At 3 the water is so high that nobody can move farther than Very Close in the middle of the hall. At 0 it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'two of its Hit Points are marked from the beginning.',
    reward: 'the village collects a handful of gold for each hero, and Gesa finds two Minor Health Potions behind the flour. After two or three evenings like this one, everybody reaches level 2.',
  },
  lessons: {
    roll: '**Your first roll.** Say which trait it is and which number they have to reach: *Presence, 10.* The player rolls both twelve-sided dice and adds the trait. The same or more, and it works. Then look at which die is higher. If it is Hope, the hero gains a Hope. If it is Fear, you gain a Fear, also when the roll has worked, and something small goes wrong. Two equal dice are a critical success.',
    group: '**Hope and helping.** A player can spend a Hope to use one of the experiences on their sheet. They can also spend a Hope to help a friend, who then adds a d6 to the roll.',
    secret: '**Spend your Fear.** You have probably collected some by now. One Fear buys a small, bad surprise: a light goes out, a step breaks, something splashes in the dark. It makes the scene better, and players enjoy it more than you think.',
    fight: `**How a fight works.** There are no rounds. The players act in any order they like, until a roll fails or comes with Fear. Then the spotlight is yours: choose one creature, let it move and attack, and give the spotlight back. For one Fear you may let another one act as well. Make sure that everybody gets a turn.

To hit a creature, a player rolls against its Difficulty. The damage is compared with the two thresholds on its card and marks 1, 2 or 3 Hit Points. When your creature attacks, you roll a d20 against the Evasion of the hero. Heroes can mark an Armor Slot to make a hit one step weaker.`,
    rest: '**A night at the inn is a long rest.** Everybody chooses two things to do, and you gain some Fear. A short rest takes about an hour. The rest button shows the choices.',
    hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, ask for a reaction roll. It is made like every other roll, but it gives neither Hope nor Fear, and the spotlight stays where it is.',
    boss: '**One big foe against a whole group** should get the spotlight often. Spend your Fear here, this is what you have saved it for. And give everybody something to do besides hitting it.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna Kettleback', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { class: ['guardian'], subclass: ['stalwart'], ancestry: ['dwarf'], community: ['ridgeborne'] } },
    { id: 'pip', name: 'Pip Marrow', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { class: ['rogue'], subclass: ['nightwalker'], ancestry: ['halfling'], community: ['slyborne'] } },
    { id: 'josune', name: 'Josune Adair', pitch: 'Patches everybody up, and scolds them while doing it.', choices: { class: ['seraph'], subclass: ['divine-wielder'], ancestry: ['human'], community: ['orderborne'] } },
    { id: 'ithiel', name: 'Ithiel Quill', pitch: 'Knows a spell for that. Maybe not the right one, but a loud one.', choices: { class: ['wizard'], subclass: ['school-of-war'], ancestry: ['elf'], community: ['loreborne'] } },
  ],
};
