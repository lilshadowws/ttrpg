import { useEffect, useRef, useState } from 'react';
import { sendEvent } from '@/core/session';
import { useSessionEvent, useSlice, useViewer } from '@/core/session/hooks';
import type { Id } from '@/core/session/types';

/** "Ana is writing". Sent now and then while somebody types, and only to those who may read the message. */

const TYPING = 'chat/typing';
const EVERY = 2_500;
const LASTS = 4_500;

let lastSent = 0;

export function tellTyping(name: string, to: readonly Id[]): void {
  const now = performance.now();
  if (now - lastSent < EVERY) return;
  lastSent = now;
  sendEvent({ type: TYPING, payload: { name }, ...(to.length > 0 && { to: [...to] }) });
}

/** After sending, the next key press counts again at once. */
export function doneTyping(): void {
  lastSent = 0;
}

/** The names of everyone who is writing right now. */
export function useTyping(): readonly string[] {
  const viewer = useViewer();
  const chat = useSlice('chat');
  const [writers, setWriters] = useState<ReadonlyMap<Id, string>>(new Map());
  const timers = useRef(new Map<Id, ReturnType<typeof setTimeout>>());

  const forget = (id: Id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setWriters((old) => {
      if (!old.has(id)) return old;
      const next = new Map(old);
      next.delete(id);
      return next;
    });
  };
  useSessionEvent(({ type, payload, from }) => {
    if (type !== TYPING || from === viewer?.id) return;
    const { name } = (payload ?? {}) as { name?: unknown };
    if (typeof name !== 'string' || !name) return;
    clearTimeout(timers.current.get(from));
    timers.current.set(
      from,
      setTimeout(() => forget(from), LASTS),
    );
    setWriters((old) => (old.get(from) === name ? old : new Map(old).set(from, name.slice(0, 40))));
  });
  // The message is there, so they are done.
  const last = chat?.messages.at(-1);
  const lastWriter = last?.byId;
  useEffect(() => {
    if (lastWriter) forget(lastWriter);
  }, [last?.id, lastWriter]);
  useEffect(() => {
    const running = timers.current;
    return () => {
      for (const timer of running.values()) clearTimeout(timer);
    };
  }, []);
  return [...writers.values()];
}

export function typingWords(names: readonly string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} is writing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are writing`;
  return 'Several people are writing';
}
