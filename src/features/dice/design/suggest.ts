/** Colours that go well together, and designs made by chance. */
import { pickOne as pick, randomInt } from '@/core/random';
import { fromHsl } from './color';
import { cleanDie, cleanTray, DEFAULT_DIE, DEFAULT_TRAY } from './clean';
import {
  AIRS,
  FLOORS,
  FONTS,
  FRAMES,
  LANDINGS,
  MATERIALS,
  MOODS,
  ORNAMENTS,
  PATTERNS,
  RIMS,
  TRAY_SHAPES,
  type AirId,
  type DieDesign,
  type FloorId,
  type MaterialId,
  type MoodId,
  type PatternId,
  type RimId,
  type TrayDesign,
} from './types';

export interface Palette {
  name: string;
  colors: DieDesign['colors'];
  ink: string;
}

export const PALETTES: readonly Palette[] = [
  { name: 'Hearth', colors: ['#7c1f14', '#d97a24', '#ffe0a0'], ink: '#fff3d6' },
  { name: 'Royal', colors: ['#2c1b5e', '#7d55dc', '#ffc24d'], ink: '#ffe9b3' },
  { name: 'Lagoon', colors: ['#0c5d63', '#35b7a8', '#e4fff3'], ink: '#ffffff' },
  { name: 'Ocean', colors: ['#0b2447', '#1c8fc4', '#bfe6f5'], ink: '#ffffff' },
  { name: 'Midnight', colors: ['#0a1030', '#2b4aa0', '#c9e6ff'], ink: '#e8f4ff' },
  { name: 'Violet night', colors: ['#1a0f33', '#5b2a9e', '#e08bff'], ink: '#f4dcff' },
  { name: 'Rose', colors: ['#6d1636', '#dc4f78', '#ffd5df'], ink: '#fff0f4' },
  { name: 'Blood', colors: ['#2e0707', '#a31515', '#ff8f6b'], ink: '#ffe3d6' },
  { name: 'Coal', colors: ['#17171a', '#3a3a42', '#ff6a1c'], ink: '#ffb35a' },
  { name: 'Moss', colors: ['#1c3a20', '#5c8c38', '#e2f0b0'], ink: '#f6ffe0' },
  { name: 'Forest gold', colors: ['#12302a', '#2b6b52', '#e7c66b'], ink: '#fff2c9' },
  { name: 'Sunset', colors: ['#5d2468', '#ee7f56', '#f9e069'], ink: '#fff8d6' },
  { name: 'Candy', colors: ['#f264a6', '#76e2f5', '#fff3a0'], ink: '#3a1040' },
  { name: 'Ice', colors: ['#cfeaf5', '#86c3e6', '#ffffff'], ink: '#17415c' },
  { name: 'Ivory', colors: ['#ebdfc4', '#cbb68d', '#fff8e6'], ink: '#4a2f18' },
  { name: 'Snow', colors: ['#f4f5f7', '#cdd3dc', '#ffffff'], ink: '#23262d' },
  { name: 'Gold', colors: ['#b8862e', '#f3d27a', '#fff4cf'], ink: '#4a1010' },
  { name: 'Silver', colors: ['#8f9aa6', '#dfe6ec', '#ffffff'], ink: '#1c2530' },
  { name: 'Copper', colors: ['#8a4a2b', '#d98a5b', '#ffe1c7'], ink: '#2b1208' },
  { name: 'Walnut', colors: ['#5a3418', '#a86f3a', '#2e190b'], ink: '#f3d9a0' },
];

/** What a floor looks like before somebody changes its colours: main, second. */
export const FLOOR_COLORS: Record<FloorId, [string, string]> = {
  felt: ['#5b1f2e', '#2a0f1a'],
  velvet: ['#3a1a5e', '#160826'],
  leather: ['#7a4526', '#3a1d0e'],
  wood: ['#8a5f3a', '#4a2c16'],
  parchment: ['#e8d3a4', '#a8763e'],
  stone: ['#77716a', '#3a3f3a'],
  marble: ['#dcdfe6', '#8d9ab8'],
  obsidian: ['#24222b', '#5a2a7a'],
  metal: ['#7a7d84', '#7a3a1c'],
  grass: ['#5f8f3a', '#2f4a1c'],
  sand: ['#dcb67c', '#a8703a'],
  ice: ['#bfe3f5', '#5a9cc8'],
  water: ['#1f7f86', '#0d3a48'],
  lava: ['#3a231c', '#ff5a14'],
  stars: ['#3a2f9e', '#c86bff'],
};

export const RIM_COLORS: Record<RimId, string> = {
  wood: '#6a3a1c',
  metal: '#8b8f98',
  leather: '#6a3a20',
  stone: '#7d7870',
  marble: '#e6ded2',
  bone: '#e6d6b2',
  crystal: '#8cc9ee',
};

/** Light and air that suit a floor, for trays made by chance. */
const PLACES: Record<FloorId, { moods: MoodId[]; airs: AirId[]; shine: [number, number] }> = {
  felt: { moods: ['hearth', 'daylight', 'arcane'], airs: ['dust', 'none'], shine: [0, 0.4] },
  velvet: { moods: ['hearth', 'arcane', 'moon'], airs: ['dust', 'stars'], shine: [0.1, 0.5] },
  leather: { moods: ['hearth', 'daylight'], airs: ['dust', 'none'], shine: [0.3, 0.8] },
  wood: { moods: ['hearth', 'daylight', 'forest'], airs: ['dust', 'fireflies'], shine: [0.3, 0.8] },
  parchment: { moods: ['daylight', 'hearth'], airs: ['dust', 'none'], shine: [0, 0.3] },
  stone: { moods: ['moon', 'forest', 'twilight'], airs: ['dust', 'fireflies', 'snow'], shine: [0.2, 0.6] },
  marble: { moods: ['daylight', 'moon', 'twilight'], airs: ['dust', 'petals'], shine: [0.6, 1] },
  obsidian: { moods: ['arcane', 'inferno', 'moon'], airs: ['stars', 'embers', 'none'], shine: [0.8, 1] },
  metal: { moods: ['inferno', 'moon', 'hearth'], airs: ['embers', 'dust'], shine: [0.4, 0.8] },
  grass: { moods: ['forest', 'daylight', 'twilight'], airs: ['fireflies', 'petals', 'dust'], shine: [0, 0] },
  sand: { moods: ['daylight', 'twilight'], airs: ['none', 'dust'], shine: [0, 0.1] },
  ice: { moods: ['frost', 'moon'], airs: ['snow', 'none'], shine: [0.7, 1] },
  water: { moods: ['twilight', 'moon', 'forest'], airs: ['fireflies', 'petals', 'none'], shine: [0.7, 1] },
  lava: { moods: ['inferno'], airs: ['embers'], shine: [0.1, 0.3] },
  stars: { moods: ['arcane', 'moon'], airs: ['stars', 'none'], shine: [0.4, 0.8] },
};

const chance = (percent: number) => randomInt(100) < percent;
const keys = <T extends string>(of: Record<T, unknown>) => Object.keys(of) as T[];
const between = (a: number, b: number) => a + ((b - a) * randomInt(101)) / 100;

/** Patterns that suit a material. */
export const FITTING: Record<MaterialId, PatternId[]> = {
  resin: ['swirl', 'nebula', 'glitter', 'layers', 'gradient', 'smoke', 'opal'],
  gem: ['solid', 'swirl', 'smoke', 'glitter', 'opal'],
  glass: ['solid', 'smoke', 'swirl', 'gradient'],
  metal: ['solid', 'ripples', 'scales', 'speckle', 'runes'],
  pearl: ['solid', 'swirl', 'opal', 'gradient'],
  stone: ['marble', 'cracks', 'speckle', 'layers'],
  wood: ['grain'],
  bone: ['solid', 'cracks', 'speckle'],
};

/** Three colours from one place on the colour wheel, and ink that stands out. */
function chancePalette(): Palette {
  if (chance(45)) return pick(PALETTES);
  const h = randomInt(360) / 360;
  const apart = pick([0.05, 0.08, 0.42, 0.5]);
  const dark = chance(75);
  const s = between(0.45, 0.9);
  return dark
    ? { name: '', colors: [fromHsl({ h, s, l: between(0.12, 0.26) }), fromHsl({ h: h + apart, s, l: between(0.42, 0.6) }), fromHsl({ h: h + apart, s: 0.9, l: 0.84 })], ink: '#fff6e4' }
    : { name: '', colors: [fromHsl({ h, s: s * 0.8, l: between(0.78, 0.88) }), fromHsl({ h: h + apart, s, l: between(0.6, 0.72) }), '#ffffff'], ink: fromHsl({ h: h + 0.5, s: 0.6, l: 0.16 }) };
}

/** Dice nobody has seen before. Always easy to read. */
export function chanceDie(): DieDesign {
  const material = pick(keys(MATERIALS));
  const { colors, ink } = chancePalette();
  const inkStyle = pick(['paint', 'paint', 'metal', 'glow'] as const);
  return cleanDie({
    ...DEFAULT_DIE,
    material,
    pattern: chance(85) ? pick(FITTING[material]) : pick(keys(PATTERNS)),
    colors,
    ink,
    inkStyle,
    patternSize: between(0.25, 0.9),
    clarity: ['gem', 'glass'].includes(material) ? between(0.45, 0.95) : between(0, 0.4),
    polish: between(0.45, 1),
    glow: chance(30) ? between(0.3, 0.9) : 0,
    edge: between(0.05, 0.4),
    font: pick(keys(FONTS).filter((f) => f !== 'pixel' || chance(20))),
    inkDepth: between(0.4, 0.9),
    frame: pick(keys(FRAMES)),
    frameColor: colors[2],
    trim: chance(20) ? pick(['#d8b25a', '#c4c9d0', '#c77a3a']) : null,
    landing: pick(keys(LANDINGS)),
    trail: chance(20),
  });
}

const EMBLEMS = ['dragon', 'wolf', 'raven', 'stag', 'crown', 'sun', 'moon', 'star', 'compass', 'skull', 'triquetra', 'swords', 'kraken', 'owl'];

export function chanceTray(): TrayDesign {
  const floor = pick(keys(FLOORS));
  const rim = pick(keys(RIMS));
  const place = PLACES[floor];
  const metal = pick(['#e2b04a', '#cfd8ea', '#c77a3a']);
  const glow = pick(['#8a5cff', '#ff6a24', '#7fd4ff', '#7dff9a']);
  const wild = ['grass', 'sand', 'water', 'lava'].includes(floor);
  const style = pick(['print', 'gold', 'glow', 'stitch'] as const);
  const ornament = pick(keys(ORNAMENTS));
  return cleanTray({
    ...DEFAULT_TRAY,
    shape: pick(keys(TRAY_SHAPES)),
    floor,
    floorColor: ['felt', 'velvet', 'leather', 'stars'].includes(floor) ? fromHsl({ h: randomInt(360) / 360, s: between(0.35, 0.75), l: between(0.16, 0.36) }) : FLOOR_COLORS[floor][0],
    floorAccent: FLOOR_COLORS[floor][1],
    shine: between(...place.shine),
    emblem: wild ? { kind: 'none' } : { kind: 'icon', icon: pick(EMBLEMS) },
    emblemRing: wild ? 'none' : pick(['none', 'line', 'runes', 'rays'] as const),
    emblemStyle: style,
    emblemColor: style === 'glow' ? glow : metal,
    emblemSize: between(0.6, 0.9),
    rim,
    rimColor: RIM_COLORS[rim],
    rimHeight: between(0.15, 0.55),
    rimWidth: between(0.35, 0.7),
    trim: chance(60) ? metal : null,
    ornament,
    ornamentColor: ornament === 'runes' || ornament === 'gems' || ornament === 'crystals' ? glow : ornament === 'candles' ? '#ffb24a' : ornament === 'rope' ? '#d9c08a' : metal,
    mood: pick(place.moods),
    air: pick(place.airs),
    shafts: between(0.2, 0.7),
    bounce: between(0.3, 0.6),
  });
}

/** For the tests and the tidy list in the workshop. */
export const airsFor = (floor: FloorId): readonly AirId[] => PLACES[floor].airs;
export const allAirs = keys(AIRS);
export const allMoods = keys(MOODS);
