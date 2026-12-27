import { ChevronDown, EyeOff, Lock, Play, Reply, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { showRoll, type RollResult } from '@/core/dice';
import { useSessionValue, useSlice, useViewer } from '@/core/session/hooks';
import type { LogEntry } from '@/core/session/slices/log';
import type { Id } from '@/core/session/types';
import { useAssetUrl } from '@/core/storage';
import type { ChatMessage } from '@/core/sync/slices/chat';
import { Avatar, Badge, cx, IconButton, inline, type Tone } from '@/ui';
import { useUncovered } from './rolls';
import { chatMarkup, timeOf } from './timeline';

/** One line of the chat. */

/** The picture of whoever speaks: the character when they speak as one, otherwise the person. */
export function Face({
  byId,
  name,
  color,
  size,
}: {
  byId: Id;
  name: string;
  color?: string;
  size: number;
}) {
  const characters = useSlice('characters');
  const person = useSessionValue((session) => session.participants[byId]);
  const character = Object.values(characters ?? {}).find(
    (entry) => entry.character.name === name && (entry.ownerId === byId || person?.role === 'gm'),
  )?.character;
  const picture = useAssetUrl(character?.portrait ?? (person?.name === name ? person.avatar : undefined));
  return (
    <Avatar name={name} src={picture} color={color ?? character?.color ?? person?.color} size={size} />
  );
}

/** "To Ana and Tom", in the words of the person who reads it. */
export function useWhisperWords(message: ChatMessage): string | null {
  const people = useSessionValue((session) => session.participants);
  const viewer = useViewer();
  if (!message.to || !people || !viewer) return null;
  const names = message.to.map((id) =>
    id === viewer.id
      ? 'you'
      : people[id]?.role === 'gm'
        ? 'the game master'
        : (people[id]?.name ?? 'someone who left'),
  );
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `Only to ${list}`;
}

export function MessageText({ text }: { text: string }) {
  return <span className="[overflow-wrap:anywhere]">{inline(chatMarkup(text))}</span>;
}

export function MessageLine({
  message,
  joined,
  onReply,
  onRemove,
}: {
  message: ChatMessage;
  /** Follows a message by the same voice, so the name is not needed again. */
  joined: boolean;
  onReply?: () => void;
  onRemove?: () => void;
}) {
  const person = useSessionValue((session) => session.participants[message.byId]);
  const whisper = useWhisperWords(message);
  const tools = (onReply || onRemove) && (
    <span className="absolute -top-3 right-0 flex rounded-control bg-raised opacity-0 shadow-card transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
      {onReply && <IconButton icon={Reply} label={`Whisper to ${person?.name ?? message.name}`} size="sm" onClick={onReply} />}
      {onRemove && <IconButton icon={Trash2} label="Delete this message" size="sm" onClick={onRemove} />}
    </span>
  );
  if (message.kind === 'story') {
    return (
      <li className="group relative my-3">
        <div className="paper rounded-card bg-panel px-4 py-3 text-lg leading-relaxed shadow-card">
          {whisper && <WhisperNote>{whisper}</WhisperNote>}
          <MessageText text={message.text} />
        </div>
        {tools}
      </li>
    );
  }
  const speaksAs = person && person.name !== message.name ? person.name : null;
  return (
    <li className={cx('group relative flex gap-2.5', joined ? 'mt-0.5' : 'mt-3')}>
      <span className="w-8 shrink-0 pt-0.5">
        {!joined && <Face byId={message.byId} name={message.name} color={message.color} size={32} />}
      </span>
      <div className={cx('min-w-0 flex-1', whisper && 'rounded-control bg-second-soft px-2.5 py-1.5')}>
        {!joined && (
          <p className="flex items-baseline gap-2">
            <strong className="truncate font-semibold">{message.name}</strong>
            {speaksAs && <span className="truncate text-sm text-faint">{speaksAs}</span>}
            <time className="nums ml-auto shrink-0 text-sm text-faint" dateTime={new Date(message.at).toISOString()}>
              {timeOf(message.at)}
            </time>
          </p>
        )}
        {whisper && !joined && <WhisperNote>{whisper}</WhisperNote>}
        {message.kind === 'act' ? (
          <p className="text-soft italic">
            {message.name} <MessageText text={message.text} />
          </p>
        ) : (
          <p>
            <MessageText text={message.text} />
          </p>
        )}
      </div>
      {tools}
    </li>
  );
}

function WhisperNote({ children }: { children: ReactNode }) {
  return (
    <span className="mb-0.5 flex items-center gap-1.5 text-sm text-soft">
      <Lock size={13} aria-hidden="true" /> {children}
    </span>
  );
}

export function EventLine({ entry }: { entry: LogEntry }) {
  return (
    <li className="mt-3 flex items-baseline gap-2.5 text-[0.95rem] text-soft">
      <span className="grid w-8 shrink-0 justify-items-center">
        <span
          className="size-2.5 rounded-full"
          style={{ background: entry.color ?? 'var(--ui-line-strong)' }}
        />
      </span>
      <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {entry.name && <strong className="font-semibold text-ink">{entry.name} </strong>}
        {entry.text}
        {entry.visibility !== 'all' && <NotForAll />}
      </p>
    </li>
  );
}

const NotForAll = () => (
  <EyeOff size={14} className="ml-1.5 inline text-faint" aria-label="Not everyone sees this" />
);

const TONE: Record<RollResult['outcome']['tone'], Tone> = {
  triumph: 'good',
  good: 'good',
  hope: 'second',
  neutral: 'neutral',
  bad: 'bad',
  fear: 'accent',
  disaster: 'bad',
};

/** A roll as a slip of paper: what for, how much, and on a click every single die. */
export function RollLine({ entry, roll }: { entry: LogEntry; roll: RollResult }) {
  const [open, setOpen] = useState(false);
  const uncovered = useUncovered(entry.id, entry.at);
  const { outcome, request } = roll;
  const face = (
    <span className="w-8 shrink-0 pt-0.5">
      <Face byId={entry.byId} name={entry.name} color={entry.color} size={32} />
    </span>
  );
  if (roll.hidden) {
    return (
      <li className="mt-3 flex items-center gap-2.5 text-soft">
        {face}
        <p>
          <strong className="font-semibold text-ink">{entry.name}</strong> rolled in secret.
        </p>
      </li>
    );
  }
  const label = request.label ?? roll.formula;
  const title = outcome.title && outcome.title !== String(roll.total) ? outcome.title : null;
  return (
    <li className="mt-3 flex gap-2.5">
      {face}
      <div className="paper min-w-0 flex-1 rounded-card bg-panel shadow-card">
        <button
          type="button"
          aria-expanded={open}
          disabled={!uncovered}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-3 rounded-card px-3 py-2 text-left enabled:hover:bg-raised"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-sm text-soft">
              <span className="truncate">{entry.name}</span>
              {entry.visibility !== 'all' && <NotForAll />}
            </span>
            <span className="block truncate font-semibold">{label}</span>
            {uncovered && title && (
              <Badge tone={TONE[outcome.tone]} className="mt-1">
                {title}
              </Badge>
            )}
          </span>
          {uncovered ? (
            <span className="nums text-3xl leading-none font-bold">{roll.total}</span>
          ) : (
            <span className="animate-pulse text-sm text-soft">Rolling</span>
          )}
          <ChevronDown
            size={16}
            className={cx('shrink-0 text-faint transition-transform', open && 'rotate-180')}
          />
        </button>
        {open && uncovered && (
          <div className="border-t border-line px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-1">
              {roll.dice.slice(0, 40).map((die) => (
                <span
                  key={die.id}
                  data-tip={`d${die.sides}${die.role ? `, ${die.role}` : ''}${die.kept ? '' : ', not counted'}`}
                  className={cx(
                    'nums grid h-7 min-w-7 place-items-center rounded-md border-2 border-line px-1 text-sm font-bold',
                    !die.kept && 'line-through opacity-45',
                    die.role === 'hope' && 'border-second',
                    die.role === 'fear' && 'border-accent',
                  )}
                >
                  {die.face ?? die.value}
                </span>
              ))}
              {roll.dice.length > 40 && (
                <span className="text-sm text-soft">and {roll.dice.length - 40} more</span>
              )}
            </div>
            <p className="nums mt-2 text-sm text-soft">{roll.breakdown}</p>
            {outcome.detail && <p className="mt-1.5 text-sm">{outcome.detail}</p>}
            <div className="mt-1.5 flex items-center justify-between text-sm text-faint">
              <span className="nums">
                {timeOf(entry.at)}, {roll.formula}
              </span>
              <IconButton
                icon={Play}
                label="Throw these dice again on this screen"
                size="sm"
                onClick={() => void showRoll(roll)}
              />
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
