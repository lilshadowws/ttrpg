import { useCallback, useSyncExternalStore } from 'react';

/**
 * Small personal settings of this device: the chosen game, volume, animation speed, open panels.
 * They live in localStorage, are never shared with other players and have a default.
 */
const PREFIX = 'ttrpg.';
const cache = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

function notify(key: string) {
  for (const listener of [...(listeners.get(key) ?? [])]) listener();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key?.startsWith(PREFIX)) return;
    const key = event.key.slice(PREFIX.length);
    cache.delete(key);
    notify(key);
  });
}

export function getPref<T>(key: string, fallback: T): T {
  if (!cache.has(key)) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return fallback;
      cache.set(key, JSON.parse(raw));
    } catch {
      return fallback;
    }
  }
  return cache.get(key) as T;
}

export function setPref<T>(key: string, value: T) {
  cache.set(key, value);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private windows can refuse to save. The setting still works until the page closes.
  }
  notify(key);
}

export function subscribePref(key: string, listener: () => void): () => void {
  let set = listeners.get(key);
  if (!set) listeners.set(key, (set = new Set()));
  set.add(listener);
  return () => {
    set.delete(listener);
  };
}

/** Like useState, but remembered on this device. Keep `fallback` a constant outside the component. */
export function usePref<T>(key: string, fallback: T): [T, (value: T | ((old: T) => T)) => void] {
  const subscribe = useCallback((listener: () => void) => subscribePref(key, listener), [key]);
  const value = useSyncExternalStore(subscribe, () => getPref(key, fallback));
  const update = useCallback(
    (next: T | ((old: T) => T)) =>
      setPref(key, typeof next === 'function' ? (next as (old: T) => T)(getPref(key, fallback)) : next),
    [key, fallback],
  );
  return [value, update];
}
