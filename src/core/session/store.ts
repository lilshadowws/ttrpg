import { collection } from '../storage/collection';
import { canPerform, completeAction, redactSession } from './engine';
import { LocalBackend } from './localBackend';
import type { DispatchResult, KnownAction, SessionBackend, SessionEvent, SessionState, Verdict, Viewer } from './types';
import { refuse } from './types';

/**
 * The one session that is open on this device, whichever backend runs it. The UI follows a swap
 * of the backend without a reload, so a local table can go online while people play.
 */
let backend: SessionBackend | null = null;
let stopFollowing: (() => void) | null = null;
const listeners = new Set<() => void>();
const eventListeners = new Set<(event: SessionEvent) => void>();

const notify = () => {
  for (const listener of [...listeners]) listener();
};

/** Makes this backend the open session and closes the one before it. null closes the session. */
export function setBackend(next: SessionBackend | null) {
  if (next === backend) return;
  stopFollowing?.();
  const old = backend;
  backend = next;
  if (next) {
    const stopState = next.subscribe(notify);
    const stopEvents = next.onEvent((event) => {
      for (const listener of [...eventListeners]) listener(event);
    });
    stopFollowing = () => {
      stopState();
      stopEvents();
    };
  } else {
    stopFollowing = null;
  }
  old?.close();
  notify();
}

export function getBackend(): SessionBackend | null {
  return backend;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The open session as the person holding this device may see it. */
export function getSession(): SessionState | null {
  return backend ? redactSession(backend.getState(), backend.getViewer()) : null;
}

export function getViewer(): Viewer | null {
  return backend?.getViewer() ?? null;
}

/** Changes the session. Never throws. The result says whether it was allowed. */
export async function dispatch(action: KnownAction): Promise<DispatchResult> {
  if (!backend) return refuse('No session is open.');
  return backend.dispatch(action);
}

/**
 * Several changes that belong together, such as a rest for the whole party. They are one step for undo.
 * Resolves to a function that takes them back, or null where this device can't undo. The function returns false
 * when other things have happened since.
 */
export async function together(run: () => Promise<unknown>): Promise<(() => boolean) | null> {
  const at = backend;
  if (!at?.together || !at.undo) {
    await run();
    return null;
  }
  const before = at.getState().rev;
  await at.together(run);
  const after = at.getState().rev;
  if (after === before) return null;
  return () => backend === at && at.getState().rev === after && at.undo!();
}

/** Would this be allowed now? For disabling buttons. */
export function allowed(action: KnownAction): Verdict {
  if (!backend) return refuse('No session is open.');
  const actor = action.actorId ?? backend.getViewer().id;
  return canPerform(backend.getState(), actor, completeAction(action, actor));
}

/** For things that never enter the saved state: pings, live drags, rulers, typing. */
export function sendEvent(event: Parameters<SessionBackend['sendEvent']>[0]) {
  backend?.sendEvent(event);
}

export function onSessionEvent(listener: (event: SessionEvent) => void): () => void {
  eventListeners.add(listener);
  return () => {
    eventListeners.delete(listener);
  };
}

/** Hands this device to another person at the table. */
export function setViewer(id: string): Verdict {
  return backend?.setViewer?.(id) ?? refuse('This device belongs to one person.');
}

/** Opens a session in another way than from this device's own save. Resolves to false when it can't. */
export type SessionOpener = (id: string) => Promise<boolean>;
const openers = new Set<SessionOpener>();

/** Asked before a saved session is opened. Online play uses it to host or join a table again after a reload. */
export function registerSessionOpener(open: SessionOpener): () => void {
  openers.add(open);
  return () => {
    openers.delete(open);
  };
}

/** Opens a saved session. Resolves to false when it does not exist. */
export async function openLocalSession(id: string): Promise<boolean> {
  if (backend && backend.getState().id === id) return true;
  for (const open of [...openers]) if (await open(id)) return true;
  const saved = await collection<SessionState>('sessions').get(id);
  if (!saved) return false;
  setBackend(new LocalBackend(saved));
  return true;
}

/** Saves a new session and opens it for local play. */
export async function startLocalSession(state: SessionState): Promise<void> {
  await collection<SessionState>('sessions').put(state);
  setBackend(new LocalBackend(state));
}
