/** Small changes to a dice formula, for buttons: one more d6, one less, a bonus of 3. */
import { constant, formatFormula, formulaProblem, parseFormula, sidesText, type Node } from './notation';

interface Term {
  sign: 1 | -1;
  node: Node;
}

function terms(node: Node, sign: 1 | -1 = 1): Term[] {
  if (node.type === 'math' && (node.op === '+' || node.op === '-')) {
    return [...terms(node.left, sign), ...terms(node.right, node.op === '-' ? (-sign as 1 | -1) : sign)];
  }
  if (node.type === 'negate') return terms(node.of, -sign as 1 | -1);
  return [{ sign, node }];
}

/** The parts of a sum, or nothing when the formula cannot be read. */
export function termsOf(formula: string): Term[] {
  if (!formula.trim() || formulaProblem(formula)) return [];
  return terms(parseFormula(formula));
}

function write(list: readonly Term[]): string {
  return list.map(({ sign, node }, i) => `${sign === -1 ? (i ? ' - ' : '-') : i ? ' + ' : ''}${formatFormula(node)}`).join('');
}

const plain = (t: Term, die: string) =>
  t.sign === 1 && t.node.type === 'dice' && !t.node.tag && !t.node.role && t.node.modifiers.length === 0 && dieName(t.node) === die;

const dieName = (node: Extract<Node, { type: 'dice' }>) => sidesText(node.sides);

/** How many of each die the formula throws: { d6: 3, d20: 1 }. */
export function countsOf(formula: string): Record<string, number> {
  const counts: Record<string, number> = {};
  const visit = (node: Node) => {
    if (node.type === 'dice') counts[dieName(node)] = (counts[dieName(node)] ?? 0) + node.count;
    else if (node.type === 'pool') node.items.forEach(visit);
    else if (node.type === 'math') [node.left, node.right].forEach(visit);
    else if (node.type === 'negate') visit(node.of);
    else if (node.type === 'call') node.args.forEach(visit);
  };
  for (const { node } of termsOf(formula)) visit(node);
  return counts;
}

/** Adds dice such as "d6" to a formula, or takes them away. */
export function changeDie(formula: string, die: string, by: number): string {
  const list = termsOf(formula);
  let at = list.findIndex((t) => plain(t, die));
  if (at < 0 && by < 0) at = list.findIndex((t) => t.node.type === 'dice' && dieName(t.node) === die);
  if (at >= 0) {
    const { node, sign } = list[at];
    if (node.type !== 'dice') return formula;
    const count = node.count + by;
    if (count <= 0) list.splice(at, 1);
    else list[at] = { sign, node: { ...node, count } };
    return write(list);
  }
  if (by <= 0) return formula;
  const added: Term = { sign: 1, node: parseFormula(`${by}${die}`) };
  // Dice stay in front of the flat bonus.
  const bonus = list.findIndex((t) => constant(t.node) !== null);
  list.splice(bonus < 0 ? list.length : bonus, 0, added);
  return write(list);
}

const flat = (t: Term) => t.node.type === 'number' && !t.node.tag;

/** The flat bonus at the end of a formula. Named bonuses do not count. */
export function bonusOf(formula: string): number {
  return termsOf(formula).reduce((sum, t) => sum + (flat(t) ? t.sign * (t.node as { value: number }).value : 0), 0);
}

export function setBonus(formula: string, value: number): string {
  const list = termsOf(formula).filter((t) => !flat(t));
  if (value !== 0) list.push({ sign: value < 0 ? -1 : 1, node: { type: 'number', value: Math.abs(value) } });
  return write(list);
}
