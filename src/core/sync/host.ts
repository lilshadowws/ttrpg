import {
  applyAction,
  completeAction,
  createParticipant,
  redactSession,
  reduce,
  sliceOf,
} from '../session/engine';
import { LocalBackend, type LocalBackendOptions } from '../session/localBackend';
import type {
  ActionInput,
  DispatchResult,
  EventInput,
  Id,
  Participant,
  SessionAction,
  SessionEvent,
  SessionState,
  Verdict,
  Viewer,
} from '../session/types';
import { canSee, gmOf, playersOf, SPECTATOR } from '../session/visibility';
import type { AssetId } from '../storage/assets';
import { freeColor, PERSON_COLORS } from './colors';
import { diff } from './delta';
import { inspect, mayPassOn, tidy } from './guard';
import type { Bus } from './net/bus';
import { realClock, type Clock } from './net/clock';
import { answerCalls } from './net/contact';
import type { KeyPair } from './net/crypto';
import type { DirectOptions } from './net/direct';
import type { Exchange } from './net/exchange';
import type { Link, LinkHandlers, LinkStatus } from './net/link';
import type { RoomKeys } from './net/roomKeys';
import {
  ACTION_LIMIT,
  cleanColor,
  cleanName,
  isRecord,
  type FastEvent,
  type Goodbye,
  type Refusal,
  type TableInfo,
  type ToGuest,
} from './protocol';
import { FileTransfer, type FilePeer, type FileStore } from './transfer';

/**
 * Runs a table that other devices join. This device stays the authority: it checks every action, applies it, and
 * sends each player what changed in the part they may know. Everything secret stays here.
 */
export interface HostOptions extends LocalBackendOptions {
  exchange: Exchange;
  keys: RoomKeys;
  /** The lasting key of this table. Players recognise the table by it. */
  identity: KeyPair;
  iceServers: RTCIceServer[] | null;
  files: FileStore;
  clock?: Clock;
  createConnection?: DirectOptions['createConnection'];
}

/** Someone on another device, for the game master's list. */
export interface GuestInfo {
  /** Stable for the length of a visit. */
  key: string;
  /** Their participant, or null for a shared screen and for people who still wait. */
  participantId: Id | null;
  name: string;
  color: string;
  as: 'player' | 'spectator';
  /** 'waiting' until the game master lets them in. */
  stage: 'waiting' | 'in';
  status: LinkStatus;
}

interface Guest {
  key: string;
  link: Link;
  viewer: Viewer | null;
  name: string;
  color: string;
  as: 'player' | 'spectator';
  stage: 'new' | 'waiting' | 'in';
  /** The view this guest has, or will have once everything under way arrives. */
  sent: SessionState | null;
  done: Id[];
  actions: Budget;
  events: Budget;
  peer: FilePeer;
}

/** One change, in the order in which they happened. */
interface Step {
  before: SessionState;
  actions: readonly SessionAction[];
  /** Undo takes this back. It leaves alone what others did on their devices, and what people said. */
  own: boolean;
  /** Own changes with the same number are taken back together. */
  group: number | null;
}

/** Remembered in the game master's private part of the session, so it survives a reload and never leaves here. */
interface People {
  /** Which participant a device belongs to, by the fingerprint of its key. */
  seats: Record<string, Id>;
  removed: string[];
}
const PEOPLE = 'online.people';

const MOST_GUESTS = 24;
const FLUSH_DELAY = 5;
/** Above this, a slow connection gets no more updates until it has caught up. Then it gets them all in one. */
const BACKLOG = 160 * 1024;
const REMEMBERED = 200;
const MOST_STEPS = 400;
/** Nobody can unsay something, and a raised hand or a shared pack is not a move in the game. */
const NEVER_TAKEN_BACK = /^(chat\/|room\/(hand|sharePack|dropPack)$)/;
/** What a seat is called that the game master set up without saying who sits there. */
const NOBODY_YET = /^Player \d+$/;

class Budget {
  private tokens: number;
  private at = 0;
  private readonly burst: number;
  private readonly perSecond: number;

  constructor(burst: number, perSecond: number) {
    this.burst = burst;
    this.perSecond = perSecond;
    this.tokens = burst;
  }

  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1_000) * this.perSecond);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens--;
    return true;
  }
}

export class HostBackend extends LocalBackend {
  override readonly kind = 'host';
  private readonly online: HostOptions;
  private readonly clock: Clock;
  private readonly guests = new Map<string, Guest>();
  private readonly guestListeners = new Set<() => void>();
  private guestList: readonly GuestInfo[] = [];
  private readonly files: FileTransfer;
  /** Actions that were handled already, by participant. A player who reconnects sends some of them again. */
  private readonly handled = new Map<Id, Id[]>();
  private stopAnswering: (() => void) | null = null;
  private cancelFlush: (() => void) | null = null;
  private closed = false;
  private steps: Step[] = [];
  private group: number | null = null;
  private groups = 0;

  constructor(state: SessionState, options: HostOptions) {
    super(state, options);
    this.online = options;
    this.clock = options.clock ?? realClock;
    this.files = new FileTransfer(options.files, this.clock);
    // Whoever was here before the page was reloaded has to connect again first.
    this.updateParticipants((person) =>
      person.via === 'remote' && person.online ? { ...person, online: false } : person,
    );
    let { participants } = this.getState();
    this.subscribe(() => {
      this.scheduleFlush();
      const now = this.getState().participants;
      if (now === participants) return;
      participants = now;
      this.sendRemovedHome();
      this.guestsChanged();
    });
    options.exchange.start();
    this.stopAnswering = answerCalls({
      exchange: options.exchange,
      keys: options.keys,
      identity: options.identity,
      clock: this.clock,
      iceServers: options.iceServers,
      createConnection: options.createConnection,
      onPlayer: (link, key) => this.meet(link, key),
    });
  }

  /* --------------------------------------------------------------- people */

  getGuests(): readonly GuestInfo[] {
    return this.guestList;
  }

  subscribeGuests(listener: () => void): () => void {
    this.guestListeners.add(listener);
    return () => {
      this.guestListeners.delete(listener);
    };
  }

  private guestsChanged(): void {
    const { participants } = this.getState();
    this.guestList = [...this.guests.values()]
      .filter((guest) => guest.stage !== 'new')
      .map((guest) => {
        const id = guest.stage === 'in' && guest.as === 'player' ? guest.viewer?.id : undefined;
        const { name, color } = (id && participants[id]) || guest;
        return {
          key: guest.key,
          participantId: id ?? null,
          name,
          color,
          as: guest.as,
          stage: guest.stage as 'waiting' | 'in',
          status: guest.link.status,
        };
      });
    for (const listener of [...this.guestListeners]) listener();
  }

  /** Lets someone in who waits at the door. */
  admit(key: string): void {
    const guest = this.guests.get(key);
    if (guest?.stage === 'waiting') this.letIn(guest);
  }

  decline(key: string): void {
    const guest = this.guests.get(key);
    if (guest?.stage !== 'waiting') return;
    this.tell(guest, { t: 'no-entry', reason: 'declined' });
    this.drop(guest);
  }

  /** Sends a player away for good. Their character stays at the table without an owner. */
  removePlayer(participantId: Id): void {
    const { seats, removed } = this.people;
    const keys = Object.keys(seats).filter((key) => seats[key] === participantId);
    // This comes first, so that taking it back also gives them their seat back.
    void this.dispatch({ type: 'session/removeParticipant', payload: { id: participantId } });
    this.savePeople({
      seats: Object.fromEntries(Object.entries(seats).filter(([key]) => !keys.includes(key))),
      removed: [...new Set([...removed, ...keys])],
    });
  }

  /** Whoever is no longer among the people at the table is not connected to it either. They may join again. */
  private sendRemovedHome(): void {
    const { participants } = this.getState();
    for (const guest of [...this.guests.values()]) {
      if (guest.stage !== 'in' || guest.as !== 'player' || !guest.viewer) continue;
      if (participants[guest.viewer.id]) continue;
      this.guests.delete(guest.key);
      guest.link.close('removed' satisfies Goodbye);
    }
  }

  /** Lets everyone who was removed try again. */
  forgiveAll(): void {
    this.savePeople({ ...this.people, removed: [] });
  }

  /** Closes a shared screen. */
  disconnect(key: string): void {
    const guest = this.guests.get(key);
    if (!guest) return;
    guest.link.close('closed' satisfies Goodbye);
    this.drop(guest);
  }

  private get people(): People {
    const saved = sliceOf(this.getState(), 'gm')?.extra[PEOPLE] as Partial<People> | undefined;
    return { seats: saved?.seats ?? {}, removed: saved?.removed ?? [] };
  }

  /** Not a step. `undo` takes care of this list itself. */
  private savePeople(value: People): void {
    const action = this.fromTable({ type: 'gm/extra', payload: { key: PEOPLE, value } });
    this.setState(reduce(this.getState(), action));
  }

  get removedCount(): number {
    return this.people.removed.length;
  }

  private fromTable(input: ActionInput): SessionAction {
    return completeAction(input, gmOf(this.getState())?.id ?? '');
  }

  private updateParticipants(change: (person: Participant) => Participant): void {
    const state = this.getState();
    let changed = false;
    const participants = Object.fromEntries(
      Object.entries(state.participants).map(([id, person]) => {
        const next = change(person);
        if (next !== person) changed = true;
        return [id, next];
      }),
    );
    if (changed)
      this.setState({ ...state, participants, rev: state.rev + 1, updatedAt: Date.now() });
  }

  private setOnline(id: Id, online: boolean): void {
    this.updateParticipants((person) =>
      person.id === id && person.online !== online ? { ...person, online } : person,
    );
  }

  /* ----------------------------------------------------------- connections */

  private meet(link: Link, key: string): LinkHandlers {
    const guest: Guest = {
      key,
      link,
      viewer: null,
      name: 'Player',
      color: PERSON_COLORS[0],
      as: 'player',
      stage: 'new',
      sent: null,
      done: [],
      actions: new Budget(80, 25),
      events: new Budget(60, 40),
      peer: {
        get ready() {
          return guest.stage === 'in' && !link.over;
        },
        ask: (asset) => this.tell(guest, { t: 'want', asset }),
        give: (label, bytes) => link.sendFile(label, bytes),
        miss: (asset) => this.tell(guest, { t: 'none', asset }),
      },
    };
    const old = this.guests.get(key);
    if (old) {
      this.guests.delete(key);
      old.link.close('replaced' satisfies Goodbye);
    }
    this.guests.set(key, guest);
    return {
      onMessage: (value) => this.hear(guest, value),
      onFile: (label, bytes) => void this.files.received(label, bytes, guest.peer),
      onFast: (value) => this.hearEvent(guest, value),
      onStatus: () => {
        if (this.guests.get(key) !== guest) return;
        if (guest.stage === 'in' && guest.as === 'player' && guest.viewer) {
          this.setOnline(guest.viewer.id, !link.quiet);
        }
        this.guestsChanged();
      },
      onEnd: () => this.drop(guest),
    };
  }

  private drop(guest: Guest): void {
    if (this.guests.get(guest.key) !== guest) return;
    this.guests.delete(guest.key);
    if (!guest.link.over) guest.link.close('closed' satisfies Goodbye);
    if (guest.stage === 'in' && guest.as === 'player' && guest.viewer)
      this.setOnline(guest.viewer.id, false);
    this.guestsChanged();
  }

  private tell(guest: Guest, message: ToGuest): void {
    guest.link.send(message);
  }

  private refuseEntry(guest: Guest, reason: Refusal): void {
    this.tell(guest, { t: 'no-entry', reason });
    // The link stays up long enough to deliver this. The other side hangs up.
    this.clock.after(5_000, () => this.drop(guest));
  }

  private get table(): TableInfo {
    const state = this.getState();
    return { name: state.name, gameId: state.gameId, host: gmOf(state)?.name ?? '' };
  }

  private hear(guest: Guest, value: unknown): void {
    if (!isRecord(value)) return;
    if (guest.stage !== 'in') {
      if (value.t === 'join' && guest.stage === 'new') this.knock(guest, value);
      return;
    }
    switch (value.t) {
      case 'do':
        void this.act(guest, value.action);
        return;
      case 'resync':
        this.sendAll(guest);
        return;
      case 'want':
        void this.files.serve(value.asset, guest.peer, (id) => this.findFile(id, guest));
        return;
      case 'none':
        this.files.missed(value.asset, guest.peer);
        return;
      default:
        return;
    }
  }

  private knock(guest: Guest, value: Record<string, unknown>): void {
    guest.as = value.as === 'spectator' ? 'spectator' : 'player';
    guest.name = cleanName(value.name, guest.as === 'spectator' ? 'Shared screen' : 'Player');
    guest.color = cleanColor(value.color, PERSON_COLORS[this.guests.size % PERSON_COLORS.length]);
    const { seats, removed } = this.people;
    if (removed.includes(guest.key)) {
      this.refuseEntry(guest, 'removed');
      return;
    }
    const known = Boolean(this.getState().participants[seats[guest.key]]);
    const room = sliceOf(this.getState(), 'room');
    if (!known && guest.as === 'player') {
      if (room.locked) {
        this.refuseEntry(guest, 'locked');
        return;
      }
      if (this.guests.size > MOST_GUESTS) {
        this.refuseEntry(guest, 'full');
        return;
      }
    }
    if (
      !known &&
      (room.askFirst || (room.locked && guest.as === 'spectator')) &&
      !this.isLocal(guest)
    ) {
      guest.stage = 'waiting';
      this.tell(guest, { t: 'wait', table: this.table });
      this.guestsChanged();
      return;
    }
    this.letIn(guest);
  }

  /** The second window of this browser never has to ask. */
  private isLocal(guest: Guest): boolean {
    return guest.link.status.via === 'tab';
  }

  private letIn(guest: Guest): void {
    guest.stage = 'in';
    guest.viewer = guest.as === 'spectator' ? SPECTATOR : { id: this.seat(guest), role: 'player' };
    this.sendAll(guest);
    this.files.retry([guest.peer]);
    this.guestsChanged();
  }

  /** Finds or creates the participant that belongs to this person. */
  private seat(guest: Guest): Id {
    const { seats, removed } = this.people;
    const known = this.seatOf(guest);
    // Who comes back keeps the name and colour they have here, because both may have changed since they joined.
    const next: Participant = known
      ? { ...known, via: 'remote', online: true }
      : this.newcomer(guest, this.preparedSeat(guest));
    if (seats[guest.key] !== next.id)
      this.savePeople({ seats: { ...seats, [guest.key]: next.id }, removed });
    const sitDown = this.fromTable({ type: 'session/addParticipant', payload: { participant: next } });
    this.commit(reduce(this.getState(), sitDown), [sitDown], false);
    return next.id;
  }

  private newcomer(guest: Guest, prepared: Participant | undefined): Participant {
    const used = Object.values(this.getState().participants)
      .filter((other) => other.id !== prepared?.id)
      .map((other) => other.color);
    const mine = {
      name: guest.name,
      color: freeColor(guest.color, used),
      via: 'remote' as const,
      online: true,
    };
    return prepared ? { ...prepared, ...mine } : createParticipant({ role: 'player', ...mine });
  }

  private seatOf(guest: Guest): Participant | undefined {
    const person = this.getState().participants[this.people.seats[guest.key]];
    return person?.role === 'player' ? person : undefined;
  }

  /** A seat on this device that was meant for this person: it has their name, or nobody's and no character. */
  private preparedSeat(guest: Guest): Participant | undefined {
    const taken = new Set([...Object.values(this.people.seats), this.getViewer().id]);
    const open = playersOf(this.getState()).filter((person) => !taken.has(person.id));
    const played = new Set(
      Object.values(sliceOf(this.getState(), 'characters')).map((entry) => entry.ownerId),
    );
    const name = guest.name.toLowerCase();
    return (
      open.find((person) => person.name.trim().toLowerCase() === name) ??
      open.find((person) => NOBODY_YET.test(person.name) && !played.has(person.id))
    );
  }

  /* --------------------------------------------------------------- actions */

  private async act(guest: Guest, input: unknown): Promise<void> {
    const viewer = guest.viewer;
    if (!viewer || !isRecord(input) || typeof input.id !== 'string' || input.id.length > 64) return;
    const { id, type, payload } = input;
    const deny = (reason: string) => this.tell(guest, { t: 'denied', id, reason });
    if (typeof type !== 'string' || !isRecord(payload)) {
      deny('This device sent something the table does not understand.');
      return;
    }
    let handled = this.handled.get(viewer.id);
    if (!handled) this.handled.set(viewer.id, (handled = []));
    if (handled.includes(id)) {
      this.finish(guest, id);
      return;
    }
    const verdict = this.judge(guest, type, payload);
    if (!verdict.ok) {
      deny(verdict.reason);
      return;
    }
    handled.push(id);
    if (handled.length > REMEMBERED) handled.shift();
    let result: DispatchResult;
    try {
      result = this.perform(
        {
          id,
          type,
          payload: tidy(type, payload, this.getState()),
          actorId: viewer.id,
          at: Date.now(),
        },
        false,
      );
    } catch (error) {
      console.error(`"${type}" from ${guest.name} failed`, error);
      result = { ok: false, reason: 'The table could not do that.' };
    }
    if (result.ok) this.finish(guest, id);
    else {
      handled.splice(handled.indexOf(id), 1);
      deny(result.reason);
    }
  }

  private judge(guest: Guest, type: string, payload: Record<string, unknown>): Verdict {
    if (guest.as === 'spectator') return { ok: false, reason: 'A shared screen can only watch.' };
    if (!guest.actions.take(this.clock.now()))
      return { ok: false, reason: 'That was too fast. Try again.' };
    if (this.getState().phase === 'paused' && !allowedWhilePaused(type)) {
      return { ok: false, reason: 'The game master asked everyone to wait.' };
    }
    if (JSON.stringify(payload).length > ACTION_LIMIT)
      return { ok: false, reason: 'This is too large to send.' };
    return inspect(type, payload, this.getState());
  }

  private finish(guest: Guest, id: Id): void {
    guest.done.push(id);
    this.scheduleFlush();
  }

  /* ------------------------------------------------------------------ undo */

  override async dispatch(input: ActionInput): Promise<DispatchResult> {
    return this.perform(completeAction(input, this.getViewer().id), !NEVER_TAKEN_BACK.test(input.type));
  }

  private perform(action: SessionAction, own: boolean): DispatchResult {
    const { state, verdict, applied } = applyAction(this.getState(), action);
    this.commit(state, applied, own);
    return verdict;
  }

  private commit(state: SessionState, actions: readonly SessionAction[], own: boolean): void {
    const before = this.getState();
    if (state === before) return;
    this.steps.push({ before, actions, own, group: own ? this.group : null });
    if (this.steps.length > MOST_STEPS) this.steps.shift();
    this.setState(state);
  }

  override async together<T>(run: () => Promise<T>): Promise<T> {
    // Inside another one, it belongs to that.
    if (this.group !== null) return run();
    this.group = ++this.groups;
    try {
      return await run();
    } finally {
      this.group = null;
    }
  }

  override canUndo(): boolean {
    return this.steps.some((step) => step.own);
  }

  /**
   * Takes back the last change that was made on this device. What players did since then on theirs happens again
   * without it, so nobody loses a move because the game master corrects something.
   */
  override undo(): boolean {
    const last = this.steps.findLastIndex((step) => step.own);
    if (last < 0) return false;
    const { group } = this.steps[last];
    const goes = (step: Step, index: number) =>
      index === last || (group !== null && step.group === group);
    const first = this.steps.findIndex(goes);
    const now = this.getState();
    const { seats, removed } = this.people;

    const steps = this.steps.slice(0, first);
    let state = this.steps[first].before;
    for (let index = first; index < this.steps.length; index++) {
      const step = this.steps[index];
      if (goes(step, index)) continue;
      steps.push({ ...step, before: state });
      state = step.actions.reduce(again, state);
    }
    this.steps = steps;

    // Connections are no steps. Whoever comes back to the table here still has to connect.
    const participants = Object.fromEntries(
      Object.entries(state.participants).map(([id, person]) => {
        const online = now.participants[id]?.online ?? person.via === 'seat';
        return [id, person.online === online ? person : { ...person, online }];
      }),
    );
    this.setState({ ...state, participants, rev: now.rev + 1, updatedAt: Date.now() });

    // Someone whose removal was taken back gets their seat back, and may join again.
    const seatsThen = this.people.seats;
    const isBack = (key: string) =>
      seats[key] === undefined && participants[seatsThen[key]] !== undefined;
    this.savePeople({
      seats: {
        ...Object.fromEntries(Object.entries(seatsThen).filter(([key]) => isBack(key))),
        ...seats,
      },
      removed: removed.filter((key) => !isBack(key)),
    });
    return true;
  }

  /* --------------------------------------------------------------- updates */

  private scheduleFlush(delay = FLUSH_DELAY): void {
    if (this.closed || this.cancelFlush) return;
    this.cancelFlush = this.clock.after(delay, () => {
      this.cancelFlush = null;
      this.flushGuests();
    });
  }

  private flushGuests(): void {
    let behind = false;
    for (const guest of this.guests.values()) {
      if (guest.stage !== 'in' || !guest.viewer || !guest.sent) continue;
      if (guest.link.backlog > BACKLOG) {
        behind = true;
        continue;
      }
      const view = redactSession(this.getState(), guest.viewer);
      const done = guest.done.splice(0);
      // The counters change with every secret the game master touches. On their own they are not worth a message.
      const { rev, updatedAt } = guest.sent;
      if (done.length === 0 && !diff(guest.sent, { ...view, rev, updatedAt })) continue;
      const delta = diff(guest.sent, view);
      guest.sent = view;
      this.tell(guest, { t: 'patch', ...(delta && { delta }), ...(done.length > 0 && { done }) });
    }
    if (behind) this.scheduleFlush(120);
  }

  private sendAll(guest: Guest): void {
    if (!guest.viewer) return;
    const state = redactSession(this.getState(), guest.viewer);
    guest.sent = state;
    guest.done = [];
    this.tell(guest, {
      t: 'in',
      you: guest.viewer,
      state,
      done: this.handled.get(guest.viewer.id) ?? [],
    });
  }

  /* ---------------------------------------------------- short-lived messages */

  override sendEvent(event: EventInput): void {
    const full: SessionEvent = { ...event, from: this.getViewer().id };
    this.emit(full);
    this.passOn(full);
  }

  private passOn(event: SessionEvent, from?: Guest): void {
    const message: FastEvent = { t: 'event', event };
    for (const guest of this.guests.values()) {
      if (guest === from || guest.stage !== 'in' || !guest.viewer) continue;
      if (canSee(event.to, guest.viewer)) guest.link.sendFast(message);
    }
  }

  private hearEvent(guest: Guest, value: unknown): void {
    if (guest.stage !== 'in' || guest.as !== 'player' || !guest.viewer) return;
    if (!isRecord(value) || value.t !== 'event' || !isRecord(value.event)) return;
    const { type, payload, to } = value.event;
    if (typeof type !== 'string' || !mayPassOn(type, payload)) return;
    if (
      to !== undefined &&
      to !== 'all' &&
      to !== 'gm' &&
      !(Array.isArray(to) && to.every((id) => typeof id === 'string'))
    ) {
      return;
    }
    if (!guest.events.take(this.clock.now())) return;
    const event: SessionEvent = {
      type,
      payload,
      from: guest.viewer.id,
      ...(to !== undefined && { to: to as SessionEvent['to'] }),
    };
    this.emit(event);
    this.passOn(event, guest);
  }

  /* ----------------------------------------------------------------- files */

  /** For the asset store: a picture that only a player has, such as their portrait. */
  readonly fetchFile = (id: AssetId): Promise<Blob | undefined> =>
    this.files.fetch(id, this.peers());

  private peers(except?: Guest): FilePeer[] {
    return [...this.guests.values()]
      .filter((guest) => guest !== except && guest.peer.ready)
      .map((guest) => guest.peer);
  }

  private async findFile(id: AssetId, asker: Guest): Promise<Blob | undefined> {
    const here = await this.online.files.get(id);
    if (here) return here;
    const others = this.peers(asker);
    return others.length > 0 ? this.files.fetch(id, others) : undefined;
  }

  /* --------------------------------------------------------------- lifetime */

  /** Adds relays to a table that was only open on this computer. */
  openTo(buses: Bus[]): void {
    for (const bus of buses) this.online.exchange.add(bus);
  }

  get relaysUp(): Bus[] {
    return this.online.exchange.up.filter((bus) => bus.kind === 'relay');
  }

  onRelays(listener: () => void): () => void {
    return this.online.exchange.onChange(listener);
  }

  /** The computer woke up or changed networks. */
  networkChanged(): void {
    this.online.exchange.retryNow();
    for (const guest of this.guests.values()) guest.link.networkChanged();
  }

  /** Tells everyone that this page is going away. `closed` ends the table for them, `away` lets them wait. */
  sayGoodbye(reason: 'closed' | 'away'): void {
    for (const guest of this.guests.values()) guest.link.close(reason satisfies Goodbye);
  }

  override close(): void {
    if (this.closed) return;
    this.closed = true;
    this.cancelFlush?.();
    this.sayGoodbye('closed');
    this.guests.clear();
    this.guestListeners.clear();
    this.stopAnswering?.();
    // The goodbyes are on their way. Give the sockets a moment to send them.
    this.clock.after(400, () => this.online.exchange.stop());
    this.updateParticipants((person) =>
      person.via === 'remote' && person.online ? { ...person, online: false } : person,
    );
    super.close();
  }
}

/** An action that happens once more, in a slightly different past. */
function again(state: SessionState, action: SessionAction): SessionState {
  try {
    return reduce(state, action);
  } catch {
    return state;
  }
}

/** Talking, asking for a word and changing your own name still work while the players may only watch. */
export function allowedWhilePaused(type: string): boolean {
  return /^(chat|session)\/|^(room\/hand|table\/pause)$/.test(type);
}
