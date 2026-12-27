import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Collection } from '@/core/storage';
import type { DiceCollection, DiceTray } from '../../design/types';
import { copyOf } from '../../designs';

type Design = DiceCollection | DiceTray;

interface State<T> {
  doc: T;
  past: T[];
  future: T[];
  /** What the last change was about. Changes of the same thing in a row are one step back. */
  tag: string;
  at: number;
}

/** One design on the workbench. It saves itself, and every step can be taken back. */
export function useBench<T extends Design>(first: T, shelf: Collection<T>) {
  const [state, setState] = useState<State<T>>({ doc: first, past: [], future: [], tag: '', at: 0 });
  const now = useRef(state);
  const unsaved = useRef<T | null>(null);
  const timer = useRef(0);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const doc = unsaved.current;
    unsaved.current = null;
    if (doc) await shelf.put(doc);
  }, [shelf]);

  const put = useCallback(
    (next: State<T>, save = true) => {
      now.current = next;
      setState(next);
      if (!save || next.doc.builtIn) return;
      unsaved.current = next.doc;
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 400);
    },
    [flush],
  );

  // Nothing gets lost when the page is left in the middle of a change.
  useEffect(() => {
    const leave = () => {
      if (document.hidden) void flush();
    };
    document.addEventListener('visibilitychange', leave);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      void flush();
    };
  }, [flush]);

  const open = useCallback(
    (doc: T) => {
      void flush();
      put({ doc, past: [], future: [], tag: '', at: 0 }, false);
    },
    [flush, put],
  );

  /** Changes the design. One that comes with the app is copied first. */
  const change = useCallback(
    (edit: (doc: T) => T, tag = '') => {
      const old = now.current;
      const base = old.doc.builtIn ? copyOf(old.doc, `My ${old.doc.name}`) : old.doc;
      const at = performance.now();
      const same = tag !== '' && tag === old.tag && at - old.at < 900 && old.past.length > 0;
      put({ doc: { ...edit(base), updatedAt: Date.now() }, past: same ? old.past : [...old.past, base].slice(-100), future: [], tag, at });
    },
    [put],
  );

  /** Starts a design that is saved at once. */
  const add = useCallback(
    (doc: T) => {
      open(doc);
      void shelf.put(doc);
    },
    [open, shelf],
  );

  const undo = useCallback(() => {
    const { doc, past, future } = now.current;
    const last = past.at(-1);
    if (last) put({ doc: last, past: past.slice(0, -1), future: [doc, ...future], tag: '', at: 0 });
  }, [put]);
  const redo = useCallback(() => {
    const { doc, past, future } = now.current;
    const [next, ...rest] = future;
    if (next) put({ doc: next, past: [...past, doc], future: rest, tag: '', at: 0 });
  }, [put]);

  return useMemo(
    () => ({ doc: state.doc, change, open, add, undo, redo, flush, canUndo: state.past.length > 0, canRedo: state.future.length > 0 }),
    [state, change, open, add, undo, redo, flush],
  );
}

export type Bench<T extends Design> = ReturnType<typeof useBench<T>>;
