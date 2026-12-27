import type { Feature } from '../types';
import { signed } from '../shared/roll';
import { capital, d20Roll, diceRoll, type Part } from './core';
import { at, type Hero } from './hero';
import { steps } from './make';

/** What a feature adds to the sheet besides its text: a counter, a roll, and one line with this hero's own numbers. */
export interface Effect {
  uses?: Feature['uses'];
  roll?: Feature['roll'];
  now?: string;
}
export type Effects = Record<string, (hero: Hero) => Effect>;

type Uses = NonNullable<Feature['uses']>;
const long = (max: number): Uses => ({ max: Math.max(1, max), per: 'long rest' });
const rest = (max: number): Uses => ({ max: Math.max(1, max), per: 'rest' });
/** All of them after a long rest, one of them after a short one. */
const slowly = (max: number): Uses => ({ max: Math.max(1, max), per: 'long rest', partly: { per: 'short rest', amount: 1 } });

const part = (label: string, value: number): Part => ({ label, value });
const dc = (hero: Hero, ability: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha') => 8 + hero.bonus + hero.mods[ability];
const damage = (hero: Hero, label: string, dice: string, parts: Part[] = [], type?: string) => diceRoll(hero.gameId, 'damage', label, dice, parts, type);
const heal = (hero: Hero, label: string, dice: string, parts: Part[] = []) => diceRoll(hero.gameId, 'heal', label, dice, parts);
const recover = (hero: Hero, label: string, dice: string, parts: Part[] = []) => diceRoll(hero.gameId, 'recover', label, dice, parts);
const extra = (hero: Hero, label: string, dice: string, parts: Part[] = []) => diceRoll(hero.gameId, 'bonus', label, dice, parts);

export const RAGES = steps({ 1: 2, 3: 3, 6: 4, 12: 5, 17: 6 });
export const RAGE_DAMAGE = steps({ 1: 2, 9: 3, 16: 4 });
export const MARTIAL_DIE = steps({ 1: 6, 5: 8, 11: 10, 17: 12 });
const INSPIRATION = steps({ 1: 6, 5: 8, 10: 10, 15: 12 });
const CLERIC_CHANNEL = steps({ 2: 2, 6: 3, 18: 4 });
const WILD_SHAPE = steps({ 2: 2, 6: 3, 17: 4 });
const SECOND_WIND = steps({ 1: 2, 4: 3, 10: 4 });
const FAVORED = steps({ 1: 2, 5: 3, 9: 4, 13: 5, 17: 6 });
export const INVOCATIONS = [1, 3, 3, 3, 5, 5, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10, 10, 10];
export const MONK_SPEED = steps({ 2: 10, 6: 15, 10: 20, 14: 25, 18: 30 });
export const sneakDice = (level: number) => Math.ceil(level / 2);

const breathDice = (level: number) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);

export const EFFECTS_2024: Effects = {
  /* Barbarian */
  'barbarian-rage': (h) => ({ uses: slowly(at(RAGES, h.level)), now: `${signed(at(RAGE_DAMAGE, h.level))} damage with Strength attacks, half damage from weapons.` }),
  'barbarian-brutal-strike': (h) => ({ roll: damage(h, 'Brutal Strike', h.level >= 17 ? '2d10' : '1d10') }),
  'barbarian-relentless-rage': (h) => ({ roll: d20Roll(h.gameId, 'save', 'Relentless Rage, Constitution', [part('Constitution', h.mods.con), part('Proficiency', h.bonus)], { target: part('DC', 10) }), now: `You come back with ${h.level * 2} Hit Points. The DC rises by 5 each time.` }),
  'barbarian-persistent-rage': () => ({ uses: long(1) }),
  'path-of-the-berserker-frenzy': (h) => ({ roll: damage(h, 'Frenzy', `${at(RAGE_DAMAGE, h.level)}d6`) }),
  'path-of-the-berserker-intimidating-presence': (h) => ({ uses: long(1), now: `Wisdom save, DC ${dc(h, 'str')}.` }),
  /* Bard */
  'bard-bardic-inspiration': (h) => ({ uses: h.level >= 5 ? rest(h.mods.cha) : long(h.mods.cha), roll: extra(h, 'Bardic Inspiration', `1d${at(INSPIRATION, h.level)}`), now: `Your die is a d${at(INSPIRATION, h.level)}.` }),
  /* Cleric */
  'cleric-channel-divinity': (h) => ({ uses: slowly(at(CLERIC_CHANNEL, h.level)), roll: heal(h, 'Divine Spark', `${h.level >= 18 ? 4 : h.level >= 13 ? 3 : h.level >= 7 ? 2 : 1}d8`, [part('Wisdom', h.mods.wis)]), now: `Saving throws against it have DC ${dc(h, 'wis')}.` }),
  'cleric-sear-undead': (h) => ({ roll: damage(h, 'Sear Undead', `${Math.max(1, h.mods.wis)}d8`, [], 'radiant') }),
  'cleric-blessed-strikes': (h) => (h.choices.strikes?.toString() === 'cleric-divine-strike' ? { roll: damage(h, 'Divine Strike', h.level >= 14 ? '2d8' : '1d8', [], 'radiant') } : {}),
  'cleric-divine-intervention': () => ({ uses: long(1) }),
  'life-domain-preserve-life': (h) => ({ now: `You share out ${h.level * 5} Hit Points.` }),
  /* Druid */
  'druid-wild-shape': (h) => ({ uses: slowly(at(WILD_SHAPE, h.level)), now: `Up to CR ${h.level >= 8 ? '1' : h.level >= 4 ? '1/2' : '1/4'}${h.level >= 8 ? ', also with wings' : ', no flying'}, for ${Math.floor(h.level / 2)} ${h.level < 4 ? 'hour' : 'hours'}. You get ${h.level} temporary Hit Points.` }),
  'druid-elemental-fury': (h) => (h.choices.strikes?.toString() === 'druid-primal-strike' ? { roll: damage(h, 'Primal Strike', h.level >= 15 ? '2d8' : '1d8') } : {}),
  'circle-of-the-land-lands-aid': (h) => ({ roll: damage(h, 'Land’s Aid', `${h.level >= 14 ? 4 : h.level >= 10 ? 3 : 2}d6`, [], 'necrotic'), now: `Constitution save, DC ${dc(h, 'wis')}. The same dice heal one friend.` }),
  'circle-of-the-land-natural-recovery': () => ({ uses: long(1) }),
  /* Fighter */
  'fighter-second-wind': (h) => ({ uses: slowly(at(SECOND_WIND, h.level)), roll: recover(h, 'Second Wind', '1d10', [part('Fighter level', h.level)]) }),
  'fighter-action-surge': (h) => ({ uses: rest(h.level >= 17 ? 2 : 1) }),
  'fighter-tactical-mind': (h) => ({ roll: extra(h, 'Tactical Mind', '1d10') }),
  'fighter-indomitable': (h) => ({ uses: long(h.level >= 17 ? 3 : h.level >= 13 ? 2 : 1), now: `Add ${signed(h.level)} to the new roll.` }),
  /* Monk */
  'monk-martial-arts': (h) => ({ now: `Your Martial Arts die is a d${at(MARTIAL_DIE, h.level)}.` }),
  'monk-monks-focus': (h) => ({ now: `You have ${h.level} Focus Points. Saving throws against your techniques have DC ${dc(h, 'wis')}.` }),
  'monk-uncanny-metabolism': (h) => ({ uses: long(1), roll: recover(h, 'Uncanny Metabolism', `1d${at(MARTIAL_DIE, h.level)}`, [part('Monk level', h.level)]) }),
  'monk-deflect-attacks': (h) => ({ roll: extra(h, 'Deflect Attacks', '1d10', [part('Dexterity', h.mods.dex), part('Monk level', h.level)]) }),
  'monk-slow-fall': (h) => ({ now: `${h.level * 5} damage less from a fall.` }),
  'monk-stunning-strike': (h) => ({ now: `Constitution save, DC ${dc(h, 'wis')}.` }),
  'warrior-of-the-open-hand-open-hand-technique': (h) => ({ now: `Saving throws against it have DC ${dc(h, 'wis')}.` }),
  'warrior-of-the-open-hand-wholeness-of-body': (h) => ({ uses: long(h.mods.wis), roll: recover(h, 'Wholeness of Body', `1d${at(MARTIAL_DIE, h.level)}`, [part('Wisdom', h.mods.wis)]) }),
  'warrior-of-the-open-hand-quivering-palm': (h) => ({ roll: damage(h, 'Quivering Palm', '10d12', [], 'force'), now: `Constitution save, DC ${dc(h, 'wis')}.` }),
  /* Paladin */
  'paladin-lay-on-hands': (h) => ({ now: `Your pool holds ${h.level * 5} Hit Points.` }),
  'paladin-paladins-smite': () => ({ uses: long(1) }),
  'paladin-channel-divinity': (h) => ({ uses: slowly(h.level >= 11 ? 3 : 2) }),
  'paladin-faithful-steed': () => ({ uses: long(1) }),
  'paladin-aura-of-protection': (h) => ({ now: `${signed(Math.max(1, h.mods.cha))} to all saving throws for you and friends within ${h.level >= 18 ? 30 : 10} feet. It is already in your numbers.` }),
  'paladin-abjure-foes': (h) => ({ now: `Wisdom save, DC ${dc(h, 'cha')}, for up to ${Math.max(1, h.mods.cha)} creatures.` }),
  'paladin-radiant-strikes': (h) => ({ roll: damage(h, 'Radiant Strikes', '1d8', [], 'radiant') }),
  'oath-of-devotion-sacred-weapon': (h) => ({ now: `${signed(Math.max(1, h.mods.cha))} to attack rolls with that weapon.` }),
  'oath-of-devotion-holy-nimbus': () => ({ uses: long(1) }),
  /* Ranger */
  'ranger-favored-enemy': (h) => ({ uses: long(at(FAVORED, h.level)), now: 'Each one is a free Hunter’s Mark.' }),
  'ranger-tireless': (h) => ({ uses: long(h.mods.wis), roll: extra(h, 'Temporary Hit Points', '1d8', [part('Wisdom', Math.max(1, h.mods.wis))]) }),
  'ranger-natures-veil': (h) => ({ uses: long(h.mods.wis) }),
  /* Rogue */
  'rogue-sneak-attack': (h) => ({ roll: damage(h, 'Sneak Attack', `${sneakDice(h.level)}d6`), now: `${sneakDice(h.level)}d6 extra damage, once a turn.` }),
  'rogue-cunning-strike': (h) => ({ now: `Saving throws against it have DC ${dc(h, 'dex')}.` }),
  'rogue-stroke-of-luck': () => ({ uses: rest(1) }),
  /* Sorcerer */
  'sorcerer-innate-sorcery': () => ({ uses: long(2) }),
  'sorcerer-font-of-magic': (h) => ({ now: `You have ${h.level} Sorcery Points.` }),
  'sorcerer-sorcerous-restoration': (h) => ({ uses: long(1), now: `${Math.floor(h.level / 2)} Sorcery Points back after a short rest.` }),
  'draconic-sorcery-dragon-wings': () => ({ uses: long(1) }),
  'draconic-sorcery-dragon-companion': () => ({ uses: long(1) }),
  /* Warlock */
  'warlock-magical-cunning': () => ({ uses: long(1) }),
  'warlock-contact-patron': () => ({ uses: long(1) }),
  'warlock-mystic-arcanum': (h) => ({ uses: long(h.level >= 17 ? 4 : h.level >= 15 ? 3 : h.level >= 13 ? 2 : 1), now: 'Each of your high spells once a day.' }),
  'fiend-patron-dark-ones-blessing': (h) => ({ now: `${Math.max(1, h.mods.cha + h.level)} temporary Hit Points.` }),
  'fiend-patron-dark-ones-own-luck': (h) => ({ uses: long(h.mods.cha), roll: extra(h, 'Dark One’s Own Luck', '1d10') }),
  'fiend-patron-hurl-through-hell': (h) => ({ uses: long(1), roll: damage(h, 'Hurl Through Hell', '8d10', [], 'psychic'), now: `Charisma save, DC ${dc(h, 'cha')}.` }),
  /* Wizard */
  'wizard-arcane-recovery': (h) => ({ uses: long(1), now: `Slots worth ${Math.ceil(h.level / 2)} levels together, none above level 5.` }),
  'wizard-signature-spells': () => ({ uses: rest(2) }),
  'evoker-empowered-evocation': (h) => ({ now: `${signed(h.mods.int)} damage.` }),
  /* Species */
  'dragonborn-breath-weapon': (h) => {
    const type = (h.lineage?.data?.damageType as string | undefined) ?? undefined;
    return { uses: long(h.bonus), roll: damage(h, 'Breath Weapon', `${breathDice(h.level)}d10`, [], type), now: `${type ? `${capital(type)}. ` : ''}Dexterity save, DC ${dc(h, 'con')}.` };
  },
  'dragonborn-draconic-flight': () => ({ uses: long(1) }),
  'dwarf-stonecunning': (h) => ({ uses: long(h.bonus) }),
  'goliath-giant-ancestry': (h) => ({ uses: long(h.bonus) }),
  'goliath-gift-fire': (h) => ({ roll: damage(h, 'Fire’s Burn', '1d10', [], 'fire') }),
  'goliath-gift-frost': (h) => ({ roll: damage(h, 'Frost’s Chill', '1d6', [], 'cold') }),
  'goliath-gift-stone': (h) => ({ roll: extra(h, 'Stone’s Endurance', '1d12', [part('Constitution', h.mods.con)]) }),
  'goliath-gift-storm': (h) => ({ roll: damage(h, 'Storm’s Thunder', '1d8', [], 'thunder') }),
  'goliath-large-form': () => ({ uses: long(1) }),
  'orc-adrenaline-rush': (h) => ({ uses: rest(h.bonus), now: `${h.bonus} temporary Hit Points.` }),
  'orc-relentless-endurance': () => ({ uses: long(1) }),
};

/** Traits of a species that begin at a higher level. */
export const TRAIT_LEVEL: Record<string, number> = { 'dragonborn-draconic-flight': 5, 'goliath-large-form': 5 };
