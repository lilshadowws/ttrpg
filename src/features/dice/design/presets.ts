/** Dice and trays that come with the app. Changing one makes a copy. */
import { cleanLook, cleanTray, DEFAULT_DIE, DEFAULT_TRAY } from './clean';
import type { DiceCollection, DiceTray, DieDesign, TrayDesign } from './types';

type Look = Partial<Omit<DieDesign, 'faces'>> & { faces?: DieDesign['faces'] };

const icon = (name: string) => ({ kind: 'icon', icon: name }) as const;
const crit = (max: string, min?: string): DieDesign['faces'] =>
  ({ any: { max: icon(max), ...(min ? { min: icon(min) } : {}) } }) as DieDesign['faces'];

function dice(
  id: string,
  name: string,
  note: string,
  design: Look,
  rest: { slots?: Record<string, Look>; cuts?: DiceCollection['cuts']; percentile?: DiceCollection['percentile']; gameId?: string } = {},
): DiceCollection {
  const look = cleanLook({ design: { ...DEFAULT_DIE, ...design }, slots: rest.slots ?? {}, cuts: rest.cuts ?? {}, percentile: rest.percentile ?? 'pair' });
  return { v: 1, id: `builtin-${id}`, name, note, ...look, ...(rest.gameId ? { gameId: rest.gameId } : {}), builtIn: true, createdAt: 0, updatedAt: 0 };
}

export const BUILT_IN_DICE: DiceCollection[] = [
  dice('hearthside', 'Hearthside', 'Warm amber resin with cream numbers. Easy to read on any tray.', {
    material: 'resin', pattern: 'swirl', colors: ['#7c1f14', '#d97a24', '#ffe0a0'], patternSize: 0.7, clarity: 0.22, polish: 0.9,
    ink: '#fff3d6', inkDepth: 0.6, font: 'cinzel',
  }),
  dice(
    'hope-and-fear', 'Hope and Fear', 'A golden sun for Hope, a violet night for Fear.',
    {
      material: 'resin', pattern: 'nebula', colors: ['#2c1b5e', '#7d55dc', '#ffc24d'], patternSize: 0.6, clarity: 0.3, polish: 0.92,
      ink: '#ffe9b3', inkStyle: 'metal', font: 'cinzel', inkDepth: 0.7,
    },
    {
      gameId: 'daggerheart',
      slots: {
        hope: {
          material: 'gem', pattern: 'swirl', colors: ['#f2a41c', '#ffe08a', '#fff8dc'], clarity: 0.62, ink: '#5a2c00', inkStyle: 'paint', outline: '#fff3c9',
          faces: { '12': { '12': icon('sun') } } as DieDesign['faces'], landing: 'sparks', frame: 'line', frameColor: '#fff0b8',
        },
        fear: {
          material: 'gem', pattern: 'smoke', colors: ['#2a1160', '#0d0522', '#c05cff'], clarity: 0.5, ink: '#e9c8ff', inkStyle: 'glow', glow: 0.35,
          faces: { '12': { '12': icon('eclipse') } } as DieDesign['faces'], landing: 'ripple', frame: 'line', frameColor: '#8d4dff',
        },
        advantage: { material: 'resin', pattern: 'swirl', colors: ['#17693f', '#5fd08a', '#e6ffd9'], ink: '#f4ffe9', inkStyle: 'paint' },
        disadvantage: { material: 'resin', pattern: 'smoke', colors: ['#7c1220', '#2a0509', '#ff8a6a'], ink: '#ffe3d6', inkStyle: 'paint' },
      },
    },
  ),
  dice(
    'dusk-blade', 'Dusk Blade', 'Teal evening sky with a peach horizon. A star for the best roll, a skull for the worst.',
    {
      material: 'resin', pattern: 'gradient', colors: ['#0f6f73', '#ff9f73', '#ffe7c2'], patternSize: 0.25, clarity: 0.28, polish: 0.92,
      ink: '#fff7ea', inkDepth: 0.6, font: 'antiqua', outline: '#0b3b44', frame: 'corners', frameColor: '#ffe7c2',
    },
    // The best roll in this game is a 1 on the d12, the worst a 12.
    { gameId: 'twilight-sword', slots: { d12: { faces: { '12': { '1': icon('star'), '12': icon('skull') } } as DieDesign['faces'], landing: 'stars' } } },
  ),
  dice('dragonfire', 'Dragonfire', 'Black rock with fire in the cracks.', {
    material: 'stone', pattern: 'cracks', colors: ['#241c1c', '#3a2a28', '#ff6a1c'], patternSize: 0.55, polish: 0.4, glow: 0.85, ink: '#ffb35a',
    inkStyle: 'glow', inkDepth: 0.75, font: 'pirate', printSize: 1.08, landing: 'sparks', trail: true, faces: crit('dragon'),
  }),
  dice('frost-rune', 'Frost Rune', 'Clear ice with a storm caught inside.', {
    material: 'glass', pattern: 'smoke', colors: ['#d3efff', '#6fb8e8', '#ffffff'], patternSize: 0.6, clarity: 0.86, polish: 0.95, ink: '#0d3a63',
    inkStyle: 'paint', outline: '#eaf8ff', font: 'metamorphous', frame: 'corners', frameColor: '#ffffff', landing: 'frost', faces: crit('snow'),
  }),
  dice('deep-space', 'Deep Space', 'Clouds of violet gas and small bright stars.', {
    material: 'resin', pattern: 'nebula', colors: ['#0b0a24', '#6a2fd0', '#4fd0ff'], patternSize: 0.75, clarity: 0.5, polish: 0.95, glow: 0.3,
    ink: '#f3f0ff', font: 'orbitron', inkDepth: 0.45, landing: 'stars', trail: true, faces: crit('planet'),
  }),
  dice('royal-court', 'Royal Court', 'Polished gold with deep red numbers.', {
    material: 'metal', pattern: 'solid', colors: ['#e8b54a', '#c98f2a', '#fff0b0'], polish: 0.78, ink: '#6e0f1c', inkDepth: 0.85, font: 'decorative',
    frame: 'double', frameColor: '#6e0f1c', edge: 0.12, faces: crit('crown'),
  }),
  dice('folded-steel', 'Folded Steel', 'Forged in many layers, with gold numbers.', {
    material: 'metal', pattern: 'ripples', colors: ['#b4bdc7', '#77828e', '#e2eaf1'], patternSize: 0.6, polish: 0.5, ink: '#ffcf5e', inkStyle: 'metal',
    outline: '#15181c', inkDepth: 0.8, font: 'cinzel', edge: 0.08, faces: crit('swords'),
  }),
  dice('elderwood', 'Elderwood', 'Oiled walnut with burned-in numbers.', {
    material: 'wood', pattern: 'grain', colors: ['#6b3d1c', '#b87a3e', '#2e180a'], patternSize: 0.6, polish: 0.62, ink: '#2a1205', inkDepth: 0.75,
    font: 'almendra', printSize: 1.1, edge: 0.3, outline: '#e2b478', faces: crit('tree'),
  }),
  dice('old-bone', 'Old Bone', 'Carved by hand a very long time ago.', {
    material: 'bone', pattern: 'solid', colors: ['#eadfc4', '#cbb68c', '#6b4a26'], polish: 0.5, ink: '#5b1410', inkDepth: 0.85, font: 'pirate',
    printSize: 1.12, edge: 0.34, faces: crit('skull'), landing: 'dust',
  }),
  dice(
    'crown-jewels', 'Crown Jewels', 'Every die is another stone.',
    {
      material: 'gem', pattern: 'solid', colors: ['#e9f5ff', '#bcdcff', '#ffffff'], clarity: 0.96, polish: 1, ink: '#ffd98a', inkStyle: 'metal',
      outline: '#5b3a08', inkDepth: 0.6, font: 'playfair', edge: 0.05, trim: null,
    },
    {
      slots: {
        d4: { colors: ['#0fa35a', '#0a6b3c', '#c8ffe0'] },
        d6: { colors: ['#d0122e', '#7a0a1a', '#ffd0d0'] },
        d8: { colors: ['#1c4fd8', '#102a80', '#cfe0ff'] },
        d10: { colors: ['#f0a01a', '#a86505', '#fff0c4'], ink: '#fff6dc' },
        tens: { colors: ['#e2661a', '#8d3206', '#ffe0c4'], ink: '#fff6dc' },
        d12: { colors: ['#8c2fd6', '#4d1383', '#eed6ff'] },
        d20: { colors: ['#17b3c9', '#0a6473', '#d8fbff'] },
      },
    },
  ),
  dice('moth-wing', 'Moth Wing', 'Pearl that changes colour as it turns.', {
    material: 'pearl', pattern: 'smoke', colors: ['#f2e4f4', '#b9a4ea', '#ffd9ec'], patternSize: 0.7, clarity: 0, polish: 0.88, ink: '#4b1f66',
    inkDepth: 0.55, font: 'playfair', edge: 0.24, faces: crit('butterfly'), landing: 'petals',
  }),
  dice('night-circuit', 'Night Circuit', 'Light runs through it.', {
    material: 'resin', pattern: 'runes', colors: ['#0d0f1c', '#1b2340', '#2fe6ff'], patternSize: 0.5, clarity: 0, polish: 0.8, glow: 0.8, ink: '#ff4fb8',
    inkStyle: 'glow', font: 'orbitron', edge: 0.06, inkDepth: 0.4, landing: 'ripple', trail: true,
  }),
  dice('serpent', 'Serpent', 'Green scales with a cold shine.', {
    material: 'resin', pattern: 'scales', colors: ['#1c7a45', '#0b3a26', '#c9f27a'], patternSize: 0.45, clarity: 0, polish: 0.78, ink: '#fff6d6',
    outline: '#06180f', inkDepth: 0.6, font: 'gotisch', printSize: 1.12, faces: crit('snake'),
  }),
  dice('candy-shop', 'Candy Shop', 'Stripes of strawberry, mint and cream.', {
    material: 'resin', pattern: 'layers', colors: ['#ff7fa8', '#8fe3cf', '#fff6e8'], patternSize: 0.65, clarity: 0.12, polish: 0.95, ink: '#5b2147',
    outline: '#fffaf2', font: 'bungee', edge: 0.42, inkDepth: 0.4, landing: 'petals', faces: crit('heart'),
  }),
  dice('sea-glass', 'Sea Glass', 'Smoothed by the waves.', {
    material: 'glass', pattern: 'swirl', colors: ['#9fe0cf', '#2f9e95', '#f2fffb'], patternSize: 0.8, clarity: 0.72, polish: 0.62, ink: '#073b3a',
    outline: '#e9fff8', font: 'brush', printSize: 1.12, edge: 0.55, faces: crit('wave'),
  }),
  dice(
    'tavern-ivory', 'Tavern Ivory', 'The classic: black pips on the six-sided dice, plain numbers on the rest.',
    { material: 'resin', pattern: 'solid', colors: ['#f4ead4', '#e6d8b8', '#ffffff'], clarity: 0, polish: 0.72, ink: '#181310', inkDepth: 0.6, font: 'grotesk', edge: 0.3 },
    { slots: { d6: { numerals: 'pips' } } },
  ),
  dice('stormcaller', 'Stormcaller', 'Lightning under a dark blue sky.', {
    material: 'resin', pattern: 'cracks', colors: ['#13204a', '#2f4f9e', '#bfe4ff'], patternSize: 0.75, clarity: 0.2, polish: 0.9, glow: 0.7, ink: '#ffffff',
    font: 'metamorphous', outline: '#0a1230', landing: 'ripple', faces: crit('bolt'),
  }),
  dice('black-letter', 'Black Letter', 'Black glass with red, old-fashioned numbers.', {
    material: 'gem', pattern: 'solid', colors: ['#14121a', '#2a2433', '#ff4a4a'], clarity: 0.12, polish: 1, ink: '#ff3b3b', inkDepth: 0.7, font: 'gotisch',
    printSize: 1.15, edge: 0.05, frame: 'line', frameColor: '#5a1218', faces: crit('raven'),
  }),
  dice('fire-opal', 'Fire Opal', 'Flecks of every colour that move with the light.', {
    material: 'gem', pattern: 'opal', colors: ['#f3ece4', '#cfd9e8', '#ffb07a'], patternSize: 0.5, clarity: 0.18, polish: 0.95, ink: '#2a2140', font: 'cinzel',
    outline: '#fffaf2', inkDepth: 0.5, edge: 0.2, landing: 'stars',
  }),
  dice('golden-dust', 'Golden Dust', 'Clear resin full of gold leaf.', {
    material: 'resin', pattern: 'glitter', colors: ['#1d3a34', '#0f6b58', '#ffd36a'], patternSize: 0.45, clarity: 0.6, polish: 0.95, ink: '#ffe6a6',
    inkStyle: 'metal', font: 'cinzel', outline: '#0a1f1b', trim: null, faces: crit('coin'),
  }),
];

function tray(id: string, name: string, note: string, design: Partial<TrayDesign>, gameId?: string): DiceTray {
  return { v: 1, id: `builtin-${id}`, name, note, design: cleanTray({ ...DEFAULT_TRAY, ...design }), ...(gameId ? { gameId } : {}), builtIn: true, createdAt: 0, updatedAt: 0 };
}

export const BUILT_IN_TRAYS: DiceTray[] = [
  tray('dragon-table', 'Dragon Table', 'Red felt, a gold dragon and dark wood.', {}),
  tray(
    'duality', 'Duality', 'Night sky under glass, with a sun in the middle.',
    {
      shape: 'round', floor: 'stars', floorColor: '#3a2f9e', floorAccent: '#c86bff', shine: 0.55, emblem: icon('sun') as TrayDesign['emblem'], emblemRing: 'rays',
      emblemStyle: 'gold', emblemColor: '#ffc24d', emblemSize: 0.72, rim: 'metal', rimColor: '#4a3f66', rimHeight: 0.3, rimWidth: 0.55, trim: '#ffc24d',
      ornament: 'crystals', ornamentColor: '#a77bff', mood: 'arcane', shafts: 0.55, air: 'stars', bounce: 0.5,
    },
    'daggerheart',
  ),
  tray(
    'dusk-lake', 'Dusk Lake', 'Shallow water in the last light, with fireflies.',
    {
      shape: 'oval', floor: 'water', floorColor: '#1f7f86', floorAccent: '#0d3a48', shine: 0.85, emblem: { kind: 'none' }, emblemRing: 'none', rim: 'marble',
      rimColor: '#efe2d2', rimHeight: 0.2, rimWidth: 0.5, trim: '#ffb787', ornament: 'gems', ornamentColor: '#ff8f6b', mood: 'twilight', shafts: 0.5,
      air: 'fireflies', bounce: 0.35,
    },
    'twilight-sword',
  ),
  tray('candle-crypt', 'Candle Crypt', 'Cold stone and a few candles.', {
    shape: 'coffin', floor: 'stone', floorColor: '#6f6a64', floorAccent: '#3a3f3a', shine: 0.45, emblem: icon('skull') as TrayDesign['emblem'], emblemRing: 'line',
    emblemStyle: 'print', emblemColor: '#1d1b1a', emblemSize: 0.7, rim: 'stone', rimColor: '#7d7870', rimHeight: 0.5, rimWidth: 0.6, trim: null,
    ornament: 'candles', ornamentColor: '#ffb24a', mood: 'moon', shafts: 0.45, air: 'dust', bounce: 0.55,
  }),
  tray('smithy', 'Smithy', 'Hammered iron over a hot fire.', {
    shape: 'hexagon', floor: 'metal', floorColor: '#6a6360', floorAccent: '#7a3a1c', shine: 0.6, emblem: icon('anvil') as TrayDesign['emblem'], emblemRing: 'runes',
    emblemStyle: 'glow', emblemColor: '#ff6a24', emblemSize: 0.75, rim: 'metal', rimColor: '#4c4a4d', rimHeight: 0.45, rimWidth: 0.55, trim: '#c77a3a',
    ornament: 'studs', ornamentColor: '#c77a3a', mood: 'inferno', shafts: 0.6, air: 'embers', bounce: 0.6,
  }),
  tray('winter-court', 'Winter Court', 'Dice slide a long way on this ice.', {
    shape: 'hexagon', floor: 'ice', floorColor: '#bfe3f5', floorAccent: '#5a9cc8', shine: 0.9, emblem: icon('snow') as TrayDesign['emblem'], emblemRing: 'line',
    emblemStyle: 'print', emblemColor: '#ffffff', emblemSize: 0.8, rim: 'crystal', rimColor: '#8cc9ee', rimHeight: 0.3, rimWidth: 0.4, trim: '#e8f4ff',
    ornament: 'crystals', ornamentColor: '#8fd4ff', mood: 'frost', shafts: 0.4, air: 'snow', bounce: 0.45,
  }),
  tray('forest-ring', 'Forest Ring', 'A soft lawn inside a ring of rope.', {
    shape: 'round', floor: 'grass', floorColor: '#5f8f3a', floorAccent: '#2f4a1c', shine: 0, emblem: { kind: 'none' }, emblemRing: 'none', rim: 'wood',
    rimColor: '#7a5230', rimHeight: 0.3, rimWidth: 0.6, trim: null, ornament: 'rope', ornamentColor: '#d9c08a', mood: 'forest', shafts: 0.75, air: 'fireflies',
    bounce: 0.3,
  }),
  tray('ships-chart', "Ship's Chart", 'An old map in a captain’s chest.', {
    shape: 'rectangle', floor: 'parchment', floorColor: '#e8d3a4', floorAccent: '#a8763e', shine: 0.2, emblem: icon('compass') as TrayDesign['emblem'],
    emblemRing: 'rays', emblemStyle: 'print', emblemColor: '#6b2f1a', emblemSize: 0.95, rim: 'wood', rimColor: '#5a3216', rimHeight: 0.4, rimWidth: 0.5,
    trim: '#c9973e', ornament: 'corners', ornamentColor: '#c9973e', mood: 'daylight', shafts: 0.4, air: 'dust', bounce: 0.5,
  }),
  tray('knights-shield', "Knight's Shield", 'Blue velvet, embroidered with a stag.', {
    shape: 'shield', floor: 'velvet', floorColor: '#1b4b8a', floorAccent: '#0a1c3a', shine: 0.3, emblem: icon('stag') as TrayDesign['emblem'], emblemRing: 'line',
    emblemStyle: 'stitch', emblemColor: '#f0dca4', emblemSize: 0.8, rim: 'leather', rimColor: '#6a3a20', rimHeight: 0.35, rimWidth: 0.55, trim: '#e0b95c',
    ornament: 'studs', ornamentColor: '#e0b95c', mood: 'daylight', shafts: 0.35, air: 'dust', bounce: 0.35,
  }),
  tray('moon-temple', 'Moon Temple', 'White marble in moonlight.', {
    shape: 'octagon', floor: 'marble', floorColor: '#dcdfe6', floorAccent: '#8d9ab8', shine: 0.85, emblem: icon('moon') as TrayDesign['emblem'], emblemRing: 'runes',
    emblemStyle: 'gold', emblemColor: '#cfd8ea', emblemSize: 0.85, rim: 'marble', rimColor: '#9aa3ba', rimHeight: 0.3, rimWidth: 0.5, trim: '#cfd8ea',
    ornament: 'runes', ornamentColor: '#7fb4ff', mood: 'moon', shafts: 0.7, air: 'dust', bounce: 0.6,
  }),
  tray('ember-throne', 'Ember Throne', 'Lava under your dice.', {
    shape: 'hexagon', floor: 'lava', floorColor: '#3a231c', floorAccent: '#ff5a14', shine: 0.2, emblem: { kind: 'none' }, emblemRing: 'none', rim: 'stone',
    rimColor: '#4a4348', rimHeight: 0.5, rimWidth: 0.65, trim: null, ornament: 'runes', ornamentColor: '#ff6a24', mood: 'inferno', shafts: 0.5, air: 'embers',
    bounce: 0.45,
  }),
  tray('desert-camp', 'Desert Camp', 'Warm sand. Dice stop where they land.', {
    shape: 'square', floor: 'sand', floorColor: '#dcb67c', floorAccent: '#a8703a', shine: 0, emblem: { kind: 'none' }, emblemRing: 'none', rim: 'bone',
    rimColor: '#e6d6b2', rimHeight: 0.25, rimWidth: 0.5, trim: null, ornament: 'studs', ornamentColor: '#b8843c', mood: 'daylight', shafts: 0.3, air: 'none',
    bounce: 0.25,
  }),
  tray('black-mirror', 'Black Mirror', 'Volcanic glass that shows every die twice.', {
    shape: 'octagon', floor: 'obsidian', floorColor: '#24222b', floorAccent: '#5a2a7a', shine: 1, emblem: icon('triquetra') as TrayDesign['emblem'],
    emblemRing: 'line', emblemStyle: 'glow', emblemColor: '#8a5cff', emblemSize: 0.7, rim: 'metal', rimColor: '#2d2a38', rimHeight: 0.25, rimWidth: 0.4,
    trim: '#8a5cff', ornament: 'none', ornamentColor: '#8a5cff', mood: 'arcane', shafts: 0.5, air: 'none', bounce: 0.55,
  }),
  tray('plain-felt', 'Plain Felt', 'Nothing to distract from the numbers. Best for slower computers.', {
    shape: 'rectangle', floor: 'felt', floorColor: '#2f5d46', floorAccent: '#1b3629', shine: 0, emblem: { kind: 'none' }, emblemRing: 'none', rim: 'leather',
    rimColor: '#3d2a20', rimHeight: 0.25, rimWidth: 0.35, trim: null, ornament: 'none', ornamentColor: '#c9973e', mood: 'daylight', shafts: 0, air: 'none',
    bounce: 0.4,
  }),
];

/** What a game starts with until the player picks something. */
export function starterFor(gameId: string | null | undefined): { collection: string; tray: string } {
  if (gameId === 'daggerheart') return { collection: 'builtin-hope-and-fear', tray: 'builtin-duality' };
  if (gameId === 'twilight-sword') return { collection: 'builtin-dusk-blade', tray: 'builtin-dusk-lake' };
  if (gameId === 'cairn') return { collection: 'builtin-old-bone', tray: 'builtin-forest-ring' };
  if (gameId === 'dungeon-world') return { collection: 'builtin-elderwood', tray: 'builtin-ships-chart' };
  if (gameId === 'basic-fantasy') return { collection: 'builtin-tavern-ivory', tray: 'builtin-knights-shield' };
  return { collection: 'builtin-hearthside', tray: 'builtin-dragon-table' };
}
