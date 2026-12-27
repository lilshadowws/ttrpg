import { sculpt, transferables } from '../sculpt';
import { type Detail, humanoidRecipe } from './recipe';
import { loadBody } from './real/data';
import type { HumanoidLook } from './types';

/** Sculpts figures away from the main thread, so that sliders and dice never stutter. */
export interface Job {
  id: number;
  look: HumanoidLook;
  detail: Detail;
}

self.onmessage = async (event: MessageEvent<Job>) => {
  const { id, look, detail } = event.data;
  try {
    const { input, ...rest } = humanoidRecipe(look, detail, await loadBody().catch(() => undefined));
    const data = sculpt(input);
    const buffers = transferables(data);
    if (rest.face) {
      const d = rest.face.drape;
      buffers.push(
        ...([d.position.buffer, d.normal.buffer, d.uv.buffer, d.index.buffer] as ArrayBuffer[]),
      );
    }
    self.postMessage({ id, data, rest }, { transfer: buffers });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
