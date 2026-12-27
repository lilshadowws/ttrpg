import type { LookHint, RuleOption } from '../types';
import { ability, option } from './make';

/**
 * The names of the Kin and Ways and what they are known for come from what the publisher and reviewers have shown
 * in public, in our own words. Where nothing was shown, there is a stand-in made for this app, and it says so.
 */
const STAND_IN = '\n\n*Made for this app. If your book has another one, use that and type it in.*';

const look = (build: LookHint['build'], heightCm: [number, number], skinTones: string, features: string, rest: Partial<LookHint> = {}): LookHint => ({
  build,
  heightCm,
  skinTones: skinTones.split(' '),
  features: features.split(' '),
  ...rest,
});
const colors = (list: string) => list.split(' ');

export const KIN: RuleOption[] = [
  option('huma', 'Huma', 'Pointed ears, wide eyes and a stubborn belief that it will work the second time.', {
    source: 'preview',
    beginner: { difficulty: 1, playstyle: 'A bit of luck for every plan.', tip: 'Keep your second try for the roll that hurts most when it fails.' },
    look: look('average', [150, 185], '#f6d7c3 #e8b998 #c98e63 #9c6440 #6b4028 #3f2618', 'pointed-ears big-eyes', { hairColors: colors('#1c1512 #3b2417 #6b4423 #d6a55c #e9d8a6 #8c2f1b #7fb8a4 #f28ab2') }),
    features: [ability('huma/second-try', 'A second try', 'Between two rests you may roll one of your tests again. The new roll counts.', { uses: { max: 1, per: 'long rest' } })],
  }),
  option('kedi', 'Kedi', 'Small cat people with soft fur, bright eyes and quick paws.', {
    source: 'preview',
    beginner: { difficulty: 1, playstyle: 'Quick, curious and hard to hit.' },
    look: look('small', [90, 130], '#d9a066 #8a8f98 #f2f2f2 #2b2b2b #c9b79c', 'cat-ears fur tail whiskers big-eyes', { eyeColors: colors('#7cfc00 #ffd000 #4fc3f7') }),
    features: [
      ability('kedi/night-eyes', 'Eyes for the night', 'You see in the dark as well as by day.'),
      ability('kedi/quick-paws', 'Quick paws', 'You have +1 when you dodge.'),
    ],
    data: { bonus: { dodge: 1 }, small: true, night: true },
  }),
  option('pengu', 'Pengu', 'Tall penguin people with thick skin and a steady heart.', {
    source: 'preview',
    beginner: { difficulty: 1, playstyle: 'Take a hit and keep walking.' },
    look: look('tall', [170, 210], '#1f2a44 #2b2b2b #4a5a7a', 'beak feathers flippers white-belly bald', { eyeColors: colors('#111111') }),
    features: [
      ability('pengu/thick-skin', 'Thick skin', 'You have 3 more Hearts.'),
      ability('pengu/cold', 'At home in the cold', 'Snow, ice and winter storms do not bother you.'),
    ],
    data: { bonus: { hearts: 3 } },
  }),
  option('strix', 'Strix', 'Skin as dark as the night sky and large, shining eyes.', {
    source: 'preview',
    beginner: { difficulty: 2, playstyle: 'A little magic on every Way.', tip: 'Choose one spell that hurts and one that solves problems.' },
    look: look('average', [140, 185], '#12131f #1b1a2e #232036', 'big-eyes glow-eyes', { eyeColors: colors('#ffd84d #8ef6ff #ffffff') }),
    features: [
      ability('strix/night-eyes', 'Eyes for the night', 'You see in the dark as well as by day.'),
      ability('strix/old-words', 'Old words', 'You know two arcane spells, whatever your Way is.'),
    ],
    data: { spells: { arcane: 2 }, night: true },
  }),
  option('toluna', 'Toluna', 'Tall and strong, with reddish skin, pale hair and one or two horns.', {
    source: 'preview',
    beginner: { difficulty: 1, playstyle: 'More breath for your best moves.' },
    look: look('huge', [185, 220], '#b5523b #c9694d #9c3f30 #d98468', 'forehead-horns', { hairColors: colors('#f7f3e8 #f0d98c #ffffff') }),
    features: [
      ability('toluna/deep-breath', 'Deep breath', 'You have 1 more Stamina.'),
      ability('toluna/heat', 'At home in the heat', 'Deserts, hot springs and burning mountains do not bother you.'),
    ],
    data: { bonus: { stamina: 1 } },
  }),
  option('aura', 'Aura', 'Tall and slender, with lavender skin and white hair.', {
    source: 'preview',
    tags: ['expansion'],
    beginner: { difficulty: 1, playstyle: 'Light on your feet, everywhere.' },
    look: look('slim', [175, 205], '#b9a3d9 #a48fc9 #cdbbe8', 'pointed-ears', { hairColors: colors('#ffffff #ece8f5') }),
    features: [ability('aura/leaf', 'Light as a leaf', `You leave no footprints, and you never get hurt when you fall.${STAND_IN}`)],
  }),
  option('dero', 'Dero', 'Small, grey miners with very large hands and feet.', {
    source: 'preview',
    tags: ['expansion'],
    beginner: { difficulty: 2, playstyle: 'Hold a place that nobody else could hold.' },
    look: look('stocky', [100, 135], '#8d9094 #73767a #a4a7a8', 'big-hands big-feet broad-nose'),
    features: [ability('dero/stone', 'Turn to stone', 'Spend 1 Stamina and become a statue until your next turn. Nothing can hurt or move you, and you can do nothing but listen.')],
    data: { small: true },
  }),
  option('groda', 'Groda', 'Small frog people with round eyes and springy legs.', {
    source: 'preview',
    tags: ['expansion'],
    beginner: { difficulty: 1, playstyle: 'At home where others would drown.' },
    look: look('small', [95, 135], '#6fae4a #4a8f6f #c0a030 #3f8fbf', 'frog-eyes webbed-hands wide-mouth bald'),
    features: [ability('groda/water', 'At home in the water', 'You breathe under water and swim as fast as you walk.')],
    data: { small: true },
  }),
  option('mallard', 'Mallard', 'Small duck people with a big voice and a short temper.', {
    source: 'preview',
    tags: ['expansion'],
    beginner: { difficulty: 1, playstyle: 'Never leave quietly.' },
    look: look('small', [80, 115], '#2f6f4f #8a6a4a #f2e6c8 #ffffff', 'beak feathers small-tail webbed-feet'),
    features: [ability('mallard/temper', 'Short temper', `The first test you make right after somebody hurt you has advantage.${STAND_IN}`, { uses: { max: 1, per: 'scene' } })],
    data: { small: true },
  }),
];

export interface WayData {
  /** Which number goes where when somebody else sorts them for you. */
  abilities: Record<string, number>;
  spells?: Partial<Record<'arcane' | 'blessing' | 'song', number>>;
  zin?: number;
}

/** Order: strength, agility, vitality, perception, will, knowledge, charisma, stealth. */
const spread = (...values: [number, number, number, number, number, number, number, number]): Record<string, number> => {
  const [strength, agility, vitality, perception, will, knowledge, charisma, stealth] = values;
  return { strength, agility, vitality, perception, will, knowledge, charisma, stealth };
};

export const WAYS: RuleOption[] = [
  option('blade', 'Blade', 'You trust your sword arm. Good at every kind of fight, and the easiest Way to begin with.', {
    source: 'preview',
    text: 'You learned to fight from somebody who never lost, or from losing a lot. When a blade is drawn, people look at you.',
    beginner: { difficulty: 1, playstyle: 'Step forward, hit, step back.', tip: 'Keep one Stamina for a parry that matters.' },
    data: { abilities: spread(9, 8, 8, 6, 7, 5, 7, 6) } satisfies WayData,
  }),
  option('light', 'Light', 'You carry a small flame against a large darkness. You heal, protect and bless.', {
    source: 'preview',
    text: 'Once, when it was darkest, something answered you. Since then you know a few words that make the light listen.',
    beginner: { difficulty: 2, playstyle: 'Keep everybody standing.', tip: 'Heal before a friend has no Hearts left, not after.' },
    data: { abilities: spread(7, 6, 8, 6, 8, 7, 9, 5), spells: { blessing: 3 }, zin: 10 } satisfies WayData,
  }),
  option('magic', 'Magic', 'You know the old words. Fire, frost and clever tricks, but nothing between you and the claws.', {
    source: 'preview',
    text: 'Magic is a language that the world still speaks. You read too much, slept too little, and now it speaks back.',
    beginner: { difficulty: 2, playstyle: 'Solve it from far away.', tip: 'Every spell is free once between two rests. Use a different one each time.' },
    data: { abilities: spread(5, 8, 7, 7, 8, 9, 6, 6), spells: { arcane: 3 }, zin: 10 } satisfies WayData,
  }),
  option('shadow', 'Shadow', 'Quiet feet, quick knives and pockets that are never empty.', {
    source: 'preview',
    text: 'You know every town by its roofs. Locked doors are an invitation, and long shadows are old friends.',
    beginner: { difficulty: 2, playstyle: 'Be where nobody looks.', tip: 'Ask the Game Master what you could hide behind. There is always something.' },
    data: { abilities: spread(6, 9, 7, 8, 6, 5, 7, 8) } satisfies WayData,
  }),
  option('song', 'Song', 'You play, and the world listens. Songs move stones, hearts and clouds.', {
    source: 'preview',
    text: 'Somebody taught you three melodies and told you never to play them all at once. You remember two of those three things.',
    beginner: { difficulty: 2, playstyle: 'Make everyone else better.', tip: 'Hum it at the table. Everybody will remember.' },
    data: { abilities: spread(5, 8, 7, 7, 6, 8, 9, 6), spells: { song: 3 } } satisfies WayData,
  }),
  option('wild', 'Wild', 'At home where the road ends, and never alone out there.', {
    source: 'preview',
    text: 'You read tracks like letters. Animals tell you things, and you are polite enough to listen.',
    beginner: { difficulty: 1, playstyle: 'Bow, instinct and a loyal friend.', tip: 'Take the feat with the animal. It can do what you can’t.' },
    data: { abilities: spread(7, 8, 8, 9, 6, 6, 5, 7) } satisfies WayData,
  }),
  option('hammer', 'Hammer', 'You fix what is broken and flatten what is in the way.', {
    source: 'preview',
    tags: ['expansion'],
    text: 'Bridges, boilers, breastplates: there is nothing you can’t take apart, and very little you can’t put back together.',
    beginner: { difficulty: 1, playstyle: 'Big swings and useful hands.', tip: 'Look for things to build between fights: a bridge, a barricade, a better door.' },
    data: { abilities: spread(9, 6, 8, 7, 7, 8, 6, 5) } satisfies WayData,
  }),
  option('shield', 'Shield', 'You stand in front, so that others don’t have to.', {
    source: 'preview',
    tags: ['expansion'],
    text: 'You made a promise to someone. Nothing gets past you while you can still lift your arm.',
    beginner: { difficulty: 1, playstyle: 'Take the blow for a friend.', tip: 'Stand close to whoever is weakest. Your best moves protect them.' },
    data: { abilities: spread(9, 7, 8, 7, 8, 5, 6, 6) } satisfies WayData,
  }),
  option('beast', 'Beast', 'Something with claws lives inside you, and you are on good terms.', {
    source: 'preview',
    tags: ['expansion'],
    text: 'It came with the first full moon, or with a bite, or it was always there. Dogs know at once. People take longer.',
    beginner: { difficulty: 2, playstyle: 'No weapon, no armour, no fear.', tip: 'You need hardly any gear, so carry what your friends need.' },
    data: { abilities: spread(8, 9, 8, 7, 7, 5, 6, 6) } satisfies WayData,
  }),
];

export const ORIGINS: RuleOption[] = [
  option('awakened', 'Awakened', 'You woke up in a strange place, and you remember almost nothing.', { source: 'preview', text: 'What is the one thing you do remember? A face, a tune, a word on a wall?' }),
  option('stranger', 'Stranger', 'You come from far away: another land, another time, perhaps another world.', { source: 'preview', text: 'What is quite normal at home and makes everybody stare here?' }),
  option('chosen', 'Chosen', 'Something picked you: a voice, a mark, an old prophecy with bad spelling.', { source: 'preview', text: 'Who told you, and why are you not sure that they meant you?' }),
  option('heir', 'Heir', 'Somebody left you something: a sword, a debt, a whole ruined castle.', { source: 'preview', text: 'What did you get, and who thinks it should be theirs?' }),
  option('unknown', 'Unknown', 'Nobody knows where you come from. Not even you.', { source: 'preview', text: 'What did you have with you when you were found?' }),
  option('promise', 'Promise-keeper', 'You gave your word, and now you have to walk a very long way.', { text: 'What did you promise, and to whom?' }),
  option('runaway', 'Runaway', 'You left at night, with what you could carry.', { text: 'Who is looking for you, and are they angry or sad?' }),
  option('last-pupil', 'Last pupil', 'Your teacher is gone. Their work is not finished.', { text: 'What was the last thing they wanted to show you?' }),
];

/** Friends for the Way of the Wild. */
export const ANIMALS: RuleOption[] = [
  option('fox', 'Fox', 'Finds hidden things and never tells you where it got that sausage.', { text: 'It finds every track and every hidden door that has a draught.', data: { hint: 'quadruped|1.6|#d9762b,#f7efe2,#1c1a1a|head:fox,fur,tail:bushy,slim|', hearts: 6, die: 4, attack: 'Bite', test: 'perception' } }),
  option('owl', 'Owl', 'Sees everything at night and judges you for most of it.', { text: 'It flies ahead and tells you how many there are.', data: { hint: 'avian|1.4|#8a6a48,#efe4cc,#ffc83d|head:owl,feathers,wings:feather,talons|', hearts: 5, die: 4, attack: 'Talons', test: 'stealth', fly: true } }),
  option('bear-cub', 'Bear cub', 'Still small, already convinced that it is not.', { text: 'It holds on to a foe that is not much bigger than itself, and that foe can’t walk away.', data: { hint: 'quadruped|2.6|#6b4a2f,#a9835a,#241a14|head:bear,fur,stocky,claws|', hearts: 10, die: 6, attack: 'Paw', test: 'strength' } }),
  option('ram', 'Ram', 'Carries your bags and opens doors with its head.', { text: 'A small champion can ride it. It carries as much as six more slots of gear.', data: { hint: 'hoofed|3|#efe9dc,#8d7a63,#c9a14a|head:goat,horns:ram,shaggy,hooves|', hearts: 9, die: 6, attack: 'Horns', test: 'vitality' } }),
  option('otter', 'Otter', 'Opens shells, locks and friendships.', { text: 'It dives for things you lost and things others lost.', data: { hint: 'quadruped|1|#7a5a40,#c8ab8a,#1d1714|head:rat,fur,tail,slim,long|', hearts: 5, die: 4, attack: 'Nip', test: 'agility', swim: true } }),
];
