// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { newId } from '../../ids';
import { seeded } from '../../random';
import {
  createSessionState,
  redactSession,
  type ActionInput,
  type Participant,
  type SessionEvent,
  type SessionState,
} from '../../session';
import { emptySheet, type Character } from '../../types/character';
import { GuestConnection, type ClientBackend, type GuestOptions } from '../client';
import { tooClose } from '../colors';
import { HostBackend } from '../host';
import { randomBytes } from '../net/bytes';
import { createKeyPair, fingerprint, type KeyPair } from '../net/crypto';
import { Exchange } from '../net/exchange';
import { FakeClock } from '../net/__tests__/fakeClock';
import type { FileStore } from '../transfer';
import { Hub, type MemoryBus } from './memoryBus';

const cleanUps: (() => void)[] = [];
afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
});

function character(name: string): Character {
  return {
    v: 1,
    id: newId(),
    name,
    gameId: 'freeform',
    level: 1,
    choices: {} as Character['choices'],
    sheet: emptySheet(),
    appearance: {} as Character['appearance'],
    color: '#ffffff',
    createdAt: 1,
    updatedAt: 1,
  };
}

/** Files in memory, with ids that the transfer accepts without a hash check. */
function fileStore(): FileStore & { all: Map<string, Blob> } {
  const all = new Map<string, Blob>();
  return {
    all,
    get: async (id) => all.get(id),
    put: async (blob) => {
      const id = `f${newId(20).replace(/[^0-9a-f]/g, '0')}`;
      all.set(id, blob);
      return id;
    },
  };
}

function setUp(seed = 1, relays = ['one']) {
  const clock = new FakeClock();
  const hub = new Hub(clock, seeded(seed));
  const keys = { topic: 'room', secret: randomBytes(32) };
  const identity = createKeyPair();
  const state = createSessionState({
    gameId: 'freeform',
    name: 'The Sunken Keep',
    gm: { name: 'Greta', color: '#aa0000' },
  });
  const files = fileStore();
  const openHost = (from: SessionState) => {
    const buses = relays.map((name) => hub.bus(name));
    const host = new HostBackend(from, {
      persist: false,
      exchange: new Exchange(buses, clock),
      keys,
      identity,
      clock,
      iceServers: null,
      files,
    });
    cleanUps.push(() => host.close());
    return { host, buses };
  };
  const { host, buses: hostBuses } = openHost(state);

  const join = (name: string, extra: Partial<GuestOptions> & { key?: KeyPair } = {}) => {
    const buses = relays.map((relay) => hub.bus(relay));
    const guestFiles = fileStore();
    const guest = {
      name,
      buses,
      files: guestFiles,
      key: extra.key ?? createKeyPair(),
      backend: undefined as unknown as ClientBackend,
      connection: undefined as unknown as GuestConnection,
    };
    guest.connection = new GuestConnection({
      exchange: new Exchange(buses, clock),
      keys,
      identity: guest.key,
      profile: { name, color: '#00aa00', as: 'player' },
      iceServers: null,
      files: guestFiles,
      clock,
      onEnter: (backend) => (guest.backend = backend),
      ...extra,
    });
    cleanUps.push(() => guest.connection.leave());
    return guest;
  };
  const arrive = async (...args: Parameters<typeof join>) => {
    const guest = join(...args);
    await clock.until(() => guest.connection.phase.at === 'in');
    return guest;
  };
  return { clock, hub, keys, identity, files, host, hostBuses, openHost, join, arrive };
}

const people = (state: SessionState): Participant[] => Object.values(state.participants);
const person = (state: SessionState, name: string) =>
  people(state).find((one) => one.name === name)!;
const say = (byId: string, text: string, to?: string[]): ActionInput => ({
  type: 'chat/say',
  payload: {
    message: { id: newId(), at: 1, byId, name: 'x', text, kind: 'say', ...(to && { to }) },
  },
});
const texts = (state: SessionState) =>
  (state.slices.chat as { messages: { text: string }[] }).messages.map((message) => message.text);

describe('an online table', () => {
  it('lets a player in and shows both sides the same people', async () => {
    const { host, arrive } = setUp();
    const mia = await arrive('Mia');
    expect(people(host.getState()).map((one) => one.name)).toEqual(['Greta', 'Mia']);
    expect(person(host.getState(), 'Mia')).toMatchObject({
      role: 'player',
      via: 'remote',
      online: true,
    });
    expect(mia.backend.getState().participants).toEqual(host.getState().participants);
    expect(mia.backend.getViewer()).toEqual({
      id: person(host.getState(), 'Mia').id,
      role: 'player',
    });
    expect(host.getGuests()).toMatchObject([{ name: 'Mia', stage: 'in', as: 'player' }]);
  });

  it('carries actions from a player to everyone, and shows them to the player at once', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const tom = await arrive('Tom');
    const me = mia.backend.getViewer().id;
    const hero = character('Brakka');
    const answer = mia.backend.dispatch({
      type: 'characters/add',
      payload: { character: hero, ownerId: me },
    });
    expect(mia.backend.getState().slices.characters).toHaveProperty(hero.id);
    expect(host.getState().slices.characters).toEqual({});
    await clock.until(
      () => Object.keys(tom.backend.getState().slices.characters as object).length === 1,
    );
    expect(await answer).toEqual({ ok: true });
    void tom.backend.dispatch({
      type: 'characters/sheet',
      payload: { id: hero.id, patch: { vitals: { hp: 1 } } },
    });
    void mia.backend.dispatch({
      type: 'characters/sheet',
      payload: { id: hero.id, patch: { vitals: { hp: 7 } } },
    });
    await clock.run(500);
    for (const state of [host.getState(), mia.backend.getState(), tom.backend.getState()]) {
      const all = state.slices.characters as Record<string, { character: Character }>;
      expect(all[hero.id].character.sheet.vitals).toEqual({ hp: 7 });
    }
  });

  it('takes back what the host refuses, and says why', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    // The player's copy still thinks it is allowed while the host has already changed its mind.
    const hero = character('Brakka');
    const me = mia.backend.getViewer().id;
    void mia.backend.dispatch({
      type: 'characters/add',
      payload: { character: hero, ownerId: me },
    });
    await clock.run(300);
    void host.dispatch({ type: 'characters/assign', payload: { id: hero.id, ownerId: null } });
    const answer = mia.backend.dispatch({
      type: 'characters/patch',
      payload: { id: hero.id, patch: { name: 'Changed' } },
    });
    const nameOf = (state: SessionState) =>
      (state.slices.characters as Record<string, { character: Character }>)[hero.id].character.name;
    expect(nameOf(mia.backend.getState())).toBe('Changed');
    await clock.run(500);
    expect(await answer).toMatchObject({
      ok: false,
      reason: expect.stringContaining('someone else'),
    });
    expect(nameOf(mia.backend.getState())).toBe('Brakka');
    expect(nameOf(host.getState())).toBe('Brakka');
  });

  it('never lets a player act as someone else or as the game master', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const gm = people(host.getState()).find((one) => one.role === 'gm')!;
    const link = mia.connection as unknown as { send(message: unknown): void };
    link.send({
      t: 'do',
      action: { id: 'a1', type: 'session/rename', payload: { name: 'Hacked' }, actorId: gm.id },
    });
    link.send({ t: 'do', action: { id: 'a2', ...say(gm.id, 'I am the GM') } });
    link.send({ t: 'do', action: { id: 'a3', type: 'gm/extra', payload: { key: 'notes', value: 'x' } } });
    link.send({ t: 'do', action: { id: 'a4', type: 'constructor/x', payload: {} } });
    link.send({ t: 'do', action: 'nonsense' });
    link.send(null);
    await clock.run(500);
    expect(host.getState().name).toBe('The Sunken Keep');
    expect(texts(host.getState())).toEqual([]);
    expect(host.getGuests()).toHaveLength(1);
  });

  it('keeps secrets on the game master’s device', async () => {
    const { clock, host, arrive } = setUp();
    const heard: string[] = [];
    const listen = (guest: { connection: GuestConnection }) => {
      const inner = guest.connection as unknown as { hear(value: unknown): void };
      const original = inner.hear.bind(guest.connection);
      inner.hear = (value) => {
        heard.push(JSON.stringify(value));
        original(value);
      };
    };
    void host.dispatch({ type: 'gm/extra', payload: { key: 'notes', value: 'SECRET dragon under the keep' } });
    const mia = await arrive('Mia');
    listen(mia);
    const tom = await arrive('Tom');
    const [miaId, tomId] = [mia.backend.getViewer().id, tom.backend.getViewer().id];
    await clock.run(500);
    heard.length = 0;
    void host.dispatch({ type: 'gm/extra', payload: { key: 'notes', value: 'SECRET: it wakes at dawn' } });
    void host.dispatch({
      type: 'turns/setOrder',
      payload: {
        order: [{ id: 'g', name: 'SECRET goblin', playerId: null, visibility: 'gm' }],
        mode: 'initiative',
      },
    });
    void host.dispatch({
      type: 'counters/putClock',
      payload: {
        clock: {
          id: 'c',
          name: 'SECRET doom',
          segments: 6,
          filled: 1,
          direction: 'up',
          visibility: 'gm',
        },
      },
    });
    void tom.backend.dispatch(say(tomId, 'SECRET whisper', [host.getViewer().id]));
    await clock.run(1_000);
    expect(heard.join('\n')).not.toContain('SECRET');
    expect(JSON.stringify(mia.backend.getState())).not.toContain('SECRET');
    void tom.backend.dispatch(say(tomId, 'for Mia only', [miaId]));
    await clock.run(500);
    expect(texts(mia.backend.getState())).toEqual(['for Mia only']);
    expect(texts(host.getState())).toEqual(['SECRET whisper', 'for Mia only']);
    // A change that a player can't see is not even announced.
    heard.length = 0;
    void host.dispatch({ type: 'gm/extra', payload: { key: 'notes', value: 'SECRET again' } });
    await clock.run(500);
    expect(heard).toEqual([]);
  });

  it('brings a player back after a lost connection, with everything done in between', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    mia.buses[0].plug(false);
    void mia.backend.dispatch(say(me, 'one'));
    void mia.backend.dispatch(say(me, 'two'));
    await clock.run(20_000);
    expect(mia.connection.phase).toMatchObject({ at: 'lost' });
    expect(texts(mia.backend.getState())).toEqual(['one', 'two']);
    expect(person(host.getState(), 'Mia').online).toBe(false);
    void host.dispatch(say(host.getViewer().id, 'meanwhile'));
    mia.buses[0].plug(true);
    await clock.until(() => mia.connection.phase.at === 'in');
    await clock.run(1_000);
    expect(texts(host.getState())).toEqual(['meanwhile', 'one', 'two']);
    expect(texts(mia.backend.getState())).toEqual(['meanwhile', 'one', 'two']);
    expect(mia.backend.getViewer().id).toBe(me);
    expect(person(host.getState(), 'Mia').online).toBe(true);
  });

  it('applies an action once even when its confirmation got lost', async () => {
    const { clock, host, hostBuses, arrive } = setUp();
    const mia = await arrive('Mia');
    // The action still arrives, but nothing comes back.
    hostBuses[0].deaf = false;
    void mia.backend.dispatch({
      type: 'chat/say',
      payload: say(mia.backend.getViewer().id, 'hi').payload,
    } as ActionInput);
    clock.advance(40);
    mia.buses[0].deaf = true;
    await clock.run(20_000);
    expect(texts(host.getState())).toEqual(['hi']);
    mia.buses[0].deaf = false;
    await clock.until(() => mia.connection.phase.at === 'in');
    await clock.run(2_000);
    expect(texts(host.getState())).toEqual(['hi']);
    expect(texts(mia.backend.getState())).toEqual(['hi']);
  });

  it('continues after the game master reloads the page', async () => {
    const { clock, host, hostBuses, openHost, arrive } = setUp();
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    void mia.backend.dispatch(say(me, 'before'));
    await clock.run(300);
    const saved = JSON.parse(JSON.stringify(host.getState())) as SessionState;
    host.sayGoodbye('away');
    hostBuses[0].stop();
    await clock.run(1_000);
    expect(mia.connection.phase).toMatchObject({ at: 'lost', reason: 'host' });
    void mia.backend.dispatch(say(me, 'while away'));
    const { host: again } = openHost(saved);
    expect(person(again.getState(), 'Mia').online).toBe(false);
    const start = clock.now();
    await clock.until(() => mia.connection.phase.at === 'in');
    expect(clock.now() - start).toBeLessThan(1_500);
    await clock.run(500);
    expect(mia.backend.getViewer().id).toBe(me);
    expect(people(again.getState())).toHaveLength(2);
    expect(texts(again.getState())).toEqual(['before', 'while away']);
  });

  it('notices quickly when the game master’s page crashed without a goodbye', async () => {
    const { clock, host, hostBuses, openHost, arrive } = setUp();
    const mia = await arrive('Mia');
    const saved = JSON.parse(JSON.stringify(host.getState())) as SessionState;
    hostBuses[0].stop();
    await clock.run(3_000);
    openHost(saved);
    const start = clock.now();
    await clock.run(2_000);
    await clock.until(() => mia.connection.phase.at === 'in' && !mia.connection.status?.quiet);
    expect(clock.now() - start).toBeLessThan(9_000);
  });

  it('moves to another relay when one dies in the middle of play', async () => {
    const { clock, host, hostBuses, arrive } = setUp(3, ['one', 'two', 'three']);
    const mia = await arrive('Mia');
    await clock.run(3_000);
    const used = mia.connection.status!.label;
    for (const bus of [...hostBuses, ...mia.buses]) if (bus.label === used) bus.deaf = true;
    const me = mia.backend.getViewer().id;
    void mia.backend.dispatch(say(me, 'still here'));
    await clock.until(() => texts(host.getState()).length === 1, 15_000);
    await clock.until(() => mia.connection.status!.label !== used, 15_000);
    expect(mia.connection.phase.at).toBe('in');
  });

  it('asks the game master first when the table is set that way', async () => {
    const { clock, host, join } = setUp();
    void host.dispatch({ type: 'room/settings', payload: { askFirst: true } });
    const mia = join('Mia');
    const eve = join('Eve');
    await clock.until(() => host.getGuests().length === 2);
    await clock.run(200);
    expect(mia.connection.phase).toEqual({
      at: 'waiting',
      table: { name: 'The Sunken Keep', gameId: 'freeform', host: 'Greta' },
    });
    expect(people(host.getState())).toHaveLength(1);
    host.admit(fingerprint(mia.key.public));
    host.decline(fingerprint(eve.key.public));
    await clock.run(500);
    expect(mia.connection.phase.at).toBe('in');
    expect(eve.connection.phase).toEqual({ at: 'ended', why: 'declined' });
    expect(people(host.getState()).map((one) => one.name)).toEqual(['Greta', 'Mia']);
  });

  it('keeps strangers out of a locked table, but not the players who belong there', async () => {
    const { clock, host, join, arrive } = setUp();
    const mia = await arrive('Mia');
    void host.dispatch({ type: 'room/settings', payload: { locked: true } });
    mia.connection.leave();
    await clock.run(500);
    expect(person(host.getState(), 'Mia').online).toBe(false);
    const eve = join('Eve');
    await clock.until(() => eve.connection.phase.at === 'ended');
    expect(eve.connection.phase).toEqual({ at: 'ended', why: 'locked' });
    const back = await arrive('Mia', { key: mia.key });
    expect(back.backend.getViewer().id).toBe(mia.backend.getViewer().id);
  });

  it('removes a player for good, and leaves their character at the table', async () => {
    const { clock, host, join, arrive } = setUp();
    const mia = await arrive('Mia');
    const hero = character('Brakka');
    const me = mia.backend.getViewer().id;
    void mia.backend.dispatch({
      type: 'characters/add',
      payload: { character: hero, ownerId: me },
    });
    await clock.run(300);
    host.removePlayer(me);
    await clock.run(500);
    expect(mia.connection.phase).toEqual({ at: 'ended', why: 'removed' });
    expect(people(host.getState())).toHaveLength(1);
    expect(host.getState().slices.characters).toMatchObject({ [hero.id]: { ownerId: null } });
    const again = join('Mia', { key: mia.key });
    await clock.until(() => again.connection.phase.at === 'ended');
    expect(again.connection.phase).toEqual({ at: 'ended', why: 'removed' });
    host.forgiveAll();
    await arrive('Mia', { key: mia.key });
  });

  it('also sends somebody home who is taken off the list, but lets them join again', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const tom = await arrive('Tom');
    const me = mia.backend.getViewer().id;
    const remove = { type: 'session/removeParticipant', payload: { id: me } } as const;
    void host.dispatch(remove);
    await clock.run(500);
    expect(mia.connection.phase).toEqual({ at: 'ended', why: 'removed' });
    expect(host.getGuests().map((guest) => guest.name)).toEqual(['Tom']);
    expect(tom.connection.phase.at).toBe('in');
    expect(host.removedCount).toBe(0);
    // Taken back, the seat is theirs again.
    host.undo();
    const again = await arrive('Mia', { key: mia.key });
    expect(again.backend.getViewer().id).toBe(me);
    void host.dispatch(remove);
    await clock.run(500);
    const later = await arrive('Mia', { key: mia.key });
    expect(later.backend.getViewer().id).not.toBe(me);
    expect(people(host.getState()).map((one) => one.name)).toEqual(['Greta', 'Tom', 'Mia']);
  });

  it('gives a player the seat that was prepared for them', async () => {
    const { host, arrive } = setUp();
    void host.dispatch({
      type: 'session/addParticipant',
      payload: {
        participant: {
          id: 'seat-mia',
          name: 'mia',
          role: 'player',
          color: '#123456',
          characterIds: ['c1'],
          via: 'seat',
          online: true,
          ready: false,
          joinedAt: 5,
        },
      },
    });
    const mia = await arrive('Mia');
    expect(mia.backend.getViewer().id).toBe('seat-mia');
    expect(host.getState().participants['seat-mia']).toMatchObject({
      via: 'remote',
      characterIds: ['c1'],
    });
    const other = await arrive('Mia');
    expect(other.backend.getViewer().id).not.toBe('seat-mia');
  });

  it('fills the seats that nobody was named for, in their order, and leaves the others alone', async () => {
    const { host, arrive } = setUp();
    const seat = (id: string, name: string, joinedAt: number) => ({
      type: 'session/addParticipant',
      payload: {
        participant: {
          id,
          name,
          role: 'player' as const,
          color: '#e0574f',
          characterIds: [],
          via: 'seat' as const,
          online: true,
          ready: false,
          joinedAt,
        },
      },
    });
    const hero = character('Brakka');
    void host.dispatch(seat('one', 'Player 1', 1));
    void host.dispatch(seat('two', 'Player 2', 2));
    void host.dispatch(seat('three', 'Player 3', 3));
    void host.dispatch(seat('dora', 'Dora', 4));
    void host.dispatch({ type: 'characters/add', payload: { character: hero, ownerId: 'one' } });
    // The device was handed to whoever sits in the second seat.
    host.setViewer('two');
    const mia = await arrive('Mia');
    expect(mia.backend.getViewer().id).toBe('three');
    const tom = await arrive('Tom');
    expect(['one', 'two', 'three', 'dora']).not.toContain(tom.backend.getViewer().id);
    expect(people(host.getState()).map((one) => one.name)).toEqual([
      'Greta',
      'Player 1',
      'Player 2',
      'Mia',
      'Dora',
      'Tom',
    ]);
  });

  it('keeps the name and colour that somebody has at the table when they come back', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    void mia.backend.dispatch({
      type: 'session/updateParticipant',
      payload: { id: me, patch: { name: 'Mia the Bold' } },
    });
    await clock.run(300);
    expect(host.getGuests()[0].name).toBe('Mia the Bold');
    void host.dispatch({
      type: 'session/updateParticipant',
      payload: { id: me, patch: { color: '#123456' } },
    });
    await arrive('Mia', { key: mia.key });
    expect(host.getState().participants[me]).toMatchObject({ name: 'Mia the Bold', color: '#123456' });
    expect(host.getGuests()).toMatchObject([{ name: 'Mia the Bold', color: '#123456' }]);
  });

  it('gives everyone a colour of their own', async () => {
    const { host, arrive } = setUp();
    await arrive('Mia', { profile: { name: 'Mia', color: '#3f8fd6', as: 'player' } });
    await arrive('Tom', { profile: { name: 'Tom', color: '#4090d0', as: 'player' } });
    expect(person(host.getState(), 'Mia').color).toBe('#3f8fd6');
    expect(tooClose(person(host.getState(), 'Tom').color, '#3f8fd6')).toBe(false);
  });

  it('refuses a host that is not the one from the invite', async () => {
    const { clock, join } = setUp();
    const mia = join('Mia', { expectHost: fingerprint(createKeyPair().public) });
    await clock.until(() => mia.connection.phase.at === 'ended');
    expect(mia.connection.phase).toEqual({ at: 'ended', why: 'impostor' });
  });

  it('keeps one window per person', async () => {
    const { clock, host, arrive } = setUp();
    const first = await arrive('Mia');
    const second = await arrive('Mia', { key: first.key });
    await clock.run(300);
    expect(first.connection.phase).toEqual({ at: 'ended', why: 'replaced' });
    expect(second.backend.getViewer().id).toBe(first.backend.getViewer().id);
    expect(person(host.getState(), 'Mia').online).toBe(true);
  });

  it('shows a shared screen only what everyone may see', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const screen = await arrive('TV', { profile: { name: 'TV', color: '#fff', as: 'spectator' } });
    void mia.backend.dispatch(say(mia.backend.getViewer().id, 'psst', [host.getViewer().id]));
    void host.dispatch(say(host.getViewer().id, 'hello all'));
    await clock.run(500);
    expect(texts(screen.backend.getState())).toEqual(['hello all']);
    expect(people(host.getState())).toHaveLength(2);
    expect(await screen.backend.dispatch(say('spectator', 'hi'))).toMatchObject({ ok: false });
  });

  it('stops everyone but the game master while the game is paused', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    void host.dispatch({ type: 'session/phase', payload: { phase: 'paused' } });
    await clock.run(300);
    const add = { type: 'characters/add', payload: { character: character('B'), ownerId: me } };
    expect(await mia.backend.dispatch(add)).toEqual({ ok: false, reason: 'The game master asked everyone to wait.' });
    void mia.backend.dispatch(say(me, 'brb'));
    await clock.run(300);
    expect(texts(host.getState())).toEqual(['brb']);
  });

  it('delivers pings and drags to those who may see them', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const tom = await arrive('Tom');
    const got: Record<string, SessionEvent[]> = { host: [], mia: [], tom: [] };
    host.onEvent((event) => got.host.push(event));
    mia.backend.onEvent((event) => got.mia.push(event));
    tom.backend.onEvent((event) => got.tom.push(event));
    mia.backend.sendEvent({ type: 'encounter/ping', payload: { x: 1 } });
    host.sendEvent({ type: 'encounter/drag', payload: { id: 'hidden' }, to: 'gm' });
    host.sendEvent({ type: 'encounter/drag', payload: { id: 'shown' } });
    tom.backend.sendEvent({ type: 'chat/typing', payload: {}, to: [mia.backend.getViewer().id] });
    await clock.run(300);
    const brief = (events: SessionEvent[]) =>
      events.map((event) => `${event.type} ${JSON.stringify(event.payload)}`);
    expect(brief(got.tom)).toEqual(
      ['chat/typing {}', 'encounter/ping {"x":1}', 'encounter/drag {"id":"shown"}'].sort(
        (a, b) => brief(got.tom).indexOf(a) - brief(got.tom).indexOf(b),
      ),
    );
    expect(brief(got.mia)).toContain('chat/typing {}');
    expect(brief(got.mia)).not.toContain('encounter/drag {"id":"hidden"}');
    expect(brief(got.tom)).not.toContain('encounter/drag {"id":"hidden"}');
    expect(got.tom.find((event) => event.type === 'encounter/ping')!.from).toBe(
      mia.backend.getViewer().id,
    );
  });

  it('keeps players at the table when the game master takes something back', async () => {
    const { clock, host, arrive } = setUp();
    void host.dispatch({ type: 'session/rename', payload: { name: 'Typo' } });
    const mia = await arrive('Mia');
    host.undo();
    await clock.run(300);
    expect(host.getState().name).toBe('The Sunken Keep');
    expect(mia.backend.getState().name).toBe('The Sunken Keep');
    expect(person(host.getState(), 'Mia').online).toBe(true);
    const back = await arrive('Mia', { key: mia.key });
    expect(back.backend.getViewer().id).toBe(mia.backend.getViewer().id);
  });

  it('takes back only what the game master did, and nothing that others did or said since', async () => {
    const { clock, host, arrive } = setUp();
    const gm = host.getViewer().id;
    const hero = character('Brakka');
    const hp = (state: SessionState) =>
      (state.slices.characters as Record<string, { character: Character }>)[hero.id]?.character.sheet
        .vitals.hp;
    const fear = (state: SessionState) =>
      (state.slices.counters as { values: Record<string, number> }).values.fear ?? 0;
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    expect(host.canUndo()).toBe(false);
    void mia.backend.dispatch({ type: 'characters/add', payload: { character: hero, ownerId: me } });
    await clock.run(300);
    // Only a player has done something so far.
    expect(host.canUndo()).toBe(false);
    expect(host.undo()).toBe(false);

    void host.dispatch({ type: 'counters/add', payload: { key: 'fear', delta: 3 } });
    void host.dispatch({ type: 'session/rename', payload: { name: 'The Drowned Keep' } });
    void host.dispatch(say(gm, 'Look out'));
    void mia.backend.dispatch({
      type: 'characters/sheet',
      payload: { id: hero.id, patch: { vitals: { hp: 5 } } },
    });
    void mia.backend.dispatch(say(me, 'Ouch'));
    void mia.backend.dispatch({ type: 'room/hand', payload: { up: true } });
    const tom = await arrive('Tom');
    void tom.backend.dispatch({
      type: 'session/updateParticipant',
      payload: { id: tom.backend.getViewer().id, patch: { name: 'Thomas' } },
    });
    await clock.run(300);

    const same = async () => {
      await clock.run(300);
      const state = host.getState();
      expect(hp(state)).toBe(5);
      expect(texts(state)).toEqual(['Look out', 'Ouch']);
      expect((state.slices.room as { hands: object }).hands).toHaveProperty(me);
      expect(person(state, 'Thomas').online).toBe(true);
      expect(mia.backend.getState().participants).toEqual(state.participants);
      expect(tom.connection.phase.at).toBe('in');
      return state;
    };
    expect(host.undo()).toBe(true);
    let state = await same();
    expect(state.name).toBe('The Sunken Keep');
    expect(fear(state)).toBe(3);
    expect(host.undo()).toBe(true);
    state = await same();
    expect(fear(state)).toBe(0);
    expect(host.canUndo()).toBe(false);
  });

  it('takes back in one go what belongs together', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const fear = () =>
      (host.getState().slices.counters as { values: Record<string, number> }).values.fear ?? 0;
    const add = (delta: number) =>
      host.dispatch({ type: 'counters/add', payload: { key: 'fear', delta } });
    await add(1);
    await host.together(async () => {
      await add(2);
      void mia.backend.dispatch(say(mia.backend.getViewer().id, 'zzz'));
      clock.advance(200);
      await host.together(() => add(3));
      await host.dispatch({ type: 'session/rename', payload: { name: 'Morning' } });
    });
    expect(fear()).toBe(6);
    host.undo();
    expect(fear()).toBe(1);
    expect(host.getState().name).toBe('The Sunken Keep');
    expect(texts(host.getState())).toEqual(['zzz']);
    host.undo();
    expect(fear()).toBe(0);
  });

  it('lets a removed player back in when the removal is taken back', async () => {
    const { clock, host, arrive } = setUp();
    const mia = await arrive('Mia');
    const me = mia.backend.getViewer().id;
    const hero = character('Brakka');
    void mia.backend.dispatch({
      type: 'characters/add',
      payload: { character: hero, ownerId: me },
    });
    await clock.run(300);
    host.removePlayer(me);
    await clock.run(300);
    expect(host.removedCount).toBe(1);
    const tom = await arrive('Tom');
    host.undo();
    expect(host.removedCount).toBe(0);
    expect(person(host.getState(), 'Mia').online).toBe(false);
    expect(host.getState().slices.characters).toMatchObject({ [hero.id]: { ownerId: me } });
    expect(person(host.getState(), 'Tom').online).toBe(true);
    const again = await arrive('Mia', { key: mia.key });
    expect(again.backend.getViewer().id).toBe(me);
    expect(tom.connection.phase.at).toBe('in');
  });

  it('hands pictures on, also from one player to another', async () => {
    const { clock, host, files, arrive } = setUp();
    const mia = await arrive('Mia');
    const tom = await arrive('Tom');
    const wait = async <T>(promise: Promise<T>): Promise<T> => {
      let result: { value: T } | undefined;
      void promise.then((value) => (result = { value }));
      for (let i = 0; i < 4000 && !result; i++) {
        clock.advance(10);
        await new Promise((resolve) => setImmediate(resolve));
      }
      return result!.value;
    };
    const map = await files.put(new Blob([new Uint8Array(150_000).fill(7)], { type: 'image/png' }));
    const got = await wait(mia.connection.fetchFile(map));
    expect(got?.size).toBe(150_000);
    expect(got?.type).toBe('image/png');
    const portrait = await mia.files.put(new Blob(['<script>'], { type: 'text/html' }));
    const passed = await wait(tom.connection.fetchFile(portrait));
    expect(await passed?.text()).toBe('<script>');
    expect(passed?.type).toBe('application/octet-stream');
    expect(await wait(host.fetchFile(portrait))).toBeDefined();
    expect(await wait(tom.connection.fetchFile('f00000000000000000000000'))).toBeUndefined();
  });

  it('ends up the same everywhere after a wild session on a bad network', async () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { clock, hub, host, hostBuses, arrive } = setUp(seed, ['one', 'two']);
      const random = seeded(seed * 77);
      const guests = [await arrive('Mia'), await arrive('Tom'), await arrive('Ada')];
      hub.loss = random() * 0.2;
      hub.jitter = random() * 150;
      hub.repeat = random() * 0.2;
      const heroes: string[] = [];
      const plug = (bus: MemoryBus) => {
        bus.plug(false);
        clock.after(random() * 25_000, () => bus.plug(true));
      };
      for (let i = 0; i < 150; i++) {
        const guest = guests[Math.floor(random() * 3)];
        const me = guest.backend.getViewer().id;
        const roll = random();
        const target = heroes[Math.floor(random() * heroes.length)];
        if (roll < 0.1) {
          const hero = character(`Hero ${i}`);
          heroes.push(hero.id);
          void guest.backend.dispatch({
            type: 'characters/add',
            payload: { character: hero, ownerId: me },
          });
        } else if (roll < 0.5 && target) {
          const patch = { vitals: { [`v${Math.floor(random() * 4)}`]: Math.floor(random() * 30) } };
          void guest.backend.dispatch({ type: 'characters/sheet', payload: { id: target, patch } });
        } else if (roll < 0.7) {
          const to =
            random() < 0.4 ? [guests[Math.floor(random() * 3)].backend.getViewer().id] : undefined;
          void guest.backend.dispatch(say(me, `text ${i}`, to));
        } else if (roll < 0.8) {
          void host.dispatch({ type: 'counters/add', payload: { key: 'fear', delta: 1 } });
        } else if (roll < 0.85 && target) {
          void host.dispatch({ type: 'characters/remove', payload: { id: target } });
        } else if (roll < 0.9) {
          host.undo();
        } else if (roll < 0.94) {
          plug(guest.buses[Math.floor(random() * 2)]);
        } else if (roll < 0.95) {
          plug(hostBuses[Math.floor(random() * 2)]);
        }
        await clock.run(random() * 400);
      }
      hub.loss = 0;
      await clock.run(60_000, 25);
      for (const guest of guests) {
        expect(guest.connection.phase.at).toBe('in');
        const { rev: _a, updatedAt: _b, ...mine } = guest.backend.getState();
        const {
          rev: _c,
          updatedAt: _d,
          ...full
        } = redactSession(host.getState(), guest.backend.getViewer());
        expect(mine).toEqual(JSON.parse(JSON.stringify(full)));
        expect(guest.backend.getConfirmed()).toBe(guest.backend.getState());
      }
      for (const cleanUp of cleanUps.splice(0)) cleanUp();
    }
  }, 60_000);
});
