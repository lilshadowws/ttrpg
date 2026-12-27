import type { NameList, RuleOption } from '../types';
import { slug } from '../shared/packs';

/** Backgrounds, traits and names. The lists are from Cairn, CC BY-SA 4.0. The explanations are our own. */

const BACKGROUND = `
Alchemist | You know what may be mixed, and what may not.
Blacksmith | You can tell good steel from bad by the sound it makes.
Burglar | You look at every house and see the way in.
Butcher | Bones, knives and strong arms. Blood does not bother you.
Carpenter | You see which beam holds the roof up.
Cleric | You know prayers, graves and what the old signs mean.
Gambler | You notice when somebody bluffs. Mostly.
Gravedigger | You know how deep things are buried, and why.
Herbalist | Leaves, roots and berries: what heals and what kills.
Hunter | You read tracks and know when the wood is too quiet.
Magician | Real magic or a good trick, you know how it is done.
Mercenary | You have fought for money, and you know who pays.
Merchant | You know what a thing is worth, and to whom.
Miner | You feel at home in the dark, and hear when rock is about to give way.
Outlaw | You know the hidden roads, and the people on them.
Performer | You can win a crowd, or hold it until your friends are out the back.
Pickpocket | Your fingers are faster than most eyes.
Smuggler | You know what guards look for, and where they don’t.
Servant | Nobody notices you, and you hear everything.
Ranger | You can live in the wild for weeks, and find the way back.`;

export const BACKGROUNDS: RuleOption[] = BACKGROUND.trim()
  .split('\n')
  .map((line) => line.split('|').map((part) => part.trim()))
  .map(([name, summary]) => ({
    id: slug(name),
    name,
    summary,
    text: `${summary}\n\nThere are no skills in this game. When something belongs to your old trade, say so: the Warden tells you more than the others, or lets you do it without a roll.`,
    source: 'cairn',
    tags: [],
    facets: {},
  }));

export const TRAIT_KINDS = [
  { id: 'physique', label: 'Physique', help: 'How you are built.', group: 'Looks', names: 'Athletic Brawny Flabby Lanky Rugged Scrawny Short Statuesque Stout Towering' },
  { id: 'skin', label: 'Skin', help: 'What people see first.', group: 'Looks', names: 'Birthmark Dark Elongated Pockmarked Rosy Round Soft Tanned Tattooed Weathered' },
  { id: 'hair', label: 'Hair', help: 'Or what is left of it.', group: 'Looks', names: 'Bald Braided Curly Filthy Frizzy Long Luxurious Oily Wavy Wispy' },
  { id: 'face', label: 'Face', help: 'What a drawing of you would show.', group: 'Looks', names: 'Bony Broken Chiseled Elongated Pale Perfect Rat-like Sharp Square Sunken' },
  { id: 'speech', label: 'Speech', help: 'How you sound. Try it out loud.', group: 'Looks', names: 'Blunt Booming Cryptic Droning Formal Gravelly Precise Squeaky Stuttering Whispery' },
  { id: 'clothing', label: 'Clothing', help: 'What you wear on an ordinary day.', group: 'Looks', names: 'Antique Bloody Elegant Filthy Foreign Frayed Frumpy Livery Rancid Soiled' },
  { id: 'virtue', label: 'Virtue', help: 'Your best side.', group: 'Character', names: 'Ambitious Cautious Courageous Disciplined Gregarious Honorable Humble Merciful Serene Tolerant' },
  { id: 'vice', label: 'Vice', help: 'Your other side.', group: 'Character', names: 'Aggressive Bitter Craven Deceitful Greedy Lazy Nervous Rude Vain Vengeful' },
  { id: 'reputation', label: 'Reputation', help: 'What people say about you, true or not.', group: 'Character', names: 'Ambitious Boor Dangerous Entertainer Honest Loafer Oddball Repulsive Respected Wise' },
  { id: 'misfortune', label: 'Misfortune', help: 'What went wrong before this story. It is a good reason to be on the road.', group: 'Character', names: 'Abandoned Addicted Blackmailed Condemned Cursed Defrauded Demoted Discredited Disowned Exiled' },
] as const;

export const traitId = (kind: string, name: string) => `${kind}-${slug(name)}`;

export const TRAITS: RuleOption[] = TRAIT_KINDS.flatMap((kind) =>
  kind.names.split(' ').map((name) => ({
    id: traitId(kind.id, name),
    name,
    summary: `${kind.label}. ${kind.help}`,
    source: 'cairn',
    tags: [],
    facets: { kind: kind.label },
  })),
);

export const NAMES: NameList[] = [
  {
    id: 'wood',
    label: 'People of the wood',
    first: 'Agune Beatrice Breagan Bronwyn Cannora Drelil Elgile Esme Griya Henaine Lirann Lirathil Lisabeth Moralil Morgwen Sybil Theune Wenain Ygwal Yslen Arwel Bevan Boroth Borrid Breagle Breglor Canhoreal Emrys Ethex Gringle Grinwit Gruwid Gruwth Gwestin Mannog Melnax Orthax Triunein Wenlan Yirmeor'.split(' '),
    last: 'Abernathy Addercap Burl Candlewick Cormick Crumwaller Dunswallow Getri Glass Harkness Harper Loomer Malksmilk Smythe Sunderman Swinney Thatcher Tolmen Weaver Wolder'.split(' '),
  },
];
