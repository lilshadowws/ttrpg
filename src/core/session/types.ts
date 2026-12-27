/**
 * SESSION CONTRACT
 * Owners: foundation (local play) and online play. Everyone else only uses it.
 *
 *  - One SessionState per table. Plain JSON: no Map, Set, Date, class instance or function.
 *  - It changes only through dispatch(action). Reducers are pure: dice results, new ids and times
 *    are made first and sit in the payload.
 *  - The game master's device is the authority. The local and host backends apply actions there.
 *    A client backend sends its actions to the host and gets back patches of redactSession(state, viewer).
 *    Actions themselves are never sent to players, because "move hidden goblin" would give it away.
 *  - Features never import a backend. They use the hooks, so they work the same locally and online.
 *  - Personal things (camera, tool, open panels, dice designs, theme) are not in here.
 */
import type { Id } from '../ids';
import type { AssetId } from '../storage/assets';

export type { Id };

export type Role = 'gm' | 'player' | 'spectator';

/** Who may see a thing. An array lists participant ids. The game master always sees everything. */
export type Visibility = 'all' | 'gm' | Id[];

/** The person a view is made for, or the person who acts. */
export interface Viewer {
  id: Id;
  role: Role;
}

export interface Participant {
  id: Id;
  name: string;
  role: Role;
  /** Hex colour for the name, pings, cursor and figure ring. */
  color: string;
  avatar?: AssetId;
  /** Session characters that this person controls. The first one is their main character. */
  characterIds: Id[];
  /** 'seat' shares the host's device (hot seat), 'remote' joined over the network. */
  via: 'seat' | 'remote';
  /** Always true for a seat. The online host updates it for remote people. */
  online: boolean;
  ready: boolean;
  joinedAt: number;
}

/* ------------------------------------------------------------------ actions */

/**
 * Every action type with its payload. Each slice adds its own from its own file:
 *
 *   declare module '@/core/session/types' {
 *     interface SessionActions { 'turns/focus': { id: Id } }
 *     interface SessionSlices { turns: TurnsState }
 *   }
 */
export interface SessionActions {
  'session/rename': { name: string };
  'session/phase': { phase: SessionPhase };
  'session/addParticipant': { participant: Participant };
  'session/updateParticipant': { id: Id; patch: Partial<Omit<Participant, 'id'>> };
  'session/removeParticipant': { id: Id };
}

/** The state of each slice, keyed by Slice.key. Added to by each slice. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface SessionSlices {}

export type ActionType = keyof SessionActions;

export interface SessionAction<T extends string = string, P = unknown> {
  id: Id;
  /** 'slice/verb', for example 'encounter/moveToken'. The part before the slash names the slice. */
  type: T;
  payload: P;
  /** Participant who does it. The online host overwrites this with the sender, so it can be trusted. */
  actorId: Id;
  /** Epoch milliseconds on the device that made it. */
  at: number;
}

/** What features pass to dispatch. id, actorId and at are filled in when left out. */
export type ActionInput<T extends string = string, P = unknown> = {
  type: T;
  payload: P;
  id?: Id;
  actorId?: Id;
  at?: number;
};

/** Every known action with the right payload for its type. */
export type KnownAction = { [T in ActionType]: ActionInput<T, SessionActions[T]> }[ActionType];

export type Verdict = { ok: true } | { ok: false; reason: string };
export const ALLOWED: Verdict = { ok: true };
export const refuse = (reason: string): Verdict => ({ ok: false, reason });

/** Settles when the authority has decided. It never throws, and callers may ignore it. */
export type DispatchResult = Verdict;

/* ------------------------------------------------------------------- state */

export type SessionPhase = 'lobby' | 'playing' | 'paused' | 'ended';

export interface SessionState {
  /** Schema version, for migrateSession() when an old save is opened. */
  v: number;
  id: Id;
  gameId: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** +1 for every applied action. */
  rev: number;
  phase: SessionPhase;
  participants: Record<Id, Participant>;
  /** One entry per slice, keyed by Slice.key: characters, encounter, turns, log, chat, gm … */
  slices: Record<string, unknown>;
}

/**
 * A part of the state with one owner. Must not import React, three.js or the DOM:
 * the host runs it for every player, and tests run it in Node.
 */
export interface Slice<S = unknown> {
  key: string;
  /** What people write or say is no move in the game: undo skips it and leaves it as it is. */
  keepOnUndo?: boolean;
  initial(state: Pick<SessionState, 'gameId'>): S;
  /** Pure. Returns the same reference when nothing changed. Unknown ids are ignored, never thrown on. */
  reduce(slice: S, action: SessionAction, state: SessionState): S;
  /**
   * What this viewer may know. Called for players and spectators only.
   *  - Returns the same references for parts that did not change, so patches stay small and cheap.
   *  - Redacting twice gives the same as redacting once (a client redacts its own copy again).
   *  - Return null to withhold the whole slice.
   */
  redact(slice: S, viewer: Viewer, state: SessionState): S | null;
  /** May this person do this? Runs on the authority, and in the UI to disable buttons. */
  canPerform(slice: S, actor: Viewer, action: SessionAction, state: SessionState): Verdict;
  migrate?(old: unknown, fromVersion: number): S;
}

/**
 * Runs on the authority only, before the action is checked and reduced. It turns a request into what
 * really happens, for example 'log/requestRoll' into 'log/add' with the values, so nobody picks
 * their own numbers. Return undefined to leave the action alone.
 */
export type IntentResolver = (
  action: SessionAction,
  state: SessionState,
) => ActionInput | ActionInput[] | Verdict | undefined;

/* ------------------------------------------------- short-lived messages */

/** Never saved, may arrive late or not at all: pings, live drag, rulers, cursors, typing. Keep under 1 kB. */
export interface SessionEvent<T extends string = string, P = unknown> {
  /** 'encounter/ping', 'encounter/drag', 'chat/typing' … */
  type: T;
  payload: P;
  /** Filled in by the backend. */
  from: Id;
  /** Default 'all'. Use 'gm' for anything about a hidden figure. */
  to?: Visibility;
}

export type EventInput = Pick<SessionEvent, 'type' | 'payload' | 'to'>;

/* ----------------------------------------------------------------- backend */

export interface SessionBackend {
  readonly kind: 'local' | 'host' | 'client';
  /** The full state on the authority, the redacted copy on a client. */
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  /** Whose view this device shows. Local: the active seat. Host: the game master. Client: the person who joined. */
  getViewer(): Viewer;
  /** Changes the active seat on a shared device. Refused where a device belongs to one person. */
  setViewer?(id: Id): Verdict;
  dispatch(action: ActionInput): Promise<DispatchResult>;
  sendEvent(event: EventInput): void;
  onEvent(listener: (event: SessionEvent) => void): () => void;
  /** Takes back the last change, where this device is the authority. */
  undo?(): boolean;
  canUndo?(): boolean;
  /** Makes all changes that happen while `run` works one step for undo. */
  together?<T>(run: () => Promise<T>): Promise<T>;
  /** Ends subscriptions and connections. The state stays saved on the authority. */
  close(): void;
}
