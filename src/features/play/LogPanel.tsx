import { BookText, EyeOff, Play, Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { showRoll, type RollResult } from '@/core/dice';
import { newId } from '@/core/ids';
import { dispatch, useSlice, type LogEntry } from '@/core/session';
import { useUncovered } from '@/features/online/chat/rolls';
import { confirm, cx, IconButton, inline, Segmented, TextInput } from '@/ui';
import { useTable } from './context';
import { NameLinks } from './NameLinks';
import { PanelTitle } from './parts';
import { RecapDialog } from './RecapDialog';

const TONE: Record<RollResult['outcome']['tone'], string> = {
  triumph: 'bg-good text-white',
  good: 'bg-good text-white',
  hope: 'bg-second text-second-ink',
  neutral: 'bg-raised text-ink',
  bad: 'bg-bad text-white',
  fear: 'bg-accent text-accent-ink',
  disaster: 'bg-bad text-white',
};

const time = new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit', hour12: false });

/** Every roll and event at this table, newest at the bottom. */
export function LogPanel() {
  const { isGm, viewer } = useTable();
  const log = useSlice('log');
  const [show, setShow] = useState<'all' | 'rolls'>('all');
  const [text, setText] = useState('');
  const [recap, setRecap] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  const entries = (log ?? []).filter((entry) => show === 'all' || entry.kind === 'roll');
  const last = entries.at(-1)?.id;
  // Newer browsers return a promise from scrollIntoView, which must not become the clean-up function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [last]);

  const write = () => {
    if (!text.trim()) return;
    const entry: LogEntry = { id: newId(), at: Date.now(), kind: 'event', byId: viewer.id, name: '', text: text.trim(), visibility: 'all' };
    void dispatch({ type: 'log/add', payload: { entry } });
    setText('');
  };
  const clear = async () => {
    if (await confirm({ title: 'Empty the log?', body: 'All rolls and events of this table are removed for everyone.', action: 'Empty the log', danger: true })) {
      void dispatch({ type: 'log/clear', payload: {} });
    }
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <PanelTitle
        action={
          <span className="flex items-center gap-1">
            <Segmented
              size="sm"
              label="What to show"
              value={show}
              onChange={setShow}
              options={[
                { value: 'all', label: 'All' },
                { value: 'rolls', label: 'Rolls' },
              ]}
            />
            <IconButton icon={BookText} label="The story so far" size="sm" onClick={() => setRecap(true)} />
            {isGm && <IconButton icon={Trash2} label="Empty the log" size="sm" onClick={() => void clear()} disabled={!log?.length} />}
          </span>
        }
      >
        What happened
      </PanelTitle>
      <NameLinks>
        <ol className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
          {!entries.length && <li className="py-6 text-center text-soft">Rolls and events show up here.</li>}
          {entries.map((entry) => (entry.roll ? <RollLine key={entry.id} entry={entry} roll={entry.roll} /> : <EventLine key={entry.id} entry={entry} />))}
          <li ref={end} />
        </ol>
      </NameLinks>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          write();
        }}
      >
        <TextInput aria-label="Write down what happened" placeholder="Write down what happened" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} />
        <IconButton icon={Send} label="Add to the log" type="submit" variant="secondary" disabled={!text.trim()} />
      </form>
      {recap && <RecapDialog onClose={() => setRecap(false)} />}
    </div>
  );
}

function EventLine({ entry }: { entry: LogEntry }) {
  return (
    <li className="flex gap-2 py-1.5 text-[0.95rem] text-soft">
      <span className="mt-2 size-2 shrink-0 rounded-full" style={{ background: entry.color ?? 'var(--ui-line-strong)' }} />
      <p className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        {entry.name && <strong className="font-semibold text-ink">{entry.name} </strong>}
        {inline(entry.text ?? '')}
        {entry.visibility !== 'all' && <EyeOff size={13} className="ml-1.5 inline" aria-label="Not everyone sees this" />}
      </p>
    </li>
  );
}

function RollLine({ entry, roll }: { entry: LogEntry; roll: RollResult }) {
  const { outcome } = roll;
  // The log must not give a result away while the dice are still rolling.
  const uncovered = useUncovered(roll.id, entry.at);
  if (!uncovered) {
    return (
      <li className="py-1.5 text-[0.95rem] text-soft">
        <strong className="font-semibold text-ink">{entry.name}</strong> throws the dice
      </li>
    );
  }
  if (roll.hidden) {
    return (
      <li className="py-1.5 text-[0.95rem] text-soft">
        <strong className="font-semibold text-ink">{entry.name}</strong> rolled in secret.
      </li>
    );
  }
  return (
    <li className="py-1.5">
      <div className="paper rounded-card bg-panel p-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-sm text-soft">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: entry.color ?? 'var(--ui-line-strong)' }} />
              <strong className="truncate font-semibold text-ink">{entry.name}</strong>
              <time className="nums ml-auto shrink-0">{time.format(entry.at)}</time>
              {entry.visibility !== 'all' && <EyeOff size={14} className="shrink-0" aria-label="Not everyone sees this" />}
            </p>
            <p className="truncate font-semibold">{roll.request.label ?? roll.formula}</p>
          </div>
          <span className="nums text-3xl leading-none font-bold">{roll.total}</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {roll.dice.slice(0, 14).map((die) => (
            <span
              key={die.id}
              data-tip={`d${die.sides}${die.role ? `, ${die.role}` : ''}${die.kept ? '' : ', not counted'}`}
              className={cx('nums grid h-7 min-w-7 place-items-center rounded-md border-2 border-line px-1 text-sm font-bold', !die.kept && 'line-through opacity-45', die.role === 'hope' && 'border-second', die.role === 'fear' && 'border-accent')}
            >
              {die.face ?? die.value}
            </span>
          ))}
          {roll.dice.length > 14 && <span className="text-sm text-soft">and {roll.dice.length - 14} more</span>}
          <IconButton icon={Play} label="Throw these dice again on the screen" size="sm" className="ml-auto" onClick={() => void showRoll(roll)} />
        </div>
        {outcome.title && outcome.title !== String(roll.total) && <p className={cx('mt-2 w-fit rounded-full px-3 py-0.5 text-sm font-semibold', TONE[outcome.tone])}>{outcome.title}</p>}
        {outcome.detail && <p className="mt-1.5 text-sm text-soft">{outcome.detail}</p>}
      </div>
    </li>
  );
}
