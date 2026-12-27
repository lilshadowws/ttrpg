/**
 * A bus is a place where the players and the host can find each other: a public relay or, for windows in the same
 * browser, the browser itself. It delivers small encrypted packets to everyone who listens to a topic,
 * and gives no promises. Packets may get lost, arrive twice or change order. The link on top deals with that.
 */
export interface Bus {
  /** Stable for the lifetime of the bus, for example 'relay:broker.emqx.io'. */
  readonly id: string;
  readonly kind: 'relay' | 'tab';
  /** What a person can be told about it, for example 'broker.emqx.io'. */
  readonly label: string;
  /** Good for finding each other. It carries the messages of a game only while nothing else works. */
  readonly spare?: boolean;
  /** True while packets can be sent. */
  readonly up: boolean;
  start(handlers: BusHandlers): void;
  stop(): void;
  listen(topic: string): void;
  unlisten(topic: string): void;
  /** False when the packet could not be handed over. */
  publish(topic: string, packet: Uint8Array): boolean;
  /** Skips the wait before the next attempt, for example when the computer wakes up. */
  retryNow(): void;
}

export interface BusHandlers {
  onPacket(topic: string, packet: Uint8Array): void;
  onChange(): void;
}

interface TabPacket {
  topic: string;
  packet: Uint8Array;
}

/** Connects windows of the same browser without any network. */
export class TabBus implements Bus {
  readonly id = 'tab';
  readonly kind = 'tab';
  readonly label = 'this browser';
  private channel: BroadcastChannel | null = null;
  private readonly topics = new Set<string>();
  private readonly name: string;

  constructor(name = 'tabletop-online') {
    this.name = name;
  }

  static get supported(): boolean {
    return typeof BroadcastChannel !== 'undefined';
  }

  get up(): boolean {
    return this.channel !== null;
  }

  start(handlers: BusHandlers): void {
    if (this.channel || !TabBus.supported) return;
    this.channel = new BroadcastChannel(this.name);
    this.channel.onmessage = (event: MessageEvent<TabPacket>) => {
      const data = event.data;
      if (data && this.topics.has(data.topic) && data.packet instanceof Uint8Array) {
        handlers.onPacket(data.topic, data.packet);
      }
    };
    handlers.onChange();
  }

  stop(): void {
    this.channel?.close();
    this.channel = null;
    this.topics.clear();
  }

  listen(topic: string): void {
    this.topics.add(topic);
  }

  unlisten(topic: string): void {
    this.topics.delete(topic);
  }

  publish(topic: string, packet: Uint8Array): boolean {
    if (!this.channel) return false;
    this.channel.postMessage({ topic, packet } satisfies TabPacket);
    return true;
  }

  retryNow(): void {}
}
