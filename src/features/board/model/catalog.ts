/**
 * What walls and props are, apart from how they look: how tall they are, and
 * whether they stop movement and sight. The models live in `src/three/figures/props`.
 */

import type { LightSpec, OpeningKind, WallKind } from './types';

/* ----------------------------------------------------------------- walls */

export interface WallDef {
  id: WallKind;
  name: string;
  color: string;
  /** Height in units. */
  height: number;
  /** Thickness in units. */
  thick: number;
  blocksSight: boolean;
  /** Can be stepped or climbed over at the cost of difficult ground. */
  low?: boolean;
}

export const WALLS: Record<WallKind, WallDef> = {
  stone: { id: 'stone', name: 'Stone wall', color: '#8b8a86', height: 1.7, thick: 0.24, blocksSight: true },
  brick: { id: 'brick', name: 'Brick wall', color: '#9a5b47', height: 1.7, thick: 0.22, blocksSight: true },
  timber: { id: 'timber', name: 'Timber-framed wall', color: '#d8c39a', height: 1.7, thick: 0.18, blocksSight: true },
  wood: { id: 'wood', name: 'Wooden wall', color: '#84593a', height: 1.6, thick: 0.16, blocksSight: true },
  marble: { id: 'marble', name: 'Marble wall', color: '#dedad1', height: 1.9, thick: 0.24, blocksSight: true },
  sandstone: { id: 'sandstone', name: 'Sandstone wall', color: '#c79c65', height: 1.8, thick: 0.26, blocksSight: true },
  cave: { id: 'cave', name: 'Cave wall', color: '#5e5652', height: 1.6, thick: 0.4, blocksSight: true },
  ruin: { id: 'ruin', name: 'Crumbling wall', color: '#8a887d', height: 0.8, thick: 0.26, blocksSight: false },
  palisade: { id: 'palisade', name: 'Palisade', color: '#7a5636', height: 1.5, thick: 0.18, blocksSight: true },
  fence: { id: 'fence', name: 'Fence', color: '#8f6a45', height: 0.6, thick: 0.1, blocksSight: false, low: true },
  hedge: { id: 'hedge', name: 'Hedge', color: '#40682f', height: 1, thick: 0.36, blocksSight: true },
  bars: { id: 'bars', name: 'Iron bars', color: '#4c5058', height: 1.6, thick: 0.08, blocksSight: false },
  ice: { id: 'ice', name: 'Ice wall', color: '#b4dcec', height: 1.6, thick: 0.28, blocksSight: true },
  metal: { id: 'metal', name: 'Metal wall', color: '#6a707a', height: 1.8, thick: 0.2, blocksSight: true },
  rail: { id: 'rail', name: 'Railing', color: '#74502f', height: 0.5, thick: 0.1, blocksSight: false, low: true },
};

export const WALL_KINDS = Object.keys(WALLS) as WallKind[];

export interface OpeningDef {
  id: OpeningKind;
  name: string;
  /** Can be opened and shut. */
  moves: boolean;
  /** When shut, whether it can be seen through. */
  seeThrough: boolean;
  /** Can be walked through even when it doesn't move. */
  passable: boolean;
}

export const OPENINGS: Record<OpeningKind, OpeningDef> = {
  door: { id: 'door', name: 'Door', moves: true, seeThrough: false, passable: true },
  gate: { id: 'gate', name: 'Gate', moves: true, seeThrough: false, passable: true },
  portcullis: { id: 'portcullis', name: 'Portcullis', moves: true, seeThrough: true, passable: true },
  arch: { id: 'arch', name: 'Archway', moves: false, seeThrough: true, passable: true },
  window: { id: 'window', name: 'Window', moves: false, seeThrough: true, passable: false },
  curtain: { id: 'curtain', name: 'Curtain', moves: true, seeThrough: false, passable: true },
};

export const OPENING_KINDS = Object.keys(OPENINGS) as OpeningKind[];

/* ----------------------------------------------------------------- props */

export type PropGroup =
  | 'trees'
  | 'plants'
  | 'rocks'
  | 'dungeon'
  | 'furniture'
  | 'containers'
  | 'town'
  | 'camp'
  | 'light'
  | 'magic'
  | 'sacred'
  | 'graves'
  | 'traps'
  | 'nautical'
  | 'structures'
  | 'remains'
  | 'treasure';

export interface PropDef {
  id: string;
  name: string;
  group: PropGroup;
  /** Extra search words. */
  tags: string;
  /** Radius of the space it takes, in cells. */
  radius: number;
  /** For things that aren't round: width and depth in cells, before turning. */
  box?: [number, number];
  /** Height in units at scale 1. */
  height: number;
  /** Stops figures walking through. */
  solid?: boolean;
  /** Stops sight up to its height. */
  opaque?: boolean;
  /** Walking here counts as difficult ground. */
  rough?: boolean;
  /** Figures can stand on it, this high above its foot. */
  deck?: number;
  /** Rests on the ground at its two ends, not on what lies under it. */
  span?: boolean;
  /** Turns with the mouse wheel in quarter turns rather than freely. */
  square?: boolean;
  /** Drawn many at a time with the scatter brush, this many per cell. */
  density?: number;
  /** Random scale range for scattered copies. */
  vary?: [number, number];
  light?: LightSpec;
  /** What clicking it during play cycles through. The first one is the default. */
  states?: readonly string[];
  /** Lies on the wall edge instead of in a cell. */
  onWall?: boolean;
}

const FIRE = '#ff9a3c';

const d = (
  id: string,
  name: string,
  group: PropGroup,
  radius: number,
  height: number,
  extra: Partial<PropDef> = {},
): PropDef => ({ id, name, group, radius, height, tags: '', ...extra });

export const PROPS: PropDef[] = [
  // trees
  d('oak', 'Oak', 'trees', 0.3, 3.4, { solid: true, opaque: true, density: 0.35, vary: [0.75, 1.2], tags: 'forest tree wood' }),
  d('birch', 'Birch', 'trees', 0.2, 3.4, { solid: true, density: 0.4, vary: [0.75, 1.15], tags: 'forest tree white' }),
  d('pine', 'Pine', 'trees', 0.28, 3.8, { solid: true, opaque: true, density: 0.4, vary: [0.65, 1.25], tags: 'forest tree fir conifer' }),
  d('snow-pine', 'Snowy pine', 'trees', 0.28, 3.8, { solid: true, opaque: true, density: 0.4, vary: [0.65, 1.25], tags: 'forest tree winter fir' }),
  d('autumn-tree', 'Autumn tree', 'trees', 0.3, 3.2, { solid: true, opaque: true, density: 0.35, vary: [0.75, 1.2], tags: 'forest tree fall maple' }),
  d('blossom-tree', 'Blossom tree', 'trees', 0.3, 3, { solid: true, opaque: true, density: 0.3, vary: [0.75, 1.15], tags: 'forest tree cherry pink' }),
  d('dead-tree', 'Dead tree', 'trees', 0.25, 3, { solid: true, density: 0.3, vary: [0.7, 1.2], tags: 'forest bare haunted' }),
  d('palm', 'Palm', 'trees', 0.2, 3.4, { solid: true, density: 0.3, vary: [0.8, 1.2], tags: 'beach desert tropical tree' }),
  d('willow', 'Willow', 'trees', 0.35, 3.2, { solid: true, opaque: true, density: 0.25, vary: [0.85, 1.15], tags: 'swamp tree' }),
  d('great-tree', 'Ancient tree', 'trees', 1.2, 6, { solid: true, opaque: true, tags: 'grove giant old druid' }),
  d('stump', 'Tree stump', 'trees', 0.3, 0.4, { rough: true, density: 0.3, vary: [0.7, 1.2], tags: 'log' }),
  d('log', 'Fallen log', 'trees', 0.6, 0.45, { rough: true, density: 0.2, vary: [0.8, 1.2], tags: 'trunk cover' }),
  d('crystal-tree', 'Crystal tree', 'trees', 0.3, 3, { solid: true, density: 0.3, vary: [0.7, 1.2], tags: 'fey magic', light: { color: '#a48bff', bright: 1, dim: 3, y: 1.6 } }),
  // plants
  d('bush', 'Bush', 'plants', 0.4, 0.7, { rough: true, density: 0.6, vary: [0.6, 1.2], tags: 'shrub cover' }),
  d('berry-bush', 'Berry bush', 'plants', 0.4, 0.7, { rough: true, density: 0.5, vary: [0.7, 1.1], tags: 'shrub food' }),
  d('ferns', 'Ferns', 'plants', 0.4, 0.45, { density: 1, vary: [0.7, 1.3], tags: 'forest green' }),
  d('tall-grass', 'Tall grass', 'plants', 0.45, 0.7, { density: 1.2, vary: [0.7, 1.2], tags: 'reeds hide' }),
  d('flowers', 'Flowers', 'plants', 0.4, 0.3, { density: 1, vary: [0.7, 1.2], tags: 'meadow garden' }),
  d('mushrooms', 'Mushrooms', 'plants', 0.35, 0.4, { density: 0.8, vary: [0.6, 1.4], tags: 'fungus cave' }),
  d('giant-mushroom', 'Giant mushroom', 'plants', 0.35, 2.2, { solid: true, density: 0.4, vary: [0.6, 1.3], tags: 'fungus underdark', light: { color: '#6fe0c8', bright: 1, dim: 3, y: 1.6 } }),
  d('cactus', 'Cactus', 'plants', 0.3, 1.6, { solid: true, density: 0.3, vary: [0.6, 1.2], tags: 'desert' }),
  d('vines', 'Hanging vines', 'plants', 0.45, 1.5, { onWall: true, tags: 'ivy ruin jungle' }),
  d('lily-pads', 'Lily pads', 'plants', 0.45, 0.1, { density: 0.7, vary: [0.7, 1.2], tags: 'pond water' }),
  d('thorns', 'Thorn thicket', 'plants', 0.5, 0.9, { rough: true, density: 0.9, vary: [0.8, 1.2], tags: 'brambles blight' }),
  d('crops', 'Crops', 'plants', 0.5, 0.8, { rough: true, density: 1, vary: [0.9, 1.1], tags: 'farm wheat corn' }),
  d('giant-flower', 'Giant flower', 'plants', 0.35, 1.8, { solid: true, density: 0.3, vary: [0.7, 1.2], tags: 'fey bloom' }),
  // rocks
  d('rock', 'Rock', 'rocks', 0.35, 0.5, { rough: true, density: 0.4, vary: [0.5, 1.2], tags: 'stone' }),
  d('boulder', 'Boulder', 'rocks', 0.6, 1.2, { solid: true, opaque: true, density: 0.25, vary: [0.7, 1.3], tags: 'stone cover' }),
  d('spire', 'Rock spire', 'rocks', 0.5, 3, { solid: true, opaque: true, density: 0.25, vary: [0.6, 1.2], tags: 'pillar stone cliff' }),
  d('stalagmites', 'Stalagmites', 'rocks', 0.4, 1.4, { solid: true, density: 0.4, vary: [0.6, 1.3], tags: 'cave' }),
  d('rubble', 'Rubble', 'rocks', 0.5, 0.35, { rough: true, density: 0.6, vary: [0.7, 1.2], tags: 'ruin debris' }),
  d('crystals', 'Crystal cluster', 'rocks', 0.35, 1.1, { solid: true, density: 0.4, vary: [0.5, 1.4], tags: 'gem glow cave', light: { color: '#7fd4ff', bright: 1, dim: 3, y: 0.7 } }),
  d('standing-stone', 'Standing stone', 'rocks', 0.35, 1.9, { solid: true, opaque: true, vary: [0.85, 1.15], tags: 'menhir circle druid' }),
  d('icicles', 'Ice spikes', 'rocks', 0.4, 1.3, { solid: true, density: 0.4, vary: [0.6, 1.3], tags: 'frozen' }),
  d('obsidian', 'Obsidian shards', 'rocks', 0.4, 1.3, { solid: true, density: 0.4, vary: [0.6, 1.3], tags: 'volcano lava' }),
  d('coral', 'Coral', 'rocks', 0.35, 0.9, { rough: true, density: 0.6, vary: [0.6, 1.3], tags: 'sea reef underwater' }),
  // dungeon
  d('pillar', 'Pillar', 'dungeon', 0.32, 2, { solid: true, opaque: true, square: true, tags: 'column stone' }),
  d('broken-pillar', 'Broken pillar', 'dungeon', 0.35, 1, { solid: true, square: true, tags: 'column ruin' }),
  d('statue', 'Statue', 'dungeon', 0.38, 2, { solid: true, square: true, tags: 'warrior stone' }),
  d('gargoyle-statue', 'Gargoyle statue', 'dungeon', 0.4, 1.5, { solid: true, square: true, tags: 'stone monster' }),
  d('stairs', 'Stairs', 'dungeon', 0.5, 0.5, { deck: 0.25, box: [1, 1], square: true, tags: 'steps up' }),
  d('stairs-down', 'Stairs down', 'dungeon', 0.5, 0.1, { box: [1, 1], square: true, tags: 'steps exit' }),
  d('ladder', 'Ladder', 'dungeon', 0.3, 1.6, { square: true, onWall: true, tags: 'climb' }),
  d('lever', 'Lever', 'dungeon', 0.2, 0.7, { square: true, states: ['off', 'on'], tags: 'switch mechanism' }),
  d('cage', 'Cage', 'dungeon', 0.42, 1.3, { box: [0.85, 0.85], solid: true, square: true, states: ['closed', 'open'], tags: 'prison jail' }),
  d('chains', 'Hanging chains', 'dungeon', 0.35, 1.6, { onWall: true, tags: 'prison torture' }),
  d('rack', 'Torture rack', 'dungeon', 0.6, 0.8, { box: [0.7, 1.2], solid: true, square: true, tags: 'prison' }),
  d('well', 'Well', 'dungeon', 0.5, 1.6, { solid: true, square: true, tags: 'village water' }),
  d('fountain', 'Fountain', 'dungeon', 0.9, 1.6, { solid: true, square: true, tags: 'town water plaza' }),
  d('throne', 'Throne', 'dungeon', 0.45, 1.9, { box: [0.8, 0.8], solid: true, square: true, tags: 'king royal seat' }),
  d('banner', 'Wall banner', 'dungeon', 0.35, 1.4, { onWall: true, tags: 'flag heraldry' }),
  d('grate', 'Floor grate', 'dungeon', 0.45, 0.06, { box: [0.9, 0.9], square: true, tags: 'sewer drain' }),
  d('web', 'Spider web', 'dungeon', 0.5, 1.2, { box: [1, 1], rough: true, tags: 'cobweb' }),
  // furniture
  d('table', 'Table', 'furniture', 0.6, 0.55, { box: [1.2, 0.8], solid: true, square: true, tags: 'tavern wood' }),
  d('round-table', 'Round table', 'furniture', 0.5, 0.55, { solid: true, square: true, tags: 'tavern wood' }),
  d('long-table', 'Feast table', 'furniture', 1.1, 0.6, { box: [2.2, 0.9], solid: true, square: true, tags: 'hall banquet food' }),
  d('chair', 'Chair', 'furniture', 0.22, 0.75, { square: true, tags: 'seat' }),
  d('stool', 'Stool', 'furniture', 0.18, 0.35, { tags: 'seat tavern' }),
  d('bench', 'Bench', 'furniture', 0.5, 0.35, { box: [1, 0.32], square: true, tags: 'seat pew' }),
  d('bed', 'Bed', 'furniture', 0.55, 0.6, { box: [0.95, 1.7], solid: true, square: true, tags: 'inn sleep' }),
  d('bookshelf', 'Bookshelf', 'furniture', 0.5, 1.6, { box: [1, 0.36], solid: true, opaque: true, square: true, tags: 'library books' }),
  d('desk', 'Desk', 'furniture', 0.5, 0.7, { box: [1, 0.6], solid: true, square: true, tags: 'study scroll' }),
  d('bar', 'Bar counter', 'furniture', 0.5, 0.75, { box: [1, 0.5], solid: true, square: true, tags: 'tavern inn' }),
  d('fireplace', 'Fireplace', 'furniture', 0.5, 1.7, { box: [1.1, 0.5], solid: true, opaque: true, square: true, tags: 'hearth tavern', states: ['lit', 'out'], light: { color: FIRE, bright: 3, dim: 6, y: 0.5, flicker: true } }),
  d('rug', 'Rug', 'furniture', 0.9, 0.02, { box: [1.8, 1.2], square: true, tags: 'carpet floor' }),
  d('wardrobe', 'Wardrobe', 'furniture', 0.45, 1.6, { box: [0.9, 0.45], solid: true, opaque: true, square: true, tags: 'closet' }),
  d('weapon-rack', 'Weapon rack', 'furniture', 0.45, 1.1, { box: [0.9, 0.3], solid: true, square: true, tags: 'armoury barracks' }),
  d('armour-stand', 'Armour stand', 'furniture', 0.3, 1.4, { solid: true, square: true, tags: 'barracks smith' }),
  // containers
  d('barrel', 'Barrel', 'containers', 0.28, 0.65, { solid: true, density: 0.6, vary: [0.9, 1.1], tags: 'ale storage' }),
  d('crate', 'Crate', 'containers', 0.32, 0.55, { box: [0.6, 0.6], solid: true, square: true, density: 0.6, vary: [0.8, 1.15], tags: 'box storage' }),
  d('crates', 'Stack of crates', 'containers', 0.55, 1.1, { box: [1, 0.9], solid: true, opaque: true, square: true, tags: 'box storage cover' }),
  d('sacks', 'Sacks', 'containers', 0.4, 0.45, { rough: true, tags: 'grain storage' }),
  d('chest', 'Chest', 'containers', 0.32, 0.5, { box: [0.6, 0.4], solid: true, square: true, states: ['closed', 'open'], tags: 'treasure loot' }),
  d('urn', 'Urn', 'containers', 0.22, 0.6, { solid: true, states: ['whole', 'broken'], density: 0.5, vary: [0.7, 1.2], tags: 'vase pot' }),
  d('cauldron', 'Cauldron', 'containers', 0.35, 0.7, { solid: true, tags: 'witch potion', light: { color: '#6fe06a', bright: 1, dim: 2.5, y: 0.7 } }),
  d('bookpile', 'Pile of books', 'containers', 0.25, 0.3, { tags: 'library wizard' }),
  // town
  d('stall', 'Market stall', 'town', 0.8, 1.7, { box: [1.6, 1.1], solid: true, square: true, tags: 'shop merchant' }),
  d('cart', 'Cart', 'town', 0.7, 0.9, { box: [0.8, 1.4], solid: true, square: true, tags: 'wagon farm' }),
  d('wagon', 'Covered wagon', 'town', 1, 1.6, { box: [1.1, 2], solid: true, opaque: true, square: true, tags: 'caravan travel' }),
  d('signpost', 'Signpost', 'town', 0.15, 1.5, { solid: true, tags: 'road crossroads' }),
  d('lamp-post', 'Lamp post', 'town', 0.15, 2, { solid: true, states: ['lit', 'out'], tags: 'street', light: { color: '#ffd27a', bright: 3, dim: 6, y: 1.8 } }),
  d('hay', 'Hay bale', 'town', 0.4, 0.6, { box: [0.8, 0.5], solid: true, square: true, density: 0.4, vary: [0.9, 1.1], tags: 'farm stable' }),
  d('anvil', 'Anvil', 'town', 0.3, 0.6, { solid: true, square: true, tags: 'smith forge' }),
  d('forge', 'Forge', 'town', 0.6, 1.5, { box: [1.1, 0.9], solid: true, opaque: true, square: true, tags: 'smith', states: ['lit', 'out'], light: { color: FIRE, bright: 2, dim: 5, y: 0.7, flicker: true } }),
  d('scarecrow', 'Scarecrow', 'town', 0.25, 1.5, { solid: true, tags: 'farm field' }),
  d('notice-board', 'Notice board', 'town', 0.4, 1.4, { box: [0.9, 0.2], solid: true, square: true, tags: 'quest village' }),
  d('gallows', 'Gallows', 'town', 0.7, 2.4, { box: [1.4, 1], solid: true, square: true, tags: 'execution' }),
  d('washing-line', 'Washing line', 'town', 0.9, 1.5, { box: [1.8, 0.2], square: true, tags: 'village' }),
  // camp
  d('campfire', 'Campfire', 'camp', 0.35, 0.5, { rough: true, states: ['lit', 'out'], tags: 'fire rest', light: { color: FIRE, bright: 4, dim: 8, y: 0.5, flicker: true } }),
  d('tent', 'Tent', 'camp', 0.9, 1.3, { box: [1.6, 1.8], solid: true, opaque: true, square: true, tags: 'rest travel' }),
  d('pavilion', 'Pavilion', 'camp', 1.3, 2.4, { box: [2.6, 2.6], solid: true, opaque: true, square: true, tags: 'war tent army' }),
  d('bedroll', 'Bedroll', 'camp', 0.4, 0.12, { box: [0.5, 1], square: true, tags: 'sleep rest' }),
  d('cooking-pot', 'Cooking pot', 'camp', 0.35, 0.8, { solid: true, tags: 'food fire' }),
  d('totem', 'Totem', 'camp', 0.25, 2.1, { solid: true, square: true, tags: 'tribe orc goblin' }),
  d('spike-barricade', 'Spiked barricade', 'camp', 0.5, 0.7, { box: [1, 0.4], solid: true, square: true, tags: 'war defence cover' }),
  // light
  d('torch', 'Wall torch', 'light', 0.12, 1.2, { onWall: true, states: ['lit', 'out'], tags: 'fire', light: { color: FIRE, bright: 4, dim: 8, y: 1.15, flicker: true } }),
  d('standing-torch', 'Standing torch', 'light', 0.12, 1.3, { solid: true, states: ['lit', 'out'], tags: 'fire', light: { color: FIRE, bright: 4, dim: 8, y: 1.25, flicker: true } }),
  d('brazier', 'Brazier', 'light', 0.28, 0.9, { solid: true, states: ['lit', 'out'], tags: 'fire temple', light: { color: FIRE, bright: 4, dim: 8, y: 0.95, flicker: true } }),
  d('candles', 'Candles', 'light', 0.2, 0.25, { states: ['lit', 'out'], tags: 'ritual altar', light: { color: '#ffc46b', bright: 1, dim: 2.5, y: 0.3, flicker: true } }),
  d('lantern', 'Lantern', 'light', 0.12, 0.35, { states: ['lit', 'out'], tags: 'lamp', light: { color: '#ffd27a', bright: 3, dim: 6, y: 0.3 } }),
  d('chandelier', 'Chandelier', 'light', 0.4, 0.6, { states: ['lit', 'out'], tags: 'hall ceiling', light: { color: '#ffc46b', bright: 4, dim: 7, y: 1.9 } }),
  // magic
  d('portal', 'Portal', 'magic', 0.6, 2.2, { box: [1.2, 0.4], square: true, states: ['open', 'closed'], tags: 'gate teleport', light: { color: '#9a6bff', bright: 2, dim: 5, y: 1.1 } }),
  d('magic-circle', 'Magic circle', 'magic', 1.4, 0.03, { states: ['glowing', 'dormant'], tags: 'ritual summoning rune', light: { color: '#ff5d8f', bright: 1, dim: 3.5, y: 0.2 } }),
  d('orb', 'Orb on a pedestal', 'magic', 0.28, 1.2, { solid: true, square: true, tags: 'crystal ball', light: { color: '#79c7ff', bright: 2, dim: 4, y: 1.1 } }),
  d('rune-stone', 'Rune stone', 'magic', 0.35, 1.3, { solid: true, opaque: true, tags: 'glyph', states: ['glowing', 'dormant'], light: { color: '#67e8c3', bright: 1, dim: 3, y: 0.8 } }),
  d('floating-crystal', 'Floating crystal', 'magic', 0.3, 1.8, { solid: true, tags: 'save point gem', light: { color: '#7ff0ff', bright: 2, dim: 5, y: 1.1 } }),
  d('potion-table', 'Alchemy table', 'magic', 0.55, 1, { box: [1.1, 0.6], solid: true, square: true, tags: 'potion lab wizard' }),
  d('sword-in-stone', 'Sword in a stone', 'magic', 0.4, 1.2, { solid: true, tags: 'legend relic hero', light: { color: '#cfe8ff', bright: 1, dim: 3, y: 0.9 } }),
  d('telescope', 'Telescope', 'magic', 0.4, 1.3, { solid: true, tags: 'astronomy wizard tower' }),
  // sacred
  d('altar', 'Altar', 'sacred', 0.6, 0.75, { box: [1.2, 0.7], solid: true, square: true, tags: 'temple shrine' }),
  d('blood-altar', 'Sacrificial altar', 'sacred', 0.6, 0.75, { box: [1.2, 0.7], solid: true, square: true, tags: 'cult dark ritual' }),
  d('shrine', 'Wayside shrine', 'sacred', 0.4, 1.4, { solid: true, square: true, tags: 'god road' }),
  d('angel-statue', 'Winged statue', 'sacred', 0.45, 2.3, { solid: true, square: true, tags: 'temple seraph' }),
  d('holy-font', 'Font', 'sacred', 0.3, 0.8, { solid: true, square: true, tags: 'temple water', light: { color: '#bfe6ff', bright: 1, dim: 2, y: 0.8 } }),
  d('bell', 'Great bell', 'sacred', 0.6, 1.9, { box: [1.1, 0.8], solid: true, square: true, tags: 'temple tower' }),
  d('tapestry', 'Stained glass', 'sacred', 0.4, 1.5, { onWall: true, tags: 'church window' }),
  // graves
  d('gravestone', 'Gravestone', 'graves', 0.25, 0.7, { solid: true, square: true, density: 0.5, vary: [0.85, 1.1], tags: 'cemetery tomb' }),
  d('grave-cross', 'Stone cross', 'graves', 0.25, 0.95, { solid: true, square: true, density: 0.5, vary: [0.85, 1.1], tags: 'cemetery tomb' }),
  d('open-grave', 'Open grave', 'graves', 0.55, 0.1, { box: [0.7, 1.4], rough: true, square: true, tags: 'cemetery tomb' }),
  d('coffin', 'Coffin', 'graves', 0.5, 0.45, { box: [0.6, 1.2], solid: true, square: true, states: ['closed', 'open'], tags: 'vampire tomb' }),
  d('sarcophagus', 'Sarcophagus', 'graves', 0.6, 0.75, { box: [0.8, 1.5], solid: true, square: true, states: ['closed', 'open'], tags: 'tomb crypt mummy' }),
  d('crypt', 'Crypt', 'graves', 1.1, 2.3, { box: [2, 2.2], solid: true, opaque: true, square: true, tags: 'mausoleum cemetery' }),
  // traps
  d('spikes', 'Spike trap', 'traps', 0.45, 0.6, { box: [0.9, 0.9], square: true, states: ['armed', 'sprung'], tags: 'danger' }),
  d('pit', 'Pit', 'traps', 0.48, 0.05, { box: [0.95, 0.95], square: true, states: ['open', 'covered'], tags: 'danger hole fall' }),
  d('pressure-plate', 'Pressure plate', 'traps', 0.4, 0.05, { box: [0.8, 0.8], square: true, states: ['up', 'down'], tags: 'danger switch' }),
  d('arrow-trap', 'Arrow trap', 'traps', 0.25, 1, { onWall: true, states: ['armed', 'sprung'], tags: 'danger dart' }),
  d('blade-trap', 'Swinging blade', 'traps', 0.5, 1.9, { square: true, states: ['armed', 'sprung'], tags: 'danger pendulum' }),
  d('fire-jet', 'Fire jet', 'traps', 0.4, 0.8, { square: true, states: ['armed', 'burning'], tags: 'danger flame' }),
  d('bear-trap', 'Bear trap', 'traps', 0.3, 0.15, { states: ['armed', 'sprung'], tags: 'danger hunter' }),
  // nautical
  d('rowboat', 'Rowing boat', 'nautical', 0.9, 0.5, { box: [0.9, 1.9], solid: true, tags: 'ship water' }),
  d('mast', 'Mast and sail', 'nautical', 0.3, 5, { solid: true, tags: 'ship' }),
  d('ships-wheel', "Ship's wheel", 'nautical', 0.3, 1.2, { solid: true, square: true, tags: 'helm' }),
  d('cannon', 'Cannon', 'nautical', 0.5, 0.7, { box: [0.6, 1], solid: true, square: true, tags: 'ship pirate war' }),
  d('anchor', 'Anchor', 'nautical', 0.4, 1, { solid: true, tags: 'ship' }),
  d('rope-coil', 'Coil of rope', 'nautical', 0.3, 0.2, { tags: 'ship' }),
  d('dock-post', 'Mooring post', 'nautical', 0.15, 0.9, { solid: true, tags: 'harbour pier' }),
  d('fish-rack', 'Fish rack', 'nautical', 0.5, 1.1, { box: [1, 0.4], solid: true, square: true, tags: 'harbour food' }),
  // structures
  d('house', 'House', 'structures', 1.6, 3.2, { box: [3, 2.6], solid: true, opaque: true, square: true, tags: 'village building home' }),
  d('cottage', 'Thatched cottage', 'structures', 1.3, 2.6, { box: [2.5, 2.2], solid: true, opaque: true, square: true, tags: 'village building home' }),
  d('tower', 'Tower', 'structures', 1.3, 5, { solid: true, opaque: true, square: true, tags: 'castle keep building' }),
  d('windmill', 'Windmill', 'structures', 1.2, 4.6, { box: [2.2, 2.2], solid: true, opaque: true, square: true, tags: 'village farm building' }),
  d('hut', 'Hut', 'structures', 1, 1.8, { solid: true, opaque: true, square: true, tags: 'tribe goblin orc building' }),
  d('stone-arch', 'Stone arch', 'structures', 1, 2.8, { box: [2, 0.5], square: true, tags: 'ruin gate' }),
  d('bridge', 'Wooden bridge', 'structures', 1.5, 0.5, { deck: 0.12, span: true, box: [1.3, 3], square: true, tags: 'river crossing' }),
  d('stone-bridge', 'Stone bridge', 'structures', 1.6, 0.6, { deck: 0.16, span: true, box: [1.5, 3.2], square: true, tags: 'river crossing' }),
  d('obelisk', 'Obelisk', 'structures', 0.45, 3.2, { solid: true, opaque: true, square: true, tags: 'desert monument' }),
  d('pyramid', 'Small pyramid', 'structures', 1.6, 2.4, { box: [3.2, 3.2], solid: true, opaque: true, square: true, tags: 'desert tomb' }),
  d('watchtower', 'Watchtower', 'structures', 0.8, 3.6, { box: [1.4, 1.4], solid: true, square: true, tags: 'camp fort' }),
  d('ballista', 'Ballista', 'structures', 0.7, 1.1, { box: [1, 1.2], solid: true, square: true, tags: 'siege war' }),
  d('catapult', 'Catapult', 'structures', 0.9, 1.6, { box: [1.1, 1.8], solid: true, square: true, tags: 'siege war' }),
  // remains
  d('bones', 'Bones', 'remains', 0.35, 0.15, { density: 0.7, vary: [0.7, 1.3], tags: 'skeleton dead' }),
  d('skull-pile', 'Pile of skulls', 'remains', 0.4, 0.5, { rough: true, tags: 'ossuary dead' }),
  d('dragon-skull', 'Dragon skull', 'remains', 0.9, 1.1, { solid: true, tags: 'giant bones' }),
  d('rib-cage', 'Giant ribs', 'remains', 1.2, 1.8, { rough: true, tags: 'giant bones desert' }),
  d('blood', 'Blood stain', 'remains', 0.45, 0.01, { density: 0.5, vary: [0.5, 1.3], tags: 'floor' }),
  d('slime', 'Slime pool', 'remains', 0.45, 0.05, { density: 0.5, vary: [0.6, 1.3], tags: 'ooze floor' }),
  d('eggs', 'Clutch of eggs', 'remains', 0.4, 0.55, { rough: true, tags: 'nest monster spider dragon' }),
  // treasure
  d('gold-pile', 'Pile of gold', 'treasure', 0.55, 0.45, { rough: true, vary: [0.6, 1.4], density: 0.3, tags: 'hoard dragon coins' }),
  d('gems', 'Gems', 'treasure', 0.2, 0.2, { density: 0.4, vary: [0.7, 1.2], tags: 'jewels loot' }),
  d('relic', 'Glowing relic', 'treasure', 0.25, 1.2, { solid: true, square: true, tags: 'artefact quest', light: { color: '#ffe08a', bright: 1, dim: 3, y: 1 } }),
  d('heart-container', 'Heart crystal', 'treasure', 0.25, 0.9, { tags: 'health reward', light: { color: '#ff6a88', bright: 1, dim: 2.5, y: 0.6 } }),
  d('star-shard', 'Star shard', 'treasure', 0.25, 0.9, { tags: 'hope reward', light: { color: '#ffe48a', bright: 1, dim: 2.5, y: 0.6 } }),
];

const byId = new Map(PROPS.map((p) => [p.id, p]));

export function propDef(kind: string): PropDef | undefined {
  return byId.get(kind);
}

/** Props from a newer version of the app become a plain crate. */
export function propDefOr(kind: string): PropDef {
  return byId.get(kind) ?? byId.get('crate')!;
}

export const PROP_GROUPS: { id: PropGroup; name: string }[] = [
  { id: 'trees', name: 'Trees' },
  { id: 'plants', name: 'Plants' },
  { id: 'rocks', name: 'Rocks' },
  { id: 'dungeon', name: 'Dungeon' },
  { id: 'furniture', name: 'Furniture' },
  { id: 'containers', name: 'Containers' },
  { id: 'light', name: 'Light and fire' },
  { id: 'town', name: 'Town and farm' },
  { id: 'camp', name: 'Camp' },
  { id: 'magic', name: 'Magic' },
  { id: 'sacred', name: 'Temples' },
  { id: 'graves', name: 'Graves' },
  { id: 'traps', name: 'Traps' },
  { id: 'treasure', name: 'Treasure' },
  { id: 'structures', name: 'Buildings' },
  { id: 'nautical', name: 'Ships and harbour' },
  { id: 'remains', name: 'Remains' },
];
