import type { Feature } from '../types';
import { picks } from '../shared/creation';
import { signed } from '../shared/roll';
import { abilityName, capital, d20Roll, diceRoll, type Part } from './core';
import { type Effects, RAGE_DAMAGE, RAGES, sneakDice } from './effects-2024';
import { at, type Hero } from './hero';
import { steps } from './make';

/** Counters, rolls and numbers of the class features in the 2014 rules. */

type Uses = NonNullable<Feature['uses']>;
const long = (max: number): Uses => ({ max: Math.max(1, max), per: 'long rest' });
const rest = (max: number): Uses => ({ max: Math.max(1, max), per: 'rest' });
const part = (label: string, value: number): Part => ({ label, value });
const dc = (hero: Hero, ability: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha') => 8 + hero.bonus + hero.mods[ability];
const damage = (hero: Hero, label: string, dice: string, parts: Part[] = [], type?: string) => diceRoll(hero.gameId, 'damage', label, dice, parts, type);
const recover = (hero: Hero, label: string, dice: string, parts: Part[] = []) => diceRoll(hero.gameId, 'recover', label, dice, parts);
const extra = (hero: Hero, label: string, dice: string, parts: Part[] = []) => diceRoll(hero.gameId, 'bonus', label, dice, parts);

/** What was chosen for a feature, in words. */
const said = (hero: Hero, field: string) => {
  const names = hero.look.many('class-options', picks(hero.choices, field)).map((entry) => entry.name);
  return names.length ? { now: `${names.join(', ')}.` } : {};
};

const INSPIRATION = steps({ 1: 6, 5: 8, 10: 10, 15: 12 });
const SONG = steps({ 2: 6, 9: 8, 13: 10, 17: 12 });
const breathDice = (level: number) => (level >= 16 ? 5 : level >= 11 ? 4 : level >= 6 ? 3 : 2);
export const INVOCATIONS_2014 = steps({ 2: 2, 5: 3, 7: 4, 9: 5, 12: 6, 15: 7, 18: 8 });
export const METAMAGIC_2014 = steps({ 3: 2, 10: 3, 17: 4 });

export const EFFECTS_2014: Effects = {
  /* Barbarian */
  'barbarian-rage': (h) => ({ ...(h.level < 20 ? { uses: long(at(RAGES, h.level)) } : {}), now: `${signed(at(RAGE_DAMAGE, h.level))} damage with Strength attacks, half damage from weapons.${h.level >= 20 ? ' As often as you like.' : ''}` }),
  'barbarian-brutal-critical': (h) => ({ now: `${h.level >= 17 ? 'Three more weapon dice' : h.level >= 13 ? 'Two more weapon dice' : 'One more weapon die'} on a critical hit.` }),
  'barbarian-relentless-rage': (h) => ({ roll: d20Roll(h.gameId, 'save', 'Relentless Rage, Constitution', [part('Constitution', h.mods.con), part('Proficiency', h.bonus)], { target: part('DC', 10) }), now: 'The DC rises by 5 each time, until you rest.' }),
  'path-of-the-berserker-intimidating-presence': (h) => ({ now: `Wisdom save, DC ${dc(h, 'cha')}.` }),
  /* Bard */
  'bard-bardic-inspiration': (h) => ({ uses: h.level >= 5 ? rest(h.mods.cha) : long(h.mods.cha), roll: extra(h, 'Bardic Inspiration', `1d${at(INSPIRATION, h.level)}`), now: `Your die is a d${at(INSPIRATION, h.level)}.` }),
  'bard-song-of-rest': (h) => ({ roll: diceRoll(h.gameId, 'heal', 'Song of Rest', `1d${at(SONG, h.level)}`), now: `A d${at(SONG, h.level)} for everybody who spends a Hit Die in a short rest.` }),
  /* Cleric */
  'cleric-channel-divinity': (h) => ({ uses: rest(h.level >= 18 ? 3 : h.level >= 6 ? 2 : 1), now: `Saving throws against it have DC ${dc(h, 'wis')}.` }),
  'cleric-destroy-undead': (h) => ({ now: `Undead up to CR ${h.level >= 17 ? '4' : h.level >= 14 ? '3' : h.level >= 11 ? '2' : h.level >= 8 ? '1' : '1/2'} are destroyed at once.` }),
  'cleric-divine-intervention': (h) => ({ uses: long(1), roll: diceRoll(h.gameId, 'percent', 'Divine Intervention', '1d100'), now: h.level >= 20 ? 'It always works.' : `It works with ${h.level} or less. After a success you wait 7 days.` }),
  'life-domain-channel-divinity-preserve-life': (h) => ({ now: `You share out ${h.level * 5} Hit Points.` }),
  'life-domain-divine-strike': (h) => ({ roll: damage(h, 'Divine Strike', h.level >= 14 ? '2d8' : '1d8', [], 'radiant') }),
  /* Druid */
  'druid-wild-shape': (h) => ({ ...(h.level < 20 ? { uses: rest(2) } : {}), now: `Up to CR ${h.level >= 8 ? '1' : h.level >= 4 ? '1/2, no flying' : '1/4, no flying or swimming'}, for ${Math.floor(h.level / 2)} ${h.level < 4 ? 'hour' : 'hours'}.` }),
  'circle-of-the-land-natural-recovery': (h) => ({ uses: long(1), now: `Slots worth ${Math.ceil(h.level / 2)} levels together, none above level 5.` }),
  /* Fighter */
  'fighter-second-wind': (h) => ({ uses: rest(1), roll: recover(h, 'Second Wind', '1d10', [part('Fighter level', h.level)]) }),
  'fighter-action-surge': (h) => ({ uses: rest(h.level >= 17 ? 2 : 1) }),
  'fighter-indomitable': (h) => ({ uses: long(h.level >= 17 ? 3 : h.level >= 13 ? 2 : 1) }),
  'champion-survivor': (h) => ({ now: `${5 + h.mods.con} Hit Points at the start of your turn while you have less than half.` }),
  /* Monk */
  'monk-martial-arts': (h) => ({ now: `Your Martial Arts die is a d${h.level >= 17 ? 10 : h.level >= 11 ? 8 : h.level >= 5 ? 6 : 4}.` }),
  'monk-ki': (h) => ({ now: `You have ${h.level} ki points. Saving throws against your techniques have DC ${dc(h, 'wis')}.` }),
  'monk-deflect-missiles': (h) => ({ roll: extra(h, 'Deflect Missiles', '1d10', [part('Dexterity', h.mods.dex), part('Monk level', h.level)]) }),
  'monk-slow-fall': (h) => ({ now: `${h.level * 5} damage less from a fall.` }),
  'monk-stunning-strike': (h) => ({ now: `Constitution save, DC ${dc(h, 'wis')}.` }),
  'way-of-the-open-hand-open-hand-technique': (h) => ({ now: `Saving throws against it have DC ${dc(h, 'wis')}.` }),
  'way-of-the-open-hand-wholeness-of-body': (h) => ({ uses: long(1), now: `You get ${h.level * 3} Hit Points back.` }),
  'way-of-the-open-hand-quivering-palm': (h) => ({ roll: damage(h, 'Quivering Palm', '10d10', [], 'necrotic'), now: `Constitution save, DC ${dc(h, 'wis')}.` }),
  /* Paladin */
  'paladin-divine-sense': (h) => ({ uses: long(1 + h.mods.cha) }),
  'paladin-lay-on-hands': (h) => ({ now: `Your pool holds ${h.level * 5} Hit Points.` }),
  'paladin-divine-smite': (h) => ({ roll: damage(h, 'Divine Smite', '2d8', [], 'radiant'), now: '2d8 with a level 1 slot, 1d8 more for each level above that, 5d8 at most. 1d8 more against undead and fiends.' }),
  'paladin-aura-of-protection': (h) => ({ now: `${signed(Math.max(1, h.mods.cha))} to all saving throws for you and friends within ${h.level >= 18 ? 30 : 10} feet. It is already in your numbers.` }),
  'paladin-improved-divine-smite': (h) => ({ roll: damage(h, 'Improved Divine Smite', '1d8', [], 'radiant') }),
  'paladin-cleansing-touch': (h) => ({ uses: long(h.mods.cha) }),
  'oath-of-devotion-channel-divinity': (h) => ({ uses: rest(1), now: `Saving throws against it have DC ${dc(h, 'cha')}. Sacred Weapon adds ${signed(Math.max(1, h.mods.cha))} to hit.` }),
  'oath-of-devotion-holy-nimbus': () => ({ uses: long(1) }),
  /* Ranger */
  'ranger-favored-enemy': (h) => said(h, 'favored-enemy'),
  'ranger-natural-explorer': (h) => said(h, 'terrain'),
  /* Rogue */
  'rogue-sneak-attack': (h) => ({ roll: damage(h, 'Sneak Attack', `${sneakDice(h.level)}d6`), now: `${sneakDice(h.level)}d6 extra damage, once a turn.` }),
  'rogue-stroke-of-luck': () => ({ uses: rest(1) }),
  /* Sorcerer */
  'sorcerer-font-of-magic': (h) => ({ now: `You have ${h.level} sorcery points.` }),
  'draconic-bloodline-dragon-ancestor': (h) => said(h, 'ancestor'),
  'draconic-bloodline-elemental-affinity': (h) => (h.element ? { now: `${signed(h.mods.cha)} damage with ${h.element} spells.` } : {}),
  'draconic-bloodline-draconic-presence': (h) => ({ now: `Wisdom save, DC ${dc(h, 'cha')}. It costs 5 sorcery points.` }),
  /* Warlock */
  'warlock-mystic-arcanum': (h) => ({ uses: long(h.level >= 17 ? 4 : h.level >= 15 ? 3 : h.level >= 13 ? 2 : 1), now: 'Each of your high spells once a day.' }),
  'warlock-eldritch-master': () => ({ uses: long(1) }),
  'the-fiend-dark-ones-blessing': (h) => ({ now: `${Math.max(1, h.mods.cha + h.level)} temporary Hit Points.` }),
  'the-fiend-dark-ones-own-luck': (h) => ({ uses: rest(1), roll: extra(h, 'Dark One’s Own Luck', '1d10') }),
  'the-fiend-hurl-through-hell': (h) => ({ uses: long(1), roll: damage(h, 'Hurl Through Hell', '10d10', [], 'psychic') }),
  /* Wizard */
  'wizard-arcane-recovery': (h) => ({ uses: long(1), now: `Slots worth ${Math.ceil(h.level / 2)} levels together, none above level 5.` }),
  'wizard-signature-spells': () => ({ uses: rest(2) }),
  'school-of-evocation-empowered-evocation': (h) => ({ now: `${signed(h.mods.int)} damage.` }),
  /* Peoples */
  'dragonborn-breath-weapon': (h) => {
    const data = h.lineage?.data ?? {};
    const type = typeof data.damageType === 'string' ? data.damageType : undefined;
    const shape = typeof data.shape === 'string' ? `${capital(data.shape)}. ` : '';
    return { uses: rest(1), roll: damage(h, 'Breath Weapon', `${breathDice(h.level)}d6`, [], type), now: `${shape}${abilityName(typeof data.save === 'string' ? data.save : 'dex')} save, DC ${dc(h, 'con')}.` };
  },
  'half-orc-relentless-endurance': () => ({ uses: long(1) }),
};
