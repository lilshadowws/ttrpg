import { registerIntentResolver } from '../../session/engine';
import type { Id, SessionAction, Slice } from '../../session/types';
import { ALLOWED, refuse } from '../../session/types';
import { cleanColor, cleanName } from '../protocol';

/** What people say at the table. Works the same at one device and online. */
export interface ChatMessage {
  id: Id;
  at: number;
  /** The participant who wrote it. */
  byId: Id;
  /** The name to show: the person's, or their character's when they speak as one. */
  name: string;
  color?: string;
  text: string;
  /** 'say' is talk, 'act' describes what someone does, 'story' is narration by the game master. */
  kind: 'say' | 'act' | 'story';
  /** Only these participants can read it, next to the writer and the game master. */
  to?: Id[];
}

export interface ChatState {
  messages: ChatMessage[];
}

export interface ChatActions {
  'chat/say': { message: ChatMessage };
  'chat/remove': { id: Id };
  'chat/clear': Record<string, never>;
}

declare module '@/core/session/types' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface SessionActions extends ChatActions {}
  interface SessionSlices {
    chat: ChatState;
  }
}

/** People who join late download the chat, so it has an end. */
export const CHAT_LIMIT = 300;
export const MESSAGE_LIMIT = 2_000;

const views = new WeakMap<ChatState, Map<Id, ChatState>>();

export const chatSlice: Slice<ChatState> = {
  key: 'chat',
  initial: () => ({ messages: [] }),
  reduce(slice, action) {
    const known = action as {
      [T in keyof ChatActions]: SessionAction<T, ChatActions[T]>;
    }[keyof ChatActions];
    switch (known.type) {
      case 'chat/say': {
        const { message } = known.payload;
        if (slice.messages.some((old) => old.id === message.id)) return slice;
        return { messages: [...slice.messages, message].slice(-CHAT_LIMIT) };
      }
      case 'chat/remove': {
        const messages = slice.messages.filter((message) => message.id !== known.payload.id);
        return messages.length === slice.messages.length ? slice : { messages };
      }
      case 'chat/clear':
        return slice.messages.length ? { messages: [] } : slice;
      default:
        return slice;
    }
  },
  redact(slice, viewer) {
    const mayRead = (message: ChatMessage) =>
      !message.to || message.byId === viewer.id || message.to.includes(viewer.id);
    if (slice.messages.every(mayRead)) return slice;
    let known = views.get(slice);
    if (!known) views.set(slice, (known = new Map()));
    let view = known.get(viewer.id);
    if (!view) known.set(viewer.id, (view = { messages: slice.messages.filter(mayRead) }));
    return view;
  },
  canPerform(slice, actor, action) {
    if (action.type === 'chat/say') {
      const { message } = action.payload as ChatActions['chat/say'];
      if (typeof message?.text !== 'string' || !message.text.trim())
        return refuse('Write something first.');
      if (message.text.length > MESSAGE_LIMIT) return refuse('This message is too long.');
      if (actor.role === 'gm') return ALLOWED;
      if (message.byId !== actor.id) return refuse('You can only write as yourself.');
      if (message.kind === 'story') return refuse('Only the game master narrates.');
      return ALLOWED;
    }
    if (actor.role === 'gm') return ALLOWED;
    if (action.type === 'chat/remove') {
      const { id } = action.payload as ChatActions['chat/remove'];
      if (slice.messages.some((message) => message.id === id && message.byId === actor.id))
        return ALLOWED;
    }
    return refuse('Only the game master can do this.');
  },
};

/**
 * The authority writes the message down itself: with its own clock, because the clocks of the players differ, and
 * without anything that does not belong there. A whisper to people who have left is refused. It must never become
 * something that everyone can read.
 */
registerIntentResolver('chat/say', (action, state) => {
  const { message } = action.payload as ChatActions['chat/say'];
  const writer = state.participants[message.byId];
  if (!writer) return refuse('You are not at this table.');
  const whisper = message.to !== undefined;
  const to = Array.isArray(message.to)
    ? [...new Set(message.to)].filter((id) => id !== writer.id && state.participants[id])
    : [];
  if (whisper && to.length === 0) return refuse('This person is no longer at the table.');
  const clean: ChatMessage = {
    id: String(message.id || action.id).slice(0, 64),
    at: action.at,
    byId: writer.id,
    name: cleanName(message.name, writer.name),
    color: cleanColor(message.color, writer.color),
    text: message.text.trim(),
    kind: message.kind === 'act' || message.kind === 'story' ? message.kind : 'say',
    ...(whisper && { to }),
  };
  return { type: 'chat/say', payload: { message: clean } };
});
