import { Copy, Download, FileUp, ImageUp, Plus, Printer, Swords, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { GamePicker } from '@/app/GamePicker';
import { exportRecords, OPENABLE, openFile, pickFile } from '@/core/files';
import { useActiveGame } from '@/core/game';
import { Button, confirm, IconButton, Page, PageHeader, toast } from '@/ui';
import { boards, keepBoard, ownCopy } from './editor/keep';
import { PaperDialog } from './editor/Paper';
import { Gallery, useShelf } from './library/Gallery';
import { PictureBoard } from './library/PictureBoard';
import { Preview } from './library/PickBoard';
import type { Board } from './model/types';

/** All boards of the chosen game: own ones, ready ones, and empty ones to draw on. */
export default function BoardsPage() {
  const game = useActiveGame();
  if (!game)
    return (
      <Page>
        <PageHeader title="Boards">Which game is the board for?</PageHeader>
        <GamePicker className="mt-8" />
      </Page>
    );
  return <Shelf key={game.id} gameId={game.id} />;
}

function Shelf({ gameId }: { gameId: string }) {
  const navigate = useNavigate();
  const shelf = useShelf(gameId);
  const [params, setParams] = useSearchParams();
  const [picture, setPicture] = useState<File | null>(null);
  const [paper, setPaper] = useState<Board | null>(null);
  const key = params.get('show');
  const chosen = shelf.find((board) => board.key === key) ?? shelf[0];
  const own = chosen?.kind === 'own';

  const draw = async (board: Board) => {
    // An own board is opened itself, anything else becomes a new own board.
    if (own) return void navigate(`/boards/${chosen.id}`);
    await keepBoard(board);
    void navigate(`/boards/${board.id}`);
  };
  const play = async (board: Board) => {
    if (own) return void navigate(`/play?board=${chosen.id}`);
    await keepBoard(board);
    void navigate(`/play?board=${board.id}`);
  };
  const copy = async () => {
    const board = await boards().get(chosen.id);
    if (!board) return;
    const made = ownCopy(board, { name: `${board.name}, copy` });
    await keepBoard(made);
    setParams({ show: `own:${made.id}` }, { replace: true });
  };
  const remove = async () => {
    const board = await boards().get(chosen.id);
    if (!board || !(await confirm({ title: `Delete ${board.name}?`, body: 'Tables that already use this board keep it.', action: 'Delete', danger: true }))) return;
    await boards().remove(board.id);
    toast({ text: `${board.name} is deleted.`, action: { label: 'Undo', run: () => void boards().put(board) } });
  };

  return (
    <Page wide>
      <PageHeader
        title="Boards"
        actions={
          <>
            <Button icon={Plus} onClick={() => setParams({ show: shelf.find((board) => board.kind === 'blank')?.key ?? '' }, { replace: true })}>
              New board
            </Button>
            <Button icon={FileUp} onClick={() => void pickFile(OPENABLE).then((file) => file && openFile(file))}>
              Open a file
            </Button>
            <Button icon={ImageUp} onClick={() => void pickFile('image/*').then((file) => file && setPicture(file))}>
              Use a picture of a map
            </Button>
          </>
        }
      >
        Places to play on. Take a ready one and change what you like, or begin with an empty board.
      </PageHeader>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <Gallery shelf={shelf} value={chosen?.key} onPick={(board) => setParams({ show: board.key }, { replace: true })} onOpen={(board) => void draw(board.make())} />
        {chosen && (
          <aside className="top-6 grid gap-4 lg:sticky lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto">
            <Preview
              key={chosen.key}
              board={chosen}
              action={own ? 'Open and draw' : 'Draw on it'}
              onPut={(board) => void draw(board)}
              more={(board) => (
                <div className="flex flex-wrap items-center gap-2">
                  {chosen.kind !== 'blank' && (
                    <Button icon={Swords} onClick={() => void play(board)}>
                      Play on it
                    </Button>
                  )}
                  <IconButton icon={Printer} label="Print or save as a picture" onClick={() => setPaper(board)} />
                  {own && (
                    <>
                      <IconButton icon={Copy} label="Make a copy" onClick={() => void copy()} />
                      <IconButton icon={Download} label="Save as a file" onClick={() => void exportRecords([{ kind: 'boards', id: chosen.id }], chosen.name)} />
                      <IconButton icon={Trash2} label="Delete" onClick={() => void remove()} />
                    </>
                  )}
                </div>
              )}
            />
          </aside>
        )}
      </div>
      {paper && <PaperDialog board={paper} onClose={() => setPaper(null)} />}
      {picture && (
        <PictureBoard
          file={picture}
          gameId={gameId}
          action="Make the board"
          onClose={() => setPicture(null)}
          onDone={(board) => void keepBoard(board).then(() => navigate(`/boards/${board.id}`))}
        />
      )}
    </Page>
  );
}
