import { ArrowRight } from 'lucide-react';
import { GiCrown } from 'react-icons/gi';
import { useSession } from '@/core/session';
import { Avatar, Button } from '@/ui';
import { personOf } from './context';
import { charactersOf } from './lib';
import { Portrait } from './parts';

/** Covers the table while the device goes from one person to the next, so that nobody sees what is not theirs. */
export function HandOver({ to, onReady, onCancel }: { to: string; onReady: () => void; onCancel: () => void }) {
  const session = useSession();
  const person = session && personOf(session, to);
  if (!person) return null;
  const character = charactersOf(session, person.id)[0];
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="hand-over" className="cloth weave absolute inset-0 z-40 grid animate-fade place-items-center bg-table p-8 text-center">
      <div className="grid justify-items-center">
        {character ? (
          <Portrait character={character} size={156} />
        ) : person.role === 'gm' ? (
          <span className="grid size-39 place-items-center rounded-full text-white" style={{ background: person.color }}>
            <GiCrown size={80} />
          </span>
        ) : (
          <Avatar name={person.name} color={person.color} size={156} />
        )}
        <h2 id="hand-over" className="mt-8 font-display text-6xl">
          Pass the device to {person.name}
        </h2>
        <p className="mt-3 max-w-[44ch] text-lg text-soft">
          {person.role === 'gm' ? 'The next screen shows secrets of the game master.' : character ? `${character.name} is up next.` : 'Everyone else, look away for a moment.'}
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Button size="lg" onClick={onCancel}>
            Not now
          </Button>
          <Button size="lg" variant="primary" iconRight={ArrowRight} autoFocus onClick={onReady}>
            I am {person.name}
          </Button>
        </div>
      </div>
    </div>
  );
}
