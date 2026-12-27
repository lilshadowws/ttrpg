import { BedDouble, ChevronsDown, ChevronsUp, Dices } from 'lucide-react';
import { useMemo, useState } from 'react';
import { requestSpec } from '@/core/dice';
import { dispatch, useSession } from '@/core/session';
import type { Character, CharacterSheetState } from '@/core/types/character';
import type { RollSpec } from '@/rules/types';
import { Button, cx, Disclosure, Markdown, Menu, Pips, Popover, Segmented, TextArea } from '@/ui';
import { useTable } from './context';
import { mayEdit } from './lib';
import { ConditionTags, Portrait, VitalMeter } from './parts';
import type { Rest } from './rest';
import { RestDialog } from './RestDialog';

const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);

/** The part of a sheet you need during play: what you have, what you can do, and a button for every roll. */
export function QuickSheet({ character }: { character: Character }) {
  const { ruleset, viewer } = useTable();
  const session = useSession()!;
  const [edge, setEdge] = useState<'-1' | '0' | '1'>('0');
  const [resting, setResting] = useState<Rest | null>(null);
  const sheet = useMemo(() => ruleset.derive(character.choices), [ruleset, character.choices]);
  const editable = mayEdit(session, viewer, character.id);
  const patch = (value: Partial<CharacterSheetState>) => void dispatch({ type: 'characters/sheet', payload: { id: character.id, patch: value } });

  const roll = (spec: RollSpec) => {
    void requestSpec(spec, {
      actorId: character.id,
      actorName: character.name,
      ...(edge !== '0' && spec.rollType !== 'damage' ? { advantage: Number(edge) } : {}),
    });
    if (spec.rollType !== 'damage') setEdge('0');
  };
  const bigTraits = sheet.traits.length > 0;

  return (
    <article className="paper plaque grid gap-5 bg-panel p-5 shadow-card">
      <header className="flex items-center gap-4">
        <Portrait character={character} size={64} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-3xl">{character.name}</h2>
          <p className="text-soft">{sheet.headline}</p>
        </div>
        {editable && ruleset.play.rests.length > 0 && (
          <Menu label="Rest" icon={BedDouble} size="sm" items={ruleset.play.rests.map((rest) => ({ label: rest.label, hint: 'Only this hero', onSelect: () => setResting(rest) }))} />
        )}
      </header>

      <div className="grid gap-4">
        {sheet.vitals.map((vital) => (
          <VitalMeter key={vital.id} vital={vital} values={character.sheet.vitals} onChange={editable ? (value) => patch({ vitals: { [vital.id]: value } }) : undefined} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <ConditionTags
          character={character}
          conditions={ruleset.conditions}
          onRemove={editable ? (id) => patch({ conditions: character.sheet.conditions.filter((one) => one.id !== id) }) : undefined}
        />
        {editable && ruleset.conditions.length > 0 && (
          <Popover
            label="Add a condition"
            trigger={(props) => (
              <Button {...props} size="sm" variant="ghost">
                Add a condition
              </Button>
            )}
          >
            {(close) => (
              <ul className="grid gap-0.5">
                {ruleset.conditions
                  .filter((condition) => !character.sheet.conditions.some((one) => one.id === condition.id))
                  .map((condition) => (
                    <li key={condition.id}>
                      <button
                        type="button"
                        className="w-full rounded-control px-3 py-2 text-left hover:bg-raised"
                        onClick={() => {
                          close();
                          patch({ conditions: [...character.sheet.conditions, { id: condition.id }] });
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

      {sheet.stats.length > 0 && (
        <dl className="grid grid-cols-3 gap-2">
          {sheet.stats.slice(0, 9).map((stat) => (
            <div key={stat.id} className="rounded-control bg-raised px-2 py-2 text-center" data-tip={stat.detail ? `${stat.help} ${stat.detail}` : stat.help}>
              <dd className="nums text-xl leading-tight font-bold">{stat.value}</dd>
              <dt className="truncate text-sm text-soft">{stat.label}</dt>
            </div>
          ))}
        </dl>
      )}

      {bigTraits && editable && (
        <section>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-2xl">Roll</h3>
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
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {sheet.traits.map((trait) => (
              <button
                key={trait.id}
                type="button"
                onClick={() => roll(trait.roll)}
                data-tip={trait.help}
                className="group rounded-control border-2 border-line bg-sunken px-1 py-2 text-center transition-colors hover:border-accent hover:bg-accent hover:text-accent-ink"
              >
                <span className="nums block text-2xl leading-tight font-bold">{trait.shown ?? signed(trait.modifier)}</span>
                <span className="block truncate text-sm text-soft group-hover:text-accent-ink">{trait.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {sheet.attacks.length > 0 && (
        <section>
          <h3 className="font-display text-2xl">Attacks</h3>
          <ul className="mt-2 grid gap-2">
            {sheet.attacks.map((attack) => (
              <li key={attack.id} className="rounded-control bg-raised p-3">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{attack.name}</span>
                  <span className="text-sm text-soft">{attack.range}</span>
                </p>
                {attack.text && <p className="mt-0.5 text-sm text-soft">{attack.text}</p>}
                {editable && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {attack.attack && (
                      <Button size="sm" variant="primary" icon={Dices} onClick={() => roll(attack.attack!)}>
                        Attack
                      </Button>
                    )}
                    {attack.damage && (
                      <Button size="sm" className="border-2 border-line" onClick={() => roll(attack.damage!)}>
                        Damage {attack.damage.notation}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet.skills.length > 0 && (
        <Disclosure title={sheet.skillsLabel ?? 'Skills'} aside={sheet.skills.length}>
          {sheet.skillsHelp && <p className="mb-2 text-sm text-soft">{sheet.skillsHelp}</p>}
          <ul className="grid gap-0.5">
            {sheet.skills.map((skill) => (
              <li key={skill.id}>
                <button type="button" disabled={!editable} onClick={() => roll(skill.roll)} className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-raised">
                  <span className={cx('size-2.5 rounded-full border-2 border-accent', skill.trained > 0 && 'bg-accent')} />
                  <span className="min-w-0 flex-1 truncate">{skill.label}</span>
                  <span className="nums font-semibold">{skill.shown ?? signed(skill.modifier)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {sheet.features.length > 0 && (
        <section>
          <h3 className="font-display text-2xl">What you can do</h3>
          <div className="mt-1">
            {sheet.features.map((feature) => {
              const used = character.sheet.uses[feature.id] ?? 0;
              return (
                <Disclosure key={feature.id} title={feature.name} aside={feature.uses ? `${Math.max(0, feature.uses.max - used)} left` : feature.source}>
                  <Markdown small>{feature.text}</Markdown>
                  {feature.uses && feature.uses.max <= 12 && (
                    <div className="mt-2 flex items-center gap-3 text-sm text-soft">
                      <Pips label={`Uses of ${feature.name}`} value={used} max={feature.uses.max} size={17} shape="square" onChange={editable ? (value) => patch({ uses: { [feature.id]: value } }) : undefined} />
                      used, {feature.uses.per}
                    </div>
                  )}
                  {feature.roll && editable && (
                    <Button size="sm" className="mt-2" icon={Dices} onClick={() => roll(feature.roll!)}>
                      Roll {feature.roll.notation}
                    </Button>
                  )}
                </Disclosure>
              );
            })}
          </div>
        </section>
      )}

      {sheet.powers.map((group) => {
        const options = group.ids.map((id) => ruleset.collections[group.collection]?.find((one) => one.id === id)).filter((one) => one !== undefined);
        if (!options.length) return null;
        return (
          <section key={group.label}>
            <h3 className="font-display text-2xl">{group.label}</h3>
            {group.note && <p className="text-sm text-soft">{group.note}</p>}
            {options.map((option) => (
              <Disclosure key={option.id} title={option.name}>
                <Markdown small>{option.text ?? option.summary}</Markdown>
                {editable && group.rolls?.[option.id] && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {group.rolls[option.id]!.map((spec) => (
                      <Button key={spec.label + spec.notation} size="sm" icon={Dices} onClick={() => roll(spec)}>
                        {spec.label === option.name ? 'Roll' : spec.label.replace(`${option.name}, `, '')} {spec.notation}
                      </Button>
                    ))}
                  </div>
                )}
              </Disclosure>
            ))}
          </section>
        );
      })}

      {(sheet.inventory.length > 0 || character.sheet.inventory.length > 0) && (
        <Disclosure title="Things you carry" aside={sheet.inventory.length + character.sheet.inventory.length}>
          <ul className="grid gap-1">
            {[...sheet.inventory, ...character.sheet.inventory].map((item, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>{item.name}</span>
                {item.quantity > 1 && <span className="nums text-soft">{item.quantity}</span>}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}

      {resting && <RestDialog rest={resting} only={character.id} onClose={() => setResting(null)} />}
      {editable && (
        <Disclosure title="Notes">
          <TextArea aria-label="Notes" rows={5} value={character.sheet.notes} onChange={(event) => patch({ notes: event.target.value })} placeholder="Names, promises, clues" />
        </Disclosure>
      )}
    </article>
  );
}
