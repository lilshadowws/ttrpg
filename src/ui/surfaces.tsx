import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';
import type { IconType } from './Button';

/** A calm area on the cloth that groups things. Not for every little thing: space groups too. */
export function Panel({ className, padded = true, ...rest }: ComponentProps<'section'> & { padded?: boolean }) {
  return <section className={cx('content-start rounded-panel bg-panel', padded && 'p-5', className)} {...rest} />;
}

/**
 * A paper card on the table. With `onClick` it is a button that can be picked up, with `selected` it
 * shows the choice. Everything inside uses ink-on-paper colours.
 */
export function Card({
  selected,
  framed,
  onClick,
  disabled,
  className,
  children,
  label,
  ...rest
}: {
  selected?: boolean;
  /** Draws a fine line inside the edge, for the few cards that are the main thing on a screen. */
  framed?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  /** Read aloud instead of the whole content. */
  label?: string;
  children?: ReactNode;
} & Omit<ComponentProps<'div'>, 'onClick'>) {
  const shape = cx(
    'paper plaque relative block bg-panel text-left shadow-card',
    framed && 'plaque-frame',
    'transition-[transform,box-shadow,outline-color] duration-200 ease-out outline-3 outline-transparent',
    className,
  );
  if (!onClick) {
    return (
      <div className={shape} {...rest}>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={label}
      className={cx(
        shape,
        'w-full hover:-translate-y-1 hover:shadow-pop focus-visible:outline-second disabled:pointer-events-none disabled:opacity-50',
        selected && '-translate-y-1 !outline-second shadow-pop',
      )}
      {...(rest as ComponentProps<'button'>)}
    >
      {children}
    </button>
  );
}

/** The top of a screen: its name, one line of help and the main actions. */
export function PageHeader({
  title,
  children,
  actions,
  className,
}: {
  title: ReactNode;
  /** One sentence that says what this screen is for. */
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cx('flex flex-wrap items-end justify-between gap-x-8 gap-y-4', className)}>
      <div className="min-w-0">
        <h1 className="font-display text-5xl">{title}</h1>
        {children && <p className="mt-2 max-w-[62ch] text-soft">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/** Holds a screen: even margins and a comfortable width. */
export function Page({ wide, className, ...rest }: ComponentProps<'div'> & { wide?: boolean }) {
  return (
    <div
      className={cx('mx-auto w-full px-5 py-8 md:px-10 md:py-10', wide ? 'max-w-[1720px]' : 'max-w-[1320px]', className)}
      {...rest}
    />
  );
}

export function SectionTitle({ children, actions, className }: { children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-4', className)}>
      <h2 className="font-display text-3xl">{children}</h2>
      {actions}
    </div>
  );
}

/** What a list shows before there is anything in it: what will be here and how to start. */
export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon?: IconType;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('grid justify-items-center gap-3 rounded-panel border-2 border-dashed border-line px-6 py-14 text-center', className)}>
      {Icon && <Icon size={44} className="text-second-text" />}
      <h2 className="font-display text-3xl">{title}</h2>
      {children && <p className="max-w-[46ch] text-soft">{children}</p>}
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export type Tone = 'neutral' | 'accent' | 'second' | 'good' | 'warn' | 'bad' | 'info';
// The meaning colours are little paper stickers, so that red also stands out on a red cloth.
const TONE: Record<Tone, string> = {
  neutral: 'bg-raised text-soft',
  accent: 'bg-accent-soft text-accent-text',
  second: 'bg-second-soft text-second-text',
  good: 'paper bg-good-soft text-good',
  warn: 'paper bg-warn-soft text-warn',
  bad: 'paper bg-bad-soft text-bad',
  info: 'paper bg-info-soft text-info',
};

/** A short fact about a thing: "Level 3", "Undead". */
export function Badge({ tone = 'neutral', className, ...rest }: ComponentProps<'span'> & { tone?: Tone }) {
  return (
    <span
      className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap', TONE[tone], className)}
      {...rest}
    />
  );
}

/** A message that stays on the screen, such as a hint or a problem. */
export function Notice({ tone = 'info', icon: Icon, className, children }: { tone?: Tone; icon?: IconType; className?: string; children: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} className={cx('flex items-start gap-3 rounded-control px-4 py-3', TONE[tone], className)}>
      {Icon && <Icon size={20} className="mt-0.5 shrink-0" />}
      <div className="min-w-0 text-ink">{children}</div>
    </div>
  );
}

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <span role="status" className={cx('inline-flex items-center gap-3 text-soft', className)}>
      <svg viewBox="0 0 24 24" className="size-6 animate-spin" aria-hidden="true">
        <path d="M12 2 21 7v10l-9 5-9-5V7z" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.3" />
        <path d="M12 2 21 7v10" fill="none" stroke="currentColor" strokeWidth="2.5" />
      </svg>
      {label}
    </span>
  );
}

/** A round picture of a person or character, or their initials on their colour. */
export function Avatar({
  name,
  src,
  color = 'var(--ui-second)',
  size = 40,
  className,
}: {
  name: string;
  src?: string;
  color?: string;
  size?: number;
  className?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join('');
  return (
    <span
      className={cx('inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-white', className)}
      style={{ width: size, height: size, background: color, fontSize: size * 0.38, boxShadow: `0 0 0 2px ${color}` }}
      title={name}
    >
      {src ? <img src={src} alt={name} className="size-full object-cover" /> : <span aria-hidden="true">{initials || '?'}</span>}
    </span>
  );
}
