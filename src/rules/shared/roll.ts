import type { DiceGroup, DieKind, GameId, RolledDie, RollSpec, RollType } from '../types';

/** "+2", "−1", "+0". Uses a real minus sign, so it lines up in the interface. */
export function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value)}` : `+${value}`;
}

/** Dice and modifier in the notation players know: "2d12+2", "4d6kh3", "2d12+1−1d6". */
export function notation(dice: readonly DiceGroup[], modifier = 0): string {
  let text = '';
  for (const group of dice) {
    const sign = group.sign === -1 ? '-' : text ? '+' : '';
    const sides = group.sides === 100 ? '%' : String(group.sides);
    const keep = group.keep
      ? `k${group.keep.mode === 'lowest' ? 'l' : 'h'}${group.keep.count}`
      : '';
    text += `${sign}${group.count}d${sides}${keep}`;
  }
  if (modifier !== 0) text += modifier > 0 ? `${text ? '+' : ''}${modifier}` : String(modifier);
  return text || String(modifier);
}

export function group(count: number, sides: number, role = 'main', extra: Partial<DiceGroup> = {}): DiceGroup {
  return { count, sides, role, ...extra };
}

export interface SpecInput {
  label: string;
  gameId: GameId;
  rollType: string;
  dice: DiceGroup[];
  parts?: { label: string; value: number }[];
  /** Left out, it is the sum of the parts. */
  modifier?: number;
  target?: { label: string; value: number };
  damageType?: string;
}

/** Fills in the modifier and the notation, and drops parts that add nothing. */
export function spec(input: SpecInput): RollSpec {
  const parts = input.parts?.filter((part) => part.value !== 0);
  const modifier = input.modifier ?? (input.parts ?? []).reduce((sum, part) => sum + part.value, 0);
  return {
    label: input.label,
    gameId: input.gameId,
    rollType: input.rollType,
    dice: input.dice,
    modifier,
    ...(parts?.length ? { parts } : {}),
    ...(input.target ? { target: input.target } : {}),
    ...(input.damageType ? { damageType: input.damageType } : {}),
    notation: notation(input.dice, modifier),
  };
}

/** Same roll with other dice or another modifier. Keeps the notation right. */
export function respec(base: RollSpec, change: Partial<RollSpec>): RollSpec {
  const next = { ...base, ...change };
  return { ...next, notation: notation(next.dice, next.modifier) };
}

const TERM = /([+-]?)\s*(?:(\d*)d(\d+|%)|(\d+))/gi;

/** Reads "2d6+3" or "1d8 + 1d4 - 1". Anything it can't read is left out. */
export function parseDice(text: string, role = 'main'): { dice: DiceGroup[]; modifier: number } {
  const dice: DiceGroup[] = [];
  let modifier = 0;
  for (const match of text.replace(/−/g, '-').matchAll(TERM)) {
    const negative = match[1] === '-';
    if (match[3] !== undefined) {
      const sides = match[3] === '%' ? 100 : Number(match[3]);
      dice.push({ count: Number(match[2] || 1), sides, role, ...(negative ? { sign: -1 as const } : {}) });
    } else if (match[4] !== undefined) {
      modifier += negative ? -Number(match[4]) : Number(match[4]);
    }
  }
  return { dice, modifier };
}

/** The dice that count, optionally of one role. */
export function live(dice: readonly RolledDie[], role?: string): RolledDie[] {
  return dice.filter((die) => !die.dropped && (role === undefined || die.role === role));
}

const MINUS_ROLES = new Set(['disadvantage', 'minus']);

/** Adds up the dice that count. A die that is subtracted has the role "disadvantage" or "minus" here. */
export function sumDice(dice: readonly RolledDie[], subtract: ReadonlySet<string> = MINUS_ROLES): number {
  return live(dice).reduce((sum, die) => sum + (subtract.has(die.role) ? -die.value : die.value), 0);
}

/** Average result of a roll, for sorting and for a quick sense of how hard something hits. */
export function average(dice: readonly DiceGroup[], modifier = 0): number {
  const total = dice.reduce((sum, group) => {
    const each = (group.sides + 1) / 2;
    const count = group.keep ? group.keep.count : group.count;
    return sum + each * count * (group.sign ?? 1);
  }, 0);
  return total + modifier;
}

export function dieKind(sides: number): DieKind {
  return `d${sides}`;
}

/** Short way to write a RollType. */
export function rollType(
  id: string,
  heading: string,
  label: string,
  help: string,
  dice: DiceGroup[],
  rest: Partial<Omit<RollType, 'id' | 'group' | 'label' | 'help' | 'dice'>> = {},
): RollType {
  return { id, group: heading, label, help, dice, edge: 'none', compare: 'none', ...rest };
}

/** Plain dice that only need adding up. */
export function plainDice(gameId: GameId, kinds: number[], heading = 'Plain dice'): RollType[] {
  void gameId;
  return kinds.map((sides) =>
    rollType(`d${sides}`, heading, `d${sides}`, `One ${sides}-sided die.`, [group(1, sides)]),
  );
}
