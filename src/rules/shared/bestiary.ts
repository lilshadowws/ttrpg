import type { Entity, GameId, ModelArchetype, ModelHint, Size } from '../types';

const SIZE: Record<number, Size> = { 1: 'medium', 2: 'large', 3: 'huge', 4: 'gargantuan' };

/** Tiny and small creatures share one square with everybody else, so the height decides. */
export function sizeOf(squares: number, heightFeet: number): Size {
  if (squares > 1) return SIZE[Math.min(4, squares)];
  return heightFeet <= 2 ? 'tiny' : heightFeet <= 4 ? 'small' : 'medium';
}

/**
 * Compact way to write a 3D model hint:
 * "archetype | height in feet | body,second,accent | features | held".
 * The words are the ones the creature builder understands (see the board's list).
 */
export function readHint(line: string): ModelHint {
  const [archetype, height, colors, features = '', held = ''] = line.split('|').map((part) => part.trim());
  const [primary, secondary, accent] = colors.split(',').map((color) => color.trim());
  const things = held.split(',').filter(Boolean);
  return {
    archetype: archetype as ModelArchetype,
    colors: { primary, secondary, accent },
    features: features.split(/,(?=[a-z-]+(?::|,|$))/).filter(Boolean),
    ...(things.length ? { held: things } : {}),
    heightFeet: Number(height),
  };
}

export interface PlainFoe {
  name: string;
  category: string;
  level: number;
  squares: number;
  summary: string;
  hint: string;
}

export type FoeNumbers = Pick<Entity, 'vitals' | 'stats' | 'traits' | 'actions' | 'speedFeet'> & Partial<Entity>;

export function foe(gameId: GameId, id: string, plain: PlainFoe, numbers: FoeNumbers): Entity {
  const model = readHint(plain.hint);
  return {
    id,
    gameId,
    name: plain.name,
    summary: plain.summary,
    category: plain.category,
    size: sizeOf(plain.squares, model.heightFeet),
    squares: plain.squares,
    challenge: { label: 'Level', value: plain.level, text: String(plain.level) },
    tags: [plain.category.toLowerCase()],
    source: 'app',
    model,
    ...numbers,
  };
}
