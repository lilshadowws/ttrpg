import type { Binding } from '../adventures';
import { group, spec } from '../shared/roll';

/** What our own adventures mean with rules of your own: one roll against a number, and the rest is up to you. */

const TARGET = { easy: 8, normal: 12, hard: 16 };

export const storyBinding = (gameId: string): Binding => ({
  gameId,
  level: 1,
  roll: (_talent, hard, label) => ({ roll: spec({ label, gameId, rollType: 'core', dice: [group(1, 20)], target: { label: 'Target', value: TARGET[hard] } }) }),
  foes: { toad: 'giant-toad', rat: 'rat', wolf: 'wolf', mother: 'hippogriff', bones: 'skeleton', armor: 'living-armor', bandit: 'bandit', boss: 'orc' },
  words: {
    coins: 'about as much as a good dinner for everybody',
    group: 'Everybody rolls once, each with the number that fits their idea. **If at least half of them make it, the wheel turns.**',
    scrape: 'loses 1 Hit Point',
    water: 'At the end of every round it stands a hand higher. From the third round on, everybody is half as fast in the middle of the hall. In the fifth round it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'it begins with half of its Hit Points.',
    reward: 'the village collects some money for each hero, and Gesa finds two bottles behind the flour that heal whoever drinks them. If your game has levels, this is a good evening for a new one.',
  },
  lessons: {
    roll: '**Your first roll.** Say which of their numbers fits and what they have to reach. 8 is easy, 12 is fair, 16 is hard. The player rolls the dice of your game and adds the number. The same or more, and it works. If your game does it another way, take its own numbers and leave these aside.',
    group: '**Helping.** The simplest rule is the best one: whoever has help rolls twice and keeps the better result.',
    secret: '**You don’t have to roll for everything.** Somebody who looks in the right place finds what is there.',
    fight: `**How a fight works.** Everybody rolls for the order, and the highest number begins. On their turn somebody moves and does one thing. To hit, they roll against the Defence of the target, then they roll the damage and take it off its Hit Points.

At 0 Hit Points somebody is out of the fight. Whether that is the end of them is for you to decide. On a first evening it shouldn’t be.`,
    rest: '**A night at the inn** gives everything back.',
    hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, let everybody roll. Whoever does not make it loses 2 Hit Points, or something they carry.',
    boss: '**One big foe against a whole group** has a hard time, because it acts once while they act four times. Let it act twice in a round, let it move, and give everybody something to do besides hitting it.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna Kettleback', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { concept: 'A retired guard who has never lost an argument', people: 'Dwarf', 'trait-1': 3, 'trait-2': 1, 'trait-3': 2, 'trait-4': 0, 'trait-5': 1, 'trait-6': 0, hp: 14, defence: 14, attacks: 'Big hammer, +4, 1d10+2' } },
    { id: 'pip', name: 'Pip Marrow', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { concept: 'A locksmith without a shop', people: 'Halfling', 'trait-1': 0, 'trait-2': 3, 'trait-3': 0, 'trait-4': 2, 'trait-5': 1, 'trait-6': 1, hp: 10, defence: 13, attacks: 'Two knives, +5, 1d6+3' } },
    { id: 'josune', name: 'Josune Adair', pitch: 'Patches everybody up, and scolds them while doing it.', choices: { concept: 'A healer with a very big bag', people: 'Human', 'trait-1': 1, 'trait-2': 0, 'trait-3': 1, 'trait-4': 1, 'trait-5': 3, 'trait-6': 1, hp: 12, defence: 13, attacks: 'Walking staff, +3, 1d6+1' } },
    { id: 'ithiel', name: 'Ithiel Quill', pitch: 'Knows a spell for that. Maybe not the right one, but a loud one.', choices: { concept: 'A student of magic who left school early', people: 'Elf', 'trait-1': 0, 'trait-2': 1, 'trait-3': 0, 'trait-4': 3, 'trait-5': 2, 'trait-6': 0, hp: 9, defence: 11, attacks: 'Bolt of light, +5, 1d10' } },
  ],
});
