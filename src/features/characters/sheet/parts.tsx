import { ChevronsDown, ChevronsUp, Dices, Minus, Plus, X } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { newId } from '@/core/ids';
import type { InventoryItem } from '@/core/types/character';
import { ConditionTags, VitalMeter } from '@/features/play/parts';
import type { DerivedSheet, Feature, RollSpec, RuleOption, Vital } from '@/rules/types';
import { Button, cx, Disclosure, Explain, IconButton, Markdown, NumberStepper, Pips, Popover, Segmented, TextArea, TextInput } from '@/ui';
import { keyFacts } from '../creator/facets';
import { isName, shownValue } from '../model';
import { SourceNote, sourceOf } from '../Source';
import { AgainButton } from './Again';
import { isOpen, isSlot, mainVital, useSheet, vitalNow } from './state';

/** A block of the sheet: a quiet heading and room for one small control. */
export function Block({ title, aside, help, children, className }: { title: ReactNode; aside?: ReactNode; help?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx('grid grid-cols-[minmax(0,1fr)] content-start gap-3', className)}>
      <header className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-[1.7rem] leading-none">{title}</h2>
        {aside}
      </header>
      {help && <p className="-mt-2 text-sm text-soft">{help}</p>}
      {children}
    </section>
  );
}

export function EdgeSwitch() {
  const { edge, setEdge, editable } = useSheet();
  if (!editable) return null;
  return (
    <Segmented
      size="sm"
      label="Advantage on the next roll"
      value={edge}
      onChange={setEdge}
      options={[
        { value: '-1', label: 'Worse', icon: ChevronsDown },
        { value: '0', label: 'Normal' },
        { value: '1', label: 'Better', icon: ChevronsUp },
      ]}
    />
  );
}

export function RollButton({ spec, children, main }: { spec: RollSpec; children?: ReactNode; main?: boolean }) {
  const { roll, editable } = useSheet();
  if (!editable) return <span className="nums font-semibold">{spec.notation}</span>;
  return (
    <button
      type="button"
      onClick={() => void roll(spec)}
      className={cx(
        'inline-flex h-9 items-center gap-2 rounded-control px-3 text-sm font-semibold whitespace-nowrap transition-[background-color,filter]',
        main ? 'bg-accent text-accent-ink hover:brightness-110' : 'bg-raised hover:bg-line',
      )}
    >
      <Dices size={16} className="shrink-0" />
      {children ?? spec.notation}
    </button>
  );
}

export function Vitals({ compact }: { compact?: boolean }) {
  const { character, sheet, patch, editable } = useSheet();
  const main = mainVital(sheet);
  const down = main !== undefined && (main.style === 'damage' ? vitalNow(character, main) >= main.max : vitalNow(character, main) <= 0);
  // Death saves only matter for somebody who is down.
  const list = sheet.vitals.filter((vital) => vital.max > 0 && !isSlot(vital) && (!/^death-/.test(vital.id) || down || vitalNow(character, vital) > 0));
  if (!list.length) return null;
  const set = (vital: Vital) => (editable ? (value: number) => patch({ vitals: { [vital.id]: value } }) : undefined);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {list.map((vital) =>
        // Something without a real limit, such as temporary Hit Points, is a number and not a bar.
        isOpen(vital) ? (
          <div key={vital.id} className="flex items-center justify-between gap-3">
            <Explain term={<span className="font-semibold">{vital.label}</span>}>{vital.help}</Explain>
            {editable ? <NumberStepper compact label={vital.label} value={vitalNow(character, vital)} min={0} max={vital.max} onChange={set(vital)!} /> : <span className="nums font-semibold">{vitalNow(character, vital)}</span>}
          </div>
        ) : (
          <VitalMeter key={vital.id} compact={compact} vital={vital} values={character.sheet.vitals} onChange={set(vital)} />
        ),
      )}
    </div>
  );
}

export function Conditions() {
  const { character, ruleset, patch, editable } = useSheet();
  const known = ruleset.conditions;
  const list = character.sheet.conditions;
  if (!known.length && !list.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ConditionTags character={character} conditions={known} onRemove={editable ? (id) => patch({ conditions: list.filter((one) => one.id !== id) }) : undefined} />
      {editable && known.length > 0 && (
        <Popover
          label="Add a condition"
          className="max-h-96 w-80 overflow-y-auto"
          trigger={(props) => (
            <Button {...props} size="sm" variant="ghost" icon={Plus}>
              Condition
            </Button>
          )}
        >
          {(close) => (
            <ul className="grid gap-0.5">
              {known
                .filter((condition) => !list.some((one) => one.id === condition.id))
                .map((condition) => (
                  <li key={condition.id}>
                    <button
                      type="button"
                      className="w-full rounded-control px-3 py-2 text-left hover:bg-raised"
                      onClick={() => {
                        close();
                        patch({ conditions: [...list, { id: condition.id }] });
                      }}
                    >
                      <span className="flex items-center gap-2 font-semibold">
                        <span className="size-3 rounded-full" style={{ background: condition.color }} />
                        {condition.name}
                      </span>
                      <span className="block text-sm text-soft">{condition.summary}</span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </Popover>
      )}
    </div>
  );
}

export function Stats({ columns = 3 }: { columns?: 3 | 4 }) {
  const { sheet } = useSheet();
  if (!sheet.stats.length) return null;
  return (
    <dl className={cx('grid gap-2', columns === 4 ? 'grid-cols-4' : 'grid-cols-3')}>
      {sheet.stats.map((stat) => (
        <div key={stat.id} className="rounded-control bg-raised px-0.5 py-2 text-center">
          <dd className={cx('nums leading-tight font-bold', stat.value.length > 6 ? 'text-base' : 'text-2xl')}>{stat.value}</dd>
          <dt className="text-sm leading-tight text-soft">
            <Explain term={stat.label}>
              {stat.help}
              {stat.detail && <span className="mt-1 block text-soft">{stat.detail}</span>}
            </Explain>
          </dt>
        </div>
      ))}
    </dl>
  );
}

export function Traits({ className }: { className?: string }) {
  const { sheet, roll, editable } = useSheet();
  if (!sheet.traits.length) return null;
  return (
    <ul className={cx('grid grid-cols-3 gap-2.5', className)}>
      {sheet.traits.map((trait) => (
        <li key={trait.id} className="grid grid-cols-[minmax(0,1fr)]">
          <button
            type="button"
            disabled={!editable}
            onClick={() => void roll(trait.roll)}
            data-tip={`${trait.help} Click to roll.`}
            className="group rounded-card border-2 border-line bg-sunken px-1 py-2.5 text-center transition-colors enabled:hover:border-accent enabled:hover:bg-accent enabled:hover:text-accent-ink"
          >
            <span className="nums block text-[2rem] leading-none font-bold">{shownValue(trait)}</span>
            <span className={cx('mt-1 block truncate font-medium', trait.label.length > 9 && 'text-sm')}>{trait.label}</span>
            {trait.score !== undefined && trait.shown === undefined && <span className="nums block text-sm text-soft group-enabled:group-hover:text-accent-ink">{trait.score}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Attacks() {
  const { sheet } = useSheet();
  if (!sheet.attacks.length) return null;
  return (
    <ul className="grid gap-2.5">
      {sheet.attacks.map((attack) => (
        <li key={attack.id} className="rounded-card bg-sunken p-3.5">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-lg font-semibold">{attack.name}</span>
            <span className="text-sm text-soft">{attack.range}</span>
          </p>
          {attack.text && <Markdown small className="mt-0.5 text-soft">{attack.text}</Markdown>}
          <div className="mt-2.5 flex flex-wrap gap-2">
            {attack.attack && (
              <RollButton main spec={attack.attack}>
                Attack
              </RollButton>
            )}
            {attack.damage && <RollButton spec={attack.damage}>Damage {attack.damage.notation}</RollButton>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The skills under their headings: saving throws first where a game has them, then the others. */
export function skillGroups(sheet: DerivedSheet): { title: string; help?: string; group: string | undefined; count: number }[] {
  const names = [...new Set(sheet.skills.map((skill) => skill.group))].sort((a, b) => Number(a === undefined) - Number(b === undefined));
  return names.map((group) => ({
    title: group ?? sheet.skillsLabel ?? 'Skills',
    ...(group === undefined && sheet.skillsHelp ? { help: sheet.skillsHelp } : {}),
    group,
    count: sheet.skills.filter((skill) => skill.group === group).length,
  }));
}

/** Under the heading "Saving throws" the word "save" is not needed on every line. */
export const skillName = (skill: DerivedSheet['skills'][number]) => (skill.group ? skill.label.replace(/ (save|saving throw)$/i, '') : skill.label);

export function Skills({ columns, group }: { columns?: boolean; group?: string }) {
  const { sheet, roll, editable } = useSheet();
  const skills = sheet.skills.filter((skill) => skill.group === group);
  if (!skills.length) return null;
  return (
    <ul className={cx(columns && 'sm:columns-2 sm:gap-x-5')}>
      {skills.map((skill) => (
        <li key={skill.id} className="break-inside-avoid">
          <button type="button" disabled={!editable} onClick={() => void roll(skill.roll)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.25 text-left enabled:hover:bg-raised">
            <span
              className={cx('size-3 shrink-0 rounded-full border-2 border-accent', skill.trained >= 1 && 'bg-accent', skill.trained === 2 && 'ring-2 ring-accent ring-offset-1 ring-offset-panel')}
              style={skill.trained === 0.5 ? { background: 'linear-gradient(90deg, var(--ui-accent) 50%, transparent 50%)' } : undefined}
              data-tip={skill.trained === 2 ? 'Expert' : skill.trained === 1 ? 'Trained' : skill.trained ? 'Half trained' : 'Not trained'}
            />
            <span className="min-w-0 flex-1 truncate">{skillName(skill)}</span>
            <span className="nums font-bold">{shownValue(skill)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Uses({ feature }: { feature: Feature }) {
  const { character, patch, editable } = useSheet();
  if (!feature.uses) return null;
  const { max, per, partly } = feature.uses;
  const used = Math.min(max, character.sheet.uses[feature.id] ?? 0);
  const set = (value: number) => patch({ uses: { [feature.id]: Math.min(max, Math.max(0, value)) } });
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-soft">
      {max <= 12 ? (
        <Pips label={`Used ${feature.name}`} value={used} max={max} size={18} shape="square" onChange={editable ? set : undefined} />
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <IconButton icon={Minus} size="sm" label="Use one less" onClick={() => set(used - 1)} />
          <span className="nums font-semibold text-ink">
            {max - used} of {max}
          </span>
          <IconButton icon={Plus} size="sm" label="Use one" onClick={() => set(used + 1)} />
        </span>
      )}
      <span>
        Back after: {per}
        {partly && `, ${partly.amount} after: ${partly.per}`}
      </span>
    </div>
  );
}

export function Features({ open }: { open?: boolean }) {
  const { sheet, character } = useSheet();
  if (!sheet.features.length) return null;
  return (
    <div className="grid divide-y divide-line">
      {sheet.features.map((feature) => {
        const left = feature.uses ? Math.max(0, feature.uses.max - (character.sheet.uses[feature.id] ?? 0)) : undefined;
        return (
          <Disclosure key={feature.id} open={open} title={feature.name} aside={left !== undefined ? `${left} left` : feature.source} className="py-0.5">
            <Markdown small>{feature.text}</Markdown>
            <SourceNote reference={feature.reference} className="mt-1.5" />
            {(feature.uses || feature.roll) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                {feature.roll && <RollButton spec={feature.roll}>Roll {feature.roll.notation}</RollButton>}
                <Uses feature={feature} />
              </div>
            )}
          </Disclosure>
        );
      })}
    </div>
  );
}

type PowerGroup = DerivedSheet['powers'][number];

/** Spells, cards or songs. Where only some can be ready at once, the ready ones come first and swap with a click. */
export function Powers() {
  const { sheet, character, ruleset, patch, rechoose, editable } = useSheet();
  const slots = sheet.vitals.filter((vital) => vital.max > 0 && isSlot(vital));
  if (!sheet.powers.length && !slots.length) return null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {slots.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-x-6 gap-y-3 rounded-card bg-raised p-4">
          {slots.map((vital) => (
            <VitalMeter key={vital.id} compact vital={vital} values={character.sheet.vitals} onChange={editable ? (value) => patch({ vitals: { [vital.id]: value } }) : undefined} />
          ))}
        </div>
      )}
      {editable && <AgainButton character={character} ruleset={ruleset} onSave={rechoose} />}
      {sheet.powers.map((group) => (
        <Group key={group.label} group={group} />
      ))}
    </div>
  );
}

function Group({ group }: { group: PowerGroup }) {
  const { ruleset, character, patch, editable } = useSheet();
  const options = useMemo(() => [...new Set(group.ids)].map((id) => ruleset.collections[group.collection]?.find((one) => one.id === id)).filter((one): one is RuleOption => one !== undefined), [group, ruleset]);
  const { limit } = group;
  const chosen = character.sheet.ready[group.label];
  const some = limit !== undefined && options.length > limit;
  const ready = new Set(some ? (chosen ?? options.slice(0, limit).map((one) => one.id)).filter((id) => group.ids.includes(id)).slice(0, limit) : options.map((one) => one.id));
  if (!options.length) return null;
  const toggle = (id: string) => {
    const next = ready.has(id) ? [...ready].filter((one) => one !== id) : [...ready, id];
    if (limit !== undefined && next.length > limit) return;
    patch({ ready: { [group.label]: next } });
  };
  const row = (option: RuleOption) => (
    <Disclosure
      key={option.id}
      className="py-0.5"
      open={options.length <= 5}
      title={
        <span className="grid">
          <span>{option.name}</span>
          <span className="text-sm font-normal text-soft">{keyFacts(ruleset, group.collection, option).join(' · ')}</span>
        </span>
      }
    >
      <Markdown small>{option.text ?? option.summary}</Markdown>
      {option.features?.map((feature) => (
        <div key={feature.id} className="mt-2">
          <p className="font-semibold">{feature.name}</p>
          <Markdown small>{feature.text}</Markdown>
        </div>
      ))}
      <SourceNote reference={sourceOf(ruleset, group.collection, option)} className="mt-1.5" />
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        {group.rolls?.[option.id]?.map((spec, i) => (
          <RollButton key={i} spec={spec} main={i === 0}>
            {spec.label}
          </RollButton>
        ))}
        {some && editable && (
          <Button size="sm" variant="ghost" disabled={!ready.has(option.id) && ready.size >= limit} onClick={() => toggle(option.id)}>
            {ready.has(option.id) ? 'Put away' : ready.size >= limit ? `${limit} are ready already` : 'Get ready'}
          </Button>
        )}
      </div>
    </Disclosure>
  );
  const rest = options.filter((one) => !ready.has(one.id));
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-lg font-bold">{group.label}</h3>
        {limit !== undefined && (
          <span className="nums text-sm text-soft">
            {ready.size} of {limit} ready
          </span>
        )}
      </div>
      {group.note && <p className="text-sm text-soft">{group.note}</p>}
      <div className="mt-1 grid divide-y divide-line">{options.filter((one) => ready.has(one.id)).map(row)}</div>
      {some && rest.length > 0 && (
        <div className="mt-3 opacity-80">
          <p className="text-sm font-semibold text-soft">Not ready now</p>
          <div className="grid divide-y divide-line">{rest.map(row)}</div>
        </div>
      )}
    </section>
  );
}

const NOT_THINGS = /class|way|kin|ancest|species|race|feat|spell|card|abilit|origin|communit|background|subclass|domain|condition|animal|beast|transform|language|core|skill/;

/** What the hero carries: the things from the creator, and whatever is found on the way. */
export function Things() {
  const { sheet, character, ruleset, patch, editable } = useSheet();
  const [name, setName] = useState('');
  const list = useId();
  const own = character.sheet.inventory;
  const counts = (character.sheet.extra.counts ?? {}) as Record<string, number>;
  const known = useMemo(
    () =>
      Object.entries(ruleset.collections)
        .filter(([id]) => !NOT_THINGS.test(id))
        .flatMap(([, options]) => options),
    [ruleset],
  );
  const find = (id: string | undefined, label: string) => known.find((one) => one.id === id) ?? known.find((one) => one.name.toLowerCase() === label.toLowerCase());
  const add = () => {
    const text = name.trim();
    if (!text) return;
    const option = find(undefined, text);
    const same = own.find((item) => item.name.toLowerCase() === text.toLowerCase());
    patch({
      inventory: same ? own.map((item) => (item === same ? { ...item, quantity: item.quantity + 1 } : item)) : [...own, { id: newId(), name: option?.name ?? text, quantity: 1, ...(option ? { optionId: option.id } : {}) }],
    });
    setName('');
  };
  const change = (item: InventoryItem, quantity: number) => patch({ inventory: quantity <= 0 ? own.filter((one) => one.id !== item.id) : own.map((one) => (one.id === item.id ? { ...one, quantity } : one)) });
  const line = (key: string, label: string, quantity: number, note: string | undefined, option: RuleOption | undefined, set: (value: number) => void, mine: boolean) => (
    <li key={key} className={cx('flex min-h-10 items-center gap-2 border-b border-line py-1 last:border-0', quantity === 0 && 'opacity-50')}>
      <span className="min-w-0 flex-1">
        {option ? (
          <Explain term={label}>
            <strong className="block">{option.name}</strong>
            {option.summary}
          </Explain>
        ) : (
          label
        )}
        {note && <span className="ml-2 text-sm text-soft">{note}</span>}
      </span>
      {editable ? (
        <span className="flex items-center">
          <IconButton icon={quantity === 1 && mine ? X : Minus} size="sm" label={quantity === 1 && mine ? `Take ${label} off the list` : `One ${label} less`} disabled={quantity === 0} onClick={() => set(quantity - 1)} />
          <span className="nums w-7 text-center font-semibold">{quantity}</span>
          <IconButton icon={Plus} size="sm" label={`One more ${label}`} onClick={() => set(quantity + 1)} />
        </span>
      ) : (
        quantity > 1 && <span className="nums font-semibold">{quantity}</span>
      )}
    </li>
  );
  return (
    <div className="grid gap-3">
      <ul>
        {sheet.inventory.map((item, i) => {
          const key = item.id ?? `${item.name}-${i}`;
          return line(`${key}-${i}`, item.name, counts[key] ?? item.quantity, item.note, find(item.id, item.name), (value) => patch({ extra: { counts: { ...counts, [key]: Math.max(0, value) } } }), false);
        })}
        {own.map((item) => line(item.id, item.name, item.quantity, item.note, find(item.optionId, item.name), (value) => change(item, value), true))}
      </ul>
      {editable && (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <TextInput value={name} onChange={(event) => setName(event.target.value)} list={list} placeholder="Something you found" aria-label="Add a thing" maxLength={80} className="min-w-0 flex-1" />
          <datalist id={list}>
            {known.slice(0, 600).map((one) => (
              <option key={one.id} value={one.name} />
            ))}
          </datalist>
          <Button type="submit" icon={Plus} disabled={!name.trim()}>
            Add
          </Button>
        </form>
      )}
    </div>
  );
}

export function Notes({ rows = 8 }: { rows?: number }) {
  const { character, patch, editable } = useSheet();
  const saved = character.sheet.notes;
  const [typed, setTyped] = useState<string | null>(null);
  const waiting = useRef<{ text: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const save = useCallback(() => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    patch({ notes: waiting.current.text });
    waiting.current = null;
  }, [patch]);
  // What was typed last is not lost when the sheet closes.
  useEffect(() => save, [save]);
  // Once it is saved, the saved text counts, which another device may change.
  const [seen, setSeen] = useState(saved);
  if (seen !== saved) {
    setSeen(saved);
    if (typed === saved) setTyped(null);
  }
  if (!editable) return null;
  return (
    <TextArea
      aria-label="Notes"
      rows={rows}
      value={typed ?? saved}
      onChange={(event) => {
        const text = event.target.value;
        setTyped(text);
        if (waiting.current) clearTimeout(waiting.current.timer);
        waiting.current = { text, timer: setTimeout(save, 600) };
      }}
      onBlur={save}
      placeholder="Names, promises, clues, dreams"
    />
  );
}

/** The answers a player gave in their own words. */
export function Story() {
  const { character, ruleset } = useSheet();
  const answers = ruleset
    .steps(character.choices)
    .flatMap((step) => step.fields)
    .filter((field) => field.kind === 'text' && !isName(field))
    .map((field) => ({ id: field.id, label: field.label, text: character.choices[field.id] }))
    .filter((one): one is { id: string; label: string; text: string } => typeof one.text === 'string' && one.text.trim() !== '');
  if (!answers.length) return null;
  return (
    <dl className="grid gap-3.5">
      {answers.map(({ id, label, text }) => (
        <div key={id}>
          <dt className="text-sm font-semibold text-soft">{label}</dt>
          <dd className="whitespace-pre-line">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Proficiencies() {
  const { sheet } = useSheet();
  const lists = sheet.proficiencies.filter((one) => one.values.length > 0);
  if (!lists.length) return null;
  return (
    <dl className="grid gap-2">
      {lists.map((one) => (
        <div key={one.label}>
          <dt className="text-sm font-semibold text-soft">{one.label}</dt>
          <dd>{one.values.join(', ')}</dd>
        </div>
      ))}
    </dl>
  );
}
