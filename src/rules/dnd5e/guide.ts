import type { GameId, Guide, PlayRules } from '../types';
import { d20Roll, DIFFICULTIES, diceRoll } from './core';
import type { Hero } from './hero';

/** How to play, in our own words. The two editions differ in a few places only. */

const action = (id: string, name: string, summary: string, text: string) => ({ id, name, summary, text });

export function playRules(year: Hero['year'], gameId: GameId): PlayRules {
  const now = year === '2024';
  return {
    turns: 'initiative',
    turnHelp:
      'Everyone rolls initiative, and the highest number goes first. On your turn you can move and take one action. Some features and spells also give you a Bonus Action. Between your turns you have one Reaction.',
    initiative: d20Roll(gameId, 'initiative', 'Initiative', []),
    initiativeOrder: 'high',
    grid: {
      feetPerSquare: 5,
      ranges: [
        { id: 'reach', label: 'Next to you', feet: 5, help: 'Swords, fists and touch.' },
        { id: 'move', label: 'One move', feet: 30, help: 'Most people can walk this far in a turn.' },
        { id: 'short', label: 'Short range', feet: 60, help: 'Many spells, and a thrown javelin with bad luck.' },
        { id: 'long', label: 'Long range', feet: 120, help: 'Fire Bolt, crossbows and warning shouts.' },
        { id: 'far', label: 'Far away', feet: 600, help: 'Only a longbow gets there, with Disadvantage.' },
      ],
    },
    tableResources: [],
    rests: [
      {
        id: 'short',
        label: 'Short Rest',
        help: 'An hour of sitting, eating and bandaging. You may spend Hit Dice to get Hit Points back. Some features are ready again.',
        restores: ['rest', 'short rest'],
      },
      {
        id: 'long',
        label: 'Long Rest',
        help: now
          ? 'Eight hours, most of them asleep. All Hit Points, all Hit Dice and all spell slots are back. Once a day.'
          : 'Eight hours, most of them asleep. All Hit Points and spell slots are back, and half of your Hit Dice. Once a day.',
        restores: ['rest', 'long rest', 'day', 'dawn'],
      },
    ],
    turnStart: [
      'At 0 Hit Points? Roll a death save.',
      'Does something hurt you or end now? Look at your conditions and spells.',
      'A monster whose best attack is used up rolls a d6 to see if it is ready again.',
      'A legendary monster has all its legendary actions back when its turn begins.',
    ],
    difficulties: DIFFICULTIES,
    actions: [
      action('attack', 'Attack', 'Roll a d20 and try to reach their Armor Class.', 'Choose somebody within reach or range, roll the attack from your sheet, and compare it with their Armor Class. When you hit, roll the damage. From level 5 on, many classes attack twice with one action.'),
      now
        ? action('magic', 'Magic', 'Cast a spell or use a magic item.', 'Most spells take your action. Spells with a level use up a slot, cantrips don’t. You can use only one spell slot in a turn.')
        : action('cast', 'Cast a spell', 'Cantrips are free, the others cost a slot.', 'Most spells take your action. When you cast one as a Bonus Action, the only other spell in that turn can be a cantrip with your action.'),
      action('dash', 'Dash', 'Move twice as far.', 'You may move your Speed a second time in this turn.'),
      action('disengage', 'Disengage', 'Walk away without being hit.', 'For the rest of the turn nobody gets a free attack when you leave their reach.'),
      action('dodge', 'Dodge', 'Be hard to hit.', 'Until your next turn, attacks against you have Disadvantage, and you have Advantage on Dexterity saves. Not while you can’t move or act.'),
      action('help', 'Help', 'Give a friend Advantage.', 'Your friend has Advantage on their next roll for something you help with, or on their next attack against a foe next to you.'),
      action('hide', 'Hide', 'Disappear behind something.', now ? 'You need good cover or darkness. Roll Stealth against DC 15. When it works, you count as Invisible until you attack, make noise or are found.' : 'You need something to hide behind. Roll Stealth against what the others notice. When it works, your next attack has Advantage.'),
      ...(now
        ? [
            action('influence', 'Influence', 'Ask, charm, threaten or trick.', 'Say what you want from them. If they might do it, roll Persuasion, Deception, Intimidation, Performance or Animal Handling, usually against DC 15.'),
            action('search', 'Search', 'Look, listen, sense.', 'Perception for what is hidden, Insight for what somebody feels, Medicine for what is wrong with them, Survival for tracks.'),
            action('study', 'Study', 'What do you know about this?', 'Arcana for magic, History for the past, Investigation for traps and clues, Nature for beasts and plants, Religion for gods and undead.'),
            action('utilize', 'Utilize', 'Use a thing that needs your full attention.', 'Drinking a potion is a Bonus Action. A small thing, such as opening a door or drawing a weapon, is free once a turn. For everything beyond that you use this action.'),
          ]
        : [
            action('search', 'Search', 'Look for something.', 'Perception for what is hidden, Investigation for what it means.'),
            action('use', 'Use an object', 'Use a thing that needs your full attention.', 'A small thing, such as opening a door or drawing a sword, is free once a turn. Drinking a potion takes your action.'),
          ]),
      action('ready', 'Ready', 'Wait for the right moment.', 'Say what you are waiting for and what you will do then. When it happens, you may do it as your Reaction.'),
      action('grapple', 'Grab or push', 'Instead of an attack.', now ? 'Use an unarmed strike. They roll a Strength or Dexterity save against 8 plus your Strength plus your Proficiency Bonus. If they fail, you hold them, push them 5 feet away or knock them over.' : 'Roll Athletics against their Athletics or Acrobatics. If you win, you hold them. Or you push them 5 feet away or knock them over.'),
      action('bonus', 'Bonus Action', 'Only when something gives you one.', 'A second light weapon, Healing Word, a rogue’s Cunning Action. You have at most one in each turn.'),
      action('reaction', 'Reaction', 'One between two of your turns.', 'Most often an opportunity attack: when a foe walks out of your reach, you may hit once. Some spells, such as Shield, are Reactions too.'),
      action('improvise', 'Anything else', 'Say what you want to do.', 'Swing from the lamp, tip over the table, talk to the dragon. Your Dungeon Master says what to roll.'),
    ],
  };
}

export function guide(year: Hero['year'], gameId: GameId): Guide {
  const now = year === '2024';
  return {
    sections: [
      {
        id: 'one-die',
        title: 'One die decides',
        body: 'When something could go wrong, roll a d20, add the number from your sheet, and tell the Dungeon Master what you got. If you reach the difficulty, it works. 10 is easy, 15 is a real task, 20 is hard.',
        tryRoll: d20Roll(gameId, 'check', 'Climb the old wall', [{ label: 'Strength', value: 3 }, { label: 'Proficiency', value: 2 }], { target: { label: 'DC', value: 15 } }),
      },
      {
        id: 'advantage',
        title: 'Advantage and Disadvantage',
        body: 'When things look good for you, roll two d20 and keep the **higher** one. When they look bad, keep the lower one. It never adds up: three reasons for Advantage are still two dice, and one of each cancel out.',
        tryRoll: { ...d20Roll(gameId, 'check', 'Sneak past the sleeping guard', [{ label: 'Dexterity', value: 2 }, { label: 'Proficiency', value: 2 }], { die: { count: 2, keep: { mode: 'highest', count: 1 } }, target: { label: 'DC', value: 12 } }) },
      },
      {
        id: 'sheet',
        title: 'What the numbers mean',
        body: 'Six **abilities** say what you are good at. The small number with a plus or minus is the one you add to your dice. When you are trained in something, you also add your **Proficiency Bonus**. The app has already added everything up, so you only have to press the button.',
      },
      {
        id: 'turn',
        title: 'Your turn in a fight',
        body: '1. Move up to your Speed. One square is 5 feet. You can split it up before and after your action.\n2. Take **one action**: attack, cast, dash, dodge, help or whatever you can think of.\n3. If something on your sheet says “Bonus Action”, you can do that too.\n4. Say that you are done. A **Reaction** is for later, when it is somebody else’s turn.',
      },
      {
        id: 'hit',
        title: 'Hitting and hurting',
        body: 'Roll a d20 plus your attack bonus. If you reach the **Armor Class** of your target, you hit. Then roll the damage. A 20 on the die always hits, and you roll all damage dice twice. A 1 always misses.',
        tryRoll: d20Roll(gameId, 'attack', 'Swing the longsword', [{ label: 'Strength', value: 3 }, { label: 'Proficiency', value: 2 }], { target: { label: 'AC', value: 13 } }),
      },
      {
        id: 'down',
        title: 'When you go down',
        body: 'At 0 Hit Points you fall unconscious. At the start of each of your turns you roll a **death save**: 10 or more is good. Three good ones and you are stable, three bad ones and you die. Any healing at all wakes you up at once, so a friend with a potion is worth more than a hero with a sword.',
        tryRoll: d20Roll(gameId, 'death-save', 'Death save', [], { target: { label: 'DC', value: 10 } }),
      },
      {
        id: 'spells',
        title: 'Spells',
        body: '**Cantrips** are free, as often as you like. All other spells use up a **slot** of their level or higher. When your slots are gone, you need a rest. Some spells need your **concentration**: you can only hold one of them, and when you are hurt you roll to keep it.',
        tryRoll: diceRoll(gameId, 'damage', 'Fire Bolt', '1d10', [], 'fire'),
      },
      {
        id: 'rest',
        title: 'Resting',
        body: now
          ? 'A **Short Rest** is an hour: spend Hit Dice to heal. A **Long Rest** is a night: everything is back. Don’t rest after every fight, or the story falls asleep with you. Two or three fights between two nights feel right.'
          : 'A **Short Rest** is an hour: spend Hit Dice to heal. A **Long Rest** is a night: Hit Points and spells are back, and half of your Hit Dice. Don’t rest after every fight, or the story falls asleep with you.',
      },
      ...(now
        ? [
            {
              id: 'mastery',
              title: 'Tricks with weapons',
              body: 'In the 2024 rules every weapon has a **mastery**, a small trick: a greataxe can hit a second foe, a mace makes the next attack against you worse. Barbarians, fighters, paladins, rangers and rogues know some of them. The trick stands next to the attack on your sheet.',
            },
          ]
        : [
            {
              id: 'inspiration',
              title: 'Inspiration',
              body: 'When you play your hero really well, even when it is bad for you, your Dungeon Master can give you **Inspiration**. Spend it for Advantage on any roll. You can also give it to a friend who deserves it.',
            },
          ]),
      {
        id: 'included',
        title: 'What is in here, and what is not',
        body: `This is everything the publisher gives away for free: twelve classes with one subclass each, ${now ? 'nine species, four backgrounds' : 'nine peoples, one background'}, all basic spells, gear, magic items and more than 300 monsters. We added a few backgrounds of our own. Subclasses, spells and monsters from the printed books are not free to share. If you own them, type in the ones you use under Your own content.`,
      },
    ],
    glossary: [
      { term: 'Ability', meaning: 'One of the six numbers that say what you are like: Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma.' },
      { term: 'Modifier', meaning: 'What an ability adds to your dice. 10 or 11 adds nothing, every two points above that add 1.' },
      { term: 'Proficiency Bonus', meaning: 'What you add when you are trained in something. +2 at the start, +6 at the end.' },
      { term: 'Skill', meaning: 'Something you can learn, such as Stealth. It belongs to an ability.' },
      { term: 'Expertise', meaning: 'You add your Proficiency Bonus twice.' },
      { term: 'DC', meaning: 'Difficulty Class: the number you have to reach.' },
      { term: 'Armor Class (AC)', meaning: 'The number an attack has to reach to hit you.' },
      { term: 'Hit Points (HP)', meaning: 'How much you can take before you fall.' },
      { term: 'Temporary Hit Points', meaning: 'Extra points on top. They go first, and two sources don’t add up.' },
      { term: 'Hit Dice', meaning: 'Dice that you spend in a Short Rest to heal. One for each level.' },
      { term: 'Saving throw', meaning: 'A roll to get away from a spell, a trap or poison.' },
      { term: 'Initiative', meaning: 'The roll that decides who acts first in a fight.' },
      { term: 'Round', meaning: 'Everybody has had one turn. About six seconds in the story.' },
      { term: 'Cantrip', meaning: 'A small spell that never runs out.' },
      { term: 'Spell slot', meaning: 'What you pay for a spell. Bigger slots, bigger spells.' },
      { term: 'Concentration', meaning: 'Holding a spell that goes on. Only one at a time.' },
      { term: 'Ritual', meaning: 'A spell that you can cast without a slot if you take ten minutes longer.' },
      { term: 'Attunement', meaning: 'A bond with a magic item. You can have three.' },
      { term: 'Challenge Rating (CR)', meaning: 'How dangerous a monster is. CR 3 is a fair fight for four heroes of level 3.' },
      { term: 'Resistance', meaning: 'You take only half the damage of that kind.' },
      { term: 'Critical hit', meaning: 'A 20 on the die: all damage dice are rolled twice.' },
      { term: 'Opportunity attack', meaning: 'One free hit when somebody walks out of your reach.' },
      ...(now ? [{ term: 'Bloodied', meaning: 'Somebody who has lost half of their Hit Points or more.' }, { term: 'Weapon Mastery', meaning: 'The special trick of a weapon, if you know it.' }] : []),
      { term: 'Dungeon Master (DM)', meaning: 'The person who describes the world, plays the monsters and has the last word about rules.' },
    ],
    playerTips: [
      'Say what you do, not which rule you use. “I throw the soup at him” is a perfect turn.',
      'Know one thing to do in a fight and one thing to do in a talk. The rest comes by itself.',
      'Think about your turn while the others play theirs. That alone makes fights twice as fast.',
      'Ask the others things. “What does your dwarf think about this?” is the best line in the game.',
      'Healing potions are for now, not for the end of the campaign.',
      'Failing is part of the story. The best evenings begin with a 1.',
      'Not sure about a rule? Ask once, take the answer, look it up afterwards.',
    ],
    gameMasterTips: [
      'Only ask for a roll when both success and failure would be interesting.',
      'Prepare people and places, not a plot. The players will not do what you thought.',
      'Let everybody shine once in an evening. Look at the sheets: who is good at what?',
      'Give the difficulty as 10, 15 or 20 and go on. Nobody will ever know if it should have been 14.',
      'A fight needs a goal besides winning: close the gate, save the miller, get out before the roof falls.',
      'Half of the monsters should run away or give up. It is faster, and it makes them people.',
      'Describe with two senses. The smell of a cellar does more than its size in feet.',
      'When the pace drops, something comes through the door.',
      'Ask at the end: what was the best moment? Do more of that next time.',
    ],
    firstSession: [
      { title: 'Before you begin', body: 'Agree on what kind of story you want, and what should not come up at all. Three sentences are enough. Everyone needs a hero of level 1. The ready ones are fine.' },
      { title: 'Who are you?', body: 'Go around the table. Name, what people notice first, and one thing you are bad at. Then everybody says how they know the person on their left.' },
      { title: 'Begin in the middle', body: 'Not in a tavern. The bridge is burning, the wagon is stuck, somebody screams. Ask one of them: what do you do?' },
      { title: 'One roll each', body: 'Set up something small for each of them in the first half hour, so that everyone has thrown the d20 once before it matters.' },
      { title: 'One fight', body: 'Something simple: as many foes as heroes, all of the same kind. Go through the turns slowly. Everybody helps everybody.' },
      { title: 'A decision', body: 'Two ways to go on, both with a price. Let them talk. Don’t help.' },
      { title: 'End with a question', body: 'Stop when something new appears: a light in the tower, a letter with their names on it. Then ask who has time next week.' },
    ],
  };
}
