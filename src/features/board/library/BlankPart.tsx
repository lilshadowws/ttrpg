import { Chip, Field, NumberStepper, Segmented, Select } from '@/ui';
import { BLANK_FEATURES, BLANK_SHAPES, BLANK_SIZES, type BlankOptions } from '../makers/blank';
import { isTerrainId, TERRAINS } from '../model/terrain';
import { MAX_BOARD, MIN_BOARD } from '../model/types';

const GROUNDS = TERRAINS.map((one) => ({ value: one.id as string, label: one.name }));

/** Size, shape and what lies on a new board, before the first stroke. */
export function BlankPart({ options, feet, onChange }: { options: BlankOptions; feet: number; onChange: (options: BlankOptions) => void }) {
  const change = (patch: Partial<BlankOptions>) => onChange({ ...options, ...patch });
  const { width, depth, shape, features, growth, ground } = options;
  const size = BLANK_SIZES.find((one) => one.width === width && one.depth === depth);
  return (
    <div className="grid gap-4">
      <section className="grid gap-2">
        <Segmented
          full
          size="sm"
          label="Size"
          value={size?.id ?? ''}
          onChange={(id) => {
            const next = BLANK_SIZES.find((one) => one.id === id);
            if (next) change({ width: next.width, depth: next.depth });
          }}
          options={BLANK_SIZES.map(({ id, name }) => ({ value: id, label: name }))}
        />
        <p className="text-sm text-soft">{size ? `${size.help}.` : `Your own size. One square is ${feet} feet.`}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1 text-sm">
            Width
            <NumberStepper label="Width in squares" value={width} min={MIN_BOARD} max={MAX_BOARD} onChange={(next) => change({ width: next })} />
          </label>
          <label className="grid gap-1 text-sm">
            Depth
            <NumberStepper label="Depth in squares" value={depth} min={MIN_BOARD} max={MAX_BOARD} onChange={(next) => change({ depth: next })} />
          </label>
        </div>
      </section>
      <Segmented full size="sm" label="Shape" value={shape} onChange={(next) => change({ shape: next })} options={BLANK_SHAPES} />
      <Field label="Ground">
        <Select
          value={ground ?? ''}
          onChange={(id) => change({ ground: isTerrainId(id) ? id : undefined })}
          options={[{ value: '', label: 'As shown' }, ...GROUNDS]}
        />
      </Field>
      <section>
        <h4 className="text-sm font-semibold">Already on it</h4>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {BLANK_FEATURES.map((one) => {
            const on = features.includes(one.id);
            return (
              <Chip key={one.id} selected={on} onClick={() => change({ features: on ? features.filter((id) => id !== one.id) : [...features, one.id] })}>
                {one.name}
              </Chip>
            );
          })}
        </div>
      </section>
      <Segmented
        full
        size="sm"
        label="What grows and lies around"
        value={growth}
        onChange={(next) => change({ growth: next })}
        options={[
          { value: 'none', label: 'Bare' },
          { value: 'some', label: 'A few things' },
          { value: 'much', label: 'Dense' },
        ]}
      />
    </div>
  );
}
