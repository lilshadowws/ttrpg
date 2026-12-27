import { describe, expect, it } from 'vitest';
import type { BoardSignals, EncounterActions } from '@/features/board/encounter/actions';
import { createSessionState, reduce, type SessionActions } from '../../session';
import { emptySheet } from '../../types/character';
import { inspect, mayPassOn, tidy } from '../guard';

const state = createSessionState({
  gameId: 'freeform',
  name: 'The Sunken Keep',
  gm: { id: 'gm', name: 'Greta', color: '#aa0000' },
  players: [{ id: 'mia', name: 'Mia', color: '#00aa00' }],
});
const character = {
  v: 1,
  id: 'c1',
  name: 'Brom',
  gameId: 'freeform',
  level: 1,
  choices: {},
  sheet: emptySheet(),
  appearance: {},
  color: '#ffffff',
  createdAt: 1,
  updatedAt: 1,
};
const ok = (type: string, payload: Record<string, unknown>) => inspect(type, payload, state).ok;

/** One of everything that a player's board sends. The types make sure that this stays true. */
const BOARD: Partial<EncounterActions> = {
  'encounter/move': { id: 't1', to: { x: 3.5, z: 4.5 }, mode: 'fly', lift: 2 },
  'encounter/face': { id: 't1', facing: -1.57 },
  'encounter/useTurn': { id: 't1', patch: { action: true, extra: 30, disengaged: false } },
  'encounter/attack': { from: 't1', to: ['t2'], name: 'Axe', style: 'melee', type: 'slashing', total: 17, result: 'crit' },
  'encounter/damage': { hits: [{ id: 't2', amount: 7, type: 'fire', half: true, marks: 1 }], from: 't1', label: 'Axe' },
  'encounter/heal': { ids: ['t1'], amount: 5, vital: 'hp', label: 'Potion' },
  'encounter/condition': {
    id: 't1',
    condition: { id: 'prone', name: 'Prone', level: 1, until: { kind: 'turn', tokenId: 't1', edge: 'end', rounds: 0 } },
    on: true,
  },
  'encounter/door': { sceneId: 's1', edge: 'v:8:4', state: 'open' },
  'encounter/prop': { id: 'p1', state: 'open' },
  'encounter/draw': { stroke: { id: 'k1', color: '#ff0000', width: 0.1, points: [1, 2, 3.5, -4], by: 'mia' } },
  'encounter/erase': { ids: ['k1'] },
  'encounter/addEffect': {
    effect: {
      id: 'e1',
      name: 'Fireball',
      shape: 'circle',
      x: 1,
      z: 2,
      facing: 0,
      size: 4,
      color: '#ff8800',
      look: 'fire',
      byId: 'mia',
      attachedTo: 't1',
      effect: { difficult: true, hazard: '2d6 fire' },
      until: { kind: 'manual' },
      visibility: 'all',
    },
  },
  'encounter/patchEffect': { id: 'e1', patch: { x: 5, z: 6 } },
  'encounter/removeEffect': { id: 'e1' },
};

describe('what a player’s device may send', () => {
  it('lets honest actions through', () => {
    expect(ok('characters/add', { character, ownerId: 'mia' })).toBe(true);
    expect(ok('characters/sheet', { id: 'c1', patch: { vitals: { hp: 4 }, notes: 'Hurt' } })).toBe(true);
    expect(ok('characters/patch', { id: 'c1', patch: { name: 'Brom the Bold', level: 2 } })).toBe(true);
    const entry = { id: 'e', kind: 'event', byId: 'mia', name: 'Mia', text: 'sits down', visibility: 'all' };
    expect(ok('log/add', { entry })).toBe(true);
    expect(ok('log/add', { entry: { ...entry, visibility: { a: 1 } } })).toBe(false);
    expect(ok('dice/roll', { request: { kind: 'formula', formula: '1d20' } })).toBe(true);
    expect(ok('chat/say', { message: { id: 'm', text: 'Hello' } })).toBe(true);
  });

  it('stops rolls that somebody made up', () => {
    const roll = { total: 20 };
    expect(ok('log/add', { entry: { id: 'e', kind: 'roll', byId: 'mia', roll } })).toBe(false);
    expect(ok('log/add', { entry: { id: 'e', kind: 'event', byId: 'mia', roll } })).toBe(false);
  });

  it('stops characters that would break the screens of the others', () => {
    expect(ok('characters/add', { character: { ...character, sheet: null } })).toBe(false);
    expect(ok('characters/add', { character: { ...character, choices: undefined } })).toBe(false);
    expect(ok('characters/add', { character: { ...character, gameId: 'another' } })).toBe(false);
    expect(ok('characters/add', { character: { id: 'c1' } })).toBe(false);
    expect(ok('characters/sheet', { id: 'c1', patch: { vitals: { hp: 'many' } } })).toBe(false);
    expect(ok('characters/sheet', { id: 'c1', patch: { inventory: [{ id: 'x' }] } })).toBe(false);
    expect(ok('characters/patch', { id: 'c1', patch: { sheet: null } })).toBe(false);
  });

  it('lets players use the board, and refuses every value of the wrong kind', () => {
    for (const [type, payload] of Object.entries(BOARD)) {
      const text = JSON.stringify(payload);
      expect(ok(type, JSON.parse(text)), type).toBe(true);
      // Every number, text and switch in it, one after the other, becomes something else.
      const leaves = [...text.matchAll(/(?<=[:[,])("[^"]*"(?!:)|-?[\d.]+|true|false)/g)];
      expect(leaves.length, type).toBeGreaterThan(0);
      for (const leaf of leaves) {
        for (const wrong of ['{"a":1}', 'null', '[[]]']) {
          const broken = `${text.slice(0, leaf.index)}${wrong}${text.slice(leaf.index + leaf[0].length)}`;
          expect(ok(type, JSON.parse(broken)), broken).toBe(false);
        }
      }
    }
    expect(ok('encounter/damage', { hits: [{ id: 't2', amount: -7 }], from: 't1' })).toBe(false);
    expect(ok('encounter/draw', { stroke: { id: 'k', color: '#fff', width: 1, points: ['a'], by: 'mia' } })).toBe(false);
  });

  it('passes on what people point at, and leaves the camera to the game master', () => {
    const signals: Omit<BoardSignals, 'encounter/look'> = {
      'encounter/ping': { sceneId: 's', x: 1, z: 2, color: '#fff' },
      'encounter/drag': { sceneId: 's', id: 't1', to: { x: 1, z: 2 } },
      'encounter/ruler': { sceneId: 's', points: [{ x: 1, z: 2 }, { x: 3, z: 4 }], color: '#fff' },
    };
    for (const [type, payload] of Object.entries(signals)) {
      expect(mayPassOn(type, payload), type).toBe(true);
      expect(mayPassOn(type, { ...payload, sceneId: 5 }), type).toBe(false);
    }
    expect(mayPassOn('encounter/drag', { sceneId: 's', id: 't1', to: null })).toBe(true);
    expect(mayPassOn('encounter/drag', { sceneId: 's', id: 't1', to: { x: 'a', z: 1 } })).toBe(false);
    expect(mayPassOn('encounter/look', { sceneId: 's', x: 1, z: 2 })).toBe(false);
    expect(mayPassOn('something/new', { a: 1 })).toBe(true);
    expect(mayPassOn('something/new', { a: 'x'.repeat(9_000) })).toBe(false);
    expect(mayPassOn('something/new', null)).toBe(false);
  });

  it('stops pictures from other places on the net', () => {
    const portrait = (value: string) => ok('characters/patch', { id: 'c1', patch: { portrait: value } });
    expect(portrait('a3f09b')).toBe(true);
    expect(portrait('./assets/hero.webp')).toBe(true);
    expect(portrait('data:image/png;base64,AAAA')).toBe(true);
    expect(portrait('https://example.com/who-looks.png')).toBe(false);
    expect(portrait('//example.com/x.png')).toBe(false);
    expect(portrait('/\\example.com/x.png')).toBe(false);
    expect(portrait('data:text/html,x')).toBe(false);
  });

  it('lets a roll give the game master a point, and never take one away', () => {
    const fear = (payload: SessionActions['counters/add'], from = 5) => {
      const action = { id: 'a', actorId: 'mia', at: 1 };
      const before = reduce(state, { ...action, type: 'counters/set', payload: { key: 'fear', value: from } });
      expect(inspect('counters/add', { ...payload }, before).ok).toBe(true);
      const after = reduce(before, { ...action, type: 'counters/add', payload: tidy('counters/add', { ...payload }, before) });
      return (after.slices.counters as { values: Record<string, number> }).values.fear;
    };
    expect(fear({ key: 'fear', delta: 1, max: 12 })).toBe(6);
    expect(fear({ key: 'fear', delta: 1, max: 12 }, 12)).toBe(12);
    expect(fear({ key: 'fear', delta: 1, max: 0 })).toBe(5);
    expect(fear({ key: 'fear', delta: 1, min: 0 })).toBe(6);
    expect(ok('counters/add', { key: 'fear', delta: 1, min: 90 })).toBe(false);
  });

  it('stops values that reach into the app or never end', () => {
    expect(ok('chat/say', JSON.parse('{"message":{"text":"x","__proto__":{"a":1}}}'))).toBe(false);
    let deep: Record<string, unknown> = {};
    for (let i = 0; i < 100; i++) deep = { deep };
    expect(ok('chat/say', { message: deep })).toBe(false);
    expect(ok('room/takeCharacter', { id: 'constructor' })).toBe(false);
    expect(ok('characters/sheet', { id: 'c1', patch: { vitals: { valueOf: 1 } } })).toBe(false);
    expect(ok('chat/say', { message: { id: 'm', text: 'constructor' } })).toBe(true);
  });

  it('cleans names and colours', () => {
    const payload = { id: 'mia', patch: { name: '  Mia\n\u202e  Rose ', color: 'red; x', ready: true } };
    expect(ok('session/updateParticipant', payload)).toBe(true);
    expect(tidy('session/updateParticipant', payload, state)).toEqual({
      id: 'mia',
      patch: { name: 'Mia Rose', color: '#00aa00', ready: true },
    });
    expect(ok('session/updateParticipant', { id: 'mia', patch: { characterIds: 'c1' } })).toBe(false);
  });
});
