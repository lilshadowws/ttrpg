/**
 * Every kind of ground a board can have. Codes are stored in saved boards, so
 * never renumber them; add new ones at the end.
 */

export type TerrainGroup = 'nature' | 'built' | 'water' | 'danger' | 'strange';

export interface TerrainDef {
  code: number;
  id: string;
  name: string;
  group: TerrainGroup;
  /** Flat colour for small maps, printing and swatches. */
  color: string;
  /** Hand-laid ground keeps a straight edge; natural ground blends into its neighbours. */
  laid?: boolean;
  /** Which ground shows on the side of a drop. */
  cliff: 'earth' | 'rock' | 'brick' | 'sand' | 'snow' | 'wood' | 'metal' | 'dark';
  move: 'normal' | 'difficult' | 'swim' | 'blocked';
  liquid?: 'water' | 'deep' | 'swamp' | 'lava' | 'acid';
  hazard?: string;
  /** Small things that grow or lie here on their own. */
  scatter?: 'grass' | 'meadow' | 'dry' | 'pebbles' | 'reeds' | 'leaves' | 'ferns' | 'snow' | 'shells' | 'bones' | 'crystals' | 'sprouts';
}

export const TERRAINS = [
  { code: 0, id: 'void', name: 'Nothing', group: 'strange', color: '#0b0d14', laid: true, cliff: 'dark', move: 'blocked' },
  { code: 1, id: 'grass', name: 'Grass', group: 'nature', color: '#5c8a3a', cliff: 'earth', move: 'normal', scatter: 'grass' },
  { code: 2, id: 'meadow', name: 'Flower meadow', group: 'nature', color: '#79a344', cliff: 'earth', move: 'normal', scatter: 'meadow' },
  { code: 3, id: 'dry-grass', name: 'Dry grass', group: 'nature', color: '#a59a4e', cliff: 'earth', move: 'normal', scatter: 'dry' },
  { code: 4, id: 'dirt', name: 'Dirt', group: 'nature', color: '#7d5d3e', cliff: 'earth', move: 'normal', scatter: 'pebbles' },
  { code: 5, id: 'mud', name: 'Mud', group: 'nature', color: '#54402d', cliff: 'earth', move: 'difficult' },
  { code: 6, id: 'gravel', name: 'Gravel path', group: 'nature', color: '#97907f', cliff: 'earth', move: 'normal', scatter: 'pebbles' },
  { code: 7, id: 'sand', name: 'Sand', group: 'nature', color: '#d3b67a', cliff: 'sand', move: 'normal', scatter: 'shells' },
  { code: 8, id: 'snow', name: 'Snow', group: 'nature', color: '#e4ecf3', cliff: 'snow', move: 'normal', scatter: 'snow' },
  { code: 9, id: 'ice', name: 'Ice', group: 'nature', color: '#a9d3e6', cliff: 'snow', move: 'difficult' },
  { code: 10, id: 'rock', name: 'Bare rock', group: 'nature', color: '#7a7873', cliff: 'rock', move: 'normal', scatter: 'pebbles' },
  { code: 11, id: 'moss', name: 'Mossy stone', group: 'nature', color: '#62754b', cliff: 'rock', move: 'normal', scatter: 'ferns' },
  { code: 12, id: 'cave', name: 'Cave floor', group: 'nature', color: '#5a5350', cliff: 'rock', move: 'normal', scatter: 'pebbles' },
  { code: 13, id: 'forest', name: 'Forest floor', group: 'nature', color: '#4d5a2f', cliff: 'earth', move: 'normal', scatter: 'ferns' },
  { code: 14, id: 'leaves', name: 'Fallen leaves', group: 'nature', color: '#9c6430', cliff: 'earth', move: 'normal', scatter: 'leaves' },
  { code: 15, id: 'jungle', name: 'Undergrowth', group: 'nature', color: '#3a6b34', cliff: 'earth', move: 'difficult', scatter: 'ferns' },
  { code: 16, id: 'field', name: 'Ploughed field', group: 'nature', color: '#6e4f31', cliff: 'earth', move: 'difficult', scatter: 'sprouts' },
  { code: 17, id: 'flagstone', name: 'Flagstones', group: 'built', color: '#77777a', laid: true, cliff: 'brick', move: 'normal' },
  { code: 18, id: 'cobble', name: 'Cobblestones', group: 'built', color: '#8a8478', laid: true, cliff: 'brick', move: 'normal' },
  { code: 19, id: 'brick', name: 'Brick floor', group: 'built', color: '#925a45', laid: true, cliff: 'brick', move: 'normal' },
  { code: 20, id: 'marble', name: 'Marble', group: 'built', color: '#d9d5cc', laid: true, cliff: 'brick', move: 'normal' },
  { code: 21, id: 'checker', name: 'Chequered tiles', group: 'built', color: '#8d8a92', laid: true, cliff: 'brick', move: 'normal' },
  { code: 22, id: 'planks', name: 'Wooden planks', group: 'built', color: '#99693f', laid: true, cliff: 'wood', move: 'normal' },
  { code: 23, id: 'dark-planks', name: 'Dark planks', group: 'built', color: '#5a3d2a', laid: true, cliff: 'wood', move: 'normal' },
  { code: 24, id: 'carpet', name: 'Red carpet', group: 'built', color: '#8e2433', laid: true, cliff: 'brick', move: 'normal' },
  { code: 25, id: 'sandstone', name: 'Sandstone slabs', group: 'built', color: '#c49a62', laid: true, cliff: 'sand', move: 'normal' },
  { code: 26, id: 'metal', name: 'Metal plates', group: 'built', color: '#6d737c', laid: true, cliff: 'metal', move: 'normal' },
  { code: 27, id: 'mosaic', name: 'Mosaic', group: 'built', color: '#4c7f8c', laid: true, cliff: 'brick', move: 'normal' },
  { code: 28, id: 'shallows', name: 'Shallow water', group: 'water', color: '#4fa3b8', cliff: 'sand', move: 'difficult', liquid: 'water', scatter: 'reeds' },
  { code: 29, id: 'deep-water', name: 'Deep water', group: 'water', color: '#1f5f86', cliff: 'sand', move: 'swim', liquid: 'deep' },
  { code: 30, id: 'swamp', name: 'Swamp', group: 'water', color: '#4d5a33', cliff: 'earth', move: 'difficult', liquid: 'swamp', scatter: 'reeds' },
  { code: 31, id: 'lava', name: 'Lava', group: 'danger', color: '#e2571b', cliff: 'rock', move: 'normal', liquid: 'lava', hazard: 'Burns anything that touches it' },
  { code: 32, id: 'acid', name: 'Acid', group: 'danger', color: '#8fc22f', cliff: 'rock', move: 'normal', liquid: 'acid', hazard: 'Eats through flesh and metal' },
  { code: 33, id: 'ash', name: 'Ash', group: 'danger', color: '#4a4648', cliff: 'rock', move: 'normal', scatter: 'bones' },
  { code: 34, id: 'scorched', name: 'Scorched earth', group: 'danger', color: '#33291f', cliff: 'rock', move: 'normal', scatter: 'pebbles' },
  { code: 35, id: 'blight', name: 'Blighted ground', group: 'danger', color: '#4b2f58', cliff: 'dark', move: 'normal', scatter: 'bones' },
  { code: 36, id: 'crystal', name: 'Crystal', group: 'strange', color: '#8a6fd1', cliff: 'rock', move: 'normal', scatter: 'crystals' },
  { code: 37, id: 'cloud', name: 'Cloud', group: 'strange', color: '#eef0fb', cliff: 'snow', move: 'normal' },
  { code: 38, id: 'astral', name: 'Starlit glass', group: 'strange', color: '#23265c', laid: true, cliff: 'dark', move: 'normal' },
  { code: 39, id: 'fungus', name: 'Fungal carpet', group: 'strange', color: '#75548a', cliff: 'rock', move: 'normal', scatter: 'sprouts' },
  { code: 40, id: 'seabed', name: 'Sea bed', group: 'water', color: '#87a08a', cliff: 'sand', move: 'normal', scatter: 'shells' },
  { code: 41, id: 'web', name: 'Webbed ground', group: 'danger', color: '#a7a69c', cliff: 'rock', move: 'difficult' },
  { code: 42, id: 'old-road', name: 'Old road', group: 'nature', color: '#8b8371', cliff: 'earth', move: 'normal' },
] as const satisfies readonly TerrainDef[];

export type TerrainId = (typeof TERRAINS)[number]['id'];

const byCode: TerrainDef[] = [];
const byId = new Map<string, TerrainDef>();
for (const t of TERRAINS as readonly TerrainDef[]) {
  byCode[t.code] = t;
  byId.set(t.id, t);
}

export const VOID = 0;

/** Unknown codes come from a newer version of the app; show them as rock. */
export function terrainByCode(code: number): TerrainDef {
  return byCode[code] ?? byId.get('rock')!;
}

export function terrainCode(id: TerrainId): number {
  return byId.get(id)!.code;
}

export function isTerrainId(id: string): id is TerrainId {
  return byId.has(id);
}
