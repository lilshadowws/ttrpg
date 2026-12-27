import { EyeOff, Hourglass, Minus, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { newId } from '@/core/ids';
import { dispatch, useSlice, type Clock } from '@/core/session';
import { Button, Checkbox, cx, Dialog, Field, IconButton, Pips, Popover, Segmented, TextInput } from '@/ui';
import { useTable } from './context';

/** Numbers and countdowns for the whole table, in sight of everyone: Fear, a ritual that is almost done. */
export function CountersBar() {
  const { ruleset, isGm } = useTable();
  const counters = useSlice('counters');
  if (!counters) return null;
  const shared = ruleset.play.tableResources;
  const clocks = Object.values(counters.clocks);
  if (!shared.length && !clocks.length) return null;
  return (
    <div className="cloth pointer-events-auto grid justify-items-end gap-2">
      {shared.map((one) => {
        const value = counters.values[one.id] ?? one.start;
        const set = (next: number) => void dispatch({ type: 'counters/set', payload: { key: one.id, value: Math.min(one.max, Math.max(0, next)) } });
        return (
          <div key={one.id} className="flex items-center gap-2 rounded-panel bg-panel/92 py-1.5 pr-2 pl-4 shadow-pop backdrop-blur-sm" data-tip={one.help} data-tip-place="bottom">
            <span className="font-display text-xl">{one.label}</span>
            <Changing value={value} />
            {one.max <= 12 && <Pips label={one.label} value={value} max={one.max} size={11} shape="diamond" className="!gap-0.5 max-lg:hidden" onChange={isGm ? set : undefined} />}
            {isGm && (
              <>
                <IconButton icon={Minus} label={`Spend 1 ${one.label}`} size="sm" onClick={() => set(value - 1)} disabled={value <= 0} />
                <IconButton icon={Plus} label={`Gain 1 ${one.label}`} size="sm" onClick={() => set(value + 1)} disabled={value >= one.max} />
              </>
            )}
          </div>
        );
      })}
      {clocks.length > 0 && (
        <ul className="flex flex-wrap justify-end gap-2">
          {clocks.map((clock) => (
            <li key={clock.id}>
              <ClockCard clock={clock} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A number that jumps when it changes, so that nobody misses the game master's new Fear. */
function Changing({ value }: { value: number }) {
  const [first] = useState(value);
  const [moved, setMoved] = useState(false);
  if (value !== first && !moved) setMoved(true);
  return (
    <span key={value} className={cx('nums min-w-7 text-center text-xl font-bold text-accent-text', moved && 'animate-bump')}>
      {value}
    </span>
  );
}

function ClockCard({ clock }: { clock: Clock }) {
  const { isGm } = useTable();
  const tick = (delta: number) => void dispatch({ type: 'counters/tickClock', payload: { id: clock.id, delta } });
  const face = (
    <>
      <Dial clock={clock} size={46} />
      <span className="min-w-0 text-left">
        <span className="line-clamp-2 leading-tight font-semibold">{clock.name}</span>
        <span className="nums flex items-center gap-1 text-sm text-soft">
          {clock.direction === 'down' ? `${clock.segments - clock.filled} left` : `${clock.filled} of ${clock.segments}`}
          {clock.visibility !== 'all' && <EyeOff size={13} aria-label="Only you see this" />}
        </span>
      </span>
    </>
  );
  const box = 'flex max-w-56 items-center gap-3 rounded-panel bg-panel/92 p-2 pr-4 shadow-pop backdrop-blur-sm';
  if (!isGm) return <div className={box}>{face}</div>;
  return (
    <Popover
      align="end"
      label={clock.name}
      trigger={(props) => (
        <button type="button" {...props} className={cx(box, 'hover:bg-raised')}>
          {face}
        </button>
      )}
    >
      {(close) => (
        <div className="grid gap-3">
          <div className="flex gap-2">
            <Button size="sm" icon={Minus} onClick={() => tick(-1)} disabled={clock.filled <= 0}>
              Back
            </Button>
            <Button size="sm" variant="primary" icon={Plus} onClick={() => tick(1)} disabled={clock.filled >= clock.segments}>
              Tick
            </Button>
          </div>
          <Checkbox checked={clock.visibility === 'all'} onChange={(on) => void dispatch({ type: 'counters/putClock', payload: { clock: { ...clock, visibility: on ? 'all' : 'gm' } } })}>
            Players see it
          </Checkbox>
          <Button
            size="sm"
            variant="danger"
            icon={Trash2}
            onClick={() => {
              close();
              void dispatch({ type: 'counters/removeClock', payload: { id: clock.id } });
            }}
          >
            Remove
          </Button>
        </div>
      )}
    </Popover>
  );
}

/** A round dial in as many slices as the countdown has steps. */
export function Dial({ clock, size = 64 }: { clock: Pick<Clock, 'segments' | 'filled' | 'direction' | 'color'>; size?: number }) {
  const n = clock.segments;
  const shown = clock.direction === 'down' ? n - clock.filled : clock.filled;
  const at = (turn: number, r: number) => `${(24 + r * Math.sin(turn * Math.PI * 2)).toFixed(2)} ${(24 - r * Math.cos(turn * Math.PI * 2)).toFixed(2)}`;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className="shrink-0" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <path
          key={i}
          d={n === 1 ? 'M24 2a22 22 0 1 0 .01 0z' : `M24 24L${at(i / n, 22)}A22 22 0 0 1 ${at((i + 1) / n, 22)}Z`}
          fill={i < shown ? (clock.color ?? 'var(--ui-accent)') : 'var(--ui-sunken)'}
          stroke="var(--ui-panel)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

/** A new countdown. */
export function ClockDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [segments, setSegments] = useState<'4' | '6' | '8' | '12'>('6');
  const [direction, setDirection] = useState<Clock['direction']>('up');
  const [open, setOpen] = useState(true);
  const save = () => {
    void dispatch({
      type: 'counters/putClock',
      payload: { clock: { id: newId(), name: name.trim() || 'Countdown', segments: Number(segments), filled: 0, direction, visibility: open ? 'all' : 'gm' } },
    });
    onClose();
  };
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title="New countdown"
      description="Shows how close something is: guards that grow suspicious, a ritual, a storm."
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" icon={Hourglass} onClick={save}>
            Add countdown
          </Button>
        </>
      }
    >
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field label="What is coming?">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} placeholder="The gate gives way" maxLength={60} />
        </Field>
        <Field label="Steps">
          <Segmented label="Steps" value={segments} onChange={setSegments} options={(['4', '6', '8', '12'] as const).map((value) => ({ value, label: value }))} />
        </Field>
        <Field label="Direction">
          <Segmented
            label="Direction"
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'up', label: 'Fills up' },
              { value: 'down', label: 'Runs out' },
            ]}
          />
        </Field>
        <Checkbox checked={open} onChange={setOpen}>
          Players see it
        </Checkbox>
      </form>
    </Dialog>
  );
}
