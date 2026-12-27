import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { create } from 'zustand';
import { newId } from '@/core/ids';
import { Button, IconButton, type ButtonSize, type ButtonVariant, type IconType } from './Button';
import { cx } from './cx';

/* ------------------------------------------------------------------ dialog */

function useModal(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Go to the first field, not to the close button.
    (dialog.querySelector<HTMLElement>('[autofocus]') ?? dialog.querySelector<HTMLElement>('input, select, textarea, [data-first]'))?.focus();
    return () => dialog.close();
  }, []);
  return {
    ref,
    onCancel: (event: { preventDefault: () => void; target: unknown; currentTarget: unknown }) => {
      if (event.target !== event.currentTarget) return;
      event.preventDefault();
      onClose();
    },
    // The sheet inside catches its own clicks, so a click on the dialog itself is beside it.
    onPointerDown: (event: { target: unknown; currentTarget: unknown }) => {
      if (event.target === event.currentTarget) onClose();
    },
  };
}

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** One sentence under the title. */
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons at the bottom right, the main one last. */
  actions?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
  /** A sheet of paper, or a piece of the cloth for things that are mostly pictures or 3D. */
  tone?: 'paper' | 'cloth';
  className?: string;
  /** Without the heading, near the top of the screen. The title is only read aloud. */
  plain?: boolean;
}

const DIALOG_SIZE = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-5xl', full: 'max-w-[min(1600px,96vw)] h-[92vh]' };

/** A question or task that has to be finished or closed first. */
export function Dialog(props: DialogProps) {
  return props.open ? <OpenDialog {...props} /> : null;
}

function OpenDialog({ onClose, title, description, children, actions, size = 'md', tone = 'paper', className, plain }: DialogProps) {
  const modal = useModal(onClose);
  const id = useId();
  return (
    <dialog
      {...modal}
      {...(plain ? { 'aria-label': String(title) } : { 'aria-labelledby': id })}
      className={cx(
        tone,
        plain ? 'mx-auto mt-[11vh] mb-auto' : 'm-auto',
        'max-h-[92vh] w-[calc(100vw-2rem)] animate-rise overflow-visible bg-transparent p-0 text-ink backdrop:animate-fade',
        DIALOG_SIZE[size],
      )}
    >
      <div className={cx('flex flex-col rounded-panel bg-panel shadow-pop', plain ? 'max-h-[78vh]' : 'max-h-[92vh]', size === 'full' && 'h-full')}>
        {!plain && (
          <header className="flex items-start gap-4 px-7 pt-6 pb-4">
            <div className="min-w-0 flex-1">
              <h2 id={id} className="font-display text-4xl">
                {title}
              </h2>
              {description && <p className="mt-1.5 text-soft">{description}</p>}
            </div>
            <IconButton icon={X} label="Close" onClick={onClose} className="-mt-1 -mr-3" />
          </header>
        )}
        {children && <div className={cx('min-h-0 flex-1', !plain && 'overflow-y-auto px-7 pb-6', plain && 'flex flex-col', className)}>{children}</div>}
        {actions && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-7 py-4">{actions}</footer>}
      </div>
    </dialog>
  );
}

/** A panel that slides in from the side and can be closed at any time. */
export function Drawer(props: DialogProps & { side?: 'left' | 'right' }) {
  return props.open ? <OpenDrawer {...props} /> : null;
}

function OpenDrawer({ onClose, title, description, children, actions, side = 'right', size = 'sm', tone = 'cloth', className }: DialogProps & { side?: 'left' | 'right' }) {
  const modal = useModal(onClose);
  const id = useId();
  return (
    <dialog
      {...modal}
      aria-labelledby={id}
      className={cx(
        tone,
        'm-0 h-dvh max-h-none w-full bg-transparent p-0 text-ink backdrop:animate-fade',
        side === 'right' ? 'ml-auto animate-[slide-right_0.28s_var(--ease-out)_both]' : 'mr-auto animate-[slide-left_0.28s_var(--ease-out)_both]',
        size === 'sm' ? 'max-w-md' : size === 'md' ? 'max-w-xl' : 'max-w-3xl',
      )}
    >
      <div className="flex h-full flex-col bg-panel shadow-pop">
        <header className="flex items-start gap-4 px-6 pt-6 pb-4">
          <div className="min-w-0 flex-1">
            <h2 id={id} className="font-display text-4xl">
              {title}
            </h2>
            {description && <p className="mt-1.5 text-soft">{description}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} className="-mt-1 -mr-2" />
        </header>
        <div className={cx('min-h-0 flex-1 overflow-y-auto px-6 pb-6', className)}>{children}</div>
        {actions && <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{actions}</footer>}
      </div>
    </dialog>
  );
}

/* ----------------------------------------------------------------- confirm */

interface Question {
  title: string;
  body?: ReactNode;
  /** The word on the button that goes ahead: "Delete character". */
  action: string;
  cancel?: string;
  danger?: boolean;
}
const useQuestions = create<{ open: (Question & { answer: (yes: boolean) => void }) | null }>(() => ({ open: null }));

/** `if (await confirm({ title: 'Delete Mira?', action: 'Delete character', danger: true })) …` */
export function confirm(question: Question): Promise<boolean> {
  useQuestions.getState().open?.answer(false);
  return new Promise((resolve) => {
    useQuestions.setState({
      open: {
        ...question,
        answer: (yes) => {
          useQuestions.setState({ open: null });
          resolve(yes);
        },
      },
    });
  });
}

function ConfirmHost() {
  const question = useQuestions((state) => state.open);
  if (!question) return null;
  return (
    <OpenDialog
      open
      key={question.title}
      size="sm"
      title={question.title}
      onClose={() => question.answer(false)}
      actions={
        <>
          <Button variant="ghost" onClick={() => question.answer(false)}>
            {question.cancel ?? 'Cancel'}
          </Button>
          <Button variant={question.danger ? 'danger' : 'primary'} data-first onClick={() => question.answer(true)}>
            {question.action}
          </Button>
        </>
      }
    >
      {question.body}
    </OpenDialog>
  );
}

/* ----------------------------------------------------------------- popover */

type Place = 'bottom' | 'top' | 'left' | 'right';

/** Puts a floating box beside its anchor, on the side that has room, and keeps it on the screen. */
function placeBeside(box: HTMLElement, anchor: DOMRect, wanted: Place, align: 'start' | 'center' | 'end', gap = 8) {
  const { offsetWidth: w, offsetHeight: h } = box;
  const { innerWidth: vw, innerHeight: vh } = window;
  let place = wanted;
  if (place === 'bottom' && anchor.bottom + gap + h > vh && anchor.top - gap - h > 0) place = 'top';
  else if (place === 'top' && anchor.top - gap - h < 0) place = 'bottom';
  else if (place === 'right' && anchor.right + gap + w > vw) place = 'left';
  else if (place === 'left' && anchor.left - gap - w < 0) place = 'right';

  let x: number;
  let y: number;
  if (place === 'bottom' || place === 'top') {
    y = place === 'bottom' ? anchor.bottom + gap : anchor.top - gap - h;
    x = align === 'start' ? anchor.left : align === 'end' ? anchor.right - w : anchor.left + (anchor.width - w) / 2;
  } else {
    x = place === 'right' ? anchor.right + gap : anchor.left - gap - w;
    y = align === 'start' ? anchor.top : align === 'end' ? anchor.bottom - h : anchor.top + (anchor.height - h) / 2;
  }
  box.style.left = `${Math.max(8, Math.min(vw - w - 8, x))}px`;
  box.style.top = `${Math.max(8, Math.min(vh - h - 8, y))}px`;
}

export interface PopoverTrigger {
  popoverTarget: string;
  ref: RefObject<HTMLButtonElement | null>;
  'aria-expanded': boolean;
}

/**
 * A small floating box that closes when you click elsewhere. `trigger` gets the props for the button:
 * `<Popover trigger={(props) => <Button {...props}>Filters</Button>}>…</Popover>`
 */
export function Popover({
  trigger,
  children,
  place = 'bottom',
  align = 'start',
  tone = 'paper',
  className,
  label,
}: {
  trigger: (props: PopoverTrigger) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  place?: Place;
  align?: 'start' | 'center' | 'end';
  tone?: 'paper' | 'cloth';
  className?: string;
  label?: string;
}) {
  const id = `pop${useId().replace(/[^\w-]/g, '')}`;
  const anchor = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => box.current?.hidePopover();

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      if (box.current && anchor.current) placeBeside(box.current, anchor.current.getBoundingClientRect(), place, align);
    };
    update();
    const watcher = new ResizeObserver(update);
    if (box.current) watcher.observe(box.current);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      watcher.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, place, align]);

  return (
    <>
      {trigger({ popoverTarget: id, ref: anchor, 'aria-expanded': open })}
      <div
        id={id}
        ref={box}
        popover="auto"
        role="dialog"
        aria-label={label}
        onToggle={(event) => {
          if (event.target === event.currentTarget) setOpen(event.newState === 'open');
        }}
        className={cx(
          tone,
          'fixed inset-auto m-0 max-h-[min(70vh,36rem)] max-w-[min(26rem,calc(100vw-1rem))] overflow-y-auto rounded-card border-0 bg-panel p-4 text-ink shadow-pop',
          !open && 'opacity-0',
          className,
        )}
      >
        {open && (typeof children === 'function' ? children(close) : children)}
      </div>
    </>
  );
}

/* -------------------------------------------------------------------- menu */

export type MenuItem =
  | 'line'
  | {
      label: string;
      icon?: IconType;
      onSelect: () => void;
      danger?: boolean;
      disabled?: boolean;
      /** A short note under the label. */
      hint?: string;
      checked?: boolean;
    };

/** A button that opens a list of actions. Without `children` it is an icon button. */
export function Menu({
  label,
  icon,
  items,
  children,
  variant = 'ghost',
  size = 'md',
  align = 'end',
  className,
}: {
  label: string;
  icon: IconType;
  items: readonly MenuItem[];
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  align?: 'start' | 'end';
  className?: string;
}) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]:not(:disabled)')];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : at + (event.key === 'ArrowDown' ? 1 : -1);
    all[(next + all.length) % all.length]?.focus();
  };
  return (
    <Popover
      align={align}
      label={label}
      className="min-w-52 !p-1.5"
      trigger={(props) =>
        children ? (
          <Button {...props} variant={variant} size={size} icon={icon} className={className}>
            {children}
          </Button>
        ) : (
          <IconButton {...props} icon={icon} label={label} variant={variant} size={size} className={className} />
        )
      }
    >
      {(close) => (
        <div role="menu" aria-label={label} onKeyDown={move}>
          {items.map((item, index) =>
            item === 'line' ? (
              <hr key={index} className="mx-2 my-1.5 border-line" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                autoFocus={index === 0}
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
                className={cx(
                  'flex w-full items-center gap-3 rounded-control px-3 py-2 text-left hover:bg-raised focus-visible:bg-raised focus-visible:outline-none disabled:opacity-45',
                  item.danger && 'text-bad',
                )}
              >
                {item.icon && <item.icon size={18} className="shrink-0" />}
                <span className="min-w-0 flex-1">
                  {item.label}
                  {item.hint && <span className="block text-sm text-faint">{item.hint}</span>}
                </span>
                {item.checked && <span aria-label="on">✓</span>}
              </button>
            ),
          )}
        </div>
      )}
    </Popover>
  );
}

/**
 * A word from the rules with its meaning behind it. Use it the first time a beginner meets a word:
 * `<Explain term="Difficulty">The number your roll has to reach.</Explain>`
 */
export function Explain({ term, children, className, label }: { term: ReactNode; children: ReactNode; className?: string; label?: string }) {
  return (
    <Popover
      place="top"
      align="center"
      label={label ?? (typeof term === 'string' ? term : undefined)}
      className="max-w-80"
      trigger={(props) => (
        <button
          type="button"
          {...props}
          className={cx('cursor-help underline decoration-dotted decoration-2 underline-offset-4 hover:decoration-solid', className)}
        >
          {term}
        </button>
      )}
    >
      {children}
    </Popover>
  );
}

/* ----------------------------------------------------------------- tooltip */

/**
 * One tooltip for the whole app: put `data-tip="Undo"` on any element. Elements with only an icon also
 * need an aria-label. IconButton does both.
 */
function TipHost() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = box.current;
    if (!tip) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let current: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      current = null;
      if (tip.matches(':popover-open')) tip.hidePopover();
    };
    const show = (target: Element, delay: number) => {
      if (target === current) return;
      hide();
      current = target;
      timer = setTimeout(() => {
        const text = target.getAttribute('data-tip');
        if (!text || !target.isConnected) return;
        tip.textContent = text;
        tip.showPopover();
        placeBeside(tip, target.getBoundingClientRect(), (target.getAttribute('data-tip-place') as Place | null) ?? 'top', 'center', 6);
      }, delay);
    };
    const over = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const target = event.target instanceof Element ? event.target.closest('[data-tip]') : null;
      if (target) show(target, 350);
      else hide();
    };
    const focus = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target.closest('[data-tip]') : null;
      if (target?.matches(':focus-visible')) show(target, 0);
      else hide();
    };
    document.addEventListener('pointerover', over);
    document.addEventListener('focusin', focus);
    document.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerover', over);
      document.removeEventListener('focusin', focus);
      document.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);
  return (
    <div
      ref={box}
      popover="manual"
      role="tooltip"
      className="paper pointer-events-none fixed inset-auto m-0 max-w-72 rounded-control border-0 bg-ink px-3 py-1.5 text-sm font-medium text-panel shadow-pop"
    />
  );
}

/* ------------------------------------------------------------------- toast */

export interface Toast {
  text: string;
  tone?: 'good' | 'bad' | 'info';
  /** One thing the person can do about it, such as Undo. */
  action?: { label: string; run: () => void };
  /** How long it stays. Default 4 seconds, longer with an action. */
  ms?: number;
}
const useToasts = create<{ list: (Toast & { id: string })[] }>(() => ({ list: [] }));
const drop = (id: string) => useToasts.setState((state) => ({ list: state.list.filter((toast) => toast.id !== id) }));

/** A short message that goes away by itself: `toast('Character saved')`. */
export function toast(message: string | Toast): void {
  const item = { id: newId(), ...(typeof message === 'string' ? { text: message } : message) };
  useToasts.setState((state) => ({ list: [...state.list.slice(-2), item] }));
  setTimeout(() => drop(item.id), item.ms ?? (item.action ? 8000 : 4000));
}

function ToastHost() {
  const list = useToasts((state) => state.list);
  const box = useRef<HTMLDivElement>(null);
  // Opening it again puts it above a dialog that was opened in between.
  useLayoutEffect(() => {
    const host = box.current;
    if (!host) return;
    if (host.matches(':popover-open')) host.hidePopover();
    if (list.length) host.showPopover();
  }, [list]);
  return (
    <div
      ref={box}
      popover="manual"
      aria-live="polite"
      className="fixed inset-x-0 top-auto bottom-6 m-0 mx-auto w-fit max-w-[calc(100vw-2rem)] border-0 bg-transparent p-2"
    >
      <div className="grid justify-items-center gap-2">
        {list.map((item) => (
          <div key={item.id} className="paper flex animate-rise items-center gap-3 rounded-card bg-panel py-2.5 pr-3 pl-5 shadow-pop">
            {item.tone && <span aria-hidden="true" className={cx('size-2.5 rounded-full', item.tone === 'good' ? 'bg-good' : item.tone === 'bad' ? 'bg-bad' : 'bg-info')} />}
            <span className="font-medium">{item.text}</span>
            {item.action && (
              <Button
                size="sm"
                variant="ghost"
                className="!text-accent-text"
                onClick={() => {
                  drop(item.id);
                  item.action?.run();
                }}
              >
                {item.action.label}
              </Button>
            )}
            <IconButton icon={X} label="Dismiss" size="sm" onClick={() => drop(item.id)} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Rendered once by the app shell. */
export function OverlayHost() {
  return (
    <>
      <ConfirmHost />
      <ToastHost />
      <TipHost />
    </>
  );
}
