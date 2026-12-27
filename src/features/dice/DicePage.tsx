import { GiRollingDices } from 'react-icons/gi';
import { useActiveGame } from '@/core/game';
import { useSession } from '@/core/session';
import { EmptyState, LinkButton } from '@/ui';
import { DiceRoom } from './ui/DiceRoom';

/** `/dice`: the big tray. At an open table it throws the dice of that table's game. */
export default function DicePage() {
  const active = useActiveGame();
  const session = useSession();
  const id = session?.gameId ?? active?.id;
  if (!id) {
    return (
      <div className="grid h-full place-items-center p-8">
        <EmptyState
          icon={GiRollingDices}
          title="Which game do you want to roll for?"
          action={
            <LinkButton to="/" variant="primary">
              Choose a game
            </LinkButton>
          }
        >
          Every game reads its dice in its own way. Pick one, and the tray knows its rolls.
        </EmptyState>
      </div>
    );
  }
  return <DiceRoom key={id} gameId={id} />;
}
