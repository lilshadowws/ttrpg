/**
 * Dice formulas: "2d6+3", "4d6kh3", "1d20adv+5", "5d10!>=8", "{2d8, 1d12}kh1", "3d[0,0,1,2]", "4dF".
 *
 *   NdS          N dice with S sides. d% is a percentile roll, dF a Fate die, d[a,b,c] a die with these faces
 *   kh kl dh dl  keep or drop the highest or lowest (a number may follow, 1 when left out)
 *   adv dis      the same as rolling one more die and keeping the best or worst
 *   !  !!  !p    explode, compound, penetrate. A condition may follow: !>=9
 *   r  ro        reroll until it no longer matches, or once: r1, ro<=2
 *   min5 max15   count anything lower or higher as this number
 *   >=8 cs>7     count successes, cf1 takes one off for each failure
 *   [fire]       a note on the dice or number before it
 *   + - * / ( )  arithmetic, and floor ceil round abs min max as functions
 */

export type Compare = '=' | '<' | '>' | '<=' | '>=';
export interface Condition {
  compare: Compare;
  value: number;
}

export type Modifier =
  | { kind: 'keep'; which: 'highest' | 'lowest'; count: number }
  | { kind: 'drop'; which: 'highest' | 'lowest'; count: number }
  | { kind: 'explode'; style: 'extra' | 'compound' | 'penetrate'; on?: Condition }
  | { kind: 'reroll'; once: boolean; on: Condition }
  | { kind: 'clamp'; min?: number; max?: number }
  | { kind: 'success'; on: Condition }
  | { kind: 'failure'; on: Condition };

export type Face = number | string;

export type Sides =
  | { kind: 'number'; sides: number }
  | { kind: 'percent' }
  | { kind: 'fate' }
  | { kind: 'faces'; faces: Face[] };

export type Node =
  | { type: 'number'; value: number; tag?: string }
  | {
      type: 'dice';
      count: number;
      sides: Sides;
      modifiers: Modifier[];
      tag?: string;
      role?: string;
    }
  | { type: 'pool'; items: Node[]; modifiers: Modifier[]; tag?: string }
  | { type: 'negate'; of: Node }
  | { type: 'math'; op: '+' | '-' | '*' | '/'; left: Node; right: Node }
  | { type: 'call'; name: FunctionName; args: Node[] };

export const FUNCTIONS = ['floor', 'ceil', 'round', 'abs', 'min', 'max'] as const;
export type FunctionName = (typeof FUNCTIONS)[number];

/** Most dice one formula may roll. Enough for a fireball over a whole army. */
export const MAX_DICE = 500;
export const MAX_FACES = 1000;

/** Tags that also say which part a die plays, so games and colours can find it. */
const ROLES = new Set([
  'hope',
  'fear',
  'advantage',
  'disadvantage',
  'damage',
  'bonus',
  'tens',
  'ones',
]);

export class FormulaError extends Error {
  /** Position in the text where reading stopped. */
  readonly at: number;
  constructor(message: string, at: number) {
    super(message);
    this.name = 'FormulaError';
    this.at = at;
  }
}

class Reader {
  private i = 0;
  private dice = 0;
  private readonly text: string;

  constructor(text: string) {
    this.text = text;
  }

  read(): Node {
    this.space();
    if (this.i >= this.text.length) throw new FormulaError('Type some dice, for example 2d6+3.', 0);
    const node = this.sum();
    this.space();
    if (this.i < this.text.length)
      this.fail(`"${this.text.slice(this.i, this.i + 8)}" doesn't fit here.`);
    return node;
  }

  private fail(message: string, at = this.i): never {
    throw new FormulaError(message, at);
  }

  private space() {
    while (/\s/.test(this.text[this.i] ?? '')) this.i++;
  }

  /** Takes the pattern when it comes next, ignoring spaces before it. */
  private take(pattern: RegExp): RegExpExecArray | null {
    this.space();
    const sticky = new RegExp(pattern.source, 'iy');
    sticky.lastIndex = this.i;
    const match = sticky.exec(this.text);
    if (match) this.i = sticky.lastIndex;
    return match;
  }

  private sum(): Node {
    let left = this.product();
    for (;;) {
      const op = this.take(/[+\-−–]/);
      if (!op) return left;
      const right = this.product();
      left = { type: 'math', op: op[0] === '+' ? '+' : '-', left, right };
    }
  }

  private product(): Node {
    let left = this.unary();
    for (;;) {
      const op = this.take(/[*×/÷]/);
      if (!op) return left;
      const right = this.unary();
      left = { type: 'math', op: op[0] === '*' || op[0] === '×' ? '*' : '/', left, right };
    }
  }

  private unary(): Node {
    if (this.take(/[-−–]/)) return { type: 'negate', of: this.unary() };
    if (this.take(/\+/)) return this.unary();
    return this.primary();
  }

  private primary(): Node {
    if (this.take(/\(/)) {
      const inner = this.sum();
      if (!this.take(/\)/)) this.fail('A closing bracket ) is missing.');
      // A bracket can be the number of dice: (1+2)d6.
      if (/^\s*d(?![a-z])|^\s*df/i.test(this.text.slice(this.i))) {
        const count = constant(inner);
        if (count === null) this.fail('The number of dice has to be a fixed number.');
        return this.dicePart(count);
      }
      return inner;
    }
    if (this.take(/\{/)) {
      const items = [this.sum()];
      while (this.take(/,/)) items.push(this.sum());
      if (!this.take(/\}/)) this.fail('A closing bracket } is missing.');
      return this.withTag({ type: 'pool', items, modifiers: this.modifiers(true) });
    }
    const call = this.take(/(floor|ceil|round|abs|min|max)\s*\(/);
    if (call) {
      const args = [this.sum()];
      while (this.take(/,/)) args.push(this.sum());
      if (!this.take(/\)/)) this.fail('A closing bracket ) is missing.');
      return { type: 'call', name: call[1].toLowerCase() as FunctionName, args };
    }
    this.space();
    if (/^d(?![a-z])|^df/i.test(this.text.slice(this.i))) return this.dicePart(1);
    const number = this.take(/\d+(?:\.\d+)?/);
    if (!number) {
      const word = /^[a-z@]+/i.exec(this.text.slice(this.i));
      if (word) this.fail(`I don't know "${word[0]}".`);
      this.fail(
        this.i >= this.text.length
          ? 'The formula stops too early.'
          : `"${this.text[this.i]}" doesn't fit here.`,
      );
    }
    const value = Number(number[0]);
    if (/^\s*d(?![a-z])|^\s*df/i.test(this.text.slice(this.i))) {
      if (!Number.isInteger(value)) this.fail('The number of dice has to be a whole number.');
      return this.dicePart(value);
    }
    return this.withTag({ type: 'number', value });
  }

  private dicePart(count: number): Node {
    const start = this.i;
    this.take(/d/);
    const sides = this.sides();
    if (count > MAX_DICE || (this.dice += count) > MAX_DICE)
      this.fail(`${MAX_DICE} dice at once is the limit.`, start);
    if (count < 0) this.fail("You can't roll fewer than zero dice.", start);
    const node: Extract<Node, { type: 'dice' }> = { type: 'dice', count, sides, modifiers: [] };
    const edge = this.take(/(advantage|adv|disadvantage|dis)(?![a-z])/);
    if (edge) {
      node.count += 1;
      node.modifiers.push({
        kind: 'keep',
        which: /^a/i.test(edge[1]) ? 'highest' : 'lowest',
        count,
      });
    }
    node.modifiers.push(...this.modifiers(false));
    const tagged = this.withTag(node) as typeof node;
    const role = tagged.tag?.toLowerCase();
    if (role && ROLES.has(role)) tagged.role = role;
    return tagged;
  }

  private sides(): Sides {
    if (this.take(/%/)) return { kind: 'percent' };
    if (this.take(/f(?![a-z])/)) return { kind: 'fate' };
    if (this.take(/\[/)) {
      const end = this.text.indexOf(']', this.i);
      if (end < 0) this.fail('A closing bracket ] is missing.');
      const faces = this.text
        .slice(this.i, end)
        .split(',')
        .map((face): Face => {
          const word = face.trim();
          return word !== '' && Number.isFinite(Number(word)) ? Number(word) : word;
        });
      this.i = end + 1;
      if (faces.length < 2) this.fail('A die needs at least two faces.');
      if (faces.length > 120) this.fail('A die has at most 120 faces of its own.');
      return { kind: 'faces', faces };
    }
    const number = this.take(/\d+/);
    if (!number) this.fail('Say how many sides the die has, for example d20.');
    const sides = Number(number[0]);
    if (sides === 100) return { kind: 'percent' };
    if (sides < 1) this.fail('A die needs at least one side.');
    if (sides > MAX_FACES) this.fail(`A die has at most ${MAX_FACES} sides.`);
    return { kind: 'number', sides };
  }

  /** ">=8", or a bare "8" when `fallback` says what that means. */
  private condition(fallback?: Compare): Condition | null {
    const found = this.take(/(>=|<=|≥|≤|=>|=<|>|<|=)\s*(-?\d+)/);
    if (found) {
      const names: Record<string, Compare> = { '≥': '>=', '≤': '<=', '=>': '>=', '=<': '<=' };
      return { compare: names[found[1]] ?? (found[1] as Compare), value: Number(found[2]) };
    }
    const bare = fallback ? this.take(/\d+/) : null;
    return bare ? { compare: fallback!, value: Number(bare[0]) } : null;
  }

  private modifiers(pool: boolean): Modifier[] {
    const out: Modifier[] = [];
    for (;;) {
      const keep = this.take(/(kh|kl|dh|dl|k)(\d*)(?![a-z])/);
      if (keep) {
        const word = keep[1].toLowerCase();
        out.push({
          kind: word[0] === 'd' ? 'drop' : 'keep',
          which: word === 'kl' || word === 'dl' ? 'lowest' : 'highest',
          count: keep[2] === '' ? 1 : Number(keep[2]),
        });
        continue;
      }
      if (!pool) {
        const explode = this.take(/(!!|!p|!)/);
        if (explode) {
          const on = this.condition('=');
          const style =
            explode[1] === '!!' ? 'compound' : explode[1] === '!' ? 'extra' : 'penetrate';
          out.push({ kind: 'explode', style, ...(on ? { on } : {}) });
          continue;
        }
        const reroll = this.take(/(ro|rr|r)(?=\s*[<>=≥≤\d])/);
        if (reroll) {
          const on = this.condition('=');
          if (!on) this.fail('Say what to reroll, for example r1.');
          out.push({ kind: 'reroll', once: reroll[1].toLowerCase() === 'ro', on });
          continue;
        }
        const clamp = this.take(/(min|max|mi|ma)(\d+)/);
        if (clamp) {
          const value = Number(clamp[2]);
          out.push(
            /^mi/i.test(clamp[1]) ? { kind: 'clamp', min: value } : { kind: 'clamp', max: value },
          );
          continue;
        }
      }
      const fail = this.take(/cf/);
      if (fail) {
        const on = this.condition('=');
        if (!on) this.fail('Say what counts as a failure, for example cf1.');
        out.push({ kind: 'failure', on });
        continue;
      }
      const count = this.take(/cs/);
      const success = this.condition(count ? '=' : undefined);
      if (success) {
        out.push({ kind: 'success', on: success });
        continue;
      }
      if (count) this.fail('Say what counts as a success, for example cs>=8.');
      return out;
    }
  }

  private withTag<T extends Node>(node: T): T {
    const tag = this.take(/\[([^\]]*)\]/);
    return tag && tag[1].trim() ? { ...node, tag: tag[1].trim() } : node;
  }
}

/** The value of a formula without dice, or null when it has dice in it. */
export function constant(node: Node): number | null {
  switch (node.type) {
    case 'number':
      return node.value;
    case 'negate': {
      const v = constant(node.of);
      return v === null ? null : -v;
    }
    case 'math': {
      const a = constant(node.left);
      const b = constant(node.right);
      return a === null || b === null ? null : arithmetic(node.op, a, b);
    }
    case 'call': {
      const args = node.args.map(constant);
      return args.some((a) => a === null) ? null : callFunction(node.name, args as number[]);
    }
    default:
      return null;
  }
}

export function arithmetic(op: '+' | '-' | '*' | '/', a: number, b: number): number {
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '*') return a * b;
  return b === 0 ? 0 : a / b;
}

export function callFunction(name: FunctionName, args: number[]): number {
  if (name === 'min') return Math.min(...args);
  if (name === 'max') return Math.max(...args);
  return Math[name](args[0]);
}

export function matches(on: Condition, value: number): boolean {
  switch (on.compare) {
    case '=':
      return value === on.value;
    case '<':
      return value < on.value;
    case '>':
      return value > on.value;
    case '<=':
      return value <= on.value;
    case '>=':
      return value >= on.value;
  }
}

const cache = new Map<string, Node>();

/** Reads a formula. Throws a FormulaError with a sentence a player understands. */
export function parseFormula(text: string): Node {
  const known = cache.get(text);
  if (known) return known;
  const node = new Reader(text).read();
  if (cache.size > 300) cache.clear();
  cache.set(text, node);
  return node;
}

/** The problem with a formula in one sentence, or null when it can be rolled. */
export function formulaProblem(text: string): string | null {
  try {
    parseFormula(text);
    return null;
  } catch (error) {
    return error instanceof FormulaError ? error.message : 'This formula cannot be read.';
  }
}

/* ---------------------------------------------------------------------------------------- writing */

const conditionText = (c: Condition, plain?: Compare) =>
  c.compare === plain ? `${c.value}` : `${c.compare}${c.value}`;

function modifierText(m: Modifier): string {
  switch (m.kind) {
    case 'keep':
      return `k${m.which === 'highest' ? 'h' : 'l'}${m.count}`;
    case 'drop':
      return `d${m.which === 'highest' ? 'h' : 'l'}${m.count}`;
    case 'explode':
      return `${m.style === 'extra' ? '!' : m.style === 'compound' ? '!!' : '!p'}${m.on ? conditionText(m.on, '=') : ''}`;
    case 'reroll':
      return `${m.once ? 'ro' : 'r'}${conditionText(m.on, '=')}`;
    case 'clamp':
      return m.min !== undefined ? `min${m.min}` : `max${m.max}`;
    case 'success':
      return m.on.compare === '=' ? `cs${m.on.value}` : conditionText(m.on);
    case 'failure':
      return `cf${conditionText(m.on, '=')}`;
  }
}

export function sidesText(s: Sides): string {
  if (s.kind === 'number') return `d${s.sides}`;
  if (s.kind === 'percent') return 'd100';
  if (s.kind === 'fate') return 'dF';
  return `d[${s.faces.join(',')}]`;
}

/** Writes a formula back in one standard way. */
export function formatFormula(node: Node, inside: 'sum' | 'product' | 'none' = 'none'): string {
  const tag = 'tag' in node && node.tag ? `[${node.tag}]` : '';
  switch (node.type) {
    case 'number':
      return `${node.value}${tag}`;
    case 'dice':
      return `${node.count}${sidesText(node.sides)}${node.modifiers.map(modifierText).join('')}${tag}`;
    case 'pool':
      return `{${node.items.map((i) => formatFormula(i)).join(', ')}}${node.modifiers.map(modifierText).join('')}${tag}`;
    case 'negate':
      return `-${formatFormula(node.of, 'product')}`;
    case 'call':
      return `${node.name}(${node.args.map((a) => formatFormula(a)).join(', ')})`;
    case 'math': {
      const product = node.op === '*' || node.op === '/';
      const left = formatFormula(node.left, product ? 'product' : 'none');
      const right = formatFormula(
        node.right,
        product ? 'product' : node.op === '-' ? 'sum' : 'none',
      );
      const text = product
        ? `${left} ${node.op === '*' ? '×' : '/'} ${right}`
        : `${left} ${node.op} ${right}`;
      return inside === 'product' && !product
        ? `(${text})`
        : inside === 'sum' && !product
          ? `(${text})`
          : text;
    }
  }
}

/** How many dice a formula throws at first, by number of sides, for pictures of the pool. */
export function dicePool(
  node: Node,
): { sides: number; count: number; role?: string; tag?: string }[] {
  const out: { sides: number; count: number; role?: string; tag?: string }[] = [];
  const visit = (n: Node) => {
    if (n.type === 'dice') {
      const extra = { ...(n.role ? { role: n.role } : {}), ...(n.tag ? { tag: n.tag } : {}) };
      if (n.sides.kind === 'percent') out.push({ sides: 100, count: n.count, ...extra });
      else if (n.sides.kind === 'fate')
        out.push({ sides: 3, count: n.count, role: 'fate', ...extra });
      else
        out.push({
          sides: n.sides.kind === 'number' ? n.sides.sides : n.sides.faces.length,
          count: n.count,
          ...extra,
        });
    } else if (n.type === 'pool') n.items.forEach(visit);
    else if (n.type === 'negate') visit(n.of);
    else if (n.type === 'math') {
      visit(n.left);
      visit(n.right);
    } else if (n.type === 'call') n.args.forEach(visit);
  };
  visit(node);
  return out;
}
