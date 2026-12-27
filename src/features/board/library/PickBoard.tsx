import { ImageUp, Shuffle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { randomSeed } from '@/core/random';
import { useSessionValue } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { pickFile } from '@/core/files';
import { usePref } from '@/core/storage';
import { Button, Dialog, NumberStepper, Segmented, Spinner, Switch, toast } from '@/ui';
import { resizeBoard } from '../model/board';
import { MAX_BOARD, MIN_BOARD, type Board, type TimeOfDay } from '../model/types';
import { Gallery, mapKey, useShelf } from './Gallery';
import { PictureBoard } from './PictureBoard';
import { fitOf, type ShelfBoard } from './shelf';
import { putOnTable } from './table';
import { MapPicture } from './thumbs';

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: 'dawn', label: 'Dawn' },
  { value: 'day', label: 'Day' },
  { value: 'dusk', label: 'Dusk' },
  { value: 'night', label: 'Night' },
];

/** Chooses a board for the open table: ready ones, own ones, an empty one or a picture. */
export default function PickBoard({ tags, onClose }: { tags?: readonly string[]; onClose: () => void }) {
  const gameId = useSessionValue((session) => session.gameId);
  if (!gameId) return null;
  return <Picker gameId={gameId} tags={tags} onClose={onClose} />;
}

function Picker({ gameId, tags, onClose }: { gameId: string; tags?: readonly string[]; onClose: () => void }) {
  const shelf = useShelf(gameId);
  const [key, setKey] = useState<string | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const chosen = useMemo(() => {
    const known = shelf.find((board) => board.key === key);
    if (known) return known;
    if (!tags?.length) return shelf[0];
    return shelf.reduce((best, board) => (fitOf(board, tags) > fitOf(best, tags) ? board : best), shelf[0]);
  }, [shelf, key, tags]);

  const [heroes, setHeroes] = usePref('board.bringHeroes', true);
  const [show, setShow] = usePref('board.showAtOnce', true);

  const put = async (board: Board) => {
    setBusy(true);
    try {
      const id = await putOnTable(board, { heroes, show });
      if (!id) return toast({ text: 'The board could not be put on the table.', tone: 'bad' });
      if (!show) toast(`${board.name} is ready. Only you see it.`);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const addPicture = async () => {
    const file = await pickFile('image/*');
    if (file) setPicture(file);
  };

  if (picture) return <PictureBoard file={picture} gameId={gameId} onClose={() => setPicture(null)} onDone={(board) => void put(board)} action="Put it on the table" />;

  return (
    <Dialog open size="full" tone="cloth" onClose={onClose} title="Put a board on the table" description="Choose a place. You can change everything on it later, also while you play." className="!overflow-hidden">
      <div className="grid h-full min-h-0 gap-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <Gallery
          className="min-h-0 overflow-y-auto pt-1 pr-2 pb-4 pl-1"
          shelf={shelf}
          value={chosen?.key}
          wanted={tags}
          onPick={(board) => setKey(board.key)}
          onOpen={(board) => void put(board.make())}
          extra={
            <Button icon={ImageUp} onClick={() => void addPicture()}>
              Use a picture of a map
            </Button>
          }
        />
        <div className="flex min-h-0 flex-col">
          {chosen ? (
            <Preview
              key={chosen.key}
              board={chosen}
              busy={busy}
              onPut={(board) => void put(board)}
              options={
                <div className="grid gap-1">
                  <Heroes on={heroes} onChange={setHeroes} />
                  <Switch label="Show it right away" hint="Off: only you see it for now" checked={show} onChange={setShow} />
                </div>
              }
            />
          ) : (
            <Spinner />
          )}
        </div>
      </div>
    </Dialog>
  );
}

function Heroes({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  const count = useSessionValue((session) => Object.keys(sliceOf(session, 'characters')).length) ?? 0;
  if (!count) return null;
  return <Switch label="Bring the heroes" hint={count === 1 ? 'One figure goes to the start' : `${count} figures go to the start`} checked={on} onChange={onChange} />;
}

/** The chosen board, large, with the few things that can be changed before it is used. */
export function Preview({ board, busy, action = 'Put it on the table', options, more, onPut }: { board: ShelfBoard; busy?: boolean; action?: string; options?: React.ReactNode; /** Other things to do with the board as it is shown. */ more?: (board: Board) => React.ReactNode; onPut: (board: Board) => void }) {
  const [seed, setSeed] = useState<number | undefined>(() => (board.kind === 'maker' ? randomSeed() : undefined));
  const [time, setTime] = useState<TimeOfDay | null>(null);
  const [size, setSize] = useState({ width: board.width, depth: board.depth });
  const drawn = useMemo(() => {
    let made = board.make(seed);
    if (board.kind === 'blank' && (size.width !== made.width || size.depth !== made.depth)) made = resizeBoard(made, size.width, size.depth);
    if (time) made = { ...made, ambience: { ...made.ambience, time } };
    return made;
  }, [board, seed, time, size]);
  const feet = drawn.grid.cellFeet;
  const outside = drawn.ambience.time !== 'underground';
  return (
    <>
      <div className="grid min-h-0 content-start gap-4 overflow-y-auto pr-2 pb-4">
        <div className="paper plaque bg-panel p-2.5 shadow-card">
          <MapPicture
            soon
            id={`${mapKey(board, seed)}:${time ?? ''}:${size.width}x${size.depth}`}
            make={() => drawn}
            scale={16}
            label={`Map of ${board.name}`}
            className="rounded-control"
            ratio={drawn.width / drawn.depth}
          />
        </div>
        <div>
          <h3 className="font-display text-3xl">{board.name}</h3>
          {board.summary && <p className="mt-1.5">{board.summary}</p>}
          <p className="nums mt-1.5 text-sm text-soft">
            {drawn.width} by {drawn.depth} squares, {drawn.width * feet} by {drawn.depth * feet} feet
          </p>
        </div>
        {board.kind === 'blank' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-sm">
              Width
              <NumberStepper label="Width in squares" value={size.width} min={MIN_BOARD} max={MAX_BOARD} onChange={(width) => setSize({ ...size, width })} />
            </label>
            <label className="grid gap-1 text-sm">
              Depth
              <NumberStepper label="Depth in squares" value={size.depth} min={MIN_BOARD} max={MAX_BOARD} onChange={(depth) => setSize({ ...size, depth })} />
            </label>
          </div>
        )}
        {outside && <Segmented full size="sm" label="Time of day" options={TIMES} value={drawn.ambience.time} onChange={setTime} />}
        {options}
      </div>
      <div className="flex gap-2 border-t border-line pt-4 pb-1">
        <Button variant="primary" size="lg" className="flex-1" disabled={busy} onClick={() => onPut(drawn)}>
          {action}
        </Button>
        {board.shuffles && (
          <Button size="lg" icon={Shuffle} aria-label="Lay it out differently" data-tip="Lay it out differently" onClick={() => setSeed(randomSeed())}>
            {board.kind === 'maker' && 'Another one'}
          </Button>
        )}
      </div>
      {more?.(drawn)}
    </>
  );
}
