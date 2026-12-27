import { useEffect, useRef, useSyncExternalStore } from 'react';
import { newId } from './ids';

export interface Shortcut {
  id: string;
  /** "mod+k", "shift+d", "?", "ArrowLeft". `mod` is Ctrl, or Command on a Mac. */
  keys: string;
  label: string;
  /** Heading in the list of shortcuts: "Everywhere", "At the table", "Board". */
  group: string;
}

let active: readonly Shortcut[] = [];
const listeners = new Set<() => void>();
const publish = (next: readonly Shortcut[]) => {
  active = next;
  for (const listener of [...listeners]) listener();
};

/** The shortcuts that work right now, for the overview behind the ? key. */
export function useActiveShortcuts(): readonly Shortcut[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => active,
  );
}

export const isMac = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.userAgent);

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || (target instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'range', 'color'].includes(target.type)) || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement);

/** True when the event is the key combination. */
export function isShortcut(event: KeyboardEvent, keys: string): boolean {
  const parts = keys.split('+');
  // "+" itself is written as "plus".
  const key = (parts.pop() ?? '').replace(/^plus$/, '+');
  const wantsMod = parts.includes('mod');
  const wantsShift = parts.includes('shift');
  const wantsAlt = parts.includes('alt');
  if (wantsMod !== (isMac ? event.metaKey : event.ctrlKey) || wantsAlt !== event.altKey) return false;
  // Signs such as ? need Shift on some keyboards and not on others.
  if (/^[a-z0-9]$|^Arrow|^F\d/i.test(key) && wantsShift !== event.shiftKey) return false;
  return event.key.toLowerCase() === key.toLowerCase();
}

/**
 * Listens for a key while the component is on the page: `useShortcut('mod+k', 'Search', open)`.
 * It keeps quiet while somebody types, unless the shortcut uses Ctrl or Command, and while a dialog is open.
 */
export function useShortcut(keys: string, label: string, run: (event: KeyboardEvent) => void, { group = 'Everywhere', enabled = true }: { group?: string; enabled?: boolean } = {}) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    if (!enabled) return;
    const shortcut: Shortcut = { id: newId(6), keys, label, group };
    publish([...active, shortcut]);
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || !isShortcut(event, keys)) return;
      if (!keys.includes('mod+') && typing(event.target)) return;
      if (document.querySelector('dialog:modal')) return;
      event.preventDefault();
      latest.current(event);
    };
    window.addEventListener('keydown', listen);
    return () => {
      window.removeEventListener('keydown', listen);
      publish(active.filter((one) => one !== shortcut));
    };
  }, [keys, label, group, enabled]);
}

const SIGNS: Record<string, string> = { mod: isMac ? '⌘' : 'Ctrl', shift: 'Shift', alt: isMac ? '⌥' : 'Alt', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', escape: 'Esc', ' ': 'Space', plus: '+', delete: 'Del' };

/** "mod+k" as people see it on their keyboard: ["Ctrl", "K"]. */
export function keyNames(keys: string): string[] {
  return keys.split('+').map((key) => SIGNS[key.toLowerCase()] ?? (key.length === 1 ? key.toUpperCase() : key));
}
