/**
 * Decides rolls. No React, no three.js, no DOM: the online host and the tests import this file directly.
 *
 * The rules of a game say which dice a roll has and what the result means (`rollTypes`, `withEdge`, `interpret`).
 * This file throws the dice, adds everything up and puts both together in one plain JSON result.
 */
import type {
  RolledDie,
  RollKind,
  RollModifier,
  RollOutcome,
  RollRequest,
  RollResult,
} from '@/core/dice/types';
import { newId } from '@/core/ids';
import { randomSeed } from '@/core/random';
import { loadRuleset } from '@/rules';
import type { DiceGroup, RollSpec, RollType, Ruleset } from '@/rules/types';
import { evaluate, mark, Roller, type Evaluation } from './evaluate';
import { constant, formatFormula, parseFormula, type Modifier, type Node } from './notation';
import { fairRng, fixedRng, type Rng } from './rng';

/** The part of a ruleset that dice need. */
export type DiceRules = Pick<Ruleset, 'rollTypes' | 'interpret' | 'withEdge'>;

const loaded = new Map<string, DiceRules | null>();

/** Loads the rules of a game, so that `resolveRequest` can read rolls its way. Never fails. */
export async function prepareRules(gameId: string): Promise<DiceRules | null> {
  const known = loaded.get(gameId);
  if (known) return known;
  try {
    const rules = await loadRuleset(gameId);
    loaded.set(gameId, rules);
    return rules;
  } catch (error) {
    if (!loaded.has(gameId))
      console.warn(`Rolls for "${gameId}" are plain totals, its rules did not load`, error);
    loaded.set(gameId, null);
    return null;
  }
}

export const rulesFor = (gameId: string): DiceRules | null => loaded.get(gameId) ?? null;

/** For tests, and for homebrew games that bring their own way of reading dice. */
export function setRulesFor(gameId: string, rules: DiceRules | null) {
  loaded.set(gameId, rules);
}

export interface ResolveOptions {
  rng?: Rng;
  rules?: DiceRules | null;
  seed?: number;
  at?: number;
}

export function resolveRequest(request: RollRequest, options: ResolveOptions = {}): RollResult {
  const rules = options.rules === undefined ? rulesFor(request.gameId) : options.rules;
  const { look, typed, ...rest } = request;
  const rng = options.rng ?? (typed?.length ? fixedRng(typed) : fairRng);
  const spec = prepareSpec(request, rules);
  const rolled = spec ? rollSpec(spec, rules, rng) : rollFormula(request, rng);
  return {
    v: 1,
    id: request.id ?? newId(),
    request: rest,
    ...rolled,
    ...(typed?.length ? { typed: true } : {}),
    seed: options.seed ?? randomSeed(),
    at: options.at ?? Date.now(),
    ...(look ? { look } : {}),
  };
}

type Rolled = Pick<RollResult, 'formula' | 'dice' | 'total' | 'breakdown' | 'outcome'>;

/* ------------------------------------------------------------------------------- rolls with rules */

/** The dice of a request in the form the rules use, or null when the formula is too free for that. */
export function prepareSpec(request: RollRequest, rules: DiceRules | null): RollSpec | null {
  const type = rules?.rollTypes.find((t) => t.id === request.kind);
  let spec = request.spec ?? null;
  if (!spec) {
    const simple = request.formula
      ? groupsOf(request.formula, type)
      : type
        ? { groups: type.dice, parts: [] }
        : null;
    if (!simple || (!type && request.kind !== 'formula' && !request.formula)) return null;
    // A plain formula without an edge needs no rules at all.
    if (!type && !request.advantage) return null;
    spec = {
      label: request.label ?? type?.label ?? '',
      gameId: request.gameId,
      rollType: type?.id ?? 'free',
      dice: simple.groups,
      modifier: 0,
      parts: simple.parts,
      notation: '',
    };
    spec.modifier = simple.parts.reduce((sum, p) => sum + p.value, 0);
  }
  const listed = (spec.parts ?? []).reduce((sum, p) => sum + p.value, 0);
  const parts: RollModifier[] = [...(spec.parts ?? [])];
  if (listed !== spec.modifier) parts.push({ label: 'Modifier', value: spec.modifier - listed });
  // requestFromSpec copies the modifiers of the spec. Count them once.
  for (const m of request.modifiers ?? []) {
    const twin = request.spec && parts.some((p) => p.label === m.label && p.value === m.value);
    if (!twin && m.value !== 0) parts.push(m);
  }
  spec = {
    ...spec,
    parts,
    modifier: parts.reduce((sum, p) => sum + p.value, 0),
    ...(request.target === undefined
      ? {}
      : {
          target: {
            label: spec.target?.label ?? type?.targetLabel ?? 'Target',
            value: request.target,
          },
        }),
  };
  if (request.advantage)
    spec =
      rules && type ? rules.withEdge(spec, request.advantage) : keepBestOf(spec, request.advantage);
  return spec;
}

/** Advantage where the rules don't say otherwise: roll one more of the first die and keep the best or worst. */
function keepBestOf(spec: RollSpec, edge: number): RollSpec {
  const [first, ...others] = spec.dice;
  if (!first || first.count !== 1 || first.keep) return spec;
  const count = 1 + Math.min(4, Math.abs(edge));
  return {
    ...spec,
    dice: [
      { ...first, count, keep: { mode: edge > 0 ? 'highest' : 'lowest', count: 1 } },
      ...others,
    ],
  };
}

/** Reads "2d6+1d4+3" as dice groups and flat numbers. Anything fancier gives null. */
export function groupsOf(
  formula: string,
  type?: RollType,
): { groups: DiceGroup[]; parts: RollModifier[] } | null {
  const groups: DiceGroup[] = [];
  const parts: RollModifier[] = [];
  const visit = (node: Node, sign: 1 | -1): boolean => {
    if (node.type === 'math' && (node.op === '+' || node.op === '-')) {
      return (
        visit(node.left, sign) && visit(node.right, node.op === '-' ? (-sign as 1 | -1) : sign)
      );
    }
    if (node.type === 'negate') return visit(node.of, -sign as 1 | -1);
    if (node.type === 'dice') {
      const group = groupOf(node, sign);
      if (group) groups.push(group);
      return group !== null;
    }
    const value = constant(node);
    if (value === null) return false;
    parts.push({ label: 'tag' in node && node.tag ? node.tag : 'Modifier', value: value * sign });
    return true;
  };
  if (!visit(parseFormula(formula), 1)) return null;
  // Give each group the part it plays in this kind of roll, by order.
  if (type) {
    const free = [...type.dice];
    for (const group of groups) {
      if (group.role !== 'main') continue;
      const at = free.findIndex((g) => g.sides === group.sides);
      if (at >= 0) group.role = free.splice(at, 1)[0].role;
      else if (type.dice.length === 1) group.role = type.dice[0].role;
    }
  }
  return { groups, parts };
}

function groupOf(node: Extract<Node, { type: 'dice' }>, sign: 1 | -1): DiceGroup | null {
  const group: DiceGroup = {
    sides:
      node.sides.kind === 'number' ? node.sides.sides : node.sides.kind === 'percent' ? 100 : 3,
    count: node.count,
    role: node.role ?? 'main',
    ...(node.tag && !node.role ? { label: node.tag } : {}),
    ...(sign === -1 ? { sign } : {}),
  };
  if (node.sides.kind === 'fate') group.faces = [-1, 0, 1];
  if (node.sides.kind === 'faces') {
    group.sides = node.sides.faces.length;
    group.faces = node.sides.faces;
  }
  for (const m of node.modifiers) {
    if (m.kind === 'keep' && !group.keep) group.keep = { mode: m.which, count: m.count };
    else if (m.kind === 'drop' && !group.keep) {
      group.keep = {
        mode: m.which === 'lowest' ? 'highest' : 'lowest',
        count: Math.max(0, node.count - m.count),
      };
    } else if (
      m.kind === 'explode' &&
      m.style === 'extra' &&
      (!m.on || m.on.compare === '=' || m.on.compare === '>=')
    ) {
      const top = group.faces ? null : group.sides;
      if (m.on?.compare === '=' && m.on.value !== top) return null;
      if (!m.on && top === null) return null;
      group.explode = m.on?.value ?? group.sides;
    } else if (
      m.kind === 'reroll' &&
      (m.on.compare === '<=' || (m.on.compare === '=' && m.on.value === 1))
    ) {
      group.reroll = { below: m.on.value, once: m.once };
    } else if (m.kind === 'clamp' && m.min !== undefined) group.minimum = m.min;
    else if (m.kind === 'success' && m.on.compare === '>=') group.success = m.on.value;
    else return null;
  }
  return group;
}

/** A dice group from the rules as a dice term, so that both kinds of roll use the same machinery. */
export function nodeOf(group: DiceGroup): Extract<Node, { type: 'dice' }> {
  const modifiers: Modifier[] = [];
  if (group.reroll) {
    modifiers.push({
      kind: 'reroll',
      once: group.reroll.once,
      on: { compare: '<=', value: group.reroll.below },
    });
  }
  // "Roll one more and drop the lowest": the dropped die is gone before a highest number rolls again.
  if (group.keep) modifiers.push({ kind: 'keep', which: group.keep.mode, count: group.keep.count });
  if (group.explode)
    modifiers.push({
      kind: 'explode',
      style: 'extra',
      on: { compare: '>=', value: group.explode },
    });
  if (group.minimum) modifiers.push({ kind: 'clamp', min: group.minimum });
  if (group.success)
    modifiers.push({ kind: 'success', on: { compare: '>=', value: group.success } });
  const fate = group.sides === 3 && group.faces?.join() === '-1,0,1';
  return {
    type: 'dice',
    count: group.count,
    sides: fate
      ? { kind: 'fate' }
      : group.faces
        ? { kind: 'faces', faces: group.faces }
        : group.sides === 100
          ? { kind: 'percent' }
          : { kind: 'number', sides: group.sides },
    modifiers,
    role: group.role,
    ...(group.label ? { tag: group.label } : {}),
  };
}

type RuleDie = Parameters<Ruleset['interpret']>[1][number];

function rollSpec(spec: RollSpec, rules: DiceRules | null, rng: Rng): Rolled {
  const roller = new Roller(rng, 'd');
  const forRules: RuleDie[] = [];
  const words: string[] = [];
  const formula: string[] = [];
  let sum = 0;
  for (const group of spec.dice) {
    const sign = group.sign === -1 ? -1 : 1;
    const from = roller.dice.length;
    const node = nodeOf(group);
    const part = roller.evaluate(node);
    const dice = roller.dice.slice(from);
    if (sign === -1) for (const die of dice) die.sign = -1;
    forRules.push(...diceForRules(dice, group));
    sum += sign * part.value;
    const lead = sign === -1 ? '- ' : words.length ? '+ ' : '';
    words.push(`${lead}${part.text}`);
    formula.push(`${lead}${formatFormula({ ...node, tag: undefined })}`);
  }
  for (const p of spec.parts ?? []) {
    if (p.value === 0) continue;
    const lead = p.value < 0 ? '- ' : words.length ? '+ ' : '';
    words.push(`${lead}${Math.abs(p.value)}${p.label === 'Modifier' ? '' : ` ${p.label}`}`);
    formula.push(`${lead}${Math.abs(p.value)}`);
  }
  const total = sum + spec.modifier;
  const outcome = rules
    ? fromRules(rules.interpret(spec, forRules), forRules, spec)
    : plainOutcome(total, spec.target?.value);
  const { total: rulesTotal, ...told } = outcome;
  markMoments(roller.dice, told);
  return {
    formula: formula.join(' ') || '0',
    dice: roller.dice,
    total: rulesTotal ?? total,
    breakdown: words.join(' ') || '0',
    outcome: told,
  };
}

/** The dice as the rules expect them: one entry per die, a percentile pair as one d100. */
function diceForRules(dice: readonly RolledDie[], group: DiceGroup): RuleDie[] {
  const out: RuleDie[] = [];
  for (let i = 0; i < dice.length; i++) {
    const die = dice[i];
    const ones = die.role === 'tens' && dice[i + 1]?.role === 'ones' ? dice[++i] : null;
    out.push({
      sides: ones ? 100 : group.sides,
      value: die.value + (ones?.value ?? 0),
      role: group.role,
      ...(die.kept ? {} : { dropped: true }),
    });
  }
  return out;
}

const TONES: Record<string, RollOutcome['tone']> = {
  critical: 'triumph',
  success: 'good',
  mixed: 'neutral',
  failure: 'bad',
  fumble: 'disaster',
  neutral: 'neutral',
};

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Puts what the rules say into the shared form, with Hope and Fear as a tone of their own. */
function fromRules(
  said: ReturnType<Ruleset['interpret']>,
  dice: readonly RuleDie[],
  spec: RollSpec,
): RollOutcome & { total?: number } {
  const hope = dice.find((d) => d.role === 'hope' && !d.dropped)?.value;
  const fear = dice.find((d) => d.role === 'fear' && !d.dropped)?.value;
  // A reaction roll uses the same two dice, but it comes without Hope or Fear.
  const dual = hope !== undefined && fear !== undefined && hope !== fear && (said.effects.length > 0 || /\b(hope|fear)\b/i.test(said.title));
  const success =
    said.tone === 'neutral' ? undefined : said.tone !== 'failure' && said.tone !== 'fumble';
  return {
    key: slug(said.title) || 'total',
    ...(success === undefined || spec.target === undefined ? {} : { success }),
    ...(said.tone === 'critical' ? { critical: true } : {}),
    title: said.title || String(said.total),
    ...(said.detail ? { detail: said.detail } : {}),
    tone: dual && said.tone !== 'critical' ? (hope > fear ? 'hope' : 'fear') : TONES[said.tone],
    ...(spec.target ? { margin: said.total - spec.target.value } : {}),
    effects: said.effects.map((e) => ({
      resource: e.resource,
      delta: e.amount,
      on: e.who === 'roller' ? 'actor' : e.who === 'game-master' ? 'gm' : 'party',
    })),
    total: said.total,
  };
}

/* ---------------------------------------------------------------------------------- plain formulas */

function rollFormula(request: RollRequest, rng: Rng): Rolled {
  const node = parseFormula(request.formula ?? '1d20');
  const rolled: Evaluation = evaluate(node, rng);
  let { total } = rolled;
  let formula = formatFormula(node);
  const words = [rolled.breakdown];
  for (const m of request.modifiers ?? []) {
    if (m.value === 0) continue;
    total += m.value;
    formula += ` ${m.value < 0 ? '-' : '+'} ${Math.abs(m.value)}`;
    words.push(`${m.value < 0 ? '-' : '+'} ${Math.abs(m.value)} ${m.label}`);
  }
  const outcome = plainOutcome(total, request.target);
  const symbols = rolled.dice.filter((d) => d.kept && d.face && d.faces);
  if (request.target === undefined) {
    if (rolled.counted) outcome.title = total === 1 ? '1 success' : `${total} successes`;
    // A die with words on it is read, not added up.
    else if (
      symbols.length &&
      symbols.length === rolled.dice.length &&
      symbols.some((d) => !Number.isFinite(Number(d.face)))
    ) {
      outcome.title = symbols.map((d) => d.face).join(', ');
    }
  }
  markMoments(rolled.dice, outcome);
  return { formula, dice: rolled.dice, total, breakdown: words.join(' '), outcome };
}

function plainOutcome(total: number, target?: number): RollOutcome & { total?: number } {
  if (target === undefined)
    return { key: 'total', title: String(total), tone: 'neutral', effects: [] };
  const success = total >= target;
  return {
    key: success ? 'success' : 'failure',
    success,
    title: success ? 'Success' : 'Failure',
    tone: success ? 'good' : 'bad',
    margin: total - target,
    effects: [],
  };
}

/** Marks the dice that deserve a moment of their own on the tray. */
function markMoments(dice: readonly RolledDie[], outcome: RollOutcome) {
  const main = dice.filter(
    (d) => d.kept && d.wave === 0 && d.role !== 'advantage' && d.role !== 'disadvantage',
  );
  if (outcome.critical)
    main.filter((d) => d.sides >= 12 || main.length === 1).forEach((d) => mark(d, 'critical'));
  else if (outcome.tone === 'disaster')
    main.filter((d) => d.sides >= 12 || main.length === 1).forEach((d) => mark(d, 'fumble'));
  const twenties = dice.filter((d) => d.sides === 20 && d.kept);
  if (twenties.length === 1 && outcome.success === undefined && outcome.tone === 'neutral') {
    if (twenties[0].value === 20) mark(twenties[0], 'critical');
    if (twenties[0].value === 1) mark(twenties[0], 'fumble');
  }
}

/* ------------------------------------------------------------------------------------- roll kinds */

/** Buttons for a sheet or a board: every roll the game knows, plus free dice. */
export function kindsFor(rules: DiceRules | null): RollKind[] {
  const kinds: RollKind[] = (rules?.rollTypes ?? []).map((t) => ({
    kind: t.id,
    label: t.label,
    hint: t.help,
    ...((t as RollType & { group?: string }).group
      ? { group: (t as RollType & { group?: string }).group }
      : {}),
    needsFormula: t.dice.length === 0,
  }));
  kinds.push({
    kind: 'formula',
    label: 'Any dice',
    hint: 'Type a formula such as 2d6+3',
    group: 'Free',
    needsFormula: true,
  });
  return kinds;
}
