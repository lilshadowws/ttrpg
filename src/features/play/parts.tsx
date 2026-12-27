import { Minus, Plus } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useAssetUrl } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { Condition, Vital } from '@/rules/types';
import { Avatar, cx, Pips } from '@/ui';
import { vitalValue } from './lib';

/** A character's picture, or their initials on their own colour. */
export function Portrait({ character, size = 48, className }: { character: Pick<Character, 'name' | 'portrait' | 'color'>; size?: number; className?: string }) {
  const src = useAssetUrl(character.portrait);
  return <Avatar name={character.name} src={src} color={character.color} size={size} className={className} />;
}

/** One number that goes up and down in play. Click a mark, or use the buttons beside a bar. */
export function VitalMeter({
  vital,
  values,
  onChange,
  compact,
}: {
  vital: Vital;
  values: Record<string, number>;
  onChange?: (value: number) => void;
  compact?: boolean;
}) {
  const value = vitalValue(values, vital);
  const pips = vital.display === 'pips' && vital.max <= 14;
  const step = (delta: number) => onChange?.(Math.min(vital.max, Math.max(0, value + delta)));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className={cx('font-semibold', compact ? 'text-sm' : 'text-[0.95rem]')} data-tip={vital.help}>
          {vital.label}
        </span>
        <span className="nums text-sm text-soft">
          {value} / {vital.max}
          {vital.style === 'damage' && <span className="sr-only"> marked</span>}
        </span>
      </div>
      {pips ? (
        <Pips
          className="mt-1.5"
          label={vital.label}
          value={value}
          max={vital.max}
          color={vital.color}
          size={compact ? 15 : 20}
          shape={vital.style === 'damage' ? 'square' : 'diamond'}
          onChange={onChange}
        />
      ) : (
        <div className="mt-1.5 flex items-center gap-2">
          {onChange && <StepButton label={`Less ${vital.label}`} icon="minus" onClick={() => step(-1)} disabled={value <= 0} />}
          <Bar value={value} max={vital.max} color={vital.color} fills={vital.style === 'damage'} label={vital.label} className={compact ? 'h-3' : 'h-4'} />
          {onChange && <StepButton label={`More ${vital.label}`} icon="plus" onClick={() => step(1)} disabled={value >= vital.max} />}
        </div>
      )}
    </div>
  );
}

function StepButton({ label, icon, ...rest }: { label: string; icon: 'plus' | 'minus'; onClick: () => void; disabled: boolean }) {
  const Icon = icon === 'plus' ? Plus : Minus;
  return (
    <button type="button" aria-label={label} className="grid size-7 shrink-0 place-items-center rounded-full bg-raised text-soft hover:text-ink disabled:opacity-35" {...rest}>
      <Icon size={14} />
    </button>
  );
}

function Bar({ value, max, color, label, fills, className }: { value: number; max: number; color: string; label: string; fills?: boolean; className?: string }) {
  const part = max > 0 ? value / max : 0;
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className={cx('min-w-0 flex-1 overflow-hidden rounded-full bg-raised', className)}>
      <div
        className="h-full rounded-full transition-[width] duration-300 ease-out"
        style={{ width: `${part * 100}%`, background: color, ...(fills ? { opacity: 0.9 } : {}) }}
      />
    </div>
  );
}

/** What is wrong with somebody right now, as small stickers with their meaning behind them. */
export function ConditionTags({ character, conditions, onRemove }: { character: Character; conditions: readonly Condition[]; onRemove?: (id: string) => void }) {
  const list = character.sheet.conditions;
  if (!list.length) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {list.map((one) => {
        const known = conditions.find((condition) => condition.id === one.id);
        const label = `${known?.name ?? one.id}${one.level ? ` ${one.level}` : ''}`;
        const style: CSSProperties = { background: known?.color ?? 'var(--ui-second)' };
        return (
          <li key={one.id}>
            <button
              type="button"
              style={style}
              data-tip={onRemove ? `${known?.summary ?? label} Click to end it.` : (known?.summary ?? label)}
              onClick={onRemove && (() => onRemove(one.id))}
              className={cx('rounded-full px-2.5 py-0.5 text-sm font-semibold text-white', !onRemove && 'cursor-help')}
            >
              {label}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A heading inside a side panel, with room for one small action. */
export function PanelTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center justify-between gap-3">
      <h2 className="font-display text-2xl">{children}</h2>
      {action}
    </div>
  );
}
