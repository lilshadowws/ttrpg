import type { Binding, Talent } from '../adventures';
import { spec, group } from '../shared/roll';
import { abilityLabel, GAME } from './rolls';

/** What our own adventures mean in this game. */

const ABILITY: Record<Talent, string> = {
  strength: 'strength',
  agility: 'agility',
  endure: 'vitality',
  notice: 'perception',
  search: 'perception',
  lore: 'knowledge',
  magic: 'knowledge',
  nature: 'charisma',
  persuade: 'charisma',
  read: 'will',
  bluff: 'charisma',
  scare: 'will',
  sneak: 'stealth',
  fingers: 'agility',
  perform: 'charisma',
};

const CHANGE = { easy: 1, normal: 0, hard: -2 };

export const STORY: Binding = {
  gameId: GAME,
  level: 1,
  roll(talent, hard, label) {
    const change = CHANGE[hard];
    return {
      name: `${abilityLabel(ABILITY[talent])}${change ? ` ${change > 0 ? '+' : '−'}${Math.abs(change)}` : ''}`,
      trait: ABILITY[talent],
      roll: spec({ label, gameId: GAME, rollType: 'test', dice: [group(1, 12, 'main', { color: '#1fa79c' })], ...(change ? { parts: [{ label: change > 0 ? 'Easier here' : 'Harder here', value: change }] } : {}) }),
    };
  },
  foes: { toad: 'belching-toad', rat: 'cellar-rat', wolf: 'pass-wolf', mother: 'cliff-mother', bones: 'rattling-guard', armor: 'clockwork-sentry', bandit: 'road-bandit', boss: 'bandit-captain' },
  crowd: 4,
  words: {
    coins: '30 Zin',
    group: 'Everybody makes one test, each with the ability that fits their idea. **If at least half of them make it, the wheel turns.**',
    scrape: 'loses 1 Heart',
    water: 'At the end of every round it stands a hand higher. From the third round on nobody gets farther than Close in the middle of the hall, unless they dash. In the fifth round it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'take 3 of its Hearts away before it begins.',
    reward: 'the village collects 20 Zin for each champion, and Gesa brings two jars of berry jam. The quest is finished: everybody gains 1 Hope, and the region loses 1 Despair.',
  },
  lessons: {
    roll: '**Your first test.** Say which ability it is: *Charisma.* The player rolls a d12, and it works when the die shows that ability **or less**. Low is good. A 1 is perfect, a 12 always goes wrong. When something is easy or hard, the ability counts as 1 more or 2 less for this test.',
    group: '**Helping.** Whoever helps a friend instead of testing gives them +1. For 1 Stamina a champion rolls two dice and keeps the lower one. They have to say so before they roll.',
    secret: '**A quiet place** like this one is good for a short rest, if they ask for it: everybody picks one thing to do, and one spell is fresh again.',
    fight: `**How a fight works.** Everybody rolls a d12, and the lowest number goes first. On their turn a champion moves and does one thing. An attack is a test with Strength, Agility or Perception, depending on the weapon. When it works, they roll the die of the weapon, and the foe takes off its Armour.

**You don’t roll to hit.** Roll a d4 for each foe, and it does what the list on its card says there. The champions can dodge or parry, once between two of their turns. Somebody without Hearts tests Will to stay awake.`,
    rest: '**A night with a roof and a bowl of soup is a full rest.** All Hearts, all Stamina and all spells are back.',
    hazard: '**Cold, smoke, falling rocks.** When nobody can avoid it, ask for a test of Vitality against the cold, or of Agility against rocks.',
    boss: '**A big foe** does not have to be beaten with swords alone. Read its weak spot before the fight begins, and let the champions find it. When somebody has a good idea, say yes.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna', pitch: 'Stands in front of the others with a big shield. The easiest champion to begin with.', choices: { kin: ['groda'], way: ['shield'], kit: ['shield-wall'] } },
    { id: 'pip', name: 'Pip', pitch: 'Finds the doors that nobody is supposed to find, and lands on all fours.', choices: { kin: ['kedi'], way: ['shadow'], kit: ['shadow-thief'] } },
    { id: 'josune', name: 'Josune', pitch: 'Patches everybody up, and scolds them while doing it.', choices: { kin: ['huma'], way: ['light'], kit: ['light-warden'] } },
    { id: 'ithiel', name: 'Ithiel', pitch: 'Knows a spell for that. Maybe not the right one, but a loud one.', choices: { kin: ['strix'], way: ['magic'], kit: ['magic-scholar'] } },
  ],
};
