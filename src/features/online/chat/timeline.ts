import type { RollResult } from '@/core/dice/types';
import type { LogEntry, LogState } from '@/core/session/slices/log';
import type { ChatMessage, ChatState } from '@/core/sync/slices/chat';

/** What was said, rolled and done, in the order it happened. */

export type Moment =
  | { is: 'message'; id: string; at: number; message: ChatMessage }
  | { is: 'roll'; id: string; at: number; entry: LogEntry; roll: RollResult }
  | { is: 'event'; id: string; at: number; entry: LogEntry };

export type Filter = 'all' | 'talk' | 'rolls';

export function timelineOf(
  chat: ChatState | undefined,
  log: LogState | undefined,
  filter: Filter,
): Moment[] {
  const moments: Moment[] = [];
  if (filter !== 'rolls') {
    for (const message of chat?.messages ?? [])
      moments.push({ is: 'message', id: message.id, at: message.at, message });
  }
  if (filter !== 'talk') {
    for (const entry of log ?? []) {
      const { id, at, roll } = entry;
      if (roll) moments.push({ is: 'roll', id, at, entry, roll });
      else if (filter === 'all') moments.push({ is: 'event', id, at, entry });
    }
  }
  return moments.sort((a, b) => a.at - b.at);
}

const PAUSE = 5 * 60 * 1_000;
const readers = (message: ChatMessage) => [...(message.to ?? [])].sort().join();

/** Several messages in a row by the same voice share one name. */
export function continues(before: Moment | undefined, now: Moment): boolean {
  if (before?.is !== 'message' || now.is !== 'message') return false;
  const [a, b] = [before.message, now.message];
  return (
    a.kind === 'say' &&
    b.kind === 'say' &&
    a.byId === b.byId &&
    a.name === b.name &&
    readers(a) === readers(b) &&
    b.at - a.at < PAUSE
  );
}

export function sameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

const clock = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long' });

export const timeOf = (at: number): string => clock.format(at);

export function dayOf(at: number, now = Date.now()): string {
  if (sameDay(at, now)) return 'Today';
  if (sameDay(at, now - 24 * 60 * 60 * 1_000)) return 'Yesterday';
  return day.format(at);
}

/** Chat keeps its line breaks, and addresses become links. The shared Markdown part does the rest. */
export function chatMarkup(text: string): string {
  return text
    .replace(/(?<![([])\bhttps?:\/\/[^\s<>()]+/g, (address) => {
      const end = /[.,;:!?'"]+$/.exec(address)?.[0] ?? '';
      const clean = address.slice(0, address.length - end.length);
      return `[${clean}](${clean})${end}`;
    })
    .replace(/\n/g, '  \n');
}
