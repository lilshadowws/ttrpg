/**
 * How likely the results of a roll are. The roll is made with every combination of dice there is, or, when there are
 * too many, a few thousand times with random dice. It always goes through the same rules as a real roll.
 */
import type { RollOutcome, RollRequest } from '@/core/dice/types';
import { seeded } from '@/core/random';
import { resolveRequest, type DiceRules } from './resolve';
import { rngFrom, type Rng } from './rng';

export interface OddsLine {
  title: string;
  tone: RollOutcome['tone'];
  chance: number;
}

export interface Odds {
  /** What the roll can mean, most likely first. Empty for plain sums. */
  outcomes: OddsLine[];
  /** Chance of success, when there is something to reach. */
  success: number | null;
  /** Every total with its chance, lowest first. */
  totals: { total: number; chance: number }[];
  average: number;
  /** Every combination was counted. */
  exact: boolean;
}

const MOST = 24_000;
const SAMPLES = 12_000;

/** Goes through all sequences of dice values, like the wheels of a combination lock. */
class Wheels implements Rng {
  private values: number[] = [];
  private sides: number[] = [];
  private at = 0;
  chance = 1;

  begin() {
    this.at = 0;
    this.chance = 1;
  }

  die(sides: number): number {
    const i = this.at++;
    if (i === this.values.length) {
      this.values.push(1);
      this.sides.push(sides);
    }
    this.sides[i] = sides;
    this.chance /= sides;
    return this.values[i];
  }

  /** Turns to the next combination. False when all have been seen. */
  next(): boolean {
    this.values.length = this.sides.length = this.at;
    while (this.values.length) {
      const last = this.values.length - 1;
      if (this.values[last] < this.sides[last]) {
        this.values[last]++;
        return true;
      }
      this.values.pop();
      this.sides.pop();
    }
    return false;
  }
}

const readable = (outcome: RollOutcome, total: number): string => {
  const title = outcome.title.replace(new RegExp(`^${total}\\b\\s*`), '').trim();
  return title && !/^-?\d+$/.test(title) ? title.charAt(0).toUpperCase() + title.slice(1) : '';
};

class Tally {
  private readonly lines = new Map<string, OddsLine>();
  private readonly sums = new Map<number, number>();
  private wins = 0;
  private judged = false;
  weight = 0;

  add(request: RollRequest, rules: DiceRules | null, rng: Rng, chance: () => number) {
    const { outcome, total } = resolveRequest(request, { rng, rules, seed: 1, at: 0 });
    const p = chance();
    this.weight += p;
    this.sums.set(total, (this.sums.get(total) ?? 0) + p);
    if (outcome.success !== undefined) {
      this.judged = true;
      if (outcome.success) this.wins += p;
    }
    const title = readable(outcome, total);
    if (!title) return;
    const line = this.lines.get(title);
    if (line) line.chance += p;
    else this.lines.set(title, { title, tone: outcome.tone, chance: p });
  }

  result(exact: boolean): Odds {
    const w = this.weight || 1;
    const totals = [...this.sums].map(([total, p]) => ({ total, chance: p / w })).sort((a, b) => a.total - b.total);
    return {
      outcomes: [...this.lines.values()].map((l) => ({ ...l, chance: l.chance / w })).sort((a, b) => b.chance - a.chance),
      success: this.judged ? this.wins / w : null,
      totals,
      average: totals.reduce((sum, t) => sum + t.total * t.chance, 0),
      exact,
    };
  }
}

/**
 * Works in small steps, so that the page stays smooth: call `next()` until it is done. Every step yields what is
 * known so far, or null while that would be misleading.
 */
export function* oddsOf(request: RollRequest, rules: DiceRules | null, step = 400): Generator<Odds | null, Odds> {
  const plain: RollRequest = { ...request, look: undefined, typed: undefined };
  const wheels = new Wheels();
  const all = new Tally();
  let runs = 0;
  for (;;) {
    wheels.begin();
    all.add(plain, rules, wheels, () => wheels.chance);
    runs++;
    if (!wheels.next()) return all.result(true);
    if (runs >= MOST) break;
    // Too many to count one by one is clear early on: so little of the whole has been seen.
    if (runs === 800 && all.weight < 800 / MOST) break;
    if (runs % step === 0) yield null;
  }
  const some = new Tally();
  const random = rngFrom(seeded(20240));
  for (let i = 1; i <= SAMPLES; i++) {
    some.add(plain, rules, random, () => 1);
    if (i % step === 0) yield some.result(false);
  }
  return some.result(false);
}

/** All at once, for tests. */
export function allOdds(request: RollRequest, rules: DiceRules | null): Odds {
  const work = oddsOf(request, rules);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value as Odds;
  }
}
