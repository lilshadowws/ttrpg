import { ArrowDown, MoreHorizontal, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dispatch } from '@/core/session';
import { useSlice, useViewer } from '@/core/session/hooks';
import type { ChatMessage } from '@/core/sync/slices/chat';
import { Button, confirm, Menu, Segmented, toast } from '@/ui';
import { Composer } from './Composer';
import { EventLine, MessageLine, RollLine } from './Message';
import { markSeen, useChatUi, useSeatKey, useWriting } from './state';
import { continues, dayOf, sameDay, timelineOf, type Filter } from './timeline';
import { typingWords, useTyping } from './typing';

/** Everything that is said, rolled and done at the table, in one place. */
export default function ChatPanel() {
  const seatKey = useSeatKey();
  if (!seatKey) return null;
  return <Chat key={seatKey} seatKey={seatKey} />;
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'talk', label: 'Talk' },
  { value: 'rolls', label: 'Rolls' },
];
/** Older lines come on a click, so that the panel opens at once. */
const PAGE = 120;

function Chat({ seatKey }: { seatKey: string }) {
  const viewer = useViewer();
  const chat = useSlice('chat');
  const log = useSlice('log');
  const typing = useTyping();
  const [, change] = useWriting(seatKey);
  const [filter, setFilter] = useState<Filter>('all');
  const [count, setCount] = useState(PAGE);
  const all = useMemo(() => timelineOf(chat, log, filter), [chat, log, filter]);
  const shown = all.slice(-count);
  const isGm = viewer?.role === 'gm';

  useEffect(() => {
    useChatUi.setState({ open: true });
    return () => useChatUi.setState({ open: false });
  }, []);
  // Behind another tab of the browser, nobody reads.
  useEffect(() => {
    const mark = () => {
      if (chat && document.visibilityState === 'visible') markSeen(seatKey, chat.messages);
    };
    mark();
    document.addEventListener('visibilitychange', mark);
    return () => document.removeEventListener('visibilitychange', mark);
  }, [chat, seatKey]);

  const newest = shown.at(-1);
  const { list, atEnd, toEnd } = useStickToEnd(
    newest?.id,
    newest?.is === 'message' && newest.message.byId === viewer?.id,
  );

  const remove = async (message: ChatMessage) => {
    const verdict = await dispatch({ type: 'chat/remove', payload: { id: message.id } });
    if (!verdict.ok) toast({ text: verdict.reason, tone: 'bad' });
  };
  const clear = async () => {
    const sure = await confirm({
      title: 'Empty the chat?',
      body: 'All messages disappear for everyone, also the whispers. Rolls and events stay in the log.',
      action: 'Empty the chat',
      danger: true,
    });
    if (sure) void dispatch({ type: 'chat/clear', payload: {} });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2">
        <Segmented size="sm" label="What to show" options={FILTERS} value={filter} onChange={setFilter} />
        {isGm && (
          <Menu
            label="More for the chat"
            icon={MoreHorizontal}
            size="sm"
            items={[
              {
                label: 'Empty the chat',
                icon: Trash2,
                danger: true,
                disabled: !chat?.messages.length,
                onSelect: () => void clear(),
              },
            ]}
          />
        )}
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={list} className="h-full overflow-y-auto px-3 pb-3 [overflow-anchor:none]">
          {all.length === 0 ? (
            <p className="px-2 py-10 text-center text-soft">
              {filter === 'rolls'
                ? 'Nobody has rolled yet.'
                : 'Nothing said yet. What you write here reaches everyone at the table.'}
            </p>
          ) : (
            <ol role="log" aria-label="Chat">
              {all.length > shown.length && (
                <li className="py-2 text-center">
                  <Button size="sm" variant="ghost" onClick={() => setCount(count + PAGE * 2)}>
                    Show earlier
                  </Button>
                </li>
              )}
              {shown.map((moment, index) => {
                const before = shown[index - 1];
                const newDay = !before || !sameDay(before.at, moment.at);
                return [
                  newDay && (
                    <li key={`day-${moment.at}`} className="mt-4 mb-1 text-center text-sm text-faint">
                      {dayOf(moment.at)}
                    </li>
                  ),
                  moment.is === 'message' ? (
                    <MessageLine
                      key={moment.id}
                      message={moment.message}
                      joined={!newDay && continues(before, moment)}
                      onReply={
                        moment.message.byId !== viewer?.id
                          ? () => change({ to: [moment.message.byId] })
                          : undefined
                      }
                      onRemove={
                        isGm || moment.message.byId === viewer?.id
                          ? () => void remove(moment.message)
                          : undefined
                      }
                    />
                  ) : moment.is === 'roll' ? (
                    <RollLine key={moment.id} entry={moment.entry} roll={moment.roll} />
                  ) : (
                    <EventLine key={moment.id} entry={moment.entry} />
                  ),
                ];
              })}
            </ol>
          )}
        </div>
        {!atEnd && (
          <Button
            size="sm"
            icon={ArrowDown}
            onClick={toEnd}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-pop"
          >
            Newest
          </Button>
        )}
      </div>
      <p aria-live="polite" className="h-6 truncate px-4 text-sm text-faint">
        {typingWords(typing)}
      </p>
      <Composer seatKey={seatKey} />
    </div>
  );
}

/** Follows the newest line, unless somebody scrolled up to read. What they write themselves always comes into view. */
function useStickToEnd(newest: string | undefined, own: boolean) {
  const empty = newest === undefined;
  const list = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const [atEnd, setAtEnd] = useState(true);
  const toEnd = () => {
    stuck.current = true;
    setAtEnd(true);
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  };
  useLayoutEffect(() => {
    if (own) stuck.current = true;
    if (stuck.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [newest, own]);
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const look = () => {
      stuck.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60;
      setAtEnd(stuck.current);
    };
    // Pictures, opened rolls and a smaller window change the height as well.
    const watcher = new ResizeObserver(() => {
      if (stuck.current) element.scrollTop = element.scrollHeight;
    });
    watcher.observe(element);
    if (element.firstElementChild) watcher.observe(element.firstElementChild);
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      watcher.disconnect();
      element.removeEventListener('scroll', look);
    };
  }, [empty]);
  return { list, atEnd, toEnd };
}
