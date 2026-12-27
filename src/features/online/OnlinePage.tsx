import { ArrowRight, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { GiEnvelope, GiRadioTower, GiRoundTable } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { openLocalSession, type SessionState } from '@/core/session';
import { useCollection } from '@/core/storage';
import { formatRoomCode } from '@/core/sync/net/roomCode';
import {
  ago,
  Avatar,
  Button,
  Card,
  confirm,
  GameTag,
  LinkButton,
  Menu,
  Page,
  PageHeader,
  Panel,
  SectionTitle,
  Spinner,
  toast,
} from '@/ui';
import { ConnectionSettings } from './ConnectionSettings';
import { invitePath } from './config';
import { hostOnline } from './index';
import { CodeEntry } from './join/CodeEntry';
import { seatedAs, visits as visitStore, type HostedTable, type Visit } from './records';

/** The start of online play: join with a code, or open one of your own tables. */
export default function OnlinePage() {
  const visits = useCollection<Visit>('online.visits');
  const seats = visits?.filter((visit) => visit.as === 'player') ?? [];
  return (
    <Page>
      <PageHeader title="Play online">
        One person runs the table in their browser, and everyone else joins from their own. Nobody needs an account.
      </PageHeader>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Card framed className="px-7 pt-7 pb-8">
          <GiEnvelope size={64} className="-rotate-8 text-accent-text" aria-hidden="true" />
          <h2 className="mt-4 font-display text-4xl">Join a table</h2>
          <p className="mt-1.5 text-soft">Your game master sends you a link or a code.</p>
          <CodeEntry className="mt-5" />
        </Card>
        <HostPanel />
      </div>

      {seats.length > 0 && (
        <section className="mt-12">
          <SectionTitle>Tables you have joined</SectionTitle>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {seats.map((seat) => (
              <li key={seat.id}>
                <SeatCard seat={seat} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-14 grid gap-x-10 gap-y-8 md:grid-cols-3">
        <Fact title="The game master’s window is the table">
          Everything is stored there, and the table closes when that window does. Players who lose the connection come
          back by themselves.
        </Fact>
        <Fact title="Secrets stay secret">
          Hidden creatures, notes and secret rolls never leave the game master’s computer. All messages are encrypted
          from browser to browser.
        </Fact>
        <Fact title="It uses free, public servers">
          They only help the browsers find each other. If one is down, the others take over, but nobody guarantees
          them. You can add one of your own below.
        </Fact>
      </section>
      <ConnectionSettings className="mt-12" />
    </Page>
  );
}

function Fact({ title, children }: { title: string; children: string }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 text-soft">{children}</p>
    </div>
  );
}

function HostPanel() {
  const sessions = useCollection<SessionState>('sessions');
  const hosted = useCollection<HostedTable>('online.tables');
  const [opening, setOpening] = useState<string | null>(null);
  const navigate = useNavigate();
  const open = async (session: SessionState) => {
    setOpening(session.id);
    try {
      const found = await openLocalSession(session.id);
      if (!found) {
        toast({ text: 'This game could not be opened.', tone: 'bad' });
        return;
      }
      const verdict = await hostOnline();
      if (verdict.ok) await navigate(`/play/${session.id}`);
    } finally {
      setOpening(null);
    }
  };
  return (
    <Panel className="p-7">
      <GiRadioTower size={64} className="text-accent-text" aria-hidden="true" />
      <h2 className="mt-4 font-display text-4xl">Host a table</h2>
      <p className="mt-1.5 text-soft">
        You are the game master. Pick a game you have set up, and you get a code for your players.
      </p>
      <div className="mt-5 grid gap-2">
        {!sessions && <Spinner />}
        {sessions?.slice(0, 5).map((session) => {
          const code = hosted?.find((table) => table.id === session.id)?.code;
          return (
            <button
              key={session.id}
              type="button"
              disabled={opening !== null}
              onClick={() => void open(session)}
              className="group flex items-center gap-4 rounded-card bg-raised px-4 py-3 text-left transition-colors hover:bg-line disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-semibold">{session.name}</span>
                <span className="flex flex-wrap items-center gap-x-3 text-sm text-soft">
                  <GameTag gameId={session.gameId} />
                  {ago(session.updatedAt)}
                  {code && <span className="nums">{formatRoomCode(code)}</span>}
                </span>
              </span>
              {opening === session.id ? (
                <Spinner label="Opening" />
              ) : (
                <span className="flex items-center gap-1.5 font-semibold text-accent-text">
                  Open it <ArrowRight size={18} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <LinkButton
        to="/play"
        icon={sessions?.length ? Plus : GiRoundTable}
        className="mt-3"
      >
        Set up a new table
      </LinkButton>
    </Panel>
  );
}

function SeatCard({ seat }: { seat: Visit }) {
  const navigate = useNavigate();
  const goIn = async () => {
    const { join } = await import('./joining');
    void join(seat);
    // Shows how it goes, and leads on to the table.
    await navigate(invitePath(seat));
  };
  const forget = async () => {
    const sure = await confirm({
      title: `Forget ${seat.name}?`,
      body: 'This device loses its seat at the table. If you join again, the game master sees you as someone new. Your characters stay in your library.',
      action: 'Forget this table',
      danger: true,
    });
    if (sure) await visitStore.remove(seat.id);
  };
  return (
    <Card className="flex h-full items-start gap-4 p-5">
      <Avatar {...seatedAs(seat)} size={44} />
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-display text-2xl">
          {seat.sessionId ? seat.name : formatRoomCode(seat.code)}
        </h3>
        <p className="mt-1 text-sm text-soft">
          As {seatedAs(seat).name}
          {seat.hostName ? `, with ${seat.hostName}` : ''}, {ago(seat.updatedAt)}
        </p>
        {seat.gameId && <GameTag gameId={seat.gameId} className="mt-2" />}
        <div className="mt-4 flex items-center gap-1">
          <Button size="sm" iconRight={ArrowRight} onClick={() => void goIn()}>
            Go to the table
          </Button>
          <Menu
            label="More"
            icon={MoreHorizontal}
            size="sm"
            items={[
              {
                label: 'Forget this table',
                icon: Trash2,
                danger: true,
                onSelect: () => void forget(),
              },
            ]}
          />
        </div>
      </div>
    </Card>
  );
}
