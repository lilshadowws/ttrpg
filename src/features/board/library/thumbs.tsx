/** Small pictures of boards. They are drawn one after the other while the browser has time, and kept until the page closes. */

import { useEffect, useState } from 'react';
import { assets, putAsset } from '@/core/storage';
import { cx } from '@/ui';
import type { Board } from '../model/types';
import { mapCanvas } from './map2d';

interface Job {
  key: string;
  make: () => Board;
  scale: number;
  done: ((url: string) => void)[];
}

const ready = new Map<string, string>();
const waiting: Job[] = [];
let busy = false;

/** Loads the picture under a board, if it has one. */
async function pictureUnder(board: Board): Promise<ImageBitmap | null> {
  if (!board.backdrop) return null;
  const blob = await assets.get(board.backdrop.imageId);
  if (!blob) return null;
  // Large scans are shrunk while they are read, so that a wall of previews stays light.
  return createImageBitmap(blob, { resizeWidth: 900, resizeQuality: 'medium' }).catch(() => null);
}

async function drawBoard(board: Board, scale: number, mood = true): Promise<HTMLCanvasElement> {
  const picture = await pictureUnder(board);
  const canvas = mapCanvas(board, { scale, mood: mood && !picture, picture });
  picture?.close();
  return canvas;
}

const later = (run: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 400 }) : setTimeout(run, 16));

function work() {
  if (busy) return;
  const job = waiting.shift();
  if (!job) return;
  busy = true;
  later(() => {
    void drawBoard(job.make(), job.scale)
      .then((canvas) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85)))
      .then((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        ready.set(job.key, url);
        for (const done of job.done) done(url);
      })
      .catch((error: unknown) => console.warn('A board could not be drawn', error))
      .finally(() => {
        busy = false;
        work();
      });
  });
}

function ask(key: string, make: () => Board, scale: number, soon: boolean, done: (url: string) => void): () => void {
  let job = waiting.find((one) => one.key === key);
  if (!job) {
    job = { key, make, scale, done: [] };
    if (soon) waiting.unshift(job);
    else waiting.push(job);
  }
  job.done.push(done);
  work();
  return () => {
    job.done = job.done.filter((one) => one !== done);
    // Nobody looks at it any more.
    const place = job.done.length ? -1 : waiting.indexOf(job);
    if (place >= 0) waiting.splice(place, 1);
  };
}

/** The address of a small map, or null until it is drawn. The key has to change when the board does. `soon` goes ahead of the others. */
export function useMapUrl(key: string, make: () => Board, scale = 9, soon = false): string | null {
  const full = `${key}@${scale}`;
  const [state, setState] = useState<{ key: string; url: string | null }>({ key: full, url: ready.get(full) ?? null });
  useEffect(() => {
    const known = ready.get(full);
    if (known) {
      setState({ key: full, url: known });
      return;
    }
    return ask(full, make, scale, soon, (url) => setState({ key: full, url }));
    // The key says which board it is; `make` is new with every render.
  }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === full ? state.url : (ready.get(full) ?? null);
}

/** A small map of a board, in a frame that keeps its shape while it is being drawn. */
export function MapPicture({ id, make, scale, label, className, ratio, soon }: { id: string; make: () => Board; scale?: number; label?: string; className?: string; ratio?: number; soon?: boolean }) {
  const url = useMapUrl(id, make, scale, soon);
  return (
    <span className={cx('relative block overflow-hidden bg-line', !url && 'animate-pulse', className)} style={ratio ? { aspectRatio: ratio } : undefined}>
      {url && <img src={url} alt={label ?? ''} draggable={false} className="absolute inset-0 size-full animate-fade object-cover" />}
    </span>
  );
}

/** Stores a picture of the board that lists elsewhere in the app can show. */
export async function saveThumbnail(board: Board): Promise<string | undefined> {
  const scale = Math.max(6, Math.min(16, 480 / board.width));
  const canvas = await drawBoard(board, scale);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
  return blob ? putAsset(blob) : undefined;
}
