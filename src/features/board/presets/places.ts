/** Inns, towns, castles and camps: places where people live. */

import { E, N, S, W, type Sketch } from './sketch';
import type { Preset } from './types';

/** A line of shelves along a north wall. */
const shelves = (s: Sketch, x0: number, x1: number, z: number, rot = S) => {
  for (let x = x0; x <= x1 + 0.01; x += 1.05) s.put('bookshelf', x, z, { rot });
};

export const PLACES: Preset[] = [
  {
    id: 'kettle-and-crow',
    name: 'The Kettle and Crow',
    summary: 'A warm inn with a full taproom, a kitchen, a cellar hatch and a yard behind it.',
    tags: ['tavern', 'inn', 'village', 'interior', 'house', 'festival', 'town'],
    width: 26,
    depth: 20,
    fill: 'grass',
    ambience: { time: 'night', weather: 'clear', table: 'wood', sound: 'tavern' },
    draw(s) {
      s.ground('cobble', s.rect(0, 15, 26, 3)).ground('dirt', s.rect(19, 2, 6, 13)).over(['grass'], 'meadow', s.patches(s.all(), 0.3, 5));
      s.room(3, 5, 11, 9, { floor: 'planks', wall: 'timber' }).room(14, 5, 5, 4, { floor: 'flagstone', wall: 'timber' }).room(14, 9, 5, 5, { floor: 'planks', wall: 'timber' }).room(3, 2, 6, 3, { floor: 'dark-planks', wall: 'timber' }).room(9, 2, 5, 3, { floor: 'dark-planks', wall: 'timber' });
      s.door('h', 8, 14, 'door', { state: 'open' }).door('v', 14, 6).door('v', 14, 11).door('v', 19, 7).door('h', 6, 5).door('h', 11, 5);
      for (const x of [4, 6, 10, 12]) s.door('h', x, 14, 'window');
      s.door('v', 3, 7, 'window').door('v', 3, 11, 'window').door('v', 19, 12, 'window').door('h', 16, 14, 'window').door('h', 5, 2, 'window').door('h', 11, 2, 'window');
      // Taproom
      for (const z of [6.4, 7.4, 8.4]) s.put('bar', 12, z, { rot: W });
      s.each('barrel', [[13.3, 5.6], [13.3, 6.4], [13.4, 7.2]]).each('stool', [[11.1, 6.4], [11.1, 7.5], [11.2, 8.5]]);
      s.put('fireplace', 7.6, 5.45, { rot: S }).put('rug', 7.6, 7, { tint: '#8e2433' });
      s.seats('table', 5, 7.4, E).seats('round-table', 5.2, 11.4).seats('table', 9, 11.6).seats('round-table', 12, 11.6);
      s.put('chandelier', 8.5, 9.8).hang('banner', 13.8, 9.6);
      // Kitchen, store, rooms
      s.put('table', 16.4, 6.8).put('cauldron', 17.9, 5.8).put('fireplace', 16, 5.45, { rot: S }).each('sacks', [[18.2, 8.2]]).put('crate', 14.7, 8.3);
      s.each('crates', [[15, 9.8], [18, 9.7]]).each('barrel', [[17, 13], [17.9, 13.2], [18.3, 12.4]]).put('grate', 16, 12, { label: 'Cellar hatch' }).put('lantern', 16.4, 10.2);
      s.put('bed', 4, 3.1, { rot: S }).put('bed', 7.8, 3.1, { rot: S }).put('chest', 6, 2.4).put('bed', 10, 3.1).put('desk', 12.6, 2.5).put('candles', 12.6, 2.5, { y: 0.7 }).put('wardrobe', 13.5, 3.8, { rot: W });
      // Yard
      s.put('well', 21.6, 11.6).put('cart', 23.6, 4.6, { rot: 0.3 }).each('hay', [[20.4, 3], [21.4, 2.8], [20.8, 3.8]]).put('washing-line', 22, 8.6, { rot: 0.2 }).put('lamp-post', 9.8, 15.4).put('lamp-post', 20, 15.4).put('signpost', 6.6, 15, { label: 'The Kettle and Crow' });
      s.each('oak', [[1.4, 3], [24.6, 13.2]]).scatter(['bush', 'flowers'], s.where((g, x) => (g === 'grass' || g === 'meadow') && (x < 3 || x > 18)), 0.35);
      s.start([8.5, 16.5], [7.5, 16.5], [9.5, 16.8], [6.5, 16.8], [10.5, 16.5]);
    },
  },
  {
    id: 'copperpot-square',
    name: 'Copperpot Square',
    summary: 'Market day: stalls, a fountain, narrow lanes and too many people watching.',
    tags: ['market', 'town', 'city', 'street', 'square', 'festival', 'village', 'merchant'],
    width: 30,
    depth: 24,
    fill: 'cobble',
    ambience: { time: 'day', weather: 'clear', table: 'wood', sound: 'market' },
    draw(s) {
      s.ground('flagstone', s.disc(15, 12, 4.4)).ground('mosaic', s.disc(15, 12, 2.2));
      s.put('fountain', 15.5, 12.5, { scale: 1.2 });
      const houses: [number, number, number, string?][] = [[3, 2.6, S], [8.4, 2.4, S, '#7f6a52'], [21.6, 2.4, S], [27, 2.8, S, '#8c5c4a'], [2.6, 9, E, '#71715f'], [2.6, 15.4, E], [27.4, 9.4, W], [27.4, 16, W, '#7f6a52'], [4, 21.4, N], [9.6, 21.6, N, '#8c5c4a'], [21, 21.6, N], [26.4, 21.2, N, '#71715f']];
      for (const [x, z, rot, tint] of houses) s.put(s.chance(0.6) ? 'house' : 'cottage', x, z, { rot, ...(tint ? { tint } : {}) });
      const stalls: [number, number, number, string][] = [[9, 8, E, '#c2453a'], [9, 11.6, E, '#d99a2b'], [9, 15.2, E, '#3f7f9c'], [21.4, 8.4, W, '#4d8a55'], [21.4, 12, W, '#8a4fa0'], [21.4, 15.6, W, '#c2453a'], [13, 18.4, N, '#d99a2b'], [17.6, 18.4, N, '#4d8a55']];
      for (const [x, z, rot, tint] of stalls) s.put('stall', x, z, { rot, tint });
      s.each('crate', [[10.4, 9.7], [19.8, 10.4], [11.4, 19.2], [19.6, 17.2]]).each('barrel', [[8.4, 9.7], [22.4, 10.2], [8.2, 13.4], [15.3, 19.2]]).each('sacks', [[10.4, 13.6], [20, 14], [16, 19.4]]).put('cart', 13.2, 4.8, { rot: 1.2 }).put('wagon', 18, 4.4, { rot: 1.75 }).put('notice-board', 11.6, 6.4).put('statue', 15, 6.6).put('well', 6.4, 17.8);
      s.each('lamp-post', [[11.2, 8.6], [19.4, 8.6], [11.2, 16], [19.4, 16]]).each('hay', [[24, 5.4], [6, 6]]);
      s.each('blossom-tree', [[6, 12.6], [24.4, 13]]);
      s.start([15, 22.5], [14, 22.5], [16, 22.5], [15, 21.4], [13.4, 21.6]);
    },
  },
  {
    id: 'lantern-row',
    name: 'Lantern Row',
    summary: 'Back streets at night, with open doors, dead ends and a way over the crates.',
    tags: ['city', 'street', 'town', 'night', 'house', 'interior', 'ambush', 'dark'],
    width: 28,
    depth: 22,
    fill: 'cobble',
    ambience: { time: 'night', weather: 'mist', table: 'slate', sound: 'night' },
    draw(s) {
      const house = (x: number, z: number, w: number, d: number, wall: 'brick' | 'timber' | 'stone') => s.room(x, z, w, d, { floor: s.chance(0.5) ? 'planks' : 'dark-planks', wall });
      house(1, 1, 8, 6, 'brick').door('h', 5, 7).door('v', 9, 3, 'window').door('h', 2, 7, 'window').door('h', 7, 7, 'window');
      house(12, 1, 7, 5, 'timber').door('h', 15, 6, 'door', { state: 'locked', dc: 14 }).door('v', 12, 3, 'window').door('h', 13, 6, 'window');
      house(22, 1, 5, 9, 'stone').door('v', 22, 6).door('v', 22, 3, 'window').door('h', 24, 10, 'window');
      house(1, 10, 6, 5, 'timber').door('v', 7, 12).door('h', 3, 10, 'window');
      house(10, 9, 8, 6, 'brick').door('h', 13, 9, 'door', { state: 'open' }).door('v', 18, 12).door('v', 10, 11, 'window').door('h', 16, 15, 'window');
      house(21, 13, 6, 6, 'timber').door('v', 21, 15).door('h', 23, 13, 'window');
      house(1, 18, 9, 3, 'stone').door('h', 6, 18).door('h', 3, 18, 'window');
      s.put('bed', 2, 2.4).put('table', 5.4, 3.6).put('chair', 5, 4.6, { rot: N }).put('wardrobe', 8.4, 5.6, { rot: W }).put('fireplace', 3.8, 1.45);
      s.put('desk', 14, 1.8).put('chest', 17.8, 1.7, { rot: W }).put('rug', 15.6, 3.6).put('bookshelf', 16, 1.3).put('candles', 14, 1.8, { y: 0.7 });
      s.each('crates', [[24.4, 2], [25.6, 2]]).each('barrel', [[26.2, 4], [26.2, 5], [26.3, 6]]).put('table', 24.4, 7.4);
      s.put('bed', 2, 11.4).put('stool', 4.6, 13.4).put('table', 5, 12.2);
      s.put('bar', 11.8, 11, { rot: E }).put('bar', 11.8, 12, { rot: E }).seats('round-table', 15, 11.4).seats('round-table', 14.4, 13.4).put('fireplace', 17.4, 10.6, { rot: W }).put('chandelier', 14.2, 12);
      s.put('forge', 25.8, 14.4, { rot: W }).put('anvil', 23.8, 15.4).put('weapon-rack', 22, 18.5, { rot: N }).put('armour-stand', 24.2, 18);
      s.each('lamp-post', [[10.4, 8], [19.8, 7.6], [8.6, 16.4], [19.4, 16.6]]).put('cart', 20.2, 11, { rot: 0.2 }).each('crate', [[7.7, 8.7], [8.4, 8.4], [18.8, 20.4]]).put('crates', 11.4, 20.4).put('grate', 15, 17).put('washing-line', 20, 3.4, { rot: E }).put('well', 15.4, 18.8).put('notice-board', 9.6, 6.6, { rot: E });
      s.start([20, 20.5], [19, 19.5], [21, 20], [18, 20.6], [20, 19]);
    },
  },
  {
    id: 'hall-of-banners',
    name: 'The Hall of Banners',
    summary: 'A throne on its steps, long tables and a gallery of old victories.',
    tags: ['castle', 'hall', 'feast', 'banquet', 'interior', 'boss', 'throne', 'duel', 'festival'],
    width: 28,
    depth: 22,
    fill: 'void',
    ambience: { time: 'dusk', weather: 'motes', table: 'wood', sound: 'hall' },
    draw(s) {
      s.room(5, 2, 18, 16, { floor: 'checker' }).room(1, 5, 4, 6, { floor: 'planks' }).room(23, 5, 4, 6, { floor: 'planks' }).room(11, 18, 6, 3, { floor: 'flagstone' });
      s.ground('carpet', s.rect(13, 5, 2, 13)).level(s.rect(9, 2, 10, 3), 1).level(s.rect(11, 2, 6, 2), 2).ground('marble', s.rect(9, 2, 10, 3));
      s.door('h', 13, 18, 'gate').door('h', 14, 18, 'gate').door('v', 5, 7).door('v', 23, 7).door('h', 13, 21, 'arch').door('h', 14, 21, 'arch');
      for (const z of [12, 14]) s.door('v', 5, z, 'window').door('v', 23, z, 'window');
      s.put('throne', 14, 2.8).put('banner', 11.4, 2.14).put('banner', 16.6, 2.14).each('brazier', [[10, 4.2], [18, 4.2]]);
      for (const z of [6.6, 9.4, 12.2, 15]) s.put('pillar', 8, z).put('pillar', 20, z);
      for (const z of [8, 11, 14]) s.seats('long-table', 10.6, z, 0, 'bench').seats('long-table', 17.4, z, 0, 'bench');
      s.each('chandelier', [[10.6, 9.4], [17.4, 9.4], [10.6, 14], [17.4, 14]]);
      for (const [x, z] of [[6.4, 2.2], [21.6, 2.2], [5.2, 9.6], [22.8, 9.6], [5.2, 16], [22.8, 16]] as const) s.hang('banner', x, z);
      s.each('armour-stand', [[6, 3.2], [22, 3.2]]).put('statue', 6, 17).put('statue', 22, 17);
      s.put('desk', 2.2, 6).put('bookshelf', 1.4, 8.4, { rot: E }).put('chest', 4, 10, { rot: W }).put('candles', 2.2, 6, { y: 0.7 }).put('bed', 25.6, 6.2).put('wardrobe', 26.6, 8.8, { rot: W }).put('rug', 24.8, 9);
      s.hang('torch', 12, 18.4).hang('torch', 16, 18.4);
      s.start([14, 19.5], [13, 19.5], [15, 19.5], [12.5, 20.4], [15.5, 20.4]);
    },
  },
  {
    id: 'greywall-gate',
    name: 'Greywall Gate',
    summary: 'The castle gate from the wrong side: a moat, a bridge, walls to stand on and siege engines in the mud.',
    tags: ['castle', 'gate', 'wall', 'battlefield', 'defense', 'siege', 'war', 'bridge', 'frontier'],
    width: 32,
    depth: 24,
    fill: 'grass',
    ambience: { time: 'dawn', weather: 'clear', table: 'wood', sound: 'battle' },
    draw(s) {
      s.over(['grass'], 'mud', s.patches(s.all(), 0.4, 5)).over(['grass'], 'dry-grass', s.patches(s.all(), 0.3, 4, 5));
      s.ground('cobble', s.rect(0, 0, 32, 5)).ground('flagstone', s.rect(0, 5, 32, 3)).level(s.rect(0, 5, 32, 3), 4).level(s.rect(14, 5, 4, 3), 0).ground('cobble', s.rect(14, 5, 4, 3));
      const moat = s.rect(0, 9, 32, 3);
      s.ground('deep-water', moat).level(moat, -1).ground('grass', s.rect(0, 8, 32, 1)).ground('cobble', s.rect(14, 8, 4, 1));
      s.level(s.rect(12, 5, 2, 3), 6).level(s.rect(18, 5, 2, 3), 6).level(s.rect(4, 5, 2, 3), 6).level(s.rect(26, 5, 2, 3), 6);
      s.wall([0, 8], [32, 8], 'stone').gap('h', 14, 8, 4).door('h', 15, 8, 'portcullis', { state: 'closed', dc: 18, kind: 'stone' }).door('h', 16, 8, 'portcullis', { state: 'closed', dc: 18, kind: 'stone' }).wall([14, 8], [15, 8], 'stone').wall([17, 8], [18, 8], 'stone');
      s.each('stairs', [[9.5, 4.5], [22.5, 4.5]], { rot: S }).put('ladder', 10.5, 4.9);
      s.put('bridge', 16, 10.5, { scale: 1.55, state: 'down' });
      s.each('standing-torch', [[13.2, 6.4], [18.8, 6.4], [4.9, 6.4], [26.9, 6.4]]).each('ballista', [[8.4, 6.4], [23, 6.4]], { rot: S }).hang('banner', 13, 8.3).hang('banner', 19, 8.3);
      s.each('house', [[4, 2]], { rot: S }).put('house', 27.6, 2, { rot: S, tint: '#71715f' }).put('well', 20.6, 2.4).put('weapon-rack', 11.6, 1.8).each('crates', [[8, 2.4], [22.6, 2.6]]);
      const road = s.along([[16, 12], [16, 16], [15, 20], [16, 25]], 3);
      s.ground('dirt', road);
      s.each('catapult', [[6, 19], [26, 19.4]], { rot: N }).each('spike-barricade', [[11, 15.4], [12.3, 15.6], [19.7, 15.6], [21, 15.4], [9, 17], [23, 17]], { rot: N }).each('pavilion', [[3.4, 15.4]], { tint: '#8e2433', scale: 0.9 }).put('tent', 28.8, 15.4, { rot: W, tint: '#8e2433' });
      s.ground('scorched', s.blob(10, 20.6, 1.6, 0.4)).ground('scorched', s.blob(21.4, 13.6, 1.2, 0.4)).scatter(['rubble', 'bones', 'rock'], s.where((g, _, z) => z > 12 && g !== 'dirt'), 0.13).put('campfire', 5.8, 14.4).put('cart', 24.6, 22, { rot: 0.8 });
      s.start([15.5, 21.5], [14.5, 22], [16.5, 22], [15.5, 22.8], [17.4, 21.4]);
    },
  },
  {
    id: 'wolfjaw-camp',
    name: 'Wolfjaw Camp',
    summary: 'Tents behind sharpened logs, prisoners in cages and one guard who is asleep.',
    tags: ['camp', 'wilderness', 'frontier', 'war', 'bandit', 'ambush', 'forest', 'bonfire', 'prison', 'night'],
    width: 28,
    depth: 22,
    fill: 'forest',
    ambience: { time: 'night', weather: 'clear', table: 'wood', sound: 'night' },
    draw(s) {
      const yard = s.blob(14, 9.6, 8, 0.12);
      s.ground('dirt', yard).over(['dirt'], 'mud', s.patches(s.all(), 0.3, 4)).over(['forest'], 'grass', s.patches(s.all(), 0.36, 5));
      const inside = new Set(yard.map((c) => `${c.x}:${c.z}`));
      for (const c of yard) for (const [dir, x, z, nx, nz] of [['h', c.x, c.z, c.x, c.z - 1], ['h', c.x, c.z + 1, c.x, c.z + 1], ['v', c.x, c.z, c.x - 1, c.z], ['v', c.x + 1, c.z, c.x + 1, c.z]] as const) if (!inside.has(`${nx}:${nz}`)) s.board.walls[`${dir}:${x}:${z}`] = { kind: 'palisade' };
      const south = Math.max(...yard.filter((c) => c.x === 13 || c.x === 14).map((c) => c.z)) + 1;
      s.door('h', 13, south, 'gate', { kind: 'palisade' }).door('h', 14, south, 'gate', { kind: 'palisade' });
      s.put('campfire', 14, 10, { scale: 1.3 }).ring('log', 14, 10, 1.9, 5, { scale: 0.8 }).put('cooking-pot', 12.4, 8.4);
      s.put('pavilion', 14, 4.8, { rot: S, tint: '#5c3a44' }).put('tent', 9, 6.2, { rot: 0.8, tint: '#7a6748' }).put('tent', 19, 6.2, { rot: -0.8, tint: '#7a6748' }).put('tent', 8.4, 11, { rot: E, tint: '#6b5b46' });
      s.each('cage', [[19.6, 11], [19.6, 12.4]], { rot: W }).each('totem', [[11.2, 3.8], [16.8, 3.8]]).put('watchtower', 18, 15).put('weapon-rack', 11, 13.6, { rot: E }).each('crates', [[10.6, 15]]).each('barrel', [[16.4, 13.2], [17, 13.8]]).put('chest', 14, 6.8).each('bedroll', [[10.6, 9.2], [11, 10.6]], { rot: 0.5 }).each('standing-torch', [[12.4, south - 0.6], [15.6, south - 0.6]]);
      s.each('spike-barricade', [[11, south + 1.4], [17, south + 1.4]], { rot: S });
      s.scatter(['pine', 'oak', 'dead-tree'], s.where((g) => g === 'forest' || g === 'grass'), 0.95).scatter(['bush', 'ferns', 'stump'], s.where((g) => g === 'forest'), 0.3).clear(s.along([[14, south], [14, 23]], 3), 0.4);
      s.start([14, 20.6], [13, 20.4], [15, 20.4], [13.4, 21.4], [14.8, 21.4]);
    },
  },
  {
    id: 'crooked-study',
    name: 'The Crooked Study',
    summary: 'The workshop of a wizard who left in a hurry. The circle on the floor is still warm.',
    tags: ['laboratory', 'workshop', 'house', 'interior', 'magic', 'library', 'wizard', 'tower'],
    width: 24,
    depth: 18,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'stars', sound: 'magic' },
    draw(s) {
      s.room(2, 2, 12, 9, { floor: 'dark-planks', wall: 'brick' }).room(14, 2, 8, 6, { floor: 'flagstone', wall: 'brick' }).room(14, 8, 8, 6, { floor: 'astral', wall: 'brick' }).room(6, 11, 8, 5, { floor: 'planks', wall: 'brick' });
      s.door('v', 14, 4).door('v', 14, 9, 'arch').door('h', 9, 11, 'arch').door('h', 9, 16).door('h', 17, 8, 'door', { secret: true, dc: 16 }).door('h', 4, 2, 'window').door('h', 11, 2, 'window');
      shelves(s, 5.6, 10, 2.3);
      s.put('bookshelf', 2.3, 5, { rot: E }).put('bookshelf', 2.3, 6.1, { rot: E }).put('desk', 5, 5.4, { rot: E }).put('chair', 5.9, 5.4, { rot: W }).put('bookpile', 4.8, 4.4).put('bookpile', 6.6, 3.4).put('rug', 8, 7, { tint: '#3d3f7d' }).put('telescope', 12.6, 3.4, { rot: N }).put('fireplace', 2.45, 8.4, { rot: E }).put('armour-stand', 12.8, 9.8, { label: 'It turns its head' }).put('chandelier', 8, 6.4).put('candles', 5, 5.4, { y: 0.7 });
      s.each('potion-table', [[16, 2.6], [18.6, 2.6]]).put('cauldron', 19.6, 5.4).put('potion-table', 21.5, 5, { rot: W }).each('urn', [[15, 6.8], [15.7, 7.2]]).put('cage', 21, 7.2, { scale: 0.8 }).put('slime', 17.4, 5.4);
      s.put('magic-circle', 18, 11, { state: 'glowing' }).put('orb', 15.2, 13).put('floating-crystal', 21, 9).put('rune-stone', 21, 13).put('portal', 18, 8.35, { rot: S, state: 'closed' });
      s.put('table', 9.8, 13.4).put('chair', 9.4, 14.3, { rot: N }).put('wardrobe', 13.6, 14.6, { rot: W }).put('chest', 6.8, 15.4).put('bookpile', 7.2, 12).hang('banner', 12, 11.3).put('lantern', 9.8, 13.4, { y: 0.55 });
      s.start([9.5, 14.8], [8.5, 14.8], [10.6, 14.8], [8, 13.6], [11.4, 13.4]);
    },
  },
  {
    id: 'house-of-pages',
    name: 'The House of Ten Thousand Pages',
    summary: 'A library in two storeys, silent except for something walking between the shelves.',
    tags: ['library', 'interior', 'magic', 'hall', 'house', 'city', 'puzzle'],
    width: 28,
    depth: 20,
    fill: 'void',
    ambience: { time: 'dusk', weather: 'motes', table: 'wood', sound: 'hall' },
    draw(s) {
      s.room(3, 2, 22, 14, { floor: 'planks', wall: 'marble' }).room(11, 16, 6, 3, { floor: 'marble', wall: 'marble' });
      s.level(s.rect(3, 2, 22, 4), 3).level(s.rect(3, 6, 3, 6), 3).level(s.rect(22, 6, 3, 6), 3).ground('carpet', s.rect(13, 7, 2, 9));
      for (const [i, z] of [[2, 6], [1, 7]] as const) s.level(s.rect(12, z, 4, 1), i);
      s.wall([3, 6], [12, 6], 'rail').wall([16, 6], [25, 6], 'rail').wall([6, 6], [6, 12], 'rail').wall([22, 6], [22, 12], 'rail').wall([3, 12], [6, 12], 'rail').wall([22, 12], [25, 12], 'rail');
      s.door('h', 13, 16, 'gate').door('h', 14, 16, 'gate').door('h', 13, 19, 'door').door('v', 3, 14, 'window').door('v', 25, 14, 'window').door('h', 6, 2, 'window').door('h', 21, 2, 'window');
      shelves(s, 8, 12.4, 2.3);
      shelves(s, 15.8, 19.4, 2.3);
      for (const x of [7.6, 10]) for (const z of [8.4, 9.5, 10.6, 11.7, 12.8]) s.put('bookshelf', x, z, { rot: E });
      for (const x of [18, 20.4]) for (const z of [8.4, 9.5, 10.6, 11.7, 12.8]) s.put('bookshelf', x, z, { rot: W });
      s.seats('table', 4.6, 9, E).seats('table', 23.4, 9, E).put('desk', 14, 14.4, { rot: N }).put('candles', 14, 14.4, { y: 0.7 }).each('statue', [[11.6, 7], [16.4, 7]]).put('orb', 14, 3.4).each('chandelier', [[8.8, 14.6], [19.2, 14.6], [14, 9.6]]).each('bookpile', [[12.2, 11], [16, 12.8], [5, 14.4], [22.8, 13.6]]).put('ladder', 8.8, 13.6).put('telescope', 23.6, 3.4);
      s.start([14, 17.5], [13, 17.5], [15, 17.5], [12, 17.6], [16, 17.6]);
    },
  },
  {
    id: 'red-ring',
    name: 'The Red Ring',
    summary: 'An arena with two gates, a crowd above and hooks for things that are let loose.',
    tags: ['arena', 'boss', 'duel', 'courtyard', 'city', 'festival', 'battlefield', 'sand'],
    width: 28,
    depth: 26,
    fill: 'sandstone',
    ambience: { time: 'day', weather: 'clear', table: 'felt', sound: 'crowd' },
    draw(s) {
      const far = (x: number, z: number) => Math.hypot(x + 0.5 - 14, z + 0.5 - 13);
      s.level(s.where((_, x, z) => far(x, z) > 9), 3).level(s.where((_, x, z) => far(x, z) > 10.5), 4).level(s.where((_, x, z) => far(x, z) > 12), 5).ground('void', s.where((_, x, z) => far(x, z) > 13.8));
      s.ground('sand', s.where((_, x, z) => far(x, z) <= 9));
      const aisle = [...s.rect(13, 0, 2, 6), ...s.rect(13, 20, 2, 6)];
      s.level(aisle, 0).ground('flagstone', aisle);
      s.door('h', 13, 5, 'portcullis', { kind: 'sandstone' }).door('h', 14, 5, 'portcullis', { kind: 'sandstone' }).door('h', 13, 21, 'portcullis', { kind: 'sandstone' }).door('h', 14, 21, 'portcullis', { kind: 'sandstone' });
      s.ring('pillar', 14, 13, 5.4, 4, { from: Math.PI / 4 }).ring('banner', 14, 13, 9.02, 8, { from: 0.39 }).ring('standing-torch', 14, 13, 9.7, 8, { from: 0 });
      s.each('spikes', [[8.5, 13.5], [19.5, 13.5]], { state: 'armed' }).put('weapon-rack', 10.6, 6.6, { rot: 0.5 }).put('weapon-rack', 17.4, 19.4, { rot: 3.6 }).each('blood', [[12, 15], [16.4, 11], [13.4, 10]]).put('bones', 18.6, 16.4).put('broken-pillar', 10, 16.6);
      s.put('throne', 14, 1.4, { y: 0 }).seats('long-table', 3.4, 13, E, 'bench').seats('long-table', 24.6, 13, E, 'bench');
      s.scatter(['rock'], s.where((g) => g === 'sand'), 0.05);
      s.start([14, 22.6], [13.4, 23.4], [14.6, 23.4], [13.4, 24.4], [14.6, 24.4]);
    },
  },
  {
    id: 'merry-cutlass',
    name: 'The Merry Cutlass',
    summary: 'The deck of a ship under full sail, with nowhere to run but the rigging.',
    tags: ['ship', 'sea', 'water', 'pirate', 'coast', 'duel', 'travel'],
    width: 32,
    depth: 16,
    fill: 'deep-water',
    ambience: { time: 'day', weather: 'clear', table: 'sea', sound: 'sea' },
    draw(s) {
      const half = (x: number) => (x < 4 ? 0 : x < 24 ? 3.2 : Math.max(0, 3.2 - (x - 24) * 0.62));
      const deck = s.where((_, x, z) => x >= 4 && x < 29 && Math.abs(z + 0.5 - 8) <= half(x + 0.5));
      s.ground('planks', deck).level(deck, 3).level(s.minus(deck, s.rect(9, 0, 23, 16)), 5).level(s.minus(deck, s.rect(0, 0, 25, 16)), 4);
      const on = new Set(deck.map((c) => `${c.x}:${c.z}`));
      for (const c of deck) for (const [dir, x, z, nx, nz] of [['h', c.x, c.z, c.x, c.z - 1], ['h', c.x, c.z + 1, c.x, c.z + 1], ['v', c.x, c.z, c.x - 1, c.z], ['v', c.x + 1, c.z, c.x + 1, c.z]] as const) if (!on.has(`${nx}:${nz}`)) s.board.walls[`${dir}:${x}:${z}`] = { kind: 'rail' };
      s.put('mast', 14, 8).put('mast', 21.4, 8, { scale: 0.85 }).put('mast', 7.4, 8, { scale: 0.7 }).put('ships-wheel', 5.4, 8, { rot: W }).each('stairs', [[9.5, 6], [9.5, 10]], { rot: W });
      for (const x of [12, 16.4, 19]) s.put('cannon', x, 5.6, { rot: N }).put('cannon', x, 10.4, { rot: S });
      s.put('grate', 17.4, 8, { label: 'Hatch to the hold', scale: 1.3 }).put('crates', 11, 8.6).each('barrel', [[10.6, 6.2], [11.3, 6], [23, 9.6]]).each('rope-coil', [[12.8, 9.6], [22.6, 6.6], [26, 8.6]]).put('lantern', 5, 6.4).put('lantern', 5, 9.6).put('chest', 6.4, 10.2, { rot: N }).put('anchor', 25.6, 7.2);
      s.put('rowboat', 15, 13.6, { rot: E }).each('rock', [[28, 2.4], [2, 13]], { scale: 1.6 });
      s.start([13, 8.8], [12.4, 7.4], [15.4, 7.2], [15.4, 9], [16, 6.4]);
    },
  },
  {
    id: 'long-quiet',
    name: 'The Long Quiet',
    summary: 'A prison below the keep: cells, a guard room and a tunnel that is not on the plans.',
    tags: ['prison', 'dungeon', 'guard', 'castle', 'corridor', 'underground', 'interior', 'city'],
    width: 28,
    depth: 20,
    fill: 'void',
    ambience: { time: 'underground', weather: 'clear', table: 'slate', sound: 'dungeon' },
    draw(s) {
      s.room(2, 8, 20, 3, { floor: 'flagstone' });
      for (const [i, x] of [2, 6, 10, 14, 18].entries()) {
        s.room(x, 4, 4, 4, { floor: 'flagstone' }).wall([x, 8], [x + 4, 8], 'bars').door('h', x + 1, 8, 'gate', { kind: 'bars', state: i === 2 ? 'open' : 'locked', dc: 15 });
        s.put('bedroll', x + 0.8, 5.2).hang('chains', x + 2.8, 4.2);
        if (i % 2) s.put('bones', x + 2.6, 6.6);
      }
      for (const x of [2, 6, 10]) s.room(x, 11, 4, 4, { floor: 'flagstone' }).wall([x, 11], [x + 4, 11], 'bars').door('h', x + 2, 11, 'gate', { kind: 'bars', state: 'locked', dc: 15 }).put('bedroll', x + 0.8, 13.6);
      s.room(22, 5, 5, 8, { floor: 'planks' }).door('v', 22, 9).room(14, 11, 8, 6, { floor: 'flagstone' }).door('h', 17, 11, 'door').door('h', 24, 13, 'door').room(22, 13, 5, 5, { floor: 'flagstone' });
      s.seats('table', 24.6, 8).put('weapon-rack', 26.6, 6.6, { rot: W }).put('chest', 26.4, 11.4, { rot: W }).put('fireplace', 24.4, 5.45).put('lantern', 24.6, 8, { y: 0.55 });
      s.put('rack', 17, 14.4).put('cage', 20.8, 12.2).put('brazier', 15.2, 12.4).put('table', 20.4, 16, { rot: 0 }).hang('chains', 15, 16.8).put('blood', 17.6, 15.6);
      s.put('stairs', 25.5, 17.5, { rot: N }).each('barrel', [[22.8, 13.8], [23.4, 14.4]]);
      for (const x of [4, 12, 20]) s.hang('torch', x, 10.8);
      s.plan(s.along([[2, 6], [0.8, 8], [1, 15], [6, 18], [13, 18.4]], 1.3), 'dirt', 'cave').door('v', 2, 6, 'arch', { secret: true, dc: 17 });
      s.start([24.5, 15.5], [23.5, 16], [25.5, 15], [24.5, 16.6], [23.4, 15]);
    },
  },
  {
    id: 'stopped-mill',
    name: 'The Stopped Mill',
    summary: 'A water mill that nobody has heard for a week, and the cellar underneath it.',
    tags: ['mill', 'river', 'cellar', 'house', 'water', 'farm', 'village', 'interior', 'underground'],
    width: 34,
    depth: 22,
    fill: 'grass',
    ambience: { time: 'dusk', weather: 'mist', table: 'wood', sound: 'meadow' },
    draw(s) {
      s.over(['grass'], 'meadow', s.patches(s.rect(0, 0, 21, 22), 0.35, 5));
      const river = s.along([[2.6, -1], [3.4, 6], [2.8, 12], [4.4, 17], [3.6, 23]], 3.2, 0.12);
      const path = s.along([[21, 19], [15, 18.4], [11.6, 15.6], [11.4, 13.4]], 1.8, 0.1);
      s.over(['grass', 'meadow'], 'mud', s.along([[2.6, -1], [3.4, 6], [2.8, 12], [4.4, 17], [3.6, 23]], 4.8, 0.2)).ground('shallows', river).ground('deep-water', s.along([[2.6, -1], [3.4, 6], [2.8, 12], [4.4, 17], [3.6, 23]], 1.4)).level(river, 0);
      s.over(['grass', 'meadow'], 'dirt', path);
      // The mill: grinding room, store and a small room for the miller.
      s.room(6, 4, 8, 9, { floor: 'planks', wall: 'timber' }).room(14, 4, 4, 5, { floor: 'dark-planks', wall: 'timber' });
      s.door('h', 11, 13, 'door', { state: 'open' }).door('v', 14, 6).door('v', 6, 6, 'window').door('v', 6, 10, 'window').door('h', 8, 4, 'window').door('h', 15, 4, 'window').door('v', 18, 6, 'window');
      s.put('ships-wheel', 5.1, 8.4, { rot: E, scale: 2, label: 'The mill wheel' }).put('stone-bridge', 3.6, 16, { rot: E });
      s.put('well', 9.6, 8.2, { label: 'The millstones' }).each('sacks', [[7, 5], [8, 4.8], [7.2, 6]]).each('crates', [[12.8, 5], [13, 6.2]]).put('ladder', 12.8, 8.4, { rot: W }).put('stairs-down', 7.2, 11.6, { rot: N, label: 'Down to the cellar' }).put('lever', 7, 9.8, { label: 'Lets the water in' }).put('barrel', 13.2, 11.8).put('lantern', 12.6, 12.2, { state: 'out' });
      s.put('bed', 16.9, 5, { rot: S }).put('chest', 15, 4.8).put('table', 15.6, 7.6).put('stool', 16.6, 7.8).put('candles', 15.6, 7.6, { y: 0.7, state: 'out' });
      s.put('cart', 16, 13.4, { rot: 0.6 }).each('hay', [[18.6, 11], [19.4, 11.6]]).each('sacks', [[14.6, 14.4]]).put('washing-line', 17, 16.6, { rot: 0.2 }).put('rowboat', 5.6, 19.6, { rot: 0.4 });
      s.each('willow', [[7, 1.6], [6.8, 15.8]]).each('oak', [[18.6, 2.2], [12, 20.4]]).scatter(['bush', 'tall-grass', 'flowers'], s.where((g, x) => (g === 'grass' || g === 'meadow') && x < 21), 0.3).clear(path, 0.4);
      // The cellar, drawn beside the house because it lies below it.
      s.ground('void', s.rect(21, 0, 13, 22));
      s.room(23, 3, 9, 6, { floor: 'flagstone', wall: 'stone' }).room(25, 9, 3, 4, { floor: 'dirt', wall: 'cave' }).plan(s.minus(s.blob(27, 16.4, 4, 0.3), s.rect(25, 9, 3, 4)), 'cave', 'cave').door('h', 26, 9, 'arch').gap('h', 25, 13, 3);
      s.put('stairs', 24, 4, { rot: S, label: 'Up to the mill' }).each('barrel', [[31, 4], [31.2, 5], [30.2, 3.8]]).each('crates', [[31, 7.8]]).each('sacks', [[24, 7.8], [25.2, 8]]).put('web', 23.6, 3.6).put('rubble', 27.8, 8.4).put('lantern', 28, 4, { state: 'lit' });
      s.put('eggs', 28.6, 17.6).put('bones', 25.4, 16).put('mushrooms', 26, 18.6).scatter(['rubble', 'bones'], s.where((g, x) => g === 'cave' && x > 21), 0.16);
      s.pin(26.5, 9.4, 'A broken wall', { icon: 'door', notes: 'Something dug its way in from the other side.' });
      s.start([18.6, 18.8], [17.6, 19.4], [19.6, 18.6], [16.8, 18.6], [18.4, 20]);
    },
  },
  {
    id: 'last-hearth',
    name: 'The Last Hearth',
    summary: 'A small inn high in the mountains. The door is snowed in and the wood is running out.',
    tags: ['inn', 'hut', 'snow', 'tavern', 'mountain', 'winter', 'house', 'village', 'interior'],
    width: 28,
    depth: 22,
    fill: 'snow',
    ambience: { time: 'night', weather: 'snow', table: 'slate', sound: 'wind' },
    draw(s) {
      s.hill(3, 3, 5, 5, 0.3).hill(25, 2.6, 5, 6, 0.3).hill(26, 19, 3.6, 2, 0.3);
      const path = s.along([[-1, 18.6], [7, 18], [13, 17.4], [20, 19], [29, 17.6]], 2, 0.15);
      s.over(['snow'], 'gravel', path);
      s.level(s.rect(6, 5, 16, 12), 0).room(8, 6, 9, 8, { floor: 'planks', wall: 'wood' }).room(17, 6, 4, 4, { floor: 'dark-planks', wall: 'wood' }).room(17, 10, 4, 4, { floor: 'dark-planks', wall: 'wood' });
      s.door('h', 12, 14).door('v', 17, 8).door('v', 17, 12).door('h', 9, 14, 'window').door('h', 15, 14, 'window').door('v', 8, 9, 'window').door('v', 21, 8, 'window').door('v', 21, 12, 'window');
      s.put('fireplace', 12.5, 6.45, { rot: S, state: 'lit' }).put('rug', 12.5, 8.2, { tint: '#7a3b2c' }).seats('round-table', 10, 11.6).seats('table', 14.6, 11.4).each('bar', [[9.4, 7.4]], { rot: E }).each('barrel', [[8.6, 6.6], [8.6, 8.6]]).put('bench', 14.8, 7.6, { rot: W }).put('chandelier', 12.4, 10.2).hang('tapestry', 16.8, 9.4);
      s.put('bed', 18.2, 7, { rot: S }).put('bed', 20.2, 7, { rot: S }).put('chest', 18.4, 9.2).put('bed', 18.2, 11, { rot: S }).put('wardrobe', 20.4, 13.2, { rot: W }).put('candles', 19.4, 6.6);
      s.each('log', [[22.4, 11.2], [22.8, 12], [22.4, 12.8]]).put('stump', 23.6, 13.4, { label: 'The axe is gone' }).put('hut', 4.8, 12.4, { rot: E, label: 'The stable' }).put('signpost', 11, 16.6, { label: 'The Last Hearth' }).put('wagon', 7, 15.6, { rot: 0.4, label: 'Snowed in' }).put('lamp-post', 14.4, 15.4).put('shrine', 24.6, 15.4, { rot: W });
      s.scatter(['snow-pine', 'snow-pine', 'rock'], s.where((g, x, z) => g === 'snow' && (z < 5 || z > 20 || x < 3 || x > 24)), 0.5).clear(path, 0.5).each('icicles', [[8.4, 14.6], [20.6, 14.6]]);
      s.start([2, 18.4], [1.2, 17.6], [3, 17.8], [1.4, 19.2], [3.2, 19]);
    },
  },
];
