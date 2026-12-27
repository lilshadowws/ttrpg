import type { Binding, Talent } from '../adventures';
import { GAME, moveRoll, type StatId, statOf } from './rolls';

/** What our own adventures mean in this game. */

const MOVE: Record<Talent, [move: string, stat: StatId]> = {
  strength: ['Defy danger', 'str'], agility: ['Defy danger', 'dex'], endure: ['Defy danger', 'con'], notice: ['Discern realities', 'wis'], search: ['Discern realities', 'wis'],
  lore: ['Spout lore', 'int'], magic: ['Spout lore', 'int'], nature: ['Spout lore', 'int'], persuade: ['Parley', 'cha'], read: ['Discern realities', 'wis'],
  bluff: ['Defy danger', 'cha'], scare: ['Parley', 'cha'], sneak: ['Defy danger', 'dex'], fingers: ['Defy danger', 'dex'], perform: ['Defy danger', 'cha'],
};

export const STORY: Binding = {
  gameId: GAME,
  level: 1,
  roll(talent, hard, label) {
    const [move, stat] = MOVE[talent];
    const help = hard === 'easy' ? 1 : hard === 'hard' ? -1 : 0;
    return { name: `${move}, ${statOf(stat)!.short}`, trait: stat, roll: moveRoll(label, [{ label: hard === 'easy' ? 'Easy' : 'Hard', value: help }]) };
  },
  foes: { toad: 'well-toad', rat: 'cave-rat', wolf: 'worg', mother: 'griffin', bandit: 'bandit', boss: 'bandit-king' },
  words: {
    coins: '30 coins',
    group: 'One hero leads and makes the roll. The others say how they help: each good idea adds 1, up to 2 altogether. **With 7 to 9 it works, but somebody pays for it.**',
    armor: 'Skeleton',
    scrape: 'takes 1d4 damage',
    water: 'Every time somebody rolls 6 or less, it rises by a hand. After the second time, everybody in the middle of the hall has to defy danger to get anywhere. After the fourth, it reaches the altar. As soon as the toad is off the drain, it sinks again.',
    half: 'take half of its hit points away before it begins.',
    pay: '50 coins for each hero, and a healing potion for everybody',
    grow: 'Go through the end of the evening: bonds, alignment and the three questions. Whoever has 8 experience or more, and a quiet night, rises to level 2.',
  },
  lessons: {
    roll: '**Your first move.** Let the players say what their heroes do. If it is risky, it is a move: they roll 2d6 and add the stat. **10 or more:** it works. **7 to 9:** it works, but something is wrong with it. **6 or less:** you say what happens, and they mark 1 experience.\n\nThe scenes here tell you what a success and a failure look like. For 7 to 9, give them the success with a small piece of the failure.',
    group: '**Good ideas need no dice.** If nothing can go wrong, or if somebody has exactly the right thing, it just works. Adventuring gear is made for that: mark one use, and you have a rope.',
    secret: '**Looking closely** is *Discern realities.* With 10 or more the player asks three questions from the list, with 7 to 9 one. Answer honestly, and give +1 to whoever acts on the answer. What is hidden here is the answer to “What here is not what it seems?”',
    fight: `**How a fight works.** There are no turns. Say what the foes are doing, and ask one player: “What do you do?” After the answer, go to somebody else.

**Foes never roll to hit.** When a hero attacks up close, it is *Hack and slash*: with 7 to 9 they hit each other, and with 6 or less only the foe does. Whoever ignores a foe gets hurt as well. Roll the damage of the foe and take off the hero’s armor.

**Use what is written under the foe.** “Swarm” is not a rule, it is something that happens now. When the first ones are down, let the others run.`,
    rest: '**A few quiet minutes** are enough for bandages: 4 hit points for each use. **A night’s sleep** and a ration bring back half of all hit points, and the casters choose new spells.',
    hazard: '**Cold, smoke, falling rocks.** That is *Defy danger.* Ask how they deal with it: enduring is CON, being quick is DEX. With 7 to 9 they get through, but something stays behind. With 6 or less it is 1d6 damage, whatever the armor.',
    boss: '**A foe who thinks.** The bandit king wants to live and to win, in this order. Before each blow, say what he is about to do, and let him talk. When half of his people are down, he makes an offer. If somebody has him at sword point, that is *Parley*: they have something he wants.',
  },
  heroes: [
    { id: 'bruna', name: 'Bruna Harkness', pitch: 'Stands in front of the others and hits hard. The easiest hero to begin with.', choices: { level: 1, class: ['fighter'], race: ['human'], stats: { str: 16, con: 15, dex: 13, wis: 12, cha: 9, int: 8 }, 'weapon-kind': ['weapon-kind-hammer'], 'weapon-range': ['weapon-range-close'], 'weapon-extras': ['weapon-extras-serrated-edges', 'weapon-extras-huge'], 'weapon-look': ['weapon-look-ancient'], 'gear-defense': ['fighter-scale-armor'], 'gear-extra': ['fighter-2-healing-potions', 'fighter-shield'], 'look-1': ['fighter-1-hard-eyes'], 'look-2': ['fighter-2-shorn-hair'], 'look-3': ['fighter-3-scarred-skin'], 'look-4': ['fighter-4-built-body'], alignment: ['fighter-good'], bonds: ['fighter-bond-3'], 'with-fighter-bond-3': 'Ithiel' } },
    { id: 'pip', name: 'Pip Candlewick', pitch: 'Finds the doors that nobody is supposed to find, and strikes from the shadows.', choices: { level: 1, class: ['thief'], race: ['halfling'], stats: { dex: 16, wis: 15, cha: 13, con: 12, int: 9, str: 8 }, poison: ['oil-of-tagit'], 'gear-arms': ['thief-rapier'], 'gear-far': ['thief-3-throwing-daggers'], 'gear-extra': ['thief-adventuring-gear'], 'look-1': ['thief-1-shifty-eyes'], 'look-2': ['thief-2-messy-hair'], 'look-3': ['thief-3-dark-clothes'], 'look-4': ['thief-4-lithe-body'], alignment: ['thief-chaotic'], bonds: ['thief-bond-2'], 'with-thief-bond-2': 'Bruna' } },
    { id: 'josune', name: 'Josune Abernathy', pitch: 'Protects everybody, and scolds them while doing it.', choices: { level: 1, class: ['cleric'], race: ['dwarf'], stats: { wis: 16, con: 15, str: 13, cha: 12, dex: 9, int: 8 }, god: 'The Lantern Mother', domain: ['domain-healing'], precept: ['precept-offering'], prepared: ['cleric-cure-light-wounds', 'cleric-bless'], 'gear-defense': ['cleric-chainmail'], 'gear-arms': ['cleric-mace'], 'gear-extra': ['cleric-healing-potion'], 'look-1': ['cleric-1-kind-eyes'], 'look-2': ['cleric-2-strange-hair'], 'look-3': ['cleric-3-habit'], 'look-4': ['cleric-4-knobby-body'], alignment: ['cleric-good'], bonds: ['cleric-bond-3'], 'with-cleric-bond-3': 'Pip' } },
    { id: 'ithiel', name: 'Ithiel Glass', pitch: 'Has a spell for that. Maybe not the right one, but a loud one.', choices: { level: 1, class: ['wizard'], race: ['elf'], stats: { int: 16, dex: 15, con: 13, wis: 12, cha: 9, str: 8 }, book: ['wizard-magic-missile', 'wizard-invisibility', 'wizard-charm-person'], prepared: ['wizard-magic-missile', 'wizard-invisibility'], 'gear-defense': ['wizard-leather-armor'], 'gear-arms': ['wizard-staff'], 'gear-extra': ['wizard-healing-potion'], 'look-1': ['wizard-1-haunted-eyes'], 'look-2': ['wizard-2-wild-hair'], 'look-3': ['wizard-3-strange-robes'], 'look-4': ['wizard-4-thin-body'], alignment: ['wizard-neutral'], bonds: ['wizard-bond-2'], 'with-wizard-bond-2': 'Josune' } },
  ],
};
