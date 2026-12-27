import { randomInt } from '@/core/random';

/** Where dice values come from. The engine never calls a random function directly. */
export interface Rng {
  /** Whole number from 1 to `sides`, every one equally likely. */
  die(sides: number): number;
}

/** Fair dice from the browser's cryptographic generator. */
export const fairRng: Rng = { die: (sides) => (sides <= 1 ? 1 : randomInt(sides) + 1) };

/** Dice from any generator that returns 0 to 1, for tests, previews and simulated odds. */
export const rngFrom = (next: () => number): Rng => ({
  die: (sides) => 1 + Math.floor(next() * sides),
});

/**
 * Dice that show the given values in order, for tests and for rolls typed in from a real table.
 * A 0 in the list is a die that was left open: it is rolled. So is everything after the end of the list.
 */
export function fixedRng(values: readonly number[]): Rng {
  let i = 0;
  return {
    die(sides) {
      const value = values[i++];
      return value === undefined || !(value >= 1)
        ? fairRng.die(sides)
        : Math.min(sides, Math.max(1, Math.round(value)));
    },
  };
}
