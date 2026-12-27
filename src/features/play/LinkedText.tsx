import { Link2 } from 'lucide-react';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, cx, TextArea } from '@/ui';
import { suggest, useTargets, type Target } from './NameLinks';

/** A text field that helps with links: two square brackets offer the heroes, pages and rules with that name. */
export function LinkedText({
  label,
  value,
  onChange,
  rows,
  placeholder,
  className,
  autoFocus,
  except,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /** Key of a target that makes no sense here, such as the page itself. */
  except?: string;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const list = useId();
  const all = useTargets();
  const targets = useMemo(() => (except ? all.filter((target) => target.key !== except) : all), [all, except]);
  /** What stands between the brackets and the cursor, or null while no link is being written. */
  const [typed, setTyped] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const found = useMemo(() => (typed === null ? [] : suggest(targets, typed)), [targets, typed]);
  const current = Math.min(at, found.length - 1);

  const look = () => {
    const field = box.current;
    if (!field) return;
    const match = /\[\[([^\]|\n]{0,40})$/.exec(field.value.slice(0, field.selectionStart));
    const next = match ? match[1]! : null;
    if (next !== typed) setAt(0);
    setTyped(next);
  };
  /** Writes text at the cursor and puts the cursor behind it. */
  const put = (from: number, to: number, text: string) => {
    const field = box.current!;
    onChange(field.value.slice(0, from) + text + field.value.slice(to));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(from + text.length, from + text.length);
      look();
    });
  };
  const choose = (target: Target) => {
    const field = box.current!;
    const cursor = field.selectionStart;
    const closed = field.value.startsWith(']]', cursor);
    put(cursor - (typed?.length ?? 0), cursor + (closed ? 2 : 0), `${target.name}]]`);
  };
  const begin = () => {
    const field = box.current!;
    const { selectionStart: from, selectionEnd: to, value: text } = field;
    // Marked words become the link themselves.
    if (to > from) put(from, to, `[[${text.slice(from, to).trim()}]]`);
    else put(from, to, `${from > 0 && !/\s/.test(text[from - 1]!) ? ' ' : ''}[[`);
  };
  const keys = (event: KeyboardEvent) => {
    if (typed === null || !found.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') setAt((current + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
    else if (event.key === 'Enter' || event.key === 'Tab') choose(found[current]!);
    else if (event.key === 'Escape') setTyped(null);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className={className}>
      <div className="relative">
        <TextArea
          ref={box}
          aria-label={label}
          aria-controls={typed === null ? undefined : list}
          autoFocus={autoFocus}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onChange(event.target.value);
            look();
          }}
          onSelect={look}
          onKeyDown={keys}
          onBlur={() => setTyped(null)}
        />
        {typed !== null && found.length > 0 && (
          <ul id={list} role="listbox" aria-label="Link to" className="paper absolute inset-x-0 top-full z-20 mt-1 rounded-card bg-panel p-1.5 shadow-pop">
            {found.map((target, index) => {
              const Icon = target.icon;
              return (
                <li key={target.key} role="option" aria-selected={index === current}>
                  <button
                    type="button"
                    tabIndex={-1}
                    // The text field keeps the focus, so that writing goes on.
                    onPointerDown={(event) => event.preventDefault()}
                    onClick={() => choose(target)}
                    className={cx('flex w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left', index === current ? 'bg-accent-soft' : 'hover:bg-raised')}
                  >
                    <Icon size={18} className="shrink-0 text-soft" />
                    <span className="min-w-0 flex-1 truncate font-medium">{target.name}</span>
                    <span className="shrink-0 text-sm text-soft">{target.kind}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <Button size="sm" variant="ghost" icon={Link2} className="mt-1" onPointerDown={(event) => event.preventDefault()} onClick={begin} data-tip="To a hero, a creature, a rule or another page">
        Add a link
      </Button>
    </div>
  );
}
