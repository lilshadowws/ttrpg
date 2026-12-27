import { describe, expect, it } from 'vitest';
import { createSessionState } from '../../session';
import { emptySheet } from '../../types/character';
import { inspect, tidy } from '../guard';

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

describe('what a player’s device may send', () => {
  it('lets honest actions through', () => {
    expect(ok('characters/add', { character, ownerId: 'mia' })).toBe(true);
    expect(ok('characters/sheet', { id: 'c1', patch: { vitals: { hp: 4 }, notes: 'Hurt' } })).toBe(true);
    expect(ok('characters/patch', { id: 'c1', patch: { name: 'Brom the Bold', level: 2 } })).toBe(true);
    expect(ok('log/add', { entry: { id: 'e', kind: 'event', byId: 'mia', text: 'sits down' } })).toBe(true);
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

  it('stops values that reach into the app or never end', () => {
    expect(ok('chat/say', JSON.parse('{"message":{"text":"x","__proto__":{"a":1}}}'))).toBe(false);
    let deep: Record<string, unknown> = {};
    for (let i = 0; i < 100; i++) deep = { deep };
    expect(ok('chat/say', { message: deep })).toBe(false);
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
