import { describe, expect, it } from 'vitest';
import { bonusOf, changeDie, countsOf, setBonus } from './pool';

describe('changing a formula with buttons', () => {
  it('adds and removes dice', () => {
    expect(changeDie('', 'd20', 1)).toBe('1d20');
    expect(changeDie('1d20', 'd20', 1)).toBe('2d20');
    expect(changeDie('1d20 + 3', 'd6', 2)).toBe('1d20 + 2d6 + 3');
    expect(changeDie('2d6 + 1d4', 'd6', -1)).toBe('1d6 + 1d4');
    expect(changeDie('1d6', 'd6', -1)).toBe('');
    expect(changeDie('1d8', 'd6', -1)).toBe('1d8');
    expect(changeDie('1d8', 'd%', 1)).toBe('1d8 + 1d100');
    expect(changeDie('', 'dF', 4)).toBe('4dF');
  });
  it('leaves dice with rules of their own alone and starts a new group', () => {
    expect(changeDie('4d6kh3', 'd6', 1)).toBe('4d6kh3 + 1d6');
    expect(changeDie('4d6kh3', 'd6', -1)).toBe('3d6kh3');
  });
  it('starts again from something it cannot read', () => {
    expect(changeDie('2d', 'd6', 1)).toBe('1d6');
  });
  it('counts dice wherever they are', () => {
    expect(countsOf('{2d8, 1d12}kh1 + 3d6 - 1d4')).toEqual({ d8: 2, d12: 1, d6: 3, d4: 1 });
    expect(countsOf('nonsense')).toEqual({});
  });
  it('reads and writes the flat bonus', () => {
    expect(bonusOf('2d6 + 3')).toBe(3);
    expect(bonusOf('2d6 - 2')).toBe(-2);
    expect(bonusOf('2d6')).toBe(0);
    expect(setBonus('2d6 + 3', -1)).toBe('2d6 - 1');
    expect(setBonus('2d6 + 3', 0)).toBe('2d6');
    expect(setBonus('1d20 + 2[Agility] + 1', 4)).toBe('1d20 + 2[Agility] + 4');
  });
});
