import { useSyncExternalStore, type ComponentType } from 'react';

/**
 * Places in the app shell that a feature can fill without the shell knowing about it.
 *  - 'root'    one instance above every screen, such as the dice tray overlay
 *  - 'status'  small badge in the top bar, such as the online connection
 *  - 'session' tab in the side panel of a running session, such as chat
 */
export type ShellSlot = 'root' | 'status' | 'session';

export interface ShellPart {
  id: string;
  component: ComponentType;
  /** Name on the tab, for 'session' parts. */
  label?: string;
  icon?: ComponentType<{ size?: number | string }>;
  /** Lower comes first. Default 50. */
  order?: number;
  /** For 'session' parts: a hook that counts the new things behind the tab, such as unread messages. */
  useCount?: () => number;
}

const parts: Record<ShellSlot, readonly ShellPart[]> = { root: [], status: [], session: [] };
const listeners = new Set<() => void>();

/** Adds a component to the shell. Call it when your feature's setup file loads. Returns a way to remove it. */
export function registerShellSlot(slot: ShellSlot, part: ShellPart): () => void {
  parts[slot] = [...parts[slot].filter((old) => old.id !== part.id), part].sort(
    (a, b) => (a.order ?? 50) - (b.order ?? 50),
  );
  for (const listener of [...listeners]) listener();
  return () => {
    parts[slot] = parts[slot].filter((old) => old !== part);
    for (const listener of [...listeners]) listener();
  };
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useShellSlot(slot: ShellSlot): readonly ShellPart[] {
  return useSyncExternalStore(subscribe, () => parts[slot]);
}

let sessionTab: string | null = null;
const tabListeners = new Set<(id: string | null) => void>();

/**
 * Opens a tab in the side panel of the running session, by the id of its part. Works from anywhere, so that a
 * message can lead to the place where it is answered.
 */
export function openSessionTab(id: string | null): void {
  if (id !== sessionTab) {
    sessionTab = id;
    for (const listener of [...listeners]) listener();
  }
  for (const listener of [...tabListeners]) listener(id);
}

/** The tab that was opened last. null until somebody opens one: then the first tab shows. */
export function useSessionTab(): string | null {
  return useSyncExternalStore(subscribe, () => sessionTab);
}

/** Called each time a tab is asked for, also when it is open already, so that a closed panel can open. */
export function onSessionTab(listener: (id: string | null) => void): () => void {
  tabListeners.add(listener);
  return () => {
    tabListeners.delete(listener);
  };
}
