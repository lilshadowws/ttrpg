import type { DiceGroup, RolledDie, RollOutcome, RollSpec, RollType } from '../types';
import { group, parseDice, plainDice, respec, rollType, signed, spec, sumDice } from '../shared/roll';

/** How dice work in Dungeon World: two d6 and a stat, and three things that can happen. */

export const GAME = 'dungeon-world';

export const STATS = [
  { id: 'str', label: 'Strength', short: 'STR', debility: 'Weak', help: 'Fighting up close, and powering through.' },
  { id: 'dex', label: 'Dexterity', short: 'DEX', debility: 'Shaky', help: 'Shooting, sneaking, getting out of the way.' },
  { id: 'con', label: 'Constitution', short: 'CON', debility: 'Sick', help: 'Defending others, enduring, and staying alive.' },
  { id: 'int', label: 'Intelligence', short: 'INT', debility: 'Stunned', help: 'Knowing things, quick thinking, and wizard spells.' },
  { id: 'wis', label: 'Wisdom', short: 'WIS', debility: 'Confused', help: 'Noticing things, a strong will, and prayers.' },
  { id: 'cha', label: 'Charisma', short: 'CHA', debility: 'Scarred', help: 'Talking people into things, and charm.' },
] as const;
export type StatId = (typeof STATS)[number]['id'];
export const statOf = (id: string) => STATS.find((stat) => stat.id === id);

export const modifierOf = (score: number) => (score <= 3 ? -3 : score <= 5 ? -2 : score <= 8 ? -1 : score <= 12 ? 0 : score <= 15 ? 1 : score <= 17 ? 2 : 3);

const PINK = '#d0468f';
type Parts = { label: string; value: number }[];

export const moveRoll = (label: string, parts: Parts = [], kind = 'move'): RollSpec => spec({ label, gameId: GAME, rollType: kind, dice: [group(2, 6, 'main', { color: PINK })], parts });

/** Reads "d8+1", "b[2d6]+3", "w[2d8–2]": b keeps the best die, w the worst. */
export function damageRoll(label: string, dice: string, parts: Parts = [], kind = 'damage'): RollSpec {
  const text = dice.replace(/[–−]/g, '-');
  const read = parseDice(text.replace(/[bw]\[|\]/g, ''), kind === 'damage' ? 'damage' : 'bonus');
  const keep = /b\[/.test(text) ? 'highest' : /w\[/.test(text) ? 'lowest' : undefined;
  const groups: DiceGroup[] = read.dice.map((entry) => (keep && entry.count > 1 ? { ...entry, keep: { mode: keep, count: 1 } } : entry));
  return spec({ label: kind === 'damage' ? `${label}, damage` : label, gameId: GAME, rollType: kind, dice: groups, parts: [{ label: 'Damage', value: read.modifier }, ...parts] });
}

export const ROLL_TYPES: RollType[] = [
  rollType('move', 'Core', 'Move', 'Roll 2d6 and add the stat that the move names. 10 or more: it works. 7 to 9: it works, but it costs you something. 6 or less: trouble, and you mark experience.', [group(2, 6, 'main', { color: PINK })], { edge: 'plus-minus', compare: 'bands' }),
  rollType('last-breath', 'Core', 'Last breath', 'When you are dying: 2d6, and nothing is added. You are standing in front of Death.', [group(2, 6)], { compare: 'bands' }),
  rollType('damage', 'Combat', 'Damage', 'The die of your class, and what the weapon adds. The target takes off its armor.', [group(1, 8, 'damage')], { edge: 'none' }),
  rollType('healing', 'Combat', 'Healing', 'Hit points that come back.', [group(1, 8, 'bonus')]),
  ...plainDice(GAME, [4, 6, 8, 10, 12, 20, 100]),
];

export function interpret(roll: RollSpec, dice: RolledDie[]): RollOutcome {
  const total = sumDice(dice) + roll.modifier;
  const base = { total, effects: [] };
  switch (roll.rollType) {
    case 'move':
      if (total >= 10) return { ...base, tone: total >= 12 ? 'critical' : 'success', title: `${total}: it works`, detail: 'Read what the move says for 10 or more.' };
      if (total >= 7) return { ...base, tone: 'mixed', title: `${total}: it works, but`, detail: 'Read what the move says for 7 to 9. There is a price, a choice or a danger.' };
      return { ...base, tone: 'failure', title: `${total}: trouble`, detail: 'The Game Master says what happens now. You learn from it: mark 1 experience.', effects: [{ resource: 'xp', amount: 1, who: 'roller' }] };
    case 'last-breath':
      if (total >= 10) return { ...base, tone: 'success', title: 'You have cheated Death', detail: 'You are in a bad spot, but you are still alive.' };
      if (total >= 7) return { ...base, tone: 'mixed', title: 'Death offers you a bargain', detail: 'Take it and live, or refuse and go through the Black Gates.' };
      return { ...base, tone: 'fumble', title: 'Your time has come', detail: 'You are marked as Death’s own, and you will cross over soon. The Game Master tells you when.' };
    case 'damage': {
      const hurt = Math.max(0, total);
      return { ...base, total: hurt, tone: 'neutral', title: `${hurt} damage`, detail: 'The target takes off its armor.' };
    }
    case 'healing':
      return { ...base, tone: 'success', title: `${Math.max(0, total)} hit points back`, detail: 'Never more than your highest number.' };
    default:
      return { ...base, tone: 'neutral', title: String(total), detail: '' };
  }
}

/** "+1 forward" and "−1 forward". */
export function withEdge(roll: RollSpec, edge: number): RollSpec {
  if (!edge || roll.rollType !== 'move') return roll;
  const value = edge > 0 ? 1 : -1;
  return respec(roll, { modifier: roll.modifier + value, parts: [...(roll.parts ?? []), { label: `Forward ${signed(value)}`, value }] });
}
