import type { Condition, Guide, PlayRules } from '../types';
import { moveRoll, STATS } from './rolls';

/** Rules of the table and help for beginners. Adapted from Dungeon World, CC BY 3.0, in our own words. */

const mark = (id: string, name: string, summary: string, text: string, icon: string, color: string, good = false): Condition => ({ id, name, summary, text, icon, color, ...(good ? { good } : {}) });

const DEBILITY: Record<string, [icon: string, color: string, text: string]> = {
  str: ['biceps-flexed', '#c9853f', 'You can’t bring your full strength to bear. Maybe you were wounded, or a spell drained you.'],
  dex: ['hand', '#4f8fe0', 'You are unsteady on your feet, and your hands tremble.'],
  con: ['thermometer', '#6fae3c', 'Something is not right inside. A sickness, a poison, or a very bad night.'],
  int: ['star', '#e2c04a', 'Your head rings, and nothing in there is where it should be.'],
  wis: ['circle-help', '#8a6fd1', 'Your ears buzz, your sight is blurred, and you can’t hold on to a thought.'],
  cha: ['bandage', '#d9659a', 'It may not last, but right now you are not a pretty sight.'],
};

export const CONDITIONS: Condition[] = [
  ...STATS.map(({ id, debility, label, short }) => mark(debility.toLowerCase(), debility, `Take 1 off everything with ${short}.`, `${DEBILITY[id][2]} Take 1 off every roll with ${label}. It goes away after three days of rest, with a healing potion or by magic.`, DEBILITY[id][0], DEBILITY[id][1])),
  mark('forward', '+1 forward', 'Add 1 to your next roll.', 'Something helps you: a good plan, a friend, an answer you got. Add 1 to the next roll it fits, then it is gone.', 'arrow-up', '#46a052', true),
  mark('backward', '−1 forward', 'Take 1 off your next roll.', 'Take 1 off the next roll it fits, then it is gone.', 'arrow-down', '#8a5a5a'),
  mark('ongoing', '+1 ongoing', 'Add 1 to every roll, for now.', 'Like +1 forward, but it stays until the thing that helps you is over.', 'arrow-up', '#2f8a6a', true),
  mark('hold', 'Hold', 'You have points to spend.', 'Some moves give you points that you can use later, one at a time. The move says for what.', 'circle-dot', '#46b7c9', true),
  mark('defending', 'Defending', 'You stand in front of somebody.', 'When they are attacked, spend 1 hold: take the attack yourself, halve it, give a friend +1 against the attacker, or strike back for as much damage as your level.', 'shield', '#4f8fe0', true),
  mark('invisible', 'Invisible', 'Nobody can see you.', 'Until you attack, or the spell ends.', 'eye-off', '#8ab4c9', true),
  mark('dying', 'Dying', 'No hit points left. Take your last breath.', 'Roll 2d6 and add nothing. 10 or more: you are still alive. 7 to 9: Death offers you a bargain. 6 or less: you will go, and soon.', 'skull', '#4b4858'),
];

export const PLAY: PlayRules = {
  turns: 'spotlight',
  turnHelp: 'There are no turns and no rounds. The Game Master says what is going on and asks somebody: “What do you do?” When the dice show 6 or less, or when everybody looks at the Game Master to see what happens, the foes act. Make sure that nobody waits too long.',
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'hand', label: 'Hand', feet: 5, help: 'So close that you smell their breath. A dagger works here.' },
      { id: 'close', label: 'Close', feet: 5, help: 'An arm’s length and a little more. For most weapons.' },
      { id: 'reach', label: 'Reach', feet: 10, help: 'For spears, halberds and tentacles.' },
      { id: 'near', label: 'Near', feet: 40, help: 'You can see the whites of their eyes.' },
      { id: 'far', label: 'Far', feet: 120, help: 'Within shouting distance. For good bows.' },
    ],
  },
  tableResources: [{ id: 'doom', label: 'Danger', owner: 'game-master', start: 0, max: 6, help: 'What happens if nobody stops it? Mark one whenever it comes closer. When the row is full, it happens.' }],
  rests: [
    { id: 'breather', label: 'A few quiet minutes', help: 'Time for bandages: 4 hit points for each use. Poultices and herbs give back 7.', restores: ['short rest', 'scene'] },
    { id: 'camp', label: 'Make camp', help: 'Eat a ration, and agree who stays awake. Sleep brings back half of your hit points. With enough experience you rise in level.', restores: ['rest', 'short rest', 'long rest', 'scene', 'dawn'] },
    { id: 'recover', label: 'A day in safety', help: 'All hit points come back. After three days, one debility goes away as well.', restores: ['rest', 'short rest', 'long rest', 'scene', 'day', 'dawn'] },
  ],
  turnStart: ['Ask somebody who hasn’t said anything for a while: what do you do?', 'Say what the foes are about to do before they do it.', 'Mark 1 experience for every 6 or less.'],
  difficulties: [],
  actions: [
    { id: 'hack', name: 'Hack and slash', summary: 'Fight up close, with STR.', text: 'Only when they can fight back. 10 or more: you do your damage and get away, or do 1d6 more and let them hit you. 7 to 9: you do your damage, and they hit you as well. If they can’t fight back, just roll the damage.' },
    { id: 'volley', name: 'Volley', summary: 'Shoot or throw, with DEX.', text: '10 or more: you do your damage. 7 to 9: you do it too, but you get into danger, do 1d6 less, or use up ammunition.' },
    { id: 'defy', name: 'Defy danger', summary: 'Do something although something bad is coming.', text: 'Say how you do it. That decides the stat: power with STR, speed with DEX, endurance with CON, a quick thought with INT, will with WIS, charm with CHA. 7 to 9: the Game Master offers you a worse result, a hard bargain or an ugly choice.' },
    { id: 'defend', name: 'Defend', summary: 'Stand in front of somebody, with CON.', text: '10 or more: 3 hold. 7 to 9: 1 hold. Spend them to take a hit for somebody, to halve it, to help a friend strike back, or to strike back yourself.' },
    { id: 'spout', name: 'Spout lore', summary: 'What do I know about this? With INT.', text: '10 or more: the Game Master tells you something interesting and useful. 7 to 9: something interesting. Making it useful is up to you.' },
    { id: 'discern', name: 'Discern realities', summary: 'Look closely, with WIS.', text: '10 or more: ask three of these. 7 to 9: ask one. What happened here? What is about to happen? What should I look out for? What here is useful or valuable? Who is really in control here? What here is not what it seems? Take +1 when you act on the answers.' },
    { id: 'parley', name: 'Parley', summary: 'Get somebody to do something, with CHA.', text: 'You need something they want or fear. 10 or more: they do it if you promise what they ask. 7 to 9: they want to see something for it right now.' },
    { id: 'aid', name: 'Help somebody', summary: 'Roll and add your bonds with them.', text: 'Roll 2d6 and add the number of bonds you have with them. 10 or more: they get +1, or −2 if you get in their way. 7 to 9: the same, but you are in it as well.' },
  ],
};

export const GUIDE: Guide = {
  sections: [
    { id: 'idea', title: 'What this game is about', body: 'Four or five heroes who are already a little bigger than ordinary people, a world that you make up together, and a lot of trouble. The Game Master describes what is there. You say what your hero does. Then the Game Master asks again: “What do you do?” That is the whole game.' },
    { id: 'moves', title: 'Moves', body: 'Don’t begin with the rules. Say what your hero does: “I jump over the gap.” If it is risky, it is a **move**, and you roll. To do it, do it. You can’t say “I roll Defy Danger” without saying what you do.', tryRoll: moveRoll('Jump over the gap', [{ label: 'DEX', value: 1 }]) },
    { id: 'dice', title: 'Two dice, three results', body: 'Roll **2d6** and add the number of the stat.\n\n- **10 or more:** it works.\n- **7 to 9:** it works, but there is a price, a danger or a hard choice.\n- **6 or less:** trouble. The Game Master says what happens. But you learn from it: mark 1 experience.\n\nMost rolls land in the middle. That is where the best stories come from.' },
    { id: 'fight', title: 'Fights without turns', body: 'Nobody waits for a turn. The Game Master says what the ogre does, and asks you what you do. **Monsters never roll to hit.** They hurt you when your own roll is bad, or when you ignore them.\n\nDamage comes from your **class**, not from the weapon. Armor comes off every hit.' },
    { id: 'questions', title: 'Ask, and get true answers', body: 'With **Discern realities** you look closely and ask questions from a list. With **Spout lore** you find out what your hero knows. The answers are always true, and they often give you +1 for what you do next. Use both a lot.' },
    { id: 'bonds', title: 'Bonds', body: 'Each hero has bonds with the others: “Bruna owes me her life, whether she admits it or not.” When you help somebody, you add the number of bonds you have with them. When a bond has changed or ended, both of you mark experience and write a new one.' },
    { id: 'death', title: 'The last breath', body: 'At 0 hit points you see the Black Gates. Roll 2d6 and add nothing. With 10 or more you cheat Death. With 7 to 9 Death offers a bargain, and it is always an interesting one. With 6 or less your time has come.', tryRoll: moveRoll('Last breath', [], 'last-breath') },
    { id: 'level', title: 'Rising in level', body: 'You mark experience for every 6 or less, and at the end of the evening: for your alignment, for a bond that is resolved, for something new you learned about the world, for a notable foe, for a great treasure. When you have your level and 7, and some quiet time, you rise: one more move, and one more point for a stat.' },
  ],
  glossary: [
    { term: 'Move', meaning: 'Something risky with rules of its own. It begins with what you do, not with the dice.' },
    { term: 'Forward', meaning: 'Counts for the next roll only.' },
    { term: 'Ongoing', meaning: 'Counts for every roll until the reason for it is over.' },
    { term: 'Hold', meaning: 'Points from a move that you can spend later.' },
    { term: 'Bond', meaning: 'What you have with one of the other heroes. It counts when you help them.' },
    { term: 'Alignment', meaning: 'What you believe in. When you act like it, you learn.' },
    { term: 'Armor', meaning: 'Comes off every hit. Only the best piece counts, a shield adds to it.' },
    { term: 'Piercing', meaning: 'Goes through that much armor.' },
    { term: 'Precise', meaning: 'A weapon that uses DEX instead of STR.' },
    { term: 'Clumsy', meaning: 'Armor that makes you slow. Take 1 off when you have to move well.' },
    { term: 'Load', meaning: 'How much weight you can carry.' },
    { term: 'Debility', meaning: 'Weak, shaky, sick, stunned, confused or scarred. Take 1 off everything with that stat.' },
    { term: 'Instinct', meaning: 'What a monster wants. It says what it does next.' },
    { term: 'Horde, Group, Solitary', meaning: 'How many of them usually come at once.' },
    { term: 'Rote, Cantrip', meaning: 'A small spell that is always ready.' },
  ],
  playerTips: [
    'Say what your hero does, not which move you want.',
    'A 6 or less is not a punishment. It is where the story turns, and it brings experience.',
    'Ask questions. The Game Master has to answer honestly.',
    'Use your adventuring gear. If it is ordinary and you need it, you have it.',
    'Hand the story to the others. “Pip, what do you think about that door?”',
  ],
  gameMasterTips: [
    'Always end with “What do you do?”, and with the name of a player.',
    'Don’t plan a story. Plan a danger, and what happens if nobody stops it.',
    'Monsters don’t roll. When the players look at you, or roll 6 or less, one of them does something bad.',
    'First show the danger, then let it happen. “The ogre lifts the table over its head. What do you do?”',
    'Ask the players about the world, and use the answers. “Who built this bridge?”',
    'With 7 to 9 they always get what they wanted. Then comes the price.',
    'Be a fan of the heroes. You want to see them in trouble, and you want to see how they get out.',
  ],
  firstSession: [
    { title: 'Make heroes together', body: 'Everybody takes a different class. It takes about half an hour, because you talk about everything. That is part of the game.' },
    { title: 'Fill the bonds', body: 'Go around the table. Each bond is a question: why does Josune think that Pip is in constant danger?' },
    { title: 'Ask questions', body: 'Who rules here? What does the Cleric’s god forbid? What was the last thing that went wrong? Write the answers down. This is your world now.' },
    { title: 'Begin in the middle of it', body: 'Not in a tavern. They are standing in front of the door, or running from something. “It is right behind you. What do you do?”' },
    { title: 'Let the dice make trouble', body: 'After an hour you have three or four open problems that nobody planned. Good. Follow the most interesting one.' },
    { title: 'End with experience', body: 'Go through bonds, alignment and the three questions: did we learn something, did we beat something, did we find something?' },
  ],
};
