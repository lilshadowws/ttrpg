import { useEffect, useRef, useState } from 'react';
import { dispatch, useSlice } from '@/core/session';
import { TextArea } from '@/ui';

/** The game master's own notes. They save a moment after typing stops, so that not every letter is a change of its own. */
export function Notes() {
  const saved = useSlice('gm')?.notes ?? '';
  const [text, setText] = useState(saved);
  const [base, setBase] = useState(saved);
  const [sent, setSent] = useState(saved);
  // Ideas and undo change the notes from outside. Whatever is being typed right now is never lost.
  if (saved !== base) {
    setBase(saved);
    if (saved !== sent) {
      if (text === base) setText(saved);
      else if (saved.startsWith(base)) setText(text + saved.slice(base.length));
    }
  }
  const latest = useRef({ text, saved });
  useEffect(() => {
    latest.current = { text, saved };
  });
  useEffect(() => {
    if (text === saved) return;
    const timer = setTimeout(() => {
      setSent(text);
      void dispatch({ type: 'gm/notes', payload: { notes: text } });
    }, 700);
    return () => clearTimeout(timer);
  }, [text, saved]);
  useEffect(
    () => () => {
      const { text, saved } = latest.current;
      if (text !== saved) void dispatch({ type: 'gm/notes', payload: { notes: text } });
    },
    [],
  );
  return (
    <section>
      <h3 className="font-display text-xl">Notes</h3>
      <TextArea aria-label="Your notes" className="mt-2" rows={9} value={text} onChange={(event) => setText(event.target.value)} placeholder="What the players don't know yet: who lies, what waits behind the door, how it could end." />
    </section>
  );
}
