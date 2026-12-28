import { ArrowLeft, Copy, Download, MapPinned, MoreHorizontal, Printer, Redo2, Swords, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GiTreasureMap } from 'react-icons/gi';
import { useNavigate, useParams } from 'react-router';
import { exportRecords } from '@/core/files';
import { useRuleset } from '@/core/game';
import { useShortcut } from '@/core/shortcuts';
import { useDoc } from '@/core/storage';
import { Button, EmptyState, IconButton, LinkButton, Menu, Spinner, toast } from '@/ui';
import { BoardCanvas } from './BoardCanvas';
import { Chosen } from './editor/Chosen';
import { draft, openDraft, redo, undo, useDraft } from './editor/draft';
import { Drafter } from './editor/drafter';
import { boards, keepBoard, ownCopy, type SavedBoard } from './editor/keep';
import { PaperDialog } from './editor/Paper';
import { PlaceDialog } from './editor/PlaceDialog';
import { Tools } from './editor/Tools';
import type { BoardView } from './engine/view';
import { readable } from './library/shelf';
import type { Board } from './model/types';
import { Float } from './play/parts';
import { ViewControls } from './play/ViewControls';

/** Where a game master draws a board. */
export default function BoardEditorPage() {
  const { id = '' } = useParams();
  const saved = useDoc<SavedBoard>('boards', id);
  // The saved record changes with every stroke; the editor only needs it to begin with.
  const [first, setFirst] = useState<SavedBoard | null>(null);
  if (saved && first?.id !== saved.id) setFirst(saved);
  if (saved === undefined)
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  const board = first?.id === id ? first : null;
  const drawing = board && readable(board);
  if (!drawing)
    return (
      <div className="grid h-full place-items-center">
        <EmptyState
          icon={GiTreasureMap}
          title={board ? 'This board can’t be opened' : 'This board is not here'}
          action={
            <LinkButton to="/boards" variant="primary">
              All boards
            </LinkButton>
          }
        >
          {board ? 'It is damaged, or was made with a newer version of the app.' : 'It may have been deleted, or it lies on another device.'}
        </EmptyState>
      </div>
    );
  return <Editor key={id} first={drawing} />;
}

/** How long the pen rests before the board is saved. */
const REST = 700;

/** Saves while somebody draws, and once more with a fresh picture when they leave. */
function useKeeping(first: Board) {
  useEffect(() => {
    openDraft(first);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let kept: Board | null = first;
    const save = () => {
      const { board } = draft();
      if (!board || board === kept || board.id !== first.id) return;
      kept = board;
      void boards()
        .get(board.id)
        .then((before) => boards().put({ ...board, ...(before?.thumbnail ? { thumbnail: before.thumbnail } : {}) }))
        .catch(() => toast({ text: 'The board could not be saved. The storage of this browser may be full.', tone: 'bad' }));
    };
    const stop = useDraft.subscribe((now, before) => {
      if (now.board === before.board) return;
      clearTimeout(timer);
      timer = setTimeout(save, REST);
    });
    const hide = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', hide);
    return () => {
      stop();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', hide);
      const { board } = draft();
      if (board && board !== first && board.id === first.id) void keepBoard(board);
    };
    // Only for another board.
  }, [first.id]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Editor({ first }: { first: Board }) {
  const ruleset = useRuleset(first.gameId);
  const navigate = useNavigate();
  const drafter = useRef<Drafter | null>(null);
  const [view, setView] = useState<BoardView | null>(null);
  const [place, setPlace] = useState(false);
  const [paper, setPaper] = useState(false);
  useKeeping(first);
  const name = useDraft((now) => now.board?.name ?? first.name);
  const canUndo = useDraft((now) => now.past.length > 0);
  const canRedo = useDraft((now) => now.future.length > 0);
  useShortcut('mod+z', 'Undo', undo, { group: 'Drawing' });
  useShortcut('mod+shift+z', 'Redo', redo, { group: 'Drawing' });
  useShortcut('mod+y', 'Redo', redo, { group: 'Drawing' });

  const canvas = useMemo(
    () => (
      <BoardCanvas
        label="The board you draw"
        onReady={(ready, controls) => {
          const made = new Drafter(ready, ruleset);
          controls.handlers = made.handlers;
          drafter.current = made;
          setView(ready);
          return () => {
            made.dispose();
            drafter.current = null;
            setView(null);
          };
        }}
      />
    ),
    [ruleset],
  );
  const turn = (back?: boolean) => drafter.current?.turn(back);

  const keepNow = async () => {
    const { board } = draft();
    if (board) await keepBoard(board);
    return board;
  };
  const copy = async () => {
    const board = await keepNow();
    if (!board) return;
    const made = ownCopy(board, { name: `${board.name}, copy` });
    await keepBoard(made);
    void navigate(`/boards/${made.id}`);
    toast(`You are on the copy now.`);
  };

  return (
    <div className="relative h-full overflow-hidden">
      {canvas}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-start justify-between gap-3">
        <Float className="flex min-w-0 items-center gap-1 p-1.5">
          <LinkButton to="/boards" variant="ghost" size="sm" icon={ArrowLeft} aria-label="All boards" data-tip="All boards" />
          <button type="button" onClick={() => setPlace(true)} data-tip="Name, size, light and weather" className="min-w-0 truncate rounded-control px-2 py-1 font-display text-2xl hover:bg-raised">
            {name}
          </button>
          <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
          <IconButton icon={Undo2} size="sm" label="Undo (Ctrl Z)" disabled={!canUndo} onClick={undo} />
          <IconButton icon={Redo2} size="sm" label="Redo (Ctrl Y)" disabled={!canRedo} onClick={redo} />
        </Float>
        <Float className="flex items-center gap-1 p-1.5">
          <Button size="sm" variant="ghost" icon={MapPinned} onClick={() => setPlace(true)}>
            Size and place
          </Button>
          <Menu
            label="More"
            icon={MoreHorizontal}
            size="sm"
            items={[
              { label: 'Print or save as a picture', icon: Printer, onSelect: () => setPaper(true) },
              { label: 'Make a copy', icon: Copy, onSelect: () => void copy() },
              { label: 'Save as a file', hint: 'To share it or bring it to another device', icon: Download, onSelect: () => void keepNow().then((board) => board && exportRecords([{ kind: 'boards', id: board.id }], board.name)) },
            ]}
          />
          <Button size="sm" variant="primary" icon={Swords} onClick={() => void keepNow().then(() => navigate(`/play?board=${first.id}`))}>
            Add heroes and play
          </Button>
        </Float>
      </div>
      <div className="pointer-events-none absolute top-20 bottom-3 left-3 z-10 flex items-start gap-2">
        <Tools ruleset={ruleset} onTurn={turn} onFinish={() => drafter.current?.finish()} />
      </div>
      <div className="pointer-events-none absolute top-20 right-16 bottom-3 z-10 flex items-start">
        <Chosen ruleset={ruleset} onTurn={turn} />
      </div>
      {view && <ViewControls view={view} />}
      {place && <PlaceDialog onClose={() => setPlace(false)} />}
      {paper && draft().board && <PaperDialog board={draft().board!} onClose={() => setPaper(false)} />}
    </div>
  );
}
