import { concat, fromUtf8, randomBytes, toHex, utf8 } from './bytes';
import { realClock, type Clock } from './clock';
import { SocketBus } from './socketBus';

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

export class MqttBus extends SocketBus {
  readonly spare = false;
  private readonly server: MqttServer;
  private readonly parser = new PacketParser((type, flags, body) =>
    this.receive(type, flags, body),
  );
  private nextPacketId = 1;

  constructor(server: MqttServer, clock: Clock = realClock) {
    super(server.url, clock, 'mqtt');
    this.server = server;
  }

  protected greet(): void {
    this.parser.reset();
    const { username, password } = this.server;
    const flags = 0x02 | (username !== undefined ? 0x80 : 0) | (password !== undefined ? 0x40 : 0);
    this.packet(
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
  }

  protected take(data: ArrayBuffer | string): boolean {
    return typeof data === 'string' || this.parser.push(new Uint8Array(data));
  }

  protected subscribe(...topics: string[]): void {
    this.packet(
      Packet.Subscribe,
      2,
      concat(this.packetId(), ...topics.map((topic) => concat(text(topic), Uint8Array.of(0)))),
    );
  }

  protected unsubscribe(topic: string): void {
    this.packet(Packet.Unsubscribe, 2, concat(this.packetId(), text(topic)));
  }

  protected post(topic: string, packet: Uint8Array): boolean {
    return this.packet(Packet.Publish, 0, concat(text(topic), packet));
  }

  protected askForLife(): void {
    this.packet(Packet.PingReq, 0);
  }

  protected override sayGoodbye(): void {
    this.packet(Packet.Disconnect, 0);
  }

  private receive(type: number, flags: number, body: Uint8Array): void {
    switch (type) {
      case Packet.ConnAck: {
        if (body.length < 2 || body[1] !== 0) {
          this.turnedAway();
          return;
        }
        if (this.topics.size > 0) this.subscribe(...this.topics);
        this.welcome();
        return;
      }
      case Packet.Publish: {
        if (body.length < 2) return;
        const length = (body[0] << 8) | body[1];
        // Only the lowest delivery level is used, but a relay that adds a packet id is no reason to fail.
        const start = 2 + length + (flags & 0x06 ? 2 : 0);
        if (start > body.length) return;
        this.deliver(fromUtf8(body.subarray(2, 2 + length)), body.slice(start));
        return;
      }
      case Packet.PingResp: {
        this.alive();
        return;
      }
      default:
        return;
    }
  }

  private packetId(): Uint8Array {
    const id = this.nextPacketId;
    this.nextPacketId = id >= 0xffff ? 1 : id + 1;
    return Uint8Array.of(id >> 8, id & 0xff);
  }

  private packet(type: number, flags: number, body: Uint8Array = new Uint8Array(0)): boolean {
    const head = [(type << 4) | flags];
    let left = body.length;
    do {
      const digit = left % 128;
      left = Math.floor(left / 128);
      head.push(left > 0 ? digit | 0x80 : digit);
    } while (left > 0);
    return this.write(concat(Uint8Array.from(head), body));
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
