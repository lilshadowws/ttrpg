import type { KeyboardEvent, ReactNode } from 'react';
import { cx } from './cx';
import type { IconType } from './Button';

export interface Choice<T extends string> {
  value: T;
  label: string;
  icon?: IconType;
  count?: number;
  disabled?: boolean;
}

function moveBetween(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  event.preventDefault();
  const all = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
  const next = all[(all.indexOf(document.activeElement as HTMLButtonElement) + step + all.length) % all.length];
  next?.focus();
  next?.click();
}

/** Parts of one screen. You render the chosen part yourself, below. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
  compact,
}: {
  tabs: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div role="tablist" aria-label={label} onKeyDown={moveBetween} className={cx('flex gap-1 overflow-x-auto scrollbar-none border-b border-line', className)}>
      {tabs.map(({ value: id, label: name, icon: Icon, count, disabled }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={cx(
              '-mb-px inline-flex shrink-0 items-center gap-2 border-b-3 font-semibold whitespace-nowrap transition-colors focus-visible:outline-offset-[-3px]',
              compact ? 'h-10 px-3 text-sm' : 'h-12 px-4',
              active ? 'border-accent text-ink' : 'border-transparent text-soft hover:text-ink',
            )}
          >
            {Icon && <Icon size={compact ? 16 : 18} />}
            {name}
            {count !== undefined && <span className="nums text-faint">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** One of two to five short choices, all in sight. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
  size = 'md',
  full,
}: {
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
  full?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} onKeyDown={moveBetween} className={cx('inline-flex rounded-control bg-sunken p-1', full && 'w-full', className)}>
      {options.map(({ value: id, label: name, icon: Icon, disabled }) => {
        const active = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(id)}
            className={cx(
              'inline-flex flex-1 items-center justify-center gap-2 rounded-[0.45rem] font-semibold whitespace-nowrap transition-colors disabled:opacity-40',
              size === 'sm' ? 'h-8 px-3 text-sm' : 'h-9 px-4',
              active ? 'bg-accent text-accent-ink' : 'text-soft hover:text-ink',
            )}
          >
            {Icon && <Icon size={17} />}
            {name}
          </button>
        );
      })}
    </div>
  );
}

/** How much of something is left or done. */
export function ProgressBar({
  value,
  max = 1,
  color = 'var(--ui-accent)',
  label,
  text,
  className,
}: {
  value: number;
  max?: number;
  color?: string;
  label: string;
  /** Written on the bar, such as "18 of 27". */
  text?: ReactNode;
  className?: string;
}) {
  const part = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cx('relative overflow-hidden rounded-full bg-sunken', text ? 'h-6' : 'h-2.5', className)}
    >
      <div className="h-full rounded-full transition-[width] duration-300 ease-out" style={{ width: `${part * 100}%`, background: color }} />
      {text && <span className="nums absolute inset-0 grid place-items-center text-sm font-semibold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.75)]">{text}</span>}
    </div>
  );
}

/**
 * A row of marks for things you count one by one, such as Hope, wounds or uses. Click a mark to fill up to
 * it, and click the last filled one to take it away.
 */
export function Pips({
  value,
  max,
  onChange,
  label,
  color = 'var(--ui-accent)',
  shape = 'round',
  size = 20,
  className,
}: {
  value: number;
  max: number;
  onChange?: (value: number) => void;
  label: string;
  color?: string;
  shape?: 'round' | 'diamond' | 'square';
  size?: number;
  className?: string;
}) {
  const mark = shape === 'round' ? 'rounded-full' : shape === 'diamond' ? 'rotate-45 scale-78 rounded-[3px]' : 'rounded-[4px]';
  return (
    <div role="group" aria-label={`${label}: ${value} of ${max}`} className={cx('flex flex-wrap items-center gap-1.5', className)}>
      {Array.from({ length: max }, (_, index) => {
        const filled = index < value;
        const face = (
          <span
            className={cx('block border-2 transition-[background-color,transform] duration-150', mark)}
            style={{ width: size, height: size, borderColor: color, background: filled ? color : 'transparent' }}
          />
        );
        return onChange ? (
          <button
            key={index}
            type="button"
            aria-label={`${label} ${index + 1}`}
            aria-pressed={filled}
            onClick={() => onChange(index + 1 === value ? index : index + 1)}
            className="rounded-[4px] hover:brightness-125 active:scale-90"
          >
            {face}
          </button>
        ) : (
          <span key={index}>{face}</span>
        );
      })}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line-strong bg-sunken px-1.5 py-0.5 font-sans text-sm font-semibold text-soft">{children}</kbd>;
}
