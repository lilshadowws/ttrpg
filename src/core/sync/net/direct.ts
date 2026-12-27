import type { Clock } from './clock';
import type { Path } from './path';

/**
 * A direct connection between two browsers, over WebRTC. The two sides need a few messages to find each other,
 * which travel over the link that already exists through a relay. When it can't be made, for example behind a strict
 * company network, play simply goes on over the relay, and another attempt follows later.
 */
export interface DirectSignal {
  /** Number of the attempt, so that leftovers of an old one are ignored. */
  attempt: number;
  description?: { type: 'offer' | 'answer'; sdp: string };
  candidates?: RTCIceCandidateInit[];
  /** This browser can't do it at all. */
  unavailable?: true;
}

export interface DirectOptions {
  /** The player's side calls, the host's side answers. */
  role: 'caller' | 'answerer';
  iceServers: RTCIceServer[];
  clock: Clock;
  signal(signal: DirectSignal): void;
  onFrame(frame: Uint8Array): void;
  /** The path came up or went down, or has room again. */
  onChange(path: Path | null): void;
  onRoom(): void;
  /** For tests. */
  createConnection?: (configuration: RTCConfiguration) => RTCPeerConnection;
}

const ATTEMPT_TIMEOUT = 25_000;
/** Waits between attempts. The last one repeats. */
const RETRY_AFTER = [2_000, 8_000, 30_000, 120_000, 300_000];
/** Unsent bytes above which the channel counts as full. */
const FULL = 512 * 1024;
const ROOM_AGAIN = 128 * 1024;
/** A live drag is worthless once it has waited behind this much data. */
const FULL_FOR_FAST = 64 * 1024;
/** Candidates arrive in quick succession, so they are sent in small groups. */
const CANDIDATE_DELAY = 60;

export const directSupported = (): boolean => typeof RTCPeerConnection !== 'undefined';

export class DirectConnector {
  private readonly options: DirectOptions;
  private attempt = 0;
  private failures = 0;
  private current: Attempt | null = null;
  private cancelRetry: (() => void) | null = null;
  private stopped = false;
  /** The other browser can't do direct connections. */
  private pointless = false;

  constructor(options: DirectOptions) {
    this.options = options;
  }

  private get possible(): boolean {
    return (
      !this.stopped &&
      !this.pointless &&
      (this.options.createConnection !== undefined || directSupported())
    );
  }

  /** Starts an attempt. Only the caller does this. */
  start(): void {
    if (this.options.role !== 'caller' || !this.possible || this.current) return;
    this.cancelRetry?.();
    this.cancelRetry = null;
    this.attempt++;
    void this.open(this.attempt).call();
  }

  /** Tries again now, because the network changed. */
  retryNow(): void {
    if (this.options.role !== 'caller' || !this.possible) return;
    if (this.current?.open) return;
    this.failures = 0;
    this.current?.close();
    this.current = null;
    this.start();
  }

  /** The heartbeat found out that nothing arrives any more, before the browser noticed. */
  giveUp(): void {
    if (this.current) this.lost(this.current);
  }

  handle(signal: DirectSignal): void {
    if (this.stopped || !Number.isInteger(signal.attempt)) return;
    if (signal.unavailable) {
      if (signal.attempt === this.attempt) {
        this.pointless = true;
        this.current?.close();
        this.current = null;
      }
      return;
    }
    if (
      this.options.role === 'answerer' &&
      signal.description?.type === 'offer' &&
      signal.attempt > this.attempt
    ) {
      this.attempt = signal.attempt;
      const old = this.current;
      this.current = null;
      old?.close();
      if (old?.open) this.options.onChange(null);
      if (!this.possible) {
        this.options.signal({ attempt: signal.attempt, unavailable: true });
        return;
      }
      this.open(signal.attempt);
    }
    if (signal.attempt === this.attempt) this.current?.handle(signal);
  }

  stop(): void {
    this.stopped = true;
    this.cancelRetry?.();
    this.cancelRetry = null;
    this.current?.close();
    this.current = null;
  }

  private open(number: number): Attempt {
    const attempt = new Attempt(number, this.options, {
      opened: () => {
        if (this.current !== attempt) return;
        this.failures = 0;
        this.options.onChange(attempt);
      },
      lost: () => this.lost(attempt),
    });
    this.current = attempt;
    return attempt;
  }

  private lost(attempt: Attempt): void {
    if (this.current !== attempt) return;
    const wasOpen = attempt.open;
    this.current = null;
    attempt.close();
    if (wasOpen) this.options.onChange(null);
    if (this.options.role !== 'caller' || !this.possible) return;
    const wait = wasOpen ? 500 : RETRY_AFTER[Math.min(this.failures++, RETRY_AFTER.length - 1)];
    this.cancelRetry?.();
    this.cancelRetry = this.options.clock.after(wait, () => {
      this.cancelRetry = null;
      this.start();
    });
  }
}

interface AttemptEvents {
  opened(): void;
  lost(): void;
}

class Attempt implements Path {
  readonly id = 'direct';
  readonly kind = 'direct';
  readonly label = 'direct connection';
  open = false;

  private readonly number: number;
  private readonly options: DirectOptions;
  private readonly events: AttemptEvents;
  private readonly connection: RTCPeerConnection;
  private main: RTCDataChannel | null = null;
  private fast: RTCDataChannel | null = null;
  private closed = false;
  private described = false;
  private early: RTCIceCandidateInit[] = [];
  private outgoing: RTCIceCandidateInit[] = [];
  private cancelCandidates: (() => void) | null = null;
  private cancelTimeout: () => void;

  constructor(number: number, options: DirectOptions, events: AttemptEvents) {
    this.number = number;
    this.options = options;
    this.events = events;
    const configuration: RTCConfiguration = { iceServers: options.iceServers };
    this.connection =
      options.createConnection?.(configuration) ?? new RTCPeerConnection(configuration);
    this.connection.onicecandidate = (event) => {
      if (event.candidate) this.queueCandidate(event.candidate.toJSON());
    };
    this.connection.onconnectionstatechange = () => {
      const state = this.connection.connectionState;
      if (state === 'failed' || state === 'closed') this.fail();
    };
    this.connection.ondatachannel = (event) => this.adopt(event.channel);
    this.cancelTimeout = options.clock.after(ATTEMPT_TIMEOUT, () => {
      if (!this.open) this.fail();
    });
  }

  get up(): boolean {
    return this.open && this.main?.readyState === 'open';
  }

  async call(): Promise<void> {
    try {
      this.adopt(this.connection.createDataChannel('main', { ordered: true }));
      this.adopt(this.connection.createDataChannel('fast', { ordered: false, maxRetransmits: 0 }));
      await this.connection.setLocalDescription();
      this.describe();
    } catch {
      this.fail();
    }
  }

  handle(signal: DirectSignal): void {
    void this.take(signal).catch(() => this.fail());
  }

  private async take(signal: DirectSignal): Promise<void> {
    if (this.closed) return;
    if (signal.description) {
      await this.connection.setRemoteDescription(signal.description);
      if (signal.description.type === 'offer') {
        await this.connection.setLocalDescription();
        this.describe();
      }
      this.described = true;
      for (const candidate of this.early.splice(0)) await this.addCandidate(candidate);
    }
    for (const candidate of signal.candidates ?? []) {
      if (this.described) await this.addCandidate(candidate);
      else this.early.push(candidate);
    }
  }

  private async addCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    try {
      await this.connection.addIceCandidate(candidate);
    } catch {
      // One unusable address is no reason to give up on the others.
    }
  }

  private describe(): void {
    const description = this.connection.localDescription;
    if (this.closed || !description) return;
    this.options.signal({
      attempt: this.number,
      description: { type: description.type as 'offer' | 'answer', sdp: description.sdp },
    });
  }

  private queueCandidate(candidate: RTCIceCandidateInit): void {
    if (this.closed) return;
    this.outgoing.push(candidate);
    this.cancelCandidates ??= this.options.clock.after(CANDIDATE_DELAY, () => {
      this.cancelCandidates = null;
      this.options.signal({ attempt: this.number, candidates: this.outgoing.splice(0) });
    });
  }

  private adopt(channel: RTCDataChannel): void {
    channel.binaryType = 'arraybuffer';
    if (channel.label === 'fast') this.fast = channel;
    else this.main = channel;
    channel.onmessage = (event: MessageEvent<ArrayBuffer | string>) => {
      if (typeof event.data !== 'string' && !this.closed)
        this.options.onFrame(new Uint8Array(event.data));
    };
    if (channel.label === 'fast') return;
    channel.bufferedAmountLowThreshold = ROOM_AGAIN;
    channel.onbufferedamountlow = () => this.options.onRoom();
    channel.onclose = () => this.fail();
    const opened = () => {
      if (this.closed || this.open) return;
      this.open = true;
      this.cancelTimeout();
      this.events.opened();
    };
    channel.onopen = opened;
    if (channel.readyState === 'open') opened();
  }

  send(frame: Uint8Array, fast: boolean): boolean {
    const main = this.main;
    if (!main || main.readyState !== 'open') return false;
    const channel = fast && this.fast?.readyState === 'open' ? this.fast : main;
    if (main.bufferedAmount + channel.bufferedAmount > (fast ? FULL_FOR_FAST : FULL)) return false;
    try {
      channel.send(frame as Uint8Array<ArrayBuffer>);
      return true;
    } catch {
      return false;
    }
  }

  private fail(): void {
    if (!this.closed) this.events.lost();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.cancelTimeout();
    this.cancelCandidates?.();
    for (const channel of [this.main, this.fast]) {
      if (channel)
        channel.onopen = channel.onclose = channel.onmessage = channel.onbufferedamountlow = null;
    }
    this.connection.onicecandidate = null;
    this.connection.onconnectionstatechange = null;
    this.connection.ondatachannel = null;
    this.connection.close();
  }
}
