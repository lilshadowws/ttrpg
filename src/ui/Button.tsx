import type { ComponentProps, ComponentType, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from './cx';

export type IconType = ComponentType<{ size?: number | string; className?: string }>;
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface Look {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;
  iconRight?: IconType;
  /** Takes the full width of its parent. */
  full?: boolean;
  children?: ReactNode;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-accent-ink shadow-card hover:brightness-108 active:brightness-95',
  secondary: 'bg-raised text-ink hover:bg-line active:bg-raised',
  ghost: 'text-soft hover:bg-raised hover:text-ink',
  danger: 'paper bg-bad-soft !text-bad hover:brightness-95',
};
const SIZE: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3 text-sm',
  md: 'h-11 gap-2 px-4 text-base',
  lg: 'h-13 gap-2.5 px-6 text-lg',
};

function look({ variant = 'secondary', size = 'md', full }: Look, className?: string) {
  return cx(
    'inline-flex shrink-0 items-center justify-center rounded-control font-semibold whitespace-nowrap select-none',
    'transition-[background-color,color,filter,transform] duration-150 active:translate-y-px',
    'disabled:pointer-events-none disabled:opacity-45',
    VARIANT[variant],
    SIZE[size],
    full && 'w-full',
    className,
  );
}

function content({ icon: Icon, iconRight: After, size, children }: Look) {
  const px = size === 'lg' ? 22 : size === 'sm' ? 16 : 18;
  return (
    <>
      {Icon && <Icon size={px} className="shrink-0" />}
      {children}
      {After && <After size={px} className="shrink-0" />}
    </>
  );
}

/** Give the one main action on a screen `variant="primary"`. Say what happens: "Save character". */
export function Button({
  variant,
  size,
  icon,
  iconRight,
  full,
  className,
  children,
  type = 'button',
  ...rest
}: Look & Omit<ComponentProps<'button'>, 'children'>) {
  return (
    <button type={type} className={look({ variant, size, full }, className)} {...rest}>
      {content({ icon, iconRight, size, children })}
    </button>
  );
}

/** Looks like a button and goes to another screen. */
export function LinkButton({
  variant,
  size,
  icon,
  iconRight,
  full,
  className,
  children,
  ...rest
}: Look & Omit<LinkProps, 'children' | 'className'> & { className?: string }) {
  return (
    <Link className={look({ variant, size, full }, className)} {...rest}>
      {content({ icon, iconRight, size, children })}
    </Link>
  );
}

/** A button with only an icon. `label` is read aloud and shown as a tooltip. */
export function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  size = 'md',
  active,
  className,
  type = 'button',
  ...rest
}: {
  icon: IconType;
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** For a toggle that is on. */
  active?: boolean;
} & Omit<ComponentProps<'button'>, 'children'>) {
  const box = size === 'lg' ? 'size-13' : size === 'sm' ? 'size-9' : 'size-11';
  return (
    <button
      type={type}
      aria-label={label}
      data-tip={label}
      aria-pressed={active}
      className={cx(
        'inline-grid shrink-0 place-items-center rounded-control transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45',
        active ? 'bg-accent text-accent-ink' : VARIANT[variant],
        box,
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'lg' ? 24 : size === 'sm' ? 17 : 20} />
    </button>
  );
}
