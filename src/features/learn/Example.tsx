import { Dices, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { GiCrown, GiHood, GiVisoredHelm } from 'react-icons/gi';
import type { IconType } from 'react-icons';
import { requestSpec, type RollResult } from '@/core/dice';
import type { RollSpec, Ruleset } from '@/rules/types';
import { Button, cx } from '@/ui';

type Speaker = 'gm' | 'ana' | 'ben';
type Line = [who: Speaker, text: string];

const BEFORE: Line[] = [
  ['gm', 'Rain drums on the roof of the old chapel. The door is locked, and behind it somebody hums a song you all know from when you were children. What do you do?'],
  ['ana', 'I put my ear to the wood. Can I tell who it is?'],
  ['gm', 'You hear two voices, not one. What about you?'],
  ['ben', 'I have a bad feeling. I want to climb up to the window before anybody notices us.'],
  ['gm', 'The stones are wet and it is a long way up. That could go wrong, so roll for it.'],
];

type Ending = 'triumph' | 'good' | 'mixed' | 'bad';

const AFTER: Record<Ending, Line[]> = {
  triumph: [
    ['gm', 'You are up there before the others have finished blinking. And you see it first: the second voice is a mirror.'],
    ['ben', 'I wave at them. Everyone, very quietly: it’s a mirror.'],
  ],
  good: [
    ['gm', 'Your fingers find every crack. You look through the dusty glass: an old woman sits in front of a mirror, and only the mirror is singing.'],
    ['ana', 'I hate this. I love this. I knock.'],
  ],
  mixed: [
    ['gm', 'You make it, but a loose stone falls and breaks on the steps below. The humming stops. Through the glass, a face in a mirror turns towards you.'],
    ['ana', 'Hide! I pull my hood over us and hold my breath.'],
  ],
  bad: [
    ['gm', 'Halfway up, a stone comes loose. You land on your back in the mud, and it was loud. The humming stops. Then the lock turns, slowly, from the inside.'],
    ['ana', 'I stand in front of him and put on my friendliest smile.'],
  ],
};

const PEOPLE: Record<Speaker, { name: string; icon: IconType; color: string }> = {
  gm: { name: 'Sam, who runs the game', icon: GiCrown, color: '#7a5cd6' },
  ana: { name: 'Ana', icon: GiHood, color: '#c2456b' },
  ben: { name: 'Ben', icon: GiVisoredHelm, color: '#2b8a7e' },
};

function endingOf(result: RollResult): Ending {
  const { success, critical, tone } = result.outcome;
  if (critical || tone === 'triumph') return success === false ? 'bad' : 'triumph';
  if (success === undefined) return tone === 'good' || tone === 'hope' ? 'good' : tone === 'bad' || tone === 'disaster' ? 'bad' : 'mixed';
  if (success) return tone === 'fear' || tone === 'neutral' ? 'mixed' : 'good';
  return 'bad';
}

/** A minute of play to read along, with one real roll in the middle. Nothing explains the hobby faster. */
export function Example({ ruleset }: { ruleset: Ruleset }) {
  const [result, setResult] = useState<RollResult | null>(null);
  const [rolling, setRolling] = useState(false);
  const base = ruleset.guide.sections.find((section) => section.tryRoll)?.tryRoll;
  const spec: RollSpec | undefined = base && { ...base, label: 'Climb the wet wall' };
  const roll = async () => {
    if (!spec) return;
    setRolling(true);
    try {
      setResult(await requestSpec(spec));
    } finally {
      setRolling(false);
    }
  };
  return (
    <div className="grid gap-3">
      {BEFORE.map(([who, text]) => (
        <Said key={text} who={who} text={text} />
      ))}
      {spec && !result && (
        <div className="flex justify-center py-3">
          <Button variant="primary" size="lg" icon={Dices} disabled={rolling} onClick={() => void roll()}>
            {rolling ? 'The dice are rolling' : 'Roll for Ben'}
          </Button>
        </div>
      )}
      {result && (
        <>
          <div className="animate-rise rounded-card bg-raised px-6 py-4 text-center">
            <p className="font-display text-3xl">{result.outcome.title}</p>
            <p className="nums mt-1 text-soft">{result.breakdown}</p>
            {result.outcome.detail && <p className="mx-auto mt-2 max-w-[52ch]">{result.outcome.detail}</p>}
          </div>
          {AFTER[endingOf(result)].map(([who, text]) => (
            <Said key={text} who={who} text={text} />
          ))}
          <div className="flex justify-center pt-2">
            <Button icon={RotateCcw} variant="ghost" onClick={() => setResult(null)}>
              See how else it could have gone
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Said({ who, text }: { who: Speaker; text: string }) {
  const { name, icon: Icon, color } = PEOPLE[who];
  const right = who !== 'gm';
  return (
    <div className={cx('flex animate-rise items-end gap-3', right && 'flex-row-reverse')}>
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full text-white" style={{ background: color }}>
        <Icon size={26} />
      </span>
      <div className={cx('paper max-w-[58ch] rounded-panel bg-panel px-5 py-3 text-ink', right ? 'rounded-br-sm' : 'rounded-bl-sm')}>
        <p className="text-sm font-semibold text-soft">{name}</p>
        <p>{text}</p>
      </div>
    </div>
  );
}
