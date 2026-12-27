import { HeartPulse, Swords } from 'lucide-react';
import { useState } from 'react';
import type { DamageHit } from '@/rules/types';
import { Button, Checkbox, Field, NumberStepper, Popover, Segmented, toast } from '@/ui';
import { statsOf, useSheet, vitalNow } from './state';

/** "I was hit for 9": says what that means in this game before anything changes. */
export function HitButton() {
  const { character, sheet, ruleset, patch } = useSheet();
  const [mode, setMode] = useState<'hit' | 'heal'>('hit');
  const [amount, setAmount] = useState(5);
  const [adjust, setAdjust] = useState<'full' | 'half' | 'double'>('full');
  const armour = sheet.vitals.find((vital) => /^armou?r/.test(vital.id));
  const [useArmour, setUseArmour] = useState(false);
  const main = sheet.vitals.find((vital) => /^(hp|hit-?points|hearts|health)$/.test(vital.id)) ?? sheet.vitals[0];
  if (!main) return null;

  const vitals = Object.fromEntries(sheet.vitals.map((vital) => [vital.id, vitalNow(character, vital)]));
  const max = Object.fromEntries(sheet.vitals.map((vital) => [vital.id, vital.max]));
  const canArmour = armour !== undefined && armour.style === 'damage' && (vitals[armour.id] ?? 0) < armour.max;
  const hit: DamageHit = { amount, ...(adjust === 'full' ? {} : { adjust }), ...(useArmour && canArmour ? { armor: 1 } : {}) };
  const result = ruleset.takeDamage({ vitals, max, stats: statsOf(sheet) }, hit);
  const healed = main.style === 'damage' ? Math.max(0, vitals[main.id]! - amount) : Math.min(main.max, vitals[main.id]! + amount);

  const apply = (close: () => void) => {
    const before = Object.fromEntries((mode === 'hit' ? result.changes.map((change) => change.vital) : [main.id]).map((id) => [id, vitals[id] ?? 0]));
    if (mode === 'hit') {
      const next = { ...vitals };
      for (const { vital, delta } of result.changes) next[vital] = Math.min(max[vital] ?? Infinity, Math.max(0, (next[vital] ?? 0) + delta));
      patch({ vitals: Object.fromEntries(Object.keys(before).map((id) => [id, next[id]!])) });
    } else patch({ vitals: { [main.id]: healed } });
    toast({
      text: mode === 'hit' ? `${result.title}${result.down ? `. ${result.detail}` : ''}` : `${main.label}: ${healed} of ${main.max}`,
      tone: mode === 'hit' ? 'bad' : 'good',
      action: { label: 'Undo', run: () => patch({ vitals: before }) },
    });
    setUseArmour(false);
    close();
  };

  return (
    <Popover
      label="Hit or healed"
      className="w-80"
      trigger={(props) => (
        <Button {...props} icon={Swords} size="sm">
          Hit or healed
        </Button>
      )}
    >
      {(close) => (
        <div className="grid gap-4 p-1.5">
          <Segmented
            full
            label="What happened"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'hit', label: 'I was hit', icon: Swords },
              { value: 'heal', label: 'I was healed', icon: HeartPulse },
            ]}
          />
          <Field label={mode === 'hit' ? 'How much damage?' : `How much ${main.label}?`}>
            <NumberStepper value={amount} min={0} max={999} onChange={setAmount} className="w-full" />
          </Field>
          {mode === 'hit' && (
            <>
              <Segmented
                full
                size="sm"
                label="How much of it counts"
                value={adjust}
                onChange={setAdjust}
                options={[
                  { value: 'half', label: 'Half' },
                  { value: 'full', label: 'All of it' },
                  { value: 'double', label: 'Double' },
                ]}
              />
              {canArmour && (
                <Checkbox checked={useArmour} onChange={setUseArmour}>
                  Mark one of my {armour.label}
                </Checkbox>
              )}
              <div className="rounded-control bg-raised p-3" aria-live="polite">
                <p className="font-semibold">{result.title}</p>
                <p className="text-sm text-soft">{result.detail}</p>
              </div>
            </>
          )}
          <Button variant="primary" full onClick={() => apply(close)}>
            {mode === 'hit' ? 'Take it' : 'Heal'}
          </Button>
        </div>
      )}
    </Popover>
  );
}
