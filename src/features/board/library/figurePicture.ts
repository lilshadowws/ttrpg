/** Small pictures of figures for lists and the turn order. Taken once per figure while the app is open. */

import { useEffect, useState } from 'react';
import { characterOf } from '../encounter/people';
import { useSessionValue } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { FigureSpec } from '@/figures';

const MOST = 160;
const known = new Map<string, Promise<string | null>>();
const ready = new Map<string, string>();

async function take(spec: FigureSpec, color: string | undefined): Promise<string | null> {
  const { takePicture } = await import('@/features/characters/stage/portrait');
  const blob = await takePicture(spec, { width: 168, height: 200, framing: spec.builder === 'humanoid' ? 'face' : 'body', color });
  return URL.createObjectURL(blob);
}

function pictureFor(key: string, spec: FigureSpec, color: string | undefined) {
  let job = known.get(key);
  if (!job) {
    job = take(spec, color).then(
      (url) => {
        if (url) ready.set(key, url);
        return url;
      },
      () => null,
    );
    known.set(key, job);
    if (known.size > MOST) {
      const oldest = known.keys().next().value!;
      known.delete(oldest);
      const url = ready.get(oldest);
      ready.delete(oldest);
      if (url) URL.revokeObjectURL(url);
    }
  }
  return job;
}

/** Address of a picture of this figure, or null until there is one. A plain pawn has none. */
export function useFigurePicture(spec: FigureSpec | null | undefined, color?: string): string | null {
  const key = spec && spec.builder !== 'pawn' ? `${color ?? ''}${JSON.stringify(spec)}` : null;
  const [, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!key || !spec) return;
    let gone = false;
    void pictureFor(key, spec, color).then(() => gone || setDone(key));
    return () => {
      gone = true;
    };
    // The key says everything about the figure and the colour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key ? (ready.get(key) ?? null) : null;
}

/** The same for a figure on a board of the running session, by its token id. */
export function useTokenPicture(tokenId: string | undefined): string | null {
  const spec = useSessionValue((session) => {
    if (!tokenId) return null;
    for (const scene of Object.values(sliceOf(session, 'encounter').scenes)) {
      const token = scene.tokens[tokenId];
      if (token) return token.figure ?? characterOf(session, token)?.character.appearance ?? null;
    }
    return null;
  });
  return useFigurePicture(spec);
}
