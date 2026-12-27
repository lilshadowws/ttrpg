import { describe, expect, it } from 'vitest';
import daggerheart from '@/rules/daggerheart';
import { allOdds } from './odds';

describe('odds', () => {
  it('counts every combination of a few dice', () => {
    const odds = allOdds({ gameId: 'x', kind: 'formula', formula: '2d6' }, null);
    expect(odds.exact).toBe(true);
    expect(odds.totals).toHaveLength(11);
    expect(odds.totals.find((t) => t.total === 7)!.chance).toBeCloseTo(6 / 36, 10);
    expect(odds.average).toBeCloseTo(7, 10);
    expect(odds.success).toBeNull();
  });
  it('knows keep, targets and dice that roll again', () => {
    expect(allOdds({ gameId: 'x', kind: 'formula', formula: '2d20kh1', target: 11 }, null).success).toBeCloseTo(0.75, 10);
    expect(allOdds({ gameId: 'x', kind: 'formula', formula: '1d6r1' }, null).average).toBeCloseTo(4, 1);
  });
  it('estimates what is too much to count', () => {
    const odds = allOdds({ gameId: 'x', kind: 'formula', formula: '10d6' }, null);
    expect(odds.exact).toBe(false);
    expect(odds.average).toBeGreaterThan(34.5);
    expect(odds.average).toBeLessThan(35.5);
  });
  it('reads a roll the way its game does', () => {
    const rules = daggerheart([]);
    const odds = allOdds({ gameId: 'daggerheart', kind: 'action' }, rules);
    expect(odds.exact).toBe(true);
    // Equal dice are a critical success: 12 of 144.
    expect(odds.outcomes.find((o) => o.tone === 'triumph')!.chance).toBeCloseTo(12 / 144, 10);
    expect(odds.outcomes.find((o) => o.tone === 'hope')!.chance).toBeCloseTo(66 / 144, 10);
    expect(odds.outcomes.find((o) => o.tone === 'fear')!.chance).toBeCloseTo(66 / 144, 10);
  });
});
