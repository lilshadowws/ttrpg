import { useActiveGame } from '@/core/game';
import { useSession, useViewer } from '@/core/session';
import { useCollection } from '@/core/storage';
import { Spinner } from '@/ui';
import { Workshop } from './ui/workshop/Workshop';

/** `/dice/workshop`: makes dice and trays. `?part=tray` opens the trays, `&id=` one design. */
export default function DiceWorkshopPage() {
  const active = useActiveGame();
  const session = useSession();
  const viewer = useViewer();
  const own = [useCollection('dice.collections'), useCollection('dice.trays')];
  if (own.includes(undefined)) {
    return (
      <div className="grid h-full place-items-center">
        <Spinner label="Opening the workshop" />
      </div>
    );
  }
  const gameId = session?.gameId ?? active?.id ?? null;
  return <Workshop key={gameId} gameId={gameId} seat={session && viewer && viewer.role !== 'spectator' ? viewer.id : null} />;
}
