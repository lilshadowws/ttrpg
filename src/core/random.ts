/**
 * Randomness in two kinds:
 *  - `randomInt` and friends use the crypto generator. Use them for anything that matters in play.
 *  - `seeded` gives a repeatable stream for looks: noise, scatter, idle motion.
 * Never call either from a reducer. Make the value first and put it in the action.
 */

/** A fair integer from 0 up to and including max - 1. */
export function randomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError(`randomInt needs a positive integer, got ${max}`);
  if (max === 1) return 0;
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

/** One fair die: 1 up to and including `sides`. */
export function rollDie(sides: number): number {
  return randomInt(sides) + 1;
}

export function pickOne<T>(items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('pickOne needs at least one item');
  return items[randomInt(items.length)];
}

export function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** A 32-bit seed for `seeded`. */
export function randomSeed(): number {
  return randomInt(0xffff_ffff);
}

/** Turns text into a seed, so the same name always gives the same look. */
export function seedFrom(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** A repeatable generator (mulberry32). Each call returns a number from 0 up to 1. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
