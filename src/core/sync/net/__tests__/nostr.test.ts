// @vitest-environment node
import type { AddressInfo } from 'node:net';
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocketServer, type WebSocket as ServerSocket } from 'ws';
import { fromUtf8, randomBytes, toHex, utf8 } from '../bytes';
import { NostrBus } from '../nostr';

interface NostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

const bytes = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));

/** A relay as strict as the real ones: it checks every number and signature. */
function openRelay(port = 0) {
  const server = new WebSocketServer({ port, host: '127.0.0.1' });
  const filters = new Map<ServerSocket, { kinds: number[]; '#x': string[] }>();
  const refused: string[] = [];
  const relay = { server, refused, answer: null as string | null, asked: 0 };
  server.on('connection', (socket) => {
    const say = (...message: unknown[]) => socket.send(JSON.stringify(message));
    socket.on('message', (raw) => {
      const [type, value, filter] = JSON.parse(String(raw)) as [string, never, never];
      if (type === 'REQ') {
        relay.asked++;
        filters.set(socket, filter);
        say('EOSE', value);
        return;
      }
      const event = value as NostrEvent;
      const { id, sig, pubkey, created_at, kind, tags, content } = event;
      const hash = sha256(utf8(JSON.stringify([0, pubkey, created_at, kind, tags, content])));
      const valid =
        toHex(hash) === id &&
        schnorr.verify(bytes(sig), hash, bytes(pubkey)) &&
        Math.abs(created_at - Date.now() / 1_000) < 60 &&
        kind >= 20_000 &&
        kind < 30_000;
      if (!valid || relay.answer) {
        refused.push(id);
        say('OK', id, false, relay.answer ?? 'invalid');
        return;
      }
      say('OK', id, true, '');
      for (const [listener, wanted] of filters) {
        if (!wanted.kinds.includes(kind) || !tags.some(([name, tag]) => name === 'x' && wanted['#x'].includes(tag))) {
          continue;
        }
        listener.send(JSON.stringify(['EVENT', 'table', event]));
      }
    });
  });
  return relay;
}

describe('meeting on open relays', () => {
  let relay: ReturnType<typeof openRelay>;
  let port: number;
  const buses: NostrBus[] = [];

  const connect = async (...topics: string[]) => {
    const got: string[] = [];
    const bus = new NostrBus(`ws://127.0.0.1:${port}`);
    buses.push(bus);
    for (const topic of topics) bus.listen(topic);
    const onChange = vi.fn();
    bus.start({ onPacket: (topic, packet) => got.push(`${topic}: ${fromUtf8(packet)}`), onChange });
    await vi.waitFor(() => expect(bus.up).toBe(true));
    return { bus, got, onChange };
  };
  const close = () =>
    new Promise<void>((resolve) => {
      for (const socket of relay.server.clients) socket.terminate();
      relay.server.close(() => resolve());
    });

  beforeEach(async () => {
    relay = openRelay();
    await vi.waitFor(() => expect(relay.server.address()).toBeTruthy());
    port = (relay.server.address() as AddressInfo).port;
  });
  afterEach(async () => {
    for (const bus of buses.splice(0)) bus.stop();
    await close();
  });

  it('carries signed packets between two devices, only on the topics they listen to', async () => {
    const host = await connect('room/h');
    const player = await connect();
    player.bus.listen('room/p1');
    player.bus.publish('room/h', utf8('hello 🐉'));
    await vi.waitFor(() => expect(host.got).toEqual(['room/h: hello 🐉']));
    host.bus.publish('room/other', utf8('not for you'));
    host.bus.publish('room/p1', utf8('welcome'));
    await vi.waitFor(() => expect(player.got).toEqual(['room/p1: welcome']));
    player.bus.unlisten('room/p1');
    host.bus.publish('room/p1', utf8('gone'));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(player.got).toHaveLength(1);
    expect(relay.refused).toEqual([]);
  });

  it('carries every byte', async () => {
    const got: Uint8Array[] = [];
    const listener = new NostrBus(`ws://127.0.0.1:${port}`);
    buses.push(listener);
    listener.listen('big');
    listener.start({ onPacket: (_topic, packet) => got.push(packet), onChange: () => {} });
    await vi.waitFor(() => expect(listener.up).toBe(true));
    const { bus } = await connect();
    const data = [0, 1, 2, 3, 16_000].map((size) => randomBytes(size));
    for (const packet of data) bus.publish('big', packet);
    await vi.waitFor(() => expect(got).toHaveLength(data.length));
    expect(got.map(toHex)).toEqual(data.map(toHex));
  });

  it('leaves a relay alone that refuses its messages', async () => {
    const { bus, onChange } = await connect('room/h');
    relay.answer = 'duplicate: seen before';
    bus.publish('room/h', utf8('one'));
    await vi.waitFor(() => expect(relay.refused).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(bus.up).toBe(true);
    relay.answer = 'rate-limited: slow down';
    bus.publish('room/h', utf8('two'));
    await vi.waitFor(() => expect(bus.up).toBe(false));
    expect(onChange).toHaveBeenCalledTimes(2);
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    expect(relay.server.clients.size).toBe(0);
  });

  it('comes back after the relay was gone, and survives nonsense', async () => {
    const { bus, got } = await connect('room/h');
    const talk = (text: string) => {
      for (const socket of relay.server.clients) socket.send(text);
    };
    talk('["EVENT","table",{"tags":[["x","room/h"]],"content":"***"}]');
    talk('["EVENT","table",null]');
    talk('["EVENT","table",{"tags":[null,["x",7]],"content":"AAAA"}]');
    talk('["NOTICE","hello"]');
    talk('["AUTH","abc"]');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(bus.up).toBe(true);
    expect(got).toEqual([]);
    talk('{');
    await vi.waitFor(() => expect(bus.up).toBe(false));
    bus.retryNow();
    await vi.waitFor(() => expect(bus.up).toBe(true));
    const other = await connect();
    other.bus.publish('room/h', utf8('again'));
    await vi.waitFor(() => expect(got).toEqual(['room/h: again']));
  });
});
