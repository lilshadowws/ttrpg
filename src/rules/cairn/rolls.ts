import type { DiceGroup, RolledDie, RollOutcome, RollSpec, RollType } from '../types';
import { group, live, plainDice, respec, rollType, spec, sumDice } from '../shared/roll';

/** How dice work in Cairn: roll your ability or lower on a d20, and never roll to hit. */

export const GAME = 'cairn';

export const ABILITIES = [
  { id: 'str', label: 'Strength', short: 'STR', help: 'Lifting gates, bending bars, holding on, standing poison.' },
  { id: 'dex', label: 'Dexterity', short: 'DEX', help: 'Dodging, climbing, sneaking, keeping your balance, being first.' },
  { id: 'wil', label: 'Willpower', short: 'WIL', help: 'Persuading, lying, scaring people, staying calm, holding a spell.' },
] as const;
export type AbilityId = (typeof ABILITIES)[number]['id'];

const GREEN = '#46a052';

export const saveRoll = (label: string, short: string, score?: number): RollSpec =>
  spec({ label, gameId: GAME, rollType: 'save', dice: [group(1, 20, 'main', { color: GREEN })], ...(score === undefined ? {} : { target: { label: short, value: score } }) });

/** One die, or several of which only the highest counts. */
export function damage(label: string, sides: number[]): RollSpec {
  const same = sides.every((die) => die === sides[0]);
  const dice: DiceGroup[] =
    sides.length === 1 ? [group(1, sides[0], 'damage')] : same ? [group(sides.length, sides[0], 'damage', { keep: { mode: 'highest', count: 1 } })] : sides.map((die) => group(1, die, 'damage'));
  return spec({ label: `${label}, damage`, gameId: GAME, rollType: sides.length === 1 ? 'damage' : 'best', dice });
}

export const ROLL_TYPES: RollType[] = [
  rollType('save', 'Core', 'Save', 'Roll a d20. The same as your ability or lower, and you make it. A 1 always works, a 20 never does.', [group(1, 20, 'main', { color: GREEN })], { compare: 'at-most', targetLabel: 'Ability' }),
  rollType('fate', 'Core', 'Die of Fate', 'When it is only up to luck: 4 or more is good for the heroes.', [group(1, 6)], { compare: 'bands' }),
  rollType('damage', 'Combat', 'Damage', 'There is no roll to hit. Take the Armor of the target off, the rest hurts. Enhanced: always a d12. Impaired: always a d4.', [group(1, 6, 'damage')], { edge: 'plus-minus' }),
  rollType('best', 'Combat', 'Two weapons', 'Two weapons, or several attackers on one target: roll them all, and only the highest die counts.', [group(2, 6, 'damage', { keep: { mode: 'highest', count: 1 } })], { edge: 'plus-minus' }),
  rollType('reaction', 'Warden', 'Reaction', 'How strangers feel about you when it is not clear.', [group(2, 6)], { compare: 'bands' }),
  rollType('ability', 'New hero', 'Ability', 'Three d6 for each ability, in order. Then you may swap two of them.', [group(3, 6)]),
  ...plainDice(GAME, [4, 6, 8, 10, 12, 20, 100]),
];

const REACTIONS: [upTo: number, title: string, detail: string][] = [
  [2, 'Hostile', 'They want you gone, or worse.'],
  [5, 'Wary', 'They keep their distance and a hand on the knife.'],
  [8, 'Curious', 'They want to know who you are.'],
  [11, 'Kind', 'They mean you well.'],
  [12, 'Helpful', 'They go out of their way for you.'],
];

export function interpret(roll: RollSpec, dice: RolledDie[]): RollOutcome {
  const kept = live(dice);
  const total = (roll.rollType === 'best' ? Math.max(0, ...kept.map((die) => die.value)) : sumDice(dice)) + roll.modifier;
  const base = { total, effects: [] };
  switch (roll.rollType) {
    case 'save': {
      const face = kept[0]?.value ?? total;
      if (face === 1) return { ...base, tone: 'critical', title: 'You make it', detail: 'A 1 always works.' };
      if (face === 20) return { ...base, tone: 'fumble', title: 'It goes wrong', detail: 'A 20 never works, however good you are.' };
      if (!roll.target) return { ...base, tone: 'neutral', title: String(total), detail: `It works for everybody whose ability is ${total} or more.` };
      const { label, value } = roll.target;
      return total <= value
        ? { ...base, tone: 'success', title: 'You make it', detail: `${total} is not more than ${label} ${value}.` }
        : { ...base, tone: 'failure', title: 'It goes wrong', detail: `${total} is more than ${label} ${value}. Lower would have been better.` };
    }
    case 'fate':
      return total >= 4
        ? { ...base, tone: 'success', title: 'Luck is with you', detail: 'With 4 or more it turns out well for the heroes.' }
        : { ...base, tone: 'failure', title: 'Bad luck', detail: 'With 3 or less it turns out badly.' };
    case 'reaction': {
      const [, title, detail] = REACTIONS.find(([upTo]) => total <= upTo) ?? REACTIONS[4];
      return { ...base, tone: total <= 5 ? 'failure' : total >= 9 ? 'success' : 'mixed', title, detail };
    }
    case 'damage':
      return { ...base, tone: 'neutral', title: `${total} damage`, detail: 'Take off the Armor of the target.' };
    case 'best':
      return { ...base, tone: 'neutral', title: `${total} damage`, detail: 'Only the highest die counts. Take off the Armor of the target.' };
    default:
      return { ...base, tone: 'neutral', title: String(total), detail: '' };
  }
}

/** An attack from a good position rolls a d12, one from a bad position a d4, whatever the weapon. Saves have nothing like that. */
export function withEdge(roll: RollSpec, edge: number): RollSpec {
  if (!edge || (roll.rollType !== 'damage' && roll.rollType !== 'best')) return roll;
  return respec(roll, { rollType: 'damage', dice: [group(1, edge > 0 ? 12 : 4, 'damage')] });
}
