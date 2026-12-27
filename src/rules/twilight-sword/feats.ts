import type { RuleOption } from '../types';
import { option } from './make';

/** Numbers that a feat changes. */
export interface Bonus {
  hearts?: number;
  stamina?: number;
  armour?: number;
  /** Armour while you wear none. */
  hide?: number;
  dodge?: number;
  parry?: number;
  slots?: number;
  stealth?: number;
  attack?: number;
  damage?: number;
}

export interface FeatRoll {
  label: string;
  dice: string; // "2d6"
  type?: string;
  heal?: boolean;
  /** Tests this ability instead of rolling dice for damage. */
  test?: string;
  edge?: number;
}

export interface FeatData {
  way: string; // "any" for everybody
  cost: number;
  bonus?: Bonus;
  roll?: FeatRoll;
  uses?: { max: number; per: string };
  spells?: Partial<Record<'arcane' | 'blessing' | 'song', number>>;
  /** Asks for one more choice in the creator. */
  ask?: 'ability' | 'way' | 'animal' | 'magic';
  edge?: Record<string, number>;
}

/** Feats that every champion can take are in the way "any". */
const TABLE: Record<string, [id: string, name: string, cost: number, summary: string, text: string, data?: Omit<FeatData, 'way' | 'cost'>][]> = {
  blade: [
    ['follow-through', 'Follow through', 1, 'Beat one foe, hit the next.', 'When a foe falls to your weapon, take a few steps and attack another one right away.'],
    ['reading-the-blow', 'Reading the blow', 0, 'You parry better.', 'You have +1 when you parry.', { bonus: { parry: 1 } }],
    ['arc-of-steel', 'Arc of steel', 1, 'One swing for everyone around you.', 'Attack everyone who is Close to you. Roll the attack once and the damage once.'],
    ['answer-in-kind', 'Answer in kind', 1, 'Hit back after a parry.', 'When your parry works, deal the damage of your weapon to whoever attacked you.'],
    ['first-step', 'First step', 0, 'You are ready before the others.', 'Roll for who goes first with advantage.', { edge: { initiative: 1 } }],
    ['heavy-hand', 'Heavy hand', 1, 'One hit that really counts.', 'Before you roll the damage of a weapon, say so and roll its die twice. Add both up.'],
    ['crescent', 'Crescent of light', 1, 'Your swing flies.', 'While you have all your Hearts, your swing can send a crescent of light through the air. It hits the first thing in its way, up to Far.', { roll: { label: 'Crescent of light', dice: '1d8', type: 'light' } }],
  ],
  light: [
    ['warm-hands', 'Warm hands', 1, 'Give somebody a few Hearts back.', 'Touch someone, or yourself. They get 1d6 Hearts back.', { roll: { label: 'Warm hands', dice: '1d6', heal: true } }],
    ['lantern-heart', 'Lantern heart', 0, 'You can shine.', 'Whenever you like, light comes from you and reaches up to Near. Foes that hate the light don’t come Close to you of their own free will.'],
    ['on-your-feet', 'On your feet', 1, 'A friend stays awake.', 'When a friend who is Near loses the last Heart, call their name. They stay awake without a test.'],
    ['dawn-shield', 'Shield of dawn', 1, 'Take the edge off a hit.', 'When a friend who is Near gets hurt, take 1d6 off the damage. This is your reaction.', { roll: { label: 'Shield of dawn', dice: '1d6' } }],
    ['oath', 'An oath to someone', 0, 'Better at protecting one person.', 'Name one person. You have +1 on every test that keeps them safe. You can name another one after a rest.'],
    ['burning-bright', 'Burning bright', 1, 'Your weapon carries light.', 'When you hit with a weapon, add 1d6 light damage.', { roll: { label: 'Burning bright', dice: '1d6', type: 'light' } }],
    ['one-more-blessing', 'One more blessing', 0, 'You know one more blessing.', 'Choose one more blessing.', { spells: { blessing: 1 } }],
  ],
  magic: [
    ['one-more-page', 'One more page', 0, 'You know one more arcane spell.', 'Choose one more arcane spell.', { spells: { arcane: 1 } }],
    ['quick-tongue', 'Quick tongue', 1, 'Cast while you walk.', 'Once in a fight you can cast a spell with your movement and still have your action.', { uses: { max: 1, per: 'scene' } }],
    ['wide-words', 'Wide words', 1, 'Your spell reaches farther.', 'A spell reaches one step farther than it says: from Close to Near, or from Near to Far.'],
    ['echo', 'Echo', 0, 'A perfect spell stays with you.', 'When you roll a 1 to cast a spell, it doesn’t count as used.'],
    ['runes-on-skin', 'Runes on your skin', 0, 'Armour without armour.', 'While you wear no armour you have 1 Armour.', { bonus: { hide: 1 } }],
    ['ask-the-stones', 'Ask the stones', 0, 'One honest answer about magic.', 'Ask the Game Master one question about the magic of a place or a thing. The answer is true.', { uses: { max: 1, per: 'long rest' } }],
    ['overload', 'Overload', 1, 'More power into one spell.', 'Roll one more die for the damage of a spell. If that die shows its highest number, you lose 2 Hearts as well.'],
  ],
  shadow: [
    ['from-nowhere', 'From nowhere', 0, 'Your first hit hurts more.', 'When you attack somebody who doesn’t know that you are there, roll your damage die twice and add both up.'],
    ['soft-soles', 'Soft soles', 0, 'You sneak better.', 'You have +1 on Stealth tests.', { bonus: { stealth: 1 } }],
    ['gone', 'Gone', 1, 'Hit and hide.', 'After an attack you may hide at once, if there is anything at all to hide behind.'],
    ['smoke', 'Smoke in the pocket', 1, 'Dodge and be somewhere else.', 'When your dodge works, move up to Near in a puff of smoke. Nobody can stop you.'],
    ['nimble-fingers', 'Nimble fingers', 0, 'Locks, traps and pockets.', 'You have advantage when you open a lock, stop a trap or take something without being noticed.'],
    ['two-knives', 'Two knives', 1, 'Attack twice.', 'When you attack with a light weapon, attack a second time. It can be another target.'],
    ['long-shadow', 'Long shadow', 0, 'Walk through the dark.', 'Once between two rests you can step into one shadow and out of another one that you can see.', { uses: { max: 1, per: 'long rest' } }],
  ],
  song: [
    ['encore', 'Encore', 0, 'One more time, for free.', 'Once between two rests you can play a song again without spending Stamina.', { uses: { max: 1, per: 'long rest' } }],
    ['everybody-now', 'Everybody now', 0, 'Your help helps more.', 'When you help a friend with a test, they get +2 instead of +1.'],
    ['perfect-ear', 'Perfect ear', 0, 'You hear lies.', 'You have advantage when you listen: for steps behind a door, for a voice in a crowd, for a lie.'],
    ['campfire', 'Heart of the campfire', 0, 'Short rests with you are better.', 'When your group takes a short rest, everyone who hears you play gets 1d6 more Hearts.', { roll: { label: 'Heart of the campfire', dice: '1d6', heal: true } }],
    ['wrong-note', 'Wrong note', 1, 'A foe does something else.', 'When the Game Master rolls for the action of a foe who is Near, make them roll again and use the new number. This is your reaction.'],
    ['famous', 'Famous already', 0, 'Somebody has heard of you.', 'In every town and village there is somebody who knows one of your songs. They give your group a bed and a meal.'],
    ['new-verse', 'A new verse', 0, 'You know one more song.', 'Choose one more song.', { spells: { song: 1 } }],
  ],
  wild: [
    ['animal-friend', 'A friend on four legs', 0, 'An animal comes with you.', 'Choose an animal. It acts right after you and does what you ask, if you ask nicely. When it has no Hearts left it hides, and it is back after a rest.', { ask: 'animal' }],
    ['good-manners', 'Good manners', 0, 'Animals talk to you.', 'You can talk with animals. They are honest, but they mostly care about food.'],
    ['cloud-reader', 'Cloud reader', 0, 'You know the weather of tomorrow.', 'You always know what the weather will be like tomorrow, and no storm surprises your group.'],
    ['never-lost', 'Never lost', 0, 'You always find the way.', 'You always know where north is and how you came here. Your group can’t get lost.'],
    ['roots', 'Thorn and root', 1, 'Hold a foe in place.', 'Roots grab one foe who is Near. It can’t move until it uses a turn to break free.'],
    ['camp-cook', 'Camp cook', 0, 'Your meals do more.', 'Everyone who eats what you cooked gets 2 more Hearts than usual, and one dish more than usual fits into the pot.'],
    ['pack', 'Like a pack', 0, 'Better together.', 'You have +1 to hit a foe who has one of your friends Close by.'],
  ],
  hammer: [
    ['good-as-new', 'Good as new', 0, 'You repair things.', 'During a rest you can repair one broken thing for each person who hands you the tools.'],
    ['ground-shaker', 'Ground shaker', 1, 'Everyone around you falls over.', 'Hit the ground. Everyone Close to you who is not much bigger than you falls over and loses their movement.', { roll: { label: 'Ground shaker', dice: '1d4', type: 'earth' } }],
    ['crack-the-shell', 'Crack the shell', 1, 'Armour does not help them.', 'Your hit ignores Armour. The Armour of that foe is 1 lower until the end of the fight.'],
    ['strong-back', 'Strong back', 0, 'You carry more.', 'You have 4 more slots for your things.', { bonus: { slots: 4 } }],
    ['tinkerer', 'Tinkerer', 0, 'Build something small.', 'During a rest you can build one small gadget out of scrap. It does one thing you can describe in one sentence, and it breaks after that.', { uses: { max: 1, per: 'long rest' } }],
    ['nail-it-down', 'Nail it down', 0, 'Bridges, ladders, barricades.', 'Give yourself a quarter of an hour and some wood, and there is a bridge, a ladder or a barricade. It holds until morning.'],
    ['thick-gloves', 'Thick gloves', 0, 'Heat and sharp edges are nothing to you.', 'Take 2 off every hit with fire damage, and hold whatever is glowing hot.'],
  ],
  shield: [
    ['behind-me', 'Behind me', 1, 'Parry for a friend.', 'When a friend who is Close to you is attacked, you parry for them.'],
    ['wall', 'Wall', 0, 'Your shield covers more.', 'While you carry a shield you have +1 Armour. More than 3 Armour is never possible.', { bonus: { armour: 1 } }],
    ['flying-shield', 'Flying shield', 1, 'Throw it, catch it.', 'Throw your shield at somebody who is Near. It comes back to your arm.', { roll: { label: 'Flying shield', dice: '1d6' } }],
    ['look-at-me', 'Look at me', 1, 'A foe has to come for you.', 'Shout at a foe who is Near. On its next turn it has to attack you if it can.'],
    ['not-one-step', 'Not one step', 0, 'Nobody moves you.', 'Nothing can push you, pull you or knock you over while you are awake.'],
    ['tough', 'Tough', 0, 'Many more Hearts.', 'You have 4 more Hearts.', { bonus: { hearts: 4 } }],
    ['charge', 'Charge', 1, 'Run straight through.', 'Run up to Near in a straight line. The first foe in your way is pushed along and hurt.', { roll: { label: 'Charge', dice: '1d8' } }],
  ],
  beast: [
    ['claws', 'Claws', 0, 'You are your own weapon.', 'Your bare hands do 1d6 damage, and they count as a light weapon.'],
    ['great-shape', 'Great shape', 1, 'Let the beast out.', 'Until the end of the fight you do 2 more damage with your claws. You can’t talk, cast or use tools in this shape.'],
    ['nose', 'Nose for trouble', 0, 'You smell it first.', 'You have advantage when you track, smell or listen, and nobody can sneak up on you.'],
    ['howl', 'Howl', 1, 'Small foes lose their nerve.', 'Every foe who is Near and has a Threat of 1 is Afraid of you.'],
    ['thick-hide', 'Thick hide', 0, 'Armour without armour.', 'While you wear no armour you have 1 Armour.', { bonus: { hide: 1 } }],
    ['spring', 'Spring', 0, 'You jump over everything.', 'You can jump as far as Near in one leap, over heads, walls and gaps.'],
    ['lick-wounds', 'Lick your wounds', 1, 'Heal in the middle of a fight.', 'You get 1d8 Hearts back.', { roll: { label: 'Lick your wounds', dice: '1d8', heal: true }, uses: { max: 1, per: 'scene' } }],
  ],
  any: [
    ['big-heart', 'Big heart', 0, 'More Hearts.', 'You have 3 more Hearts.', { bonus: { hearts: 3 } }],
    ['second-wind', 'Second wind', 0, 'More Stamina.', 'You have 1 more Stamina.', { bonus: { stamina: 1 } }],
    ['quick-feet', 'Quick feet', 0, 'You dodge better.', 'You have +1 when you dodge.', { bonus: { dodge: 1 } }],
    ['practice', 'Practice', 0, 'One ability gets better.', 'Choose an ability. It goes up by 1, and 10 is the most.', { ask: 'ability' }],
    ['second-way', 'A second Way', 0, 'Learn from somebody else.', 'Choose another Way. From now on you can take its feats too.', { ask: 'way' }],
    ['small-magic', 'A little magic', 0, 'You know one spell.', 'Choose one arcane spell, one blessing or one song.', { ask: 'magic' }],
    ['steady-nerves', 'Steady nerves', 0, 'Hard to knock out.', 'You have advantage when you roll to stay awake.', { edge: { 'last-stand': 1 } }],
    ['big-pack', 'Big backpack', 0, 'You carry more.', 'You have 3 more slots for your things.', { bonus: { slots: 3 } }],
    ['treasure-nose', 'Nose for treasure', 0, 'You find what others miss.', 'When your group opens a chest, roll twice on the list and choose.'],
    ['good-neighbour', 'Good neighbour', 0, 'People like to help you.', 'When you have done somebody a favour, they do you one back without asking why.'],
    ['lucky-charm', 'Lucky charm', 0, 'A bad roll never happened.', 'Turn one 12 of your own into a 6.', { uses: { max: 1, per: 'long rest' } }],
    ['team-mates', 'Team-mates', 1, 'Attack together.', 'When a friend hits somebody who is Close to you, hit them as well. Roll only the damage.'],
  ],
};

export const FEATS: RuleOption[] = Object.entries(TABLE).flatMap(([way, feats]) =>
  feats.map(([id, name, cost, summary, text, data]) =>
    option(id, name, summary, {
      text: `${text}${cost ? `\n\nCosts ${cost} Stamina.` : ''}`,
      facets: { way, cost: cost ? 'Costs Stamina' : 'Always on' },
      data: { way, cost, ...data } satisfies FeatData,
    }),
  ),
);
