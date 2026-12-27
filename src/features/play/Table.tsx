import { BookOpenText, Crown, MapPlus, ScrollText, UsersRound, UserRound, type LucideIcon } from 'lucide-react';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useActiveGameId, useRuleset } from '@/core/game';
import { loadDice, prepareDice } from '@/core/dice';
import { setViewer, useBackendKind, useSession, useSessionValue, useSlice, useViewer } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { useShellSlot } from '@/core/shell';
import { usePref } from '@/core/storage';
import { TableScene, type TableFigure } from '@/features/home/TableScene';
import { moodForGame } from '@/three';
import { Button, cx, ErrorBoundary, Spinner, toast } from '@/ui';
import { TableContext, useTable, type TableUi } from './context';
import { CountersBar } from './Counters';
import { applyEffects } from './effects';
import { GmPanel } from './GmPanel';
import { HandOver } from './HandOver';
import { charactersOf, gmId } from './lib';
import { LogPanel } from './LogPanel';
import { PartyPanel } from './PartyPanel';
import { QuickSheet } from './QuickSheet';
import { RulesPanel } from './RulesPanel';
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
  const [tab, setTab] = useState(isGm ? 'party' : 'sheet');
  const [chosen, setChosen] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = usePref('play.panel', true);
  const [passing, setPassing] = usePref('play.passDevice', true);
  const [next, setNext] = useState<string | null>(null);

  // The room around the table takes the colours of its game.
  useEffect(() => setGame(gameId), [gameId, setGame]);
  useEffect(() => void prepareDice(gameId), [gameId]);

  // Whoever rolls also applies what the roll changes: Hope for them, Fear for the game master.
  useEffect(() => {
    let stop = () => {};
    let live = true;
    void loadDice().then((dice) => {
      if (!live) return;
      stop = dice.onSettled((result) => {
        void applyEffects(ruleset, result).then((notes) => {
          if (notes.length) toast({ text: notes.join('. '), tone: 'info' });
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
      setTab('sheet');
      setPanelOpen(true);
    },
    [setPanelOpen],
  );
  const ui = useMemo<TableUi>(
    () => ({ ruleset, viewer, isGm, tab, setTab, characterId: exists ? chosen : own, openCharacter, passTo: setNext }),
    [ruleset, viewer, isGm, tab, exists, chosen, own, openCharacter],
  );

  return (
    <TableContext value={ui}>
      <div className="relative flex h-full flex-col">
        {!watching && <TopBar panelOpen={panelOpen} onTogglePanel={() => setPanelOpen(!panelOpen)} passing={passing} onPassing={setPassing} extra={[]} />}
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
              setTab(person?.role === 'gm' ? 'party' : 'sheet');
              setNext(null);
            }}
          />
        )}
      </div>
    </TableContext>
  );
}

/** The board, or the bare table with the party on it while there is no board. */
function Middle() {
  return <BareTable />;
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
            <Button variant="primary" size="lg" className="mt-5" icon={MapPlus} disabled>
              Put a board on the table
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

const PANELS: { id: string; label: string; icon: LucideIcon; component: ComponentType; gmOnly?: boolean }[] = [
  { id: 'party', label: 'Party', icon: UsersRound, component: PartyPanel },
  { id: 'sheet', label: 'Sheet', icon: UserRound, component: SheetPanel },
  { id: 'log', label: 'Log', icon: ScrollText, component: LogPanel },
  { id: 'rules', label: 'Rules', icon: BookOpenText, component: RulesPanel },
  { id: 'gm', label: 'Secret', icon: Crown, component: GmPanel, gmOnly: true },
];

function SheetPanel() {
  const { characterId, setTab, isGm } = useTable();
  const characters = useSlice('characters');
  const character = characterId ? characters?.[characterId]?.character : undefined;
  if (!character) {
    return (
      <div className="grid justify-items-center gap-4 py-14 text-center">
        <p className="max-w-[30ch] text-soft">{isGm ? 'Choose a hero from the party to see their sheet.' : 'You have no character at this table yet.'}</p>
        <Button onClick={() => setTab('party')}>{isGm ? 'Show the party' : 'Choose a character'}</Button>
      </div>
    );
  }
  return <QuickSheet key={character.id} character={character} />;
}

function SidePanel() {
  const { tab, setTab, isGm } = useTable();
  const slots = useShellSlot('session');
  const panels = [
    ...PANELS.filter((panel) => isGm || !panel.gmOnly),
    ...slots.map((slot) => ({ id: slot.id, label: slot.label ?? slot.id, icon: slot.icon ?? ScrollText, component: slot.component })),
  ];
  const open = panels.find((panel) => panel.id === tab) ?? panels[0]!;
  const Content = open.component;
  return (
    <aside className="cloth z-10 flex w-100 shrink-0 flex-col bg-panel shadow-pop max-md:h-[55%] max-md:w-full">
      <div role="tablist" aria-label="Side panel" className="flex shrink-0 gap-1 border-b border-line p-1.5">
        {panels.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={id === open.id}
            onClick={() => setTab(id)}
            className={cx(
              'grid min-w-0 flex-1 justify-items-center gap-0.5 rounded-control px-1 py-1.5 text-sm font-semibold transition-colors',
              id === open.id ? 'paper bg-panel text-ink' : 'text-soft hover:bg-raised hover:text-ink',
            )}
          >
            <Icon size={19} />
            <span className="max-w-full truncate">{label}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-4">
        <ErrorBoundary resetOn={[open.id]}>
          <Suspense fallback={<Spinner />}>
            <Content />
          </Suspense>
        </ErrorBoundary>
      </div>
    </aside>
  );
}
