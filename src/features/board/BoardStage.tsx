import { Crosshair, X } from 'lucide-react';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRuleset } from '@/core/game';
import { allowed, dispatch, useSession } from '@/core/session';
import { useShortcut } from '@/core/shortcuts';
import { TableContext } from '@/features/play/context';
import type { Ruleset } from '@/rules/types';
import { Button, IconButton } from '@/ui';
import { BoardCanvas } from './BoardCanvas';
import { Chosen } from './editor/Chosen';
import type { BoardView } from './engine/view';
import { ActorBar } from './play/ActorBar';
import { BoardMenu } from './play/BoardMenu';
import { listenForRolls } from './play/combat';
import { direct, director as onStage, type Director } from './play/director';
import { HarmCard } from './play/HarmCard';
import { useBoard } from './play/now';
import { CreaturePage, PinCard } from './play/Pages';
import { Float } from './play/parts';
import { outdatedHeroes } from './play/party';
import { ToolRail } from './play/ToolRail';
import { resetBoardUi, setBoardUi, useBoardUi } from './play/ui';
import { ViewControls } from './play/ViewControls';

export interface BoardStageProps {
  /** Opens a hero's sheet. Without it the table screen around the board is asked. */
  onOpenCharacter?: (id: string) => void;
}

/** The board of a running session with everything that is done on it. Fills its parent, which has to be positioned. */
export default function BoardStage({ onOpenCharacter }: BoardStageProps) {
  const session = useSession();
  if (!session) return null;
  return <Stage key={session.id} gameId={session.gameId} onOpenCharacter={onOpenCharacter} />;
}

function Stage({ gameId, onOpenCharacter }: { gameId: string } & BoardStageProps) {
  const ruleset = useRuleset(gameId);
  const table = useContext(TableContext);
  const open = onOpenCharacter ?? table?.openCharacter;
  const [view, setView] = useState<BoardView | null>(null);
  const director = useRef<Director | null>(null);
  const cinema = useBoardUi((ui) => ui.cinema);
  const at = useBoard();
  const watching = at?.viewer.role === 'spectator';

  useEffect(() => {
    if (director.current) director.current.openCharacter = open ?? null;
  }, [open, view]);
  useEffect(() => listenForRolls(ruleset), [ruleset]);
  useEffect(() => () => resetBoardUi({ cinema: false }), []);
  useKeepHeroes(ruleset);

  const canvas = useMemo(
    () => (
      <BoardCanvas
        label="The board"
        onReady={(ready, controls) => {
          const made = direct(ready, controls, ruleset);
          director.current = made;
          setView(ready);
          return () => {
            made.dispose();
            if (director.current === made) director.current = null;
            setView(null);
          };
        }}
      />
    ),
    [ruleset],
  );

  return (
    <div className="absolute inset-0 overflow-hidden">
      {canvas}
      {view && !watching && !cinema && (
        <>
          <ToolRail ruleset={ruleset} />
          <ViewControls view={view} />
          <Hint />
          <PinCard />
          <Building ruleset={ruleset} />
        </>
      )}
      {/* These also work from the side panel, on a device that can't draw the board. */}
      {at && !watching && !cinema && (
        <>
          <ActorBar ruleset={ruleset} />
          <HarmCard ruleset={ruleset} />
          <CreaturePage ruleset={ruleset} />
        </>
      )}
      {view && watching && <Watching view={view} />}
      {!watching && <BoardMenu ruleset={ruleset} />}
      {cinema && <Curtain />}
    </div>
  );
}

/** What the game master chose while the drawing tools are out. */
function Building({ ruleset }: { ruleset: Ruleset }) {
  const at = useBoard();
  const building = useBoardUi((ui) => ui.tool === 'build');
  if (!building || !at?.isGm) return null;
  return (
    <div className="pointer-events-none absolute top-24 right-16 bottom-24 z-20 flex items-start">
      <Chosen ruleset={ruleset} onTurn={(back) => onStage()?.drafter.turn(back)} />
    </div>
  );
}

/** Tells what a click will do while something waits for one. */
function Hint() {
  const at = useBoard();
  const aim = useBoardUi((ui) => ui.aim);
  const placing = useBoardUi((ui) => (ui.tool === 'place' ? ui.placing : null));
  if (!at || (!aim && !placing)) return null;
  const from = aim ? at.scene.tokens[aim.from] : undefined;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-24 z-10 flex justify-center px-20">
      <Float role="status" className="flex animate-rise items-center gap-3 py-2 pr-2 pl-4">
        <Crosshair size={20} className="shrink-0 text-accent-text" />
        <p>
          {aim ? (
            aim.rolled ? (
              <>
                <b className="nums">{aim.rolled.total}</b> with {aim.name}. Click who it is aimed at.
              </>
            ) : (
              <>
                Click who {from?.name ?? 'they'} {from ? 'aims' : 'aim'} <b>{aim.name}</b> at.
              </>
            )
          ) : (
            'Click where it stands. Each click puts down one more.'
          )}
        </p>
        <IconButton icon={X} label="Never mind" size="sm" onClick={() => setBoardUi({ aim: null, placing: null, ...(placing ? { tool: 'move' as const } : {}) })} />
      </Float>
    </div>
  );
}

/** Way out of the picture-only view. It fades until the pointer moves. */
function Curtain() {
  const [seen, setSeen] = useState(true);
  useShortcut('c', 'Back to the controls', () => setBoardUi({ cinema: false }), { group: 'Board' });
  useEffect(() => {
    let timer = setTimeout(() => setSeen(false), 2500);
    const wake = () => {
      setSeen(true);
      clearTimeout(timer);
      timer = setTimeout(() => setSeen(false), 1800);
    };
    window.addEventListener('pointermove', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
    };
  }, []);
  return (
    <Button size="sm" className="absolute right-4 bottom-20 z-10 transition-opacity duration-500 focus-visible:opacity-100" style={{ opacity: seen ? 1 : 0 }} onClick={() => setBoardUi({ cinema: false })}>
      Back to the controls
    </Button>
  );
}

/** The second screen: no controls, and the camera finds the action by itself. */
function Watching({ view }: { view: BoardView }) {
  const at = useBoard();
  const sceneId = at?.scene.id;
  useEffect(() => {
    if (sceneId) view.rig.fit();
  }, [view, sceneId]);
  return null;
}

/** A hero who gained a level or a new shield keeps those numbers on the board as well. */
function useKeepHeroes(ruleset: Ruleset) {
  const at = useBoard();
  const characters = at?.session.slices.characters;
  const scene = at?.scene;
  const isGm = at?.isGm === true;
  useEffect(() => {
    if (!at || !isGm || !scene) return;
    for (const { id, stats } of outdatedHeroes(at.session, scene, ruleset)) {
      const action = { type: 'encounter/patchToken', payload: { id, patch: { stats } } } as const;
      if (allowed(action).ok) void dispatch(action);
    }
    // Only when a sheet or the cast changes, not with every step on the board.
  }, [characters, scene?.id, Object.keys(scene?.tokens ?? {}).length, isGm, ruleset]); // eslint-disable-line react-hooks/exhaustive-deps
}
