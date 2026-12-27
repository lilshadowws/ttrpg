import { Minus, Plus, Search, X } from 'lucide-react';
import { createContext, useContext, useId, useState, type ComponentProps, type ReactNode } from 'react';
import { cx } from './cx';

const FieldContext = createContext<{ id: string | undefined; describedBy?: string; invalid?: boolean } | null>(null);
const useField = () => useContext(FieldContext);

/** A label, an input and its help. The input inside is linked to the label on its own. */
export function Field({
  label,
  hint,
  error,
  children,
  className,
  group,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
  /** For several controls under one name, such as a row of chips. */
  group?: boolean;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <FieldContext value={{ id: group ? undefined : id, describedBy: note ? `${id}-note` : undefined, invalid: Boolean(error) }}>
      <div className={cx('grid content-start gap-1.5', className)} {...(group && { role: 'group', 'aria-labelledby': `${id}-label` })}>
        {group ? (
          <span id={`${id}-label`} className="font-semibold">
            {label}
          </span>
        ) : (
          <label htmlFor={id} className="font-semibold">
            {label}
          </label>
        )}
        {children}
        {note && (
          <p id={`${id}-note`} className={cx('text-sm', error ? 'text-bad' : 'text-faint')}>
            {note}
          </p>
        )}
      </div>
    </FieldContext>
  );
}

const BOX =
  'w-full min-w-0 rounded-control border border-line bg-sunken px-3 text-ink transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-invalid:border-bad disabled:opacity-50';

function fieldProps(field: ReturnType<typeof useField>, id?: string) {
  return { id: id ?? field?.id, 'aria-describedby': field?.describedBy, 'aria-invalid': field?.invalid || undefined };
}

export function TextInput({ className, id, ...rest }: ComponentProps<'input'>) {
  return <input {...fieldProps(useField(), id)} className={cx(BOX, 'h-11', className)} {...rest} />;
}

export function TextArea({ className, id, rows = 4, ...rest }: ComponentProps<'textarea'>) {
  return <textarea rows={rows} {...fieldProps(useField(), id)} className={cx(BOX, 'py-2.5 leading-normal', className)} {...rest} />;
}

export interface SelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Options with the same heading stand together under it. */
  group?: string;
}

export function Select<T extends string>({
  options,
  value,
  onChange,
  className,
  id,
  ...rest
}: {
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
} & Omit<ComponentProps<'select'>, 'value' | 'onChange'>) {
  return (
    <select
      {...fieldProps(useField(), id)}
      className={cx(BOX, 'h-11 appearance-none bg-no-repeat pr-9', className)}
      style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='m1 1.5 5 5 5-5' fill='none' stroke='%23999' stroke-width='2'/%3E%3C/svg%3E")`,
        backgroundPosition: 'right 0.8rem center',
        backgroundSize: '0.75rem',
      }}
      value={value}
      onChange={(event) => onChange(event.target.value as T)}
      {...rest}
    >
      {[...new Set(options.map((option) => option.group))].map((group) => {
        const list = options
          .filter((option) => option.group === group)
          .map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ));
        return group ? (
          <optgroup key={group} label={group}>
            {list}
          </optgroup>
        ) : (
          list
        );
      })}
    </select>
  );
}

/** A number with a button on each side. Also takes typing and the arrow keys. */
export function NumberStepper({
  value,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  label,
  className,
  compact,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Needed when it is not inside a Field. */
  label?: string;
  className?: string;
  compact?: boolean;
}) {
  const field = useField();
  const [draft, setDraft] = useState<string | null>(null);
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  const button = cx('grid h-full shrink-0 place-items-center text-soft hover:text-ink disabled:opacity-35', compact ? 'w-8' : 'w-11');
  return (
    <div className={cx('inline-flex items-center rounded-control border border-line bg-sunken focus-within:border-accent', compact ? 'h-9' : 'h-11', className)}>
      <button type="button" className={button} onClick={() => set(value - step)} disabled={value <= min} aria-label={`Less${label ? ` ${label}` : ''}`}>
        <Minus size={compact ? 14 : 17} />
      </button>
      <input
        {...fieldProps(field)}
        aria-label={label}
        role="spinbutton"
        aria-valuenow={value}
        inputMode="numeric"
        className={cx('nums h-full min-w-0 flex-1 bg-transparent text-center font-semibold outline-none', compact ? 'w-9' : 'w-12')}
        value={draft ?? String(value)}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (event.target.value.trim() !== '' && Number.isFinite(next) && next >= min && next <= max) onChange(next);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            setDraft(null);
            set(value + (event.key === 'ArrowUp' ? step : -step));
          }
        }}
      />
      <button type="button" className={button} onClick={() => set(value + step)} disabled={value >= max} aria-label={`More${label ? ` ${label}` : ''}`}>
        <Plus size={compact ? 14 : 17} />
      </button>
    </div>
  );
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  label,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  className?: string;
}) {
  const field = useField();
  const part = ((value - min) / (max - min || 1)) * 100;
  return (
    <input
      type="range"
      {...fieldProps(field)}
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      className={cx(
        'h-11 w-full cursor-pointer appearance-none bg-transparent',
        '[&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-(image:--track)',
        '[&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-ink [&::-webkit-slider-thumb]:shadow-card',
        '[&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-(image:--track)',
        '[&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-ink',
        className,
      )}
      style={{ ['--track' as string]: `linear-gradient(to right, var(--ui-accent) ${part}%, var(--ui-line) ${part}%)` }}
    />
  );
}

/** On or off, at once. For something that needs saving, use a Checkbox. */
export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx('flex items-center justify-between gap-4 py-1.5', disabled && 'opacity-50')}>
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-sm text-faint">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-ink after:transition-transform peer-checked:after:translate-x-5 peer-checked:after:bg-accent-ink"
      />
    </label>
  );
}

export function Checkbox({ checked, onChange, children, disabled, className }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode; disabled?: boolean; className?: string }) {
  return (
    <label className={cx('flex items-start gap-3 py-1', disabled && 'opacity-50', className)}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-[calc((1lh-1.25rem)/2)] size-5 shrink-0 cursor-pointer accent-(--ui-accent)"
      />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

export function ColorField({ value, onChange, label, swatches, className }: { value: string; onChange: (hex: string) => void; label: string; swatches?: readonly string[]; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-2', className)} role="group" aria-label={label}>
      {swatches?.map((swatch) => (
        <button
          key={swatch}
          type="button"
          aria-label={`${label}: ${swatch}`}
          aria-pressed={swatch.toLowerCase() === value.toLowerCase()}
          onClick={() => onChange(swatch)}
          className="size-9 rounded-full border-2 border-line-strong/40 outline-offset-2 transition-transform hover:scale-110 aria-pressed:outline-3 aria-pressed:outline-accent"
          style={{ background: swatch }}
        />
      ))}
      <label className="relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-dashed border-line-strong text-soft focus-within:outline-2 focus-within:outline-accent" title="Any colour">
        <Plus size={16} />
        <input type="color" aria-label={`${label}, any colour`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#888888'} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', className }: { value: string; onChange: (value: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cx('relative', className)}>
      <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-faint" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cx(BOX, 'h-11 pr-10 pl-10 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="absolute top-1/2 right-1 grid size-9 -translate-y-1/2 place-items-center text-faint hover:text-ink">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/** A filter or a choice from a few. Shows a number when given a count. */
export function Chip({ selected, count, className, children, ...rest }: { selected?: boolean; count?: number } & ComponentProps<'button'>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(
        'inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors',
        selected ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:bg-line hover:text-ink',
        className,
      )}
      {...rest}
    >
      {children}
      {count !== undefined && <span className="nums opacity-70">{count}</span>}
    </button>
  );
}
