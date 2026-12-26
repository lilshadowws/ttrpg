import { newId } from '../ids';
import type {
  ActionInput,
  IntentResolver,
  Participant,
  SessionAction,
  SessionActions,
  SessionSlices,
  SessionState,
  Slice,
  Verdict,
  Viewer,
} from './types';
import { ALLOWED, refuse } from './types';
import { viewerOf } from './visibility';

export const SESSION_VERSION = 1;

/* ------------------------------------------------------------------ slices */

const slices = new Map<string, Slice<unknown>>();

/** Adds a part to every session. Call it once per slice, from src/core/session/slices.ts. */
export function registerSlice<S>(slice: Slice<S>): Slice<S> {
  if (slices.has(slice.key) && slices.get(slice.key) !== (slice as Slice<unknown>)) {
    throw new Error(`Two session slices use the key "${slice.key}"`);
  }
  slices.set(slice.key, slice as Slice<unknown>);
  return slice;
}

export function registeredSlices(): readonly Slice<unknown>[] {
  return [...slices.values()];
}

/** One slice of a session, with its type. */
export function sliceOf<K extends keyof SessionSlices>(state: SessionState, key: K): SessionSlices[K] {
  const found = state.slices[key as string];
  if (found !== undefined && found !== null) return found as SessionSlices[K];
  const slice = slices.get(key as string);
  if (!slice) throw new Error(`No session slice "${String(key)}"`);
  return slice.initial(state) as SessionSlices[K];
}

/* ---------------------------------------------------------------- creating */

export interface NewSession {
  gameId: string;
  name: string;
  gm: Pick<Participant, 'name' | 'color'> & Partial<Participant>;
  players?: (Pick<Participant, 'name' | 'color'> & Partial<Participant>)[];
}

export function createParticipant(
  input: Pick<Participant, 'name' | 'color' | 'role'> & Partial<Participant>,
  at = Date.now(),
): Participant {
  return {
    id: newId(),
    characterIds: [],
    via: 'seat',
    online: true,
    ready: false,
    joinedAt: at,
    ...input,
  };
}

export function createSessionState(input: NewSession): SessionState {
  const at = Date.now();
  const gm = createParticipant({ ...input.gm, role: 'gm' }, at);
  const players = (input.players ?? []).map((player, index) =>
    createParticipant({ ...player, role: 'player' }, at + index + 1),
  );
  const state: SessionState = {
    v: SESSION_VERSION,
    id: newId(),
    gameId: input.gameId,
    name: input.name,
    createdAt: at,
    updatedAt: at,
    rev: 0,
    phase: 'lobby',
    participants: Object.fromEntries([gm, ...players].map((person) => [person.id, person])),
    slices: {},
  };
  for (const slice of slices.values()) state.slices[slice.key] = slice.initial(state);
  return state;
}

/** Brings a saved session up to date: fills in slices that did not exist when it was saved. */
export function migrateSession(saved: SessionState): SessionState {
  const next: SessionState = { ...saved, v: SESSION_VERSION, slices: { ...saved.slices } };
  for (const slice of slices.values()) {
    const old = next.slices[slice.key];
    if (old === undefined || old === null) next.slices[slice.key] = slice.initial(next);
    else if (saved.v < SESSION_VERSION && slice.migrate) next.slices[slice.key] = slice.migrate(old, saved.v);
  }
  return next;
}

/* ----------------------------------------------------------------- actions */

export function completeAction(input: ActionInput, actorId: string): SessionAction {
  return {
    id: input.id ?? newId(),
    type: input.type,
    payload: input.payload,
    actorId: input.actorId ?? actorId,
    at: input.at ?? Date.now(),
  };
}

function reduceSession(state: SessionState, action: SessionAction): SessionState {
  switch (action.type as keyof SessionActions) {
    case 'session/rename': {
      const { name } = action.payload as SessionActions['session/rename'];
      return name.trim() && name !== state.name ? { ...state, name: name.trim() } : state;
    }
    case 'session/phase': {
      const { phase } = action.payload as SessionActions['session/phase'];
      return phase === state.phase ? state : { ...state, phase };
    }
    case 'session/addParticipant': {
      const { participant } = action.payload as SessionActions['session/addParticipant'];
      return { ...state, participants: { ...state.participants, [participant.id]: participant } };
    }
    case 'session/updateParticipant': {
      const { id, patch } = action.payload as SessionActions['session/updateParticipant'];
      const old = state.participants[id];
      if (!old) return state;
      return { ...state, participants: { ...state.participants, [id]: { ...old, ...patch, id } } };
    }
    case 'session/removeParticipant': {
      const { id } = action.payload as SessionActions['session/removeParticipant'];
      if (!state.participants[id]) return state;
      const { [id]: _removed, ...participants } = state.participants;
      return { ...state, participants };
    }
    default:
      return state;
  }
}

/** Applies one action. Pure: the same state and action always give the same result. */
export function reduce(state: SessionState, action: SessionAction): SessionState {
  let next = action.type.startsWith('session/') ? reduceSession(state, action) : state;
  // Every slice sees every action, so a slice can react to another one (a removed player loses their turn).
  let changed: Record<string, unknown> | null = null;
  for (const slice of slices.values()) {
    const old = next.slices[slice.key] ?? slice.initial(next);
    const result = slice.reduce(old, action, next);
    if (result !== next.slices[slice.key]) (changed ??= { ...next.slices })[slice.key] = result;
  }
  if (changed) next = { ...next, slices: changed };
  if (next === state) return state;
  return { ...next, rev: state.rev + 1, updatedAt: Math.max(state.updatedAt, action.at) };
}

/* ------------------------------------------------------------- permissions */

function canPerformSession(actor: Viewer, action: SessionAction): Verdict {
  if (actor.role === 'gm') return ALLOWED;
  if (action.type === 'session/updateParticipant') {
    const { id, patch } = action.payload as SessionActions['session/updateParticipant'];
    const free = new Set(['name', 'color', 'avatar', 'ready', 'characterIds']);
    if (id === actor.id && Object.keys(patch).every((key) => free.has(key))) return ALLOWED;
  }
  return refuse('Only the game master can change this.');
}

/** May this person do this now? Runs on the authority, and in the UI to disable buttons. */
export function canPerform(state: SessionState, actorId: string, action: SessionAction): Verdict {
  const actor = viewerOf(state, actorId);
  if (actor.role === 'spectator') return refuse('A shared screen can only watch.');
  const key = action.type.slice(0, action.type.indexOf('/'));
  if (key === 'session') return canPerformSession(actor, action);
  const slice = slices.get(key);
  if (!slice) return refuse(`Nothing here understands "${action.type}".`);
  return slice.canPerform(state.slices[key] ?? slice.initial(state), actor, action, state);
}

/* -------------------------------------------------------------- redaction */

const redacted = new WeakMap<object, Map<string, unknown>>();

/**
 * The session as one person may know it. The game master gets the state itself.
 * Parts that did not change keep their identity from call to call, so React and patches stay cheap.
 */
export function redactSession(state: SessionState, viewer: Viewer): SessionState {
  if (viewer.role === 'gm') return state;
  const key = `${viewer.role}:${viewer.id}`;
  let views = redacted.get(state);
  const cached = views?.get(key);
  if (cached) return cached as SessionState;
  const view: Record<string, unknown> = {};
  for (const slice of slices.values()) {
    const full = state.slices[slice.key];
    if (full === undefined || full === null) continue;
    const result = slice.redact(full, viewer, state);
    if (result !== null) view[slice.key] = result;
  }
  const result: SessionState = { ...state, slices: view };
  if (!views) redacted.set(state, (views = new Map()));
  views.set(key, result);
  return result;
}

/* ----------------------------------------------------------------- intents */

const resolvers = new Map<string, IntentResolver>();

/** Lets a feature turn a request into its real outcome on the authority: `registerIntentResolver('log/requestRoll', …)`. */
export function registerIntentResolver(type: string, resolver: IntentResolver) {
  resolvers.set(type, resolver);
}

const isVerdict = (value: unknown): value is Verdict => typeof value === 'object' && value !== null && 'ok' in value;

export interface Applied {
  state: SessionState;
  verdict: Verdict;
  applied: SessionAction[];
}

/** The whole road of an action on the authority: resolve the intent, check permission, reduce. */
export function applyAction(state: SessionState, action: SessionAction): Applied {
  const allowed = canPerform(state, action.actorId, action);
  if (!allowed.ok) return { state, verdict: allowed, applied: [] };
  const resolved = resolvers.get(action.type)?.(action, state);
  if (isVerdict(resolved)) return { state, verdict: resolved, applied: [] };
  const steps = resolved === undefined ? [action] : Array.isArray(resolved) ? resolved : [resolved];
  let next = state;
  const applied: SessionAction[] = [];
  for (const step of steps) {
    const full = completeAction({ at: action.at, ...step }, action.actorId);
    next = reduce(next, full);
    applied.push(full);
  }
  return { state: next, verdict: ALLOWED, applied };
}
