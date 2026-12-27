import { concat } from './bytes';

/**
 * Delivers messages complete, once and in order over a connection that may lose, repeat or reorder packets, and that
 * may switch from a relay to a direct connection halfway through a message. Works like a small TCP: messages are cut
 * into numbered pieces, the receiver confirms them, and whatever isn't confirmed in time is sent again.
 */
export interface StreamPort {
  now(): number;
  /** Sends one piece. False when the connection can't take it now. The stream then waits for pump(). */
  sendPiece(seq: number, last: boolean, data: Uint8Array): boolean;
  /** Confirms everything before `next`, plus the pieces marked in `later` (bit 0 stands for next + 1). */
  sendAck(next: number, later: Uint8Array): void;
  deliver(message: Uint8Array): void;
  /** The other side breaks the rules, for example with an endless message. */
  violation(reason: string): void;
}

export interface StreamTuning {
  /** Most pieces under way at once. */
  maxWindow: number;
  /** Shortest wait before a piece is sent again. */
  minRetry: number;
}

interface Piece {
  seq: number;
  last: boolean;
  data: Uint8Array;
  sentAt: number;
  tries: number;
  resend: boolean;
}

/** Small enough for every browser's data channel and for the relays. */
export const PIECE_SIZE = 8 * 1024;
const FIRST_WINDOW = 8;
const SMALLEST_WINDOW = 2;
const ACK_DELAY = 20;
const FIRST_RETRY = 1_000;
const LONGEST_RETRY = 8_000;
/** How far ahead of a gap pieces are kept. The sender's window is always smaller. */
const MAX_AHEAD = 512;
const ACK_BYTES = 32;

export class ReliableStream {
  private readonly port: StreamPort;
  private readonly maxMessage: number;
  private tuning: StreamTuning = { maxWindow: 12, minRetry: 600 };

  private waiting: Piece[] = [];
  private readonly flight = new Map<number, Piece>();
  private nextSeq = 0;
  private window = FIRST_WINDOW;
  private threshold = Infinity;
  private smoothed = 0;
  private variation = 0;
  private backoff = 1;
  private progressAt = 0;
  private blocked = false;

  private expected = 0;
  private readonly early = new Map<number, { last: boolean; data: Uint8Array }>();
  private parts: Uint8Array[] = [];
  private partsSize = 0;
  private unconfirmed = 0;
  private ackAt = Infinity;

  constructor(port: StreamPort, maxMessage: number) {
    this.port = port;
    this.maxMessage = maxMessage;
  }

  /** Bytes that the other side has not confirmed yet. */
  get backlog(): number {
    let bytes = 0;
    for (const piece of this.flight.values()) bytes += piece.data.length;
    for (const piece of this.waiting) bytes += piece.data.length;
    return bytes;
  }

  /** Pieces that have not been sent even once. */
  get waitingCount(): number {
    return this.waiting.length;
  }

  get idle(): boolean {
    return this.flight.size === 0 && this.waiting.length === 0;
  }

  /** How many times in a row the oldest piece had to be sent again. A sign that the path is gone. */
  get stalls(): number {
    return Math.log2(this.backoff);
  }

  tune(tuning: StreamTuning): void {
    this.tuning = tuning;
    this.window = Math.min(this.window, tuning.maxWindow);
  }

  send(message: Uint8Array): void {
    let at = 0;
    do {
      const data = message.subarray(at, at + PIECE_SIZE);
      at += PIECE_SIZE;
      this.waiting.push({
        seq: this.nextSeq++,
        last: at >= message.length,
        data,
        sentAt: 0,
        tries: 0,
        resend: false,
      });
    } while (at < message.length);
    this.pump();
  }

  /** Sends what fits. Called when there is something new, or when the connection has room again. */
  pump(): void {
    this.blocked = false;
    for (const piece of this.flight.values()) {
      if (!piece.resend) continue;
      if (!this.transmit(piece)) return;
    }
    let sent = 0;
    while (sent < this.waiting.length && this.flight.size < this.window) {
      const piece = this.waiting[sent];
      if (this.flight.size === 0) this.progressAt = this.port.now();
      if (!this.transmit(piece)) break;
      this.flight.set(piece.seq, piece);
      sent++;
    }
    if (sent > 0) this.waiting = this.waiting.slice(sent);
  }

  private transmit(piece: Piece): boolean {
    if (!this.port.sendPiece(piece.seq, piece.last, piece.data)) {
      this.blocked = true;
      return false;
    }
    piece.sentAt = this.port.now();
    piece.tries++;
    piece.resend = false;
    return true;
  }

  onAck(next: number, later: Uint8Array): void {
    // A confirmation for something that was never sent can only come from a broken peer.
    if (next > this.nextSeq) return;
    const now = this.port.now();
    let newest = next - 1;
    for (let i = later.length * 8 - 1; i >= 0; i--) {
      if (later[i >> 3] & (1 << (i & 7))) {
        newest = next + 1 + i;
        break;
      }
    }
    let confirmed = 0;
    for (const [seq, piece] of this.flight) {
      if (seq > newest) break;
      const index = seq - next - 1;
      if (seq < next || (index >= 0 && later[index >> 3] & (1 << (index & 7)))) {
        this.flight.delete(seq);
        confirmed++;
        if (piece.tries === 1) this.measure(now - piece.sentAt);
      }
    }
    if (confirmed > 0) {
      this.progressAt = now;
      this.backoff = 1;
      this.window = Math.min(
        this.tuning.maxWindow,
        this.window + (this.window < this.threshold ? confirmed : confirmed / this.window),
      );
    }
    // Three newer pieces have arrived but this one hasn't, so it is lost rather than late.
    const patience = Math.max(this.smoothed, 40);
    for (const piece of this.flight.values()) {
      if (piece.seq > newest - 3) break;
      if (!piece.resend && now - piece.sentAt > patience) piece.resend = true;
    }
    this.pump();
  }

  private measure(sample: number): void {
    if (this.smoothed === 0) {
      this.smoothed = Math.max(1, sample);
      this.variation = sample / 2;
      return;
    }
    this.variation = 0.75 * this.variation + 0.25 * Math.abs(this.smoothed - sample);
    this.smoothed = 0.875 * this.smoothed + 0.125 * sample;
  }

  private get retryAfter(): number {
    const base = this.smoothed === 0 ? FIRST_RETRY : this.smoothed + 4 * this.variation + ACK_DELAY;
    return Math.min(LONGEST_RETRY, Math.max(this.tuning.minRetry, base) * this.backoff);
  }

  onPiece(seq: number, last: boolean, data: Uint8Array): void {
    if (seq < this.expected || this.early.has(seq)) {
      this.confirmNow();
      return;
    }
    if (seq >= this.expected + MAX_AHEAD) return;
    if (seq > this.expected) {
      this.early.set(seq, { last, data });
      this.confirmNow();
      return;
    }
    const hadGap = this.early.size > 0;
    let piece: { last: boolean; data: Uint8Array } | undefined = { last, data };
    const complete: Uint8Array[] = [];
    while (piece) {
      this.early.delete(this.expected);
      this.expected++;
      this.parts.push(piece.data);
      this.partsSize += piece.data.length;
      if (this.partsSize > this.maxMessage) {
        this.parts = [];
        this.port.violation('message too large');
        return;
      }
      if (piece.last) {
        complete.push(this.parts.length === 1 ? this.parts[0] : concat(...this.parts));
        this.parts = [];
        this.partsSize = 0;
      }
      piece = this.early.get(this.expected);
    }
    this.unconfirmed++;
    if (hadGap || this.unconfirmed >= 2) this.confirmNow();
    else this.ackAt = Math.min(this.ackAt, this.port.now() + ACK_DELAY);
    // Last, because what a message sets off may end the connection.
    for (const message of complete) this.port.deliver(message);
  }

  private confirmNow(): void {
    this.unconfirmed = 0;
    this.ackAt = Infinity;
    let highest = -1;
    for (const seq of this.early.keys()) highest = Math.max(highest, seq - this.expected - 1);
    const later = new Uint8Array(Math.min(ACK_BYTES, (Math.max(-1, highest) + 8) >> 3));
    for (const seq of this.early.keys()) {
      const index = seq - this.expected - 1;
      if (index >> 3 < later.length) later[index >> 3] |= 1 << (index & 7);
    }
    this.port.sendAck(this.expected, later);
  }

  /** The connection moved to another path. After a broken path, everything under way is sent again at once. */
  pathChanged(broken: boolean): void {
    this.smoothed = 0;
    this.variation = 0;
    this.backoff = 1;
    this.window = Math.min(FIRST_WINDOW, this.tuning.maxWindow);
    this.threshold = Infinity;
    this.progressAt = this.port.now();
    if (broken) {
      for (const piece of this.flight.values()) piece.resend = true;
      if (this.expected > 0) this.confirmNow();
    }
    this.pump();
  }

  /** When tick() has something to do next. */
  get wakeAt(): number {
    let at = this.ackAt;
    if (this.flight.size > 0) at = Math.min(at, this.progressAt + this.retryAfter);
    if (this.blocked) at = Math.min(at, this.port.now() + 50);
    return at;
  }

  tick(): void {
    const now = this.port.now();
    if (now >= this.ackAt) this.confirmNow();
    if (this.flight.size > 0 && now >= this.progressAt + this.retryAfter) {
      const [oldest] = this.flight.values();
      if (oldest && !oldest.resend) oldest.resend = true;
      this.threshold = Math.max(SMALLEST_WINDOW, this.window / 2);
      this.window = this.threshold;
      this.backoff = Math.min(this.backoff * 2, 16);
      this.progressAt = now;
      this.pump();
    } else if (this.blocked) {
      this.pump();
    }
  }
}
