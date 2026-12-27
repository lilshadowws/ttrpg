import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { fromBase64Url, randomBytes, toBase64Url, toHex, utf8 } from './bytes';
import { realClock, type Clock } from './clock';
import { SocketBus } from './socketBus';

/**
 * The relays of Nostr, an open network where anyone may pass messages on without an account. There are many of them,
 * run by different people, and they answer quickly, so they are good for finding each other.
 *
 * Our packets travel as "ephemeral events": relays hand them to whoever listens at that moment and don't keep them.
 * Every event needs a signature, so each connection makes up a key of its own. It says nothing about the person.
 */

/** A number from the range for events that are not kept. */
const KIND = 21_877;
const SUBSCRIPTION = 'table';
/** No event with one of our packets comes near this size. */
const MAX_TEXT = 256 * 1024;

export class NostrBus extends SocketBus {
  readonly spare = true;
  private readonly secret = schnorr.utils.randomSecretKey();
  private readonly name = toHex(schnorr.getPublicKey(this.secret));
  /** Listens to nothing, but gets an answer, as long as there is no topic yet. */
  private readonly nobody = toHex(randomBytes(16));

  constructor(url: string, clock: Clock = realClock) {
    super(url, clock);
  }

  protected greet(): void {
    this.ask();
  }

  protected subscribe(): void {
    this.ask();
  }

  protected unsubscribe(): void {
    this.ask();
  }

  protected askForLife(): void {
    this.ask();
  }

  /** Says what we listen to. Replaces what was said before, and the relay always confirms it. */
  private ask(): void {
    const topics = this.topics.size > 0 ? [...this.topics] : [this.nobody];
    this.write(JSON.stringify(['REQ', SUBSCRIPTION, { kinds: [KIND], '#x': topics, limit: 0 }]));
  }

  protected post(topic: string, packet: Uint8Array): boolean {
    return this.write(JSON.stringify(['EVENT', this.sign(topic, toBase64Url(packet))]));
  }

  private sign(topic: string, content: string) {
    const event = {
      pubkey: this.name,
      created_at: Math.floor(Date.now() / 1_000),
      kind: KIND,
      tags: [['x', topic]],
      content,
    };
    const { pubkey, created_at, kind, tags } = event;
    const id = sha256(utf8(JSON.stringify([0, pubkey, created_at, kind, tags, content])));
    return { ...event, id: toHex(id), sig: toHex(schnorr.sign(id, this.secret)) };
  }

  protected take(data: ArrayBuffer | string): boolean {
    if (typeof data !== 'string' || data.length > MAX_TEXT) return false;
    let message: unknown;
    try {
      message = JSON.parse(data);
    } catch {
      return false;
    }
    if (!Array.isArray(message)) return false;
    const [type, about, value, reason] = message as unknown[];
    switch (type) {
      case 'EVENT':
        this.receive(value);
        break;
      case 'EOSE':
        this.alive();
        this.welcome();
        break;
      // It ended our subscription, so nothing would arrive any more.
      case 'CLOSED':
        if (about === SUBSCRIPTION) this.turnedAway();
        break;
      // It refused a message: too many, or strangers are not welcome here.
      case 'OK':
        if (value === false && !String(reason).startsWith('duplicate')) this.turnedAway();
        break;
      default:
    }
    return true;
  }

  /** The signature needs no check: only people at our table can make a packet that opens with the key of the room. */
  private receive(event: unknown): void {
    const { tags, content } = (event ?? {}) as { tags?: unknown; content?: unknown };
    if (!Array.isArray(tags) || typeof content !== 'string') return;
    const tag = tags.find((one) => Array.isArray(one) && one[0] === 'x') as unknown[] | undefined;
    const packet = typeof tag?.[1] === 'string' ? fromBase64Url(content) : null;
    if (packet) this.deliver(tag![1] as string, packet);
  }
}
