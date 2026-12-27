import { CLASSES_2024 } from './classes-2024';
import type { Casting, ClassRules } from './make';
import { steps } from './make';

/**
 * The twelve classes of the 2014 rules. What a class feels like has not changed, so the words come from the newer
 * edition, and only the numbers are here.
 */
const FEATS = [4, 8, 12, 16, 19];
const FULL_KNOWN = { bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22], ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11], sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15], warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15] };

type Change = Omit<Partial<ClassRules>, 'casting' | 'beginner'> & { casting?: Partial<Casting>; tip?: string };

function older(id: string, { casting, tip, ...change }: Change): ClassRules {
  const base = CLASSES_2024.find((entry) => entry.id === id)!;
  // Weapon Mastery and the epic boon came with the 2024 rules.
  const { masteries: _none, boon: _later, expertise: _other, casting: magic, ...rest } = base;
  void _none;
  void _later;
  void _other;
  const { prepares, spells, ...other } = { ...magic, ...casting } as Casting;
  return {
    ...rest,
    feats: FEATS,
    ...change,
    beginner: tip ? { ...base.beginner, tip } : base.beginner,
    // Either a fixed number of known spells or as many as the ability allows, never both.
    ...(magic ? { casting: { ...other, ...(prepares ? { prepares } : { spells }) } } : {}),
  };
}

export const CLASSES_2014: ClassRules[] = [
  older('barbarian', {
    kits: [
      { id: 'barbarian-a', name: 'Greataxe and handaxes', items: 'greataxe, handaxe*2, javelin*4, explorers-pack', gold: 0 },
      { id: 'barbarian-gold', name: 'Only gold', items: '', gold: 50 },
    ],
  }),
  older('bard', {
    weapons: ['simple', 'crossbow-hand', 'longsword', 'rapier', 'shortsword'],
    expertise: [[3, 2], [10, 2]],
    casting: { word: 'Known', spells: FULL_KNOWN.bard },
    kits: [
      { id: 'bard-a', name: 'Rapier and lute', items: 'leather-armor, rapier, dagger, lute, entertainers-pack', gold: 0 },
      { id: 'bard-gold', name: 'Only gold', items: '', gold: 125 },
    ],
  }),
  older('cleric', {
    subclassAt: 1,
    casting: { prepares: 'level', cantrips: steps({ 1: 3, 4: 4, 10: 5 }) },
    kits: [
      { id: 'cleric-a', name: 'Scale mail, shield and mace', items: 'scale-mail, shield, mace, crossbow-light, crossbow-bolt*20, amulet, priests-pack', gold: 0 },
      { id: 'cleric-b', name: 'Chain mail, shield and warhammer', items: 'chain-mail, shield, warhammer, crossbow-light, crossbow-bolt*20, amulet, priests-pack', gold: 0 },
      { id: 'cleric-gold', name: 'Only gold', items: '', gold: 125 },
    ],
  }),
  older('druid', {
    armor: ['light', 'medium', 'shield'],
    weapons: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'],
    subclassAt: 2,
    casting: { prepares: 'level' },
    kits: [
      { id: 'druid-a', name: 'Leather armor, shield and scimitar', items: 'leather-armor, shield, scimitar, sprig-of-mistletoe, explorers-pack, herbalism-kit', gold: 0 },
      { id: 'druid-gold', name: 'Only gold', items: '', gold: 50 },
    ],
  }),
  older('fighter', {
    feats: [4, 6, 8, 12, 14, 16, 19],
    kits: [
      { id: 'fighter-a', name: 'Chain mail, longsword and shield', items: 'chain-mail, longsword, shield, crossbow-light, crossbow-bolt*20, dungeoneers-pack', gold: 0 },
      { id: 'fighter-b', name: 'Greatsword and handaxes', items: 'chain-mail, greatsword, handaxe*2, dungeoneers-pack', gold: 0 },
      { id: 'fighter-c', name: 'Two blades and a longbow', items: 'leather-armor, shortsword*2, longbow, arrow*20, explorers-pack', gold: 0 },
      { id: 'fighter-gold', name: 'Only gold', items: '', gold: 125 },
    ],
  }),
  older('monk', {
    weapons: ['simple', 'shortsword'],
    tip: 'You always have one more punch as a Bonus Action after an attack, even without spending ki.',
    kits: [
      { id: 'monk-a', name: 'Shortsword and darts', items: 'shortsword, dart*10, dungeoneers-pack', gold: 0 },
      { id: 'monk-gold', name: 'Only gold', items: '', gold: 12 },
    ],
  }),
  older('paladin', {
    casting: { prepares: 'half-level' },
    kits: [
      { id: 'paladin-a', name: 'Chain mail, shield and longsword', items: 'chain-mail, shield, longsword, javelin*5, emblem, priests-pack', gold: 0 },
      { id: 'paladin-gold', name: 'Only gold', items: '', gold: 125 },
    ],
  }),
  older('ranger', {
    casting: { word: 'Known', spells: FULL_KNOWN.ranger, suggested: { cantrips: '', spells: 'hunters-mark cure-wounds goodberry fog-cloud longstrider pass-without-trace spike-growth silence lesser-restoration conjure-animals plant-growth water-breathing freedom-of-movement stoneskin tree-stride commune-with-nature' } },
    kits: [
      { id: 'ranger-a', name: 'Two blades and a longbow', items: 'leather-armor, shortsword*2, longbow, arrow*20, explorers-pack', gold: 0 },
      { id: 'ranger-b', name: 'Scale mail, two blades and a longbow', items: 'scale-mail, shortsword*2, longbow, arrow*20, dungeoneers-pack', gold: 0 },
      { id: 'ranger-gold', name: 'Only gold', items: '', gold: 125 },
    ],
  }),
  older('rogue', {
    skills: { choose: 4, from: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'performance', 'persuasion', 'sleight-of-hand', 'stealth'], suggested: ['stealth', 'sleight-of-hand', 'perception', 'acrobatics'] },
    weapons: ['simple', 'crossbow-hand', 'longsword', 'rapier', 'shortsword'],
    feats: [4, 8, 10, 12, 16, 19],
    expertise: [[1, 2], [6, 2]],
    kits: [
      { id: 'rogue-a', name: 'Rapier, bow and daggers', items: 'leather-armor, rapier, shortbow, arrow*20, dagger*2, thieves-tools, burglars-pack', gold: 0 },
      { id: 'rogue-gold', name: 'Only gold', items: '', gold: 100 },
    ],
  }),
  older('sorcerer', {
    weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'crossbow-light'],
    subclassAt: 1,
    casting: { word: 'Known', spells: FULL_KNOWN.sorcerer },
    kits: [
      { id: 'sorcerer-a', name: 'Light crossbow and daggers', items: 'crossbow-light, crossbow-bolt*20, dagger*2, component-pouch, dungeoneers-pack', gold: 0 },
      { id: 'sorcerer-gold', name: 'Only gold', items: '', gold: 75 },
    ],
  }),
  older('warlock', {
    subclassAt: 1,
    casting: { word: 'Known', spells: FULL_KNOWN.warlock },
    kits: [
      { id: 'warlock-a', name: 'Leather armor, crossbow and daggers', items: 'leather-armor, crossbow-light, crossbow-bolt*20, dagger*2, component-pouch, scholars-pack', gold: 0 },
      { id: 'warlock-gold', name: 'Only gold', items: '', gold: 100 },
    ],
  }),
  older('wizard', {
    skills: { choose: 2, from: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'religion'], suggested: ['arcana', 'investigation'] },
    weapons: ['dagger', 'dart', 'sling', 'quarterstaff', 'crossbow-light'],
    subclassAt: 2,
    casting: { prepares: 'level' },
    kits: [
      { id: 'wizard-a', name: 'Staff and spellbook', items: 'quarterstaff, component-pouch, scholars-pack, spellbook', gold: 0 },
      { id: 'wizard-gold', name: 'Only gold', items: '', gold: 100 },
    ],
  }),
];

export const SUBCLASSES_2014: Record<string, [summary: string, data?: Record<string, unknown>]> = {
  'path-of-the-berserker': ['Pure fury. Strike once more every turn, and pay for it afterwards.'],
  'college-of-lore': ['Know everything, say it at the right moment, and steal spells from others.'],
  'life-domain': ['The best healer there is, in heavy armor.', { armor: ['heavy'] }],
  'circle-of-the-land': ['Magic from the land where you were taught: ice, desert, forest, swamp.', { cantripFrom: 'druid' }],
  champion: ['Simple and deadly. You land critical hits more often.'],
  'way-of-the-open-hand': ['Push, trip and stun with bare hands, and heal yourself.'],
  'oath-of-devotion': ['The knight from the stories: honest, brave, with a glowing weapon.'],
  hunter: ['Bring down whatever threatens the people behind you. You choose how.'],
  thief: ['Quick fingers, quiet feet, and a way up every wall.'],
  'draconic-bloodline': ['Dragon blood in your veins: tough skin, strong magic, one day wings.'],
  'the-fiend': ['A bargain with something from below. You grow stronger when others fall.'],
  'school-of-evocation': ['Fireballs that miss your friends and never miss your enemies.'],
};
