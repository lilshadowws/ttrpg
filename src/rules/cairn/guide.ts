import type { Condition, Guide, PlayRules } from '../types';
import { damage, saveRoll } from './rolls';

/** Rules of the table and help for beginners. Adapted from Cairn, CC BY-SA 4.0, in our own words. */

const mark = (id: string, name: string, summary: string, text: string, icon: string, color: string, good = false): Condition => ({ id, name, summary, text, icon, color, ...(good ? { good } : {}) });

export const CONDITIONS: Condition[] = [
  mark('deprived', 'Deprived', 'You get nothing back until your need is met.', 'You lack something you can’t do without: food, sleep, warmth. You can’t get back HP or abilities. After the first day you also take one Fatigue each day.', 'utensils-crossed', '#a0733c'),
  mark('critical', 'Critical damage', 'You can only crawl. Without help you die within the hour.', 'Your HP was gone, the hit went to STR, and you failed the STR save. You can’t do anything but crawl. If somebody looks after you and you rest, you live. If not, you die within the hour.', 'heart-crack', '#c23b2e'),
  mark('fatigued', 'Fatigued', 'Every Fatigue fills one of your slots.', 'You get Fatigue from casting spells, from going hungry and from long marches. Each one fills a slot. When all your slots are full, your HP is 0. A night in a safe place takes them away.', 'battery-low', '#8a7a6a'),
  mark('impaired', 'Impaired', 'Your attacks do only a d4.', 'You fight from a weak position: through cover, with tied hands, half under water. Whatever your weapon is, roll a d4.', 'trending-down', '#6a7a9a'),
  mark('enhanced', 'Enhanced', 'Your attacks do a d12.', 'You have the upper hand: a helpless target, a daring move, a good plan. Whatever your weapon is, roll a d12.', 'trending-up', '#46a052', true),
  mark('paralyzed', 'Paralyzed', 'Your DEX is 0. You can’t move.', 'With DEX 0 you can’t move or act until it comes back. That takes a long rest, or something special.', 'lock', '#5a6b8c'),
  mark('delirious', 'Delirious', 'Your WIL is 0. You can’t act.', 'With WIL 0 you don’t know who or where you are, and can’t act until it comes back.', 'brain', '#8a6fd1'),
  mark('hidden', 'Hidden', 'Nobody knows where you are.', 'You can act before anybody notices, and an attack from here is usually enhanced.', 'eye-off', '#4a5a4f', true),
  mark('held', 'Held', 'Something has you.', 'You can’t leave this place until you are free. A STR save is the usual way.', 'link', '#a0733c'),
  mark('burning', 'On fire', 'd6 damage each round until it is out.', 'Take d6 damage each round. Water, sand or rolling on the ground puts it out and takes your action.', 'flame', '#f0641e'),
  mark('fleeing', 'Fleeing', 'Has failed a WIL save and wants to get away.', 'Foes make a WIL save when the first of them falls, and again when half of them are down. If they fail, they run. Heroes never have to.', 'footprints', '#c9a13c'),
  mark('dead', 'Dead', 'STR is 0.', 'At 0 STR a hero dies. Make a new one, or take over somebody who travels with you, and join in again right away.', 'skull', '#4b4858'),
];

export const PLAY: PlayRules = {
  turns: 'sides',
  turnHelp: 'The Warden says what the foes are about to do. Whoever wants to act before them makes a DEX save. Those who make it go first, then the foes, then everybody else.',
  grid: {
    feetPerSquare: 5,
    ranges: [
      { id: 'close', label: 'Close', feet: 5, help: 'Close enough for a sword.' },
      { id: 'near', label: 'One move', feet: 40, help: 'You get there and can still act.' },
      { id: 'far', label: 'Two moves', feet: 80, help: 'You get there, but that is your whole turn.' },
      { id: 'distant', label: 'Bowshot', feet: 200, help: 'Only for bows, crossbows and slings.' },
    ],
  },
  tableResources: [],
  rests: [
    { id: 'breather', label: 'Catch your breath', help: 'A few minutes and a drink of water. All HP come back. But time passes, and something may find you.', restores: ['rest', 'short rest', 'scene'] },
    { id: 'night', label: 'Sleep in a safe place', help: 'A whole night with a roof or a good watch. HP comes back, and all Fatigue goes away.', restores: ['rest', 'short rest', 'long rest', 'scene', 'day', 'dawn'] },
    { id: 'week', label: 'A week with a healer', help: 'Lost STR, DEX and WIL come back.', restores: ['rest', 'short rest', 'long rest', 'scene', 'day', 'dawn'] },
  ],
  turnStart: ['Say what the foes are about to do before anybody rolls.', 'Move up to 40 ft and do one thing.'],
  difficulties: [],
  actions: [
    { id: 'attack', name: 'Attack', summary: 'Roll the die of your weapon. It always hits.', text: 'Roll the die of your weapon and take off the Armor of the target. The rest comes off its HP. If several of you attack the same target, all roll and only the highest die counts.' },
    { id: 'move', name: 'Move', summary: 'Up to 40 ft, and then do something.', text: 'You can move up to 40 ft and take one action. If you use the action for moving, it is 80 ft.' },
    { id: 'cast', name: 'Read a spell', summary: 'It works. One Fatigue fills a slot.', text: 'Hold the spellbook in both hands and read it aloud. The spell works, and you take one Fatigue. When you are in danger or deprived, the Warden may ask for a WIL save. If you fail, something goes wrong that is as big as the spell.' },
    { id: 'scroll', name: 'Read a scroll', summary: 'Once, and without Fatigue.', text: 'Works like a spellbook, but it costs no Fatigue, and the scroll is gone afterwards.' },
    { id: 'trick', name: 'Try something clever', summary: 'Oil, ropes, doors, a good lie.', text: 'Say what you do. If it is risky, make a save. If it just makes sense, it works. An attack that follows from it may be enhanced: a d12, whatever your weapon.' },
    { id: 'help', name: 'Look after somebody', summary: 'Keeps a friend with critical damage alive.', text: 'Somebody with critical damage dies within the hour. When you look after them and they can rest, they live.' },
    { id: 'retreat', name: 'Run', summary: 'A DEX save, and a place to run to.', text: 'Running from a bad situation takes a DEX save and a safe place to go. It is not a shame. It is how heroes get old.' },
  ],
};

export const GUIDE: Guide = {
  sections: [
    { id: 'idea', title: 'What this game is about', body: 'A dark, strange wood, full of ruins, treasure and folk who were here before you. You are ordinary people with a rope, a torch and a plan. The plan matters most: a clever idea beats a good sword.\n\nThere are no classes and no levels. **You are what you carry**, and you have ten slots for it.' },
    { id: 'save', title: 'The only roll you need', body: 'When something is risky, the Warden asks for a **save**. Roll a d20. If it shows your ability **or less**, you make it. So low is good. A 1 always works, and a 20 never does.\n\n- **STR**: lift, break, hold on, stand poison.\n- **DEX**: dodge, climb, sneak, be first.\n- **WIL**: talk, lie, scare, stay calm, control magic.', tryRoll: saveRoll('Climb out of the well', 'DEX', 12) },
    { id: 'no-roll', title: 'When you don’t roll', body: 'Most of the time. If an idea makes sense and there is time and the right tool, it just works. Ask questions: the Warden tells you what you see, and doesn’t hide traps behind a roll. Danger is announced. It is up to you what you do about it.' },
    { id: 'fight', title: 'Fights: nobody misses', body: 'There is **no roll to hit**. Roll the die of your weapon. Take off the Armor of the target. The rest comes off its **Hit Protection** (HP).\n\nHP is not blood. It is luck and quick feet, and it comes back after a few minutes of rest.', tryRoll: damage('Sword', [8]) },
    { id: 'critical', title: 'When it gets serious', body: 'When your HP is gone, the rest of the hit comes off your **STR**. Then make a STR save with what is left. If you fail, that is **critical damage**: you can only crawl, and you need help within the hour.\n\nIf a hit takes your HP to **exactly 0**, you get a scar instead. Look it up in the table: scars hurt, but they also change you, sometimes for the better.' },
    { id: 'better', title: 'Fight unfairly', body: 'With the upper hand your attack is **enhanced**: a d12, whatever the weapon. From a bad position it is **impaired**: only a d4. So push the shelf over, use the oil, wait until it sleeps.\n\nWhen several of you attack the same target, everybody rolls and only the **highest** die counts.' },
    { id: 'magic', title: 'Anybody can do magic', body: 'A spellbook holds one spell and fills one slot. Hold it in both hands, read it aloud, and it works. Then you take one **Fatigue**, which fills another slot until you have slept in a safe place. That is all. Finding the books is the hard part.' },
    { id: 'slots', title: 'Ten slots', body: 'Most things take one slot, bulky ones take two. Fatigue takes slots as well. When everything is full, your HP is 0. So leave the ladder at the entrance, or bring a cart, a mule or somebody who carries things for money.' },
  ],
  glossary: [
    { term: 'Warden', meaning: 'The person who runs the game: describes the world and plays everybody you meet.' },
    { term: 'Save', meaning: 'A d20 roll. Your ability or less, and you make it.' },
    { term: 'HP', meaning: 'Hit Protection. How long you can avoid real harm. Not your health.' },
    { term: 'STR, DEX, WIL', meaning: 'Strength, Dexterity and Willpower. The only three abilities.' },
    { term: 'Armor', meaning: 'Comes off every hit. Never more than 3.' },
    { term: 'Bulky', meaning: 'Takes two slots and usually both hands.' },
    { term: 'Fatigue', meaning: 'Tiredness that fills a slot. Gone after a night in a safe place.' },
    { term: 'Deprived', meaning: 'You lack food, sleep or warmth, and get nothing back until you have it.' },
    { term: 'Enhanced', meaning: 'An attack with the upper hand. Always a d12.' },
    { term: 'Impaired', meaning: 'An attack from a bad position. Always a d4.' },
    { term: 'Blast', meaning: 'Hits everybody in the area. Roll for each of them.' },
    { term: 'Detachment', meaning: 'A crowd that fights as one. One attacker does only a d4 to it, except with a blast.' },
    { term: 'Critical damage', meaning: 'You are down, can only crawl, and need help within the hour.' },
    { term: 'Scar', meaning: 'What stays when a hit takes you to exactly 0 HP.' },
    { term: 'Relic', meaning: 'A magic thing with a few uses. It tells you, or somebody does, how to fill it again.' },
  ],
  playerTips: [
    'Ask a lot of questions. What does it smell like? Where does the draft come from? The answers are free.',
    'Talk before you fight. Most creatures want something, and it is not always you.',
    'Use your things. A bag of marbles has won more fights than a sword.',
    'Run early. If you only run when you have to, it is too late.',
    'Your hero may die. That is part of the story, and a new one is ready in five minutes.',
  ],
  gameMasterTips: [
    'Tell them about danger before it hits: scratches on the floor, a smell, bones in a row. Then what happens is their choice.',
    'Give them everything they could know. A secret that nobody finds is wasted.',
    'Don’t ask for a save when nothing interesting happens if it fails.',
    'When you don’t know what happens, throw the Die of Fate: 4 or more is good for the heroes.',
    'Foes want to live. Let them make a WIL save when the first of them falls, and let them run, bargain or give up.',
    'Never plan how it ends. Prepare a place, some people and what they want.',
  ],
  firstSession: [
    { title: 'Make heroes', body: 'Ten minutes. Background, three abilities, Hit Protection, a set of gear. Take the traits as they come. A flabby, elegant gravedigger is exactly right.' },
    { title: 'Ask why they are on the road', body: 'Each hero has a misfortune. One sentence about it from everybody is enough.' },
    { title: 'Begin in front of the door', body: 'No tavern today. They stand in front of the ruin, it is getting dark, and something in there is singing.' },
    { title: 'Let them try things', body: 'Ask “What do you do?” and give an honest answer. The first save should come from something funny, not from something deadly.' },
    { title: 'One short fight', body: 'Three rounds are long in this game. Show how quickly HP goes and how quickly it comes back.' },
    { title: 'Bring something home', body: 'A spellbook, a relic or a story. Ask everybody what their hero would tell about this in the inn.' },
  ],
};
