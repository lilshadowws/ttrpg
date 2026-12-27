import { EyeOff } from 'lucide-react';
import { useEffect } from 'react';
import { useIsGm, useSlice, useViewer } from '@/core/session/hooks';
import type { Handout } from '@/core/sync/slices/room';
import { Button, cx, Dialog, Markdown } from '@/ui';
import { useSeatKey } from '../chat/state';
import { useGuests } from '../state';
import { HandoutPicture, HandoutView } from './HandoutView';
import { putAway } from './showing';
import { markRead, useHandoutMemory, useHandoutUi, useWhoSees } from './state';

function useShowing() {
  const room = useSlice('room');
  const showing = room?.showing ?? null;
  const handout = showing ? room?.handouts[showing.id] : undefined;
  return showing && handout ? { turn: showing.turn, handout } : null;
}

/** People on other devices or on a second screen look at it there. */
const useAudience = () => useGuests().some((guest) => guest.stage === 'in');

/** What the game master holds up right now, on every screen that may show it. */
export function ShownHandout() {
  const showing = useShowing();
  const viewer = useViewer();
  const seatKey = useSeatKey();
  const audience = useAudience();
  const closed = useHandoutUi((state) => (seatKey ? state.closed[seatKey] : undefined));
  useHandoutMemory();

  const handout = showing && closed !== showing.turn ? showing.handout : null;
  useEffect(() => {
    if (handout && seatKey) markRead(seatKey, [handout]);
  }, [handout, seatKey]);
  if (!handout || !showing || !viewer || !seatKey) return null;

  if (viewer.role === 'spectator') return <OnTheWall handout={handout} />;
  // The players see it large on a screen of their own. Here it would only be in the way.
  if (viewer.role === 'gm' && audience) return null;
  const close = () => {
    if (viewer.role === 'gm') void putAway();
    else useHandoutUi.setState((state) => ({ closed: { ...state.closed, [seatKey]: showing.turn } }));
  };
  return (
    <Dialog open size="lg" title={handout.title} onClose={close}>
      <HandoutView handout={handout} />
    </Dialog>
  );
}

/** A reminder for the game master that everybody is looking at something. */
export function HeldUp() {
  const showing = useShowing();
  const isGm = useIsGm();
  const audience = useAudience();
  if (!showing || !isGm || !audience) return null;
  return <HoldingUp handout={showing.handout} />;
}

function HoldingUp({ handout }: { handout: Handout }) {
  const readers = useWhoSees(handout.visibility);
  return (
    <div
      role="status"
      className="paper pointer-events-auto flex animate-rise items-center gap-3 rounded-card bg-panel py-2.5 pr-2.5 pl-4 shadow-pop"
    >
      <p className="min-w-0 flex-1">
        <strong className="line-clamp-2 font-semibold">You hold up “{handout.title}”</strong>
        <span className="block text-sm text-soft">{readers}</span>
      </p>
      <Button size="sm" icon={EyeOff} onClick={() => void putAway()}>
        Put away
      </Button>
    </div>
  );
}

/** On the TV: as large as it gets, and nothing to press. */
function OnTheWall({ handout }: { handout: Handout }) {
  return (
    <div className="cloth weave fixed inset-0 z-40 grid animate-fade place-items-center overflow-hidden bg-sunken p-[3vmin] text-ink">
      {handout.image ? (
        <figure className="grid max-h-full justify-items-center gap-[2vmin]">
          <HandoutPicture
            handout={handout}
            className={cx('shadow-pop', handout.text ? 'max-h-[72vh] max-w-[94vw]' : 'max-h-[88vh] max-w-[94vw]')}
          />
          <figcaption className="max-w-[70ch] text-center">
            <span className="block font-display text-[clamp(1.75rem,4vmin,4rem)]">{handout.title}</span>
            {handout.text && (
              <Markdown className="mt-2 line-clamp-5 text-[clamp(1rem,2.2vmin,2rem)]">{handout.text}</Markdown>
            )}
          </figcaption>
        </figure>
      ) : (
        <article className="paper plaque max-h-full w-full max-w-[72ch] overflow-hidden bg-panel px-[6vmin] py-[5vmin] shadow-pop">
          <h1 className="font-display text-[clamp(2.5rem,6vmin,6rem)]">{handout.title}</h1>
          {handout.text && (
            <Markdown className="mt-[2vmin] text-[clamp(1.25rem,2.8vmin,2.5rem)] leading-relaxed">
              {handout.text}
            </Markdown>
          )}
        </article>
      )}
    </div>
  );
}
