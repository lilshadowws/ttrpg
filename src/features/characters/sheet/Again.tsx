import { RefreshCw } from 'lucide-react';
import { Suspense, useMemo, useState } from 'react';
import { useRuleset } from '@/core/game';
import type { Character } from '@/core/types/character';
import type { Choices, Field, PickField, RuleOption, Ruleset } from '@/rules/types';
import { Button, Dialog, Spinner } from '@/ui';
import { OptionDetails } from '../creator/Details';
import { FieldView } from '../creator/FieldView';
import { picked, tidyChoices } from '../model';

/** The questions of a hero that may be answered anew after a rest, such as prepared spells. Without `restores`: all of them. */
export function againFields(ruleset: Ruleset, choices: Choices, restores?: readonly string[]): Field[] {
  return ruleset
    .steps(choices)
    .flatMap((step) => step.fields)
    .filter((field) => field.again !== undefined && (!restores || restores.includes(field.again)) && (field.kind !== 'pick' || field.options.length > field.max));
}

export interface AgainDialogProps {
  character: Character;
  /** What the rest gives back: `restores` of the rest in `ruleset.play.rests`. Leave it out to offer everything. */
  restores?: readonly string[];
  /** Gets all choices of the hero with the new ones among them. Save them, or send them to the table. */
  onSave: (choices: Choices) => void;
  onClose: () => void;
}

/** Lets a player choose anew what a rest allows. Closes at once when there is nothing to choose. */
export function AgainDialog(props: AgainDialogProps) {
  return (
    <Suspense
      fallback={
        <Dialog open onClose={props.onClose} title="Choose anew">
          <Spinner />
        </Dialog>
      }
    >
      <Loaded {...props} />
    </Suspense>
  );
}

function Loaded({ character, restores, onSave, onClose }: AgainDialogProps) {
  const ruleset = useRuleset(character.gameId);
  const [choices, setChoices] = useState(character.choices);
  const [detail, setDetail] = useState<{ collection: string; option: RuleOption; field: PickField } | null>(null);
  const fields = useMemo(() => againFields(ruleset, choices, restores), [ruleset, choices, restores]);
  if (!fields.length) return null;
  const missing = fields.find((field) => field.kind === 'pick' && picked(choices, field.id).length < field.min);
  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title={fields.length === 1 ? fields[0]!.label : 'Choose anew'}
      description={`After a rest ${character.name} may choose different ones.`}
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep the old ones
          </Button>
          <Button
            variant="primary"
            disabled={missing !== undefined}
            onClick={() => {
              onSave(tidyChoices(ruleset, choices));
              onClose();
            }}
          >
            Use these
          </Button>
        </>
      }
    >
      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
          {fields.map((field) => (
            <FieldView
              key={field.id}
              field={field}
              ruleset={ruleset}
              choices={choices}
              onAnswer={(id, value) => setChoices((old) => ({ ...old, [id]: value }))}
              onLook={(collection, option, from) => setDetail({ collection, option, field: from })}
              looking={detail?.field.id === field.id ? detail.option.id : undefined}
            />
          ))}
        </div>
        {detail && (
          <div className="top-0 md:sticky">
            <OptionDetails ruleset={ruleset} collection={detail.collection} option={detail.option} selected={picked(choices, detail.field.id).includes(detail.option.id)} onClose={() => setDetail(null)} />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Opens the dialog from the sheet itself. */
export function AgainButton({ character, ruleset, onSave }: { character: Character; ruleset: Ruleset; onSave: (choices: Choices) => void }) {
  const [open, setOpen] = useState(false);
  const fields = useMemo(() => againFields(ruleset, character.choices), [ruleset, character.choices]);
  if (!fields.length) return null;
  return (
    <>
      <Button size="sm" icon={RefreshCw} className="justify-self-start" onClick={() => setOpen(true)}>
        {fields.length === 1 ? `Change: ${fields[0]!.label.toLowerCase()}` : 'Choose anew after a rest'}
      </Button>
      {open && <AgainDialog character={character} onSave={onSave} onClose={() => setOpen(false)} />}
    </>
  );
}
