// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { seeded } from '@/core/random';
import { fromUtf8, utf8 } from '../bytes';
import { PIECE_SIZE, ReliableStream } from '../reliable';
import { FakeClock } from './fakeClock';

interface Trouble {
  loss: number;
  repeat: number;
  delay: number;
  jitter: number;
  /** Refuses packets now and then, like a full buffer. */
  busy: number;
}

/** Two streams with a bad line in between. */
function pair(seed: number, trouble: Trouble) {
  const clock = new FakeClock();
  const random = seeded(seed);
  const got: { a: string[]; b: string[] } = { a: [], b: [] };
  const sent = { pieces: 0, broken: false };
  const problems: string[] = [];
  const streams = {} as { a: ReliableStream; b: ReliableStream };
  const carry = (run: () => void) => {
    if (sent.broken || random() < trouble.loss) return;
    const copies = random() < trouble.repeat ? 2 : 1;
    for (let i = 0; i < copies; i++) clock.after(trouble.delay + random() * trouble.jitter, run);
  };
  const make = (self: 'a' | 'b', other: 'a' | 'b') =>
    new ReliableStream(
      {
        now: () => clock.now(),
        sendPiece: (seq, last, data) => {
          if (random() < trouble.busy) return false;
          sent.pieces++;
          const copy = data.slice();
          carry(() => streams[other].onPiece(seq, last, copy));
          return true;
        },
        sendAck: (next, later) => {
          const copy = later.slice();
          carry(() => streams[other].onAck(next, copy));
        },
        deliver: (message) => got[self].push(fromUtf8(message)),
        violation: (reason) => problems.push(reason),
      },
      4 * 1024 * 1024,
    );
  streams.a = make('a', 'b');
  streams.b = make('b', 'a');
  // The link drives the timers. Here a short tick does.
  const beat = () => {
    for (const stream of [streams.a, streams.b]) if (clock.now() >= stream.wakeAt) stream.tick();
    clock.after(5, beat);
  };
  clock.after(5, beat);
  return { clock, streams, got, sent, problems, trouble };
}

const PERFECT: Trouble = { loss: 0, repeat: 0, delay: 40, jitter: 0, busy: 0 };

describe('reliable delivery', () => {
  it('delivers in order on a good line without sending anything twice', async () => {
    const { clock, streams, got, sent } = pair(1, PERFECT);
    const messages = Array.from({ length: 50 }, (_, i) => `message ${i}`);
    for (const message of messages) streams.a.send(utf8(message));
    await clock.until(() => got.b.length === 50);
    expect(got.b).toEqual(messages);
    await clock.until(() => streams.a.idle);
    expect(sent.pieces).toBe(50);
    expect(streams.a.backlog).toBe(0);
  });

  it('carries empty and very long messages', async () => {
    const { clock, streams, got } = pair(2, PERFECT);
    const long = 'long '.repeat(100_000);
    streams.a.send(utf8(''));
    streams.a.send(utf8(long));
    streams.a.send(utf8('x'.repeat(PIECE_SIZE)));
    streams.a.send(utf8('end'));
    await clock.until(() => got.b.length === 4);
    expect(got.b[0]).toBe('');
    expect(got.b[1]).toBe(long);
    expect(got.b[2]).toHaveLength(PIECE_SIZE);
    expect(got.b[3]).toBe('end');
  });

  it('survives loss, repeats, wild reordering and a busy line, in both directions', async () => {
    for (let seed = 1; seed <= 60; seed++) {
      const random = seeded(seed * 101);
      const { clock, streams, got, problems } = pair(seed, {
        loss: random() * 0.35,
        repeat: random() * 0.3,
        delay: 5 + random() * 150,
        jitter: random() * 200,
        busy: random() * 0.3,
      });
      const make = (name: string) =>
        Array.from(
          { length: 30 },
          (_, i) =>
            `${name}${i}:${'z'.repeat(random() < 0.2 ? random() * 60_000 : random() * 300)}`,
        );
      const fromA = make('a');
      const fromB = make('b');
      for (let i = 0; i < 30; i++) {
        streams.a.send(utf8(fromA[i]));
        streams.b.send(utf8(fromB[i]));
        clock.advance(random() * 60);
      }
      await clock.until(() => got.a.length === 30 && got.b.length === 30, 600_000);
      expect(got.b).toEqual(fromA);
      expect(got.a).toEqual(fromB);
      await clock.until(() => streams.a.idle && streams.b.idle, 600_000);
      expect(problems).toEqual([]);
    }
  });

  it('continues where it was after the line was dead for a while', async () => {
    const { clock, streams, got, sent } = pair(3, PERFECT);
    streams.a.send(utf8('before'));
    await clock.until(() => got.b.length === 1);
    sent.broken = true;
    const message = 'm'.repeat(200_000);
    streams.a.send(utf8(message));
    await clock.run(30_000);
    expect(got.b).toHaveLength(1);
    expect(streams.a.stalls).toBeGreaterThan(2);
    sent.broken = false;
    streams.a.pathChanged(true);
    streams.b.pathChanged(true);
    await clock.until(() => got.b.length === 2, 5_000);
    expect(got.b[1]).toBe(message);
    expect(streams.a.stalls).toBe(0);
  });

  it('keeps going at a sensible speed when one packet in fifty is lost', async () => {
    const { clock, streams, got } = pair(4, { ...PERFECT, delay: 60, loss: 0.02 });
    streams.a.tune({ maxWindow: 64, minRetry: 250 });
    const start = clock.now();
    streams.a.send(utf8('d'.repeat(2_000_000)));
    await clock.until(() => got.b.length === 1, 120_000);
    // 2 MB at a round trip of 120 ms. A window that collapses would take minutes.
    expect(clock.now() - start).toBeLessThan(20_000);
  });

  it('reports a message without an end instead of filling the memory', () => {
    const { streams, problems } = pair(5, PERFECT);
    const piece = new Uint8Array(PIECE_SIZE);
    for (let seq = 0; seq < 600 && problems.length === 0; seq++)
      streams.b.onPiece(seq, false, piece);
    expect(problems).toEqual(['message too large']);
  });

  it('ignores confirmations for things it never sent', () => {
    const { streams } = pair(6, PERFECT);
    streams.a.send(utf8('one'));
    streams.a.onAck(99, new Uint8Array(0));
    expect(streams.a.idle).toBe(false);
    streams.a.onAck(1, new Uint8Array(0));
    expect(streams.a.idle).toBe(true);
  });
});
