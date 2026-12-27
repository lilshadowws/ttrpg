import { concat, fromUtf8, readU32, utf8, writeU32 } from './bytes';
import type { Clock } from './clock';
import type { FrameCipher } from './crypto';
import { DirectConnector, type DirectOptions, type DirectSignal } from './direct';
import { decodeMessage, encodeFile, encodeJson } from './message';
import type { Path } from './path';
import { ReliableStream, type StreamTuning } from './reliable';

/**
 * The encrypted connection between one player and the host. It starts on whatever path worked first, usually a relay,
 * and moves to a direct connection as soon as there is one. When a path dies, everything under way continues on the
 * next best one, so nobody notices more than a short pause.
 *
 * Three ways to send:
 *  - `send` for JSON that has to arrive, in order
 *  - `sendFile` for pictures, which never hold up the JSON
 *  - `sendFast` for things that are only interesting now, such as a figure being dragged
 */
export interface LinkOptions {
  role: 'host' | 'client';
  cipher: FrameCipher;
  clock: Clock;
  /** Null switches direct connections off. */
  iceServers: RTCIceServer[] | null;
  createConnection?: DirectOptions['createConnection'];
  handlers: LinkHandlers;
}

export interface LinkHandlers {
  onMessage(value: unknown): void;
  onFile(label: unknown, bytes: Uint8Array): void;
  onFast(value: unknown): void;
  /** Path, delay or silence changed. Read `status`. */
  onStatus(): void;
  /** The link is over. `silent` when nothing arrived for too long, otherwise what the other side said. */
  onEnd(end: LinkEnd): void;
}

export type LinkEnd =
  { kind: 'silent' } | { kind: 'broken'; reason: string } | { kind: 'bye'; reason: string };

export interface LinkStatus {
  /** The kind of path in use, or null while there is none. */
  via: Path['kind'] | null;
  label: string;
  /** Round trip in milliseconds, once measured. */
  delay: number | null;
  /** True when nothing has arrived for a while. */
  quiet: boolean;
}

const Frame = { Piece: 1, Ack: 2, Fast: 3, Ping: 4, Pong: 5, Bye: 6 } as const;
const CONTROL = 0;
const FILES = 1;

const TUNING: Record<Path['kind'], [control: StreamTuning, files: StreamTuning]> = {
  direct: [
    { maxWindow: 64, minRetry: 250 },
    { maxWindow: 32, minRetry: 400 },
  ],
  tab: [
    { maxWindow: 64, minRetry: 250 },
    { maxWindow: 64, minRetry: 250 },
  ],
  // The relays are public and shared, so files only trickle through them.
  relay: [
    { maxWindow: 10, minRetry: 700 },
    { maxWindow: 2, minRetry: 1_200 },
  ],
};
const RANK: Record<Path['kind'], number> = { tab: 0, direct: 1, relay: 2 };
const rankOf = (path: Path) => (path.spare ? 3 : RANK[path.kind]);

const BEAT = 1_000;
const PING_ACTIVE = 4_000;
const PING_STANDBY = 20_000;
const PING_SPARE = 60_000;
const PONG_TIMEOUT: Record<Path['kind'], number> = { direct: 2_500, tab: 2_500, relay: 4_500 };
/** Missed answers in a row after which a path counts as dead. */
const MISSES = 2;
export const QUIET_AFTER = 7_000;
/** The player's side then dials again. The host waits longer, because a sleeping laptop often comes back. */
const SILENT_AFTER = { client: 14_000, host: 90_000 };
const MAX_JSON = 24 * 1024 * 1024;
const MAX_FILE = 24 * 1024 * 1024;
/** Marks messages of the link itself inside the JSON stream. */
const OWN = '~direct';

interface PathInfo {
  path: Path;
  heardAt: number;
  delay: number | null;
  ping: { id: number; at: number } | null;
  pingedAt: number;
  misses: number;
}

export class Link {
  private readonly options: LinkOptions;
  private readonly clock: Clock;
  private readonly paths = new Map<string, PathInfo>();
  private active: PathInfo | null = null;
  private readonly control: ReliableStream;
  private readonly files: ReliableStream;
  private readonly direct: DirectConnector | null;
  private ended = false;
  private heardAt: number;
  private wasQuiet = false;
  private nextPing = 1;
  private cancelBeat: () => void;
  private cancelWake: (() => void) | null = null;
  private wakeAt = Infinity;

  constructor(options: LinkOptions) {
    this.options = options;
    this.clock = options.clock;
    this.heardAt = this.clock.now();
    this.control = this.createStream(CONTROL, MAX_JSON);
    this.files = this.createStream(FILES, MAX_FILE);
    this.direct = options.iceServers
      ? new DirectConnector({
          role: options.role === 'client' ? 'caller' : 'answerer',
          iceServers: options.iceServers,
          clock: this.clock,
          signal: (signal) => this.send({ [OWN]: signal }),
          onFrame: (frame) => this.receive('direct', frame),
          onChange: (path) => (path ? this.addPath(path) : this.removePath('direct')),
          onRoom: () => this.pump(),
          createConnection: options.createConnection,
        })
      : null;
    const beat = () => {
      this.cancelBeat = this.clock.after(BEAT, beat);
      this.beat();
    };
    this.cancelBeat = this.clock.after(BEAT, beat);
  }

  get status(): LinkStatus {
    return {
      via: this.active?.path.kind ?? null,
      label: this.active?.path.label ?? '',
      delay: this.active?.delay ?? null,
      quiet: this.quiet,
    };
  }

  get quiet(): boolean {
    return this.silence > QUIET_AFTER;
  }

  /** Milliseconds since anything arrived. */
  get silence(): number {
    return this.clock.now() - this.heardAt;
  }

  get over(): boolean {
    return this.ended;
  }

  /** Bytes of JSON that the other side has not confirmed yet. Senders use it to pace themselves. */
  get backlog(): number {
    return this.control.backlog;
  }

  /* ------------------------------------------------------------- sending */

  send(value: unknown): void {
    if (this.ended) return;
    this.control.send(encodeJson(value));
    this.schedule();
  }

  sendFile(label: unknown, bytes: Uint8Array): void {
    if (this.ended) return;
    this.files.send(encodeFile(label, bytes));
    this.schedule();
  }

  /** False when it was dropped, because there is no path or too much is waiting. */
  sendFast(value: unknown): boolean {
    if (this.ended || !this.active) return false;
    return this.transmit(
      this.active,
      concat(Uint8Array.of(Frame.Fast), utf8(JSON.stringify(value))),
      true,
    );
  }

  private transmit(info: PathInfo, plain: Uint8Array, fast: boolean): boolean {
    return info.path.up && info.path.send(this.options.cipher.seal(plain), fast);
  }

  private createStream(id: number, maxMessage: number): ReliableStream {
    return new ReliableStream(
      {
        now: () => this.clock.now(),
        sendPiece: (seq, last, data) => {
          if (!this.active) return false;
          // Files step aside while there is anything else to send.
          if (id === FILES && this.control.waitingCount > 0) return false;
          const head = new Uint8Array(7);
          head[0] = Frame.Piece;
          head[1] = id;
          writeU32(head, 2, seq);
          head[6] = last ? 1 : 0;
          return this.transmit(this.active, concat(head, data), false);
        },
        sendAck: (next, later) => {
          if (!this.active) return;
          const head = new Uint8Array(6);
          head[0] = Frame.Ack;
          head[1] = id;
          writeU32(head, 2, next);
          this.transmit(this.active, concat(head, later), false);
        },
        deliver: (message) => this.deliver(message),
        violation: (reason) => this.end({ kind: 'broken', reason }),
      },
      maxMessage,
    );
  }

  /* ------------------------------------------------------------ receiving */

  /** Takes in one frame, whichever path it came by. */
  receive(pathId: string, frame: Uint8Array): void {
    if (this.ended) return;
    const plain = this.options.cipher.open(frame);
    if (!plain || plain.length === 0) return;
    const now = this.clock.now();
    this.heardAt = now;
    const info = this.paths.get(pathId);
    if (info) {
      const isNews = info.heardAt === -Infinity || info.misses > 0;
      info.heardAt = now;
      info.misses = 0;
      if (isNews) this.choose();
    }
    if (this.wasQuiet) {
      this.wasQuiet = false;
      this.options.handlers.onStatus();
    }
    switch (plain[0]) {
      case Frame.Piece:
        if (plain.length >= 7)
          this.stream(plain[1])?.onPiece(readU32(plain, 2), plain[6] === 1, plain.slice(7));
        break;
      case Frame.Ack:
        if (plain.length >= 6) this.stream(plain[1])?.onAck(readU32(plain, 2), plain.subarray(6));
        break;
      case Frame.Fast:
        this.handle(() => this.options.handlers.onFast(JSON.parse(fromUtf8(plain.subarray(1)))));
        break;
      case Frame.Ping:
        // Answered on the path it came by, right away, even in a hidden tab.
        if (info && plain.length >= 5) {
          const pong = plain.slice(0, 5);
          pong[0] = Frame.Pong;
          this.transmit(info, pong, false);
        }
        break;
      case Frame.Pong:
        if (info?.ping && plain.length >= 5 && readU32(plain, 1) === info.ping.id) {
          const sample = now - info.ping.at;
          info.delay = info.delay === null ? sample : info.delay * 0.7 + sample * 0.3;
          info.ping = null;
          this.choose();
          if (info === this.active) this.options.handlers.onStatus();
        }
        break;
      case Frame.Bye:
        this.end({ kind: 'bye', reason: fromUtf8(plain.subarray(1)) });
        return;
      default:
        break;
    }
    this.schedule();
  }

  private stream(id: number): ReliableStream | null {
    return id === CONTROL ? this.control : id === FILES ? this.files : null;
  }

  private deliver(data: Uint8Array): void {
    if (this.ended) return;
    const message = decodeMessage(data);
    if (!message) {
      this.end({ kind: 'broken', reason: 'unreadable message' });
      return;
    }
    if (message.kind === 'file') {
      this.handle(() => this.options.handlers.onFile(message.label, message.bytes));
      return;
    }
    const { value } = message;
    if (typeof value === 'object' && value !== null && OWN in value) {
      this.direct?.handle(value[OWN] as DirectSignal);
      return;
    }
    this.handle(() => this.options.handlers.onMessage(value));
  }

  /** One bad message must not take the connection down with it. */
  private handle(run: () => void): void {
    try {
      run();
    } catch (error) {
      console.error('Could not handle a message from the other side', error);
    }
  }

  /* ---------------------------------------------------------------- paths */

  addPath(path: Path, proven = false): void {
    if (this.ended) return;
    const info: PathInfo = {
      path,
      heardAt: proven ? this.clock.now() : -Infinity,
      delay: null,
      ping: null,
      pingedAt: -Infinity,
      misses: 0,
    };
    this.paths.set(path.id, info);
    if (this.active?.path.id === path.id) this.active = null;
    this.choose();
    this.ping(info);
  }

  hasPath(id: string): boolean {
    return this.paths.has(id);
  }

  removePath(id: string): void {
    if (!this.paths.delete(id) || this.ended) return;
    this.choose();
  }

  /** A relay went away or came back. */
  pathsChanged(): void {
    if (this.ended) return;
    for (const info of this.paths.values()) {
      if (info.path.up) continue;
      info.ping = null;
      info.delay = null;
    }
    this.choose();
    this.pump();
  }

  /** Starts working on a direct connection. The player's side calls this once the link stands. */
  goDirect(): void {
    if (this.active?.path.kind !== 'tab') this.direct?.start();
  }

  /** The computer woke up or changed networks, so nothing known about the paths can be trusted. */
  networkChanged(): void {
    if (this.ended) return;
    for (const info of this.paths.values()) this.ping(info);
    if (this.active?.path.kind !== 'tab') this.direct?.retryNow();
  }

  private healthy(info: PathInfo): boolean {
    return info.path.up && info.heardAt > -Infinity && info.misses < MISSES;
  }

  private choose(): void {
    const old = this.active;
    let best: PathInfo | null = null;
    for (const info of this.paths.values()) {
      if (this.healthy(info) && (!best || better(info, best))) best = info;
    }
    if (best && old && old !== best && this.healthy(old) && this.paths.get(old.path.id) === old) {
      const sameKind = rankOf(old.path) === rankOf(best.path);
      // Two relays that are about as fast would otherwise take turns.
      if (sameKind && (best.delay ?? Infinity) > (old.delay ?? Infinity) * 0.6 - 10) best = old;
    }
    // Nothing is known to work, so keep trying something. Whatever was heard last has the best chance.
    if (!best) {
      for (const info of this.paths.values()) {
        if (info.path.up && (!best || info.heardAt > best.heardAt)) best = info;
      }
    }
    if (best === old) return;
    this.active = best;
    if (best) {
      const [control, files] = TUNING[best.path.kind];
      this.control.tune(control);
      this.files.tune(files);
      const broken = !old || !this.healthy(old) || !this.paths.has(old.path.id);
      this.control.pathChanged(broken);
      this.files.pathChanged(broken);
    }
    this.options.handlers.onStatus();
    this.schedule();
  }

  private ping(info: PathInfo): void {
    const now = this.clock.now();
    const id = this.nextPing++;
    const frame = new Uint8Array(5);
    frame[0] = Frame.Ping;
    writeU32(frame, 1, id);
    info.pingedAt = now;
    if (this.transmit(info, frame, false)) info.ping = { id, at: now };
  }

  /* ----------------------------------------------------------------- time */

  private beat(): void {
    if (this.ended) return;
    const now = this.clock.now();
    if (this.silence > SILENT_AFTER[this.options.role]) {
      this.end({ kind: 'silent' });
      return;
    }
    const stalled = this.control.stalls >= 2;
    for (const info of this.paths.values()) {
      if (!info.path.up) continue;
      if (info.ping && now - info.ping.at > PONG_TIMEOUT[info.path.kind]) {
        info.ping = null;
        info.misses++;
        if (info.misses === MISSES) {
          if (info.path.id === 'direct') {
            this.direct?.giveUp();
            continue;
          }
          this.choose();
        }
      }
      if (info.ping) continue;
      if (now - info.pingedAt >= this.pingPause(info, stalled)) this.ping(info);
    }
    if (this.quiet && !this.wasQuiet) {
      this.wasQuiet = true;
      this.options.handlers.onStatus();
    }
  }

  private pingPause(info: PathInfo, stalled: boolean): number {
    if (stalled || !this.active || !this.healthy(this.active)) return 0;
    if (info === this.active) return info.misses > 0 ? 0 : PING_ACTIVE;
    // Paths in reserve cost strangers' relays something, so they are asked seldom while all is well.
    return info.path.spare ? PING_SPARE : info.misses === 1 ? 0 : PING_STANDBY;
  }

  private pump(): void {
    if (this.ended || !this.active) return;
    this.control.pump();
    this.files.pump();
    this.schedule();
  }

  /** Makes sure that tick() runs when a stream has something to confirm or to send again. */
  private schedule(): void {
    if (this.ended || !this.active) return;
    const at = Math.min(this.control.wakeAt, this.files.wakeAt);
    if (at >= this.wakeAt && this.cancelWake) return;
    this.cancelWake?.();
    this.cancelWake = null;
    this.wakeAt = at;
    if (at === Infinity) return;
    this.cancelWake = this.clock.after(Math.max(1, at - this.clock.now()), () => {
      this.cancelWake = null;
      this.wakeAt = Infinity;
      if (this.ended || !this.active) return;
      this.control.tick();
      this.files.tick();
      this.schedule();
    });
  }

  /* ------------------------------------------------------------------ end */

  /** Says goodbye and stops. */
  close(reason: string): void {
    if (this.ended) return;
    const bye = concat(Uint8Array.of(Frame.Bye), utf8(reason));
    for (const info of this.paths.values()) if (info.path.up) this.transmit(info, bye, false);
    this.stop();
  }

  private end(end: LinkEnd): void {
    if (this.ended) return;
    this.stop();
    this.options.handlers.onEnd(end);
  }

  private stop(): void {
    this.ended = true;
    this.cancelBeat();
    this.cancelWake?.();
    this.cancelWake = null;
    this.direct?.stop();
    this.paths.clear();
    this.active = null;
  }
}

function better(a: PathInfo, b: PathInfo): boolean {
  const rank = rankOf(a.path) - rankOf(b.path);
  if (rank !== 0) return rank < 0;
  return (a.delay ?? Infinity) < (b.delay ?? Infinity);
}
