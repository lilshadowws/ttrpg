import type { Condition, Guide, PlayRules } from '../types';
import { abilityRoll, abilityTarget, attackRoll, initiativeRoll, saveRoll } from './rolls';

/** Rules of the table and help for beginners. Adapted from Basic Fantasy, CC BY-SA 4.0, in our own words. */

const mark = (id: string, name: string, summary: string, text: string, icon: string, color: string, good = false): Condition => ({ id, name, summary, text, icon, color, ...(good ? { good } : {}) });

export const CONDITIONS: Condition[] = [
  mark('asleep', 'Asleep', 'Can’t do anything, and is easy to kill.', 'Magic sleep ends with a shake or a slap, not with noise. Whoever sleeps can’t act and can’t dodge.', 'moon', '#5a6b8c'),
  mark('blinded', 'Blinded', 'Can’t see, and hardly hits anything.', 'Take 4 off every attack. In complete darkness everybody without dark sight is blind.', 'eye-off', '#4a5a4f'),
  mark('charging', 'Charging', '2 more to hit, double damage, 2 less Armor Class.', 'You ran at least 10 ft in a straight line with a spear, a lance or a pole arm. A hit does double damage. Until the end of the round your Armor Class is 2 lower.', 'chevrons-right', '#e2914c'),
  mark('charmed', 'Charmed', 'Thinks the caster is a good friend.', 'Believes what the caster says and wants to help, but does nothing that is clearly deadly. Another save comes after days or weeks, sooner for clever people.', 'heart', '#d9659a'),
  mark('defending', 'Defending', '4 more Armor Class, but no attack.', 'You only parry and dodge. Your Armor Class is 4 better, and you can still move at half speed.', 'shield', '#4f8fe0', true),
  mark('drained', 'Energy drain', 'Has lost a level or more.', 'Some undead take whole levels away. Everything on the sheet goes back to the lower level. Only a mighty spell brings it back.', 'trending-down', '#6a5a8a'),
  mark('fleeing', 'Fleeing', 'Morale is gone. It runs.', 'Runs at full speed, away from the danger. If there is no way out, it gives up or fights again.', 'footprints', '#c9a13c'),
  mark('grappled', 'Held', 'Somebody holds you.', 'You can’t walk away. You can still use small weapons, or break free with the better roll.', 'link', '#a0733c'),
  mark('burning', 'On fire', '1d8 damage in the next round.', 'Burning oil does 1d8 damage, and 1d8 more in the next round, unless you spend that round putting it out.', 'flame', '#f0641e'),
  mark('invisible', 'Invisible', 'Nobody sees you.', 'Attacks against you take 4 off, when somebody even knows where to strike. If you attack, the spell ends.', 'ghost', '#8ab4c9', true),
  mark('paralyzed', 'Paralyzed', 'Awake, but unable to move.', 'You see and hear everything and can’t move or speak. Whoever attacks you hits without trouble.', 'lock', '#7a6fd1'),
  mark('petrified', 'Turned to stone', 'A statue, until magic helps.', 'You feel nothing and age no more. The spell that turns stone to flesh brings you back.', 'mountain', '#8d8a83'),
  mark('poisoned', 'Poisoned', 'Needed a save, and did not make it.', 'Many poisons kill at once. For a gentler game: 1d6 damage each round for six rounds, beginning in the next one.', 'skull', '#6fae3c'),
  mark('surprised', 'Surprised', 'Can’t act in this round.', 'Everybody who might be surprised rolls a d6. With 1 or 2 they lose this round.', 'zap', '#e2c04a'),
  mark('dead', 'Dead', 'No hit points left.', 'At 0 hit points a hero dies. A mighty Cleric can bring somebody back. If you want to be kinder, let a friend keep the hero alive with quick help.', 'skull', '#4b4858'),
];

export const PLAY: PlayRules = {
  turns: 'initiative',
  turnHelp: 'At the beginning of each round everybody rolls a d6 and adds the DEX bonus. The Game Master rolls for the foes. High numbers go first, and the same number acts at the same time. Roll again in the next round.',
  initiative: initiativeRoll(0),
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'close', label: 'Close', feet: 5, help: 'Close enough for a sword.' },
      { id: 'move', label: 'One move', feet: 40, help: 'Without armor. In leather 30 ft, in metal 20 ft.' },
      { id: 'short', label: 'Short bowshot', feet: 50, help: 'A shortbow adds 1 up to here.' },
      { id: 'light', label: 'Light of a torch', feet: 30, help: 'And 20 ft more of half-light.' },
    ],
  },
  tableResources: [{ id: 'torch', label: 'Turns of torchlight', owner: 'party', start: 6, max: 24, help: 'A turn is ten minutes. A torch burns 1d4+4 turns, a lantern 18 and 1d6. Take one off for every room that you search.' }],
  rests: [
    { id: 'breather', label: 'Ten minutes', help: 'Bind wounds, share out treasure, light a new torch. No hit points come back, but you may catch your breath: after five turns of exploring, everybody needs one.', restores: ['short rest', 'scene'] },
    { id: 'night', label: 'A night of sleep', help: 'One hit point comes back. Casters prepare their spells.', restores: ['rest', 'short rest', 'long rest', 'scene', 'day', 'dawn'] },
    { id: 'day', label: 'A day in bed', help: 'Two hit points come back. Casters prepare their spells.', restores: ['rest', 'short rest', 'long rest', 'scene', 'day', 'dawn'] },
  ],
  turnStart: ['Roll a d6 for initiative, new in every round.', 'Move first, then attack.', 'Say it before the dice fall when you want to cast a spell. If you are hit before that, it is lost.'],
  difficulties: [1, 4, 8, 12, 16, 20].map((level) => ({ label: `Ability roll at level ${level}`, value: abilityTarget(level) })),
  actions: [
    { id: 'attack', name: 'Attack', summary: 'A d20 and your bonus against Armor Class.', text: 'You may move first. Roll a d20 and add the bonus of your weapon. If you reach the Armor Class, roll the damage. A 20 always hits, a 1 never does.' },
    { id: 'shoot', name: 'Shoot or throw', summary: '1 more when it is close, 2 less when it is far.', text: 'Shooting works like an attack, with DEX instead of STR. With a foe next to you, take off 5. If you shoot into a fight, you may hit a friend.' },
    { id: 'charge', name: 'Charge', summary: 'Twice your movement, 2 more to hit, double damage.', text: 'With a spear, a lance or a pole arm, at least 10 ft in a straight line. Your Armor Class is 2 lower until the end of the round. A foe who holds a spear against you hits for double damage as well.' },
    { id: 'cast', name: 'Cast a spell', summary: 'It works, unless you are hit before.', text: 'You need your hands and your voice. You can’t move and cast in the same round. If somebody hits you before it is your turn, the spell is lost. The target often makes a save.' },
    { id: 'turn', name: 'Turn the undead', summary: 'Only Clerics. A d20, and they run.', text: 'Hold up the holy symbol and roll a d20. The number for each kind of undead stands on your sheet. Then 2d6 Hit Dice of them run.' },
    { id: 'defend', name: 'Defend yourself', summary: '4 more Armor Class, no attack.', text: 'Spend the round parrying and dodging.' },
    { id: 'retreat', name: 'Get out', summary: 'Slowly backwards, or fast with your back to them.', text: 'You may back off at half speed and still defend yourself. If you turn and run, the foes next to you get one attack at your back, with 2 more to hit.' },
    { id: 'talk', name: 'Talk', summary: 'A reaction roll: 2d6 and CHA.', text: 'When it is not clear what they think of you, the Game Master rolls 2d6 and adds the CHA bonus of whoever speaks. Food, gold and good manners help.' },
  ],
};

export const GUIDE: Guide = {
  sections: [
    { id: 'idea', title: 'What this game is about', body: 'This is how the hobby began: a hole in the ground, a torch, and something that breathes in the dark. You go in for treasure and come out with stories. Heroes begin weak. The clever ones live long enough to become strong.\n\nMost of the game is talking: the Game Master says what is there, and you say what you do.' },
    { id: 'attack', title: 'The roll to hit', body: 'Roll a d20 and add the bonus of your weapon. If you reach the **Armor Class** of the target, you hit. A 20 always hits, a 1 never does. Then roll the damage.\n\nThe numbers on your sheet already have everything in them.', tryRoll: attackRoll('Longsword', [{ label: 'Attack bonus', value: 1 }, { label: 'STR', value: 1 }]) },
    { id: 'save', title: 'Saving throws', body: 'Poison, spells and the breath of a dragon don’t care about armor. Against them you make a **save**. Roll a d20: the number on your sheet **or more**, and you got away. There are five kinds, and the Game Master tells you which one.', tryRoll: saveRoll('Spells', 15) },
    { id: 'small', title: 'The small dice', body: 'A few things have dice of their own, and there **low is good**.\n\n- **A d6 for the dungeon:** forcing doors, hearing noises, finding traps. “1 in 6” means that it works with a 1.\n- **Percent for Thieves:** the number on the sheet or less.\n\nFor everything else there is the ability roll: a d20 and your ability bonus against 17. The number gets lower as you rise in level.', tryRoll: abilityRoll('dex', 1, 1, 'Balance across a beam') },
    { id: 'fight', title: 'How a fight goes', body: '1. Everybody rolls a **d6 for initiative** and adds DEX, new in every round.\n2. High numbers go first. You may **move and then attack**.\n3. Say that you cast a spell before you know who is first. If you are hit before that, it is lost.\n4. When the first foe falls, and when half of them are down, the Game Master rolls **morale**. Many foes run.\n\nAt 0 hit points you are dead. So a good plan is worth more than a good roll.' },
    { id: 'magic', title: 'Magic', body: 'Every morning, casters **prepare** as many spells as their level allows. A spell that you cast is gone until the next morning. You can prepare the same one twice.\n\n**Clerics** may choose from all the prayers there are, beginning at level 2. **Magic-Users** choose from their own spellbook and look for new pages all their lives.' },
    { id: 'dark', title: 'Light, time and weight', body: 'A **turn** is ten minutes: enough to search a room or to walk carefully down a corridor. A torch burns five to eight turns. When it is dark, only Dwarves and Elves see.\n\nWeight counts. In metal armor you walk 20 ft, and with a full pack only 10. Think about how you get the treasure out.' },
    { id: 'level', title: 'Rising in level', body: 'Beaten foes give experience, and in many groups treasure does too: one point for each gold piece that you bring home. All of it is shared. Each class has its own numbers. A Thief rises quickly, a Magic-User slowly.\n\nWith each level you get more hit points, and every few levels you hit better and dodge better.' },
  ],
  glossary: [
    { term: 'Armor Class', meaning: 'What an attack must reach to hit you. High is good.' },
    { term: 'Attack bonus', meaning: 'What you add to a d20 when you attack. Comes from class and level.' },
    { term: 'Hit Dice', meaning: 'How strong a creature is. It has one d8 for hit points for each.' },
    { term: 'Hit points', meaning: 'How much you can take. At 0 you are dead.' },
    { term: 'Save', meaning: 'A d20 against the number on your sheet, to avoid the worst.' },
    { term: 'Morale', meaning: 'How brave foes are. If 2d6 show more than this, they run.' },
    { term: 'Reaction', meaning: '2d6, to find out what strangers think of you.' },
    { term: 'Turn', meaning: 'Ten minutes of exploring.' },
    { term: 'Round', meaning: 'Ten seconds of a fight.' },
    { term: 'Prime ability', meaning: 'The one your class needs. At least 9.' },
    { term: 'Prepare', meaning: 'Choose in the morning which spells you can cast today.' },
    { term: 'Reverse', meaning: 'Some spells can be cast the other way around: light becomes darkness.' },
    { term: 'Turn undead', meaning: 'A Cleric’s power to make the walking dead run.' },
    { term: 'Sneak attack', meaning: 'A Thief’s attack from behind: 4 more to hit, double damage.' },
    { term: 'Dark sight', meaning: 'Dwarves and Elves see 60 ft in the dark.' },
  ],
  playerTips: [
    'Listen at the door. Look at the ceiling. Touch it with the pole first.',
    'You don’t have to win every fight. The treasure counts, not the bodies.',
    'Put armor in front and spells behind.',
    'Somebody should draw a map, and somebody should count the torches.',
    'Buy oil. Fire has saved more beginners than any sword.',
    'Your first hero may not live long. Give the second one a good reason to look for the first.',
  ],
  gameMasterTips: [
    'Tell them what they notice, and let them ask. A trap is only fair when there was something to see.',
    'Roll for the reaction before every foe attacks. A talking ogre is more fun than a dead one.',
    'Roll morale. Fights get shorter, and foes who run come back with a story.',
    'Every few turns something may wander by. Roll a d6: with a 1 it does. So time is dangerous.',
    'If a poison kills at once, say so before anybody touches it. Or use the gentler rule: 1d6 damage each round for six rounds.',
    'Let the first level go quickly. Heroes with one hit die break easily, and nobody learns much from it.',
  ],
  firstSession: [
    { title: 'Make heroes together', body: 'Ten minutes. People, class, a ready set of gear. Nobody needs to know the rules yet. Two heroes in armor are a good idea.' },
    { title: 'Say why they are here', body: 'A map, a debt, a rumor in the inn. One sentence from each player is enough.' },
    { title: 'Begin at the entrance', body: 'It is cold, it smells of wet stone, and somebody has to go first. Ask who carries the torch.' },
    { title: 'A room without a fight', body: 'A strange door, a well, a statue that looks at them. Let them try things, and say yes when it makes sense.' },
    { title: 'A short fight', body: 'Few foes, and roll their morale. Go through initiative, moving, hitting and damage slowly the first time.' },
    { title: 'Treasure, and home', body: 'Count the coins, share the experience, and ask what they buy with it. That is how the next game begins.' },
  ],
};
