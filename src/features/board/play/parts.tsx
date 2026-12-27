import type { ComponentProps, ReactNode } from 'react';
import { cx, type IconType } from '@/ui';

/** A piece of cloth that floats over the board and holds controls. */
export function Float({ className, ...rest }: ComponentProps<'div'>) {
  return <div className={cx('cloth pointer-events-auto rounded-panel bg-panel/92 shadow-pop backdrop-blur-sm', className)} {...rest} />;
}

/** A sheet of paper that floats over the board. */
export function Sheet({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={cx('paper pointer-events-auto flex animate-rise flex-col overflow-hidden rounded-panel bg-panel text-ink shadow-pop', className)} {...rest} />;
}

/** One line of a menu that opened at the pointer. */
export function Item({ icon: Icon, children, hint, danger, disabled, onClick }: { icon?: IconType; children: ReactNode; hint?: string; danger?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cx('flex w-full items-center gap-3 rounded-control px-3 py-2 text-left hover:bg-raised focus-visible:bg-raised focus-visible:outline-none disabled:opacity-45', danger && 'text-bad')}
    >
      {Icon && <Icon size={18} className="shrink-0" />}
      <span className="min-w-0 flex-1">
        {children}
        {hint && <span className="block text-sm text-faint">{hint}</span>}
      </span>
    </button>
  );
}

/** Small round choices in one row, such as the side a figure is on. */
export function Choices<T extends string>({ label, value, options, onChange }: { label: string; value: T | undefined; options: readonly { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="px-3 py-1.5" role="group" aria-label={label}>
      <p className="text-sm text-faint">{label}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={cx('h-8 rounded-full px-3 text-sm font-medium', option.value === value ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:bg-line hover:text-ink')}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
