import { beforeEach, describe, expect, it } from 'vitest';
import '@/app/setup';
import { createSessionState, dispatch, getSession, LocalBackend, setBackend, setViewer, type Viewer } from '@/core/session';
import { redactSession, sliceOf } from '@/core/session/engine';
import { closePage, journalText, namesIn, pageOf, pagesOf, readersOf, snippet, startPage, writePage } from '../journal';
import { GM_PAGE } from '../journalSlice';

let backend: LocalBackend;
const person = (role: 'gm' | 'player', name?: string) => Object.values(getSession()!.participants).find((one) => one.role === role && (!name || one.name === name))!;
const as = (name: string): Viewer => {
  const { id, role } = Object.values(getSession()!.participants).find((one) => one.name === name)!;
  return { id, role };
};

beforeEach(() => {
  backend = new LocalBackend(
    createSessionState({ gameId: 'twilight-sword', name: 'Test', gm: { name: 'Sam', color: '#888888' }, players: [{ name: 'Anna', color: '#e0574f' }, { name: 'Bo', color: '#3f8fd6' }] }),
    { persist: false },
  );
  setBackend(backend);
  return () => {
    closePage();
    setBackend(null);
  };
});

const pages = () => Object.values(sliceOf(getSession()!, 'journal'));

describe('notes', () => {
  it('gives the game master a page of their own before anything is written', () => {
    expect(pagesOf(getSession()!, as('Sam')).map((page) => page.id)).toEqual([GM_PAGE]);
    expect(pagesOf(getSession()!, as('Anna'))).toEqual([]);
    writePage(GM_PAGE, { text: 'The baker lies' });
    expect(pageOf(getSession()!, GM_PAGE)).toMatchObject({ text: 'The baker lies', visibility: 'gm' });
  });

  it('keeps private pages from the other players until they are shared', () => {
    startPage('The baker');
    const id = pages()[0]!.id;
    writePage(id, { text: 'He lies' });
    expect(JSON.stringify(redactSession(getSession()!, as('Anna')))).not.toContain('He lies');
    writePage(id, { visibility: [person('player', 'Anna').id] });
    expect(JSON.stringify(redactSession(getSession()!, as('Anna')))).toContain('He lies');
    expect(JSON.stringify(redactSession(getSession()!, as('Bo')))).not.toContain('He lies');
    expect(readersOf(pages()[0]!, as('Sam'), getSession()!)).toBe('You and Anna');
    writePage(id, { visibility: 'all' });
    expect(JSON.stringify(redactSession(getSession()!, as('Bo')))).toContain('He lies');
  });

  it('lets players write on their own and on open pages only', async () => {
    startPage('Rules of the house');
    const id = pages()[0]!.id;
    writePage(id, { text: 'No sword at dinner', visibility: 'all' });
    setViewer(person('player', 'Anna').id);
    const change = () => dispatch({ type: 'journal/save', payload: { page: { ...pageOf(getSession()!, id)!, text: 'Swords welcome' } } });
    expect(await change()).toMatchObject({ ok: false });
    setViewer(person('gm').id);
    writePage(id, { open: true });
    setViewer(person('player', 'Anna').id);
    expect(await change()).toEqual({ ok: true });
    // The words may change, who reads them may not.
    expect(await dispatch({ type: 'journal/save', payload: { page: { ...pageOf(getSession()!, id)!, visibility: [person('player', 'Anna').id] } } })).toMatchObject({ ok: false });
    expect(await dispatch({ type: 'journal/remove', payload: { id } })).toMatchObject({ ok: false });
    expect(await dispatch({ type: 'journal/save', payload: { page: { id: GM_PAGE, name: 'x', text: 'x', byId: person('player', 'Anna').id, visibility: 'all', updatedAt: 1 } } })).toMatchObject({ ok: false });
  });

  it('survives undo, which only takes back the game', async () => {
    await dispatch({ type: 'session/rename', payload: { name: 'Another name' } });
    startPage('A clue');
    writePage(pages()[0]!.id, { text: 'Under the third stone' });
    expect(backend.undo()).toBe(true);
    expect(getSession()!.name).toBe('Test');
    expect(pages()[0]).toMatchObject({ name: 'A clue', text: 'Under the third stone' });
    expect(backend.canUndo()).toBe(false);
  });

  it('finds links and first words', () => {
    expect(namesIn('Ask [[Old Berta]] about [[The mill|her mill]].')).toEqual(['old berta', 'the mill']);
    expect(snippet('\n# Ask [[Old Berta]] about [[The mill|her mill]]\nmore')).toBe('Ask Old Berta about her mill');
    startPage('The mill');
    writePage(pages()[0]!.id, { text: 'Burnt down' });
    expect(journalText(getSession()!, as('Sam'))).toBe('# Test\n\n## The mill\n\nBurnt down\n');
  });
});

describe('the turn order', () => {
  it('follows a hero who changes hands or leaves', async () => {
    const [anna, bo] = [person('player', 'Anna').id, person('player', 'Bo').id];
    const character = { v: 1 as const, id: 'mira', name: 'Mira', gameId: 'twilight-sword', createdAt: 1, updatedAt: 1, level: 1, choices: {} as never, sheet: { vitals: {}, uses: {}, conditions: [], inventory: [], coins: {}, ready: {}, notes: '', extra: {} }, appearance: { builder: 'humanoid', params: {} }, color: '#e0574f' };
    await dispatch({ type: 'characters/add', payload: { character: character as never, ownerId: anna } });
    await dispatch({ type: 'turns/setOrder', payload: { mode: 'initiative', order: [{ id: 'a', name: 'Mira', playerId: anna, characterId: 'mira', initiative: 12 }, { id: 'b', name: 'Goblin', playerId: null, initiative: 3 }] } });
    await dispatch({ type: 'characters/assign', payload: { id: 'mira', ownerId: bo } });
    expect(sliceOf(getSession()!, 'turns').order[0]).toMatchObject({ playerId: bo });
    await dispatch({ type: 'characters/remove', payload: { id: 'mira' } });
    expect(sliceOf(getSession()!, 'turns')).toMatchObject({ activeId: 'b', order: [{ id: 'b' }] });
  });
});
