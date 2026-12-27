import { useEffect, useState, type ReactNode } from 'react';
import { useAssetUrl } from '@/core/storage';
import { cx, Slider } from '@/ui';
import { ICONS } from '../../design/icons';
import type { FaceMark, FontId } from '../../design/types';
import { cssFont, loadDieFont } from '../../render/fonts';
import diceSheet from '../swatches/dice.webp';
import traySheet from '../swatches/tray.webp';

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="grid gap-2.5">
      <div className="flex min-h-7 items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** What stands under the tabs, and scrolls. */
export const Sheet = ({ children }: { children: ReactNode }) => <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4">{children}</div>;

const COLUMNS = 8;
const ROWS = 3;

/** Small photographs of materials, patterns, floors and rims, taken with the dice shader itself. */
export function Swatches<T extends string>({ label, sheet, first = 0, options, value, onChange }: { label: string; sheet: 'dice' | 'tray'; first?: number; options: Record<T, string>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-4 gap-x-1.5 gap-y-2">
      {(Object.keys(options) as T[]).map((id, i) => {
        const at = first + i;
        return (
          <Tile key={id} on={id === value} label={options[id]} onClick={() => onChange(id)}>
            <span
              className="block aspect-square w-full rounded-[inherit]"
              style={{
                backgroundImage: `url(${sheet === 'dice' ? diceSheet : traySheet})`,
                backgroundSize: `${COLUMNS * 100}% ${ROWS * 100}%`,
                backgroundPosition: `${((at % COLUMNS) / (COLUMNS - 1)) * 100}% ${(Math.floor(at / COLUMNS) / (ROWS - 1)) * 100}%`,
              }}
            />
          </Tile>
        );
      })}
    </div>
  );
}

/** One choice with a picture and its name. */
export function Tile({ on, label, onClick, children, className }: { on: boolean; label: string; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className="group grid content-start justify-items-stretch gap-1 rounded-control text-sm outline-offset-2">
      <span className={cx('grid place-items-center overflow-hidden rounded-control bg-sunken outline-3 outline-transparent transition-[outline-color,scale] duration-150 group-hover:scale-[1.04]', on && '!outline-second', className)}>{children}</span>
      <span className={cx('truncate text-center leading-tight', on ? 'font-semibold text-ink' : 'text-soft')}>{label}</span>
    </button>
  );
}

/** A colour with its name. A click opens the colour picker of the system. */
export function ColorWell({ label, value, onChange, className }: { label: string; value: string; onChange: (hex: string) => void; className?: string }) {
  return (
    <label className={cx('group relative grid cursor-pointer gap-1 text-sm', className)}>
      <span className="block h-11 w-full rounded-control border-2 border-ink/25 shadow-[inset_0_1px_3px_rgb(0_0_0/0.35)] transition-transform group-focus-within:outline-2 group-focus-within:outline-offset-2 group-focus-within:outline-accent group-hover:scale-[1.03]" style={{ background: value }} />
      <span className="truncate text-center leading-tight text-soft group-hover:text-ink">{label}</span>
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
    </label>
  );
}

/** A slider with a word at each end, so that nobody has to guess what it does. */
export function Range({ label, low, high, value, onChange, min = 0, max = 1 }: { label: string; low: string; high: string; value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3">
      <span aria-hidden className="text-sm">
        {label}
      </span>
      <Slider value={value} onChange={onChange} min={min} max={max} step={(max - min) / 100} label={`${label}, from ${low} to ${high}`} />
      <span className="col-start-2 -mt-2.5 flex justify-between text-sm text-faint">
        <span>{low}</span>
        <span>{high}</span>
      </span>
    </div>
  );
}

/** What stands on a face, drawn small. */
export function MarkGlyph({ mark, size = 26 }: { mark: FaceMark; size?: number }) {
  const picture = useAssetUrl(mark.kind === 'image' ? mark.asset : undefined);
  if (mark.kind === 'icon') return <IconGlyph icon={mark.icon} size={size} />;
  if (mark.kind === 'text') return <span className="max-w-full truncate px-0.5 text-sm leading-none font-bold">{mark.text}</span>;
  return picture ? <img src={picture} alt="" style={{ width: size * 1.2, height: size * 1.2 }} className="rounded object-cover" /> : null;
}

export function IconGlyph({ icon, size = 26 }: { icon: keyof typeof ICONS; size?: number }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-hidden>
      <path d={ICONS[icon].path} fill="currentColor" />
    </svg>
  );
}

/** A few letters in the lettering of the die. */
export function FontSample({ font, children, className }: { font: FontId; children: ReactNode; className?: string }) {
  const [, redraw] = useState(false);
  useEffect(() => {
    let here = true;
    void loadDieFont(font).then(() => here && redraw(true));
    return () => {
      here = false;
    };
  }, [font]);
  return (
    <span className={className} style={cssFont(font)}>
      {children}
    </span>
  );
}
