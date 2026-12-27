import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { RolledDie } from '@/core/dice';
import { Button } from '@/ui';
import type { CollectionLook } from '../design/clean';
import { glyphColors } from './controls';
import { DieGlyph } from './DieGlyph';

interface Slot {
  /** Highest number that can be typed. */
  max: number;
  sides: number;
  role?: string;
  name: string;
}

const NAMES: Record<string, string> = { hope: 'Hope', fear: 'Fear', advantage: 'Advantage', disadvantage: 'Disadvantage' };

/** One box for each die. The two halves of a percentile roll share one, because people read them as one number. */
function slotsOf(dice: readonly RolledDie[]): Slot[] {
  const slots: Slot[] = [];
  for (let i = 0; i < dice.length; i++) {
    const die = dice[i];
    if (die.wave > 0) continue;
    const pair = die.role === 'tens' && dice[i + 1]?.role === 'ones';
    if (pair) i++;
    const sides = pair ? 100 : die.sides;
    slots.push({ max: sides, sides, role: die.role, name: `${die.role && NAMES[die.role] ? `${NAMES[die.role]}, ` : ''}d${sides}` });
  }
  return slots.slice(0, 40);
}

/**
 * For dice on the real table. Focus starts in the first box, Enter goes on and finishes in the last one.
 * A box that stays empty is rolled by the app.
 */
export function RealDice({ dice, look, onDone }: { dice: readonly RolledDie[]; look: CollectionLook; onDone: (typed: number[]) => void }) {
  const slots = useMemo(() => slotsOf(dice), [dice]);
  const [values, setValues] = useState<Record<number, string>>({});
  const box = useRef<HTMLFormElement>(null);
  const inputs = () => [...(box.current?.querySelectorAll('input') ?? [])];
  const wrong = (i: number) => {
    const text = values[i]?.trim();
    if (!text) return false;
    const n = Number(text);
    return !Number.isInteger(n) || n < 1 || n > slots[i].max;
  };
  const bad = slots.some((_, i) => wrong(i));
  const finish = () => {
    if (bad) {
      inputs()[slots.findIndex((_, i) => wrong(i))]?.focus();
      return;
    }
    onDone(slots.map((_, i) => Number(values[i]?.trim() || 0)));
    // Ready for the next roll.
    setValues({});
    inputs()[0]?.focus();
  };
  const key = (event: KeyboardEvent<HTMLInputElement>, i: number) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (wrong(i)) return;
    const next = inputs()[i + 1];
    if (next) {
      next.focus();
      next.select();
    } else finish();
  };
  return (
    <form
      ref={box}
      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      {slots.map((slot, i) => {
        const { fill, ink } = glyphColors(look, slot.sides, slot.role);
        return (
          <label key={i} className="flex items-center gap-1.5" data-tip={`${slot.name}: 1 to ${slot.max}`}>
            <DieGlyph sides={slot.sides} text={slot.sides === 100 ? '%' : slot.sides} size={36} fill={fill} ink={ink} />
            <input
              inputMode="numeric"
              autoComplete="off"
              autoFocus={i === 0}
              aria-label={slot.name}
              aria-invalid={wrong(i)}
              value={values[i] ?? ''}
              onChange={(event) => setValues({ ...values, [i]: event.target.value.replace(/[^\d]/g, '').slice(0, 4) })}
              onKeyDown={(event) => key(event, i)}
              className="nums h-12 w-14 rounded-control border-2 border-line bg-sunken text-center text-xl font-bold outline-none focus:border-accent aria-invalid:border-bad"
            />
          </label>
        );
      })}
      <span className="text-sm text-soft">{bad ? 'That number is not on this die.' : slots.length ? 'Leave a box empty and the app rolls it.' : ''}</span>
      <Button size="lg" variant="primary" type="submit" className="ml-auto min-w-36" disabled={!slots.length}>
        Read the dice
      </Button>
    </form>
  );
}
