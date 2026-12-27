/**
 * Names of the classes, ancestries and communities, with our own one-line descriptions.
 * The rules text and the numbers are NOT here. They come from a content pack, because the licence of the
 * Daggerheart SRD does not allow them on a public website. Do not add them to this file.
 */
import looks from './looks.json';
import type { LookHint, RuleOption } from '../types';

const SOURCE = 'app';

type Beginner = NonNullable<RuleOption['beginner']>;

const option = (id: string, name: string, summary: string, rest: Partial<RuleOption> = {}): RuleOption => ({
  id,
  name,
  summary,
  source: SOURCE,
  tags: [],
  facets: {},
  ...rest,
});

function cls(id: string, name: string, domains: [string, string], summary: string, beginner: Beginner): RuleOption {
  return option(id, name, summary, { beginner, facets: { domains }, data: { domains } });
}

export const CLASSES: RuleOption[] = [
  cls('assassin', 'Assassin', ['blade', 'midnight'], 'A trained killer who marks one target and finishes it with a few exact hits.', {
    difficulty: 2,
    playstyle: 'Pick one enemy, strike hard, be gone.',
    tip: 'Spend the first moments of a fight on choosing your target. Everything you do works better on one enemy than on three.',
  }),
  cls('bard', 'Bard', ['grace', 'codex'], 'A performer who lifts the whole party and talks circles around everyone else.', {
    difficulty: 1,
    playstyle: 'Support your friends, charm strangers.',
    tip: 'Hand out your Rally Dice early in the session, so nobody forgets to use theirs.',
  }),
  cls('brawler', 'Brawler', ['valor', 'bone'], 'A fighter whose fists, grips and throws do the work of any sword.', {
    difficulty: 2,
    playstyle: 'Get close and stay there.',
    tip: 'You need no weapon at all. Use your free hands to throw enemies where your friends want them.',
  }),
  cls('druid', 'Druid', ['sage', 'arcana'], 'A keeper of nature who turns into animals and wields its magic.', {
    difficulty: 3,
    playstyle: 'Change shape to fit the problem.',
    tip: 'Choose two or three animal forms you like and learn those first. The rest can wait.',
  }),
  cls('guardian', 'Guardian', ['valor', 'blade'], 'The wall between the danger and your friends.', {
    difficulty: 1,
    playstyle: 'Take the hits, protect the others.',
    tip: 'You can take more than anyone else, so walk in first and let enemies come to you.',
  }),
  cls('ranger', 'Ranger', ['bone', 'sage'], 'A hunter who reads every track and never loses their prey.', {
    difficulty: 2,
    playstyle: 'Pick a quarry, fight from a distance.',
    tip: 'The animal companion is great fun, but it is a second character to look after. Take the other path if you want it simple.',
  }),
  cls('rogue', 'Rogue', ['midnight', 'grace'], 'A sneak with quick hands who hits hardest from hiding.', {
    difficulty: 2,
    playstyle: 'Hide, strike, slip away.',
    tip: 'Stand next to a friend: your extra damage also works when an ally is close to your target.',
  }),
  cls('seraph', 'Seraph', ['splendor', 'valor'], 'A holy warrior who heals, protects and fights in the name of a god.', {
    difficulty: 1,
    playstyle: 'Fight in the front, keep everyone alive.',
    tip: 'Prayer Dice help friends after they have rolled. Watch the others and offer one when a roll just misses.',
  }),
  cls('sorcerer', 'Sorcerer', ['arcana', 'midnight'], 'Born with magic that is strong, wild and not always polite.', {
    difficulty: 2,
    playstyle: 'Big spells, bent to your will.',
    tip: 'Take one spell that does damage and one that solves other problems, and you are never stuck.',
  }),
  cls('warlock', 'Warlock', ['dread', 'grace'], 'Someone with borrowed power, and a patron who wants something for it.', {
    difficulty: 3,
    playstyle: 'Spend your patron’s favor, then earn it back.',
    tip: 'Decide with your Game Master what your patron is like. That relationship is half the fun.',
  }),
  cls('warrior', 'Warrior', ['blade', 'bone'], 'A master of weapons who punishes anyone who tries to get away.', {
    difficulty: 1,
    playstyle: 'Hit things. Keep hitting them.',
    tip: 'Add your level to physical damage every single time. It is easy to forget.',
  }),
  cls('witch', 'Witch', ['sage', 'dread'], 'A worker of hexes and charms who asks the other side for advice.', {
    difficulty: 3,
    playstyle: 'Weaken enemies, turn bad luck around.',
    tip: 'Hex the toughest enemy first. It helps everyone who attacks them, not only you.',
  }),
  cls('wizard', 'Wizard', ['codex', 'splendor'], 'A scholar with a spell for almost every problem.', {
    difficulty: 2,
    playstyle: 'Prepare, know things, bend the odds.',
    tip: 'Some of your cards hold several small spells. Read them before the session and you will always have an idea.',
  }),
];

const sub = (id: string, name: string, parent: string, summary: string): RuleOption =>
  option(id, name, summary, { parent, facets: { class: parent } });

export const SUBCLASSES: RuleOption[] = [
  sub('executioners-guild', 'Executioners Guild', 'assassin', 'One perfect first strike, and more pain for whoever you have marked.'),
  sub('poisoners-guild', 'Poisoners Guild', 'assassin', 'A pouch of poisons that weaken, slow and wear enemies down.'),
  sub('troubadour', 'Troubadour', 'bard', 'Music that heals, encourages and steals the show.'),
  sub('wordsmith', 'Wordsmith', 'bard', 'Speeches and poems that calm friends and win over crowds.'),
  sub('juggernaut', 'Juggernaut', 'brawler', 'Heavy blows, thrown enemies and a body that will not fall.'),
  sub('martial-artist', 'Martial Artist', 'brawler', 'Fighting stances you switch between, fuelled by focus.'),
  sub('warden-of-the-elements', 'Warden of the Elements', 'druid', 'Wear fire, earth, water or air like armour.'),
  sub('warden-of-renewal', 'Warden of Renewal', 'druid', 'Nature’s healing, for the whole group.'),
  sub('stalwart', 'Stalwart', 'guardian', 'Harder to hurt than anyone, for yourself and for those next to you.'),
  sub('vengeance', 'Vengeance', 'guardian', 'Hurt you or your friends, and it comes right back.'),
  sub('beastbound', 'Beastbound', 'ranger', 'An animal companion that fights and grows with you.'),
  sub('wayfinder', 'Wayfinder', 'ranger', 'The best hunter there is: always finds the way, and the weak spot.'),
  sub('nightwalker', 'Nightwalker', 'rogue', 'Step into one shadow and out of another.'),
  sub('syndicate', 'Syndicate', 'rogue', 'You know somebody everywhere, and they owe you a favour.'),
  sub('divine-wielder', 'Divine Wielder', 'seraph', 'A holy weapon that flies from your hand and comes back.'),
  sub('winged-sentinel', 'Winged Sentinel', 'seraph', 'Wings of light, and strikes from above.'),
  sub('elemental-origin', 'Elemental Origin', 'sorcerer', 'One element is part of you, and it helps with everything.'),
  sub('primal-origin', 'Primal Origin', 'sorcerer', 'Stretch, sharpen and double your spells.'),
  sub('pact-of-the-endless', 'Pact of the Endless', 'warlock', 'A patron who keeps you standing when you should have fallen.'),
  sub('pact-of-the-wrathful', 'Pact of the Wrathful', 'warlock', 'A patron who makes your enemies pay.'),
  sub('call-of-the-brave', 'Call of the Brave', 'warrior', 'The worse it looks, the better you get.'),
  sub('call-of-the-slayer', 'Call of the Slayer', 'warrior', 'Save up dice, then let one attack hit like a storm.'),
  sub('hedge-witch', 'Hedge Witch', 'witch', 'Herbs, talismans and protection for your friends.'),
  sub('moon-witch', 'Moon Witch', 'witch', 'Moonlight, illusions and changing phases.'),
  sub('school-of-knowledge', 'School of Knowledge', 'wizard', 'More cards, and more use from what you know.'),
  sub('school-of-war', 'School of War', 'wizard', 'Magic trained for the battlefield.'),
];

export const DOMAINS: RuleOption[] = [
  option('arcana', 'Arcana', 'Raw, inborn magic: elements, force and chaos.', { data: { color: '#7a4fc9' } }),
  option('blade', 'Blade', 'Mastery of weapons.', { data: { color: '#b5352f' } }),
  option('bone', 'Bone', 'Tactics, reflexes and control of the body.', { data: { color: '#9a9a94' } }),
  option('codex', 'Codex', 'Magic learned from books, with many small spells on one card.', { data: { color: '#2f5fb5' } }),
  option('dread', 'Dread', 'Nightmares, curses and things that crawl in the dark.', { data: { color: '#3d2b3f' } }),
  option('grace', 'Grace', 'Charm, stories and lies that people want to believe.', { data: { color: '#d0578f' } }),
  option('midnight', 'Midnight', 'Shadows, secrets and tricks.', { data: { color: '#3b3f73' } }),
  option('sage', 'Sage', 'The power of plants, animals and wild places.', { data: { color: '#3f8a45' } }),
  option('splendor', 'Splendor', 'Life itself: healing, light, and a say in who dies.', { data: { color: '#d9a520' } }),
  option('valor', 'Valor', 'Protection and strength for those beside you.', { data: { color: '#d9722b' } }),
];

const LOOKS = looks as unknown as Record<string, { name: string; summary: string; look: LookHint }>;

export const ANCESTRIES: RuleOption[] = [
  ...Object.entries(LOOKS).map(([id, entry]) => option(id, entry.name, entry.summary, { look: entry.look })),
  option('mixed-ancestry', 'Mixed ancestry', 'Two peoples in one family: the first feature of one and the second feature of the other.', {
    tags: ['mixed'],
    look: { ...LOOKS.human.look, features: [] },
  }),
];

export const COMMUNITIES: RuleOption[] = [
  option('duneborne', 'Duneborne', 'You grew up in the desert, where shade and water decide everything.'),
  option('freeborne', 'Freeborne', 'Your people threw off a tyrant and kept their culture alive.'),
  option('frostborne', 'Frostborne', 'You come from ice and snow, and the cold no longer scares you.'),
  option('hearthborne', 'Hearthborne', 'A quiet village where everybody knew your name.'),
  option('highborne', 'Highborne', 'Silk, silver and good manners: you were raised among the powerful.'),
  option('loreborne', 'Loreborne', 'Books, debates and politics were dinner conversation.'),
  option('orderborne', 'Orderborne', 'A life of discipline or faith, with principles you still carry.'),
  option('reborne', 'Reborne', 'You lost your old community, by choice or not, and are looking for a new one.'),
  option('ridgeborne', 'Ridgeborne', 'Raised on steep mountains, sure-footed and stubborn.'),
  option('seaborne', 'Seaborne', 'You know tides, harbours and storms better than streets.'),
  option('slyborne', 'Slyborne', 'You learned your trade on the wrong side of the law.'),
  option('underborne', 'Underborne', 'You come from below the ground, from burrows or whole cities of stone.'),
  option('wanderborne', 'Wanderborne', 'No fixed home, but friends and stories from everywhere.'),
  option('warborne', 'Warborne', 'War shaped the place you come from, and it shaped you.'),
  option('wildborne', 'Wildborne', 'You lived deep in the forest, and the forest took care of you.'),
];

export const TRANSFORMATIONS: RuleOption[] = [
  option('demigod', 'Demigod', 'A drop of divine blood: great gifts, and great expectations.'),
  option('ghost', 'Ghost', 'You died, but something keeps you here.'),
  option('reanimated', 'Reanimated', 'Your body came back from the dead, and it needs repairs.'),
  option('shapeshifter', 'Shapeshifter', 'You can wear the body of any ancestry, but never perfectly.'),
  option('vampire', 'Vampire', 'Fangs, power and a thirst you have to manage.'),
  option('werewolf', 'Werewolf', 'Pain or anger brings out the wolf, and the wolf does not always listen.'),
];

/** Our own suggestion for a first character: traits from best to worst. */
export const TRAIT_ORDER: Record<string, string[]> = {
  assassin: ['agility', 'finesse', 'instinct', 'knowledge', 'presence', 'strength'],
  bard: ['presence', 'instinct', 'agility', 'knowledge', 'finesse', 'strength'],
  brawler: ['strength', 'agility', 'instinct', 'finesse', 'presence', 'knowledge'],
  druid: ['instinct', 'agility', 'strength', 'finesse', 'knowledge', 'presence'],
  guardian: ['strength', 'agility', 'instinct', 'presence', 'finesse', 'knowledge'],
  ranger: ['agility', 'instinct', 'finesse', 'strength', 'knowledge', 'presence'],
  rogue: ['finesse', 'agility', 'presence', 'instinct', 'knowledge', 'strength'],
  seraph: ['strength', 'presence', 'instinct', 'agility', 'knowledge', 'finesse'],
  sorcerer: ['instinct', 'agility', 'presence', 'knowledge', 'finesse', 'strength'],
  warlock: ['presence', 'instinct', 'agility', 'knowledge', 'finesse', 'strength'],
  warrior: ['agility', 'strength', 'instinct', 'finesse', 'presence', 'knowledge'],
  witch: ['knowledge', 'instinct', 'presence', 'agility', 'finesse', 'strength'],
  wizard: ['knowledge', 'instinct', 'agility', 'presence', 'finesse', 'strength'],
};

/** Ideas for Experiences, in our own words. */
export const EXPERIENCE_IDEAS: string[] = [
  'Grew Up on a Fishing Boat',
  'Former Palace Cook',
  'Always Knows a Shortcut',
  'Never Lost a Card Game',
  'Raised by Wolves, Literally',
  'Best Climber in the Village',
  'Reads People Like Books',
  'Twenty Years in the City Watch',
  'Ran Away from the Circus',
  'I Stitched Up Half an Army',
  'Speaks to Birds',
  'Nobody Hears Me Coming',
  'Grave Digger’s Child',
  'Can Fix Anything Once',
  'Too Stubborn to Die',
  'Smuggler with a Heart',
  'Knows Every Tavern Song',
  'Trained with the Royal Guard',
  'Keeper of Old Maps',
  'Talks a Way Out of Anything',
  'Hunter of the High Pass',
  'Apprentice of a Famous Smith',
];
