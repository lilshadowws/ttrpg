import { useEffect, useState, type ReactNode } from 'react';
import { GiCampfire, GiDoor, GiRoundTable } from 'react-icons/gi';
import { Button, cx, GameTag } from '@/ui';
import type { OnlineState } from '../state';

/** Longer than this, and it helps to say what may be wrong. */
const PATIENCE = 9_000;

function useElapsed(since: number): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, now - since);
}

/** What happens between "Join" and sitting at the table. */
export function OnTheWay({
  guest,
  onCancel,
}: {
  guest: NonNullable<OnlineState['guest']>;
  onCancel: () => void;
}) {
  const { phase, visit } = guest;
  const elapsed = useElapsed(guest.since);
  const long = elapsed > PATIENCE;
  let title = 'Looking for the table';
  let body: ReactNode = 'This takes a moment.';
  let Icon = GiCampfire;
  if (phase.at === 'calling' && !phase.reachable && elapsed > 4_000) {
    title = 'No way through yet';
    body =
      'This device can’t reach the internet, or its network blocks the relays. The app keeps trying. A phone hotspot often helps.';
  } else if (phase.at === 'calling' && long) {
    title = 'Nobody has opened the table yet';
    body = `${visit.hostName ?? 'The game master'} needs to have it open in their browser. You can wait here, and you come in as soon as it opens.`;
  } else if (phase.at === 'entering' || phase.at === 'in') {
    title = 'Found it';
    body = 'Coming in.';
    Icon = GiRoundTable;
  } else if (phase.at === 'waiting') {
    title = 'At the door';
    body = (
      <>
        <strong className="text-ink">{phase.table.host || 'The game master'}</strong> decides who comes in to{' '}
        <strong className="text-ink">{phase.table.name}</strong>, and has been asked.
      </>
    );
    Icon = GiDoor;
  }
  return (
    <div className="grid justify-items-center gap-4 text-center" role="status">
      <span className="relative grid size-28 place-items-center rounded-full bg-accent-soft text-accent-text">
        <span
          className={cx(
            'absolute inset-5 rounded-full border-2 border-accent/70',
            phase.at !== 'in' && 'animate-ping [animation-duration:2.2s]',
          )}
        />
        <Icon size={62} />
      </span>
      <h1 className="font-display text-4xl">{title}</h1>
      {phase.at === 'waiting' && <GameTag gameId={phase.table.gameId} />}
      <p className="max-w-[42ch] text-soft">{body}</p>
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
