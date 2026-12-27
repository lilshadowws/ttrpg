import { Check, ChevronDown, CircleQuestionMark, SendHorizontal } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { requestRoll } from '@/core/dice';
import { newId } from '@/core/ids';
import { dispatch } from '@/core/session';
import { useSession, useSlice, useViewer } from '@/core/session/hooks';
import type { Id, SessionState } from '@/core/session/types';
import { sliceOf } from '@/core/session/engine';
import { MESSAGE_LIMIT, type ChatMessage } from '@/core/sync/slices/chat';
import { cx, IconButton, Kbd, Popover, TextInput, toast } from '@/ui';
import { COMMANDS, readLine, type Reader } from './commands';
import { useWriting, type Voice, type Writing } from './state';
import { doneTyping, tellTyping } from './typing';

/** Everyone but this person, with the names of their characters. */
function readersFor(session: SessionState, me: Id): Reader[] {
  const characters = Object.values(sliceOf(session, 'characters'));
  return Object.values(session.participants)
    .filter((person) => person.id !== me && person.role !== 'spectator')
    .sort((a, b) => Number(b.role === 'gm') - Number(a.role === 'gm') || a.joinedAt - b.joinedAt)
    .map((person) => ({
      id: person.id,
      isGm: person.role === 'gm',
      names: [
        person.name,
        ...characters
          .filter((entry) => entry.ownerId === person.id)
          .map((entry) => entry.character.name),
      ],
    }));
}

/** Who the person can speak as: themselves, their characters, and for the game master anyone at all. */
function useVoices(): Voice[] {
  const session = useSession();
  const viewer = useViewer();
  const chat = useSlice('chat');
  return useMemo(() => {
    const me = viewer ? session?.participants[viewer.id] : undefined;
    if (!session || !me) return [];
    const isGm = me.role === 'gm';
    const voices: Voice[] = Object.values(sliceOf(session, 'characters'))
      .filter((entry) => entry.ownerId === me.id || (isGm && entry.ownerId === null))
      .map(({ character }) => ({ name: character.name, color: character.color }));
    if (isGm) {
      // Voices that were lent before, the latest first.
      for (const message of [...(chat?.messages ?? [])].reverse()) {
        if (voices.length >= 8) break;
        if (message.byId !== me.id || message.name === me.name) continue;
        if (!voices.some((voice) => voice.name === message.name))
          voices.push({ name: message.name, color: message.color });
      }
    }
    return voices;
  }, [session, viewer, chat]);
}

const KINDS: { value: ChatMessage['kind']; label: string; hint: string; gmOnly?: boolean }[] = [
  { value: 'say', label: 'Say', hint: 'What you say, in the game or beside it' },
  { value: 'act', label: 'Do', hint: 'What you do: “Brom opens the door”' },
  { value: 'story', label: 'Tell', hint: 'The story itself, large, for everyone', gmOnly: true },
];

/** Where people write. The line above it reads as a sentence: "As Brom, say to everyone". */
export function Composer({ seatKey }: { seatKey: string }) {
  const session = useSession();
  const viewer = useViewer();
  const voices = useVoices();
  const [writing, change] = useWriting(seatKey);
  const box = useRef<HTMLTextAreaElement>(null);
  if (!session || !viewer) return null;
  const me = session.participants[viewer.id];
  if (!me) return null;

  const isGm = viewer.role === 'gm';
  const readers = readersFor(session, viewer.id);
  // Someone who left can no longer be written to.
  const to = writing.to.filter((id) => session.participants[id]);
  const voice = writing.voice ?? { name: me.name, color: me.color };
  const nameOf = (id: Id) => {
    const reader = readers.find((one) => one.id === id);
    return reader?.isGm ? 'the game master' : (reader?.names[0] ?? '');
  };
  const toWords =
    to.length === 0 ? 'everyone' : to.length === 1 ? nameOf(to[0]) : `${to.length} people`;

  const say = async (text: string, kind: ChatMessage['kind'], only: readonly Id[]) => {
    const message: ChatMessage = {
      id: newId(),
      at: Date.now(),
      byId: me.id,
      name: kind === 'story' ? me.name : voice.name,
      color: voice.color ?? me.color,
      text,
      kind,
      ...(only.length > 0 && { to: [...only] }),
    };
    const verdict = await dispatch({ type: 'chat/say', payload: { message } });
    if (verdict.ok) return;
    toast({ text: verdict.reason, tone: 'bad' });
    // Nothing that somebody wrote gets lost.
    if (!box.current?.value) change({ text });
  };

  const send = () => {
    const meaning = readLine(writing.text, readers, isGm);
    switch (meaning.do) {
      case 'nothing':
        if (writing.text.trim()) toast({ text: meaning.problem, tone: 'bad' });
        return;
      case 'help':
        change({ text: '' });
        box.current?.form?.querySelector<HTMLButtonElement>('[data-help]')?.click();
        return;
      case 'address':
        change({ text: '', to: meaning.to });
        return;
      case 'roll':
        change({ text: '' });
        requestRoll({
          gameId: session.gameId,
          kind: 'formula',
          formula: meaning.formula,
          ...(meaning.label && { label: meaning.label }),
          playerId: me.id,
          actorName: voice.name,
          visibility: meaning.secret || to.length > 0 ? 'gm' : 'everyone',
        }).catch((error: unknown) =>
          toast({ text: error instanceof Error ? error.message : 'The dice could not be rolled.', tone: 'bad' }),
        );
        break;
      case 'talk':
        change({ text: '' });
        void say(meaning.text, writing.kind, to);
        break;
      case 'say':
        change({ text: '' });
        void say(meaning.text, meaning.kind, meaning.to ?? to);
        break;
    }
    doneTyping();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
  const placeholder =
    writing.kind === 'story'
      ? 'What happens?'
      : writing.kind === 'act'
        ? `What does ${voice.name} do?`
        : to.length > 0
          ? `Whisper to ${toWords}`
          : 'Write to the table';

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
      className={cx('grid gap-1.5 border-t border-line p-3 transition-colors', to.length > 0 && 'bg-second-soft')}
    >
      <div className="flex items-center gap-0.5 text-sm">
        <Pick label="Speak as" words={`As ${voice.name}`}>
          {(close) => (
            <Voices
              me={{ name: me.name, color: me.color }}
              voices={voices}
              chosen={writing.voice}
              free={isGm}
              onChoose={(next) => {
                change({ voice: next });
                close();
                box.current?.focus();
              }}
            />
          )}
        </Pick>
        <Pick
          label="How to say it"
          words={KINDS.find((kind) => kind.value === writing.kind)!.label.toLowerCase()}
        >
          {(close) =>
            KINDS.filter((kind) => isGm || !kind.gmOnly).map((kind) => (
              <Option
                key={kind.value}
                chosen={writing.kind === kind.value}
                hint={kind.hint}
                onClick={() => {
                  change({ kind: kind.value });
                  close();
                  box.current?.focus();
                }}
              >
                {kind.label}
              </Option>
            ))
          }
        </Pick>
        <Pick label="Who can read it" words={`to ${toWords}`}>
          <Readers readers={readers} to={to} isGm={isGm} onChange={(next) => change({ to: next })} />
        </Pick>
        <span className="ml-auto">
          <Help isGm={isGm} />
        </span>
      </div>
      <div className="flex items-end gap-2">
        <textarea
          ref={box}
          rows={1}
          value={writing.text}
          maxLength={MESSAGE_LIMIT}
          aria-label={placeholder}
          placeholder={placeholder}
          onChange={(event) => {
            const text = event.target.value;
            change({ text });
            if (text.trim() && !text.startsWith('/')) tellTyping(voice.name, to);
          }}
          onKeyDown={onKeyDown}
          className="field-sizing-content max-h-44 min-h-11 min-w-0 flex-1 resize-none rounded-control border border-line bg-sunken px-3 py-2.25 text-ink hover:border-line-strong focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <IconButton
          icon={SendHorizontal}
          label="Send"
          type="submit"
          variant="primary"
          disabled={!writing.text.trim()}
        />
      </div>
    </form>
  );
}

/** One word of the sentence, which opens its choices. */
function Pick({
  label,
  words,
  children,
}: {
  label: string;
  words: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  return (
    <Popover
      place="top"
      label={label}
      className="w-72 !p-1.5"
      trigger={(props) => (
        <button
          type="button"
          aria-label={`${label}: ${words}`}
          className="flex h-8 min-w-0 items-center gap-1 rounded-control px-1.5 font-semibold text-soft hover:bg-raised hover:text-ink"
          {...props}
        >
          <span className="truncate">{words}</span>
          <ChevronDown size={14} className="shrink-0" />
        </button>
      )}
    >
      {children}
    </Popover>
  );
}

function Option({
  chosen,
  hint,
  color,
  onClick,
  children,
}: {
  chosen: boolean;
  hint?: string;
  color?: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-control px-3 py-2 text-left hover:bg-raised"
    >
      {color && <span className="size-3.5 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{children}</span>
        {hint && <span className="block text-sm text-faint">{hint}</span>}
      </span>
      {chosen && <Check size={17} className="shrink-0 text-accent-text" />}
    </button>
  );
}

function Voices({
  me,
  voices,
  chosen,
  free,
  onChoose,
}: {
  me: Voice;
  voices: readonly Voice[];
  chosen: Writing['voice'];
  /** May speak as anyone, which is what game masters do all evening. */
  free: boolean;
  onChoose: (voice: Voice | null) => void;
}) {
  const [name, setName] = useState('');
  const lend = () => {
    if (name.trim()) onChoose({ name: name.trim() });
  };
  return (
    <div>
      <Option chosen={chosen === null} color={me.color} onClick={() => onChoose(null)} hint="Yourself">
        {me.name}
      </Option>
      {voices.map((voice) => (
        <Option
          key={voice.name}
          chosen={chosen?.name === voice.name}
          color={voice.color ?? 'var(--ui-line-strong)'}
          onClick={() => onChoose(voice)}
        >
          {voice.name}
        </Option>
      ))}
      {free && (
        <div className="flex gap-1.5 p-1.5">
          <TextInput
            aria-label="Someone else"
            placeholder="Someone else"
            value={name}
            maxLength={40}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              lend();
            }}
          />
          <IconButton icon={Check} label="Speak as them" disabled={!name.trim()} onClick={lend} />
        </div>
      )}
    </div>
  );
}

function Readers({
  readers,
  to,
  isGm,
  onChange,
}: {
  readers: readonly Reader[];
  to: readonly Id[];
  isGm: boolean;
  onChange: (to: Id[]) => void;
}) {
  return (
    <div>
      <Option chosen={to.length === 0} onClick={() => onChange([])}>
        Everyone
      </Option>
      {readers.map((reader) => (
        <Option
          key={reader.id}
          chosen={to.includes(reader.id)}
          hint={reader.isGm ? 'The game master' : reader.names.slice(1).join(', ') || undefined}
          onClick={() =>
            onChange(to.includes(reader.id) ? to.filter((id) => id !== reader.id) : [...to, reader.id])
          }
        >
          {reader.names[0]}
        </Option>
      ))}
      {!isGm && (
        <p className="px-3 pt-1 pb-2 text-sm text-faint">
          The game runs on the game master’s device, so they can read whispers too.
        </p>
      )}
    </div>
  );
}

function Help({ isGm }: { isGm: boolean }) {
  return (
    <Popover
      place="top"
      align="end"
      label="Help for the chat"
      className="w-88"
      trigger={(props) => (
        <button
          type="button"
          data-help=""
          aria-label="Help for the chat"
          data-tip="Help for the chat"
          className="grid size-8 place-items-center rounded-control text-faint hover:bg-raised hover:text-ink"
          {...props}
        >
          <CircleQuestionMark size={17} />
        </button>
      )}
    >
      <h3 className="font-display text-2xl">Quick ways to write</h3>
      <dl className="mt-3 grid gap-2.5">
        {COMMANDS.filter((command) => isGm || !command.gmOnly).map((command) => (
          <div key={command.use}>
            <dt className="font-semibold">{command.use}</dt>
            <dd className="text-sm text-soft">{command.help}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-soft">
        <Kbd>Enter</Kbd> sends, <Kbd>Shift</Kbd> with <Kbd>Enter</Kbd> starts a new line. **Two stars** make text bold,
        *one star* makes it slanted.
      </p>
    </Popover>
  );
}
