/** Boards that are made anew each time. */
import type { Preset } from '../presets/types';
import { drawDungeon } from './dungeon';
import { drawCave, drawForest, drawVillage } from './wild';

export const MAKERS: Preset[] = [
  {
    id: 'maker-dungeon',
    name: 'A dungeon',
    summary: 'About ten rooms with corridors, locked and secret doors, traps, and a last room that is hard to reach.',
    tags: ['dungeon', 'corridor', 'trap', 'underground', 'vault', 'prison', 'ruin'],
    width: 38,
    depth: 28,
    fill: 'void',
    ambience: { time: 'underground', weather: 'clear', table: 'slate', sound: 'dungeon' },
    draw: (s) => drawDungeon(s, 10, { floor: 'flagstone', hall: 'cobble', wall: 'stone' }),
  },
  {
    id: 'maker-crypt',
    name: 'A small crypt',
    summary: 'Five or so rooms under the ground, enough for one evening.',
    tags: ['crypt', 'tomb', 'undead', 'catacombs', 'underground', 'dungeon'],
    width: 26,
    depth: 20,
    fill: 'void',
    ambience: { time: 'underground', weather: 'mist', table: 'slate', sound: 'dungeon' },
    draw: (s) => drawDungeon(s, 5, { floor: 'brick', hall: 'flagstone', wall: 'brick' }),
  },
  {
    id: 'maker-cave',
    name: 'A cave',
    summary: 'Hollows and tunnels with a pool, glowing mushrooms and something at the far end.',
    tags: ['cave', 'cavern', 'tunnel', 'underground', 'mine', 'grotto', 'mushroom'],
    width: 34,
    depth: 26,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'slate', sound: 'dungeon' },
    draw: drawCave,
  },
  {
    id: 'maker-forest',
    name: 'A piece of forest',
    summary: 'A path through the trees to a glade, where a camp, a ruin, a stone circle or a den waits.',
    tags: ['forest', 'wood', 'trees', 'wilderness', 'clearing', 'path', 'nature', 'ambush'],
    width: 32,
    depth: 24,
    fill: 'forest',
    ambience: { time: 'day', weather: 'leaves', table: 'wood', sound: 'forest' },
    draw: drawForest,
  },
  {
    id: 'maker-village',
    name: 'A village',
    summary: 'Houses along a road, a square with a well, gardens and fields behind.',
    tags: ['village', 'town', 'street', 'square', 'farm', 'market', 'road'],
    width: 36,
    depth: 28,
    fill: 'grass',
    ambience: { time: 'day', weather: 'clear', table: 'wood', sound: 'market' },
    draw: drawVillage,
  },
];
