import type { Binding, Talent } from '../adventures';
import { d20Roll, skillName } from './core';

/** What our own adventures mean in this game. */

const SKILL: Record<Talent, string> = {
  strength: 'athletics',
  agility: 'acrobatics',
  endure: 'save-con',
  notice: 'perception',
  search: 'investigation',
  lore: 'history',
  magic: 'arcana',
  nature: 'nature',
  persuade: 'persuasion',
  read: 'insight',
  bluff: 'deception',
  scare: 'intimidation',
  sneak: 'stealth',
  fingers: 'sleight-of-hand',
  perform: 'performance',
};

const DC = { easy: 10, normal: 13, hard: 16 };

export function storyBinding(year: '2014' | '2024', gameId: string): Binding {
  const older = year === '2014';
  return {
    gameId,
    level: 1,
    roll(talent, hard, label) {
      const save = talent === 'endure';
      return {
        name: save ? 'Constitution save' : skillName(SKILL[talent]),
        trait: SKILL[talent],
        roll: d20Roll(gameId, save ? 'save' : 'check', label, [], { target: { label: 'DC', value: DC[hard] } }),
      };
    },
    foes: { toad: 'giant-toad', rat: 'giant-rat', wolf: 'wolf', mother: 'hippogriff', bandit: 'bandit', boss: older ? 'thug' : 'tough' },
    words: {
      coins: '10 gold pieces',
      group: 'Everybody rolls once, each with the skill that fits their idea. **If at least half of them make it, it works.**',
      armor: 'Animated Armor',
      scrape: 'takes 2 damage',
      water: 'At the end of every round it stands a hand higher. From the third round on it is hard to walk, and every step through the middle of the hall counts double. In the fifth round it reaches the altar. As soon as the toad is off the drain, it sinks again.',
      half: 'it begins with half of its Hit Points.',
      pay: '20 gold pieces for each hero and two Potions of Healing',
      grow: '**Everybody reaches the next level.**',
    },
    lessons: {
      roll: '**Your first roll.** Say which skill it is and which number they have to reach: *Persuasion, 10.* The player rolls a d20 and adds the number next to that skill on their sheet. The same or more, and it works. The buttons below do all of this for you. 10 is easy, 13 is normal, 16 is hard.',
      group: '**Which skill fits?** Athletics for muscles, Acrobatics for balance, Investigation for gears. If somebody has another idea, say yes and take the skill that comes closest. A spell that fits just works, without a roll.',
      secret: '**Who sees it first?** You don’t have to ask for a roll. Look for the number called Passive Perception on the sheets: whoever has 13 or more sees the loose step by themselves.',
      fight: `**How a fight works.** Put everybody on the board and begin. Everybody rolls Initiative, your creatures too, and the highest number goes first. On their turn a hero walks and does one thing: attack, cast a spell, help somebody. To hit, they roll a d20 plus the number of the attack against the Armor Class of the target.

At 0 Hit Points a hero is down, but not dead. From then on they roll death saving throws, and any healing brings them back. New heroes fall quickly, so let the toad go for somebody who can take it.

**If the toad swallows a hero,** it is warm and bright in there, and they can go on fighting from the inside. The acid on its page is too much for new heroes. Make it 2 damage each turn.`,
      rest: `**A night at the inn is a long rest.** Hit Points and spell slots are all back${older ? ', and half of the Hit Dice' : ''}. A short rest takes an hour, and heroes can roll Hit Dice to heal.`,
      hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, ask for a saving throw instead of a skill: Constitution against the cold, Dexterity against rocks. They roll a d20 and add the number of that saving throw.',
      boss: '**One big foe against a whole group** has a hard time, because it gets one turn and they get four. Let it move, use walls and height, and give everybody something to do besides hitting it. When the fight is decided, end it. Nobody has to count the last Hit Points.',
    },
    heroes: [
      { id: 'bruna', name: 'Bruna Kettleback', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { class: ['fighter'], species: ['dwarf'], ...(older ? { lineage: ['dwarf-hill-dwarf'] } : {}), background: ['soldier'], kit: ['fighter-a'], abilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 } } },
      { id: 'pip', name: 'Pip Marrow', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { class: ['rogue'], species: ['halfling'], ...(older ? { lineage: ['halfling-lightfoot'] } : {}), background: ['criminal'] } },
      { id: 'josune', name: 'Josune Adair', pitch: 'Patches everybody up, and scolds them while doing it.', choices: { class: ['cleric'], species: ['human'], background: ['acolyte'] } },
      { id: 'ithiel', name: 'Ithiel Quill', pitch: 'Knows a spell for that. Maybe not the right one, but a loud one.', choices: { class: ['wizard'], species: ['elf'], ...(older ? { lineage: ['elf-high-elf'] } : {}), background: ['sage'] } },
    ],
  };
}
