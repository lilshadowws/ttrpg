import { ChevronDown, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import type { Choices, ChoiceValue, Field as RuleField, PickField as Pick, RuleOption, Ruleset, TextField } from '@/rules/types';
import { cx, Field, IconButton, Markdown, NumberStepper, TextArea, TextInput } from '@/ui';
import { listWords, optionOf, picked, someOf } from '../model';
import { AssignField, PointsGrid } from './NumberFields';
import { PickField, type PickProps } from './PickField';

export interface FieldViewProps {
  field: RuleField;
  ruleset: Ruleset;
  choices: Choices;
  onAnswer: (id: string, value: ChoiceValue) => void;
  onLook: (collection: string, option: RuleOption, field: Pick) => void;
  looking?: string;
  /** What is wrong with the answer, in plain words. */
  problem?: string;
  /** The only question on the screen needs no heading of its own. */
  alone?: boolean;
}

/** One question of any game, drawn after its kind. */
export function FieldView({ field, ruleset, choices, onAnswer, onLook, looking, problem, alone }: FieldViewProps) {
  const value = choices[field.id];
  if (field.kind === 'text') return <TextAnswer field={field} value={typeof value === 'string' ? value : ''} onChange={(next) => onAnswer(field.id, next)} problem={problem} />;
  if (field.kind === 'number') {
    return (
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="min-w-0">
          <p className="font-semibold">{field.label}</p>
          {field.help && <p className="max-w-[56ch] text-sm text-soft">{field.help}</p>}
        </div>
        <NumberStepper label={field.label} value={typeof value === 'number' ? value : field.start} min={field.min} max={field.max} onChange={(next) => onAnswer(field.id, next)} />
      </div>
    );
  }
  const chosen = field.kind === 'pick' ? picked(choices, field.id).length : 0;
  if (field.kind === 'pick' && field.optional && field.min === 0 && field.max > 9 && field.options.length > 9) return <Shop field={field} ruleset={ruleset} value={picked(choices, field.id)} onChange={(next) => onAnswer(field.id, next)} onLook={onLook} looking={looking} />;
  return (
    <section role="group" aria-label={field.label} className="grid gap-3">
      {(!alone || (field.kind === 'pick' && field.max > 1)) && (
        <header>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h3 className="font-display text-3xl">
              {field.label}
              {field.optional && <span className="ml-2.5 font-sans text-base font-normal text-soft">if you like</span>}
            </h3>
            {field.kind === 'pick' && field.max > 1 && (
              <span className={cx('nums font-semibold', chosen >= field.min ? 'text-good' : 'text-soft')}>
                {chosen} of {field.min === field.max ? field.max : `up to ${field.max}`}
              </span>
            )}
          </div>
          {field.help && <Markdown className="max-w-[64ch] text-soft">{field.help}</Markdown>}
        </header>
      )}
      {alone && !(field.kind === 'pick' && field.max > 1) && field.help && <Markdown className="max-w-[64ch] text-soft">{field.help}</Markdown>}
      {field.kind === 'pick' && <PickField field={field} ruleset={ruleset} value={picked(choices, field.id)} onChange={(next) => onAnswer(field.id, next)} onLook={onLook} looking={looking} />}
      {field.kind === 'assign' && <AssignField field={field} gameId={ruleset.meta.id} value={value as Record<string, number> | undefined} onChange={(next) => onAnswer(field.id, next)} />}
      {field.kind === 'points' && <PointsGrid slots={field.slots} rule={field.rule} value={(value as Record<string, number> | undefined) ?? {}} onChange={(next) => onAnswer(field.id, next)} />}
    </section>
  );
}

/** A long list of things one may add but nobody has to: folded up until somebody wants to look. */
function Shop({ field, ruleset, value, ...rest }: PickProps) {
  const [open, setOpen] = useState(false);
  const names = value.map((id) => optionOf(ruleset, field.collection, id)?.name).filter(Boolean);
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-3 rounded-card bg-panel px-4 py-3 text-left hover:bg-raised">
        <ChevronDown size={20} className={cx('shrink-0 text-soft transition-transform', !open && '-rotate-90')} />
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{field.label}</span>
          <span className="block text-sm text-soft">{names.length ? listWords(names as string[]) : field.help}</span>
        </span>
        <span className="nums text-sm text-soft">{names.length ? `${names.length} chosen` : `${field.options.length} to look at`}</span>
      </button>
      {open && <PickField field={field} ruleset={ruleset} value={value} {...rest} />}
    </section>
  );
}

/** A question to answer in one's own words, with a few ideas to click. */
function TextAnswer({ field, value, onChange, problem }: { field: TextField; value: string; onChange: (value: string) => void; problem?: string }) {
  const [round, setRound] = useState(1);
  const all = field.suggestions ?? [];
  const ideas = all.length > 4 ? someOf(all, 4, round) : all;
  const use = (idea: string) => {
    const own = value.trim() && !all.includes(value.trim());
    onChange(own && field.multiline ? `${value.trimEnd()}\n${idea}` : idea);
  };
  return (
    <div className="grid gap-2">
      <Field
        label={
          <>
            {field.label}
            {field.optional && <span className="ml-2 font-normal text-soft">if you like</span>}
          </>
        }
        hint={field.help}
        error={problem}
      >
        {field.multiline ? (
          <TextArea rows={3} value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} />
        ) : (
          <TextInput value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} maxLength={160} />
        )}
      </Field>
      {ideas.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              aria-pressed={value === idea}
              onClick={() => use(idea)}
              className={cx('rounded-control px-3 py-1.5 text-left text-sm leading-snug transition-colors', value === idea ? 'bg-accent text-accent-ink' : 'bg-raised text-soft hover:bg-line hover:text-ink')}
            >
              {idea}
            </button>
          ))}
          {all.length > 4 && <IconButton icon={RefreshCw} size="sm" label="Other ideas" onClick={() => setRound(round + 1)} />}
        </div>
      )}
    </div>
  );
}
