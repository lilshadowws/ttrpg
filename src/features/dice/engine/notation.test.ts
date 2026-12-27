import { describe, expect, it } from 'vitest';
import { evaluate } from './evaluate';
import { dicePool, formatFormula, formulaProblem, parseFormula } from './notation';
import { fairRng, fixedRng } from './rng';

const total = (formula: string, values: number[]) =>
  evaluate(parseFormula(formula), fixedRng(values)).total;

describe('formulas', () => {
  it.each([
    ['2d6+3', [3, 5], 11],
    ['4d6kh3', [6, 1, 4, 5], 15],
    ['4d6dl1', [6, 1, 4, 5], 15],
    ['1d20adv+5', [7, 15], 20],
    ['1d20 disadvantage', [7, 15], 7],
    ['3d6!', [6, 2, 6, 3, 6, 1], 24],
    ['2d6!p', [6, 2, 6, 3], 15],
    ['2d6r1', [1, 1, 4, 3], 7],
    ['5d10>=8cf1', [1, 8, 10, 3, 9], 2],
    ['4dF+2', [1, 2, 3, 3], 3],
    ['1d%+5', [73], 78],
    ['d100', [100], 100],
    ['2d%kl1', [73, 20], 20],
    ['{2d8,1d12}kh1', [3, 4, 10], 10],
    ['{4d6}kh3', [1, 2, 3, 4], 9],
    ['floor((2d6+1)/2)', [6, 6], 6],
    ['1d6/2', [5], 2],
    ['2*(1d6+1)', [4], 10],
    ['1d20min10+3', [4], 13],
    ['1d8-1d4', [6, 4], 2],
    ['(1+2)d6', [1, 2, 3], 6],
    ['1d[0,0,1,2]', [4], 2],
  ] as [string, number[], number][])('%s with %j makes %d', (formula, values, expected) => {
    expect(total(formula, values)).toBe(expected);
  });

  it('writes a formula back in a form that reads the same', () => {
    for (const f of [
      '2d6+3',
      '1d20adv+5',
      '3d6!!>=5',
      '2d6ro<=2',
      '{2d8,1d12}kh1',
      '2*(1d6+1)',
      '10-(1d4+1)',
      '1d8[fire]+1d6[cold]',
      '5d10>=8cf1',
      '1d[a,b,1]',
    ]) {
      const once = formatFormula(parseFormula(f));
      expect(formatFormula(parseFormula(once))).toBe(once);
    }
  });

  it('says what is wrong in plain words', () => {
    expect(formulaProblem('2d6+3')).toBeNull();
    for (const f of [
      '',
      '2d',
      '2d6+',
      'hello',
      '2d6 5',
      '(2d6',
      '1000d6',
      'd0',
      '2d6)',
      '{1d6',
      'd[1]',
    ]) {
      expect(formulaProblem(f)).toMatch(/\.$/);
    }
  });

  it('marks what happened to each die', () => {
    const { dice } = evaluate(parseFormula('3d6!kh2'), fixedRng([6, 1, 2, 5]));
    expect(dice.map((d) => [d.value, d.kept, d.wave])).toEqual([
      [6, true, 0],
      [1, false, 0],
      [2, false, 0],
      [5, true, 1],
    ]);
    expect(dice[3].from).toBe(dice[0].id);
  });

  it('stops exploding at some point', () => {
    const { dice } = evaluate(parseFormula('1d2!>=1'), fairRng);
    expect(dice.length).toBeLessThan(50);
  });

  it('counts the pool for pictures', () => {
    expect(dicePool(parseFormula('1d12[hope]+1d12[fear]+2d6+1d%'))).toEqual([
      { sides: 12, count: 1, role: 'hope', tag: 'hope' },
      { sides: 12, count: 1, role: 'fear', tag: 'fear' },
      { sides: 6, count: 2 },
      { sides: 100, count: 1 },
    ]);
  });
});
