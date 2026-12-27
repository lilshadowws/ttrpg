// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createSessionState, reduce, completeAction, type SessionState } from '@/core/session';
import { collection } from '@/core/storage';
import { ClientBackend } from '@/core/sync/client';
import { emptySheet, type Character } from '@/core/types/character';
import { keepHomeCopies } from './homeCopies';

const library = collection<Character>('characters');

function character(id: string, updatedAt: number, level = 1): Character {
  return {
    v: 1,
    id,
    name: `Name of ${id}`,
    gameId: 'freeform',
    level,
    choices: {} as Character['choices'],
    sheet: emptySheet(),
    appearance: {} as Character['appearance'],
    color: '#aa5500',
    createdAt: 1,
    updatedAt,
  };
}

function sitDown(atTable: Character[], synced: Record<string, number> = {}) {
  let state: SessionState = createSessionState({
    gameId: 'freeform',
    name: 'Table',
    gm: { id: 'gm', name: 'Greta', color: '#000000' },
    players: [{ id: 'mia', name: 'Mia', color: '#111111' }],
  });
  const change = (type: string, payload: unknown, at = 1) => {
    state = reduce(state, completeAction({ type, payload, at }, 'gm'));
  };
  for (const one of atTable) change('characters/add', { character: one, ownerId: 'mia' }, one.updatedAt);
  const backend = new ClientBackend(state, { id: 'mia', role: 'player' }, {
    sendAction: () => {},
    sendEvent: () => {},
    leave: () => {},
  });
  const memory = { ...synced };
  const changed: string[][] = [];
  const copies = keepHomeCopies(
    backend,
    {
      read: () => memory,
      write: (next) => Object.assign(memory, next),
    },
    (characters) => changed.push(characters.map((one) => one.id)),
  );
  return {
    copies,
    memory,
    changed,
    backend,
    /** Something happens at the table, and this device hears about it. */
    happens(type: string, payload: unknown, at: number) {
      change(type, payload, at);
      backend.restart(state, { id: 'mia', role: 'player' }, []);
    },
  };
}

beforeEach(async () => {
  for (const one of await library.list()) await library.remove(one.id);
});

describe('a character at someone else’s table', () => {
  it('comes home with everything that happened to it', async () => {
    await library.put(character('brom', 5));
    const { copies, happens, memory, changed } = sitDown([character('brom', 5)]);
    await copies.flush();
    expect(memory).toEqual({ brom: 5 });
    happens('characters/sheet', { id: 'brom', patch: { vitals: { hp: 3 } } }, 9);
    await copies.flush();
    expect(await library.get('brom')).toMatchObject({ updatedAt: 9, sheet: { vitals: { hp: 3 } } });
    expect(memory).toEqual({ brom: 9 });
    expect(changed.every((ids) => ids.length === 0)).toBe(true);
    copies.stop();
  });

  it('asks which version counts when it was changed at home', async () => {
    await library.put(character('brom', 20, 2));
    const { copies, changed, memory } = sitDown([character('brom', 9)], { brom: 9 });
    await copies.flush();
    expect(changed.at(-1)).toEqual(['brom']);
    expect(await library.get('brom')).toMatchObject({ level: 2 });
    await copies.keepTable('brom');
    expect(await library.get('brom')).toMatchObject({ level: 1, updatedAt: 9 });
    expect(memory).toEqual({ brom: 9 });
    expect(changed.at(-1)).toEqual([]);
    copies.stop();
  });

  it('is copied once when the game master prepared it, and stays away when it is deleted', async () => {
    const { copies, happens, memory } = sitDown([character('pip', 7)]);
    await copies.flush();
    expect(await library.get('pip')).toMatchObject({ name: 'Name of pip' });
    expect(memory).toEqual({ pip: 7 });
    await library.remove('pip');
    happens('characters/sheet', { id: 'pip', patch: { vitals: { hp: 1 } } }, 9);
    await copies.flush();
    expect(await library.get('pip')).toBeUndefined();
    copies.stop();
  });

  it('leaves the characters of others alone', async () => {
    const { copies, happens } = sitDown([]);
    happens('characters/add', { character: character('tom', 3), ownerId: 'gm' }, 3);
    await copies.flush();
    expect(await library.list()).toEqual([]);
    copies.stop();
  });

  it('saves on its own a moment later', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      await library.put(character('brom', 5));
      const { copies, happens } = sitDown([character('brom', 5)], { brom: 5 });
      happens('characters/patch', { id: 'brom', patch: { level: 3 } }, 8);
      vi.advanceTimersByTime(2_000);
      vi.useRealTimers();
      await vi.waitFor(async () => expect(await library.get('brom')).toMatchObject({ level: 3 }));
      copies.stop();
    } finally {
      vi.useRealTimers();
    }
  });
});
