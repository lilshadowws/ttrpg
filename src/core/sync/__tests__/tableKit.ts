import { afterEach } from 'vitest';
import { newId } from '../../ids';
import { seeded } from '../../random';
import { createSessionState, type SessionState } from '../../session';
import { emptySheet, type Character } from '../../types/character';
import { GuestConnection, type ClientBackend, type GuestOptions } from '../client';
import { HostBackend } from '../host';
import { randomBytes } from '../net/bytes';
import { createKeyPair, type KeyPair } from '../net/crypto';
import { Exchange } from '../net/exchange';
import { FakeClock } from '../net/__tests__/fakeClock';
import type { FileStore } from '../transfer';
import { Hub } from './memoryBus';

/** A game master and players at one table, connected through relays that only exist in memory. */

export const cleanUps: (() => void)[] = [];
afterEach(() => {
  for (const cleanUp of cleanUps.splice(0)) cleanUp();
});

export function character(name: string, gameId = 'freeform'): Character {
  return {
    v: 1,
    id: newId(),
    name,
    gameId,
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

export function setUp(seed = 1, relays = ['one'], gameId = 'freeform') {
  const clock = new FakeClock();
  const hub = new Hub(clock, seeded(seed));
  const keys = { topic: 'room', secret: randomBytes(32) };
  const identity = createKeyPair();
  const state = createSessionState({
    gameId,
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
