import { BedDouble, BookOpenText, Crown, Map as MapIcon, MapPlus, MonitorUp, NotebookPen, ScrollText, UserPlus, UsersRound, UserRound } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useActiveGameId, useRuleset } from '@/core/game';
import { loadDice, prepareDice } from '@/core/dice';
import { setViewer, useBackendKind, useSession, useSessionValue, useSlice, useViewer } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { onSessionTab, openSessionTab, useSessionTab, useShellSlot, type ShellPart } from '@/core/shell';
import { usePref } from '@/core/storage';
import type { Character } from '@/core/types/character';
import { BoardStage, EncounterPanel, openBoardPicker, useHasBoard } from '@/features/board';
import { TableScene, type TableFigure } from '@/features/home/TableScene';
import { hostOnline, openSecondWindow, PickCharacter } from '@/features/online';
import { moodForGame } from '@/three';
import { Button, cx, ErrorBoundary, Menu, Spinner, toast, type MenuItem } from '@/ui';
import { TableContext, useTable, type TableUi } from './context';
import { CountersBar } from './Counters';
import { applyEffects } from './effects';
import { GmPanel } from './GmPanel';
import { HandOver } from './HandOver';
import { JournalPanel, useNewPages } from './JournalPanel';
import { NOTES_TAB } from './journal';
import { charactersOf, gmId, mayEdit } from './lib';
import { LogPanel } from './LogPanel';
import { PartyPanel } from './PartyPanel';
import { Pause } from './Pause';
import type { Rest } from './rest';
import { RestDialog } from './RestDialog';
import { RulesPanel } from './RulesPanel';
import { useAmbience } from './Sound';
import { TopBar } from './TopBar';
import { TurnStrip } from './TurnStrip';

/** An open table: the board in the middle, everything else around it. */
export function Table() {
  const gameId = useSessionValue((session) => session.gameId)!;
  const ruleset = useRuleset(gameId);
  const viewer = useViewer()!;
  const session = useSession()!;
  const kind = useBackendKind();
  const isGm = viewer.role === 'gm';
  const watching = viewer.role === 'spectator';
  const [, setGame] = useActiveGameId();
  const tab = useSessionTab() ?? (isGm ? 'party' : 'sheet');
  const [chosen, setChosen] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = usePref('play.panel', true);
  const [passing, setPassing] = usePref('play.passDevice', true);
  const [next, setNext] = useState<string | null>(null);

  // The room around the table takes the colours of its game.
  useEffect(() => setGame(gameId), [gameId, setGame]);
  useEffect(() => void prepareDice(gameId), [gameId]);
  useAmbience();

  // Whoever rolls also applies what the roll changes: Hope for them, Fear for the game master.
  useEffect(() => {
    let stop = () => {};
    let live = true;
    void loadDice().then((dice) => {
      if (!live) return;
      stop = dice.onSettled((result) => {
        void applyEffects(ruleset, result).then((notes) => {
          // The card under the dice says it already, when the game has words for it.
          if (notes.length && !result.outcome.detail) toast({ text: notes.join('. '), tone: 'info' });
        });
      });
    });
    return () => {
      live = false;
      stop();
    };
  }, [ruleset]);

  // At one device: when the turn goes to somebody else, ask for the device to go there too.
  const activeId = sliceOf(session, 'turns').running ? sliceOf(session, 'turns').activeId : null;
  const lastActive = useRef(activeId);
  useEffect(() => {
    if (lastActive.current === activeId) return;
    lastActive.current = activeId;
    if (!passing || kind === 'client' || !activeId) return;
    const entry = sliceOf(session, 'turns').order.find((one) => one.id === activeId);
    const person = entry ? (entry.playerId ?? gmId(session)) : undefined;
    if (person && person !== viewer.id && session.participants[person]?.via === 'seat') setNext(person);
  }, [activeId, passing, kind, session, viewer.id]);

  const own = charactersOf(session, viewer.id)[0]?.id ?? null;
  const exists = chosen && sliceOf(session, 'characters')[chosen];
  const openCharacter = useCallback(
    (id: string) => {
      setChosen(id);
      openSessionTab('sheet');
    },
    [],
  );
  // A message, a raised hand or a hero can ask for its tab from anywhere, also while the panel is closed.
  useEffect(() => onSessionTab((id) => id && setPanelOpen(true)), [setPanelOpen]);
  const ui = useMemo<TableUi>(
    () => ({ ruleset, viewer, isGm, tab, setTab: openSessionTab, characterId: exists ? chosen : own, openCharacter, passTo: setNext }),
    [ruleset, viewer, isGm, tab, exists, chosen, own, openCharacter],
  );

  const extra: MenuItem[] = [
    ...(isGm && kind !== 'client' ? [{ label: 'Invite people online', hint: 'They join with a link or a code', icon: UserPlus, onSelect: () => void hostOnline() }] : []),
    { label: 'Second screen', hint: 'Shows the table without secrets, for a TV', icon: MonitorUp, onSelect: openSecondWindow },
  ];

  return (
    <TableContext value={ui}>
      <div className="relative flex h-full flex-col">
        {!watching && <TopBar panelOpen={panelOpen} onTogglePanel={() => setPanelOpen(!panelOpen)} passing={passing} onPassing={setPassing} extra={extra} />}
        <div className="relative flex min-h-0 flex-1 max-md:flex-col">
          <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-sunken">
            <Middle />
            <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-start gap-3">
              <div className="flex min-w-0 flex-1 justify-center">
                <TurnStrip />
              </div>
              <CountersBar />
            </div>
          </div>
          {panelOpen && !watching && <SidePanel />}
        </div>
        {next && (
          <HandOver
            to={next}
            onCancel={() => setNext(null)}
            onReady={() => {
              const verdict = setViewer(next);
              if (!verdict.ok) toast({ text: verdict.reason, tone: 'bad' });
              const person = session.participants[next];
              setChosen(null);
              openSessionTab(person?.role === 'gm' ? 'party' : 'sheet');
              setNext(null);
            }}
          />
        )}
        <Pause />
      </div>
    </TableContext>
  );
}

/** The board, or the bare table with the party on it while there is no board. */
function Middle() {
  if (!useHasBoard()) return <BareTable />;
  return (
    <Suspense fallback={<Spinner label="Setting up the board" className="absolute inset-0 m-auto h-fit w-fit" />}>
      <BoardStage />
    </Suspense>
  );
}

function BareTable() {
  const { ruleset, isGm } = useTable();
  const characters = useSlice('characters');
  const figures = useMemo<TableFigure[]>(() => Object.values(characters ?? {}).map(({ character }) => ({ spec: character.appearance, color: character.color })), [characters]);
  const key = Object.values(characters ?? {})
    .map(({ character }) => `${character.id}:${character.color}:${JSON.stringify(character.appearance).length}`)
    .join();
  return (
    <>
      <TableScene key={key} game={ruleset.meta} figures={figures} mood={moodForGame(ruleset.meta.id)} className="!absolute inset-0" />
      <div className="absolute inset-x-0 bottom-0 flex justify-center bg-linear-to-t from-sunken to-transparent p-8 pt-24">
        <div className="max-w-lg text-center">
          <h2 className="font-display text-4xl">The table is ready</h2>
          <p className="mt-2 text-soft">
            {isGm ? 'Put a board on it, or play without one and let everyone imagine the place.' : 'The game master has not put a board on it yet.'}
          </p>
          {isGm && (
            <Button variant="primary" size="lg" className="mt-5" icon={MapPlus} onClick={() => openBoardPicker()}>
              Put a board on the table
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

const PARTY: ShellPart = { id: 'party', label: 'Party', icon: UsersRound, component: PartyPanel };
const SHEET: ShellPart = { id: 'sheet', label: 'Sheet', icon: UserRound, component: SheetPanel };
const LOG: ShellPart = { id: 'log', label: 'Log', icon: ScrollText, component: LogPanel };
const NOTES: ShellPart = { id: NOTES_TAB, label: 'Notes', icon: NotebookPen, component: JournalPanel, useCount: useNewPages };
const RULES: ShellPart = { id: 'rules', label: 'Rules', icon: BookOpenText, component: RulesPanel };
const BOARD: ShellPart = { id: 'board', label: 'Board', icon: MapIcon, component: EncounterPanel };
const SECRET: ShellPart = { id: 'gm', label: 'Secret', icon: Crown, component: GmPanel };

function SheetPanel() {
  const { characterId, setTab, isGm, viewer } = useTable();
  const characters = useSlice('characters');
  const kind = useBackendKind();
  const character = characterId ? characters?.[characterId]?.character : undefined;
  if (!character && kind === 'client' && viewer.role === 'player') return <PickCharacter />;
  if (!character) {
    return (
      <div className="grid justify-items-center gap-4 py-14 text-center">
        <p className="max-w-[30ch] text-soft">{isGm ? 'Choose a hero from the party to see their sheet.' : 'You have no character at this table yet.'}</p>
        <Button onClick={() => setTab('party')}>{isGm ? 'Show the party' : 'Choose a character'}</Button>
      </div>
    );
  }
  return <Sheet key={character.id} character={character} />;
}

const SessionSheet = lazy(() => import('@/features/characters').then((part) => ({ default: part.SessionSheet })));

function Sheet({ character }: { character: Character }) {
  const { ruleset, viewer } = useTable();
  const session = useSession()!;
  const [resting, setResting] = useState<Rest | null>(null);
  const editable = mayEdit(session, viewer, character.id);
  const { rests } = ruleset.play;
  return (
    <>
      <SessionSheet
        characterId={character.id}
        editable={editable}
        actions={editable && rests.length > 0 && <Menu label="Rest" icon={BedDouble} size="sm" items={rests.map((rest) => ({ label: rest.label, hint: 'Only this hero', onSelect: () => setResting(rest) }))} />}
      />
      {resting && <RestDialog rest={resting} only={character.id} onClose={() => setResting(null)} />}
    </>
  );
}

function SidePanel() {
  const { tab, setTab, isGm } = useTable();
  const slots = useShellSlot('session');
  // Online there is a chat, and it holds the log too.
  const chat = slots.some((slot) => slot.id === 'chat');
  const own = [PARTY, SHEET, ...(chat ? [] : [LOG]), NOTES, RULES, ...(isGm ? [BOARD, SECRET] : [])];
  const panels = [...own, ...slots];
  const open = panels.find((panel) => panel.id === tab) ?? panels[0]!;
  const Content = open.component;
  const mine = own.includes(open);
  return (
    <aside className="cloth z-10 flex w-100 shrink-0 flex-col bg-panel shadow-pop max-md:h-[55%] max-md:w-full">
      <div role="tablist" aria-label="Side panel" className={cx('shrink-0 gap-0.5 border-b border-line p-1.5', panels.length > 8 ? 'grid grid-cols-5' : 'flex')}>
        {panels.map((panel) => (
          <PanelTab key={panel.id} panel={panel} open={panel.id === open.id} onOpen={() => setTab(panel.id)} />
        ))}
      </div>
      <div role="tabpanel" aria-label={open.label} className={cx('min-h-0 flex-1', mine && 'overflow-y-auto p-4')}>
        <ErrorBoundary resetOn={[open.id]}>
          <Suspense fallback={<Spinner />}>
            <Content />
          </Suspense>
        </ErrorBoundary>
      </div>
    </aside>
  );
}

const none = () => 0;

function PanelTab({ panel, open, onOpen }: { panel: ShellPart; open: boolean; onOpen: () => void }) {
  const Icon = panel.icon ?? ScrollText;
  // The hook belongs to the part and never changes while the tab exists, because the tab is keyed by its id.
  const useCount = panel.useCount ?? none;
  const count = useCount();
  return (
    <button
      type="button"
      role="tab"
      aria-selected={open}
      onClick={onOpen}
      className={cx(
        'relative grid min-w-0 flex-auto justify-items-center gap-0.5 rounded-control px-1 py-1.5 text-sm font-semibold transition-colors',
        open ? 'paper bg-panel text-ink' : 'text-soft hover:bg-raised hover:text-ink',
      )}
    >
      <Icon size={19} />
      <span className="max-w-full truncate">{panel.label}</span>
      {count > 0 && !open && (
        <span className="nums absolute top-0.5 right-1/2 grid h-5 min-w-5 translate-x-5 place-items-center rounded-full bg-accent px-1 text-sm leading-none font-bold text-accent-ink">
          {count > 9 ? '9+' : count}
          <span className="sr-only"> new</span>
        </span>
      )}
    </button>
  );
}
