import { canPerform, completeAction, reduce } from '../session/engine';
import type {
  ActionInput,
  DispatchResult,
  EventInput,
  Id,
  SessionAction,
  SessionBackend,
  SessionEvent,
  SessionState,
  Verdict,
  Viewer,
} from '../session/types';
import { refuse } from '../session/types';
import { canSee } from '../session/visibility';
import type { AssetId } from '../storage/assets';
import { apply, type Delta } from './delta';
import { allowedWhilePaused } from './host';
import { realClock, type Clock } from './net/clock';
import { dial } from './net/contact';
import type { KeyPair } from './net/crypto';
import type { DirectOptions } from './net/direct';
import type { Exchange } from './net/exchange';
import type { Link, LinkEnd, LinkStatus } from './net/link';
import type { RoomKeys } from './net/roomKeys';
import {
  isRecord,
  type FastEvent,
  type Goodbye,
  type Refusal,
  type TableInfo,
  type ToHost,
} from './protocol';
import { FileTransfer, type FilePeer, type FileStore } from './transfer';

/* ----------------------------------------------------------------- session */

/** How a client backend reaches the host. */
interface Uplink {
  sendAction(action: SessionAction): void;
  sendEvent(event: SessionEvent): void;
  leave(): void;
}

/**
 * The table as one player sees it. Holds the redacted copy that the host sent, shows the player's own actions at once,
 * and lets the host's answer correct them. Never saves the session: the copy is incomplete on purpose.
 */
export class ClientBackend implements SessionBackend {
  readonly kind = 'client';
  /** What the host said last. */
  private confirmed: SessionState;
  /** The same with our own unanswered actions on top. */
  private shown: SessionState;
  private viewer: Viewer;
  private pending: SessionAction[] = [];
  private readonly answers = new Map<Id, (verdict: Verdict) => void>();
  private readonly listeners = new Set<() => void>();
  private readonly eventListeners = new Set<(event: SessionEvent) => void>();
  private readonly uplink: Uplink;
  private closed = false;

  constructor(state: SessionState, viewer: Viewer, uplink: Uplink) {
    this.confirmed = this.shown = state;
    this.viewer = viewer;
    this.uplink = uplink;
  }

  getState(): SessionState {
    return this.shown;
  }

  /** Without the player's own unanswered actions. What to save when their character goes home. */
  getConfirmed(): SessionState {
    return this.confirmed;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getViewer(): Viewer {
    return this.viewer;
  }

  async dispatch(input: ActionInput): Promise<DispatchResult> {
    if (this.closed) return refuse('You have left this table.');
    const action = completeAction({ ...input, actorId: this.viewer.id }, this.viewer.id);
    if (this.shown.phase === 'paused' && !allowedWhilePaused(action.type))
      return refuse('The game master asked everyone to wait.');
    const allowed = canPerform(this.shown, this.viewer.id, action);
    if (!allowed.ok) return allowed;
    const answer = new Promise<Verdict>((resolve) => this.answers.set(action.id, resolve));
    this.pending.push(action);
    const next = predict(this.shown, action);
    if (next !== this.shown) {
      this.shown = next;
      this.notify();
    }
    this.uplink.sendAction(action);
    return answer;
  }

  sendEvent(event: EventInput): void {
    if (this.closed || this.viewer.role === 'spectator') return;
    const full: SessionEvent = { ...event, from: this.viewer.id };
    this.emit(full);
    this.uplink.sendEvent(full);
  }

  /** A message from someone else at the table. */
  emit(event: SessionEvent): void {
    if (!canSee(event.to, this.viewer) && event.from !== this.viewer.id) return;
    for (const listener of [...this.eventListeners]) listener(event);
  }

  onEvent(listener: (event: SessionEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  /** A complete copy from the host, after joining or coming back. Returns what still has to be sent. */
  restart(state: SessionState, viewer: Viewer, done: readonly Id[]): readonly SessionAction[] {
    this.confirmed = state;
    this.viewer = viewer;
    this.settle(done, { ok: true });
    this.predictAll();
    return this.pending;
  }

  /** A change from the host. False when it doesn't fit our copy. */
  patch(delta: Delta | undefined, done: readonly Id[]): boolean {
    if (delta) {
      try {
        this.confirmed = apply(this.confirmed, delta);
      } catch {
        return false;
      }
    }
    this.settle(done, { ok: true });
    this.predictAll();
    return true;
  }

  denied(id: Id, reason: string): void {
    this.settle([id], refuse(reason));
    this.predictAll();
  }

  private settle(ids: readonly Id[], verdict: Verdict): void {
    if (ids.length === 0) return;
    this.pending = this.pending.filter((action) => !ids.includes(action.id));
    for (const id of ids) {
      this.answers.get(id)?.(verdict);
      this.answers.delete(id);
    }
  }

  private predictAll(): void {
    const next = this.pending.reduce(predict, this.confirmed);
    if (next === this.shown) return;
    this.shown = next;
    this.notify();
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const answer of this.answers.values()) answer(refuse('You have left this table.'));
    this.answers.clear();
    this.pending = [];
    this.uplink.leave();
    this.listeners.clear();
    this.eventListeners.clear();
  }
}

/** The likely result of an action. The host's answer replaces it, so a wrong guess does no harm. */
function predict(state: SessionState, action: SessionAction): SessionState {
  try {
    return reduce(state, action);
  } catch {
    return state;
  }
}

/* -------------------------------------------------------------- connection */

export interface GuestProfile {
  name: string;
  color: string;
  as: 'player' | 'spectator';
}

export interface GuestOptions {
  exchange: Exchange;
  keys: RoomKeys;
  /** This person's lasting key. The host knows them by it. */
  identity: KeyPair;
  /** Fingerprint of the host's key, when it is known. */
  expectHost?: string;
  profile: GuestProfile;
  iceServers: RTCIceServer[] | null;
  files: FileStore;
  clock?: Clock;
  createConnection?: DirectOptions['createConnection'];
  /** The player is in. The backend is ready to be shown. */
  onEnter(backend: ClientBackend, hostId: string): void;
}

export type GuestPhase =
  /** Looking for the host. `reachable` is false while not even a relay answers. */
  | { at: 'calling'; reachable: boolean }
  /** The host was found, and the first copy of the table is on its way. */
  | { at: 'entering' }
  /** The game master decides whether to open the door. */
  | { at: 'waiting'; table: TableInfo }
  | { at: 'in' }
  /** Was in, and is looking for the way back. */
  | { at: 'lost'; reachable: boolean; reason: 'connection' | 'host' }
  | { at: 'ended'; why: EndReason };

export type EndReason = Refusal | Exclude<Goodbye, 'away'> | 'newer-app' | 'older-app' | 'impostor';

/** One person's way to a table: finds the host, comes in, and finds the way back whenever the connection breaks. */
export class GuestConnection {
  private readonly options: GuestOptions;
  private readonly clock: Clock;
  private readonly files: FileTransfer;
  private readonly listeners = new Set<() => void>();
  private current: GuestPhase = { at: 'calling', reachable: true };
  private link: Link | null = null;
  private hostId: string | null = null;
  private hangUp: (() => void) | null = null;
  private stopWatching: () => void;
  private cancelRedial: (() => void) | null = null;
  private lostBecause: 'connection' | 'host' = 'connection';
  private resyncing = false;
  backend: ClientBackend | null = null;

  constructor(options: GuestOptions) {
    this.options = options;
    this.clock = options.clock ?? realClock;
    this.files = new FileTransfer(options.files, this.clock);
    this.hostId = options.expectHost ?? null;
    options.exchange.start();
    this.stopWatching = options.exchange.onChange(() => this.reachabilityChanged());
    this.call();
  }

  get phase(): GuestPhase {
    return this.current;
  }

  get status(): LinkStatus | null {
    return this.link?.status ?? null;
  }

  /** Called when the phase or the quality of the connection changes. */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }

  private setPhase(phase: GuestPhase): void {
    this.current = phase;
    this.changed();
  }

  private get reachable(): boolean {
    return this.options.exchange.up.length > 0;
  }

  private reachabilityChanged(): void {
    const { at } = this.current;
    if (at === 'calling') this.setPhase({ at, reachable: this.reachable });
    else if (at === 'lost')
      this.setPhase({ at, reachable: this.reachable, reason: this.lostBecause });
  }

  /* ----------------------------------------------------------- the way in */

  private call(): void {
    this.cancelRedial?.();
    this.cancelRedial = null;
    const { exchange, keys, identity, iceServers, createConnection } = this.options;
    this.hangUp = dial({
      exchange,
      keys,
      identity,
      clock: this.clock,
      iceServers,
      createConnection,
      expectHost: this.hostId ?? undefined,
      onLink: (link, hostId) => {
        this.link = link;
        this.hostId = hostId;
        const { name, color, as } = this.options.profile;
        this.send({ t: 'join', name, color, as });
        if (this.current.at === 'calling') this.setPhase({ at: 'entering' });
      },
      onProblem: (problem) => {
        this.end(
          problem.kind === 'impostor' ? 'impostor' : problem.newer ? 'older-app' : 'newer-app',
        );
      },
      handlers: {
        onMessage: (value) => this.hear(value),
        onFile: (label, bytes) => void this.files.received(label, bytes, this.host),
        onFast: (value) => this.hearEvent(value),
        onStatus: () => this.changed(),
        onEnd: (end) => this.disconnected(end),
      },
    });
  }

  private send(message: ToHost): void {
    this.link?.send(message);
  }

  private disconnected(end: LinkEnd): void {
    this.link = null;
    this.hangUp = null;
    this.resyncing = false;
    if (end.kind === 'bye' && end.reason !== 'away' && end.reason !== 'timeout') {
      this.end(end.reason === 'removed' || end.reason === 'replaced' ? end.reason : 'closed');
      return;
    }
    this.lostBecause = end.kind === 'bye' ? 'host' : 'connection';
    this.setPhase(
      this.backend
        ? { at: 'lost', reachable: this.reachable, reason: this.lostBecause }
        : { at: 'calling', reachable: this.reachable },
    );
    this.cancelRedial = this.clock.after(end.kind === 'broken' ? 1_500 : 50, () => this.call());
  }

  private end(why: EndReason): void {
    this.shutDown();
    this.setPhase({ at: 'ended', why });
  }

  private shutDown(): void {
    this.cancelRedial?.();
    this.cancelRedial = null;
    this.hangUp?.();
    this.hangUp = null;
    this.link = null;
    this.stopWatching();
    this.clock.after(400, () => this.options.exchange.stop());
  }

  /** Goes home. */
  leave(): void {
    if (this.current.at === 'ended') return;
    this.end('left');
  }

  /** The page is closing. The host marks the player as away. */
  away(): void {
    this.link?.close('away' satisfies Goodbye);
  }

  networkChanged(): void {
    if (this.current.at === 'ended') return;
    this.options.exchange.retryNow();
    this.link?.networkChanged();
  }

  /* ------------------------------------------------------- what arrives */

  private hear(value: unknown): void {
    if (!isRecord(value)) return;
    switch (value.t) {
      case 'wait':
        this.setPhase({ at: 'waiting', table: value.table as TableInfo });
        return;
      case 'no-entry':
        this.end(value.reason as Refusal);
        return;
      case 'in':
        this.enter(value.state as SessionState, value.you as Viewer, value.done as Id[]);
        return;
      case 'patch': {
        const fits = this.backend?.patch(
          value.delta as Delta | undefined,
          (value.done as Id[]) ?? [],
        );
        if (fits === false && !this.resyncing) {
          this.resyncing = true;
          this.send({ t: 'resync' });
        }
        return;
      }
      case 'denied':
        this.backend?.denied(value.id as Id, String(value.reason));
        return;
      case 'want':
        void this.files.serve(value.asset, this.host);
        return;
      case 'none':
        this.files.missed(value.asset, this.host);
        return;
      default:
        return;
    }
  }

  private enter(state: SessionState, viewer: Viewer, done: Id[]): void {
    this.resyncing = false;
    let open: readonly SessionAction[] = [];
    if (this.backend) {
      open = this.backend.restart(state, viewer, done);
    } else {
      this.backend = new ClientBackend(state, viewer, {
        sendAction: (action) => this.send({ t: 'do', action }),
        sendEvent: (event) => this.link?.sendFast({ t: 'event', event } satisfies FastEvent),
        leave: () => this.leave(),
      });
      this.options.onEnter(this.backend, this.hostId ?? '');
    }
    // What was done while the connection was gone.
    for (const action of open) this.send({ t: 'do', action });
    this.files.retry([this.host]);
    this.setPhase({ at: 'in' });
  }

  private hearEvent(value: unknown): void {
    if (isRecord(value) && value.t === 'event' && isRecord(value.event)) {
      this.backend?.emit(value.event as unknown as SessionEvent);
    }
  }

  /* --------------------------------------------------------------- files */

  private readonly host: FilePeer = this.createHostPeer();

  private createHostPeer(): FilePeer {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const connection = this;
    return {
      get ready() {
        return connection.link !== null && connection.current.at === 'in';
      },
      ask: (asset) => this.send({ t: 'want', asset }),
      give: (label, bytes) => this.link?.sendFile(label, bytes),
      miss: (asset) => this.send({ t: 'none', asset }),
    };
  }

  /** For the asset store: a picture that this device doesn't have yet. */
  readonly fetchFile = (id: AssetId): Promise<Blob | undefined> =>
    this.files.fetch(id, [this.host]);
}
