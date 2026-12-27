import { describe, expect, it } from 'vitest';
import { GAMES, loadRuleset } from '@/rules';
import type { DiceGroup, RollSpec } from '@/rules/types';
import { requestFromSpec } from '@/core/dice';
import { DEFAULT_DIE } from '../design/clean';
import { draftOf, requestOf } from '../draft';
import { previewDice } from '../preview';
import { allOdds } from './odds';
import { resolveRequest } from './resolve';
import { fairRng, fixedRng, rngFrom } from './rng';
import { seeded } from '@/core/random';

const look = { design: DEFAULT_DIE, slots: {}, cuts: {}, percentile: 'pair' as const };

describe.each(GAMES.map((game) => [game.id]))('every roll of %s', (gameId) => {
  it('can be thrown, read, drawn and shared', async () => {
    const rules = await loadRuleset(gameId);
    expect(rules.rollTypes.length).toBeGreaterThan(3);
    const rng = rngFrom(seeded(7));
    for (const type of rules.rollTypes) {
      const edges = type.edge === 'none' ? [0] : [-1, 0, 1];
      for (const edge of edges) {
        const target = type.compare === 'none' ? undefined : (type.targets?.at(1)?.value ?? 12);
        const request = { ...requestOf(draftOf(type), gameId, type), ...(edge ? { advantage: edge } : {}), ...(target === undefined ? {} : { target }) };
        const name = `${type.id} ${edge}`;
        expect(previewDice(request, look, rules).length, `${name} has dice to look at`).toBeGreaterThan(0);
        for (let i = 0; i < 25; i++) {
          const result = resolveRequest(request, { rules, rng, seed: 1, at: 0 });
          expect(result.outcome.title, name).toBeTruthy();
          expect(Number.isFinite(result.total), name).toBe(true);
          expect(result.dice.length, name).toBeGreaterThan(0);
          for (const die of result.dice) {
            expect(die.natural ?? die.value, name).toBeGreaterThanOrEqual(die.role === 'tens' ? 0 : 1);
            expect(die.natural ?? die.value, name).toBeLessThanOrEqual(die.role === 'tens' ? 90 : die.sides);
          }
          // Everybody at the table gets it as plain JSON.
          expect(JSON.parse(JSON.stringify(result)), name).toEqual(result);
        }
      }
    }
  });

  it('knows the odds of its first roll', async () => {
    const rules = await loadRuleset(gameId);
    const [type] = rules.rollTypes;
    const odds = allOdds(requestOf(draftOf(type), gameId, type), rules);
    expect(odds.totals.reduce((sum, t) => sum + t.chance, 0)).toBeCloseTo(1, 6);
  });
});

const spec = (dice: DiceGroup[], modifier = 0): RollSpec => ({ label: 'Damage', gameId: 'freeform', rollType: 'damage', dice, modifier, notation: 'x' });

describe('damage as creatures and weapons write it', () => {
  it('can be a flat number without any dice', async () => {
    const rules = await loadRuleset('freeform');
    const result = resolveRequest(requestFromSpec(spec([], 4)), { rules, seed: 1, at: 0 });
    expect(result.dice).toEqual([]);
    expect(result.total).toBe(4);
    expect(result.outcome.title).toBeTruthy();
  });

  it('rolls one more, drops the lowest, and rolls a highest number again', async () => {
    const rules = await loadRuleset('freeform');
    const dice: DiceGroup[] = [{ sides: 8, count: 3, role: 'damage', keep: { mode: 'highest', count: 2 }, explode: 8 }];
    const result = resolveRequest(requestFromSpec(spec(dice)), { rules, rng: fixedRng([8, 3, 5, 4]), seed: 1, at: 0 });
    expect(result.total).toBe(17);
    expect(result.dice.filter((d) => !d.kept).map((d) => d.value)).toEqual([3]);
  });

  it('follows the order of a formula', () => {
    const roll = (formula: string) => resolveRequest({ gameId: 'freeform', kind: 'formula', formula }, { rules: null, rng: fixedRng([8, 3, 5, 4]), seed: 1, at: 0 }).total;
    expect(roll('3d8kh2!')).toBe(17);
    expect(roll('3d8!kh2')).toBe(13);
  });
});

describe('fair dice', () => {
  it.each([4, 6, 8, 10, 12, 20, 100])('a d%i shows every side equally often', (sides) => {
    const rolls = sides * 2000;
    const seen = new Array<number>(sides).fill(0);
    for (let i = 0; i < rolls; i++) seen[fairRng.die(sides) - 1]++;
    const chi = seen.reduce((sum, n) => sum + (n - 2000) ** 2 / 2000, 0);
    // Six standard deviations: a fair die fails this less than once in a million runs.
    expect(chi).toBeLessThan(sides - 1 + 6 * Math.sqrt(2 * (sides - 1)) + 12);
  });
});

/** What the rules of each game say about a few throws that matter, read with their own rules. */
describe('key rolls', () => {
  type Case = [kind: string, dice: number[], target: number | undefined, advantage: number, title: string, tone: string, effects?: string[]];
  const cases: Record<string, Case[]> = {
    daggerheart: [
      ['action', [8, 11], 15, 0, 'Success with Fear', 'fear', ['gm fear 1']],
      ['action', [11, 8], 15, 0, 'Success with Hope', 'hope', ['actor hope 1']],
      ['action', [8, 3], 15, 0, 'Failure with Hope', 'hope', ['actor hope 1']],
      ['action', [3, 8], 15, 0, 'Failure with Fear', 'fear', ['gm fear 1']],
      ['action', [2, 2], 20, 0, 'Critical success', 'triumph', ['actor hope 1', 'actor stress -1']],
      ['action', [8, 3, 6], 15, 1, 'Success with Hope', 'hope', ['actor hope 1']],
      ['action', [8, 3, 6], 10, -1, 'Failure with Hope', 'hope', ['actor hope 1']],
      ['reaction', [8, 11], 15, 0, 'Success', 'good'],
      ['reaction', [3, 8], 15, 0, 'Failure', 'bad'],
    ],
    'twilight-sword': [
      ['test', [7], 7, 0, 'It works', 'good'],
      ['test', [8], 7, 0, 'It does not work', 'bad'],
      ['test', [1], 5, 0, 'A perfect moment', 'triumph'],
      ['test', [12], 12, 0, 'It goes badly wrong', 'disaster'],
      ['test', [9, 3], 7, 1, 'It works', 'good'],
      ['test', [9, 3], 7, -1, 'It does not work', 'bad'],
    ],
    'dnd5e-2024': [
      ['attack', [20], 30, 0, 'Critical hit', 'triumph'],
      ['attack', [1], 0, 0, 'Miss', 'disaster'],
      ['attack', [14], 14, 0, 'Hit', 'good'],
      ['attack', [3, 17], 15, 1, 'Hit', 'good'],
      ['attack', [3, 17], 15, -1, 'Miss', 'bad'],
      ['check', [20], 30, 0, 'Failure', 'bad'],
      ['save', [1], 1, 0, 'Success', 'good'],
    ],
  };
  it.each(Object.keys(cases))('are read right in %s', async (gameId) => {
    const rules = await loadRuleset(gameId);
    for (const [kind, dice, target, advantage, title, tone, effects = []] of cases[gameId]) {
      const { outcome } = resolveRequest({ gameId, kind, ...(target === undefined ? {} : { target }), advantage }, { rules, rng: fixedRng(dice), seed: 1, at: 0 });
      expect([outcome.title, outcome.tone, outcome.effects.map((e) => `${e.on} ${e.resource} ${e.delta}`)], `${kind} ${dice.join()}`).toEqual([title, tone, effects]);
    }
  });
});
