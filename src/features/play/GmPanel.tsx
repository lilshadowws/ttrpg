import { EyeOff, Hourglass } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { requestRoll } from '@/core/dice';
import { dispatch, useSession, useSlice } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { Button, Checkbox, Disclosure, Markdown, Segmented, TextArea, TextInput } from '@/ui';
import { useTable } from './context';
import { ClockDialog } from './Counters';
import { PanelTitle, Portrait } from './parts';

/** The game master's side of the screen: notes, secret rolls and everyone's numbers. Players never receive any of it. */
export function GmPanel() {
  const { ruleset } = useTable();
  const [clock, setClock] = useState(false);
  return (
    <div className="grid gap-6">
      <PanelTitle
        action={
          <Button size="sm" icon={Hourglass} onClick={() => setClock(true)}>
            Countdown
          </Button>
        }
      >
        {ruleset.meta.gameMasterTitle}
      </PanelTitle>
      <SecretRoll />
      <Notes />
      <AtAGlance />
      {ruleset.guide.gameMasterTips.length > 0 && (
        <Disclosure title="Tips for running the game">
          <ul className="grid list-disc gap-2 pl-4 marker:text-faint">
            {ruleset.guide.gameMasterTips.map((tip) => (
              <li key={tip}>
                <Markdown small>{tip}</Markdown>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
      {clock && <ClockDialog onClose={() => setClock(false)} />}
    </div>
  );
}

function SecretRoll() {
  const { ruleset } = useTable();
  const [formula, setFormula] = useState('');
  const [open, setOpen] = useState(false);
  const dice = ruleset.meta.dice.slice(0, 8);
  const roll = (text: string) => {
    if (text.trim()) void requestRoll({ gameId: ruleset.meta.id, kind: 'formula', label: open ? 'Game master' : 'Secret roll', formula: text.trim(), visibility: open ? 'everyone' : 'gm' });
  };
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl">Roll</h3>
        <Checkbox checked={!open} onChange={(secret) => setOpen(!secret)} className="text-sm">
          <span className="flex items-center gap-1.5">
            <EyeOff size={15} /> In secret
          </span>
        </Checkbox>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {dice.map((die) => (
          <Button key={die} size="sm" onClick={() => roll(`1${die === 'fate' ? 'dF' : die}`)}>
            {die}
          </Button>
        ))}
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          roll(formula);
        }}
      >
        <TextInput aria-label="Dice formula" placeholder="2d6+3" value={formula} onChange={(event) => setFormula(event.target.value)} />
        <Button type="submit" disabled={!formula.trim()}>
          Roll
        </Button>
      </form>
    </section>
  );
}

/** Saves a moment after typing stops, so that every letter is not a change of its own. */
function Notes() {
  const saved = useSlice('gm')?.notes ?? '';
  const [text, setText] = useState(saved);
  const latest = useRef({ text, saved });
  useEffect(() => {
    latest.current = { text, saved };
  });
  useEffect(() => {
    if (text === saved) return;
    const timer = setTimeout(() => void dispatch({ type: 'gm/notes', payload: { notes: text } }), 700);
    return () => clearTimeout(timer);
  }, [text, saved]);
  useEffect(
    () => () => {
      const { text, saved } = latest.current;
      if (text !== saved) void dispatch({ type: 'gm/notes', payload: { notes: text } });
    },
    [],
  );
  return (
    <section>
      <h3 className="font-display text-xl">Notes</h3>
      <TextArea aria-label="Your notes" className="mt-2" rows={9} value={text} onChange={(event) => setText(event.target.value)} placeholder="What the players don't know yet: who lies, what waits behind the door, how it could end." />
    </section>
  );
}

/** The numbers a game master asks for all the time, without asking. */
function AtAGlance() {
  const { ruleset, openCharacter } = useTable();
  const session = useSession()!;
  const heroes = Object.values(sliceOf(session, 'characters'));
  const [show, setShow] = useState<'stats' | 'traits'>('stats');
  if (!heroes.length) return null;
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl">The heroes' numbers</h3>
        <Segmented
          size="sm"
          label="Which numbers"
          value={show}
          onChange={setShow}
          options={[
            { value: 'stats', label: 'Defence' },
            { value: 'traits', label: 'Traits' },
          ]}
        />
      </div>
      <ul className="mt-2 grid gap-2">
        {heroes.map(({ character }) => {
          const sheet = ruleset.derive(character.choices);
          const numbers =
            show === 'stats'
              ? sheet.stats.slice(0, 6).map((stat) => [stat.label, stat.value] as const)
              : sheet.traits.map((trait) => [trait.short, trait.modifier < 0 ? `−${-trait.modifier}` : `+${trait.modifier}`] as const);
          return (
            <li key={character.id}>
              <button type="button" onClick={() => openCharacter(character.id)} className="flex w-full items-center gap-3 rounded-control bg-raised p-2.5 text-left hover:bg-line">
                <Portrait character={character} size={36} />
                <dl className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-0.5 text-sm">
                  {numbers.map(([label, value]) => (
                    <div key={label} className="flex gap-1">
                      <dt className="text-soft">{label}</dt>
                      <dd className="nums font-bold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
