import { useMemo } from 'react';
import { create } from 'zustand';
import { useSessionValue, useSlice, useViewer } from '@/core/session/hooks';
import type { Id } from '@/core/session/types';
import type { ChatMessage } from '@/core/sync/slices/chat';

/** What the chat remembers on this device. Light on purpose, because the side panel counts unread messages with it. */

/** As whom somebody writes: a character, or a voice that the game master lends. */
export interface Voice {
  name: string;
  color?: string;
}

export interface Writing {
  text: string;
  /** null means as yourself. */
  voice: Voice | null;
  kind: ChatMessage['kind'];
  /** Only for these people. Empty means for everyone. */
  to: readonly Id[];
}

interface ChatUi {
  /** The chat is on the screen right now. */
  open: boolean;
  /** The messages that each person at this device has had in front of them. */
  seen: Readonly<Record<string, ReadonlySet<Id>>>;
  /** What each of them is writing. The next one who gets the device never sees it. */
  writing: Readonly<Record<string, Writing>>;
}

export const useChatUi = create<ChatUi>()(() => ({ open: false, seen: {}, writing: {} }));

const NOTHING: Writing = { text: '', voice: null, kind: 'say', to: [] };

/** One person at one table. */
export function useSeatKey(): string | null {
  const sessionId = useSessionValue((session) => session.id);
  const viewer = useViewer();
  return sessionId && viewer ? `${sessionId}/${viewer.id}` : null;
}

export function useWriting(key: string): [Writing, (change: Partial<Writing>) => void] {
  const writing = useChatUi((state) => state.writing[key]) ?? NOTHING;
  return useMemo(
    () => [
      writing,
      (change) =>
        useChatUi.setState((state) => ({
          writing: { ...state.writing, [key]: { ...(state.writing[key] ?? NOTHING), ...change } },
        })),
    ],
    [writing, key],
  );
}

/** Remembers that everything up to now was on the screen. */
export function markSeen(key: string, messages: readonly ChatMessage[]): void {
  const old = useChatUi.getState().seen[key];
  if (old?.size === messages.length && messages.every((message) => old.has(message.id))) return;
  useChatUi.setState((state) => ({
    seen: { ...state.seen, [key]: new Set(messages.map((message) => message.id)) },
  }));
}

/** Messages from others that this person has not seen yet. */
export function useUnread(): readonly ChatMessage[] {
  const key = useSeatKey();
  const viewer = useViewer();
  const chat = useSlice('chat');
  const seen = useChatUi((state) => (key ? state.seen[key] : undefined));
  return useMemo(
    () =>
      chat && viewer && seen
        ? chat.messages.filter((message) => message.byId !== viewer.id && !seen.has(message.id))
        : [],
    [chat, viewer, seen],
  );
}

export const useUnreadCount = (): number => useUnread().length;
