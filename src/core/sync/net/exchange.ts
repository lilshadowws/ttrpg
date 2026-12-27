import type { Bus } from './bus';
import type { Clock } from './clock';
import type { Path } from './path';

/**
 * All relays and the browser's own channel, used as one. A room is on every one of them at the same time,
 * so a table works as long as the host and a player can both reach any single one.
 */
export type PacketHandler = (packet: Uint8Array, bus: Bus) => void;

/** The public relays are shared with strangers, so each gets a polite share: a burst, then a steady trickle. */
const BURST = 60;
const PER_SECOND = 30;
/** The relays that are only there for introductions get less. */
const SPARE_PER_SECOND = 12;

export class Exchange {
  readonly buses: Bus[] = [];
  private readonly clock: Clock;
  private readonly topics = new Map<string, PacketHandler>();
  private readonly listeners = new Set<() => void>();
  private readonly budgets = new Map<Bus, { tokens: number; at: number }>();
  private running = false;

  constructor(buses: Bus[], clock: Clock) {
    this.clock = clock;
    for (const bus of buses) this.add(bus);
  }

  /** Adds a way to be found. Used when a table that was only on this computer goes online. */
  add(bus: Bus): void {
    if (this.buses.some((known) => known.id === bus.id)) return;
    this.buses.push(bus);
    if (this.running) this.startBus(bus);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    for (const bus of [...this.buses]) this.startBus(bus);
  }

  private startBus(bus: Bus): void {
    for (const topic of this.topics.keys()) bus.listen(topic);
    bus.start({
      onPacket: (topic, packet) => this.topics.get(topic)?.(packet, bus),
      onChange: () => this.changed(),
    });
  }

  stop(): void {
    this.running = false;
    this.topics.clear();
    this.listeners.clear();
    for (const bus of this.buses) bus.stop();
  }

  listen(topic: string, handler: PacketHandler): () => void {
    this.topics.set(topic, handler);
    for (const bus of this.buses) bus.listen(topic);
    return () => {
      if (this.topics.get(topic) !== handler) return;
      this.topics.delete(topic);
      for (const bus of this.buses) bus.unlisten(topic);
    };
  }

  /** Sends to one bus, or to all that are up. Returns how many took it. */
  publish(topic: string, packet: Uint8Array, only?: Bus): number {
    let sent = 0;
    for (const bus of only ? [only] : this.buses) {
      if (bus.up && this.spend(bus) && bus.publish(topic, packet)) sent++;
    }
    return sent;
  }

  private spend(bus: Bus): boolean {
    if (bus.kind === 'tab') return true;
    const now = this.clock.now();
    let budget = this.budgets.get(bus);
    if (!budget) this.budgets.set(bus, (budget = { tokens: BURST, at: now }));
    const perSecond = bus.spare ? SPARE_PER_SECOND : PER_SECOND;
    budget.tokens = Math.min(BURST, budget.tokens + ((now - budget.at) / 1_000) * perSecond);
    budget.at = now;
    if (budget.tokens < 1) return false;
    budget.tokens--;
    return true;
  }

  /** A path for a link that runs over one bus. `header` goes in front of every frame. */
  path(bus: Bus, topic: string, header: Uint8Array): Path {
    return {
      id: bus.id,
      kind: bus.kind,
      label: bus.label,
      spare: bus.spare,
      get up() {
        return bus.up;
      },
      send: (frame, fast) => {
        // Live drags must not use up what the important messages need.
        if (fast && !this.hasRoom(bus)) return false;
        const packet = new Uint8Array(header.length + frame.length);
        packet.set(header);
        packet.set(frame, header.length);
        return this.publish(topic, packet, bus) > 0;
      },
    };
  }

  private hasRoom(bus: Bus): boolean {
    const budget = this.budgets.get(bus);
    return !budget || budget.tokens > BURST / 3;
  }

  get up(): Bus[] {
    return this.buses.filter((bus) => bus.up);
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }

  retryNow(): void {
    for (const bus of this.buses) bus.retryNow();
  }
}
