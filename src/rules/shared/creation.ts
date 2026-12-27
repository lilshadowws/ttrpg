import type { AssignField, Choices, CreationStep, Field, PickField, PointsRule, Problem, RuleOption } from '../types';

/* ----------------------------------------------------------- reading choices */

export function picks(choices: Choices, id: string): string[] {
  const value = choices[id];
  if (Array.isArray(value)) return value;
  return typeof value === 'string' && value ? [value] : [];
}

export function picked(choices: Choices, id: string): string | undefined {
  return picks(choices, id)[0];
}

export function numberOf(choices: Choices, id: string, fallback: number): number {
  const value = choices[id];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function textOf(choices: Choices, id: string): string {
  const value = choices[id];
  return typeof value === 'string' ? value.trim() : '';
}

export function recordOf(choices: Choices, id: string): Record<string, number> {
  const value = choices[id];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const numbers: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) if (typeof entry === 'number') numbers[key] = entry;
  return numbers;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* ------------------------------------------------------------- looking up options */

export interface Lookup {
  all(collection: string): RuleOption[];
  get(collection: string, id: string | undefined): RuleOption | undefined;
  many(collection: string, ids: readonly string[]): RuleOption[];
}

export function lookup(collections: Record<string, RuleOption[]>): Lookup {
  const maps = new Map<string, Map<string, RuleOption>>();
  const mapOf = (collection: string) => {
    let map = maps.get(collection);
    if (!map) {
      map = new Map((collections[collection] ?? []).map((option) => [option.id, option]));
      maps.set(collection, map);
    }
    return map;
  };
  return {
    all: (collection) => collections[collection] ?? [],
    get: (collection, id) => (id === undefined ? undefined : mapOf(collection).get(id)),
    many: (collection, ids) => ids.map((id) => mapOf(collection).get(id)).filter((option) => option !== undefined),
  };
}

/** A typed value out of RuleOption.data. */
export function dataOf(option: RuleOption | undefined, key: string, fallback: string): string;
export function dataOf(option: RuleOption | undefined, key: string, fallback: number): number;
export function dataOf(option: RuleOption | undefined, key: string, fallback: boolean): boolean;
export function dataOf<T>(option: RuleOption | undefined, key: string, fallback: T): T;
export function dataOf<T>(option: RuleOption | undefined, key: string, fallback: T): T {
  const value = option?.data?.[key];
  return value === undefined || value === null ? fallback : (value as T);
}

export const ids = (options: readonly RuleOption[]): string[] => options.map((option) => option.id);

/* ------------------------------------------------------------------- checking */

export function pointsSpent(values: Record<string, number>, slots: readonly { id: string }[], rule: PointsRule): number {
  return slots.reduce((sum, slot) => {
    const value = values[slot.id] ?? rule.start;
    return sum + (rule.cost ? (rule.cost[String(value)] ?? 0) : value - rule.start);
  }, 0);
}

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort((x, y) => x - y);
  const right = [...b].sort((x, y) => x - y);
  return left.every((value, index) => value === right[index]);
}

/** Every set of numbers that this field accepts: its own values, or any of the other methods. */
function assignIsLegal(field: AssignField, value: Record<string, number>): boolean {
  const numbers = field.slots.map((slot) => value[slot.id]);
  if (numbers.some((entry) => entry === undefined)) return false;
  if (sameNumbers(numbers, field.values)) return true;
  return (field.methods ?? []).some((method) => {
    if (method.values && sameNumbers(numbers, method.values)) return true;
    if (method.points) {
      const { points } = method;
      return (
        numbers.every((entry) => entry >= points.min && entry <= points.max) &&
        pointsSpent(value, field.slots, points) <= points.budget
      );
    }
    if (method.roll) {
      const lowest = method.roll.dice.reduce((sum, dice) => sum + (dice.keep?.count ?? dice.count), 0);
      const highest = method.roll.dice.reduce((sum, dice) => sum + (dice.keep?.count ?? dice.count) * dice.sides, 0);
      const { modifier } = method.roll;
      return numbers.every((entry) => entry >= lowest + modifier && entry <= highest + modifier);
    }
    return false;
  });
}

const plural = (count: number, word: string) => (count === 1 ? word : `${word}s`);

/** `look` lets the message name the option. */
export function checkField(step: CreationStep, field: Field, choices: Choices, look?: Lookup): Problem[] {
  const at = { stepId: step.id, fieldId: field.id };
  const name = field.label.toLowerCase();
  switch (field.kind) {
    case 'pick': {
      const chosen = picks(choices, field.id);
      const allowed = new Set(field.options);
      const wrong = chosen.filter((id) => !allowed.has(id));
      const problems: Problem[] = [];
      if (wrong.length) {
        problems.push({
          ...at,
          severity: 'error',
          message: `${field.label}: ${wrong.length === 1 ? 'one choice does' : `${wrong.length} choices do`} not fit any more. Choose again.`,
        });
      }
      const count = chosen.length - wrong.length;
      if (!field.repeat && new Set(chosen).size < chosen.length) {
        problems.push({ ...at, severity: 'error', message: `${field.label}: the same choice is in there twice.` });
      }
      for (const id of new Set(field.repeat && field.limits ? chosen : [])) {
        const limit = field.limits?.[id];
        if (limit === undefined || chosen.filter((entry) => entry === id).length <= limit) continue;
        const option = look?.get(field.collection, id)?.name;
        problems.push({ ...at, severity: 'error', message: `${option ? `"${option}"` : 'One choice'} can only be taken ${limit === 1 ? 'once' : `${limit} times`} here.` });
      }
      if (count > field.max) {
        problems.push({
          ...at,
          severity: 'error',
          message: `${field.label}: take away ${count - field.max}. You can have ${field.max}.`,
        });
      } else if (count < field.min) {
        const missing = field.min - count;
        problems.push({
          ...at,
          severity: 'todo',
          message: field.max === 1 ? `Choose: ${name}.` : `${field.label}: choose ${missing} more.`,
        });
      }
      return problems;
    }
    case 'assign': {
      const value = recordOf(choices, field.id);
      const open = field.slots.filter((slot) => value[slot.id] === undefined);
      if (open.length) {
        return [
          {
            ...at,
            severity: field.optional ? 'warning' : 'todo',
            message: `${field.label}: ${open.length} ${plural(open.length, 'number')} left to place.`,
          },
        ];
      }
      if (assignIsLegal(field, value)) return [];
      return [{ ...at, severity: 'error', message: `${field.label}: these numbers do not match any of the ways to get them.` }];
    }
    case 'points': {
      const value = recordOf(choices, field.id);
      const spent = pointsSpent(value, field.slots, field.rule);
      const outside = field.slots.some((slot) => {
        const entry = value[slot.id] ?? field.rule.start;
        return entry < field.rule.min || entry > field.rule.max;
      });
      if (outside) {
        return [{ ...at, severity: 'error', message: `${field.label}: each number must be ${field.rule.min} to ${field.rule.max}.` }];
      }
      if (spent > field.rule.budget) {
        return [{ ...at, severity: 'error', message: `${field.label}: ${spent - field.rule.budget} points too many.` }];
      }
      if (spent < field.rule.budget) {
        const left = field.rule.budget - spent;
        return [{ ...at, severity: field.optional ? 'warning' : 'todo', message: `${field.label}: ${left} ${plural(left, 'point')} left to spend.` }];
      }
      return [];
    }
    case 'number': {
      const value = choices[field.id];
      if (value === undefined) return [];
      if (typeof value !== 'number' || value < field.min || value > field.max) {
        return [{ ...at, severity: 'error', message: `${field.label}: choose a number from ${field.min} to ${field.max}.` }];
      }
      return [];
    }
    case 'text':
      return !field.optional && !textOf(choices, field.id)
        ? [{ ...at, severity: 'todo', message: `Fill in: ${name}.` }]
        : [];
  }
}

export function checkSteps(steps: readonly CreationStep[], choices: Choices, look?: Lookup): Problem[] {
  return steps.flatMap((step) => step.fields.flatMap((field) => checkField(step, field, choices, look)));
}

/* ---------------------------------------------------------------- quick builds */

type Pick = (n: number) => number;

function sample<T>(items: readonly T[], count: number, pick: Pick): T[] {
  const pool = [...items];
  const taken: T[] = [];
  while (taken.length < count && pool.length) taken.push(...pool.splice(pick(pool.length), 1));
  return taken;
}

function fillPick(field: PickField, current: string[], pick: Pick): string[] {
  const allowed = new Set(field.options);
  const kept = current.filter((id) => allowed.has(id)).slice(0, field.max);
  const wanted = Math.max(field.min, 0);
  if (kept.length >= wanted) return kept;
  const missing = wanted - kept.length;
  const count = (list: readonly string[], id: string) => list.filter((entry) => entry === id).length;
  /** Each option as many times as it can still be taken. */
  const free = (list: readonly string[], taken: readonly string[] = kept) =>
    list
      .filter((id) => allowed.has(id))
      .flatMap((id) => Array<string>(Math.max(0, Math.min(missing, field.repeat ? (field.limits?.[id] ?? missing) : 1) - count(taken, id))).fill(id));
  // Suggestions first, in their order when they fit exactly, otherwise a random draw from them.
  const suggested = (field.suggested ?? []).filter((id) => free([id]).length);
  const chosen = suggested.length <= missing ? [...suggested] : sample(suggested, missing, pick);
  if (chosen.length < missing) chosen.push(...sample(free(field.options, [...kept, ...chosen]), missing - chosen.length, pick));
  return [...kept, ...chosen];
}

function isDone(field: Field, choices: Choices): boolean {
  const value = choices[field.id];
  switch (field.kind) {
    case 'pick': {
      const allowed = new Set(field.options);
      const chosen = picks(choices, field.id);
      return chosen.every((id) => allowed.has(id)) && chosen.length >= Math.min(field.min, field.options.length || field.min) && chosen.length <= field.max;
    }
    case 'assign':
      return field.slots.every((slot) => recordOf(choices, field.id)[slot.id] !== undefined);
    case 'points':
      return pointsSpent(recordOf(choices, field.id), field.slots, field.rule) === field.rule.budget;
    case 'number':
      return value !== undefined;
    case 'text':
      return value !== undefined || (Boolean(field.optional) && !field.suggestions?.length);
  }
}

function spread(slots: readonly { id: string }[], rule: PointsRule, pick: Pick): Record<string, number> {
  const values = Object.fromEntries(slots.map((slot) => [slot.id, rule.start]));
  for (let guard = 0; guard < 500; guard++) {
    const spent = pointsSpent(values, slots, rule);
    if (spent === rule.budget) break;
    const open = slots.filter((slot) => {
      const next = { ...values, [slot.id]: values[slot.id] + 1 };
      return values[slot.id] < rule.max && pointsSpent(next, slots, rule) <= rule.budget;
    });
    if (!open.length) break;
    values[open[pick(open.length)].id] += 1;
  }
  return values;
}

function fill(field: Field, choices: Choices, pick: Pick): Choices[string] {
  switch (field.kind) {
    case 'pick':
      return fillPick(field, picks(choices, field.id), pick);
    case 'assign': {
      if (field.suggested && field.slots.every((slot) => field.suggested?.[slot.id] !== undefined)) return field.suggested;
      const values = sample(field.values, field.values.length, pick);
      return Object.fromEntries(field.slots.map((slot, index) => [slot.id, values[index]]));
    }
    case 'points':
      return field.suggested ?? spread(field.slots, field.rule, pick);
    case 'number':
      return field.start;
    case 'text':
      return field.suggestions?.length ? field.suggestions[pick(field.suggestions.length)] : '';
  }
}

/**
 * A complete character from nothing: fills every open field, one at a time, because each answer can
 * change the questions after it. Suggested options win over random ones, so beginners get something sound.
 */
export function autoFill(steps: (choices: Choices) => CreationStep[], pick: Pick, fixed: Choices = {}): Choices {
  let choices: Choices = { ...fixed };
  for (let guard = 0; guard < 400; guard++) {
    const open = steps(choices)
      .flatMap((step) => step.fields)
      .find((field) => !isDone(field, choices));
    if (!open) break;
    choices = { ...choices, [open.id]: fill(open, choices, pick) };
    if (!isDone(open, choices)) {
      // Nothing fits (an empty list, for example). Leave it, `check` will say what is missing.
      const skipped = new Set<string>([open.id]);
      return fillRest(steps, pick, choices, skipped);
    }
  }
  return choices;
}

function fillRest(steps: (choices: Choices) => CreationStep[], pick: Pick, start: Choices, skipped: Set<string>): Choices {
  let choices = start;
  for (let guard = 0; guard < 400; guard++) {
    const open = steps(choices)
      .flatMap((step) => step.fields)
      .find((field) => !skipped.has(field.id) && !isDone(field, choices));
    if (!open) return choices;
    choices = { ...choices, [open.id]: fill(open, choices, pick) };
    if (!isDone(open, choices)) skipped.add(open.id);
  }
  return choices;
}
