import { Dices, Quote } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { requestSpec } from '@/core/dice';
import type { Entity, EntityAction, Environment, Feature, RollSpec, RuleOption, Ruleset } from '@/rules/types';
import { FigureView, moodForGame } from '@/three';
import { Badge, Button, Disclosure, Markdown, Pips } from '@/ui';
import { CREATURES, facetName, type Entry, type Shelf } from './catalogue';

/** One page of the compendium: everything the app knows about one thing. */
export function EntryPage({ ruleset, shelf, entry, actions }: { ruleset: Ruleset; shelf: Shelf; entry: Entry; actions?: ReactNode }) {
  const { thing } = entry;
  return (
    <article className="paper text-ink">
      {thing.kind === 'creature' && (
        <FigureView
          key="figure"
          spec={{ builder: 'creature', params: { id: thing.entity.id, name: thing.entity.name, hint: thing.entity.model } }}
          mood={moodForGame(ruleset.meta.id)}
          color={thing.entity.model.colors.accent}
          label={`Figure of ${entry.name}. Drag to turn it.`}
          className="h-88 overflow-hidden rounded-t-panel"
        />
      )}
      <div className="rounded-panel bg-panel p-7 shadow-pop">
        <header className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-4xl text-balance">{entry.name}</h2>
            <Facets ruleset={ruleset} shelf={shelf} entry={entry} />
          </div>
          {actions}
        </header>
        <div className="mt-5 grid gap-6">
          {thing.kind === 'option' && <OptionBody ruleset={ruleset} option={thing.option} />}
          {thing.kind === 'creature' && <CreatureBody entity={thing.entity} />}
          {thing.kind === 'place' && <PlaceBody ruleset={ruleset} place={thing.place} />}
          {thing.kind === 'condition' && <Markdown>{thing.condition.text || thing.condition.summary}</Markdown>}
          {thing.kind === 'word' && <p className="text-lg">{thing.meaning}</p>}
        </div>
      </div>
    </article>
  );
}

function Facets({ ruleset, shelf, entry }: { ruleset: Ruleset; shelf: Shelf; entry: Entry }) {
  const shown = shelf.facets.filter((facet) => entry.facets[facet.key] !== undefined && entry.facets[facet.key] !== false && entry.facets[facet.key] !== '');
  if (!shown.length && !entry.homebrew) return <p className="mt-1 text-soft">{shelf.singular}</p>;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5">
      {entry.homebrew && (
        <li>
          <Badge tone="second">Homebrew</Badge>
        </li>
      )}
      {shown.map((facet) => {
        const value = entry.facets[facet.key]!;
        const names = (Array.isArray(value) ? value : [value]).map((one) => facetName(ruleset, facet.key, one));
        return (
          <li key={facet.key}>
            <Badge>{facet.type === 'toggle' ? facet.label : facet.type === 'number' ? `${facet.label} ${names.join(', ')}` : names.join(', ')}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

const DIFFICULTY = ['', 'Easy to play', 'Takes some practice', 'For experienced players'];

function OptionBody({ ruleset, option }: { ruleset: Ruleset; option: RuleOption }) {
  const parent = option.parent ? Object.entries(ruleset.collections).flatMap(([collection, all]) => all.filter((one) => one.id === option.parent).map((one) => ({ collection, one })))[0] : undefined;
  const sameText = option.text?.startsWith(option.summary.replace(/…$/, ''));
  // Some texts say how it plays themselves.
  const told = option.beginner && option.text?.includes(option.beginner.playstyle);
  return (
    <>
      {!sameText && <p className="text-lg leading-snug font-medium">{option.summary}</p>}
      {parent && (
        <p className="text-soft">
          Belongs to{' '}
          <Link to={`/compendium/${parent.collection}/${parent.one.id}`} className="font-semibold text-accent-text underline underline-offset-3">
            {parent.one.name}
          </Link>
        </p>
      )}
      {option.beginner && (
        <div className="rounded-card bg-raised p-4">
          <div className="flex items-center gap-3 font-semibold">
            <Pips value={option.beginner.difficulty} max={3} label="How hard it is to play" size={13} /> {DIFFICULTY[option.beginner.difficulty]}
          </div>
          {!told && <p className="mt-1">{option.beginner.playstyle}</p>}
          {!told && option.beginner.tip && <p className="mt-2 text-soft">{option.beginner.tip}</p>}
        </div>
      )}
      {option.text && <Markdown>{option.text}</Markdown>}
      {option.features && option.features.length > 0 && <Features features={option.features} />}
      {option.look && option.look.skinTones.length > 0 && (
        <div>
          <h3 className="font-display text-2xl">How they look</h3>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {option.look.skinTones.map((tone) => (
              <span key={tone} className="size-7 rounded-full" style={{ background: tone }} />
            ))}
            <span className="ml-2 text-soft">
              {option.look.heightCm[0]} to {option.look.heightCm[1]} cm tall
              {option.look.features.length > 0 && `, ${option.look.features.map((feature) => feature.replace(/-/g, ' ')).join(', ')}`}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

function Features({ features }: { features: readonly Feature[] }) {
  return (
    <dl className="grid gap-4">
      {features.map((feature) => (
        <div key={feature.id}>
          <dt className="flex flex-wrap items-baseline gap-x-3 text-lg font-bold">
            {feature.name}
            {feature.level !== undefined && feature.level > 1 && <span className="text-sm font-medium text-soft">from level {feature.level}</span>}
            {feature.uses && (
              <span className="text-sm font-medium text-soft">
                {feature.uses.max}× per {feature.uses.per}
              </span>
            )}
          </dt>
          <dd className="mt-1">
            <Markdown>{feature.text}</Markdown>
            {feature.roll && <Roll spec={feature.roll} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Roll({ spec, children }: { spec: RollSpec; children?: ReactNode }) {
  return (
    <Button size="sm" icon={Dices} className="mt-2" onClick={() => void requestSpec(spec)}>
      {children ?? spec.notation}
    </Button>
  );
}

/* -------------------------------------------------------------- creatures */

const GROUPS: [EntityAction['kind'], string][] = [
  ['passive', 'Features'],
  ['trait', 'Features'],
  ['action', 'Actions'],
  ['bonus', 'Bonus actions'],
  ['reaction', 'Reactions'],
  ['fear', 'Costs Fear'],
  ['legendary', 'Legendary actions'],
  ['lair', 'Lair actions'],
];

const signed = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);

export function CreatureBody({ entity }: { entity: Entity }) {
  const groups = new Map<string, EntityAction[]>();
  for (const [kind, label] of GROUPS) {
    const found = entity.actions.filter((action) => action.kind === kind);
    if (found.length) groups.set(label, [...(groups.get(label) ?? []), ...found]);
  }
  const speeds = Object.entries(entity.speeds ?? {}).filter(([, feet]) => feet > 0);
  return (
    <>
      <Markdown>{entity.description || entity.summary}</Markdown>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
        {entity.vitals.map((vital) => (
          <Number key={vital.id} label={vital.label} value={String(vital.max)} />
        ))}
        {entity.stats
          .filter((stat) => stat.value.length < 9)
          .map((stat) => (
            <Number key={stat.id} label={stat.label} value={stat.value} />
          ))}
        <Number label="Speed" value={`${entity.speedFeet} ft`} />
        {speeds.map(([mode, feet]) => (
          <Number key={mode} label={mode === 'fly' ? 'Flies' : mode === 'swim' ? 'Swims' : mode === 'climb' ? 'Climbs' : mode === 'burrow' ? 'Digs' : mode} value={`${feet} ft`} />
        ))}
      </dl>
      {entity.traits.length > 0 && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1">
          {entity.traits.map((trait) => (
            <div key={trait.id} className="flex gap-1.5">
              <dt className="text-soft">{trait.short}</dt>
              <dd className="nums font-bold">
                {trait.score !== undefined && <span className="font-normal">{trait.score} </span>}
                {signed(trait.modifier)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {entity.stats.some((stat) => stat.value.length >= 9 || stat.detail) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {entity.stats
            .filter((stat) => stat.value.length >= 9 || stat.detail)
            .map((stat) => (
              <Fragment key={stat.id}>
                <dt className="text-soft">{stat.label}</dt>
                <dd>{stat.value.length >= 9 ? stat.value : stat.detail}</dd>
              </Fragment>
            ))}
        </dl>
      )}
      {[...groups].map(([label, actions]) => (
        <section key={label}>
          <h3 className="font-display text-2xl">{label}</h3>
          <div className="mt-2 grid gap-4">
            {actions.map((action) => (
              <ActionText key={action.id} action={action} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function Number({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-control bg-raised px-3 py-2 text-center">
      <dd className="nums text-xl font-bold">{value}</dd>
      <dt className="text-sm text-soft">{label}</dt>
    </div>
  );
}

function ActionText({ action }: { action: EntityAction }) {
  return (
    <div>
      <h4 className="flex flex-wrap items-baseline gap-x-3 font-bold">
        {action.number !== undefined && <span className="nums grid size-6 place-items-center self-center rounded-control bg-accent text-sm text-accent-ink">{action.number}</span>}
        {action.name}
        {action.recharge && <span className="text-sm font-medium text-soft">{/^\d/.test(action.recharge) && !action.recharge.includes('/') ? `comes back on ${action.recharge}` : action.recharge}</span>}
        {action.cost && (
          <span className="text-sm font-medium text-soft">
            costs {action.cost.amount} {action.cost.resource}
          </span>
        )}
      </h4>
      {action.text && <Markdown className="mt-0.5">{action.text}</Markdown>}
      {(action.attack || action.damage?.length) && (
        <div className="flex flex-wrap gap-2">
          {action.attack && <Roll spec={action.attack}>Attack {action.attack.notation}</Roll>}
          {action.damage?.map((spec) => (
            <Roll key={`${spec.label}${spec.notation}`} spec={spec}>
              Damage {spec.notation}
              {spec.damageType ? ` ${spec.damageType}` : ''}
            </Roll>
          ))}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- places */

function PlaceBody({ ruleset, place }: { ruleset: Ruleset; place: Environment }) {
  const names = new Map(ruleset.entities.map((entity) => [entity.id, entity.name]));
  return (
    <>
      <p className="text-lg leading-snug font-medium">{place.summary}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
        {place.difficulty && (
          <>
            <dt className="text-soft">Difficulty</dt>
            <dd className="font-semibold">{place.difficulty}</dd>
          </>
        )}
        {place.impulses && place.impulses.length > 0 && (
          <>
            <dt className="text-soft">It wants to</dt>
            <dd>{place.impulses.join(', ')}</dd>
          </>
        )}
      </dl>
      <div className="grid gap-4">
        {place.features.map((feature) => (
          <div key={feature.name}>
            <h4 className="flex flex-wrap items-baseline gap-x-3 font-bold">
              {feature.name}
              {feature.cost && (
                <span className="text-sm font-medium text-soft">
                  costs {feature.cost.amount} {feature.cost.resource}
                </span>
              )}
            </h4>
            <Markdown className="mt-0.5">{feature.text}</Markdown>
            {feature.question && (
              <p className="mt-2 flex gap-2 text-soft italic">
                <Quote size={16} className="mt-1 shrink-0" /> {feature.question}
              </p>
            )}
          </div>
        ))}
      </div>
      {place.foes.length > 0 && (
        <section>
          <h3 className="font-display text-2xl">Who you meet here</h3>
          {place.foes.map((group, index) => (
            <Disclosure key={group.label} title={group.label} aside={`${group.ids.length}`} open={index === 0}>
              <ul className="flex flex-wrap gap-2">
                {group.ids.map((id) => (
                  <li key={id}>
                    {names.has(id) ? (
                      <Link to={`/compendium/${CREATURES}/${id}`} className="inline-flex h-9 items-center rounded-control bg-raised px-3 font-medium hover:bg-line">
                        {names.get(id)}
                      </Link>
                    ) : (
                      <span className="text-soft">{id.replace(/-/g, ' ')}</span>
                    )}
                  </li>
                ))}
              </ul>
            </Disclosure>
          ))}
        </section>
      )}
    </>
  );
}
