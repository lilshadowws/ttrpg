import { randomInt } from '@/core/random';
import type { Bus, BusHandlers } from './bus';
import type { Clock } from './clock';

/** What all relays have in common: one WebSocket that comes back by itself, however often it breaks. */

const PING_EVERY = 40_000;
const PING_TIMEOUT = 20_000;
/** Generous, because the free relays can take many seconds before they say hello. */
const CONNECT_TIMEOUT = 25_000;
const FIRST_RETRY = 1_000;
const LAST_RETRY = 60_000;
/** Above this much unsent data, the socket counts as busy. */
const MAX_BUFFERED = 256 * 1024;

export abstract class SocketBus implements Bus {
  readonly id: string;
  readonly kind = 'relay';
  readonly label: string;
  abstract readonly spare: boolean;

  protected readonly topics = new Set<string>();
  protected readonly clock: Clock;
  private readonly url: string;
  private readonly protocol?: string;
  private handlers: BusHandlers | null = null;
  private socket: WebSocket | null = null;
  private ready = false;
  private retryDelay = FIRST_RETRY;
  private openedAt = 0;
  private cancelRetry: (() => void) | null = null;
  private cancelTimeout: (() => void) | null = null;
  private cancelPing: (() => void) | null = null;

  constructor(url: string, clock: Clock, protocol?: string) {
    this.url = url;
    this.clock = clock;
    this.protocol = protocol;
    const { host } = new URL(url);
    this.id = `relay:${host}`;
    this.label = host.replace(/:\d+$/, '');
  }

  /* ----------------------------------------------- what each kind of relay does in its own way */

  /** The socket is open. Introduce yourself and listen to `topics`. */
  protected abstract greet(): void;
  /** False when the data makes no sense and the connection should be dropped. */
  protected abstract take(data: ArrayBuffer | string): boolean;
  protected abstract subscribe(topic: string): void;
  protected abstract unsubscribe(topic: string): void;
  protected abstract post(topic: string, packet: Uint8Array): boolean;
  /** Asks for a sign of life. The answer has to end in `alive()`. */
  protected abstract askForLife(): void;
  protected sayGoodbye(): void {}

  /* ------------------------------------------------------------------------------ the bus */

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
    if (this.ready) this.sayGoodbye();
    this.drop();
  }

  listen(topic: string): void {
    if (this.topics.has(topic)) return;
    this.topics.add(topic);
    if (this.ready) this.subscribe(topic);
  }

  unlisten(topic: string): void {
    if (this.topics.delete(topic) && this.ready) this.unsubscribe(topic);
  }

  publish(topic: string, packet: Uint8Array): boolean {
    if (!this.ready || !this.socket || this.socket.bufferedAmount > MAX_BUFFERED) return false;
    return this.post(topic, packet);
  }

  retryNow(): void {
    if (!this.handlers) return;
    this.retryDelay = FIRST_RETRY;
    if (this.cancelRetry) {
      this.cancelRetry();
      this.cancelRetry = null;
      this.connect();
    } else if (this.ready) {
      // The socket may have died while the computer slept. A quick question tells.
      this.ping(5_000);
    }
  }

  /* ---------------------------------------------------------------------- for the relays */

  /** The relay has let us in. */
  protected welcome(): void {
    if (this.ready || !this.socket) return;
    this.alive();
    this.ready = true;
    this.openedAt = this.clock.now();
    this.schedulePing();
    this.handlers?.onChange();
  }

  /** The relay has shown that it still listens. */
  protected alive(): void {
    this.cancelTimeout?.();
    this.cancelTimeout = null;
  }

  protected deliver(topic: string, packet: Uint8Array): void {
    if (this.topics.has(topic)) this.handlers?.onPacket(topic, packet);
  }

  protected write(data: string | Uint8Array): boolean {
    const socket = this.socket;
    if (!socket || socket.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(data as string | Uint8Array<ArrayBuffer>);
      return true;
    } catch {
      return false;
    }
  }

  /** The relay doesn't want us now. Leave it alone for a while. */
  protected turnedAway(): void {
    if (this.socket) this.fail(this.socket, true);
  }

  /* -------------------------------------------------------------------------- the socket */

  private connect(): void {
    let socket: WebSocket;
    try {
      socket = this.protocol ? new WebSocket(this.url, this.protocol) : new WebSocket(this.url);
    } catch {
      this.scheduleRetry();
      return;
    }
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    this.cancelTimeout = this.clock.after(CONNECT_TIMEOUT, () => this.fail(socket));
    socket.onopen = () => {
      if (this.socket === socket) this.greet();
    };
    socket.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
      if (this.socket === socket && !this.take(event.data)) this.fail(socket);
    };
    socket.onclose = () => this.fail(socket);
    socket.onerror = () => this.fail(socket);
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
    this.askForLife();
    this.cancelTimeout ??= this.clock.after(timeout, () => this.fail(socket));
  }

  private fail(socket: WebSocket, turnedAway = false): void {
    if (this.socket !== socket) return;
    const wasReady = this.ready;
    if (turnedAway) this.retryDelay = LAST_RETRY;
    else if (wasReady && this.clock.now() - this.openedAt > 10_000) this.retryDelay = FIRST_RETRY;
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
}
