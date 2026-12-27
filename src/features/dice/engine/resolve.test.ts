import { describe, expect, it } from 'vitest';
import type { RollRequest } from '@/core/dice/types';
import type { DiceGroup, RollSpec } from '@/rules/types';
import { resolveRequest, kindsFor, type DiceRules } from './resolve';
import { fixedRng } from './rng';

/** A small stand-in for the Daggerheart rules, enough to see roles, edges and effects go through. */
const dual: DiceGroup[] = [
  { sides: 12, count: 1, role: 'hope' },
  { sides: 12, count: 1, role: 'fear' },
];
const rules: DiceRules = {
  rollTypes: [
    {
      id: 'action',
      group: 'Core',
      label: 'Action roll',
      help: '',
      dice: dual,
      edge: 'add-d6',
      compare: 'total-at-least',
      targetLabel: 'Difficulty',
    },
    {
      id: 'percent',
      group: 'Core',
      label: 'Skill',
      help: '',
      dice: [{ sides: 100, count: 1, role: 'main' }],
      edge: 'none',
      compare: 'at-most',
    },
  ],
  withEdge: (spec, edge) => ({
    ...spec,
    dice: [
      ...spec.dice,
      {
        sides: 6,
        count: 1,
        role: edge > 0 ? 'advantage' : 'disadvantage',
        ...(edge < 0 ? { sign: -1 as const } : {}),
      },
    ],
  }),
  interpret(spec, dice) {
    const of = (role: string) => dice.find((d) => d.role === role && !d.dropped)?.value ?? 0;
    const total =
      dice.reduce(
        (s, d) => s + (d.dropped ? 0 : d.role === 'disadvantage' ? -d.value : d.value),
        0,
      ) + spec.modifier;
    if (spec.rollType !== 'action')
      return { tone: 'neutral', total, title: String(total), detail: '', effects: [] };
    if (of('hope') === of('fear')) {
      return {
        tone: 'critical',
        total,
        title: 'Critical success',
        detail: '',
        effects: [{ resource: 'hope', amount: 1, who: 'roller' }],
      };
    }
    const hope = of('hope') > of('fear');
    const success = spec.target ? total >= spec.target.value : true;
    return {
      tone: success ? 'success' : 'failure',
      total,
      title: `${success ? 'Success' : 'Failure'} with ${hope ? 'Hope' : 'Fear'}`,
      detail: '',
      effects: [
        hope
          ? { resource: 'hope', amount: 1, who: 'roller' }
          : { resource: 'fear', amount: 1, who: 'game-master' },
      ],
    };
  },
};

const action = (extra: Partial<RollRequest> = {}): RollRequest => ({
  gameId: 'daggerheart',
  kind: 'action',
  ...extra,
});
const roll = (request: RollRequest, values: number[]) =>
  resolveRequest(request, { rules, rng: fixedRng(values), seed: 1, at: 0 });

describe('rolls read by the rules of a game', () => {
  it('keeps the part each die plays and reports effects', () => {
    const r = roll(action({ modifiers: [{ label: 'Agility', value: 2 }], target: 15 }), [8, 11]);
    expect(r.dice.map((d) => [d.role, d.value])).toEqual([
      ['hope', 8],
      ['fear', 11],
    ]);
    expect(r.total).toBe(21);
    expect(r.outcome).toMatchObject({
      key: 'success-with-fear',
      success: true,
      tone: 'fear',
      margin: 6,
    });
    expect(r.outcome.effects).toEqual([{ resource: 'fear', delta: 1, on: 'gm' }]);
    expect(r.breakdown).toBe('8 + 11 + 2 Agility');
    expect(r.formula).toBe('1d12 + 1d12 + 2');
  });

  it('adds an advantage die and takes a disadvantage die away', () => {
    expect(roll(action({ advantage: 1 }), [3, 5, 6])).toMatchObject({ total: 14 });
    const r = roll(action({ advantage: -2 }), [3, 5, 6]);
    expect(r.total).toBe(2);
    expect(r.dice[2]).toMatchObject({ role: 'disadvantage', sign: -1 });
    expect(r.breakdown).toBe('3 + 5 - 6');
  });

  it('marks both dice on a critical', () => {
    const r = roll(action({ target: 30 }), [7, 7]);
    expect(r.outcome).toMatchObject({ critical: true, tone: 'triumph', success: true });
    expect(r.dice.every((d) => d.marks?.includes('critical'))).toBe(true);
  });

  it('uses a prepared spec and counts its modifiers once', () => {
    const spec: RollSpec = {
      label: 'Strike',
      gameId: 'daggerheart',
      rollType: 'action',
      dice: dual,
      modifier: 3,
      parts: [
        { label: 'Strength', value: 1 },
        { label: 'Experience', value: 2 },
      ],
      notation: '2d12+3',
    };
    const request = action({ spec, formula: '1d12+1d12', modifiers: spec.parts });
    expect(roll(request, [10, 4]).total).toBe(17);
    expect(
      roll({ ...request, modifiers: [...spec.parts!, { label: 'Help', value: 1 }] }, [10, 4]).total,
    ).toBe(18);
  });

  it('shows a percentile roll as two dice and hands the rules one', () => {
    const r = roll({ gameId: 'x', kind: 'percent' }, [100]);
    expect(r.total).toBe(100);
    expect(r.dice.map((d) => [d.role, d.face, d.sides])).toEqual([
      ['tens', '00', 10],
      ['ones', '0', 10],
    ]);
    expect(roll({ gameId: 'x', kind: 'percent' }, [7]).dice.map((d) => d.face)).toEqual([
      '00',
      '7',
    ]);
  });

  it('takes typed values from real dice', () => {
    const r = resolveRequest(action({ typed: [2, 9], look: { collection: 1, tray: 2 } }), {
      rules,
    });
    expect(r).toMatchObject({ total: 11, typed: true, look: { collection: 1, tray: 2 } });
    expect(r.request.look).toBeUndefined();
  });

  it('lists every roll of the game and free dice', () => {
    expect(kindsFor(rules).map((k) => k.kind)).toEqual(['action', 'percent', 'formula']);
  });
});

describe('rolls without rules', () => {
  const plain = (request: Partial<RollRequest>, values: number[]) =>
    resolveRequest(
      { gameId: 'none', kind: 'formula', ...request },
      { rules: null, rng: fixedRng(values) },
    );

  it('compares with a target', () => {
    expect(plain({ formula: '1d20+5', target: 15 }, [10]).outcome).toMatchObject({
      success: true,
      margin: 0,
    });
    expect(plain({ formula: '1d20+5', target: 15 }, [9]).outcome).toMatchObject({
      success: false,
      margin: -1,
    });
  });
  it('keeps the best of two for advantage', () => {
    expect(plain({ formula: '1d20+5', advantage: 1 }, [4, 17])).toMatchObject({
      total: 22,
      formula: '2d20kh1 + 5',
    });
    expect(plain({ formula: '1d20+5', advantage: -1 }, [4, 17]).total).toBe(9);
  });
  it('reads symbols and successes', () => {
    expect(plain({ formula: '2d[sword,shield]' }, [1, 2]).outcome.title).toBe('sword, shield');
    expect(plain({ formula: '5d10>=8' }, [1, 8, 9, 10, 2]).outcome.title).toBe('3 successes');
  });
  it('marks a natural 20 and a natural 1', () => {
    expect(plain({ formula: '1d20' }, [20]).dice[0].marks).toEqual(['critical']);
    expect(plain({ formula: '1d20' }, [1]).dice[0].marks).toEqual(['fumble']);
  });
});
