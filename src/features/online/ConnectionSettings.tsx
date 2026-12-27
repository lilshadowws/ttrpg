import { Check, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePref } from '@/core/storage';
import { Button, cx, Field, Spinner, TextInput } from '@/ui';
import { OWN_RELAY, parseRelay } from './config';
import type { TestResult } from './connectionTest';

/** For the evening when something does not connect: what works from here, and a relay of your own. */
export function ConnectionSettings({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className={cx('group rounded-panel bg-panel', className)}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex list-none items-center gap-3 rounded-panel px-6 py-4 hover:bg-raised [&::-webkit-details-marker]:hidden">
        <ChevronRight
          size={20}
          className="shrink-0 text-soft transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <span className="text-lg font-semibold">Connection</span>
        <span className="text-soft">Test it before the game, or add a relay of your own</span>
      </summary>
      {open && (
        <div className="grid gap-8 px-6 pt-2 pb-6 lg:grid-cols-2">
          <Test />
          <OwnRelay />
        </div>
      )}
    </details>
  );
}

function Test() {
  const [result, setResult] = useState<TestResult | null>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const run = () => {
    stop.current?.();
    void import('./connectionTest').then(({ testConnection }) => {
      stop.current = testConnection(setResult);
    });
  };
  const working = result?.relays.filter((relay) => relay.state === 'works').length ?? 0;
  return (
    <div>
      <h3 className="font-semibold">Does it work from here?</h3>
      <p className="mt-1 text-sm text-soft">
        One relay that works is enough. A direct connection makes everything faster.
      </p>
      <Button size="sm" className="mt-3" onClick={run} disabled={result !== null && !result.done}>
        {result ? 'Test again' : 'Test the connection'}
      </Button>
      {result && (
        <>
          <ul className="mt-4 grid gap-1.5">
            {result.relays.map((relay) => (
              <li key={relay.label} className="flex items-center gap-2.5">
                <Mark state={relay.state} />
                <span className="min-w-0 flex-1 truncate">{relay.label}</span>
                <span className="nums text-sm text-soft">
                  {relay.state === 'works' ? `${relay.delay} ms` : relay.state === 'fails' ? 'no answer' : ''}
                </span>
              </li>
            ))}
            <li className="flex items-center gap-2.5">
              <Mark
                state={
                  result.direct === 'trying' ? 'trying' : result.direct === 'likely' ? 'works' : 'fails'
                }
              />
              Direct connection
            </li>
          </ul>
          {(result.done || (working > 0 && result.direct !== 'trying')) && (
            <p className="mt-3 text-sm font-medium" role="status">
              {working > 0
                ? result.direct === 'likely'
                  ? 'Everything is ready for an online game.'
                  : 'You can play online. Messages go through a relay, which is a little slower.'
                : 'No relay answers. This network may block them. Try another network, such as a phone hotspot.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Mark({ state }: { state: 'trying' | 'works' | 'fails' }) {
  if (state === 'trying') return <Spinner label="" className="!gap-0 [&_svg]:size-5" />;
  return state === 'works' ? (
    <Check size={20} className="shrink-0 text-good" aria-label="Works" />
  ) : (
    <X size={20} className="shrink-0 text-bad" aria-label="Does not work" />
  );
}

function OwnRelay() {
  const [saved, setSaved] = usePref(OWN_RELAY, '');
  const [text, setText] = useState(saved);
  const wrong = text.trim() !== '' && !parseRelay(text);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!wrong) setSaved(text.trim());
      }}
    >
      <Field
        label="Your own relay"
        hint="Any MQTT server that accepts WebSocket connections. It is used next to the public ones, and your invite links tell your players about it. It counts from the next time you open a table."
        error={wrong ? 'This is not a complete address. It starts with wss://' : undefined}
      >
        <TextInput
          value={text}
          placeholder="wss://name:password@relay.example/mqtt"
          spellCheck={false}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      <Button type="submit" size="sm" className="mt-3" disabled={wrong || text.trim() === saved}>
        {text.trim() === '' && saved ? 'Remove the relay' : 'Save the relay'}
      </Button>
    </form>
  );
}
