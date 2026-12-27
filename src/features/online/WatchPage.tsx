import { useEffect, type ReactNode } from 'react';
import { GiRoundTable } from 'react-icons/gi';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { normalizeRoomCode } from '@/core/sync/net/roomCode';
import { Button, Spinner } from '@/ui';
import type { Invite } from './config';
import { CodeEntry } from './join/CodeEntry';
import { OnTheWay } from './join/OnTheWay';
import { join, leave } from './joining';
import { createVisit } from './newRecords';
import { LargeType } from './notices/BigScreen';
import { visits, windowVisit, type Visit } from './records';
import { useOnline } from './state';
import { farewellWords } from './words';

/**
 * The table on a second screen or a TV: only what everyone may see. The game master's second window opens here,
 * and so does a TV or tablet where somebody typed the code.
 */
export default function WatchPage() {
  const { code: text } = useParams();
  const [query] = useSearchParams();
  const code = text ? normalizeRoomCode(text) : null;
  if (!code) return <Waiting asked={Boolean(text)} />;
  const invite: Invite = {
    code,
    host: query.get('k') ?? undefined,
    relay: query.get('r') ?? undefined,
  };
  return <Screen key={code} invite={invite} here={query.get('here') === '1'} />;
}

function Stage({ children }: { children: ReactNode }) {
  return (
    <div className="grid h-full place-items-center p-8">
      <LargeType />
      <div className="w-full max-w-xl">{children}</div>
    </div>
  );
}

/** The window opens before the table has a code, because browsers only open windows right at the click. */
function Waiting({ asked }: { asked: boolean }) {
  const opened = window.opener !== null && !asked;
  return (
    <Stage>
      {opened ? (
        <div className="text-center">
          <Spinner label="Getting the table ready" />
        </div>
      ) : (
        <div className="grid justify-items-center gap-3 text-center">
          <GiRoundTable size={84} className="text-accent-text" />
          <h1 className="font-display text-5xl">Show a table here</h1>
          <p className="max-w-[44ch] text-soft">
            This screen shows the board and the dice to everyone in the room, and none of the game master’s secrets.
          </p>
          <CodeEntry kind="watch" className="mt-4 w-full" />
        </div>
      )}
    </Stage>
  );
}

let starting: Promise<unknown> | null = null;

async function start(invite: Invite, here: boolean): Promise<void> {
  const known = windowVisit();
  const old: Visit | undefined = known ? await visits.get(known) : undefined;
  const visit =
    old?.code === invite.code && old.as === 'spectator'
      ? old
      : createVisit({
          ...invite,
          as: 'spectator',
          person: { name: 'Shared screen', color: '#8a8f98' },
          ...(here && { here }),
        });
  void join(visit);
}

function Screen({ invite, here }: { invite: Invite; here: boolean }) {
  const { code, host, relay } = invite;
  const navigate = useNavigate();
  const guest = useOnline((state) => state.guest);
  const farewell = useOnline((state) => state.farewell);
  const mine = guest?.visit.code === code && guest.visit.as === 'spectator' ? guest : null;
  const inside = mine?.phase.at === 'in' ? mine.visit.sessionId : undefined;

  useEffect(() => {
    const now = useOnline.getState();
    if (now.guest?.visit.code === code && now.guest.visit.as === 'spectator') return;
    if (now.farewell) return;
    starting ??= start({ code, host, relay }, here).finally(() => (starting = null));
  }, [code, host, relay, here]);
  useEffect(() => {
    if (inside) void navigate(`/play/${inside}`, { replace: true });
  }, [inside, navigate]);

  if (!mine && farewell) {
    const { title, body } = farewellWords(farewell);
    return (
      <Stage>
        <div className="grid justify-items-center gap-4 text-center">
          <h1 className="font-display text-5xl">{title}</h1>
          <p className="max-w-[44ch] text-soft">{body}</p>
          <Button
            variant="primary"
            onClick={() => {
              useOnline.setState({ farewell: null });
              void start(invite, here);
            }}
          >
            Try again
          </Button>
        </div>
      </Stage>
    );
  }
  return (
    <Stage>
      {mine ? (
        <OnTheWay
          guest={mine}
          onCancel={() => {
            leave();
            void navigate('/online');
          }}
        />
      ) : (
        <div className="text-center">
          <Spinner label="Getting the table ready" />
        </div>
      )}
    </Stage>
  );
}
