import { ArrowLeftRight, Dices } from 'lucide-react';
import { type DragEvent, useState } from 'react';
import { requestFromSpec, requestSpec, resolveRoll } from '@/core/dice';
import { pointsSpent } from '@/rules/shared/creation';
import type { AssignField as Assign, PointsRule } from '@/rules/types';
import { Button, Chip, cx, Notice, NumberStepper } from '@/ui';

type Values = Record<string, number>;
interface Slot {
  id: string;
  label: string;
  help: string;
}

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && [...a].sort((x, y) => x - y).join() === [...b].sort((x, y) => x - y).join();
/** Standard numbers in the order that suits the class, or simply from left to right. */
export function firstAssignment(field: Assign): Values {
  if (field.suggested && field.slots.every((slot) => slot.id in field.suggested!)) return field.suggested;
  return Object.fromEntries(field.slots.map((slot, i) => [slot.id, field.values[i] ?? 0]));
}

const plain = (value: number, all: readonly number[]) => (all.some((one) => one < 0) || all.every((one) => Math.abs(one) <= 3) ? (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0') : String(value));

/** Every slot always holds a number. Two clicks, or a drag, swap two of them. */
export function AssignField({ field, value, onChange, gameId }: { field: Assign; value: Values | undefined; onChange: (value: Values) => void; gameId: string }) {
  const values = value ?? firstAssignment(field);
  const numbers = field.slots.map((slot) => values[slot.id] ?? 0);
  // A method with the same numbers as the ready ones is no choice.
  const methods = (field.methods ?? []).filter((one) => one.roll || one.points || (one.values && !same(one.values, field.values)));
  const found = same(numbers, field.values) ? 'standard' : (methods.find((method) => (method.values && same(numbers, method.values)) || (method.points && field.slots.every((slot) => (values[slot.id] ?? 0) >= method.points!.min)))?.id ?? methods.find((method) => method.roll)?.id ?? 'standard');
  const [method, setMethod] = useState(found);
  const now = methods.find((one) => one.id === method);
  const change = (id: string) => {
    setMethod(id);
    const next = methods.find((one) => one.id === id);
    if (id === 'standard') onChange(firstAssignment(field));
    else if (next?.values) onChange(Object.fromEntries(field.slots.map((slot, i) => [slot.id, next.values![i] ?? 0])));
    else if (next?.points && !field.slots.every((slot) => (values[slot.id] ?? -99) >= next.points!.min && (values[slot.id] ?? 99) <= next.points!.max)) {
      onChange(Object.fromEntries(field.slots.map((slot) => [slot.id, next.points!.start])));
    }
  };
  const isSuggested = field.suggested && field.slots.every((slot) => values[slot.id] === field.suggested![slot.id]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {methods.length > 0 && (
        <div role="group" aria-label="How to get your numbers" className="flex flex-wrap gap-1.5">
          {[{ id: 'standard', label: 'Ready numbers', roll: undefined }, ...methods].map((one) => (
            <Chip key={one.id} selected={method === one.id} onClick={() => change(one.id)} className="!h-9 !text-base">
              {one.roll && <Dices size={16} />}
              {one.label}
            </Chip>
          ))}
        </div>
      )}
      {now?.points ? (
        <PointsGrid slots={field.slots} rule={now.points} value={values} onChange={onChange} />
      ) : (
        <>
          {now?.roll && <RollNumbers field={field} roll={now.roll} onDone={onChange} gameId={gameId} />}
          <p className="flex items-center gap-2 text-soft">
            <ArrowLeftRight size={17} className="shrink-0" />
            {isSuggested ? 'These numbers already suit you. Click two of them to swap.' : 'Click two numbers to swap them, or drag one onto another.'}
          </p>
          <SwapGrid slots={field.slots} value={values} onChange={onChange} />
          {field.suggested && !isSuggested && (!now || now.values) && (
            <div>
              <Button size="sm" onClick={() => onChange(field.suggested!)}>
                Put them where they suit me
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SwapGrid({ slots, value, onChange }: { slots: readonly Slot[]; value: Values; onChange: (value: Values) => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const numbers = slots.map((slot) => value[slot.id] ?? 0);
  const [low, high] = [Math.min(...numbers), Math.max(...numbers)];
  const swap = (a: string, b: string) => {
    setFirst(null);
    if (a !== b) onChange({ ...value, [a]: value[b] ?? 0, [b]: value[a] ?? 0 });
  };
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-3">
      {slots.map((slot) => {
        const number = value[slot.id] ?? 0;
        const part = high > low ? (number - low) / (high - low) : 0.5;
        return (
          <li key={slot.id} className="grid">
            <button
              type="button"
              draggable
              aria-pressed={first === slot.id}
              aria-label={`${slot.label}, ${number}. ${first && first !== slot.id ? 'Swap' : 'Choose to swap'}`}
              onClick={() => (first ? swap(first, slot.id) : setFirst(slot.id))}
              onDragStart={(event: DragEvent) => {
                event.dataTransfer.setData('text/plain', slot.id);
                event.dataTransfer.effectAllowed = 'move';
                setFirst(slot.id);
              }}
              onDragEnd={() => {
                setFirst(null);
                setOver(null);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setOver(slot.id);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(event) => {
                event.preventDefault();
                setOver(null);
                swap(event.dataTransfer.getData('text/plain'), slot.id);
              }}
              className={cx(
                'paper plaque grid cursor-grab grid-cols-[auto_1fr] items-center gap-x-3.5 bg-panel p-3.5 text-left shadow-card outline-3 outline-transparent transition-[transform,outline-color,box-shadow] duration-200 hover:-translate-y-0.5 focus-visible:outline-second',
                first === slot.id && '-translate-y-1 rotate-[-1deg] !outline-second shadow-pop',
                (over === slot.id || (first && first !== slot.id)) && 'outline-line-strong',
              )}
            >
              <span className="nums grid size-14 place-items-center rounded-full text-2xl font-bold" style={{ background: `color-mix(in oklab, var(--ui-second) ${18 + part * 62}%, var(--ui-raised))`, color: part > 0.45 ? 'var(--ui-second-ink)' : 'var(--ui-ink)' }}>
                {plain(number, numbers)}
              </span>
              <span className="font-display text-2xl">{slot.label}</span>
              <span className="col-span-2 mt-2 text-sm leading-snug text-soft">{slot.help}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Numbers from the dice: one throw for each slot, on the 3D tray or typed in from the table. */
function RollNumbers({ field, roll, onDone, gameId }: { field: Assign; roll: NonNullable<NonNullable<Assign['methods']>[number]['roll']>; onDone: (value: Values) => void; gameId: string }) {
  const [rolled, setRolled] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const left = field.slots.length - rolled.length;
  const finish = (all: number[]) => {
    setRolled(all);
    if (all.length < field.slots.length) return;
    // The best number goes where the class needs it most.
    const order = field.suggested ? [...field.slots].sort((a, b) => (field.suggested![b.id] ?? 0) - (field.suggested![a.id] ?? 0)) : field.slots;
    const sorted = field.suggested ? [...all].sort((a, b) => b - a) : all;
    onDone(Object.fromEntries(order.map((slot, i) => [slot.id, sorted[i]!])));
  };
  const one = async () => {
    setBusy(true);
    try {
      const result = await requestSpec(roll);
      finish([...rolled, result.total]);
    } finally {
      setBusy(false);
    }
  };
  const rest = async () => {
    setBusy(true);
    try {
      const totals = await Promise.all(Array.from({ length: left }, async () => (await resolveRoll({ ...requestFromSpec(roll), gameId })).total));
      finish([...rolled, ...totals]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Notice tone="info" icon={Dices}>
      <p className="font-semibold">{left > 0 ? `Throw ${roll.notation} ${field.slots.length} times` : 'All numbers are thrown'}</p>
      <p className="nums mt-1 flex min-h-8 flex-wrap items-center gap-2 text-lg font-bold">
        {rolled.length ? rolled.map((number, i) => <span key={i} className="rounded-md bg-panel px-2.5">{number}</span>) : <span className="text-base font-normal">One throw for each of the {field.slots.length}.</span>}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {left > 0 ? (
          <>
            <Button size="sm" icon={Dices} disabled={busy} onClick={() => void one()}>
              Roll number {rolled.length + 1}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void rest()}>
              Roll {rolled.length ? 'the rest' : 'all'} at once
            </Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setRolled([])}>
            Start again
          </Button>
        )}
      </div>
    </Notice>
  );
}

export function PointsGrid({ slots, rule, value, onChange }: { slots: readonly Slot[]; rule: PointsRule; value: Values; onChange: (value: Values) => void }) {
  const full = Object.fromEntries(slots.map((slot) => [slot.id, value[slot.id] ?? rule.start]));
  const spent = (values: Values) => pointsSpent(values, slots, rule);
  const left = rule.budget - spent(full);
  const step = (slot: Slot, next: number) => onChange({ ...full, [slot.id]: next });
  return (
    <div className="grid gap-3">
      <p className={cx('text-lg', left < 0 ? 'font-bold text-warn' : 'text-soft')} aria-live="polite">
        <strong className="nums text-3xl text-ink">{left}</strong> {Math.abs(left) === 1 ? 'point' : 'points'} left
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
        {slots.map((slot) => {
          const now = full[slot.id]!;
          const price = spent({ ...full, [slot.id]: now + 1 }) - spent(full) || 1;
          return (
            <li key={slot.id} className="paper plaque grid gap-2 bg-panel p-3.5 shadow-card">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-2xl">{slot.label}</span>
                <NumberStepper compact label={slot.label} value={now} min={rule.min} max={price <= left ? rule.max : Math.max(rule.min, Math.min(rule.max, now))} onChange={(next) => step(slot, next)} />
              </div>
              <p className="text-sm leading-snug text-soft">{slot.help}</p>
              {price > 1 && now < rule.max && <p className="text-sm font-medium text-accent-text">The next one costs {price}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
