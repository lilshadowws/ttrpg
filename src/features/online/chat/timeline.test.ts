import { describe, expect, it } from 'vitest';
import type { LogEntry } from '@/core/session/slices/log';
import type { ChatMessage } from '@/core/sync/slices/chat';
import { chatMarkup, continues, dayOf, timelineOf } from './timeline';

const message = (id: string, at: number, change: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  at,
  byId: 'ana',
  name: 'Ana',
  text: id,
  kind: 'say',
  ...change,
});
const entry = (id: string, at: number, roll = false): LogEntry => ({
  id,
  at,
  kind: roll ? 'roll' : 'event',
  byId: 'ana',
  name: 'Ana',
  visibility: 'all',
  ...(roll && { roll: { total: 3 } as LogEntry['roll'] }),
});

describe('the timeline of the chat', () => {
  const chat = { messages: [message('hello', 10), message('bye', 40)] };
  const log = [entry('sits down', 20), entry('attack', 30, true)];
  const ids = (filter: 'all' | 'talk' | 'rolls') => timelineOf(chat, log, filter).map(({ id }) => id);

  it('puts talk, rolls and events in one order', () => {
    expect(ids('all')).toEqual(['hello', 'sits down', 'attack', 'bye']);
    expect(ids('talk')).toEqual(['hello', 'bye']);
    expect(ids('rolls')).toEqual(['attack']);
    expect(timelineOf(undefined, undefined, 'all')).toEqual([]);
  });

  it('joins messages in a row by the same voice', () => {
    const moments = timelineOf(
      {
        messages: [
          message('a', 1),
          message('b', 2),
          message('c', 3, { name: 'Brom' }),
          message('d', 4, { name: 'Brom', to: ['tom'] }),
          message('e', 5, { name: 'Brom', to: ['tom'] }),
          message('f', 500_000, { name: 'Brom', to: ['tom'] }),
        ],
      },
      [],
      'all',
    );
    expect(moments.map((moment, index) => continues(moments[index - 1], moment))).toEqual([
      false,
      true,
      false,
      false,
      true,
      false,
    ]);
  });

  it('names days', () => {
    const now = new Date(2026, 5, 15, 12).getTime();
    expect(dayOf(now - 1_000, now)).toBe('Today');
    expect(dayOf(now - 86_400_000, now)).toBe('Yesterday');
    expect(dayOf(new Date(2026, 5, 1, 12).getTime(), now)).toBe('Monday, June 1');
  });

  it('keeps line breaks and turns addresses into links', () => {
    expect(chatMarkup('one\ntwo')).toBe('one  \ntwo');
    expect(chatMarkup('see https://example.org/map.')).toBe(
      'see [https://example.org/map](https://example.org/map).',
    );
    expect(chatMarkup('[the map](https://example.org)')).toBe('[the map](https://example.org)');
  });
});
