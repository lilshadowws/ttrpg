/**
 * The difference between two JSON values, small enough to send after every action.
 *
 * Parts with the same reference are skipped without a look, so comparing two versions of a large session costs almost
 * nothing. Applying a delta keeps every unchanged part as it is, so React only draws what is new.
 */
export type Delta =
  /** Replace the value. */
  | { s: unknown }
  /** An object: changed or added keys, and removed ones. */
  | { o?: Record<string, Delta>; d?: string[] }
  /** An array, built up again from pieces of the old one. */
  | { a: ArrayStep[] };

type ArrayStep =
  /** Copy `count` items of the old array, from `start` on. */
  | [start: number, count: number]
  /** Copy one old item with changes. */
  | { e: number; d: Delta }
  /** New items. */
  | { i: unknown[] };

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Undefined when both are the same. Keys with the value undefined count as missing, as in JSON. */
export function diff(a: unknown, b: unknown): Delta | undefined {
  if (Object.is(a, b)) return undefined;
  if (Array.isArray(a) && Array.isArray(b)) return diffArrays(a, b);
  if (isObject(a) && isObject(b)) return diffObjects(a, b);
  return { s: b === undefined ? null : b };
}

function diffObjects(a: JsonObject, b: JsonObject): Delta | undefined {
  let changed: Record<string, Delta> | undefined;
  let removed: string[] | undefined;
  for (const key of Object.keys(b)) {
    if (b[key] === undefined) continue;
    const delta = a[key] === undefined ? { s: b[key] } : diff(a[key], b[key]);
    if (delta) (changed ??= {})[key] = delta;
  }
  for (const key of Object.keys(a)) {
    if (a[key] !== undefined && b[key] === undefined) (removed ??= []).push(key);
  }
  if (!changed && !removed) return undefined;
  return { ...(changed && { o: changed }), ...(removed && { d: removed }) };
}

const idOf = (item: unknown): string | undefined =>
  isObject(item) && typeof item.id === 'string' ? item.id : undefined;

/** Finds the old item for each new one: by id where the items have one, by position otherwise. */
function diffArrays(a: unknown[], b: unknown[]): Delta | undefined {
  const byId = indexById(a);
  const steps: ArrayStep[] = [];
  const copy = (index: number) => {
    const last = steps.at(-1);
    if (Array.isArray(last) && last[0] + last[1] === index) last[1]++;
    else steps.push([index, 1]);
  };
  const insert = (item: unknown) => {
    const last = steps.at(-1);
    const value = item === undefined ? null : item;
    if (last && 'i' in last) last.i.push(value);
    else steps.push({ i: [value] });
  };

  if (byId && b.every((item) => idOf(item) !== undefined)) {
    for (const item of b) {
      const index = byId.get(idOf(item)!);
      if (index === undefined) {
        insert(item);
        continue;
      }
      const delta = diff(a[index], item);
      if (delta) steps.push({ e: index, d: delta });
      else copy(index);
    }
  } else {
    // Without ids, items keep their position, counted from the start or, after a change of length, from the end.
    let start = 0;
    const shorter = Math.min(a.length, b.length);
    if (a.length !== b.length) {
      while (start < shorter && diff(a[start], b[start]) === undefined) start++;
    }
    const shift = a.length - b.length;
    for (let i = 0; i < b.length; i++) {
      const index = i < start || shift === 0 ? i : i + shift;
      if (index < 0 || (shift !== 0 && i >= start && index < start)) {
        insert(b[i]);
        continue;
      }
      const delta = diff(a[index], b[i]);
      if (!delta) copy(index);
      else if (typeof b[i] === 'object' && b[i] !== null && !('s' in delta)) {
        steps.push({ e: index, d: delta });
      } else insert(b[i]);
    }
  }

  const only = steps[0];
  if (steps.length === 1 && Array.isArray(only) && only[0] === 0 && only[1] === a.length)
    return undefined;
  if (a.length === 0 && b.length === 0) return undefined;
  return { a: steps };
}

/** Null when an item has no id or two have the same. */
function indexById(items: unknown[]): Map<string, number> | null {
  if (items.length === 0) return null;
  const index = new Map<string, number>();
  for (let i = 0; i < items.length; i++) {
    const id = idOf(items[i]);
    if (id === undefined || index.has(id)) return null;
    index.set(id, i);
  }
  return index;
}

/** Throws when the delta doesn't fit the value. The caller then asks for a fresh copy. */
export function apply<T>(value: T, delta: Delta): T;
export function apply(value: unknown, delta: Delta): unknown {
  if ('s' in delta) return delta.s;
  if ('a' in delta) {
    if (!Array.isArray(value)) throw new Error('Expected a list');
    const next: unknown[] = [];
    for (const step of delta.a) {
      if (Array.isArray(step)) {
        const [start, count] = step;
        if (start < 0 || count < 0 || start + count > value.length) throw new Error('Out of range');
        for (let i = start; i < start + count; i++) next.push(value[i]);
      } else if ('i' in step) {
        for (const item of step.i) next.push(item);
      } else {
        if (step.e < 0 || step.e >= value.length) throw new Error('Out of range');
        next.push(apply(value[step.e], step.d));
      }
    }
    return next;
  }
  if (!isObject(value)) throw new Error('Expected an object');
  const next: JsonObject = { ...value };
  for (const key of delta.d ?? []) delete next[key];
  for (const [key, change] of Object.entries(delta.o ?? {})) {
    // Never part of our data, and setting it would change what the object is.
    if (key === '__proto__') continue;
    next[key] = apply(next[key], change);
  }
  return next;
}
