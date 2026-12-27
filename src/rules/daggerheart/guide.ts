import type { Guide } from '../types';
import { duality, traitRoll } from './rolls';
import { group, spec } from '../shared/roll';

/** Beginner help in our own words. */
export const GUIDE: Guide = {
  sections: [
    {
      id: 'what',
      title: 'What you do in this game',
      body: 'You and your friends tell a fantasy story together. Each player is one hero. One person, the Game Master, plays everybody else and describes the world. You say what your hero tries. When it could go either way, you roll dice.',
    },
    {
      id: 'roll',
      title: 'The one roll you need to know',
      body: 'Take two twelve-sided dice in different colours. One is **Hope**, the other is **Fear**. Roll both, add them together and add one of your traits. If you reach the Difficulty, it works.\n\nThen look at which die is higher. If Hope is higher, you gain a Hope to spend later. If Fear is higher, the Game Master gains a Fear and something gets harder. Both the same is a critical success, always.',
      tryRoll: traitRoll('Climb the wall', [{ label: 'Agility', value: 2 }], { target: { label: 'Difficulty', value: 12 } }),
    },
    {
      id: 'hope',
      title: 'Spend your Hope',
      body: 'You begin with 2 Hope and can hold 6. Don’t save it. Spend 1 to help a friend, or to use one of your Experiences. Spend 3 for the special Hope feature of your class, or for a tag team with a friend. You get more all the time.',
    },
    {
      id: 'hit',
      title: 'When you get hit',
      body: 'The Game Master rolls a d20 against your **Evasion**. If it hits, you are told a damage number. Compare it with your two **thresholds**:\n\n- below Major: mark 1 Hit Point\n- Major or more: mark 2\n- Severe or more: mark 3\n\nYou can mark one **Armor Slot** to make it one step lighter. You mark boxes, you never subtract big numbers.',
      tryRoll: spec({ label: 'A bandit attacks you', gameId: 'daggerheart', rollType: 'gm', dice: [group(1, 20, 'gm')], parts: [{ label: 'Attack', value: 1 }], target: { label: 'Evasion', value: 10 } }),
    },
    {
      id: 'spotlight',
      title: 'Whose turn is it?',
      body: 'Nobody has a fixed turn. Say what you do when it makes sense, and look around for someone who has not acted in a while. When a roll fails or comes with Fear, the Game Master takes over for a moment. Then it is back to you.',
    },
    {
      id: 'cards',
      title: 'Your cards',
      body: 'Your class gives you two domains, and each domain is a small deck of powers. You begin with two cards. You can have five ready at a time, called your loadout. The rest wait in your vault. You can swap cards for free when you rest.',
    },
    {
      id: 'experiences',
      title: 'Experiences instead of skills',
      body: 'There is no list of skills. You write down two things your hero has lived through, such as "Grew Up on a Fishing Boat". Whenever that helps, spend a Hope and add +2. Choose something specific, with a story in it.',
    },
    {
      id: 'stress',
      title: 'Stress',
      body: 'Stress is how much your hero can take before it gets too much. Many powers cost Stress. When all your boxes are full, everyone has an easier time hitting you, and more Stress turns into lost Hit Points. Clear it when you rest.',
    },
  ],
  glossary: [
    { term: 'Duality dice', meaning: 'Two d12 in different colours, one for Hope and one for Fear.' },
    { term: 'Difficulty', meaning: 'The number you have to reach. Enemies have a Difficulty too: it is how hard they are to hit.' },
    { term: 'Hope', meaning: 'Points you spend on help, Experiences and special moves. You can hold 6.' },
    { term: 'Fear', meaning: 'Points the Game Master spends on extra moves. They can hold 12.' },
    { term: 'Evasion', meaning: 'How hard you are to hit. Enemies must reach it with their attack roll.' },
    { term: 'Thresholds', meaning: 'Two numbers, Major and Severe, that tell you how many Hit Points a hit costs.' },
    { term: 'Armor Slot', meaning: 'A box you mark to make one hit lighter. You clear them when you rest.' },
    { term: 'Proficiency', meaning: 'How many damage dice you roll with your weapon.' },
    { term: 'Domain card', meaning: 'A power from one of the two domains of your class.' },
    { term: 'Loadout and vault', meaning: 'The five cards you can use now, and the ones that wait.' },
    { term: 'Recall cost', meaning: 'How much Stress it takes to swap a card in outside of a rest.' },
    { term: 'Spellcast trait', meaning: 'The trait you add when a card asks for a Spellcast Roll. Your subclass decides which one.' },
    { term: 'Experience', meaning: 'A short line about your past that adds a bonus when it fits.' },
    { term: 'Tier', meaning: 'A group of levels: 1, 2 to 4, 5 to 7 and 8 to 10.' },
    { term: 'Spotlight', meaning: 'Whoever the story is about right now.' },
    { term: 'Countdown', meaning: 'A die that ticks down with every roll. Something happens at zero.' },
    { term: 'Adversary', meaning: 'Anyone or anything you fight.' },
    { term: 'Reaction roll', meaning: 'A roll to avoid something. It gives no Hope and no Fear.' },
  ],
  playerTips: [
    'Say "with Hope" or "with Fear" out loud together with your total.',
    'Spend Hope early. A hero at 6 Hope is wasting some.',
    'Moving up to Close range is free with any roll, so describe where you go.',
    'Mark Armor Slots from the first hit on. They come back when you rest.',
    'Ask another player a question now and then. Their answer often becomes the best scene of the evening.',
    'Failing is never "nothing happens". Expect the scene to change.',
  ],
  gameMasterTips: [
    'Spend your Fear. It comes back faster than you think, and saving it makes fights flat.',
    'Start with one enemy type that hits hard and one that is easy to beat in groups.',
    'On a success with Fear, give the player what they wanted and add a cost.',
    'Only ask for a roll when both outcomes are interesting.',
    'After your move, hand the spotlight to the quietest player by name.',
    'Begin a new campaign with 1 Fear for each player, so you have something to work with.',
    'Use a countdown for anything that is on its way: a ritual, a flood, the guards.',
  ],
  firstSession: [
    { title: 'Talk before you play (20 minutes)', body: 'What kind of story do you want? What should stay out of it? Agree on a signal that stops a scene, no questions asked.' },
    { title: 'Make heroes together (40 minutes)', body: 'Everyone picks a class first and says it out loud, so the group fits. The quick build gives you a complete hero that you can still change.' },
    { title: 'Connect them (10 minutes)', body: 'Each player asks one other player a connection question. Write the answers down.' },
    { title: 'Start in the middle (5 minutes)', body: 'Begin with something already happening: a wagon with a broken wheel, a stranger at the door, a festival that goes wrong.' },
    { title: 'Practise the dice (10 minutes)', body: 'Let every player make one harmless roll. Explain Hope and Fear with their results.' },
    { title: 'One small fight (40 minutes)', body: 'A few weak enemies and one strong one are enough. Show the thresholds with the first hit.' },
    { title: 'Rest and talk (10 minutes)', body: 'Take a short rest, choose two moves each and let the heroes talk by the fire.' },
    { title: 'End with a question', body: 'Stop when something new appears. Ask what everybody wants to do next, and you have the start of your next evening.' },
  ],
};

export const EXAMPLE_ROLL = { dice: duality() };
