import { Check, MonitorPlay, MoreHorizontal, Pause, Play, Plus, UserX, X } from 'lucide-react';
import { useState } from 'react';
import { GiMeeple, GiQueenCrown, GiRadioTower } from 'react-icons/gi';
import { dispatch, playersOf } from '@/core/session';
import {
  useBackendKind,
  useIsGm,
  useSession,
  useSlice,
  useViewer,
} from '@/core/session/hooks';
import type { Participant } from '@/core/session/types';
import type { GuestInfo } from '@/core/sync/host';
import {
  Avatar,
  Button,
  confirm,
  cx,
  Dialog,
  IconButton,
  Menu,
  Notice,
  toast,
  type MenuItem,
} from '@/ui';
import { DoorRules } from '../InviteDialog';
import { hostOnline, openSecondWindow } from '../index';
import { Connection, Dot } from '../parts';
import { useGuests, useOnline } from '../state';
import { PickCharacter } from './PickCharacter';

/** Everyone at the table, on this device and elsewhere, and for the game master the door. */
export default function PeoplePanel() {
  const session = useSession();
  const kind = useBackendKind();
  const isGm = useIsGm();
  const online = useOnline((state) => state.host?.table.reach === 'everyone');
  const guests = useGuests();
  if (!session) return null;
  const gm = Object.values(session.participants).find((person) => person.role === 'gm');
  const players = playersOf(session);
  const waiting = guests.filter((guest) => guest.stage === 'waiting');
  const screens = guests.filter((guest) => guest.stage === 'in' && guest.as === 'spectator');
  return (
    <div className="grid content-start gap-5 p-4">
      {waiting.map((guest) => (
        <AtTheDoor key={guest.key} guest={guest} />
      ))}
      <ul className="grid gap-1">
        {gm && <PersonRow person={gm} />}
        {players.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            guest={guests.find((guest) => guest.participantId === person.id)}
          />
        ))}
        {screens.map((screen) => (
          <ScreenRow key={screen.key} screen={screen} />
        ))}
      </ul>
      {players.length === 0 && (
        <p className="text-soft">Nobody else is at the table yet.</p>
      )}
      {isGm && kind !== 'client' && (
        <>
          {online ? (
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => useOnline.setState({ inviting: true })}
            >
              Invite players
            </Button>
          ) : (
            <GoOnline />
          )}
          <div className="flex flex-wrap gap-2">
            <PauseButton />
            <Button size="sm" icon={MonitorPlay} onClick={openSecondWindow}>
              Second window
            </Button>
          </div>
          {online && (
            <div className="border-t border-line pt-4">
              <DoorRules />
              <SentAway />
            </div>
          )}
        </>
      )}
      {session.phase === 'paused' && !isGm && (
        <Notice tone="info" icon={Pause}>
          The game is paused. You can look around and chat.
        </Notice>
      )}
    </div>
  );
}

function GoOnline() {
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid gap-3 rounded-card bg-raised p-4">
      <div className="flex items-start gap-3">
        <GiRadioTower size={34} className="shrink-0 text-accent-text" aria-hidden="true" />
        <p>
          <strong>Friends on other devices?</strong> Open the table online, and they join with a code. This window
          stays in charge.
        </p>
      </div>
      <Button
        variant="primary"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void hostOnline().finally(() => setBusy(false));
        }}
      >
        {busy ? 'Opening the table' : 'Open the table online'}
      </Button>
    </div>
  );
}

/** The way back for people who were removed. */
function SentAway() {
  const host = useOnline((state) => state.host);
  // The list is part of the session, so this shows again whenever it changes.
  useSession();
  const count = host?.backend.removedCount ?? 0;
  if (!host || count === 0) return null;
  return (
    <div className="mt-4 flex items-center gap-3 text-sm">
      <p className="min-w-0 flex-1 text-soft">
        {count === 1 ? 'One person was removed' : `${count} people were removed`} and can’t come back in.
      </p>
      <Button
        size="sm"
        onClick={() => {
          host.backend.forgiveAll();
          toast(count === 1 ? 'They may join again' : 'All of them may join again');
        }}
      >
        Allow it again
      </Button>
    </div>
  );
}

/** Players can look and talk during a break, and nothing moves. */
function PauseButton() {
  const phase = useSession()?.phase;
  if (phase !== 'playing' && phase !== 'paused') return null;
  const paused = phase === 'paused';
  return (
    <Button
      size="sm"
      icon={paused ? Play : Pause}
      onClick={() =>
        void dispatch({ type: 'session/phase', payload: { phase: paused ? 'playing' : 'paused' } })
      }
    >
      {paused ? 'Go on playing' : 'Pause the game'}
    </Button>
  );
}

function PersonRow({ person, guest }: { person: Participant; guest?: GuestInfo }) {
  const viewer = useViewer();
  const isGm = useIsGm();
  const kind = useBackendKind();
  const characters = useSlice('characters');
  const [picking, setPicking] = useState(false);
  const theirs = Object.values(characters ?? {}).filter((entry) => entry.ownerId === person.id);
  const away = person.via === 'remote' && !person.online;
  const names = theirs.map((entry) => entry.character.name).join(', ');

  const remove = async () => {
    const sure = await confirm({
      title: `Remove ${person.name}?`,
      body:
        person.via === 'remote'
          ? 'They are sent away and can’t come back until you allow it again. Their character stays at the table.'
          : 'Their character stays at the table, and somebody else can play it.',
      action: `Remove ${person.name}`,
      danger: true,
    });
    if (!sure) return;
    const { host } = useOnline.getState();
    if (host) host.backend.removePlayer(person.id);
    else await dispatch({ type: 'session/removeParticipant', payload: { id: person.id } });
  };
  const items: MenuItem[] = [
    { label: 'Give a character', icon: GiMeeple, onSelect: () => setPicking(true) },
    { label: `Remove ${person.name}`, icon: UserX, danger: true, onSelect: () => void remove() },
  ];
  return (
    <li className="flex items-center gap-3 py-1.5">
      <span className={cx('relative', away && 'opacity-50')}>
        <Avatar name={person.name} color={person.color} size={38} />
        {person.via === 'remote' && (
          <Dot
            tone={person.online ? 'good' : 'bad'}
            className="absolute right-0 bottom-0 !animate-none ring-2 ring-panel"
          />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 font-semibold">
          <span className="truncate">{person.name}</span>
          {person.role === 'gm' && (
            <GiQueenCrown size={18} className="shrink-0 text-accent-text" title="Game master" />
          )}
          {viewer?.id === person.id && <span className="text-sm font-normal text-faint">you</span>}
        </span>
        <span className="block truncate text-sm text-soft">
          {person.role === 'gm'
            ? 'Runs the game'
            : away
              ? `${names ? `${names}, ` : ''}away`
              : names || 'No character yet'}
        </span>
      </span>
      {guest && <Connection status={guest.status} className="shrink-0" />}
      {isGm && kind !== 'client' && person.role === 'player' && (
        <Menu label={`More about ${person.name}`} icon={MoreHorizontal} size="sm" items={items} />
      )}
      <Dialog
        open={picking}
        onClose={() => setPicking(false)}
        title={`Who does ${person.name} play?`}
        size="lg"
        tone="cloth"
      >
        <PickCharacter forId={person.id} onPick={() => setPicking(false)} />
      </Dialog>
    </li>
  );
}

function ScreenRow({ screen }: { screen: GuestInfo }) {
  return (
    <li className="flex items-center gap-3 py-1.5">
      <span className="grid size-9.5 place-items-center rounded-full bg-raised">
        <MonitorPlay size={19} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{screen.name}</span>
        <span className="block text-sm text-soft">Shows what everyone may see</span>
      </span>
      <Connection status={screen.status} />
      <IconButton
        icon={X}
        size="sm"
        label="Close this screen"
        onClick={() => useOnline.getState().host?.backend.disconnect(screen.key)}
      />
    </li>
  );
}

/** Somebody wants to come in. Also shown on top of every screen, so that nobody waits unseen. */
export function AtTheDoor({ guest, className }: { guest: GuestInfo; className?: string }) {
  const host = useOnline((state) => state.host);
  return (
    <div className={cx('paper grid gap-3 rounded-card bg-panel p-4 shadow-card', className)}>
      <div className="flex items-center gap-3">
        <Avatar name={guest.name} color={guest.color} size={38} />
        <p className="min-w-0">
          <strong className="break-words">{guest.name}</strong>{' '}
          {guest.as === 'spectator' ? 'wants to show the table on a screen' : 'wants to come in'}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="primary"
          icon={Check}
          onClick={() => host?.backend.admit(guest.key)}
        >
          Let in
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            host?.backend.decline(guest.key);
            toast(`${guest.name} was not let in`);
          }}
        >
          Turn away
        </Button>
      </div>
    </div>
  );
}
