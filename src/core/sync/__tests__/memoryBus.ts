import type { Bus, BusHandlers } from '../net/bus';
import type { FakeClock } from '../net/__tests__/fakeClock';

/** Relays that live in the test, with every kind of trouble a real network has. */
export class Hub {
  loss = 0;
  delay = 30;
  jitter = 0;
  repeat = 0;
  packets = 0;
  bytes = 0;
  readonly packetsBy = new Map<string, number>();
  readonly clock: FakeClock;
  readonly random: () => number;
  readonly buses = new Set<MemoryBus>();

  constructor(clock: FakeClock, random: () => number) {
    this.clock = clock;
    this.random = random;
  }

  bus(name = 'one'): MemoryBus {
    const bus = new MemoryBus(this, name);
    this.buses.add(bus);
    return bus;
  }
}

export class MemoryBus implements Bus {
  readonly id: string;
  readonly kind = 'relay';
  readonly label: string;
  /** Relays called "spare …" are only there for introductions. */
  readonly spare: boolean;
  private readonly hub: Hub;
  private readonly name: string;
  private readonly topics = new Set<string>();
  private handlers: BusHandlers | null = null;
  private connected = true;

  constructor(hub: Hub, name: string) {
    this.hub = hub;
    this.name = name;
    this.id = `relay:${name}`;
    this.label = name;
    this.spare = name.startsWith('spare');
  }

  get up(): boolean {
    return this.handlers !== null && this.connected;
  }

  /** Pulls the plug, or puts it back in. */
  plug(connected: boolean): void {
    this.connected = connected;
    this.handlers?.onChange();
  }

  /** The connection looks fine, but nothing gets through any more. */
  deaf = false;

  start(handlers: BusHandlers): void {
    this.handlers = handlers;
    this.hub.clock.after(20, () => this.handlers?.onChange());
  }

  stop(): void {
    this.handlers = null;
    this.topics.clear();
  }

  listen(topic: string): void {
    this.topics.add(topic);
  }

  unlisten(topic: string): void {
    this.topics.delete(topic);
  }

  publish(topic: string, packet: Uint8Array): boolean {
    if (!this.up) return false;
    const { hub } = this;
    hub.packets++;
    hub.packetsBy.set(this.name, (hub.packetsBy.get(this.name) ?? 0) + 1);
    hub.bytes += packet.length;
    if (this.deaf) return true;
    const copy = packet.slice();
    for (const other of hub.buses) {
      if (other === this || other.name !== this.name) continue;
      if (hub.random() < hub.loss) continue;
      const times = hub.random() < hub.repeat ? 2 : 1;
      for (let i = 0; i < times; i++) {
        hub.clock.after(hub.delay + hub.random() * hub.jitter, () => {
          if (other.up && !other.deaf && other.topics.has(topic))
            other.handlers?.onPacket(topic, copy);
        });
      }
    }
    return true;
  }

  retryNow(): void {}
}
