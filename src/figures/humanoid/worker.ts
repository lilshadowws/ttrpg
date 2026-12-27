import { transferables } from '../sculpt';
import { make } from './make';
import type { Detail } from './recipe';
import type { HumanoidLook } from './types';

/** Sculpts figures away from the main thread, so that sliders and dice never stutter. */
export interface Job {
  id: number;
  look: HumanoidLook;
  detail: Detail;
  /** Hair as one solid piece, for printers and files. */
  solid: boolean;
}

self.onmessage = async (event: MessageEvent<Job>) => {
  const { id, look, detail, solid } = event.data;
  try {
    const { data, rest, strands, fur } = await make(look, detail, solid);
    const buffers = transferables(data);
    if (rest.face) {
      const d = rest.face.drape;
      buffers.push(
        ...([d.position.buffer, d.normal.buffer, d.uv.buffer, d.index.buffer] as ArrayBuffer[]),
      );
    }
    if (strands) buffers.push(...([strands.guide.buffer, strands.root.buffer, strands.follow.buffer, strands.tint.buffer, strands.blink.buffer] as ArrayBuffer[]));
    if (fur) buffers.push(...([fur.root.buffer, fur.normal.buffer, fur.flow.buffer, fur.tint.buffer, fur.skinIndex.buffer, fur.skinWeight.buffer] as ArrayBuffer[]));
    self.postMessage({ id, data, rest, strands, fur }, { transfer: buffers });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
