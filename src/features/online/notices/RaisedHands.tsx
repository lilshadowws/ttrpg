import { Hand } from 'lucide-react';
import { useLocation } from 'react-router';
import { dispatch } from '@/core/session';
import { useSession, useSlice, useViewer } from '@/core/session/hooks';
import type { Id } from '@/core/session/types';
import { Avatar, Button, cx } from '@/ui';
import { useOnline } from '../state';

/** Asking for a turn without talking over somebody. In games with a spotlight, it is how you ask for it. */

const NONE: Record<Id, number> = {};

/** Whether people sit at different devices. At one device they simply speak up. */
function useApart(): boolean {
  return useOnline((state) => state.guest?.phase.at === 'in' || state.host?.table.reach === 'everyone');
}

/** The player's button in the bar at the top of the table. */
export default function HandButton() {
  const { pathname } = useLocation();
  const apart = useApart();
  const viewer = useViewer();
  const hands = useSlice('room')?.hands ?? NONE;
  const mode = useSlice('turns')?.mode;
  if (!apart || viewer?.role !== 'player' || !pathname.startsWith('/play/')) return null;
  const up = Boolean(hands[viewer.id]);
  const label = up ? 'Lower your hand' : mode === 'spotlight' ? 'Ask for the spotlight' : 'Raise your hand';
  return (
    <button
      type="button"
      aria-pressed={up}
      aria-label={label}
      data-tip={label}
      data-tip-place="bottom"
      onClick={() => void dispatch({ type: 'room/hand', payload: { up: !up } })}
      className={cx(
        'grid size-11 shrink-0 place-items-center rounded-control transition-colors',
        up ? 'animate-pulse bg-accent text-accent-ink' : 'hover:bg-white/15',
      )}
    >
      <Hand size={21} />
    </button>
  );
}

/** For the game master: who raised a hand, the longest waiting first. */
export function RaisedHands() {
  const session = useSession();
  const viewer = useViewer();
  const apart = useApart();
  const hands = useSlice('room')?.hands ?? NONE;
  const turns = useSlice('turns');
  if (!session || !apart || viewer?.role !== 'gm') return null;
  const waiting = Object.keys(hands)
    .sort((a, b) => hands[a] - hands[b])
    .flatMap((id) => session.participants[id] ?? []);
  return waiting.map((person) => {
    // Without a fixed order, a raised hand is a wish for the spotlight, and one click grants it.
    const entry =
      turns?.running && turns.mode === 'spotlight'
        ? turns.order.find((one) => one.playerId === person.id && one.id !== turns.activeId)
        : undefined;
    return (
      <div
        key={person.id}
        role="status"
        className="paper pointer-events-auto flex animate-rise items-center gap-3 rounded-card bg-panel py-2 pr-2 pl-3 shadow-pop"
      >
        <span className="relative">
          <Avatar name={person.name} color={person.color} size={34} />
          <span className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-second text-second-ink">
            <Hand size={13} />
          </span>
        </span>
        <p className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-semibold">{person.name}</span>{' '}
          <span className="block text-sm text-soft">
            {entry ? 'asks for the spotlight' : 'raises a hand'}
          </span>
        </p>
        {entry && (
          <Button
            size="sm"
            variant="primary"
            onClick={() => void dispatch({ type: 'turns/focus', payload: { id: entry.id } })}
          >
            Give it
          </Button>
        )}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void dispatch({ type: 'room/hand', payload: { up: false, id: person.id } })}
        >
          {entry ? 'Not now' : 'Seen'}
        </Button>
      </div>
    );
  });
}
