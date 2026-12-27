import { EyeOff, Hourglass } from 'lucide-react';
import { useState } from 'react';
import { requestRoll } from '@/core/dice';
import { useSession } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { usePref } from '@/core/storage';
import { Button, Checkbox, EmptyState, Markdown, Segmented, TextInput, type Choice } from '@/ui';
import { useTable } from './context';
import { ClockDialog } from './Counters';
import { Ideas } from './Ideas';
import { PanelTitle, Portrait } from './parts';
import { Story } from './Story';

/** The game master's side of the screen: the story, ideas, secret rolls and everyone's numbers. Players never receive any of it. */
export function GmPanel() {
  const { ruleset } = useTable();
  const [clock, setClock] = useState(false);
  const [saved, setPart] = usePref<Part>('play.gmPart', 'story');
  const parts = PARTS.filter(({ value }) => value !== 'ideas' || ruleset.tables?.length || ruleset.names?.length);
  const part = parts.some(({ value }) => value === saved) ? saved : 'story';
  return (
    <div className="grid gap-5">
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
      <Segmented full size="sm" label="Part of the screen" value={part} onChange={setPart} options={parts} />
      {part === 'story' && <Story />}
      {part === 'ideas' && <Ideas />}
      {part === 'heroes' && <AtAGlance />}
      {part === 'tips' && (
        <ul className="grid list-disc gap-3 pl-5 marker:text-faint">
          {ruleset.guide.gameMasterTips.map((tip) => (
            <li key={tip}>
              <Markdown small>{tip}</Markdown>
            </li>
          ))}
        </ul>
      )}
      {clock && <ClockDialog onClose={() => setClock(false)} />}
    </div>
  );
}

type Part = 'story' | 'ideas' | 'heroes' | 'tips';
const PARTS: readonly Choice<Part>[] = [
  { value: 'story', label: 'Story' },
  { value: 'ideas', label: 'Ideas' },
  { value: 'heroes', label: 'Heroes' },
  { value: 'tips', label: 'Tips' },
];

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

/** The numbers a game master asks for all the time, without asking. */
function AtAGlance() {
  const { ruleset, openCharacter } = useTable();
  const session = useSession()!;
  const heroes = Object.values(sliceOf(session, 'characters'));
  const [show, setShow] = useState<'stats' | 'traits'>('stats');
  if (!heroes.length) return <EmptyState title="No heroes yet">Their numbers show up here when they sit down at the table.</EmptyState>;
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xl">Their numbers</h3>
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
              : sheet.traits.map((trait) => [trait.short, trait.shown ?? (trait.modifier < 0 ? `−${-trait.modifier}` : `+${trait.modifier}`)] as const);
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
