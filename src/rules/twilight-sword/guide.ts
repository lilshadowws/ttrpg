import { group, spec } from '../shared/roll';
import type { Condition, Guide, PlayRules } from '../types';
import { GAME, targets, test } from './rolls';

export const PLAY: PlayRules = {
  turns: 'initiative',
  turnHelp:
    'Everyone rolls a d12, and the lowest number goes first. Champions go before foes when it is a tie. On your turn you have one movement and one action. Between two of your turns you have one reaction: dodge or parry.',
  initiative: spec({ label: 'Who goes first', gameId: GAME, rollType: 'initiative', dice: [group(1, 12, 'main', { color: '#1fa79c' })] }),
  initiativeOrder: 'low',
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'close', label: 'Close', feet: 5, help: 'You can touch it. On a grid: the next square.' },
      { id: 'near', label: 'Near', feet: 25, help: 'One movement away. On a grid: up to 5 squares.' },
      { id: 'far', label: 'Far', feet: 75, help: 'For bows, loud voices and long runs. On a grid: up to 15 squares.' },
      { id: 'too-far', label: 'Too Far', feet: 300, help: 'You can see it, but nothing you do gets there.' },
    ],
  },
  tableResources: [
    { id: 'despair', label: 'Despair of the region', owner: 'game-master', start: 4, max: 5, help: 'How dark it is here: 3, 4 or 5 to begin with. Every finished quest takes 1 away. At 0 the region is saved.' },
    { id: 'world-despair', label: 'Despair of the world', owner: 'game-master', start: 30, max: 50, help: 'For a long campaign: 10 to 50 to begin with. When it is 0, the last battle begins.' },
  ],
  rests: [
    {
      id: 'short',
      label: 'Short rest',
      help: 'A quiet hour with two of these three: a safe place, a roof, something to eat. Everyone picks one move, and one spell is fresh again. Only one short rest between two full rests.',
      restores: ['rest', 'short rest'],
    },
    {
      id: 'long',
      label: 'Rest',
      help: 'A night in a safe place, with a roof and something to eat. All Hearts, all Stamina and all spells are back.',
      restores: ['rest', 'short rest', 'long rest'],
    },
  ],
  difficulties: [
    { label: 'Very easy', value: 3 },
    { label: 'Easy', value: 1 },
    { label: 'Normal', value: 0 },
    { label: 'Hard', value: -1 },
    { label: 'Very hard', value: -2 },
    { label: 'Almost impossible', value: -3 },
  ],
  actions: [
    { id: 'attack', name: 'Attack', summary: 'Roll your ability or lower, then roll damage.', text: 'Strength for heavy weapons, Agility for light ones, Perception for bows and slings. When it works, roll the die of your weapon. The foe takes off its Armour.' },
    { id: 'cast', name: 'Cast a spell', summary: 'Free once between two rests.', text: 'Roll Knowledge for arcane spells, Charisma for blessings and songs. Each spell is free once between two rests. After that it costs 1 Stamina each time. You can’t wear armour or a shield while you cast.' },
    { id: 'feat', name: 'Use a feat', summary: 'Your special moves.', text: 'Some cost Stamina. Some come on top of an attack, and some are your reaction. The text says which.' },
    { id: 'move', name: 'Move', summary: 'Up to Near, every turn.', text: 'You have one movement in every turn, next to your action. You can go up to Near.' },
    { id: 'dash', name: 'Dash', summary: 'Move twice.', text: 'Use your action to move a second time.' },
    { id: 'defend', name: 'Defend', summary: 'Your next dodge or parry is better.', text: 'Your next dodge or parry has advantage.' },
    { id: 'help', name: 'Help a friend', summary: '+1 on their next test.', text: 'Say how you help. Your friend has +1 on the test.' },
    { id: 'push', name: 'Push', summary: 'Move somebody out of the way.', text: 'Strength test. When it works, somebody who is not much bigger than you moves one distance back or falls over. Good near edges, holes and rivers.' },
    { id: 'wait', name: 'Wait', summary: 'Act later in the round.', text: 'Say what you are waiting for. When it happens, you act.' },
    { id: 'flee', name: 'Get away', summary: 'Leave the fight.', text: 'When everyone who can still walk is at the edge of the fight and wants to go, you go. Something you had to leave behind stays there.' },
    { id: 'dodge', name: 'Dodge', summary: 'Reaction: roll Agility.', text: 'When something attacks you, roll your Agility or lower, and it misses. You have one reaction between two of your turns.' },
    { id: 'parry', name: 'Parry', summary: 'Reaction: roll Strength.', text: 'With a weapon or a shield in your hand, roll your Strength or lower, and the attack bounces off. Rays, fire and falling mountains can’t be parried.' },
    { id: 'breathe', name: 'Spend Stamina', summary: 'Buy advantage.', text: 'Spend 1 Stamina before you roll, and the test has advantage.' },
  ],
};

const status = (id: string, name: string, summary: string, text: string, icon: string, color: string, good = false): Condition => ({ id, name, summary, text, icon, color, ...(good ? { good } : {}) });
const NOTE = ' It ends after a rest, or when somebody does something about it.';

/** One for each ability, and a few more. The names are the usual ones, the effects are ours. */
export const CONDITIONS: Condition[] = [
  status('wound', 'Wound', 'Strength and Agility tests have disadvantage.', 'You get one when you lose your last Heart. Tests with Strength and Agility have disadvantage. It ends after a full rest.', 'heart-crack', '#c23b4a'),
  status('knocked-out', 'Knocked out', 'You are out until somebody wakes you.', 'You can’t do anything. Any Heart you get back wakes you up. After the fight you wake by yourself with 1 Heart.', 'moon', '#4b4858'),
  status('weak', 'Weak', 'Strength tests have disadvantage.', `Your arms feel like wet rope. Strength tests have disadvantage.${NOTE}`, 'biceps-flexed', '#a0733c'),
  status('frozen', 'Frozen', 'Agility tests have disadvantage, and you move only half as far.', `Ice on your arms and legs. Agility tests have disadvantage, and your movement takes you only two or three steps. A fire ends it.`, 'snowflake', '#7cc4ea'),
  status('burning', 'Burning', 'You lose 1d4 Hearts at the start of your turn.', 'At the start of your turn you lose 1d4 Hearts, and Vitality tests have disadvantage. Water, sand or a roll on the ground (your action) ends it.', 'flame', '#f0641e'),
  status('blinded', 'Blinded', 'Perception tests have disadvantage.', 'You see almost nothing. Perception tests have disadvantage, and you can only aim at what is Close.', 'eye-off', '#33313d'),
  status('afraid', 'Afraid', 'Will tests have disadvantage, and you can’t go closer.', 'Will tests have disadvantage. You can’t go closer to what scares you. A friend can talk you out of it: Charisma test, their action.', 'ghost', '#8a6fd1'),
  status('confused', 'Confused', 'Knowledge tests have disadvantage.', 'Left is up. Knowledge tests have disadvantage. When you attack and miss, you hit whoever stands Close to the target instead.', 'shuffle', '#d8a02a'),
  status('silenced', 'Silenced', 'You can’t cast or sing. Charisma tests have disadvantage.', `No sound comes out. You can’t cast spells or sing, and Charisma tests have disadvantage.${NOTE}`, 'volume-x', '#5a7a9a'),
  status('marked', 'Marked', 'Stealth tests have disadvantage.', `You glow, smell or drip. Stealth tests have disadvantage, and everyone knows where you are.${NOTE}`, 'crosshair', '#e0508a'),
  status('held', 'Held', 'You can’t move until you break free.', 'Use your action to get out: Strength or Agility, whichever fits.', 'link', '#8a7a4a'),
  status('hidden', 'Hidden', 'Nobody knows where you are.', 'Foes can’t choose you as their target. It ends when you attack, make noise or step into the light.', 'eye-off', '#3f6b8c', true),
  status('guarding', 'On guard', 'Your next dodge or parry has advantage.', 'You used your action to defend. Your next dodge or parry has advantage.', 'shield', '#3f7fd8', true),
  status('blessed', 'Lucky star', 'Your next test has advantage.', 'Somebody or something is looking after you. Your next test has advantage.', 'sparkles', '#f2c14e', true),
];

export const GUIDE: Guide = {
  sections: [
    {
      id: 'one-die',
      title: 'One die, and low is good',
      body: 'Whenever something could go wrong, roll one d12. If it shows **your ability or less**, it works. An ability of 8 works two times out of three. A 1 is perfect, a 12 always goes wrong.',
      tryRoll: test('Climb the old wall', 'Agility', 8),
    },
    {
      id: 'advantage',
      title: 'Advantage',
      body: 'When things look good for you, roll two d12 and keep the **lower** one. When they look bad, keep the higher one. You can also pay 1 Stamina for advantage, before you roll.',
      tryRoll: test('Climb it with a rope', 'Agility', 8, { edge: 1 }),
    },
    {
      id: 'hearts',
      title: 'Hearts and Stamina',
      body: 'Hearts are how much you can take. Stamina is your breath for special moves. Both come back when you rest in a safe place. **Without Hearts you don’t die.** You get a Wound and roll Will: on a success you keep standing, otherwise you are knocked out until a friend helps you.',
      tryRoll: test('Stay on your feet', 'Will', 7, { rollType: 'last-stand' }),
    },
    {
      id: 'fight',
      title: 'A fight, step by step',
      body: '1. Everyone rolls a d12. The lowest goes first.\n2. On your turn: one movement and one action.\n3. When you hit, roll the die of your weapon. The foe takes off its Armour.\n4. Foes don’t roll to hit. They just do it, and **you** dodge or parry, once between two of your turns.',
      tryRoll: test('Swing the long sword', 'Strength', 9, { rollType: 'attack' }),
    },
    {
      id: 'foes',
      title: 'What foes do',
      body: 'Every foe has a short list of numbered actions. The Game Master rolls a d4 (or a d6 for the big ones) and does what it says there. That way nobody knows what comes next, not even the Game Master. A star means that it costs the foe Stamina.',
      tryRoll: spec({ label: 'What does it do?', gameId: GAME, rollType: 'monster-action', dice: [group(1, 4, 'gm')] }),
    },
    {
      id: 'elements',
      title: 'Elements',
      body: 'Eight elements stand in a circle, and each one beats the next: fire beats ice, ice beats wind, wind beats earth, earth beats darkness, darkness beats light, light beats thunder, thunder beats water, and water beats fire. A foe made of an element is not hurt by its own, takes half from the one it beats and **twice as much from the one that beats it**. The card of a foe counts more than the circle: our creatures of the night, for example, can’t stand light.\n\n*Without the book we could check only four of these eight steps: fire and ice, ice and wind, thunder and water, darkness and light. If yours says something else, choose half or double by hand.*',
    },
    {
      id: 'hope',
      title: 'Hope and Despair',
      body: 'Every region has a number for its Despair, from 3 to 5. Every quest you finish takes 1 away and gives each champion 1 to 3 Hope. **Four Hope are a new feat.** When the Despair of a region is 0, its people light their lamps again.',
    },
    {
      id: 'boon',
      title: 'The Boon',
      body: 'A Boon is one shining moment that you keep in your pocket. Spend it to turn a roll into a perfect one, to save a friend, or to get all your Stamina back. Nobody can hold more than one. At the start, one champion has one. Roll a die to see who.',
    },
    {
      id: 'camp',
      title: 'Making camp',
      body: 'A camp needs three things: a safe place, a roof and something to eat. With all three it is a full rest. With two it is a short rest. If you have a pot, throw in up to three ingredients. Everybody who eats gets what they do.',
    },
    {
      id: 'your-book',
      title: 'What is not in here',
      body: 'This game is not free to share, so nothing here is copied from the book. The Kin and Ways have their real names, and we describe them in our own words. **All feats, spells, items, foes and places in this app are our own.** If you have the book, type in what you use: write feats and spells into the creator, or add whole lists under Your own content. It stays on your device.',
    },
  ],
  glossary: [
    { term: 'Champion', meaning: 'A hero that one of the players plays.' },
    { term: 'Kin', meaning: 'Your people: cat folk, penguin folk and others.' },
    { term: 'Way', meaning: 'What you are good at. Other games call it a class.' },
    { term: 'Feat', meaning: 'Something special that you can do. You begin with one.' },
    { term: 'Hearts', meaning: 'How much you can take. 10 plus your Vitality.' },
    { term: 'Stamina', meaning: 'Your breath for special moves. You begin with 3.' },
    { term: 'Test', meaning: 'Roll a d12. Your ability or lower works.' },
    { term: 'Reaction', meaning: 'A dodge or a parry. You have one between two of your turns.' },
    { term: 'Threat', meaning: 'How dangerous a foe is. With 2 or more it has that many turns in a round.' },
    { term: 'Zin', meaning: 'The money.' },
    { term: 'Slot', meaning: 'Room for one thing. You have twice your Strength.' },
    { term: 'Durability', meaning: 'When a thing could break, roll a d12. Higher than its number and it breaks. Otherwise the number goes down by 1.' },
    { term: 'Boon', meaning: 'One perfect moment, saved for later.' },
    { term: 'Hope', meaning: 'What you get for finished quests. Four of them are a new feat.' },
    { term: 'Despair', meaning: 'How dark a region is. Quests make it smaller.' },
  ],
  playerTips: [
    'Look around first. Almost every fight here has a trick, and the room shows it to you.',
    'Spend your Stamina. It comes back, and it is no use in your pocket.',
    'Use a different spell every time. Each one is free once.',
    'Decide between dodge and parry before the Game Master says how much it hurts.',
    'Talk to foes. Some of them only want cheese.',
  ],
  gameMasterTips: [
    'Give every room one thing to use: a rope, a cliff, a river, a bell.',
    'Roll the action of a foe in the open. Everyone will watch the die.',
    'A weak spot is there to be found. If nobody sees it after two rounds, let it shine.',
    'Small foes come in groups, one for each champion. A big one comes with two small ones.',
    'When everyone is knocked out, they wake up somewhere worse. That is a story, not an end.',
    'End each evening with a locked door, a lit window or a name.',
  ],
  firstSession: [
    { title: 'Choose champions', body: 'Ten minutes. Take a Kin, a Way and the ready-made equipment. Everything else can wait.' },
    { title: 'Try the die', body: 'Everyone makes one test to show off: climb, sing, juggle, sneak. Now everybody knows the rules.' },
    { title: 'One question each', body: 'Why are you on the road? Whom in the group do you already know?' },
    { title: 'A village with a problem', body: 'Roll on the list of troubles, or let the well sing. Let them talk to three people.' },
    { title: 'A small fight', body: 'One small foe for each champion. Say out loud that dodging is always an option.' },
    { title: 'A camp', body: 'Fire, soup, a story. Let everyone pick a move for a short rest.' },
    { title: 'Something big with a weak spot', body: 'One big foe. Show the weak spot in the first round, in a small sentence.' },
    { title: 'Light a lamp', body: 'The village thanks you. Hope for everyone, one Despair less, and somewhere a second lamp goes out.' },
  ],
};

export { targets };
