import { describe, expect, it } from 'vitest';
import { everyNth, judge, Pacer } from './pace';

describe('how often a view draws', () => {
  it('comes close to the wanted rate on every screen', () => {
    expect([60, 75, 120, 144, 165, 240].map((screen) => Math.round(screen / everyNth(screen, 60)))).toEqual([60, 75, 60, 72, 55, 60]);
    expect([60, 75, 120, 144].map((screen) => Math.round(screen / everyNth(screen, 30)))).toEqual([30, 38, 30, 29]);
  });

  it('draws less when nobody touches it, and at once more when somebody does', () => {
    const pacer = new Pacer();
    pacer.wake(0);
    const count = (from: number, seconds: number) => {
      let drawn = 0;
      for (let i = 0; i < seconds * 60; i++) if (pacer.due(from + (i * 1000) / 60)) drawn++;
      return drawn;
    };
    expect(count(0, 10)).toBeGreaterThan(590);
    expect(count(20_000, 10)).toBeLessThan(310);
    pacer.wake(30_000);
    expect(count(30_000, 2)).toBeGreaterThan(115);
  });
});

describe('what the graphics card can take', () => {
  it('shrinks the picture before the card is busy all the time', () => {
    expect(judge(14, 16.7, false)).toBe('smaller');
    expect(judge(8, 16.7, false)).toBe('fine');
    expect(judge(3, 16.7, false)).toBe('larger');
  });
  it('goes by the time between pictures when the card tells nothing', () => {
    expect(judge(null, 40, false)).toBe('smaller');
    expect(judge(null, 33, true)).toBe('fine');
    expect(judge(null, 16.7, false)).toBe('fine');
  });
});
