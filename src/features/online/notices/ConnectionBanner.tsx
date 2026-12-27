import { Unplug, WifiOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/ui';
import type { IconType } from '@/ui';
import { useGuests, useOnline, useRelayCount, type OnlineState } from '../state';

/** Says at the top of the screen when the others can't be reached, and what happens next. */

/** True once `on` has been true for this long. Short hiccups are nobody's business. */
function useLasting(on: boolean, ms: number): boolean {
  const [lasting, setLasting] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setLasting(true), ms);
    return () => {
      clearTimeout(timer);
      setLasting(false);
    };
  }, [on, ms]);
  return on && lasting;
}

function Banner({ icon: Icon, action, children }: { icon: IconType; action?: ReactNode; children: ReactNode }) {
  return (
    <div
      role="status"
      className="paper fixed top-2.5 left-1/2 z-40 flex w-max max-w-[min(44rem,94vw)] -translate-x-1/2 animate-rise items-center gap-3 rounded-card bg-panel py-2 pr-2 pl-4 shadow-pop"
    >
      <Icon size={20} className="shrink-0 text-bad" />
      <p className="min-w-0 py-1 pr-2 text-[0.95rem]">{children}</p>
      {action}
    </div>
  );
}

export function ConnectionBanner() {
  const guest = useOnline((state) => state.guest);
  const hosting = useOnline((state) => state.host?.table.reach === 'everyone');
  if (guest?.phase.at === 'lost') return <Lost guest={guest} />;
  if (hosting) return <Unreachable />;
  return null;
}

function Lost({ guest }: { guest: NonNullable<OnlineState['guest']> }) {
  const navigate = useNavigate();
  const { phase, visit } = guest;
  const shown = useLasting(true, 1_200);
  if (!shown || phase.at !== 'lost') return null;
  const host = visit.hostName ?? 'The game master';
  return (
    <Banner
      icon={phase.reason === 'host' ? Unplug : WifiOff}
      action={
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            void import('../joining').then(({ leave }) => {
              leave();
              void navigate('/online');
            });
          }}
        >
          Leave
        </Button>
      }
    >
      {!phase.reachable ? (
        <>
          <strong>This device is offline.</strong> The app keeps trying, and what you do now arrives later.
        </>
      ) : phase.reason === 'host' ? (
        <>
          <strong>{host} closed the table or reloads the page.</strong> You come back in by yourself when it opens
          again.
        </>
      ) : (
        <>
          <strong>Connection lost.</strong> Looking for the way back. What you do now arrives later.
        </>
      )}
    </Banner>
  );
}

function Unreachable() {
  const relays = useRelayCount();
  const guests = useGuests();
  const shown = useLasting(relays === 0, 10_000);
  if (!shown) return null;
  const connected = guests.some((guest) => guest.stage === 'in' && !guest.status.quiet);
  return (
    <Banner icon={WifiOff}>
      {connected ? (
        <>
          <strong>Nobody new can find the table right now.</strong> Everyone who is here stays connected.
        </>
      ) : (
        <>
          <strong>Players can’t reach the table right now.</strong> The app keeps trying. You can play on here.
        </>
      )}
    </Banner>
  );
}
