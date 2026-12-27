import { randomInt } from '@/core/random';
import type { Bus, BusHandlers } from './bus';
import { concat, fromUtf8, randomBytes, toHex, utf8 } from './bytes';
import { realClock, type Clock } from './clock';

/**
 * A small MQTT 3.1.1 client over WebSocket, only as much as the relays need: connect, subscribe, publish, ping.
 * Everything is sent without delivery guarantees, because the link on top resends what gets lost.
 */

export interface MqttServer {
  url: string;
  username?: string;
  password?: string;
}

const Packet = {
  Connect: 1,
  ConnAck: 2,
  Publish: 3,
  Subscribe: 8,
  Unsubscribe: 10,
  PingReq: 12,
  PingResp: 13,
  Disconnect: 14,
} as const;

/** Long on purpose: a hidden tab may only get to ping once a minute. */
const KEEP_ALIVE_SECONDS = 150;
const PING_EVERY = 40_000;
const PING_TIMEOUT = 20_000;
const CONNECT_TIMEOUT = 10_000;
const FIRST_RETRY = 1_000;
const LAST_RETRY = 60_000;
/** Above this much unsent data, the socket counts as busy. */
const MAX_BUFFERED = 256 * 1024;

export class MqttBus implements Bus {
  readonly id: string;
  readonly kind = 'relay';
  readonly label: string;

  private handlers: BusHandlers | null = null;
  private socket: WebSocket | null = null;
  private ready = false;
  private readonly topics = new Set<string>();
  private readonly parser = new PacketParser((type, flags, body) =>
    this.receive(type, flags, body),
  );
  private nextPacketId = 1;
  private retryDelay = FIRST_RETRY;
  private openedAt = 0;
  private cancelRetry: (() => void) | null = null;
  private cancelTimeout: (() => void) | null = null;
  private cancelPing: (() => void) | null = null;
  private readonly server: MqttServer;
  private readonly clock: Clock;

  constructor(server: MqttServer, clock: Clock = realClock) {
    this.server = server;
    this.clock = clock;
    const { host } = new URL(server.url);
    this.id = `relay:${host}`;
    this.label = host.replace(/:\d+$/, '');
  }

  get up(): boolean {
    return this.ready;
  }

  start(handlers: BusHandlers): void {
    if (this.handlers) return;
    this.handlers = handlers;
    this.connect();
  }

  stop(): void {
    this.handlers = null;
    this.topics.clear();
    this.cancelRetry?.();
    this.cancelRetry = null;
    if (this.ready) this.write(Packet.Disconnect, 0);
    this.drop();
  }

  listen(topic: string): void {
    if (this.topics.has(topic)) return;
    this.topics.add(topic);
    if (this.ready) this.subscribe([topic]);
  }

  unlisten(topic: string): void {
    if (!this.topics.delete(topic) || !this.ready) return;
    this.write(Packet.Unsubscribe, 2, concat(this.packetId(), text(topic)));
  }

  publish(topic: string, packet: Uint8Array): boolean {
    if (!this.ready || !this.socket || this.socket.bufferedAmount > MAX_BUFFERED) return false;
    return this.write(Packet.Publish, 0, concat(text(topic), packet));
  }

  retryNow(): void {
    if (!this.handlers) return;
    this.retryDelay = FIRST_RETRY;
    if (this.cancelRetry) {
      this.cancelRetry();
      this.cancelRetry = null;
      this.connect();
    } else if (this.ready) {
      // The socket may have died while the computer slept. A quick ping tells.
      this.ping(5_000);
    }
  }

  private connect(): void {
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.server.url, 'mqtt');
    } catch {
      this.scheduleRetry();
      return;
    }
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    this.parser.reset();
    this.cancelTimeout = this.clock.after(CONNECT_TIMEOUT, () => this.fail(socket));
    socket.onopen = () => {
      if (this.socket !== socket) return;
      const { username, password } = this.server;
      const flags =
        0x02 | (username !== undefined ? 0x80 : 0) | (password !== undefined ? 0x40 : 0);
      this.write(
        Packet.Connect,
        0,
        concat(
          text('MQTT'),
          Uint8Array.of(4, flags, KEEP_ALIVE_SECONDS >> 8, KEEP_ALIVE_SECONDS & 0xff),
          text(`tt${toHex(randomBytes(9))}`),
          username !== undefined ? text(username) : new Uint8Array(0),
          password !== undefined ? text(password) : new Uint8Array(0),
        ),
      );
    };
    socket.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
      if (this.socket !== socket || typeof event.data === 'string') return;
      if (!this.parser.push(new Uint8Array(event.data))) this.fail(socket);
    };
    socket.onclose = () => this.fail(socket);
    socket.onerror = () => this.fail(socket);
  }

  private receive(type: number, flags: number, body: Uint8Array): void {
    switch (type) {
      case Packet.ConnAck: {
        if (body.length < 2 || body[1] !== 0) {
          if (this.socket) this.fail(this.socket);
          return;
        }
        this.cancelTimeout?.();
        this.cancelTimeout = null;
        this.ready = true;
        this.openedAt = this.clock.now();
        if (this.topics.size > 0) this.subscribe([...this.topics]);
        this.schedulePing();
        this.handlers?.onChange();
        return;
      }
      case Packet.Publish: {
        if (body.length < 2) return;
        const length = (body[0] << 8) | body[1];
        // Only the lowest delivery level is used, but a relay that adds a packet id is no reason to fail.
        const start = 2 + length + (flags & 0x06 ? 2 : 0);
        if (start > body.length) return;
        const topic = fromUtf8(body.subarray(2, 2 + length));
        if (this.topics.has(topic)) this.handlers?.onPacket(topic, body.slice(start));
        return;
      }
      case Packet.PingResp: {
        this.cancelTimeout?.();
        this.cancelTimeout = null;
        return;
      }
      default:
        return;
    }
  }

  private subscribe(topics: string[]): void {
    this.write(
      Packet.Subscribe,
      2,
      concat(this.packetId(), ...topics.map((topic) => concat(text(topic), Uint8Array.of(0)))),
    );
  }

  private schedulePing(): void {
    this.cancelPing?.();
    this.cancelPing = this.clock.after(PING_EVERY, () => {
      this.ping(PING_TIMEOUT);
      this.schedulePing();
    });
  }

  private ping(timeout: number): void {
    const socket = this.socket;
    if (!socket || !this.ready) return;
    this.write(Packet.PingReq, 0);
    this.cancelTimeout ??= this.clock.after(timeout, () => this.fail(socket));
  }

  private fail(socket: WebSocket): void {
    if (this.socket !== socket) return;
    const wasReady = this.ready;
    if (wasReady && this.clock.now() - this.openedAt > 10_000) this.retryDelay = FIRST_RETRY;
    this.drop();
    if (!this.handlers) return;
    this.scheduleRetry();
    if (wasReady) this.handlers.onChange();
  }

  private drop(): void {
    this.cancelTimeout?.();
    this.cancelTimeout = null;
    this.cancelPing?.();
    this.cancelPing = null;
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    // Closing a socket that is still connecting reports an error, which nobody needs to see.
    socket.onerror = () => {};
    try {
      socket.close();
    } catch {
      // Already closed.
    }
  }

  private scheduleRetry(): void {
    this.cancelRetry?.();
    // Spread out, so that a whole table doesn't come back in the same moment.
    const delay = (this.retryDelay * (75 + randomInt(50))) / 100;
    this.retryDelay = Math.min(this.retryDelay * 2, LAST_RETRY);
    this.cancelRetry = this.clock.after(delay, () => {
      this.cancelRetry = null;
      this.connect();
    });
  }

  private packetId(): Uint8Array {
    const id = this.nextPacketId;
    this.nextPacketId = id >= 0xffff ? 1 : id + 1;
    return Uint8Array.of(id >> 8, id & 0xff);
  }

  private write(type: number, flags: number, body: Uint8Array = new Uint8Array(0)): boolean {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    const head = [(type << 4) | flags];
    let left = body.length;
    do {
      const digit = left % 128;
      left = Math.floor(left / 128);
      head.push(left > 0 ? digit | 0x80 : digit);
    } while (left > 0);
    try {
      socket.send(concat(Uint8Array.from(head), body) as Uint8Array<ArrayBuffer>);
      return true;
    } catch {
      return false;
    }
  }
}

/** A text field: two length bytes, then UTF-8. */
function text(value: string): Uint8Array {
  const bytes = utf8(value);
  return concat(Uint8Array.of(bytes.length >> 8, bytes.length & 0xff), bytes);
}

/** Largest packet that is accepted. Far above what the link sends, far below what could hurt. */
const MAX_PACKET = 1024 * 1024;

/** Cuts the byte stream into MQTT packets. One WebSocket message can hold several packets, or a part of one. */
export class PacketParser {
  private pending: Uint8Array = new Uint8Array(0);
  private readonly onPacket: (type: number, flags: number, body: Uint8Array) => void;

  constructor(onPacket: (type: number, flags: number, body: Uint8Array) => void) {
    this.onPacket = onPacket;
  }

  reset(): void {
    this.pending = new Uint8Array(0);
  }

  /** False when the stream makes no sense and the connection should be dropped. */
  push(chunk: Uint8Array): boolean {
    let data = this.pending.length > 0 ? concat(this.pending, chunk) : chunk;
    this.pending = new Uint8Array(0);
    for (;;) {
      if (data.length < 2) break;
      let length = 0;
      let scale = 1;
      let at = 1;
      let complete = false;
      while (at < data.length && at <= 4) {
        const digit = data[at++];
        length += (digit & 0x7f) * scale;
        scale *= 128;
        if (!(digit & 0x80)) {
          complete = true;
          break;
        }
      }
      if (!complete) {
        if (at > 4) return false;
        break;
      }
      if (length > MAX_PACKET) return false;
      if (data.length < at + length) break;
      const head = data[0];
      const body = data.subarray(at, at + length);
      data = data.subarray(at + length);
      this.onPacket(head >> 4, head & 0x0f, body);
    }
    this.pending = data.slice();
    return true;
  }
}
