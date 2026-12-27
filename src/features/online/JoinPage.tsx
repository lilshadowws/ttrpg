import { ArrowRight, ExternalLink, MonitorPlay } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { GiEnvelope } from 'react-icons/gi';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useCollection } from '@/core/storage';
import { PERSON_COLORS } from '@/core/sync/colors';
import { formatRoomCode, normalizeRoomCode } from '@/core/sync/net/roomCode';
import { randomInt } from '@/core/random';
import {
  Avatar,
  Button,
  ColorField,
  Field,
  GameTag,
  LinkButton,
  Notice,
  Page,
  Spinner,
  TextInput,
} from '@/ui';
import { isClaimed } from './claims';
import { invitePath, type Invite } from './config';
import { CodeEntry } from './join/CodeEntry';
import { OnTheWay } from './join/OnTheWay';
import { join, leave, visitClaim } from './joining';
import { createVisit } from './newRecords';
import { rememberedPerson, type Visit } from './records';
import { useOnline } from './state';
import { farewellWords } from './words';

/** Where an invite link leads: who are you, and in you go. */
export default function JoinPage() {
  const { code: text = '' } = useParams();
  const [query] = useSearchParams();
  const code = normalizeRoomCode(text);
  if (!code) {
    return (
      <Sheet>
        <h1 className="font-display text-5xl">This code is not complete</h1>
        <p className="mt-2 text-soft">
          A code has eight letters and digits, such as K7QM-2XTR. Look at the invite again.
        </p>
        <CodeEntry className="mt-6" initial={text} />
      </Sheet>
    );
  }
  const invite: Invite = {
    code,
    host: query.get('k') ?? undefined,
    relay: query.get('r') ?? undefined,
  };
  return <Invitation key={code} invite={invite} />;
}

function Sheet({ children }: { children: ReactNode }) {
  return (
    <Page className="grid min-h-full content-center">
      <div className="paper plaque plaque-frame relative mx-auto w-full max-w-3xl bg-panel px-7 py-9 shadow-pop sm:px-12 sm:py-12">
        {children}
      </div>
    </Page>
  );
}

function Invitation({ invite }: { invite: Invite }) {
  const { code } = invite;
  const navigate = useNavigate();
  const host = useOnline((state) => state.host);
  const guest = useOnline((state) => state.guest);
  const farewell = useOnline((state) => state.farewell);
  const visits = useCollection<Visit>('online.visits');
  const [someoneElse, setSomeoneElse] = useState(false);

  const mine = guest?.visit.code === code && guest.visit.as === 'player' ? guest : null;
  const inside = mine?.phase.at === 'in' ? mine.visit.sessionId : undefined;
  useEffect(() => {
    if (inside) void navigate(`/play/${inside}`, { replace: true });
  }, [inside, navigate]);

  if (mine) {
    return (
      <Sheet>
        <OnTheWay guest={mine} onCancel={leave} />
      </Sheet>
    );
  }
  if (host?.table.code === code) {
    return (
      <Sheet>
        <h1 className="font-display text-5xl">This is your own table</h1>
        <p className="mt-2 text-soft">
          Send this link to your players. To see what they see, open it in another window.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <LinkButton to={`/play/${host.table.id}`} variant="primary">
            Back to the table
          </LinkButton>
          <Button icon={ExternalLink} onClick={() => window.open(location.href, '_blank')}>
            Open another window
          </Button>
        </div>
      </Sheet>
    );
  }
  if (!visits) {
    return (
      <Sheet>
        <Spinner />
      </Sheet>
    );
  }
  const seats = visits.filter((visit) => visit.code === code && visit.as === 'player');
  const news = farewell && farewell.why !== 'moved' && farewell.visit.code === code ? farewell : null;
  return (
    <Sheet>
      {news ? (
        <Notice tone="warn" className="mb-7">
          <strong>{farewellWords(news).title}.</strong> {farewellWords(news).body}
        </Notice>
      ) : null}
      <div className="flex items-start justify-between gap-6">
        <div>
          <h1 className="font-display text-5xl">
            {seats.some((seat) => seat.sessionId) ? 'Welcome back' : 'You are invited'}
          </h1>
          <p className="mt-2 text-soft">
            Table <span className="nums font-semibold text-ink">{formatRoomCode(code)}</span>
            {seats[0]?.hostName ? `, run by ${seats[0].hostName}` : ''}
          </p>
        </div>
        <GiEnvelope size={76} className="-rotate-8 text-accent-text max-sm:hidden" aria-hidden="true" />
      </div>
      {host?.table.reach === 'everyone' && (
        <Notice tone="warn" className="mt-6">
          You run {host.table.name} in this window. Joining here closes that table for your players, so better open
          this page in another window.
        </Notice>
      )}
      {seats.length > 0 && !someoneElse ? (
        <Seats seats={seats} onSomeoneElse={() => setSomeoneElse(true)} />
      ) : (
        <WhoAreYou invite={invite} />
      )}
    </Sheet>
  );
}

/** This device was here before. One click, and they are back in their seat. */
function Seats({ seats, onSomeoneElse }: { seats: readonly Visit[]; onSomeoneElse: () => void }) {
  const [elsewhere, setElsewhere] = useState<readonly string[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(
      seats.map(async (seat) => ((await isClaimed(visitClaim(seat))) ? seat.id : null)),
    ).then((found) => {
      if (live) setElsewhere(found.filter((id) => id !== null));
    });
    return () => {
      live = false;
    };
  }, [seats]);
  return (
    <div className="mt-7 grid gap-3">
      {seats.map((seat, index) => (
        <button
          key={seat.id}
          type="button"
          autoFocus={index === 0}
          onClick={() => void join(seat)}
          className="flex items-center gap-4 rounded-card bg-raised p-4 text-left transition-colors hover:bg-accent-soft"
        >
          <Avatar name={seat.person.name} color={seat.person.color} size={52} />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold">
              {elsewhere.includes(seat.id) ? 'Move here' : 'Go in'} as {seat.person.name}
            </span>
            <span className="block text-sm text-soft">
              {elsewhere.includes(seat.id)
                ? 'You are at this table in another window right now.'
                : seat.sessionId
                  ? seat.name
                  : 'You asked to join before.'}
            </span>
            {seat.gameId && <GameTag gameId={seat.gameId} className="mt-1.5" />}
          </span>
          <ArrowRight className="shrink-0 text-accent-text" />
        </button>
      ))}
      <Button variant="ghost" className="justify-self-start" onClick={onSomeoneElse}>
        Join as someone else
      </Button>
    </div>
  );
}

function WhoAreYou({ invite }: { invite: Invite }) {
  const [person, setPerson] = useState(() => {
    const known = rememberedPerson();
    return { ...known, color: known.color || PERSON_COLORS[randomInt(PERSON_COLORS.length)] };
  });
  const [missing, setMissing] = useState(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = person.name.trim();
    if (!name) {
      setMissing(true);
      return;
    }
    void join(createVisit({ ...invite, as: 'player', person: { ...person, name } }));
  };
  return (
    <form onSubmit={submit} className="mt-7 grid gap-5">
      <Field
        label="Your name"
        hint="The name your friends know you by. Your character comes next."
        error={missing && !person.name.trim() ? 'Type your name first.' : undefined}
      >
        <TextInput
          autoFocus
          autoComplete="nickname"
          maxLength={40}
          value={person.name}
          onChange={(event) => setPerson({ ...person, name: event.target.value })}
        />
      </Field>
      <div className="grid gap-1.5">
        <span className="font-semibold">Your colour</span>
        <ColorField
          label="Your colour"
          swatches={PERSON_COLORS}
          value={person.color}
          onChange={(color) => setPerson({ ...person, color })}
        />
        <p className="text-sm text-soft">If somebody at the table has it already, you get another one.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" variant="primary" size="lg" iconRight={ArrowRight}>
          Join the table
        </Button>
        <LinkButton to={invitePath(invite, 'watch')} variant="ghost" icon={MonitorPlay}>
          Only show the table here
        </LinkButton>
      </div>
    </form>
  );
}
