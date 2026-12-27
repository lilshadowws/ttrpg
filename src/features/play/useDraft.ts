import { useEffect, useRef, useState } from 'react';

/**
 * Text that saves itself a moment after typing stops, so that not every letter is a change of its own.
 * Changes from outside are taken over, and whatever is being typed right now is never lost.
 */
export function useDraft(saved: string, save: (text: string) => void): [string, (text: string) => void] {
  const [text, setText] = useState(saved);
  const [base, setBase] = useState(saved);
  const [sent, setSent] = useState(saved);
  if (saved !== base) {
    setBase(saved);
    if (saved !== sent) {
      if (text === base) setText(saved);
      else if (saved.startsWith(base)) setText(text + saved.slice(base.length));
    }
  }
  const latest = useRef({ text, saved, save });
  useEffect(() => {
    latest.current = { text, saved, save };
  });
  useEffect(() => {
    if (text === saved) return;
    const timer = setTimeout(() => {
      setSent(text);
      latest.current.save(text);
    }, 700);
    return () => clearTimeout(timer);
  }, [text, saved]);
  useEffect(
    () => () => {
      const { text, saved, save } = latest.current;
      if (text !== saved) save(text);
    },
    [],
  );
  return [text, setText];
}
