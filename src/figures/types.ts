import type { Group } from 'three';

/**
 * FIGURES: every character, creature and prop on the table is a figure.
 *
 * A FigureSpec is plain JSON that can be saved and sent. A builder turns it into a three.js Group.
 * Size: 1 unit is one square on the board (5 feet). The origin is on the ground between the feet and
 * the figure looks towards +Z.
 */
export interface FigureSpec {
  /** Which builder makes it: 'humanoid', 'creature', 'prop' … */
  builder: string;
  /** Settings of that builder. Plain JSON, typed by the builder's owner. */
  params: Record<string, unknown>;
  /** Extra scale on top of the builder's own size. Default 1. */
  scale?: number;
}

export type FigureAnimation =
  | 'idle'
  | 'walk'
  | 'attack'
  | 'cast'
  | 'hurt'
  | 'fall'
  | 'rise'
  | 'cheer'
  | (string & {});

export interface Figure {
  group: Group;
  /** Height in units, for name tags and framing. */
  height: number;
  /** Footprint radius in units, for the base ring. */
  radius: number;
  play(animation: FigureAnimation, options?: { loop?: boolean; onDone?: () => void }): void;
  /** Call once per frame with seconds since the last frame and seconds since the start. */
  update(delta: number, time: number): void;
  /** Frees geometry and materials that belong to this figure alone. */
  dispose(): void;
}

export interface FigureOptions {
  /** 'preview' is one large figure on screen, 'board' many small ones. Default 'board'. */
  detail?: 'preview' | 'board';
  /** Hair and fur as solid shapes instead of strands, for 3D printers and files. Default false. */
  solid?: boolean;
  /** Stands on a round miniature base. Default false. */
  base?: boolean;
  /** Colour of the ring on the base. */
  ringColor?: string;
}

export interface FigureBuilder {
  id: string;
  build(spec: FigureSpec, options: FigureOptions): Figure | Promise<Figure>;
}
