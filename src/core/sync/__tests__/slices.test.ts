import { describe, expect, it } from 'vitest';
import { applyAction, createSessionState, redactSession, sliceOf } from '../../session';
import type { ActionInput, SessionState } from '../../session/types';
import { completeAction } from '../../session/engine';
import { emptySheet, type Character } from '../../types/character';
import type { ChatMessage } from '../slices/chat';
import type { Handout } from '../slices/room';

const start = (): SessionState =>
  createSessionState({
    gameId: 'freeform',
    name: 'The Sunken Keep',
    gm: { id: 'gm', name: 'Greta', color: '#aa0000' },
    players: [
      { id: 'mia', name: 'Mia', color: '#00aa00' },
      { id: 'tom', name: 'Tom', color: '#0000aa' },
    ],
  });

/** Does it as this person, the way the game master's device would. */
function by(actorId: string, state: SessionState, input: ActionInput, at = 5_000) {
  return applyAction(state, completeAction({ ...input, actorId, at }, actorId));
}
const say = (message: Partial<ChatMessage>): ActionInput => ({
  type: 'chat/say',
  payload: { message: { id: 'm1', at: 1, byId: 'mia', name: 'Mia', text: 'Hello', kind: 'say', ...message } },
});
const read = (state: SessionState, id: string, role: 'gm' | 'player' | 'spectator' = 'player') =>
  sliceOf(redactSession(state, { id, role }), 'chat').messages.map((message) => message.text);

describe('chat', () => {
  it('writes messages down with the time of the game master’s device', () => {
    const { state } = by('mia', start(), say({ at: 99, text: '  Hello there ' }));
    expect(sliceOf(state, 'chat').messages).toEqual([
      { id: 'm1', at: 5_000, byId: 'mia', name: 'Mia', color: '#00aa00', text: 'Hello there', kind: 'say' },
    ]);
  });

  it('shows a whisper only to the two of them and the game master', () => {
    const { state } = by('mia', start(), say({ text: 'I have the key', to: ['tom'] }));
    expect(read(state, 'mia')).toEqual(['I have the key']);
    expect(read(state, 'tom')).toEqual(['I have the key']);
    expect(read(state, 'gm', 'gm')).toEqual(['I have the key']);
    expect(read(state, 'someone')).toEqual([]);
    expect(read(state, 'spectator', 'spectator')).toEqual([]);
  });

  it('never turns a whisper into something that everyone reads', () => {
    for (const to of [['gone'], [], ['mia'], 'tom']) {
      const { state, verdict } = by('mia', start(), say({ to: to as string[] }));
      expect(verdict.ok).toBe(false);
      expect(sliceOf(state, 'chat').messages).toEqual([]);
    }
  });

  it('lets nobody write as someone else, and only the game master narrate', () => {
    expect(by('mia', start(), say({ byId: 'tom' })).verdict.ok).toBe(false);
    expect(by('mia', start(), say({ kind: 'story' })).verdict.ok).toBe(false);
    expect(by('gm', start(), say({ byId: 'gm', kind: 'story' })).verdict.ok).toBe(true);
    expect(by('mia', start(), say({ text: '   ' })).verdict.ok).toBe(false);
  });
});

describe('raised hands', () => {
  const hands = (state: SessionState) => Object.keys(sliceOf(state, 'room').hands);
  const up = { type: 'room/hand', payload: { up: true } };

  it('go up and down', () => {
    let { state } = by('mia', start(), up);
    state = by('tom', state, up).state;
    expect(hands(state)).toEqual(['mia', 'tom']);
    state = by('mia', state, { type: 'room/hand', payload: { up: false } }).state;
    expect(hands(state)).toEqual(['tom']);
  });

  it('belong to their owner, and the game master can lower them', () => {
    const { state } = by('mia', start(), up);
    const lower = { type: 'room/hand', payload: { up: false, id: 'mia' } };
    expect(by('tom', state, lower).verdict.ok).toBe(false);
    expect(hands(by('gm', state, lower).state)).toEqual([]);
  });

  it('go down when their owner gets the spotlight or leaves', () => {
    let { state } = by('mia', start(), up);
    state = by('tom', state, up).state;
    const order = [
      { id: 't-mia', name: 'Brom', playerId: 'mia' },
      { id: 't-tom', name: 'Ilse', playerId: 'tom' },
    ];
    state = by('gm', state, { type: 'turns/setOrder', payload: { order, mode: 'spotlight' } }).state;
    state = by('gm', state, { type: 'turns/focus', payload: { id: 't-mia' } }).state;
    expect(hands(state)).toEqual(['tom']);
    state = by('gm', state, { type: 'session/removeParticipant', payload: { id: 'tom' } }).state;
    expect(hands(state)).toEqual([]);
  });
});

describe('handouts', () => {
  const letter: Handout = { id: 'h1', at: 1, title: 'A letter', text: 'Come alone.', visibility: ['mia'] };
  const seen = (state: SessionState, id: string) =>
    sliceOf(redactSession(state, { id, role: 'player' }), 'room');

  it('reach only those they are meant for, also while they are held up', () => {
    let { state } = by('gm', start(), { type: 'room/putHandout', payload: { handout: letter } });
    state = by('gm', state, { type: 'room/show', payload: { id: 'h1' } }).state;
    expect(seen(state, 'mia').handouts).toEqual({ h1: letter });
    expect(seen(state, 'mia').showing).toEqual({ id: 'h1', turn: 1 });
    expect(seen(state, 'tom').handouts).toEqual({});
    expect(seen(state, 'tom').showing).toBeNull();
  });

  it('can be shown again, put away and removed', () => {
    let { state } = by('gm', start(), { type: 'room/putHandout', payload: { handout: letter } });
    state = by('gm', state, { type: 'room/show', payload: { id: 'h1' } }).state;
    state = by('gm', state, { type: 'room/show', payload: { id: 'h1' } }).state;
    expect(sliceOf(state, 'room').showing).toEqual({ id: 'h1', turn: 2 });
    state = by('gm', state, { type: 'room/removeHandout', payload: { id: 'h1' } }).state;
    expect(sliceOf(state, 'room').showing).toBeNull();
    expect(by('mia', state, { type: 'room/putHandout', payload: { handout: letter } }).verdict.ok).toBe(false);
  });
});

describe('characters that wait for a player', () => {
  const character = (id: string): Character => ({
    v: 1,
    id,
    name: id,
    gameId: 'freeform',
    level: 1,
    choices: {} as Character['choices'],
    sheet: emptySheet(),
    appearance: {} as Character['appearance'],
    color: '#ffffff',
    createdAt: 1,
    updatedAt: 1,
  });
  /** Mia plays on her own device, Tom only has a seat on this one. */
  const table = (owners: Record<string, string | null>) => {
    let state = by('gm', start(), {
      type: 'session/updateParticipant',
      payload: { id: 'mia', patch: { via: 'remote' } },
    }).state;
    for (const [id, ownerId] of Object.entries(owners)) {
      state = by('gm', state, {
        type: 'characters/add',
        payload: { character: character(id), ownerId },
      }).state;
    }
    return state;
  };
  const take = (id: string): ActionInput => ({ type: 'room/takeCharacter', payload: { id } });
  const ownerOf = (state: SessionState, id: string) => sliceOf(state, 'characters')[id]?.ownerId;

  it('can be taken when nobody plays them', () => {
    const { state, verdict } = by('mia', table({ brom: null }), take('brom'));
    expect(verdict.ok).toBe(true);
    expect(ownerOf(state, 'brom')).toBe('mia');
    expect(state.participants.tom).toBeDefined();
  });

  it('can be taken from a seat on the game master’s device, which is gone when nothing is left there', () => {
    let state = table({ brom: 'tom', pip: 'tom' });
    state = by('gm', state, {
      type: 'turns/setOrder',
      payload: {
        order: [
          { id: 'a', name: 'Brom', playerId: 'tom', characterId: 'brom' },
          { id: 'b', name: 'Pip', playerId: 'tom', characterId: 'pip' },
        ],
      },
    }).state;
    state = by('mia', state, take('brom')).state;
    expect(ownerOf(state, 'brom')).toBe('mia');
    expect(state.participants.tom).toBeDefined();
    expect(sliceOf(state, 'turns').order.map((entry) => entry.playerId)).toEqual(['mia', 'tom']);
    state = by('mia', state, take('pip')).state;
    expect(state.participants.tom).toBeUndefined();
    expect(sliceOf(state, 'turns').order.map((entry) => entry.playerId)).toEqual(['mia', 'mia']);
  });

  it('are never taken from someone who is connected, or from the game master', () => {
    let state = table({ brom: 'mia', troll: 'gm' });
    state = by('gm', state, {
      type: 'session/updateParticipant',
      payload: { id: 'tom', patch: { via: 'remote' } },
    }).state;
    expect(by('tom', state, take('brom')).verdict.ok).toBe(false);
    expect(by('tom', state, take('troll')).verdict.ok).toBe(false);
  });

  it('are for the game master to give when the table is set that way', () => {
    const state = by('gm', table({ brom: null }), {
      type: 'room/settings',
      payload: { freeCharacters: false },
    }).state;
    expect(by('mia', state, take('brom')).verdict.ok).toBe(false);
  });
});
