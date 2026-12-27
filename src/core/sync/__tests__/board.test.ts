// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { EncounterActions } from '@/features/board/encounter/actions';
import { sceneFromBoard, tokenFromCharacter, tokenFromEntity } from '@/features/board/encounter/place';
import { applyPatch, createBoard } from '@/features/board/model/board';
import { drawRoom, setOpening } from '@/features/board/model/edit';
import { terrainCode } from '@/features/board/model/terrain';
import type { Token } from '@/features/board/model/types';
import type { Entity } from '@/rules/types';
import { seeded } from '../../random';
import { redactSession, type SessionState } from '../../session';
import { sliceOf } from '../../session/engine';
import { SPECTATOR } from '../../session/visibility';
import { character, setUp } from './tableKit';

const GAME = 'dnd5e-2024';

const brute = {
  id: 'test-brute',
  gameId: GAME,
  name: 'Brute',
  category: 'Humanoid',
  summary: '',
  challenge: { label: 'CR', value: 0.5, text: '1/2' },
  size: 'medium',
  squares: 1,
  speedFeet: 30,
  speeds: {},
  vitals: [
    { id: 'hp', label: 'Hit Points', help: '', max: 15, start: 15, style: 'pool', display: 'bar', recover: 'long', color: '#f00' },
  ],
  stats: [{ id: 'ac', label: 'Armor Class', value: '13 (hide)' }],
  actions: [],
  model: { archetype: 'humanoid', colors: { primary: '#556b2f', secondary: '#333', accent: '#a00' }, features: [], heightFeet: 6 },
  tags: [],
  source: 'test',
} as unknown as Entity;

/** Two rooms with a door between them. Mia's hero stands in the left one, a brute and someone in hiding in the right. */
async function dungeon(seed = 1) {
  const table = setUp(seed, ['one'], GAME);
  const { host, clock, arrive } = table;
  const mia = await arrive('Mia');
  const me = mia.backend.getViewer().id;
  const hero = character('Wren', GAME);
  hero.sheet.vitals = { hp: 10 };
  void mia.backend.dispatch({ type: 'characters/add', payload: { character: hero, ownerId: me } });
  await clock.run(300);

  let board = createBoard({ gameId: GAME, width: 16, depth: 8, fill: 'void', now: 1, ambience: { time: 'day' } });
  const floor = terrainCode('flagstone');
  board = applyPatch(board, drawRoom(board, { x: 0, z: 0, width: 8, depth: 8 }, { floor, wall: 'stone' }));
  board = applyPatch(board, drawRoom(board, { x: 8, z: 0, width: 8, depth: 8 }, { floor, wall: 'stone' }));
  board = applyPatch(board, setOpening(board, 'v:8:4', 'door'));
  const scene = sceneFromBoard({ ...board, description: 'The duke is the traitor' }, new Map(), 1);
  const figure: Token = {
    ...tokenFromCharacter(hero, undefined, { x: 6.5, z: 4.5 }, { now: 1 }),
    id: 'hero',
    stats: { vitals: [{ id: 'hp', label: 'Hit Points', max: 12, start: 12, style: 'pool', display: 'bar', color: '#f00' }], speeds: { walk: 30 } },
  };
  const foe: Token = { ...tokenFromEntity(brute, { x: 10.5, z: 4.5 }, { now: 1 }), id: 'foe', notes: 'Carries the key' };
  const spy: Token = { ...tokenFromEntity(brute, { x: 12.5, z: 2.5 }, { now: 1 }), id: 'spy', name: 'Assassin', visibility: 'gm' };
  await host.dispatch({
    type: 'encounter/addScene',
    payload: {
      scene: { ...scene, tokens: { hero: figure, foe, spy }, fog: { ...scene.fog, enabled: true } },
      show: true,
    },
  });
  await clock.run(300);
  return { ...table, mia, me, hero, sceneId: scene.id };
}

const figures = (state: SessionState): Record<string, Token> => {
  const slice = sliceOf(state, 'encounter');
  return slice.activeId ? slice.scenes[slice.activeId].tokens : {};
};

describe('a board that people on other devices play on', () => {
  it('shows a player what their hero sees, and nothing before that', async () => {
    const { host, clock, mia, arrive } = await dungeon();
    // Everything this device was ever told.
    const seen: string[] = [JSON.stringify(mia.backend.getState())];
    mia.backend.subscribe(() => seen.push(JSON.stringify(mia.backend.getState())));
    const secrets = /Assassin|"spy"|traitor|Carries the key/;
    expect(Object.keys(figures(mia.backend.getState()))).toEqual(['hero']);

    // The way through the closed door is no way, and other figures are not hers.
    const act = async <T extends keyof EncounterActions>(type: T, payload: EncounterActions[T]) => {
      const verdict = mia.backend.dispatch({ type, payload });
      await clock.run(400);
      return verdict;
    };
    expect(await act('encounter/move', { id: 'hero', to: { x: 9.5, z: 4.5 } })).toMatchObject({ ok: false });
    expect(await act('encounter/move', { id: 'foe', to: { x: 9.5, z: 4.5 } })).toMatchObject({ ok: false });
    expect(seen.join()).not.toMatch(/Brute|"foe"/);

    expect(await act('encounter/move', { id: 'hero', to: { x: 7.5, z: 4.5 } })).toEqual({ ok: true });
    expect(figures(host.getState()).hero).toMatchObject({ x: 7.5, z: 4.5 });
    expect(figures(mia.backend.getState()).hero).toMatchObject({ x: 7.5, z: 4.5 });

    expect(await act('encounter/door', { edge: 'v:8:4', state: 'open' })).toEqual({ ok: true });
    expect(figures(mia.backend.getState()).foe).toMatchObject({ name: 'Brute', vitals: {}, stats: { vitals: [] } });

    // How badly the brute is hurt is only told in words, and the numbers stay with the game master.
    await act('encounter/attack', { from: 'hero', to: ['foe'], name: 'Bow', style: 'ranged', total: 18 });
    await act('encounter/damage', { hits: [{ id: 'foe', amount: 9 }], from: 'hero' });
    expect(figures(host.getState()).foe.vitals.hp).toBe(6);
    expect(figures(mia.backend.getState()).foe).toMatchObject({ vitals: {}, healthHint: expect.any(String) as string });

    // The brute hits back. That goes to her sheet.
    await host.dispatch({ type: 'encounter/damage', payload: { hits: [{ id: 'hero', amount: 4 }], from: 'foe' } });
    await clock.run(300);
    expect(Object.values(sliceOf(mia.backend.getState(), 'characters'))[0].character.sheet.vitals.hp).toBe(6);
    expect(seen.join()).not.toMatch(secrets);

    // The game master takes the brute's blow back. Her own moves stay.
    host.undo();
    await clock.run(300);
    expect(Object.values(sliceOf(mia.backend.getState(), 'characters'))[0].character.sheet.vitals.hp).toBe(10);
    expect(figures(host.getState()).foe.vitals.hp).toBe(6);
    expect(figures(host.getState()).hero).toMatchObject({ x: 7.5, z: 4.5 });

    const screen = await arrive('TV', { profile: { name: 'TV', color: '#00aa00', as: 'spectator' } });
    expect(JSON.stringify(screen.backend.getState())).not.toMatch(secrets);

    // Now the one in hiding steps forward.
    await host.dispatch({ type: 'encounter/patchToken', payload: { id: 'spy', patch: { visibility: 'all' } } });
    await clock.run(300);
    expect(figures(mia.backend.getState()).spy?.name).toBe('Assassin');
  });

  it('survives everything that a broken or hostile device sends', async () => {
    const { host, clock, mia, me, hero, sceneId, arrive } = await dungeon(7);
    const tom = await arrive('Tom');
    const random = seeded(4242);
    const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const message = { id: 'm1', at: 1, byId: me, name: 'Mia', text: 'Hi', kind: 'say' };
    const effect = { id: 'e1', name: 'Fog', shape: 'circle', x: 3, z: 3, facing: 0, size: 2, color: '#fff', look: 'mist', byId: me };
    const valid: [string, unknown][] = [
      ['encounter/move', { id: 'hero', to: { x: 5.5, z: 5.5 }, mode: 'walk' }],
      ['encounter/face', { id: 'hero', facing: 1 }],
      ['encounter/useTurn', { id: 'hero', patch: { action: true, extra: 30 } }],
      ['encounter/attack', { from: 'hero', to: ['foe'], name: 'Bow', style: 'ranged', total: 12 }],
      ['encounter/damage', { hits: [{ id: 'foe', amount: 1 }], from: 'hero' }],
      ['encounter/heal', { ids: ['hero'], amount: 1 }],
      ['encounter/condition', { id: 'hero', condition: { id: 'prone', name: 'Prone' }, on: true }],
      ['encounter/door', { sceneId, edge: 'v:8:4', state: 'open' }],
      ['encounter/draw', { stroke: { id: 's1', color: '#fff', width: 1, points: [1, 2, 3, 4], by: me } }],
      ['encounter/erase', { ids: ['s1'] }],
      ['encounter/addEffect', { effect }],
      ['encounter/patchEffect', { id: 'e1', patch: { x: 4 } }],
      ['encounter/removeEffect', { id: 'e1' }],
      ['encounter/place', { places: [{ id: 'foe', x: 1, z: 1 }] }],
      ['encounter/patchToken', { id: 'spy', patch: { visibility: 'all' } }],
      ['encounter/fog', { patch: { enabled: false } }],
      ['characters/add', { character: hero, ownerId: me }],
      ['characters/patch', { id: hero.id, patch: { name: 'Wren', level: 2 } }],
      ['characters/sheet', { id: hero.id, patch: { vitals: { hp: 8 }, notes: 'x' } }],
      ['characters/remove', { id: hero.id }],
      ['chat/say', { message }],
      ['chat/say', { message: { ...message, to: [me] } }],
      ['chat/remove', { id: 'm1' }],
      ['counters/add', { key: 'fear', delta: 1, max: 12 }],
      ['dice/roll', { request: { id: 'r1', kind: 'formula', formula: '2d6+1', gameId: GAME } }],
      ['log/add', { entry: { id: 'l1', at: 1, kind: 'event', byId: me, name: 'Mia', text: 'waits', visibility: 'all' } }],
      ['room/hand', { up: true }],
      ['room/takeCharacter', { id: hero.id }],
      ['room/sharePack', { pack: { id: 'p1', name: 'Pack', gameId: GAME, asset: 'a1', byId: me } }],
      ['room/settings', { locked: true }],
      ['session/updateParticipant', { id: me, patch: { name: 'Mia', color: '#00aa00', ready: true } }],
      ['session/removeParticipant', { id: tom.backend.getViewer().id }],
      ['table/pause', { paused: true }],
      ['table/sound', { sound: 'rain' }],
      ['turns/next', {}],
      ['turns/focus', { id: 'x' }],
      ['turns/setOrder', { order: [] }],
      ['gm/extra', { key: 'online.people', value: {} }],
    ];
    const junk = [null, true, -1, 1e308, 0.5, '', 'x', 'hero', 'foe', 'constructor', [], [null], {}, { a: 1 }, 'y'.repeat(5_000)];
    /** The same payload with something in it exchanged, taken out or added. */
    const spoil = (value: unknown): unknown => {
      if (typeof value !== 'object' || value === null || random() < 0.15) return pick(junk);
      const copy = structuredClone(value) as Record<string, unknown>;
      const keys = Object.keys(copy);
      const key = keys.length > 0 ? pick(keys) : 'extra';
      const roll = random();
      if (roll < 0.15) delete copy[key];
      else if (roll < 0.25) copy[pick(['id', 'extra', 'visibility', 'to', 'toString'])] = pick(junk);
      else copy[key] = spoil(copy[key]);
      return copy;
    };
    const { send } = Object.getPrototypeOf(mia.connection) as { send(this: unknown, message: unknown): void };
    const gm = host.getViewer();
    const everyone = [gm, mia.backend.getViewer(), tom.backend.getViewer(), SPECTATOR];
    let done = 0;
    for (let i = 0; i < 2_500; i++) {
      const [type, payload] = pick(valid);
      const before = host.getState();
      send.call(mia.connection, {
        t: random() < 0.97 ? 'do' : pick(['join', 'resync', 'want', 'none', 'nonsense']),
        action: { id: `a${i}`, type, payload: random() < 0.25 ? payload : spoil(payload) },
        asset: pick(junk),
      });
      await clock.run(60, 20);
      const state = host.getState();
      if (state !== before) done++;
      for (const viewer of everyone) expect(() => JSON.stringify(redactSession(state, viewer))).not.toThrow();
      // Nothing that only the game master may change has changed.
      const slice = sliceOf(state, 'encounter');
      expect(slice.activeId).toBe(sceneId);
      expect(figures(state).foe).toMatchObject({ x: 10.5, z: 4.5 });
      expect(figures(state).spy.visibility).toBe('gm');
      expect(slice.scenes[sceneId].fog.enabled).toBe(true);
      expect(sliceOf(state, 'room').locked).toBe(false);
      for (const token of Object.values(figures(state))) {
        expect(Number.isFinite(token.x) && Number.isFinite(token.z) && Number.isFinite(token.facing)).toBe(true);
      }
    }
    expect(done).toBeGreaterThan(200);
    expect(tom.connection.phase.at).toBe('in');
    expect(JSON.stringify(tom.backend.getState())).not.toMatch(/Assassin|traitor|Carries the key/);
    // The table still works for the others.
    void tom.backend.dispatch({ type: 'room/hand', payload: { up: true } });
    await clock.run(1_000);
    expect(sliceOf(host.getState(), 'room').hands).toHaveProperty(tom.backend.getViewer().id);
  }, 60_000);
});
