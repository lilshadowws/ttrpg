import { describe, expect, it } from 'vitest';
import { cleanLook, cleanTray } from './clean';
import { diceCode, readCode, trayCode } from './code';
import { BUILT_IN_DICE, BUILT_IN_TRAYS } from './presets';
import { chanceDie, chanceTray } from './suggest';

describe('sharing a design as a code', () => {
  it('brings every ready-made set and tray back unchanged', () => {
    for (const set of BUILT_IN_DICE) {
      const back = readCode(diceCode(set));
      expect(back?.kind === 'dice' && back.look).toEqual(cleanLook(set));
      expect(back?.name).toBe(set.name);
    }
    for (const tray of BUILT_IN_TRAYS) {
      const back = readCode(` ${trayCode(tray)}\n`);
      expect(back?.kind === 'tray' && back.design).toEqual(tray.design);
    }
  });

  it('leaves pictures out', () => {
    const set = { ...BUILT_IN_DICE[0], design: { ...BUILT_IN_DICE[0].design, faces: { '6': { '6': { kind: 'image' as const, asset: 'abc' }, '1': { kind: 'text' as const, text: 'Hi' } } } } };
    const back = readCode(diceCode(set));
    expect(back?.kind === 'dice' && back.look.design.faces).toEqual({ '6': { '1': { kind: 'text', text: 'Hi' } } });
  });

  it('says no to anything else', () => {
    for (const text of ['', 'hello', 'DICE1.', 'DICE1.####', 'TRAY1.abcd', `DICE1.${'A'.repeat(30_000)}`]) expect(readCode(text)).toBeNull();
  });
});

describe('designs made by chance', () => {
  it('are always valid', () => {
    for (let i = 0; i < 60; i++) {
      const die = chanceDie();
      expect(cleanLook({ design: die, slots: {}, cuts: {}, percentile: 'pair' }).design).toEqual(die);
      const tray = chanceTray();
      expect(cleanTray(tray)).toEqual(tray);
    }
  });
});
