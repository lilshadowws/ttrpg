import type { TerrainId } from '../model/terrain';
import type { Ambience, GridSettings } from '../model/types';
import type { Sketch } from './sketch';

/** A board that is ready to play on. It is drawn when somebody chooses it, so it costs nothing until then. */
export interface Preset {
  id: string;
  name: string;
  /** One sentence: what is there to play with. */
  summary: string;
  /** Words it is found by. The scenes and places of the rules use the same ones. */
  tags: string[];
  /** The games it was made for. Left out: any. */
  games?: string[];
  width: number;
  depth: number;
  fill?: TerrainId;
  ambience?: Partial<Ambience>;
  grid?: Partial<GridSettings>;
  draw(s: Sketch): void;
}
