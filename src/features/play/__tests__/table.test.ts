import { beforeEach, describe, expect, it } from 'vitest';
import '@/app/setup';
import { createSessionState, dispatch, getSession, LocalBackend, setBackend, together } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { RollResult } from '@/core/dice';
import { emptySheet, type Character } from '@/core/types/character';
import { loadRuleset } from '@/rules';
import type { RestChoice, Ruleset } from '@/rules/types';
import { foeCount } from '../adventure';
import { recapOf, recapText } from '../recap';
import { affordable, planRest, playMoves, takeRest, type Rester } from '../rest';
import { rollFor } from '../rolls';

let ruleset: Ruleset;
let mira: Character;

beforeEach(async () => {
  ruleset = await loadRuleset('twilight-sword');
  let seed = 7;
  const choices = ruleset.quickBuild((n) => (seed = (seed * 16807) % 2147483647) % n);
  mira = {
    v: 1,
    id: 'mira',
    name: 'Mira',
    gameId: 'twilight-sword',
    createdAt: 1,
    updatedAt: 1,
    level: 1,
    choices,
    sheet: { ...emptySheet(), vitals: { hearts: 2, stamina: 0 } },
    appearance: { builder: 'humanoid', params: {} },
    color: '#e0574f',
  };
  setBackend(new LocalBackend(createSessionState({ gameId: 'twilight-sword', name: 'Test', gm: { name: 'Sam', color: '#888888' }, players: [{ name: 'Anna', color: '#e0574f' }] }), { persist: false }));
  await dispatch({ type: 'characters/add', payload: { character: mira, ownerId: null } });
  return () => setBackend(null);
});

const vitals = () => sliceOf(getSession()!, 'characters').mira!.character.sheet.vitals;

describe('several changes as one step', () => {
  it('takes all of them back at once', async () => {
    const undo = await together(async () => {
      await dispatch({ type: 'characters/sheet', payload: { id: 'mira', patch: { vitals: { hearts: 5 } } } });
      await dispatch({ type: 'characters/sheet', payload: { id: 'mira', patch: { vitals: { stamina: 2 } } } });
    });
    expect(vitals()).toMatchObject({ hearts: 5, stamina: 2 });
    expect(undo!()).toBe(true);
    expect(vitals()).toMatchObject({ hearts: 2, stamina: 0 });
  });

  it('refuses when something else has happened since', async () => {
    const undo = await together(() => dispatch({ type: 'characters/sheet', payload: { id: 'mira', patch: { vitals: { hearts: 5 } } } }));
    await dispatch({ type: 'session/rename', payload: { name: 'Another name' } });
    expect(undo!()).toBe(false);
    expect(vitals()).toMatchObject({ hearts: 5 });
  });

  it('is nothing when nothing changed', async () => {
    expect(await together(async () => {})).toBeNull();
  });
});

describe('rests', () => {
  const rest = (id: string) => ruleset.play.rests.find((one) => one.id === id)!;

  it('gives back only what the rest covers', async () => {
    const [short] = planRest(getSession()!, ruleset, rest('short'));
    expect(short!.patch.vitals).toEqual({});
    expect(short!.choice!.pick).toBe(1);
    const [long] = planRest(getSession()!, ruleset, rest('long'));
    const sheet = ruleset.derive(mira.choices);
    const hearts = sheet.vitals.find((vital) => vital.id === 'hearts')!;
    expect(long!.patch.vitals.hearts).toBe(hearts.start);
    expect(long!.back[0]).toBe(`${hearts.start - 2} Hearts`);
  });

  it('writes the rest into the log and can be undone', async () => {
    const undo = await takeRest({ ruleset, rest: rest('long'), picks: {}, byId: 'gm', logId: 'log-1' });
    expect(vitals().hearts).toBeGreaterThan(2);
    expect(sliceOf(getSession()!, 'log').at(-1)!.text).toMatch(/^Rest\. Mira: \d+ Hearts/);
    expect(undo!()).toBe(true);
    expect(vitals()).toMatchObject({ hearts: 2, stamina: 0 });
  });

  const rester = (id: string, choice?: RestChoice): Rester => ({
    character: { ...mira, id, name: id, sheet: { ...emptySheet(), vitals: { hp: 4, stress: 3, hope: 1, die: 2 } } },
    vitals: [
      { id: 'hp', label: 'Hit Points', max: 6, start: 0, style: 'damage', display: 'pips', color: '#f00', help: '' },
      { id: 'stress', label: 'Stress', max: 6, start: 0, style: 'damage', display: 'pips', color: '#f0f', help: '' },
      { id: 'hope', label: 'Hope', max: 2, start: 2, style: 'pool', display: 'pips', color: '#ff0', help: '' },
      { id: 'die', label: 'Hit Dice', max: 2, start: 2, style: 'pool', display: 'pips', color: '#0ff', help: '' },
    ],
    back: [],
    patch: { vitals: {}, uses: {} },
    ...(choice ? { choice } : {}),
  });
  const spec = { label: 'x', gameId: 'twilight-sword', rollType: 'heal', dice: [], modifier: 0, notation: '1d4' };
  const choice: RestChoice = {
    pick: 2,
    repeat: true,
    moves: [
      { id: 'wounds', label: 'Wounds', help: '', friend: true, gives: [{ vital: 'hp', amount: spec }] },
      { id: 'calm', label: 'Calm', help: '', gives: [{ vital: 'stress', amount: spec }, { vital: 'hp', amount: 'same' }] },
      { id: 'all', label: 'Everything', help: '', gives: [{ vital: 'hp', amount: 'all' }] },
      { id: 'hope', label: 'Hope', help: '', gives: [{ vital: 'hope', amount: 5 }] },
      { id: 'dice', label: 'Dice', help: '', cost: { vital: 'die', amount: 1 }, gives: [{ vital: 'hp', amount: 1 }] },
    ],
  };

  it('plays the chosen moves, also for a friend', async () => {
    const a = rester('a', choice);
    const b = rester('b', choice);
    const told = await playMoves([a, b], { a: [{ move: 'wounds', for: 'b' }, { move: 'calm', for: 'a' }], b: [{ move: 'hope', for: 'b' }] }, async () => 3);
    expect(b.patch.vitals).toEqual({ hp: 1, hope: 2 });
    expect(a.patch.vitals).toEqual({ stress: 0, hp: 1 });
    expect(told).toEqual({ a: ['Wounds for b (3 Hit Points)', 'Calm (3 Stress, 3 Hit Points)'], b: ['Hope (1 Hope)'] });
  });

  it('never goes past the end, and stops when a move can not be paid for', async () => {
    const a = rester('a', choice);
    expect(affordable(a, choice.moves[4]!)).toBe(2);
    const told = await playMoves([a], { a: [1, 2, 3].map(() => ({ move: 'dice', for: 'a' })) }, async () => 0);
    expect(a.patch.vitals).toEqual({ die: 0, hp: 2 });
    expect(told.a).toHaveLength(2);
    await playMoves([a], { a: [{ move: 'all', for: 'a' }] }, async () => 0);
    expect(a.patch.vitals.hp).toBe(0);
  });
});

describe('who goes first', () => {
  const order = [
    { id: 'a', name: 'a', playerId: null, initiative: 4 },
    { id: 'b', name: 'b', playerId: null, initiative: 9 },
    { id: 'c', name: 'c', playerId: null },
    { id: 'd', name: 'd', playerId: null, initiative: 4 },
  ];
  const ids = () => sliceOf(getSession()!, 'turns').order.map((entry) => entry.id).join('');

  it('is the highest number, or the lowest where the game says so', async () => {
    await dispatch({ type: 'turns/setOrder', payload: { order, mode: 'initiative' } });
    expect(ids()).toBe('badc');
    await dispatch({ type: 'turns/setOrder', payload: { order, mode: 'initiative', lowFirst: true } });
    expect(ids()).toBe('adbc');
    await dispatch({ type: 'turns/put', payload: { entry: { id: 'e', name: 'e', playerId: null, initiative: 1 } } });
    expect(ids()).toBe('eadbc');
  });
});

describe('the story so far', () => {
  const roll = (total: number, tone: RollResult['outcome']['tone'], extra: Partial<RollResult['outcome']> = {}) =>
    ({ total, request: { gameId: 'x', kind: 'test', label: 'Climb' }, dice: [], outcome: { key: 'x', title: '', tone, effects: [], ...extra } }) as unknown as RollResult;

  it('splits the log into evenings and counts the dice', async () => {
    const hour = 3_600_000;
    const add = (id: string, at: number, entry: object) => dispatch({ type: 'log/add', payload: { entry: { id, at, kind: 'event', byId: 'x', name: '', visibility: 'all', ...entry } } });
    await add('1', 0, { text: 'It begins' });
    await add('2', hour, { kind: 'roll', name: 'Mira', roll: roll(19, 'good', { success: true, critical: true }) });
    await add('3', 2 * hour, { kind: 'roll', name: 'Mira', roll: roll(3, 'disaster', { success: false, critical: true }) });
    await add('4', 20 * hour, { text: 'The next day' });
    const recap = recapOf(getSession()!);
    expect(recap.evenings).toEqual([
      { from: 0, to: 2 * hour, rolls: 2 },
      { from: 20 * hour, to: 20 * hour, rolls: 0 },
    ]);
    expect(recap.rollers).toEqual([{ name: 'Mira', color: undefined, rolls: 2, triumphs: 1, disasters: 1 }]);
    expect(recap.highest!.id).toBe('2');
    expect(recapText(getSession()!, recap)).toContain('- Mira: 2 rolls, 1 critical, 1 disastrous');
  });
});

describe('ready adventures', () => {
  it('counts foes for the party', () => {
    expect(foeCount({ entity: 'x', count: 1 }, 4)).toBe(1);
    expect(foeCount({ entity: 'x', count: 0, perHero: 1 }, 4)).toBe(4);
    expect(foeCount({ entity: 'x', count: 1, perHero: 2 }, 5)).toBe(4);
    expect(foeCount({ entity: 'x', count: 0, perHero: 2 }, 0)).toBe(1);
  });

  it('takes the numbers of the hero who rolls', () => {
    const trait = ruleset.derive(mira.choices).traits[0]!;
    const check = { label: 'Climb the wall', when: '', success: '', failure: '', trait: trait.id, roll: { ...trait.roll, target: undefined, modifier: -2 } };
    const spec = rollFor(ruleset, mira, check);
    expect(spec.target).toEqual(trait.roll.target);
    expect(spec.modifier).toBe(trait.roll.modifier - 2);
    expect(spec.parts!.at(-1)).toEqual({ label: 'Harder here', value: -2 });
    expect(rollFor(ruleset, mira, { ...check, trait: undefined })).toBe(check.roll);
  });
});
