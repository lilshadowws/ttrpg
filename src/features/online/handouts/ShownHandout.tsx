import { EyeOff } from 'lucide-react';
import { useEffect } from 'react';
import { useSlice, useViewer } from '@/core/session/hooks';
import type { Handout } from '@/core/sync/slices/room';
import { Button, Dialog, Markdown } from '@/ui';
import { useSeatKey } from '../chat/state';
import { useGuests } from '../state';
import { HandoutPicture, HandoutView } from './HandoutView';
import { putAway } from './showing';
import { markRead, useHandoutMemory, useHandoutUi, useWhoSees } from './state';

/** What the game master holds up right now, on every screen that may show it. */
export function ShownHandout() {
  const room = useSlice('room');
  const viewer = useViewer();
  const seatKey = useSeatKey();
  const audience = useGuests().some((guest) => guest.stage === 'in');
  const showing = room?.showing ?? null;
  const handout = showing ? room?.handouts[showing.id] : undefined;
  const closed = useHandoutUi((state) => (seatKey ? state.closed[seatKey] : undefined));
  useHandoutMemory();

  const open = Boolean(handout && showing && closed !== showing.turn);
  useEffect(() => {
    if (open && handout && seatKey) markRead(seatKey, [handout]);
  }, [open, handout, seatKey]);
  if (!open || !handout || !showing || !viewer || !seatKey) return null;

  const close = () =>
    useHandoutUi.setState((state) => ({ closed: { ...state.closed, [seatKey]: showing.turn } }));
  if (viewer.role === 'spectator') return <OnTheWall handout={handout} />;
  if (viewer.role === 'gm') {
    // On a screen of their own, the players see it large. Here it would only be in the way.
    if (audience) return <HeldUp handout={handout} />;
    return (
      <Dialog open size="lg" title={handout.title} onClose={() => void putAway()}>
        <HandoutView handout={handout} />
      </Dialog>
    );
  }
  return (
    <Dialog open size="lg" title={handout.title} onClose={close}>
      <HandoutView handout={handout} />
    </Dialog>
  );
}

/** A reminder for the game master that everybody is looking at something. */
function HeldUp({ handout }: { handout: Handout }) {
  const audience = useWhoSees(handout.visibility);
  return (
    <div
      role="status"
      className="paper fixed bottom-6 left-1/2 z-30 flex max-w-[min(36rem,92vw)] -translate-x-1/2 animate-rise items-center gap-4 rounded-card bg-panel py-2 pr-2 pl-4 shadow-pop"
    >
      <p className="min-w-0">
        <strong className="block truncate font-semibold">You hold up “{handout.title}”</strong>
        <span className="block text-sm text-soft">{audience}</span>
      </p>
      <Button size="sm" variant="primary" icon={EyeOff} onClick={() => void putAway()}>
        Put it away
      </Button>
    </div>
  );
}

/** On the TV: as large as it gets, and nothing to press. */
function OnTheWall({ handout }: { handout: Handout }) {
  return (
    <div className="fixed inset-0 z-40 grid animate-fade place-items-center overflow-hidden bg-black/88 p-[3vmin]">
      {handout.image ? (
        <figure className="grid max-h-full justify-items-center gap-[2vmin]">
          <HandoutPicture
            handout={handout}
            className={handout.text ? 'max-h-[72vh] max-w-[94vw]' : 'max-h-[88vh] max-w-[94vw]'}
          />
          <figcaption className="max-w-[70ch] text-center text-white">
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
