/**
 * Hands decided rolls to whatever shows them: the tray on the dice page, or the tray that floats over every other
 * screen. Rolls that arrive while another one is on show wait their turn.
 */
import type { RollResult } from '@/core/dice/types';

export interface RollScreen {
  /** Higher wins. The dice page is above the floating tray. */
  priority: number;
  /** Shows the throw and settles when the dice lie still. `rush` asks for a short version. */
  play(result: RollResult, rush: boolean): Promise<void>;
}

const screens: RollScreen[] = [];
const waiting: { result: RollResult; done: () => void }[] = [];
const seen = new Map<string, Promise<void>>();
let busy = false;

/** A place that can show rolls. Returns a way to take it away again. */
export function addRollScreen(screen: RollScreen): () => void {
  screens.push(screen);
  screens.sort((a, b) => b.priority - a.priority);
  void work();
  return () => {
    const at = screens.indexOf(screen);
    if (at >= 0) screens.splice(at, 1);
  };
}

/** Shows a roll once. Asking again for the same roll waits for the same throw. */
export function playRoll(result: RollResult): Promise<void> {
  const known = seen.get(result.id);
  if (known) return known;
  const promise = new Promise<void>((done) => waiting.push({ result, done }));
  seen.set(result.id, promise);
  if (seen.size > 400) seen.delete(seen.keys().next().value!);
  void work();
  return promise;
}

/** Settles when the throw of this roll lies still. Undefined when nobody shows it, so nothing has to wait. */
export const rollShown = (id: string): Promise<void> | undefined => seen.get(id);

/** Marks a roll as shown without showing it, such as the old entries of a log. */
export function skipRoll(id: string) {
  if (!seen.has(id)) seen.set(id, Promise.resolve());
}

async function work() {
  if (busy) return;
  busy = true;
  try {
    for (;;) {
      const next = waiting.shift();
      if (!next) break;
      const [screen] = screens;
      try {
        // A pile of rolls is shown quickly, and only the last few of it.
        if (screen && waiting.length < 4) await screen.play(next.result, waiting.length > 0);
      } catch (error) {
        console.error('A roll could not be shown', error);
      } finally {
        next.done();
      }
    }
  } finally {
    busy = false;
  }
}
