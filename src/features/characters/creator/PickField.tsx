import { Check, Info, Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PickField as Pick, RuleOption, Ruleset } from '@/rules/types';
import { Button, Chip, cx, IconButton, NumberStepper, Pips, SearchInput } from '@/ui';
import { optionOf } from '../model';
import { SourceNote, sourceOf } from '../Source';
import { facetChoices, hasFacet, keyFacts } from './facets';
import { pictureOf } from './pictures';

export interface PickProps {
  field: Pick;
  ruleset: Ruleset;
  value: string[];
  onChange: (value: string[]) => void;
  /** Shows everything about an option beside the list. */
  onLook: (collection: string, option: RuleOption, field: Pick) => void;
  /** The option that is shown beside the list now. */
  looking?: string;
}

const LONG = 9;
/** More rows than anybody reads. The search finds the others. */
const MOST = 60;

/** Choose from a list: big cards for the important questions, rows for equipment, chips for small things. */
export function PickField({ field, ruleset, value, onChange, onLook, looking }: PickProps) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [all, setAll] = useState(value.length > 0);
  const [more, setMore] = useState(false);
  const options = useMemo(() => field.options.map((id) => optionOf(ruleset, field.collection, id)).filter((one): one is RuleOption => one !== undefined), [field, ruleset]);
  const facets = useMemo(() => (options.length > LONG ? facetChoices(ruleset, field.collection, options) : []), [ruleset, field.collection, options]);

  const suggested = useMemo(() => {
    const named = (field.suggested ?? []).map((id) => options.find((one) => one.id === id)).filter((one): one is RuleOption => one !== undefined);
    return named.length ? named : options.filter((one) => one.beginner?.difficulty === 1);
  }, [field.suggested, options]);
  const good = new Set(suggested.map((one) => one.id));

  const words = query.trim().toLowerCase();
  const shown = options.filter(
    (one) =>
      (!words || `${one.name} ${one.summary} ${one.tags.join(' ')}`.toLowerCase().includes(words)) && Object.entries(filters).every(([key, wanted]) => !wanted || hasFacet(one, key, wanted)),
  );
  const long = options.length > (field.layout === 'chips' ? 24 : LONG);
  // A long list begins with a few good ones, so that nobody has to read 25 things to make a first choice.
  const short = long && !all && suggested.length > 0 && suggested.length < options.length;
  const list = short ? suggested.slice(0, 3) : more ? shown : shown.slice(0, MOST);
  const full = !field.repeat && field.max > 1 && value.length >= field.max;

  const choose = (option: RuleOption) => {
    const has = value.includes(option.id);
    onLook(field.collection, option, field);
    if (field.max === 1) onChange(has && field.min === 0 ? [] : [option.id]);
    else if (has) onChange(value.filter((id) => id !== option.id));
    else if (value.length < field.max) onChange([...value, option.id]);
  };
  const setCount = (id: string, count: number) => onChange([...value.filter((one) => one !== id), ...Array.from({ length: count }, () => id)]);

  const common = { ruleset, collection: field.collection };
  return (
    <div className="grid gap-4">
      {long && !short && (
        <div className="grid gap-3">
          <SearchInput value={query} onChange={setQuery} placeholder={`Search ${options.length} options`} />
          {facets.map((facet) => (
            <div key={facet.key} role="group" aria-label={facet.label} className="flex flex-wrap items-center gap-1.5">
              {facet.values.map(({ value: id, label, count }) => (
                <Chip key={id} selected={filters[facet.key] === id} count={count} onClick={() => setFilters({ ...filters, [facet.key]: filters[facet.key] === id ? '' : id })}>
                  {label}
                </Chip>
              ))}
            </div>
          ))}
        </div>
      )}

      {short && <p className="flex items-center gap-2 font-semibold text-accent-text">{<Star size={17} className="fill-current" />} Good first choices</p>}

      {field.layout === 'chips' && field.repeat ? (
        <ul className="flex flex-wrap gap-2.5">
          {list.map((option) => {
            const count = value.filter((id) => id === option.id).length;
            const most = Math.min(field.limits?.[option.id] ?? field.max, field.max - (value.length - count));
            return (
              <li key={option.id} className={cx('flex items-center gap-3 rounded-control py-1.5 pr-1.5 pl-4 transition-colors', count ? 'bg-second-soft' : 'bg-raised')}>
                <span className="font-semibold" data-tip={option.summary}>
                  {option.name}
                </span>
                <NumberStepper compact label={option.name} value={count} min={0} max={Math.max(count, most)} onChange={(next) => setCount(option.id, next)} />
              </li>
            );
          })}
        </ul>
      ) : field.layout === 'chips' ? (
        <ul className="flex flex-wrap gap-2">
          {list.map((option) => (
            <li key={option.id}>
              <Chip selected={value.includes(option.id)} disabled={full && !value.includes(option.id)} onClick={() => choose(option)} data-tip={option.summary} className="!h-10 !px-4 !text-base disabled:opacity-40">
                {value.includes(option.id) && <Check size={16} />}
                {option.name}
              </Chip>
            </li>
          ))}
        </ul>
      ) : field.layout === 'list' ? (
        <ul className="paper plaque grid divide-y divide-line bg-panel shadow-card">
          {list.map((option) => (
            <Row
              key={option.id}
              {...common}
              option={option}
              good={good.has(option.id)}
              looking={looking === option.id}
              selected={value.includes(option.id)}
              disabled={full && !value.includes(option.id)}
              round={field.max === 1}
              onChoose={() => choose(option)}
              onLook={() => onLook(field.collection, option, field)}
              count={field.repeat ? value.filter((id) => id === option.id).length : undefined}
              most={Math.min(field.limits?.[option.id] ?? field.max, field.max - value.filter((id) => id !== option.id).length)}
              onCount={(count) => setCount(option.id, count)}
            />
          ))}
        </ul>
      ) : (
        <ul className={cx('grid gap-3', list.some((one) => pictureOf(field.collection, one)) ? 'grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]' : 'grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]')}>
          {list.map((option) => (
            <li key={option.id} className="grid">
              <OptionCard
                {...common}
                option={option}
                good={!short && good.has(option.id)}
                looking={looking === option.id}
                selected={value.includes(option.id)}
                disabled={full && !value.includes(option.id)}
                onChoose={() => choose(option)}
                reason={short}
              />
            </li>
          ))}
        </ul>
      )}

      {!short && shown.length === 0 && (
        <p className="flex items-center gap-2 rounded-card bg-sunken px-4 py-6 text-soft">
          <Search size={18} /> Nothing fits. Try another word or take a filter away.
        </p>
      )}
      {list.length < shown.length && !short && (
        <div>
          <Button onClick={() => setMore(true)}>Show {shown.length - list.length} more</Button>
        </div>
      )}
      {short && (
        <div>
          <Button onClick={() => setAll(true)}>Show all {options.length}</Button>
        </div>
      )}
      {full && field.max > 1 && field.layout !== 'chips' && <p className="text-soft">You have {field.max}. Take one away to choose another.</p>}
    </div>
  );
}

interface Common {
  ruleset: Ruleset;
  collection: string;
  option: RuleOption;
  /** Suggested for beginners or for the class. */
  good: boolean;
  selected: boolean;
  looking: boolean;
  disabled: boolean;
  onChoose: () => void;
}

function OptionCard({ ruleset, collection, option, good, selected, looking, disabled, onChoose, reason }: Common & { reason?: boolean }) {
  const picture = pictureOf(collection, option);
  const facts = keyFacts(ruleset, collection, option, 2);
  const text = option.beginner?.playstyle ?? option.summary;
  return (
    <button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      aria-pressed={selected}
      className={cx(
        'paper plaque group relative grid content-start overflow-hidden bg-panel text-left shadow-card outline-3 outline-transparent transition-[transform,box-shadow,outline-color] duration-200 ease-out',
        'hover:-translate-y-1 hover:shadow-pop focus-visible:outline-second disabled:opacity-50',
        selected && '-translate-y-0.5 !outline-second shadow-pop',
        looking && !selected && 'outline-line-strong',
      )}
    >
      {picture && (
        <span className="block aspect-[1/0.92] overflow-hidden bg-[radial-gradient(circle_at_50%_38%,var(--ui-second-soft),var(--ui-raised)_72%)]">
          <img src={picture} alt="" loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
        </span>
      )}
      <span className="grid gap-1 p-3.5">
        <span className="font-display text-2xl leading-tight">{option.name}</span>
        {option.beginner && <Pips value={option.beginner.difficulty} max={3} size={9} label="How hard it is to play" className="mb-0.5" />}
        {facts.length > 0 && !picture && <span className="text-sm font-semibold text-accent-text">{facts.join(' · ')}</span>}
        <span className={cx('text-sm leading-snug text-soft', !reason && 'line-clamp-3')}>{text}</span>
        <SourceNote reference={sourceOf(ruleset, collection, option)} />
        {good && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-accent-text">
            <Star size={13} className="fill-current" /> Good first choice
          </span>
        )}
      </span>
      {selected && (
        <span className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-second text-second-ink shadow-card">
          <Check size={19} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

function Row({
  ruleset,
  collection,
  option,
  good,
  selected,
  looking,
  disabled,
  round,
  onChoose,
  onLook,
  count,
  most,
  onCount,
}: Common & { round: boolean; onLook: () => void; count?: number; most: number; onCount: (count: number) => void }) {
  const facts = keyFacts(ruleset, collection, option);
  const body = (
    <>
      <span className="flex flex-wrap items-baseline gap-x-2.5">
        <span className="font-semibold">{option.name}</span>
        {good && (
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent-text">
            <Star size={12} className="fill-current" /> Suits you
          </span>
        )}
      </span>
      {facts.length > 0 && <span className="block text-sm font-medium text-accent-text">{facts.join(' · ')}</span>}
      <span className="block text-sm leading-snug text-soft">{option.summary}</span>
      <SourceNote reference={sourceOf(ruleset, collection, option)} className="mt-0.5" />
    </>
  );
  return (
    <li className={cx('flex items-center gap-3 px-3.5 py-2 transition-colors', selected ? 'bg-second-soft' : looking ? 'bg-raised' : 'hover:bg-raised')}>
      {count === undefined ? (
        <button type="button" role={round ? 'radio' : 'checkbox'} aria-checked={selected} disabled={disabled} onClick={onChoose} className="flex min-w-0 flex-1 items-start gap-3 text-left disabled:opacity-45">
          <span className={cx('mt-0.5 grid size-5.5 shrink-0 place-items-center border-2 transition-colors', round ? 'rounded-full' : 'rounded-md', selected ? 'border-second bg-second text-second-ink' : 'border-line-strong')}>
            {selected && <Check size={14} strokeWidth={3.5} />}
          </span>
          <span className="min-w-0 flex-1">{body}</span>
        </button>
      ) : (
        <>
          <span className="min-w-0 flex-1">{body}</span>
          <NumberStepper compact label={option.name} value={count} min={0} max={Math.max(count, most)} onChange={onCount} />
        </>
      )}
      <IconButton icon={Info} label={`About ${option.name}`} size="sm" onClick={onLook} />
    </li>
  );
}
