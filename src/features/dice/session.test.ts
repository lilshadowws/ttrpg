import { afterEach, describe, expect, it } from 'vitest';
import { requestRoll, registerDice } from '@/core/dice';
import { createSessionState, getSession, LocalBackend, setBackend } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { diceApi } from './api';
import { setRulesFor } from './engine/resolve';

const table = () => {
  const state = createSessionState({
    gameId: 'none',
    name: 'Test',
    gm: { name: 'Ana', color: '#fff' },
    players: [{ name: 'Bo', color: '#0af' }],
  });
  const ids = Object.values(state.participants);
  const backend = new LocalBackend(state, { persist: false });
  setRulesFor('none', null);
  setBackend(backend);
  registerDice(async () => diceApi);
  return {
    backend,
    gm: ids.find((p) => p.role === 'gm')!,
    bo: ids.find((p) => p.role === 'player')!,
  };
};

afterEach(() => setBackend(null));

describe('dice at a shared table', () => {
  it('writes a roll to the log and returns that same roll', async () => {
    const { backend, bo } = table();
    backend.setViewer(bo.id);
    const result = await requestRoll({
      gameId: 'none',
      kind: 'formula',
      formula: '2d6+1',
      label: 'Push',
      actorName: 'Rook',
    });
    const [entry] = sliceOf(getSession()!, 'log');
    expect(entry).toMatchObject({ kind: 'roll', byId: bo.id, name: 'Rook', visibility: 'all' });
    expect(entry.roll).toEqual(result);
  });

  it('rolls the same request only once', async () => {
    const { backend } = table();
    const request = { id: 'same', gameId: 'none', kind: 'formula', formula: '1d1000' };
    const first = await requestRoll(request);
    await backend.dispatch({ type: 'dice/roll', payload: { request } });
    expect(sliceOf(backend.getState(), 'log')).toHaveLength(1);
    expect((await requestRoll(request)).total).toBe(first.total);
  });

  it('keeps the rolls of the game master hidden from players', async () => {
    const { backend, bo } = table();
    await requestRoll({ gameId: 'none', kind: 'formula', formula: '1d20', visibility: 'gm' });
    expect(sliceOf(backend.getState(), 'log')).toHaveLength(1);
    backend.setViewer(bo.id);
    expect(sliceOf(getSession()!, 'log')).toHaveLength(0);
  });

  it('refuses to roll for someone else, and explains a broken formula', async () => {
    const { backend, gm, bo } = table();
    backend.setViewer(bo.id);
    await expect(
      requestRoll({ gameId: 'none', kind: 'formula', formula: '1d6', playerId: gm.id }),
    ).rejects.toThrow('for yourself');
    await expect(requestRoll({ gameId: 'none', kind: 'formula', formula: '2d' })).rejects.toThrow(
      'sides',
    );
  });
});
