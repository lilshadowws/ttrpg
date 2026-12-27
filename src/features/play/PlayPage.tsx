import { Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { IconType } from 'react-icons';
import { GiPassport, GiRollingDices, GiRoundTable, GiWorld } from 'react-icons/gi';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useActiveGame } from '@/core/game';
import { newId } from '@/core/ids';
import { getBackend, setBackend, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { collection, useCollection } from '@/core/storage';

import { ago, Avatar, Button, confirm, Dialog, EmptyState, Field, GameTag, LinkButton, Menu, Page, PageHeader, SectionTitle, Spinner, Switch, TextInput, toast } from '@/ui';
import { peopleOf } from './lib';
import { NewTable } from './NewTable';
import { Portrait } from './parts';

/** The saved tables, and the way to a new one. */
export default function PlayPage() {
  const game = useActiveGame();
  // Other screens lead here with something to play: ?board=<own board> or ?adventure=<id>.
  const [params, setParams] = useSearchParams();
  const board = params.get('board') ?? undefined;
  const adventure = params.get('adventure') ?? undefined;
  const [creating, setCreating] = useState(Boolean(board ?? adventure));
  const [everything, setEverything] = useState(false);
  const all = useCollection<SessionState>('sessions');
  if (!all) return <Spinner className="p-10" />;
  const mine = game && !everything ? all.filter((session) => session.gameId === game.id) : all;
  const others = game ? all.length - all.filter((session) => session.gameId === game.id).length : 0;

  return (
    <Page>
      <PageHeader
        title="Play"
        actions={
          <>
            <LinkButton to="/online" icon={GiWorld}>
              Join with a code
            </LinkButton>
            {game && (
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                Set up a table
              </Button>
            )}
          </>
        }
      >
        A table is one group playing one game. It remembers the board, the heroes, whose turn it is and every roll.
      </PageHeader>

      {others > 0 && (
        <div className="mt-6 w-fit">
          <Switch checked={everything} onChange={setEverything} label="Show tables of other games too" />
        </div>
      )}

      {mine.length > 0 ? (
        <ul className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {mine.map((session) => (
            <li key={session.id}>
              <TableCard session={session} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          className="mt-8"
          icon={GiRoundTable}
          title="No table yet"
          action={
            game ? (
              <Button variant="primary" size="lg" icon={Plus} onClick={() => setCreating(true)}>
                Set up a table
              </Button>
            ) : (
              <LinkButton to="/" variant="primary" size="lg">
                Choose a game first
              </LinkButton>
            )
          }
        >
          Say who is playing, put a board on the table and start. It is saved while you play, so you can stop at any time.
        </EmptyState>
      )}

      <section className="mt-14">
        <SectionTitle>Three ways to play</SectionTitle>
        <ul className="mt-4 grid gap-5 md:grid-cols-3">
          <Way icon={GiPassport} title="Around one screen">
            Everyone plays on this device. When a turn ends, the screen says who gets it next and hides what the others may not see.
          </Way>
          <Way icon={GiWorld} title="Each on their own device">
            Open your table, choose Invite, and send the code. Friends join in their browser, without an account.
          </Way>
          <Way icon={GiRollingDices} title="At a real table">
            Keep paper and minis, and use the app for sheets, rules and dice. You can also type in what your own dice show.
          </Way>
        </ul>
      </section>

      {game && <NewTable game={game} open={creating} board={board} adventure={adventure} onClose={() => (setCreating(false), setParams({}, { replace: true }))} />}
    </Page>
  );
}

function Way({ icon: Icon, title, children }: { icon: IconType; title: string; children: string }) {
  return (
    <li className="rounded-panel bg-panel p-6">
      <Icon size={40} className="text-accent-text" />
      <h3 className="mt-4 font-display text-2xl">{title}</h3>
      <p className="mt-2 text-soft">{children}</p>
    </li>
  );
}

function TableCard({ session }: { session: SessionState }) {
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  const store = collection<SessionState>('sessions');
  const people = peopleOf(session);
  const characters = Object.values(sliceOf(session, 'characters')).map((entry) => entry.character);
  const encounter = sliceOf(session, 'encounter');
  const scene = encounter.activeId ? encounter.scenes[encounter.activeId] : undefined;

  const copy = async () => {
    const at = Date.now();
    await store.put({ ...session, id: newId(), name: `${session.name}, copy`, createdAt: at, updatedAt: at });
    toast({ text: 'Copied', tone: 'good' });
  };
  const remove = async () => {
    const sure = await confirm({
      title: `Delete ${session.name}?`,
      body: 'The board, the log and the notes of this table are removed from this device. Characters in your library stay.',
      action: 'Delete table',
      danger: true,
    });
    if (!sure) return;
    if (getBackend()?.getState().id === session.id) setBackend(null);
    await store.remove(session.id);
    toast({ text: `${session.name} is deleted`, action: { label: 'Undo', run: () => void store.put(session) } });
  };

  return (
    <article className="paper plaque relative flex h-full flex-col bg-panel p-6 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-pop">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 font-display text-3xl">
          <Link to={`/play/${session.id}`} className="after:absolute after:inset-0">
            {session.name}
          </Link>
        </h2>
        <Menu
          label={`More for ${session.name}`}
          icon={MoreHorizontal}
          className="relative z-1 -mt-1 -mr-2"
          items={[
            { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
            { label: 'Make a copy', icon: Copy, onSelect: () => void copy() },
            'line',
            { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void remove() },
          ]}
        />
      </div>
      <p className="mt-1 text-sm text-soft">
        {scene ? `On the table: ${scene.name}` : 'No board on the table'}
        <br />
        Last played {ago(session.updatedAt)}
      </p>
      <div className="mt-5 flex min-h-11 flex-wrap items-center gap-2.5">
        {characters.length
          ? characters.slice(0, 6).map((character) => <Portrait key={character.id} character={character} size={42} />)
          : people.slice(0, 6).map((person) => <Avatar key={person.id} name={person.name} color={person.color} size={42} />)}
      </div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <GameTag gameId={session.gameId} />
        <Button size="sm" variant="primary" className="relative z-1" onClick={() => void navigate(`/play/${session.id}`)}>
          Sit down
        </Button>
      </div>
      {renaming && <Rename session={session} onClose={() => setRenaming(false)} />}
    </article>
  );
}

function Rename({ session, onClose }: { session: SessionState; onClose: () => void }) {
  const [name, setName] = useState(session.name);
  const save = async () => {
    if (name.trim()) await collection<SessionState>('sessions').put({ ...session, name: name.trim() });
    onClose();
  };
  return (
    <Dialog
      open
      size="sm"
      onClose={onClose}
      title="Rename the table"
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void save()}>
            Save name
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label="Name">
          <TextInput value={name} onChange={(event) => setName(event.target.value)} maxLength={60} />
        </Field>
      </form>
    </Dialog>
  );
}

