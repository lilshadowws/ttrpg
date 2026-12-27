import { describe, expect, it } from 'vitest';
import { seeded } from '../../random';
import { apply, diff } from '../delta';

const roundTrip = (a: unknown, b: unknown) => {
  const delta = diff(a, b);
  if (delta === undefined) return a;
  return apply(a, JSON.parse(JSON.stringify(delta)));
};

/** Random JSON, with lists of things that have ids and lists that don't. */
function randomValue(random: () => number, depth = 0): unknown {
  const roll = random();
  if (depth > 3 || roll < 0.35) {
    return [Math.floor(random() * 5), 'text', '', true, false, null, 1.5][Math.floor(random() * 7)];
  }
  if (roll < 0.55)
    return Array.from({ length: Math.floor(random() * 6) }, () => randomValue(random, depth + 1));
  if (roll < 0.7) {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
      .filter(() => random() < 0.6)
      .sort(() => random() - 0.5);
    return ids.map((id) => ({ id, value: randomValue(random, depth + 1) }));
  }
  return Object.fromEntries(
    ['x', 'y', 'z', 'w']
      .filter(() => random() < 0.6)
      .map((key) => [key, randomValue(random, depth + 1)]),
  );
}

/** A changed copy of a value, sharing what stayed the same. */
function mutate(random: () => number, value: unknown, depth = 0): unknown {
  if (random() < 0.15) return randomValue(random, depth);
  if (Array.isArray(value)) {
    const next = [...value];
    const roll = random();
    if (roll < 0.25 && next.length) next.splice(Math.floor(random() * next.length), 1);
    else if (roll < 0.5)
      next.splice(Math.floor(random() * (next.length + 1)), 0, randomValue(random, depth + 1));
    else if (roll < 0.6) next.reverse();
    else if (next.length) {
      const i = Math.floor(random() * next.length);
      next[i] = mutate(random, next[i], depth + 1);
    }
    return next;
  }
  if (typeof value === 'object' && value !== null) {
    const next = { ...value } as Record<string, unknown>;
    const keys = Object.keys(next);
    const key = keys[Math.floor(random() * keys.length)];
    const roll = random();
    if (roll < 0.3) next[`k${Math.floor(random() * 5)}`] = randomValue(random, depth + 1);
    else if (key && roll < 0.5) delete next[key];
    else if (key) next[key] = mutate(random, next[key], depth + 1);
    return next;
  }
  return randomValue(random, depth);
}

describe('delta', () => {
  it('rebuilds the new value from the old one, whatever changed', () => {
    const random = seeded(42);
    for (let i = 0; i < 4000; i++) {
      const a = randomValue(random);
      const b = random() < 0.7 ? mutate(random, a) : randomValue(random);
      expect(roundTrip(a, b)).toEqual(b);
      expect(diff(a, structuredClone(a))).toBeUndefined();
    }
  });

  it('follows a long chain of changes', () => {
    const random = seeded(5);
    let host: unknown = { x: randomValue(random), y: randomValue(random) };
    let guest = structuredClone(host);
    for (let i = 0; i < 1000; i++) {
      const next = mutate(random, host);
      const delta = diff(host, next);
      if (delta) guest = apply(guest, JSON.parse(JSON.stringify(delta)));
      host = next;
      expect(guest).toEqual(host);
    }
  });

  it('keeps unchanged parts as they are', () => {
    const a = {
      left: { deep: [1, 2] },
      right: { value: 1 },
      list: [{ id: 'a' }, { id: 'b', n: 1 }],
    };
    const b = { ...a, right: { value: 2 }, list: [a.list[0], { id: 'b', n: 2 }] };
    const result = apply(a, diff(a, b)!);
    expect(result.left).toBe(a.left);
    expect(result.list[0]).toBe(a.list[0]);
    expect(result).toEqual(b);
  });

  it('sends one entry when a full log drops its oldest', () => {
    const log = Array.from({ length: 500 }, (_, i) => ({ id: `e${i}`, text: `Entry number ${i}` }));
    const next = [...log.slice(1), { id: 'new', text: 'Newest' }];
    const delta = diff(log, next)!;
    expect(JSON.stringify(delta).length).toBeLessThan(80);
    expect(apply(log, delta)).toEqual(next);
  });

  it('sends only the changed cells of a large grid', () => {
    const grid = Array.from({ length: 2500 }, (_, i) => i % 7);
    const next = [...grid];
    next[1200] = 99;
    next[1201] = 99;
    expect(JSON.stringify(diff(grid, next)).length).toBeLessThan(60);
    const shorter = [...grid.slice(0, 100), ...grid.slice(101)];
    expect(JSON.stringify(diff(grid, shorter)).length).toBeLessThan(40);
    expect(roundTrip(grid, shorter)).toEqual(shorter);
  });

  it('treats undefined as missing, like JSON does', () => {
    expect(diff({ a: undefined }, {})).toBeUndefined();
    expect(roundTrip({ a: 1, b: 2 }, { a: undefined, b: 2 })).toEqual({ b: 2 });
    expect(diff({ a: Number.NaN }, { a: Number.NaN })).toBeUndefined();
  });

  it('refuses a delta that does not fit', () => {
    expect(() => apply({ a: 1 }, { a: [[0, 1]] })).toThrow();
    expect(() => apply([1], { a: [[0, 5]] })).toThrow();
    expect(() => apply([1], { a: [{ e: 3, d: { s: 1 } }] })).toThrow();
    expect(() => apply(5, { o: { a: { s: 1 } } })).toThrow();
  });

  it('never touches the prototype', () => {
    const hostile = JSON.parse('{"o":{"__proto__":{"s":{"admin":true}}}}');
    const result = apply({ a: 1 } as Record<string, unknown>, hostile);
    expect(result.admin).toBeUndefined();
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });
});
