import type { ModelHint } from '@/rules/types';
import { sculpt, transferables } from '../sculpt';
import { creatureRecipe } from './recipe';

/** Sculpts creatures away from the main thread, so that the board never stutters. */
export interface Job {
  id: number;
  hint: ModelHint;
  key: string;
  cells: number;
  fine: boolean;
}

self.onmessage = (event: MessageEvent<Job>) => {
  const { id, hint, key, cells, fine } = event.data;
  try {
    const { input, rest } = creatureRecipe(hint, key, cells, fine);
    const data = sculpt(input);
    self.postMessage({ id, data, rest }, { transfer: transferables(data) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
