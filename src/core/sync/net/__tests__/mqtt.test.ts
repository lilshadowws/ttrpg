// @vitest-environment node
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seeded } from '@/core/random';
import { attachRelay } from '../../../../../server/relay';
import { concat, fromUtf8, randomBytes, utf8 } from '../bytes';
import { MqttBus, PacketParser } from '../mqtt';

describe('packet parser', () => {
  /** Encodes one packet the way a server would. */
  const packet = (type: number, body: Uint8Array) => {
    const head = [type << 4];
    let left = body.length;
    do {
      const digit = left % 128;
      left = Math.floor(left / 128);
      head.push(left > 0 ? digit | 128 : digit);
    } while (left > 0);
    return concat(Uint8Array.from(head), body);
  };

  it('finds the packets wherever the stream is cut', () => {
    const random = seeded(11);
    for (let round = 0; round < 40; round++) {
      const bodies = Array.from({ length: 12 }, () =>
        randomBytes(Math.floor(random() ** 4 * 20_000)),
      );
      const stream = concat(...bodies.map((body) => packet(3, body)));
      const found: Uint8Array[] = [];
      const parser = new PacketParser((_type, _flags, body) => found.push(body.slice()));
      for (let at = 0; at < stream.length;) {
        const size = 1 + Math.floor(random() * (round % 2 ? 7 : 9000));
        expect(parser.push(stream.subarray(at, at + size))).toBe(true);
        at += size;
      }
      expect(found.map((body) => body.length)).toEqual(bodies.map((body) => body.length));
      expect(found.every((body, i) => Buffer.from(body).equals(Buffer.from(bodies[i])))).toBe(true);
    }
  });

  it('gives up on nonsense', () => {
    const parser = new PacketParser(() => {});
    expect(parser.push(Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0xff, 0xff))).toBe(false);
    parser.reset();
    expect(parser.push(Uint8Array.of(0x30, 0xff, 0xff, 0xff, 0x7f))).toBe(false);
  });
});

describe('relay connection', () => {
  let server: Server;
  let relay: Awaited<ReturnType<typeof attachRelay>>;
  let port: number;
  const buses: MqttBus[] = [];

  const listen = async (at = 0) => {
    server = createServer();
    relay = await attachRelay(server);
    await new Promise<void>((resolve) => server.listen(at, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  };
  const stopServer = async () => {
    await relay.close();
    await new Promise((resolve) => server.close(resolve));
  };
  const connect = async () => {
    const got: string[] = [];
    const bus = new MqttBus({ url: `ws://127.0.0.1:${port}/relay` });
    buses.push(bus);
    const onChange = vi.fn();
    bus.start({ onPacket: (topic, packet) => got.push(`${topic}: ${fromUtf8(packet)}`), onChange });
    await vi.waitFor(() => expect(bus.up).toBe(true));
    return { bus, got, onChange };
  };

  beforeEach(() => listen());
  afterEach(async () => {
    for (const bus of buses.splice(0)) bus.stop();
    await stopServer();
  });

  it('carries packets between two devices, only on the topics they listen to', async () => {
    const host = await connect();
    const player = await connect();
    host.bus.listen('room/h');
    player.bus.listen('room/p1');
    await vi.waitFor(() => {
      player.bus.publish('room/h', utf8('hello 🐉'));
      expect(host.got).toContain('room/h: hello 🐉');
    });
    host.bus.publish('room/other', utf8('not for you'));
    host.bus.publish('room/p1', utf8('welcome'));
    await vi.waitFor(() => expect(player.got).toEqual(['room/p1: welcome']));
    player.bus.unlisten('room/p1');
    host.bus.publish('room/p1', utf8('gone'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.got).toHaveLength(1);
  });

  it('carries every byte of a large packet', async () => {
    const got: Uint8Array[] = [];
    const listener = new MqttBus({ url: `ws://127.0.0.1:${port}/relay` });
    buses.push(listener);
    listener.listen('big');
    listener.start({ onPacket: (_topic, packet) => got.push(packet), onChange: () => {} });
    await vi.waitFor(() => expect(listener.up).toBe(true));
    const { bus } = await connect();
    const data = randomBytes(20_000);
    await vi.waitFor(() => {
      bus.publish('big', data);
      expect(got.length).toBeGreaterThan(0);
    });
    expect(Buffer.from(got[0]).equals(Buffer.from(data))).toBe(true);
  });

  it('comes back by itself after the relay was gone, and still listens', async () => {
    const { bus, got, onChange } = await connect();
    bus.listen('room/h');
    const at = port;
    await stopServer();
    await vi.waitFor(() => expect(bus.up).toBe(false));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(bus.publish('room/h', utf8('nobody hears this'))).toBe(false);
    await listen(at);
    bus.retryNow();
    await vi.waitFor(() => expect(bus.up).toBe(true), 5000);
    const other = await connect();
    await vi.waitFor(() => {
      other.bus.publish('room/h', utf8('again'));
      expect(got).toContain('room/h: again');
    });
  });

  it('refuses to listen to every room at once', async () => {
    const spy = await connect();
    spy.bus.listen('#');
    const { bus } = await connect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    bus.publish('room/h', utf8('secret'));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(spy.got).toEqual([]);
  });

  it('keeps trying quietly while there is no relay', async () => {
    const bus = new MqttBus({ url: 'ws://127.0.0.1:9/relay' });
    buses.push(bus);
    const onChange = vi.fn();
    bus.start({ onPacket: () => {}, onChange });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(bus.up).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
    bus.stop();
  });
});
