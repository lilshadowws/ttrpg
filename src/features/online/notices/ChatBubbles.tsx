import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useSessionValue, useSlice, useViewer } from '@/core/session/hooks';
import { openSessionTab } from '@/core/shell';
import type { ChatMessage } from '@/core/sync/slices/chat';
import { cx, IconButton } from '@/ui';
import { Face, MessageText, useWhisperWords } from '../chat/Message';
import { markSeen, useChatUi, useSeatKey, useUnread } from '../chat/state';

function useGone(): [ReadonlySet<string>, (id: string) => void] {
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  return [gone, (id) => setGone((old) => new Set(old).add(id))];
}

/** Messages that arrive while the chat is closed show for a moment, so that nobody has to keep it open. */
export function ChatBubbles() {
  const unread = useUnread();
  const watching = useViewer()?.role === 'spectator';
  const [gone, dismiss] = useGone();
  useChatMemory();
  const talk = unread
    .filter((message) => message.kind !== 'story')
    .slice(-3)
    .filter((message) => !gone.has(message.id));
  if (talk.length === 0) return null;
  return (
    <ul className="grid gap-2">
      {talk.map((message) => (
        <Bubble key={message.id} message={message} onGone={() => dismiss(message.id)} still={watching} />
      ))}
    </ul>
  );
}

/** The latest piece of the story, large over the board. */
export function Narration() {
  const story = useUnread().findLast((message) => message.kind === 'story');
  const watching = useViewer()?.role === 'spectator';
  const [gone, dismiss] = useGone();
  // Something new to look at is more important than words that were read out before.
  const turn = useSlice('room')?.showing?.turn;
  const [lastTurn, setLastTurn] = useState(turn);
  if (turn !== lastTurn) {
    setLastTurn(turn);
    if (turn !== undefined && story) dismiss(story.id);
  }
  if (!story || gone.has(story.id)) return null;
  return <Story key={story.id} message={story} onGone={() => dismiss(story.id)} large={watching} />;
}

/** What was said before somebody sat down is not news. */
function useChatMemory(): void {
  const key = useSeatKey();
  const chat = useSlice('chat');
  useEffect(() => {
    if (key && chat && !useChatUi.getState().seen[key]) markSeen(key, chat.messages);
  }, [key, chat]);
}

/** Long enough to read it, also for slow readers. */
function useTimeToRead(text: string, least: number, most: number, onOver: () => void): void {
  const over = useRef(onOver);
  useEffect(() => {
    over.current = onOver;
  });
  useEffect(() => {
    const timer = setTimeout(() => over.current(), Math.min(most, least + text.length * 60));
    return () => clearTimeout(timer);
  }, [text, least, most]);
}

function Bubble({ message, onGone, still }: { message: ChatMessage; onGone: () => void; still: boolean }) {
  const navigate = useNavigate();
  const sessionId = useSessionValue((session) => session.id);
  const whisper = useWhisperWords(message);
  useTimeToRead(message.text, 6_000, 16_000, onGone);
  const open = () => {
    onGone();
    openSessionTab('chat');
    void navigate(`/play/${sessionId}`);
  };
  return (
    <li className="paper pointer-events-auto relative flex animate-rise items-start gap-2.5 rounded-card bg-panel py-2.5 pr-10 pl-3 shadow-pop">
      <Face byId={message.byId} name={message.name} color={message.color} size={30} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {still ? (
            message.name
          ) : (
            <button type="button" onClick={open} className="text-left after:absolute after:inset-0">
              {message.name}
            </button>
          )}
          {whisper && <span className="ml-1.5 font-normal text-soft">{whisper.toLowerCase()}</span>}
        </p>
        <p className={cx('line-clamp-4', message.kind === 'act' && 'italic')}>
          {message.kind === 'act' && `${message.name} `}
          <MessageText text={message.text} />
        </p>
      </div>
      {!still && (
        <IconButton
          icon={X}
          label="Dismiss"
          size="sm"
          className="absolute top-1 right-1 z-1"
          onClick={onGone}
        />
      )}
    </li>
  );
}

/** Narration, like a title card in an old film. */
function Story({ message, onGone, large }: { message: ChatMessage; onGone: () => void; large: boolean }) {
  useTimeToRead(message.text, 7_000, 30_000, onGone);
  return (
    <div
      role="status"
      className={cx(
        'paper plaque plaque-frame fixed left-[calc((100%-var(--side,0px))/2)] z-41 w-max -translate-x-1/2 animate-rise bg-panel text-center shadow-pop',
        large
          ? 'bottom-[7vh] max-w-[min(72ch,88vw)] px-[4vmin] py-[3.4vmin] text-[clamp(1.35rem,2.9vmin,2.75rem)] leading-relaxed'
          : 'bottom-[calc(var(--low,0px)+2rem)] max-w-[min(38rem,90vw,100vw-var(--side,0px)-13rem)] px-9 py-6 text-xl leading-relaxed max-md:max-w-[90vw]',
      )}
    >
      <MessageText text={message.text} />
      {!large && (
        <IconButton icon={X} label="Dismiss" size="sm" className="absolute top-2 right-2" onClick={onGone} />
      )}
    </div>
  );
}
