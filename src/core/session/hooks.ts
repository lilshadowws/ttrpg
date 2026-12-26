import { useEffect, useRef, useSyncExternalStore } from 'react';
import { sliceOf } from './engine';
import { getBackend, getSession, getViewer, onSessionEvent, subscribeSession } from './store';
import type { SessionEvent, SessionSlices, SessionState, Viewer } from './types';

/** The open session as this person may see it, or null. */
export function useSession(): SessionState | null {
  return useSyncExternalStore(subscribeSession, getSession);
}

/** One value out of the session. Renders again only when that value changes, so return parts, not new objects. */
export function useSessionValue<T>(select: (session: SessionState) => T): T | undefined {
  return useSyncExternalStore(subscribeSession, () => {
    const session = getSession();
    return session ? select(session) : undefined;
  });
}

/** One slice, with its type: `const turns = useSlice('turns')`. */
export function useSlice<K extends keyof SessionSlices>(key: K): SessionSlices[K] | undefined {
  return useSessionValue((session) => session.slices[key as string] === undefined ? undefined : sliceOf(session, key));
}

/** The person this device shows the table to. */
export function useViewer(): Viewer | null {
  return useSyncExternalStore(subscribeSession, getViewer);
}

export function useIsGm(): boolean {
  return useViewer()?.role === 'gm';
}

/** 'local', 'host' or 'client', or null without a session. */
export function useBackendKind() {
  return useSyncExternalStore(subscribeSession, () => getBackend()?.kind ?? null);
}

/** Calls the handler for every short-lived message, such as a ping. */
export function useSessionEvent(handler: (event: SessionEvent) => void) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => onSessionEvent((event) => latest.current(event)), []);
}
