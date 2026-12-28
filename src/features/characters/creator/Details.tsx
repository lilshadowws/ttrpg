import { Check, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { DerivedSheet, Feature, RuleOption, Ruleset } from '@/rules/types';
import { Button, cx, Disclosure, Explain, IconButton, Markdown, Pips } from '@/ui';
import { shownValue } from '../model';
import { isOpen } from '../sheet/state';
import { SourceNote, sourceOf } from '../Source';
import { keyFacts } from './facets';

const DIFFICULTY = ['', 'Easy to play', 'Takes some practice', 'For experienced players'];

/** Everything about one option, beside the list it stands in. */
export function OptionDetails({
  ruleset,
  collection,
  option,
  selected,
  onChoose,
  onClose,
}: {
  ruleset: Ruleset;
  collection: string;
  option: RuleOption;
  selected: boolean;
  /** Left out when it can't be chosen now. */
  onChoose?: () => void;
  onClose?: () => void;
}) {
  const facts = keyFacts(ruleset, collection, option, 6);
  // Many options tell their abilities in the text already.
  const features = option.features?.filter((feature) => !option.text?.includes(feature.text.slice(0, 80)));
  const repeats = option.text?.startsWith(option.summary.replace(/…$/, ''));
  return (
    <article key={option.id} className="paper plaque grid animate-rise gap-4 bg-panel p-5 shadow-pop" aria-label={option.name}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-3xl leading-tight text-balance">{option.name}</h3>
          {facts.length > 0 && <p className="mt-0.5 text-sm font-semibold text-accent-text">{facts.join(' · ')}</p>}
        </div>
        {onClose && <IconButton icon={X} label="Close" size="sm" onClick={onClose} className="-mt-1 -mr-1" />}
      </header>
      {!repeats && <p className="leading-snug font-medium">{option.summary}</p>}
      {option.beginner && (
        <div className="rounded-card bg-raised p-3.5">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <Pips value={option.beginner.difficulty} max={3} size={11} label="How hard it is to play" /> {DIFFICULTY[option.beginner.difficulty]}
          </div>
          {option.beginner.playstyle !== option.summary && <p className="mt-1">{option.beginner.playstyle}</p>}
          {option.beginner.tip && <p className="mt-1.5 text-sm text-soft">{option.beginner.tip}</p>}
        </div>
      )}
      {option.text && (
        <Markdown small className="text-[0.95rem]">
          {option.text}
        </Markdown>
      )}
      {features && features.length > 0 && <FeatureList features={features} />}
      <SourceNote full reference={sourceOf(ruleset, collection, option)} className="border-t border-line pt-3" />
      {onChoose && !selected && (
        <Button variant="primary" icon={Check} full onClick={onChoose}>
          Choose {option.name}
        </Button>
      )}
      {selected && (
        <p className="flex items-center gap-2 font-semibold text-good">
          <Check size={18} strokeWidth={3} /> Chosen
        </p>
      )}
    </article>
  );
}

export function FeatureList({ features }: { features: readonly Feature[] }) {
  return (
    <div className="grid gap-0.5">
      {features.map((feature, i) => (
        <Disclosure
          key={feature.id}
          open={i < 2 && features.length <= 4}
          title={feature.name}
          aside={feature.level !== undefined && feature.level > 1 ? `Level ${feature.level}` : feature.uses ? `${feature.uses.max}× per ${feature.uses.per}` : undefined}
        >
          <Markdown small>{feature.text}</Markdown>
        </Disclosure>
      ))}
    </div>
  );
}

/** What the answers so far add up to. Every number explains itself. */
export function SoFar({ sheet, children }: { sheet: DerivedSheet; children?: ReactNode }) {
  const pools = sheet.vitals.filter((vital) => vital.max > 0 && !isOpen(vital) && !/^death-/.test(vital.id)).slice(0, 6);
  const tight = sheet.traits.some((trait) => trait.label.length > 10);
  return (
    <aside className="paper plaque grid gap-4 bg-panel p-5 shadow-pop" aria-label="Your hero so far">
      {children}
      {sheet.traits.length > 0 && (
        <dl className="grid grid-cols-3 gap-1.5">
          {sheet.traits.map((trait) => (
            <div key={trait.id} className="rounded-control bg-raised px-1.5 py-1.5 text-center">
              <dd className="nums text-xl leading-tight font-bold">{shownValue(trait)}</dd>
              <dt className="truncate text-sm text-soft">
                <Explain term={tight ? trait.short : trait.label}>{tight ? `${trait.label}. ${trait.help}` : trait.help}</Explain>
              </dt>
            </div>
          ))}
        </dl>
      )}
      <dl className="grid gap-1.5">
        {pools.map((vital) => (
          <div key={vital.id} className="flex items-baseline justify-between gap-3 border-b border-line pb-1.5 last:border-0">
            <dt className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: vital.color }} />
              <Explain term={vital.label}>{vital.help}</Explain>
            </dt>
            <dd className="nums font-bold">{vital.max}</dd>
          </div>
        ))}
        {sheet.stats.slice(0, 5).map((stat) => (
          <div key={stat.id} className="flex items-baseline justify-between gap-3 border-b border-line pb-1.5 last:border-0">
            <dt>
              <Explain term={stat.label}>{stat.help}</Explain>
            </dt>
            <dd className={cx('font-bold', stat.value.length < 8 && 'nums')}>{stat.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
