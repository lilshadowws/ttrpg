/**
 * What a player can change about dice and trays. All plain JSON, because designs are saved, shared as a code and
 * sent along with online rolls.
 */
import type { StoredDoc } from '@/core/storage';
import type { CutId } from '../geometry/shapes';
import type { IconId } from './icons';

/* ------------------------------------------------------------------------------------------- dice */

/** What the die is made of. It sets how light behaves, the weight and the sound. */
export const MATERIALS = {
  resin: 'Resin',
  gem: 'Gemstone',
  glass: 'Glass',
  metal: 'Metal',
  pearl: 'Pearl',
  stone: 'Stone',
  wood: 'Wood',
  bone: 'Bone',
} as const;
export type MaterialId = keyof typeof MATERIALS;

/** How the three body colours run through the die. */
export const PATTERNS = {
  solid: 'Plain',
  swirl: 'Swirl',
  marble: 'Marble',
  nebula: 'Nebula',
  glitter: 'Glitter',
  smoke: 'Smoke',
  layers: 'Layers',
  gradient: 'Gradient',
  speckle: 'Speckle',
  cracks: 'Cracks',
  scales: 'Scales',
  flames: 'Flames',
  grain: 'Grain',
  ripples: 'Folded steel',
  opal: 'Opal',
  runes: 'Circuit',
} as const;
export type PatternId = keyof typeof PATTERNS;

export const FONTS = {
  cinzel: 'Roman',
  antiqua: 'Storybook',
  gotisch: 'Blackletter',
  pirate: 'Pirate',
  metamorphous: 'Elven',
  almendra: 'Bard',
  playfair: 'Elegant',
  decorative: 'Royal',
  grotesk: 'Clear',
  orbitron: 'Starship',
  bungee: 'Chunky',
  brush: 'Brush',
  pixel: 'Pixel',
} as const;
export type FontId = keyof typeof FONTS;

export const NUMERALS = {
  digits: 'Numbers',
  roman: 'Roman numerals',
  runes: 'Runes',
  pips: 'Pips',
  words: 'Words',
} as const;
export type NumeralId = keyof typeof NUMERALS;

export const FRAMES = {
  none: 'None',
  line: 'Line',
  double: 'Double line',
  corners: 'Corners',
  inlay: 'Inlay',
} as const;
export type FrameId = keyof typeof FRAMES;

export const LANDINGS = {
  none: 'Nothing',
  sparks: 'Sparks',
  dust: 'Dust',
  ripple: 'Ripple of light',
  frost: 'Frost',
  petals: 'Petals',
  stars: 'Stars',
} as const;
export type LandingId = keyof typeof LANDINGS;

/** What stands on a face instead of its number. */
export type FaceMark =
  | { kind: 'icon'; icon: IconId }
  | { kind: 'text'; text: string }
  /** A picture the player added: an id in the asset store. */
  | { kind: 'image'; asset: string };

export interface DieDesign {
  material: MaterialId;
  pattern: PatternId;
  /** Main colour, second colour and accent, as #rrggbb. */
  colors: [string, string, string];
  /** Size of the pattern, 0 fine to 1 large. */
  patternSize: number;
  /** 0 solid to 1 clear, for resin, gemstone, glass and pearl. */
  clarity: number;
  /** 0 matte to 1 polished. */
  polish: number;
  /** Light that comes out of the accent colour, 0 to 1. */
  glow: number;
  /** 0 sharp casino edges to 1 pebble. */
  edge: number;
  /** 0.8 to 1.25. */
  size: number;

  font: FontId;
  numerals: NumeralId;
  ink: string;
  inkStyle: 'paint' | 'metal' | 'glow';
  /** 0 flat print to 1 deep engraving. */
  inkDepth: number;
  /** Colour around the numbers, or null. */
  outline: string | null;
  /** 0.6 to 1.3. */
  printSize: number;
  frame: FrameId;
  frameColor: string;
  /** Metal along the edges, or null. */
  trim: string | null;

  /** Marks on single faces: { "20": { "20": { kind: 'icon', icon: 'dragon' } } }. "max" and "min" fit any die. */
  faces: Record<string, Record<string, FaceMark>>;
  landing: LandingId;
  /** Leaves a trail of light while it flies. */
  trail: boolean;
}

/** Dice that can look different from the rest of a collection. */
export const SLOTS = ['d2', 'd3', 'd4', 'd6', 'd8', 'd10', 'tens', 'd12', 'd20', 'd100', 'hope', 'fear', 'advantage', 'disadvantage'] as const;
export type SlotId = (typeof SLOTS)[number] | (string & {});

/** A set of dice with one look, and changes for single dice in it. */
export interface DiceCollection extends StoredDoc {
  v: 1;
  /** One line under the name. */
  note?: string;
  design: DieDesign;
  /** What is different for a die size or for the part a die plays. */
  slots: Record<string, Partial<DieDesign>>;
  /** Body style per number of sides, where there is a choice. */
  cuts: Record<string, CutId>;
  /** How d100 is thrown. */
  percentile: 'pair' | 'ball';
  favourite?: boolean;
  /** Comes with the app. Changing it makes a copy. */
  builtIn?: boolean;
}

/* ------------------------------------------------------------------------------------------- trays */

export const TRAY_SHAPES = {
  rectangle: 'Rectangle',
  square: 'Square',
  octagon: 'Octagon',
  hexagon: 'Hexagon',
  round: 'Round',
  oval: 'Oval',
  coffin: 'Coffin',
  shield: 'Shield',
} as const;
export type TrayShapeId = keyof typeof TRAY_SHAPES;

export const FLOORS = {
  felt: 'Felt',
  velvet: 'Velvet',
  leather: 'Leather',
  wood: 'Wood',
  parchment: 'Parchment',
  stone: 'Stone',
  marble: 'Marble',
  obsidian: 'Obsidian',
  metal: 'Metal',
  grass: 'Grass',
  sand: 'Sand',
  ice: 'Ice',
  water: 'Water',
  lava: 'Lava',
  stars: 'Night sky',
} as const;
export type FloorId = keyof typeof FLOORS;

export const RIMS = {
  wood: 'Wood',
  metal: 'Metal',
  leather: 'Leather',
  stone: 'Stone',
  marble: 'Marble',
  bone: 'Bone',
  crystal: 'Crystal',
} as const;
export type RimId = keyof typeof RIMS;

export const ORNAMENTS = {
  none: 'None',
  corners: 'Corner caps',
  studs: 'Studs',
  gems: 'Gems',
  runes: 'Glowing runes',
  rope: 'Rope',
  candles: 'Candles',
  crystals: 'Crystals',
} as const;
export type OrnamentId = keyof typeof ORNAMENTS;

export const MOODS = {
  hearth: 'Hearth fire',
  daylight: 'Daylight',
  moon: 'Moonlight',
  twilight: 'Twilight',
  arcane: 'Arcane',
  forest: 'Deep forest',
  inferno: 'Inferno',
  frost: 'Frost',
} as const;
export type MoodId = keyof typeof MOODS;

export const AIRS = {
  none: 'Clear',
  dust: 'Dust in the light',
  embers: 'Embers',
  fireflies: 'Fireflies',
  snow: 'Snow',
  petals: 'Petals',
  stars: 'Sparks of magic',
} as const;
export type AirId = keyof typeof AIRS;

export type EmblemMark = { kind: 'none' } | FaceMark;

export interface TrayDesign {
  shape: TrayShapeId;
  /** 0.8 to 1.4. */
  size: number;
  floor: FloorId;
  floorColor: string;
  floorAccent: string;
  /** 0 dull to 1 mirror. */
  shine: number;
  emblem: EmblemMark;
  emblemColor: string;
  /** 0.3 to 1. */
  emblemSize: number;
  emblemStyle: 'print' | 'gold' | 'glow' | 'stitch';
  /** What runs around the emblem. */
  emblemRing: 'none' | 'line' | 'runes' | 'rays';
  rim: RimId;
  rimColor: string;
  /** 0 low to 1 high. */
  rimHeight: number;
  /** 0 slim to 1 wide. */
  rimWidth: number;
  /** Metal line along the rim, or null. */
  trim: string | null;
  ornament: OrnamentId;
  ornamentColor: string;
  mood: MoodId;
  /** Light shafts, 0 to 1. */
  shafts: number;
  air: AirId;
  /** 0 calm to 1 lively dice. */
  bounce: number;
}

export interface DiceTray extends StoredDoc {
  v: 1;
  note?: string;
  design: TrayDesign;
  favourite?: boolean;
  builtIn?: boolean;
}

/* ------------------------------------------------------------------------------------- saved rolls */

export interface DiceMacro extends StoredDoc {
  v: 1;
  gameId: string;
  icon: IconId;
  color?: string;
  /** What is rolled. Same form as RollRequest, without who rolls. */
  kind: string;
  formula?: string;
  modifiers?: { label: string; value: number }[];
  advantage?: number;
  target?: number;
  /** Order in the list. */
  order: number;
}
