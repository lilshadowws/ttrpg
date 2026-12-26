import type { Figure, FigureBuilder, FigureOptions, FigureSpec } from './types';

const builders = new Map<string, () => Promise<FigureBuilder>>();

/** Adds a builder. It is loaded the first time a figure needs it. */
export function registerFigureBuilder(id: string, load: () => Promise<FigureBuilder>) {
  builders.set(id, load);
}

export function hasFigureBuilder(id: string): boolean {
  return builders.has(id);
}

/** Builds the 3D figure for a spec. An unknown builder gives a plain pawn, so a board never breaks. */
export async function buildFigure(spec: FigureSpec, options: FigureOptions = {}): Promise<Figure> {
  const load = builders.get(spec.builder);
  if (load) {
    try {
      const builder = await load();
      return await builder.build(spec, options);
    } catch (error) {
      console.error(`Could not build a "${spec.builder}" figure`, error);
    }
  }
  const { buildPawn } = await import('./pawn');
  return buildPawn(spec, options);
}
