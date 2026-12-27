/** Rolls a formula: turns the tree from notation.ts into dice with values, and a total. */
import type { RolledDie } from '@/core/dice/types';
import {
  arithmetic,
  callFunction,
  matches,
  MAX_DICE,
  type Condition,
  type Face,
  type Modifier,
  type Node,
  type Sides,
} from './notation';
import type { Rng } from './rng';

/** Extra throws one die can cause by exploding or being rerolled. */
const MAX_CHAIN = 30;

export interface Evaluation {
  total: number;
  dice: RolledDie[];
  /** "(8 + 11) + 2" with dropped dice in brackets. */
  breakdown: string;
  /** Successes were counted, so the total is a number of dice and not a sum. */
  counted: boolean;
}

/** One result inside a dice term. A percentile roll or a compounding die is several dice that act as one. */
interface Entry {
  dice: RolledDie[];
  value: number;
  kept: boolean;
}

/** Throws dice one after the other and keeps them all in order. */
export class Roller {
  readonly dice: RolledDie[] = [];
  counted = false;
  private readonly rng: Rng;
  private readonly prefix: string;

  constructor(rng: Rng, prefix: string) {
    this.rng = rng;
    this.prefix = prefix;
  }

  private add(die: Omit<RolledDie, 'id' | 'kept' | 'sign'>): RolledDie {
    const full: RolledDie = {
      id: `${this.prefix}${this.dice.length}`,
      kept: true,
      sign: 1,
      ...die,
    };
    this.dice.push(full);
    return full;
  }

  /** Throws one die of this kind and gives it its number. */
  throwOne(sides: Sides, wave: number, extra: Pick<RolledDie, 'role' | 'tag'>): Entry {
    if (sides.kind === 'percent') {
      const value = this.rng.die(100);
      const tens = Math.floor(value / 10) % 10;
      const ones = value % 10;
      // 00 and 0 together mean one hundred.
      const zero = tens === 0 && ones === 0;
      const a = this.add({
        ...extra,
        sides: 10,
        natural: tens === 0 ? 10 : tens,
        value: zero ? 100 : tens * 10,
        face: `${tens}0`,
        role: 'tens',
        wave,
      });
      const b = this.add({
        ...extra,
        sides: 10,
        natural: ones === 0 ? 10 : ones,
        value: ones,
        face: `${ones}`,
        role: 'ones',
        wave,
      });
      return { dice: [a, b], value, kept: true };
    }
    if (sides.kind === 'fate') {
      const natural = this.rng.die(3);
      const value = natural - 2;
      const die = this.add({
        ...extra,
        sides: 3,
        natural,
        value,
        face: value < 0 ? '−' : value > 0 ? '+' : ' ',
        role: extra.role ?? 'fate',
        wave,
      });
      return { dice: [die], value, kept: true };
    }
    if (sides.kind === 'faces') {
      const natural = this.rng.die(sides.faces.length);
      const face: Face = sides.faces[natural - 1];
      const value = typeof face === 'number' ? face : 0;
      const die = this.add({
        ...extra,
        sides: sides.faces.length,
        natural,
        value,
        face: String(face),
        faces: sides.faces.map(String),
        wave,
      });
      return { dice: [die], value, kept: true };
    }
    const value = this.rng.die(sides.sides);
    return { dice: [this.add({ ...extra, sides: sides.sides, value, wave })], value, kept: true };
  }

  roll(node: Extract<Node, { type: 'dice' }>): Entry[] {
    const extra = {
      ...(node.role ? { role: node.role } : {}),
      ...(node.tag ? { tag: node.tag } : {}),
    };
    let entries: Entry[] = [];
    for (let i = 0; i < node.count; i++) entries.push(this.throwOne(node.sides, 0, extra));

    for (const m of node.modifiers) {
      if (m.kind === 'reroll')
        entries = entries.map((e) => this.reroll(e, node.sides, m.on, m.once, extra));
    }
    for (const m of beforeExplosion(node.modifiers)) this.thin(entries, m);
    for (const m of node.modifiers) {
      if (m.kind === 'explode')
        entries = entries.flatMap((e) => (e.kept ? this.explode(e, node.sides, m, extra) : e));
    }
    for (const m of node.modifiers) {
      if (m.kind !== 'clamp') continue;
      for (const e of entries) {
        const value = Math.min(m.max ?? Infinity, Math.max(m.min ?? -Infinity, e.value));
        if (value === e.value) continue;
        const die = e.dice[0];
        die.natural ??= die.value;
        die.value += value - e.value;
        e.value = value;
      }
    }
    return entries;
  }

  private reroll(
    entry: Entry,
    sides: Sides,
    on: Condition,
    once: boolean,
    extra: Pick<RolledDie, 'role' | 'tag'>,
  ): Entry {
    let current = entry;
    for (let i = 0; i < (once ? 1 : MAX_CHAIN) && matches(on, current.value); i++) {
      const next = this.throwOne(sides, current.dice[0].wave + 1, extra);
      for (const die of current.dice) {
        die.kept = false;
        mark(die, 'rerolled');
      }
      next.dice.forEach((die, k) => {
        die.from = current.dice[k]?.id;
      });
      current = next;
    }
    return current;
  }

  private explode(
    entry: Entry,
    sides: Sides,
    m: Extract<Modifier, { kind: 'explode' }>,
    extra: Pick<RolledDie, 'role' | 'tag'>,
  ): Entry[] {
    const on: Condition = m.on ?? { compare: '=', value: highestFace(sides) };
    const chain = [entry];
    let last = entry;
    let shown = entry.value;
    for (let i = 0; i < MAX_CHAIN && this.dice.length < 2 * MAX_DICE && matches(on, shown); i++) {
      for (const die of last.dice) mark(die, 'exploded');
      const next = this.throwOne(sides, last.dice[0].wave + 1, extra);
      next.dice.forEach((die, k) => {
        die.from = last.dice[k]?.id;
      });
      shown = next.value;
      if (m.style === 'penetrate') {
        next.dice[0].natural ??= next.dice[0].value;
        next.dice[0].value -= 1;
        next.value -= 1;
      }
      chain.push(next);
      last = next;
    }
    if (m.style !== 'compound') return chain;
    return [
      {
        dice: chain.flatMap((e) => e.dice),
        value: chain.reduce((s, e) => s + e.value, 0),
        kept: true,
      },
    ];
  }

  evaluate(node: Node): { value: number; text: string } {
    switch (node.type) {
      case 'number':
        return { value: node.value, text: `${node.value}${node.tag ? ` ${node.tag}` : ''}` };
      case 'dice': {
        const entries = this.roll(node);
        const value = this.settle(entries, afterExplosion(node.modifiers));
        const words = entries.map((e) => (e.kept ? wordFor(e) : `(${wordFor(e)})`));
        const text =
          words.length > 24 ? `${words.slice(0, 24).join(' + ')} + …` : words.join(' + ') || '0';
        const note = node.tag && !isRole(node.tag) ? ` ${node.tag}` : '';
        return { value, text: `${entries.length > 1 ? `(${text})` : text}${note}` };
      }
      case 'pool': {
        const entries: Entry[] = [];
        const texts: string[] = [];
        // A single dice term in a pool is judged die by die: {4d6}kh3 equals 4d6kh3.
        if (node.items.length === 1 && node.items[0].type === 'dice') {
          const inner = this.roll(node.items[0]);
          this.settle(inner, afterExplosion(node.items[0].modifiers));
          entries.push(...inner.filter((e) => e.kept));
          texts.push(...entries.map((e) => `${e.value}`));
        } else {
          for (const item of node.items) {
            const from = this.dice.length;
            const part = this.evaluate(item);
            entries.push({
              dice: this.dice.slice(from).filter((d) => d.kept),
              value: part.value,
              kept: true,
            });
            texts.push(part.text);
          }
        }
        const value = this.settle(entries, node.modifiers);
        const words = entries.map((e, i) => (e.kept ? texts[i] : `(${e.value})`));
        return { value, text: `{${words.join(', ')}}` };
      }
      case 'negate': {
        const from = this.dice.length;
        const part = this.evaluate(node.of);
        this.flip(from);
        return { value: -part.value, text: `-${part.text}` };
      }
      case 'math': {
        const left = this.evaluate(node.left);
        const from = this.dice.length;
        const right = this.evaluate(node.right);
        if (node.op === '-') this.flip(from);
        const symbol = node.op === '*' ? '×' : node.op;
        const product = node.op === '*' || node.op === '/';
        const a = product ? wrapSum(node.left, left.text) : left.text;
        const b = product || node.op === '-' ? wrapSum(node.right, right.text) : right.text;
        return { value: arithmetic(node.op, left.value, right.value), text: `${a} ${symbol} ${b}` };
      }
      case 'call': {
        const args = node.args.map((a) => this.evaluate(a));
        return {
          value: callFunction(
            node.name,
            args.map((a) => a.value),
          ),
          text: `${node.name}(${args.map((a) => a.text).join(', ')})`,
        };
      }
    }
  }

  /** Dice after a minus are taken away from the total. */
  private flip(from: number) {
    for (const die of this.dice.slice(from)) die.sign = die.sign === 1 ? -1 : 1;
  }

  /** Takes out the dice that do not count. */
  private thin(entries: readonly Entry[], m: Thinning) {
    const live = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.kept);
    live.sort((a, b) => b.e.value - a.e.value || a.i - b.i);
    if (m.which === 'lowest') live.reverse();
    const out = m.kind === 'keep' ? live.slice(m.count) : live.slice(0, m.count);
    for (const { e } of out) {
      e.kept = false;
      for (const die of e.dice) {
        die.kept = false;
        mark(die, 'dropped');
      }
    }
  }

  /** Keeps, drops and counts. Returns what these results are worth together. */
  private settle(entries: Entry[], modifiers: readonly Modifier[]): number {
    for (const m of modifiers) if (m.kind === 'keep' || m.kind === 'drop') this.thin(entries, m);
    const wins = modifiers.filter((m) => m.kind === 'success');
    const losses = modifiers.filter((m) => m.kind === 'failure');
    const live = entries.filter((e) => e.kept);
    if (wins.length + losses.length === 0) return live.reduce((sum, e) => sum + e.value, 0);
    this.counted = true;
    let count = 0;
    for (const e of live) {
      if (wins.some((m) => matches(m.on, e.value))) {
        count++;
        e.dice.forEach((die) => mark(die, 'success'));
      } else if (losses.some((m) => matches(m.on, e.value))) {
        count--;
        e.dice.forEach((die) => mark(die, 'failure'));
      }
    }
    return count;
  }
}

type Thinning = Extract<Modifier, { kind: 'keep' | 'drop' }>;
const thins = (m: Modifier): m is Thinning => m.kind === 'keep' || m.kind === 'drop';

/**
 * The order in the formula counts. `4d8kh3!` drops the lowest die first, and only what is left rolls again.
 * `4d8!kh3` rolls again first and keeps the best three of all.
 */
function beforeExplosion(modifiers: readonly Modifier[]): Thinning[] {
  const at = modifiers.findIndex((m) => m.kind === 'explode');
  return at < 0 ? [] : modifiers.slice(0, at).filter(thins);
}
function afterExplosion(modifiers: readonly Modifier[]): Modifier[] {
  const done = beforeExplosion(modifiers);
  return modifiers.filter((m) => !(done as Modifier[]).includes(m));
}

/** A number, or the word on the face of a custom die. */
function wordFor(entry: Entry): string {
  const [die] = entry.dice;
  return entry.dice.length === 1 && die.faces && die.face && !Number.isFinite(Number(die.face))
    ? die.face
    : `${entry.value}`;
}

const wrapSum = (node: Node, text: string) =>
  node.type === 'math' && (node.op === '+' || node.op === '-') ? `(${text})` : text;

const isRole = (tag: string) => /^(hope|fear|advantage|disadvantage|damage|bonus)$/i.test(tag);

export function mark(die: RolledDie, what: NonNullable<RolledDie['marks']>[number]) {
  if (!die.marks?.includes(what)) die.marks = [...(die.marks ?? []), what];
}

export function highestFace(sides: Sides): number {
  if (sides.kind === 'number') return sides.sides;
  if (sides.kind === 'percent') return 100;
  if (sides.kind === 'fate') return 1;
  return Math.max(...sides.faces.map((f) => (typeof f === 'number' ? f : 0)));
}

/** Rolls the whole formula once. Fractions are rounded down at the end, as nearly every game does. */
export function evaluate(node: Node, rng: Rng, prefix = 'd'): Evaluation {
  const roller = new Roller(rng, prefix);
  const { value, text } = roller.evaluate(node);
  const total = Math.floor(value + 1e-9);
  return {
    total: total === 0 ? 0 : total,
    dice: roller.dice,
    breakdown: text,
    counted: roller.counted,
  };
}
