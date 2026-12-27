import { useEffect, useState } from 'react';
import { putAsset } from '@/core/storage';
import { Button, Dialog, NumberStepper, Slider, Spinner, Switch, toast } from '@/ui';
import { createBoard } from '../model/board';
import { boardProfile } from '../model/games';
import { MAX_BOARD, MIN_BOARD, type Board } from '../model/types';

/** Widest side of a stored map picture. Larger scans only cost memory on the graphics card. */
const MAX_PIXELS = 4096;

/**
 * Turns a picture of a map into a board: the person counts the squares, and everything else follows from that.
 * Maps are often named "Old mill 30x40", so the first guess comes from the name of the file.
 */
export function PictureBoard({ file, gameId, onDone, onClose, action }: { file: File; gameId: string; onDone: (board: Board) => void; onClose: () => void; action: string }) {
  const [bitmap, setBitmap] = useState<{ url: string; width: number; height: number } | null>(null);
  const [across, setAcross] = useState(30);
  const [down, setDown] = useState(20);
  const [linked, setLinked] = useState(true);
  const [shift, setShift] = useState({ x: 0, z: 0 });
  const [lines, setLines] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    let live = true;
    image.onload = () => {
      if (!live) return;
      const { naturalWidth: width, naturalHeight: height } = image;
      const guess = guessSquares(file.name, width, height);
      setAcross(guess.across);
      setDown(guess.down);
      setLinked(guess.even);
      setBitmap({ url, width, height });
    };
    image.onerror = () => {
      if (!live) return;
      toast({ text: 'This picture could not be opened.', tone: 'bad' });
      onClose();
    };
    image.src = url;
    return () => {
      live = false;
      URL.revokeObjectURL(url);
    };
    // Only when another file is chosen.
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!bitmap) {
    return (
      <Dialog open size="lg" onClose={onClose} title="A picture as a board">
        <Spinner />
      </Dialog>
    );
  }

  const ratio = bitmap.width / bitmap.height;
  const limit = (value: number) => Math.min(MAX_BOARD, Math.max(MIN_BOARD, Math.round(value)));
  const setWidth = (value: number) => {
    setAcross(limit(value));
    if (linked) setDown(limit(value / ratio));
  };

  const make = async () => {
    setBusy(true);
    try {
      const imageId = await putAsset(await shrink(file, bitmap));
      const profile = boardProfile(gameId);
      const board = createBoard({
        gameId,
        name:
          file.name
            .replace(/\.[^.]+$/, '')
            .replace(/[-_]+/g, ' ')
            .replace(/\s*\(?\d+\s*[x×]\s*\d+\)?\s*/i, ' ')
            .trim() || 'My map',
        width: across,
        depth: down,
        fill: 'dirt',
        grid: { kind: profile.grid === 'none' ? 'square' : profile.grid, visible: lines },
        ambience: { time: 'day', weather: 'clear', table: 'wood' },
      });
      board.backdrop = { imageId, x: shift.x, z: shift.z, width: across, depth: down, opacity: 1 };
      onDone(board);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      size="lg"
      onClose={onClose}
      title="A picture as a board"
      description="Make the lines match the squares of the picture. Then walls, light and movement fit it."
      actions={
        <>
          <Button variant="ghost" onClick={onClose}>
            Back
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void make()}>
            {action}
          </Button>
        </>
      }
    >
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="relative mx-auto w-full overflow-hidden rounded-control bg-sunken" style={{ aspectRatio: ratio, maxHeight: '58vh', maxWidth: `calc(58vh * ${ratio})` }}>
          <img src={bitmap.url} alt="The map" draggable={false} className="absolute size-full" style={{ left: `${(shift.x / across) * 100}%`, top: `${(shift.z / down) * 100}%` }} />
          <svg className="absolute inset-0 size-full" viewBox={`0 0 ${across} ${down}`} preserveAspectRatio="none" aria-hidden="true">
            <path
              d={`${Array.from({ length: across + 1 }, (_, x) => `M${x} 0V${down}`).join('')}${Array.from({ length: down + 1 }, (_, z) => `M0 ${z}H${across}`).join('')}`}
              stroke="#ffffff"
              strokeOpacity={0.85}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              fill="none"
              style={{ mixBlendMode: 'difference' }}
            />
          </svg>
        </div>
        <div className="grid content-start gap-4">
          <label className="grid gap-1">
            <span className="font-medium">Squares across</span>
            <NumberStepper label="Squares across" value={across} min={MIN_BOARD} max={MAX_BOARD} onChange={setWidth} />
          </label>
          <label className="grid gap-1">
            <span className="font-medium">Squares down</span>
            <NumberStepper
              label="Squares down"
              value={down}
              min={MIN_BOARD}
              max={MAX_BOARD}
              onChange={(value) => {
                setLinked(false);
                setDown(limit(value));
              }}
            />
          </label>
          {!linked && Math.abs(across / down - ratio) > 0.02 && (
            <Button
              size="sm"
              onClick={() => {
                setLinked(true);
                setDown(limit(across / ratio));
              }}
            >
              Keep the squares square
            </Button>
          )}
          <div className="grid gap-1">
            <span className="font-medium">Move the picture</span>
            <Slider label="To the side" min={-1} max={1} step={0.02} value={shift.x} onChange={(x) => setShift({ ...shift, x })} />
            <Slider label="Up and down" min={-1} max={1} step={0.02} value={shift.z} onChange={(z) => setShift({ ...shift, z })} />
          </div>
          <Switch label="Draw the lines on the board" hint="Leave them out when the picture has its own" checked={lines} onChange={setLines} />
        </div>
      </div>
    </Dialog>
  );
}

/** Reads "30x40" from the name of the file, or counts with the usual size of a square in map pictures. */
export function guessSquares(name: string, width: number, height: number): { across: number; down: number; even: boolean } {
  const fits = (n: number) => n >= MIN_BOARD && n <= MAX_BOARD;
  const named = name.match(/(\d{1,3})\s*[x×]\s*(\d{1,3})/i);
  if (named) {
    const [a, b] = [Number(named[1]), Number(named[2])];
    // Some write the depth first.
    const straight = Math.abs(a / b - width / height) <= Math.abs(b / a - width / height);
    const [across, down] = straight ? [a, b] : [b, a];
    if (fits(across) && fits(down)) return { across, down, even: Math.abs(across / down - width / height) < 0.05 };
  }
  for (const pixels of [70, 100, 140, 150, 50, 72, 128, 64, 200, 256]) {
    const across = width / pixels;
    const down = height / pixels;
    if (Number.isInteger(across) && Number.isInteger(down) && fits(across) && fits(down)) return { across, down, even: true };
  }
  const across = Math.min(MAX_BOARD, Math.max(MIN_BOARD, Math.round(width >= height ? 30 : (30 * width) / height)));
  return { across, down: Math.min(MAX_BOARD, Math.max(MIN_BOARD, Math.round((across * height) / width))), even: true };
}

/** A smaller copy of very large scans; the file itself otherwise. */
async function shrink(file: File, size: { width: number; height: number }): Promise<Blob> {
  const most = Math.max(size.width, size.height);
  if (most <= MAX_PIXELS) return file;
  const scale = MAX_PIXELS / most;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size.width * scale);
  canvas.height = Math.round(size.height * scale);
  const bitmap = await createImageBitmap(file);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), 'image/webp', 0.9));
}
