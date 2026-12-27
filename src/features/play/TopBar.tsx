import { ArrowLeft, BookText, ChevronDown, CirclePause, Menu as MenuIcon, PanelRight, Search, Undo2, UsersRound } from 'lucide-react';
import { Suspense, useState } from 'react';
import { GiCrown } from 'react-icons/gi';
import { useNavigate } from 'react-router';
import { openSearch } from '@/app/Search';
import { getBackend, useBackendKind, useSession } from '@/core/session';
import { useShellSlot } from '@/core/shell';
import { useShortcut } from '@/core/shortcuts';
import { Avatar, cx, IconButton, Menu, Popover, toast, type MenuItem } from '@/ui';
import { personOf, useTable } from './context';
import { charactersOf, seatsOf } from './lib';
import { pauseGame } from './Pause';
import { PeopleDialog } from './PeopleDialog';
import { Portrait } from './parts';
import { RecapDialog } from './RecapDialog';
import { SoundButton } from './Sound';

/** The table's name, who holds the device, and everything that is not part of play itself. */
export function TopBar({ panelOpen, onTogglePanel, passing, onPassing, extra }: { panelOpen: boolean; onTogglePanel: () => void; passing: boolean; onPassing: (on: boolean) => void; extra: MenuItem[] }) {
  const { isGm, ruleset } = useTable();
  const session = useSession()!;
  const status = useShellSlot('status');
  const kind = useBackendKind();
  const navigate = useNavigate();
  const [people, setPeople] = useState(false);
  const [recap, setRecap] = useState(false);
  const undo = () => {
    const backend = getBackend();
    toast(backend?.undo?.() ? 'Undone' : 'There is nothing to undo');
  };
  useShortcut('mod+z', 'Undo the last change', undo, { group: 'At the table', enabled: isGm && kind !== 'client' });
  useShortcut('p', 'Show or hide the side panel', onTogglePanel, { group: 'At the table' });
  return (
    <header className="relative z-20 flex h-15 shrink-0 items-center gap-2 bg-second px-3 text-second-ink">
      <IconButton icon={ArrowLeft} label="Back to your tables" onClick={() => void navigate('/play')} className="!text-second-ink hover:!bg-white/15" />
      <div className="min-w-0">
        <h1 className="truncate font-display text-2xl">{session.name}</h1>
      </div>
      <span className="ml-2 truncate text-sm opacity-80 max-lg:hidden">{ruleset.meta.name}</span>
      <div className="ml-auto flex items-center gap-1.5">
        {status.map(({ id, component: Part }) => (
          <Suspense key={id} fallback={null}>
            <Part />
          </Suspense>
        ))}
        <SeatSwitch />
        <SoundButton />
        <IconButton icon={CirclePause} label="Pause for everyone, without saying who asked" onClick={pauseGame} className="!text-second-ink hover:!bg-white/15" />
        <IconButton icon={Search} label="Search" onClick={openSearch} className="!text-second-ink hover:!bg-white/15 max-md:hidden" />
        {isGm && kind !== 'client' && <IconButton icon={Undo2} label="Undo the last change" onClick={undo} className="!text-second-ink hover:!bg-white/15" />}
        <Menu
          label="Table"
          icon={MenuIcon}
          className="!text-second-ink hover:!bg-white/15"
          items={[
            { label: 'Who is at the table', icon: UsersRound, onSelect: () => setPeople(true) },
            { label: 'The story so far', hint: 'What happened, evening by evening', icon: BookText, onSelect: () => setRecap(true) },
            ...extra,
            ...(seatsOf(session).length > 1 && kind !== 'client'
              ? ([
                  'line',
                  {
                    label: 'Pass the device along',
                    hint: passing ? 'On: the screen says who gets it when a turn ends' : 'Off: one person keeps the device',
                    checked: passing,
                    onSelect: () => onPassing(!passing),
                  },
                ] as const)
              : []),
          ]}
        />
        <IconButton icon={PanelRight} label={panelOpen ? 'Hide the side panel' : 'Show the side panel'} onClick={onTogglePanel} className={cx('!text-second-ink hover:!bg-white/15', panelOpen && '!bg-white/20')} />
      </div>
      {people && <PeopleDialog onClose={() => setPeople(false)} />}
      {recap && <RecapDialog onClose={() => setRecap(false)} />}
    </header>
  );
}

/** Who looks at the screen now. The table shows only what this person may know. */
function SeatSwitch() {
  const { viewer, passTo, ruleset } = useTable();
  const session = useSession()!;
  const kind = useBackendKind();
  const seats = seatsOf(session);
  const me = personOf(session, viewer.id);
  if (!me) return null;
  const face = (person: typeof me, size: number) => {
    const hero = person.role === 'gm' ? undefined : charactersOf(session, person.id)[0];
    if (hero) return <Portrait character={hero} size={size} />;
    if (person.role === 'gm') {
      return (
        <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: person.color, boxShadow: `0 0 0 2px ${person.color}` }}>
          <GiCrown size={size * 0.62} />
        </span>
      );
    }
    return <Avatar name={person.name} color={person.color} size={size} />;
  };
  if (kind === 'client' || seats.length < 2) {
    return (
      <span className="flex items-center gap-2.5 px-2 font-semibold">
        {face(me, 32)} <span className="max-w-36 truncate max-md:hidden">{me.name}</span>
      </span>
    );
  }
  return (
    <Popover
      align="end"
      label="Who holds the device"
      className="w-76"
      trigger={(props) => (
        <button type="button" {...props} className="flex h-11 items-center gap-2.5 rounded-control px-2 font-semibold hover:bg-white/15">
          {face(me, 32)} <span className="max-w-36 truncate max-md:hidden">{me.name}</span> <ChevronDown size={16} />
        </button>
      )}
    >
      {(close) => (
        <div>
          <p className="px-2 pb-2 text-sm text-soft">The screen shows what this person may know. Give the device to someone else:</p>
          <ul className="grid gap-0.5">
            {seats.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  disabled={person.id === viewer.id}
                  onClick={() => {
                    close();
                    passTo(person.id);
                  }}
                  className="flex w-full items-center gap-3 rounded-control px-2 py-1.5 text-left hover:bg-raised disabled:hover:bg-transparent"
                >
                  {face(person, 36)}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{person.name}</span>
                    <span className="block truncate text-sm text-soft">{person.role === 'gm' ? ruleset.meta.gameMasterTitle : (charactersOf(session, person.id)[0]?.name ?? 'No character yet')}</span>
                  </span>
                  {person.id === viewer.id && <span className="text-sm text-soft">Now</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Popover>
  );
}
