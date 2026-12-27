/** Dungeons, caves, tombs and places that should not be. */

import { E, N, S, W } from './sketch';
import type { Preset } from './types';

export const DEPTHS: Preset[] = [
  {
    id: 'ember-king',
    name: 'Halls of the Ember King',
    summary: 'A dungeon of six rooms with a trapped corridor, a hidden vault and a throne beside the fire.',
    tags: ['dungeon', 'corridor', 'trap', 'boss', 'ruin', 'lava', 'underground', 'castle', 'temple'],
    width: 34,
    depth: 24,
    fill: 'void',
    ambience: { time: 'underground', weather: 'embers', table: 'slate', sound: 'dungeon' },
    draw(s) {
      s.room(2, 16, 8, 6, { floor: 'flagstone' }).room(10, 18, 5, 2, { floor: 'flagstone' }).room(15, 15, 8, 7, { floor: 'flagstone' }).room(18, 10, 2, 5, { floor: 'flagstone' }).room(3, 4, 9, 7, { floor: 'flagstone' }).room(5, 11, 2, 5, { floor: 'flagstone' }).room(12, 7, 6, 2, { floor: 'flagstone' }).room(18, 2, 13, 8, { floor: 'marble' }).room(26, 13, 6, 6, { floor: 'flagstone' });
      s.door('v', 10, 18).door('v', 15, 18, 'arch').door('h', 18, 15).door('h', 18, 10, 'portcullis', { state: 'closed', dc: 15 }).door('h', 5, 16, 'arch').door('h', 5, 11).door('v', 12, 7).door('v', 18, 7, 'door', { state: 'locked', dc: 15 }).door('h', 28, 13, 'door', { secret: true, dc: 17 }).room(28, 10, 1, 3, { floor: 'flagstone' }).door('h', 28, 10, 'door').door('h', 28, 13, 'door', { secret: true, dc: 17 });
      s.level(s.rect(22, 2, 5, 3), 1).level(s.rect(23, 2, 3, 2), 2).put('throne', 24.5, 2.8).each('brazier', [[21.4, 4.6], [27.6, 4.6]]);
      const fire = [...s.blob(20, 7.6, 1.3, 0.3), ...s.blob(29, 6, 1.6, 0.3)];
      s.ground('lava', fire).level(fire, -1);
      s.each('pillar', [[21.5, 7.5], [27.5, 7.5], [17, 17], [21, 17], [17, 20], [21, 20]]);
      for (const [x, z] of [[4, 16.3], [8, 16.3], [18.2, 15.2], [22.6, 18.6], [5, 4.3], [10, 4.3], [22, 2.2], [27, 2.2], [31.8, 15]] as const) s.hang('torch', x, z);
      s.each('spikes', [[11.5, 18.5], [12.5, 19.5], [13.5, 18.5]]).put('pressure-plate', 14.5, 8.5).hang('arrow-trap', 14.5, 7.2);
      s.put('stairs', 2.5, 20.5, { rot: E }).put('rubble', 8.6, 20.6).put('broken-pillar', 4.6, 18.4).put('banner', 24.5, 2.14);
      s.each('sarcophagus', [[4.4, 6.4], [4.4, 9], [10.6, 6.4]], { rot: E }).put('web', 11.4, 10.4).put('bones', 8, 8).put('statue', 7.5, 5.2).put('urn', 11.2, 4.8).put('urn', 3.6, 10.4);
      s.each('gold-pile', [[27.6, 14.6], [30.6, 15.4], [28.2, 17.6]]).put('chest', 29.5, 13.8).put('chest', 31.2, 17.4, { rot: W }).put('relic', 29, 16.2).put('gems', 30.4, 17.8);
      s.put('magic-circle', 19, 18.5, { state: 'dormant' }).put('blood', 19.4, 12.8).put('chains', 16, 21.8);
      s.start([4.5, 20], [3.5, 19.5], [5.5, 19.5], [4.5, 18.6], [6.4, 20.4]);
      s.pin(12.5, 19, 'Spikes', { icon: 'danger', color: '#ff6b5e', notes: 'The floor tiles sink. Somebody who looks closely sees the holes.' });
    },
  },
  {
    id: 'quiet-kings',
    name: 'Crypt of the Quiet Kings',
    summary: 'Three kings lie here and a fourth coffin is open. Cold candles, narrow stairs, a secret door.',
    tags: ['crypt', 'undead', 'graveyard', 'tomb', 'dungeon', 'underground', 'temple', 'cemetery'],
    width: 28,
    depth: 22,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'slate', sound: 'crypt' },
    draw(s) {
      s.room(10, 15, 8, 5, { floor: 'flagstone' }).room(13, 11, 2, 4, { floor: 'flagstone' }).room(7, 2, 14, 9, { floor: 'marble' }).room(2, 4, 5, 6, { floor: 'flagstone' }).room(21, 4, 5, 6, { floor: 'flagstone' }).room(20, 12, 6, 6, { floor: 'flagstone' });
      s.door('h', 13, 15, 'gate').door('h', 14, 15, 'gate').door('h', 13, 11, 'arch').door('h', 14, 11, 'arch').door('v', 7, 7).door('v', 21, 7).room(22, 10, 2, 2, { floor: 'flagstone' }).door('h', 23, 10, 'door', { secret: true, dc: 16 }).door('h', 22, 12, 'arch').door('h', 13, 20, 'arch').door('h', 14, 20, 'arch');
      s.level(s.rect(12, 2, 4, 3), 1);
      s.put('sarcophagus', 14, 3.4, { state: 'closed', label: 'The first king' }).put('sarcophagus', 9.6, 5, { rot: 0.3 }).put('sarcophagus', 18.4, 5, { rot: -0.3 }).put('coffin', 14, 7.4, { state: 'open', label: 'Empty' });
      s.each('pillar', [[9, 8.6], [19, 8.6], [11.4, 4], [16.6, 4]]).each('angel-statue', [[8, 2.8], [20, 2.8]]).each('candles', [[12.6, 4.6], [15.4, 4.6], [12.8, 8.6], [15.2, 8.6]]).put('brazier', 11, 16.4).put('brazier', 17, 16.4);
      s.each('coffin', [[3, 5.4], [3, 7], [3, 8.6], [5.6, 5.4]], { rot: E }).put('web', 5.6, 9.2).put('skull-pile', 6, 4.6).each('coffin', [[25, 5.4], [25, 7], [22.6, 9]], { rot: W }).put('open-grave', 23.8, 6);
      s.put('chest', 25, 13).put('gold-pile', 24, 16.6).each('urn', [[21, 17.2], [21.8, 17.4], [25.4, 17.2]]).put('sword-in-stone', 22.8, 14.8);
      s.each('statue', [[10.6, 19.2], [17.4, 19.2]], { rot: N }).put('rubble', 16.4, 18).scatter(['bones', 'rubble'], s.where((g) => g === 'flagstone'), 0.12);
      for (const [x, z] of [[8.4, 10.8], [19.6, 10.8], [12, 15.2], [16, 15.2], [23, 12.2]] as const) s.hang('torch', x, z, { state: s.chance(0.5) ? 'lit' : 'out' });
      s.start([14, 18.6], [13, 18.4], [15, 18.4], [12, 17.6], [16, 17.4]);
    },
  },
  {
    id: 'crow-hill',
    name: 'Crow Hill',
    summary: 'A graveyard on a windy hill, a ruined chapel and one grave that was opened from below.',
    tags: ['graveyard', 'cemetery', 'undead', 'night', 'crypt', 'village', 'ruin', 'haunted'],
    width: 30,
    depth: 24,
    fill: 'dry-grass',
    ambience: { time: 'night', weather: 'mist', table: 'slate', sound: 'night' },
    draw(s) {
      s.over(['dry-grass'], 'moss', s.patches(s.all(), 0.36, 5)).roll(1, 9).hill(22, 7, 6, 3, 0.15);
      const path = s.along([[14.6, 25], [14.6, 19], [15, 13], [20, 9.6]], 1.8, 0.1);
      s.ground('gravel', path);
      s.fence(3, 4, 24, 16, 'bars').door('h', 14, 20, 'gate', { kind: 'bars', state: 'open' });
      const chapel = s.rect(19, 4, 7, 6);
      s.level(chapel, 3).ground('flagstone', chapel).fence(19, 4, 7, 6, 'stone').gap('h', 21, 10).gap('v', 26, 6, 2).door('v', 19, 8, 'arch', { kind: 'stone' });
      for (const key of ['h:20:4', 'h:24:10', 'h:23:10', 'h:21:4']) s.board.walls[key] = { kind: 'ruin' };
      s.put('altar', 22.6, 5).put('tapestry', 22.6, 4.2).put('bench', 21.4, 7.6, { rot: S }).put('bench', 23.8, 7.6, { rot: 0.4 }).put('bell', 25.2, 8.8, { rot: 0.8, label: 'The bell fell' }).put('candles', 22.6, 5, { y: 0.75 }).put('rubble', 25.6, 5);
      for (let z = 6; z < 18; z += 2.4)
        for (let x = 5; x < 13; x += 2) s.put(s.chance(0.68) ? 'gravestone' : 'grave-cross', x + s.between(-0.2, 0.2), z + s.between(-0.2, 0.2), { rot: s.between(-0.14, 0.14) });
      for (let z = 13; z < 18; z += 2.4) for (let x = 18; x < 25; x += 2) s.put('gravestone', x + s.between(-0.2, 0.2), z + s.between(-0.2, 0.2), { rot: s.between(-0.14, 0.14) });
      s.put('open-grave', 9, 11.6).put('open-grave', 22, 16.4, { label: 'Opened from below' }).put('crypt', 5.4, 17.2, { rot: E }).each('lantern', [[15.8, 18.6], [13.6, 12.6]]).put('coffin', 10.6, 11.8, { rot: 0.7, state: 'open' }).put('shrine', 16.8, 13.8, { rot: W });
      s.each('dead-tree', [[4.4, 5.4], [16.6, 6], [26, 14], [12.4, 21.4], [1.6, 11], [28.4, 20]]).scatter(['dead-tree', 'bush', 'rock'], s.where((g, x, z) => (g === 'dry-grass' || g === 'moss') && (x < 3 || x > 27 || z > 20 || z < 4)), 0.35).clear(path, 0.3);
      s.start([14.6, 22], [13.6, 22.6], [15.6, 22.6], [14, 23.4], [15.4, 21.4]);
    },
  },
  {
    id: 'glimmer-hollow',
    name: 'Glimmer Hollow',
    summary: 'A cave where the crystals and the mushrooms give the light. The pool is deeper than it looks.',
    tags: ['cave', 'mine', 'underground', 'mushroom', 'tunnel', 'crystal', 'water', 'nature', 'magic'],
    width: 32,
    depth: 24,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'slate', sound: 'cave' },
    draw(s) {
      const halls = [...s.blob(6, 18, 4, 0.3), ...s.blob(15.4, 12.4, 6.4, 0.3), ...s.blob(26, 6.6, 4.6, 0.3), ...s.blob(6, 6, 3.6, 0.35), ...s.blob(26, 18.6, 3.8, 0.3), ...s.along([[6, 18], [11, 15]], 2.6, 0.3), ...s.along([[19, 10], [24, 7.4]], 2.4, 0.3), ...s.along([[7, 7], [12, 9.6]], 2, 0.3), ...s.along([[19, 15], [24, 18]], 2.2, 0.3), ...s.along([[26, 9.4], [27.4, 13], [26.4, 16.4]], 1.6)];
      s.plan(halls, 'cave', 'cave');
      s.over(['cave'], 'moss', s.patches(s.all(), 0.34, 5)).over(['cave', 'moss'], 'fungus', s.blob(6, 6, 3.4, 0.3));
      const pool = s.blob(15.6, 13, 2.9, 0.3);
      s.ground('shallows', pool).ground('deep-water', s.blob(15.8, 13.2, 1.6, 0.3)).level(pool, -1);
      s.level(s.blob(26, 5.6, 2.8, 0.2), 1).over(['cave', 'moss'], 'crystal', s.blob(26.6, 5, 2.4, 0.3));
      s.scatter(['giant-mushroom', 'mushrooms'], s.where((g) => g === 'fungus'), 0.7).scatter(['stalagmites', 'rock'], s.where((g) => g === 'cave'), 0.26).scatter(['mushrooms', 'ferns'], s.where((g) => g === 'moss'), 0.24);
      s.each('crystals', [[27.6, 3.6], [24.4, 4.2], [28.6, 6.4], [12.2, 8.6], [19.8, 15.4]]).put('floating-crystal', 26.2, 5.4).put('eggs', 26.6, 19.6, { label: 'Something laid these' }).put('web', 28, 18).put('bones', 24.8, 19.8).put('skull-pile', 27.6, 20.4).put('chest', 4.6, 4.4, { hidden: true }).each('giant-mushroom', [[18.6, 9.4], [11, 16.4]], { scale: 1.2 });
      s.clear(s.blob(5.6, 18.6, 2.4, 0.1), 0.1);
      s.put('campfire', 6, 16.6, { state: 'out' });
      s.start([5, 19], [6, 19.4], [4.4, 18], [6.8, 18.4], [5.6, 17.8]);
    },
  },
  {
    id: 'copper-dig',
    name: 'The Old Copper Dig',
    summary: 'Tunnels held up by old beams, carts full of ore and a shaft that goes on in the dark.',
    tags: ['mine', 'tunnel', 'cave', 'underground', 'dungeon', 'workshop', 'corridor'],
    width: 32,
    depth: 22,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'wood', sound: 'cave' },
    draw(s) {
      const main = s.along([[1, 17], [8, 16], [14, 12], [21, 11], [30, 12]], 3, 0.15);
      const rooms = [...s.blob(9, 6, 3.6, 0.25), ...s.blob(24, 5, 3.4, 0.25), ...s.blob(20, 17.6, 3.4, 0.25), ...s.blob(28, 13, 2.8, 0.25)];
      s.plan([...main, ...rooms, ...s.along([[11, 13.6], [9, 8]], 2), ...s.along([[22, 11], [24, 7]], 2), ...s.along([[17, 11.6], [19.4, 15.4]], 2)], 'dirt', 'cave');
      s.over(['dirt'], 'gravel', s.along([[1, 17], [8, 16], [14, 12], [21, 11], [30, 12]], 1.1));
      const shaft = s.blob(25.6, 4.6, 1.5, 0.1);
      s.ground('void', shaft);
      for (const [x, z, rot] of [[4, 16.6, 0], [10.6, 14.2, 0.5], [17.6, 11.2, 0.1], [23.6, 11.4, -0.1]] as const) s.put('stone-arch', x, z, { rot: rot + Math.PI / 2, scale: 0.95, tint: '#7a5636' });
      s.each('cart', [[6.6, 15.8], [15.2, 12.4]], { rot: 1.3 }).put('cart', 21.8, 16.4, { rot: 0.4 }).each('crates', [[8, 3.6], [10.8, 4.4]]).each('barrel', [[6.8, 5], [7.2, 6]]).each('lantern', [[8.6, 6.4], [12.4, 14], [19.8, 12.4], [27.4, 14.8], [22.8, 6]]).put('table', 9.4, 7.4, { rot: 0.4 }).put('ladder', 23.8, 3.2).put('sacks', 18.6, 19.4).put('anvil', 10.8, 6.6);
      s.each('crystals', [[21.6, 19.2], [18, 17.8], [29.6, 11.4]], { tint: '#d98a4a' }).scatter(['rock', 'rubble', 'stalagmites'], s.where((g) => g === 'dirt'), 0.2);
      s.clear(s.along([[1, 17], [5, 16.4]], 3), 0.1);
      s.pin(25.6, 4.6, 'The shaft', { icon: 'danger', color: '#ff6b5e', notes: 'A stone takes five seconds to land.' });
      s.start([2, 16.6], [1.6, 17.6], [3, 17.4], [2.6, 15.8], [3.8, 16.4]);
    },
  },
  {
    id: 'under-the-city',
    name: 'Under the City',
    summary: 'Old sewers: brick vaults, slow water and paths that are only one person wide.',
    tags: ['sewer', 'city', 'dungeon', 'water', 'corridor', 'underground', 'tunnel', 'crossing'],
    width: 30,
    depth: 22,
    fill: 'void',
    ambience: { time: 'underground', weather: 'mist', table: 'slate', sound: 'dungeon' },
    draw(s) {
      s.room(1, 8, 28, 6, { floor: 'brick', wall: 'brick' }).room(12, 1, 6, 20, { floor: 'brick', wall: 'brick' }).room(3, 1, 6, 5, { floor: 'flagstone', wall: 'brick' }).room(21, 16, 7, 5, { floor: 'flagstone', wall: 'brick' });
      const water = [...s.rect(1, 10, 28, 2), ...s.rect(14, 1, 2, 20)];
      s.ground('swamp', water).level(water, -1);
      s.room(5, 6, 1, 2, { floor: 'brick', wall: 'brick' }).door('h', 5, 6).door('h', 5, 8, 'arch').room(24, 14, 1, 2, { floor: 'brick', wall: 'brick' }).door('h', 24, 14, 'arch').door('h', 24, 16, 'gate', { kind: 'bars', state: 'locked', dc: 14 });
      s.each('stone-bridge', [[7, 11], [22, 11]], { scale: 0.85 }).each('stone-bridge', [[15, 5], [15, 17.6]], { rot: E, scale: 0.85 });
      s.each('grate', [[13, 11.9], [17, 8.6], [2.6, 13]]).each('slime', [[9.6, 9], [19.4, 13], [16.8, 19.6], [12.8, 3.4]]).each('bones', [[26, 9], [4, 12.8]]).put('rubble', 27.6, 13).each('barrel', [[4, 2], [4.8, 2.2], [27.2, 17]]).put('bedroll', 7.6, 2.4).put('campfire', 6.4, 3.8, { state: 'lit' }).put('table', 24.4, 18.6).put('crates', 22, 20).put('chest', 27, 20, { rot: W }).put('ladder', 12.4, 1.3).each('web', [[17.5, 1.6], [28.4, 8.6]]);
      for (const [x, z] of [[4, 8.2], [10.6, 13.8], [20, 8.2], [26.6, 13.8], [12.2, 18]] as const) s.hang('torch', x, z);
      s.start([13, 2.4], [12.6, 3.4], [17, 2.4], [17, 3.4], [13, 4.4]);
    },
  },
  {
    id: 'hollow-below',
    name: 'The Hollow Below',
    summary: 'A chamber for a ritual that is almost finished. Three braziers, one altar, no way to sneak.',
    tags: ['cult', 'ritual', 'temple', 'boss', 'dungeon', 'underground', 'corrupted', 'dark', 'magic', 'bonfire'],
    width: 28,
    depth: 24,
    fill: 'void',
    ambience: { time: 'underground', weather: 'embers', table: 'void', sound: 'ritual' },
    draw(s) {
      s.plan([...s.disc(14, 9, 7.4), ...s.rect(13, 16, 3, 5)], 'flagstone', 'stone');
      const pit = s.minus(s.disc(14, 9, 5.4), s.disc(14, 9, 3.6));
      s.ground('blight', pit).level(pit, -2);
      for (const c of [...s.rect(14, 12, 1, 4), ...s.rect(8, 9, 4, 1), ...s.rect(17, 9, 4, 1)]) s.ground('flagstone', [c]).level([c], 0);
      s.level(s.disc(14, 9, 3.6), 1).level(s.disc(14, 9, 1.6), 2).ground('marble', s.disc(14, 9, 3.6));
      s.put('blood-altar', 14.5, 8.6).put('magic-circle', 14.5, 9.5, { state: 'glowing', scale: 1.5 }).ring('candles', 14.5, 9.5, 2.6, 8).ring('brazier', 14.5, 9.5, 6.6, 6, { from: 0.52 });
      s.ring('pillar', 14.5, 9.5, 6.6, 6, { from: 0 }).each('statue', [[12.4, 17.6], [16.6, 17.6]], { rot: E }).each('skull-pile', [[9.6, 4.6], [19.4, 4.6]]).put('cage', 20.4, 13).put('chains', 9, 14.4).put('blood', 14.4, 11.4).each('rune-stone', [[7.8, 6.2], [21.2, 6.2]]);
      s.door('h', 13, 16, 'arch').door('h', 14, 16, 'arch').door('h', 15, 16, 'arch').door('h', 14, 21, 'door');
      s.hang('torch', 13.2, 18).hang('torch', 15.8, 18);
      s.start([14.5, 19.4], [13.6, 19.8], [15.4, 19.8], [13.6, 18.6], [15.4, 18.6]);
    },
  },
  {
    id: 'sunken-court',
    name: 'The Moss Court',
    summary: 'A temple the jungle took back: open roof, broken stairs and an idol that is still warm.',
    tags: ['temple', 'ruin', 'ruins', 'jungle', 'ritual', 'forest', 'nature', 'magic', 'climb', 'trap'],
    width: 30,
    depth: 24,
    fill: 'jungle',
    ambience: { time: 'day', weather: 'mist', table: 'wood', sound: 'jungle' },
    draw(s) {
      s.over(['jungle'], 'forest', s.patches(s.all(), 0.45, 5)).over(['jungle'], 'moss', s.patches(s.all(), 0.25, 4, 3));
      const base = s.rect(7, 3, 16, 14);
      s.level(base, 1).ground('sandstone', base).level(s.rect(9, 3, 12, 11), 2).level(s.rect(11, 3, 8, 7), 4).level(s.rect(13, 3, 4, 4), 6);
      s.level(s.rect(14, 7, 2, 1), 5).level(s.rect(14, 10, 2, 1), 3).level(s.rect(14, 14, 2, 1), 2).level(s.rect(14, 8, 2, 2), 4);
      s.over(['sandstone'], 'moss', s.patches(base, 0.42, 3)).over(['sandstone'], 'mosaic', s.rect(14, 11, 2, 3));
      s.fence(9, 3, 12, 11, 'ruin').gap('h', 14, 14, 2).gap('v', 9, 6, 2).gap('v', 21, 9, 3).gap('h', 11, 3, 4).wall([11, 3], [19, 3], 'sandstone');
      s.each('pillar', [[10, 12.4], [20, 12.4], [11.6, 9.4], [18.4, 9.4]]).each('broken-pillar', [[8, 15.6], [22, 15.4], [22.2, 5]]).put('statue', 15, 4, { scale: 1.4, label: 'The idol' }).put('altar', 15, 5.6).put('relic', 15, 5.6, { y: 0.75, hidden: true }).each('brazier', [[13.4, 6.4], [16.6, 6.4]]).each('gargoyle-statue', [[13, 16.2], [17, 16.2]]);
      s.hang('vines', 12, 3.2).hang('vines', 17.6, 3.2).put('pressure-plate', 15, 12.4, { hidden: true }).put('sarcophagus', 19.6, 11.4, { rot: E }).put('stone-arch', 15, 18.4, { scale: 1.2 });
      s.scatter(['palm', 'oak', 'giant-flower', 'bush'], s.where((g, x, z) => (g === 'jungle' || g === 'forest') && (x < 6 || x > 23 || z > 18)), 0.9).scatter(['ferns', 'bush'], s.where((g) => g === 'jungle' || g === 'moss'), 0.4);
      const path = s.along([[15, 25], [14.4, 21], [15, 17]], 2.4);
      s.over(['jungle', 'forest', 'moss'], 'dirt', path).clear(path, 0.5);
      s.start([14.6, 21.4], [13.6, 22], [15.6, 22], [14, 23], [15.4, 23]);
    },
  },
  {
    id: 'moonless-keep',
    name: 'The Keep Under No Moon',
    summary: 'A castle nobody took and nobody left. Broken towers, a silent yard, one lit window.',
    tags: ['night', 'castle', 'dark', 'ruin', 'haunted', 'undead', 'courtyard', 'boss', 'gate'],
    width: 32,
    depth: 26,
    fill: 'blight',
    ambience: { time: 'night', weather: 'ash', table: 'void', sound: 'night' },
    draw(s) {
      s.over(['blight'], 'ash', s.patches(s.all(), 0.42, 5)).over(['blight'], 'dry-grass', s.patches(s.all(), 0.25, 4, 8));
      const moat = s.minus(s.rect(3, 2, 26, 20), s.rect(5, 4, 22, 16));
      s.ground('void', moat);
      const yard = s.rect(5, 4, 22, 16);
      s.level(yard, 1).ground('cobble', yard).over(['cobble'], 'mud', s.patches(yard, 0.34, 4));
      s.fence(5, 4, 22, 16, 'stone');
      for (const [x, z] of [[5, 4], [23, 4], [5, 16], [23, 16]] as const) s.room(x, z, 4, 4, { floor: 'flagstone', level: 3 });
      s.door('v', 9, 6, 'arch').door('v', 23, 6, 'arch').door('v', 9, 18, 'arch').door('v', 23, 17, 'arch');
      s.room(11, 4, 10, 7, { floor: 'marble', level: 2 }).ground('carpet', s.rect(15, 6, 2, 5)).door('h', 15, 11, 'gate').door('h', 16, 11, 'gate').door('h', 12, 11, 'window').door('h', 19, 11, 'window');
      s.gap('h', 7, 20, 2).gap('v', 27, 11, 2).gap('h', 15, 20, 2).door('h', 15, 20, 'portcullis', { state: 'broken' }).door('h', 16, 20, 'portcullis', { state: 'open' });
      s.put('stone-bridge', 16, 21, { scale: 1.05 }).put('throne', 16, 5, { label: 'Empty, and dusted' }).each('candles', [[14.4, 5.4], [17.6, 5.4]]).each('pillar', [[13, 7], [19, 7], [13, 9.6], [19, 9.6]]).each('coffin', [[12, 5.6], [20, 5.6]], { rot: S });
      s.put('well', 10.6, 14.6).put('dead-tree', 20.6, 14.4, { scale: 1.2 }).put('gallows', 19.4, 18, { rot: W }).each('gargoyle-statue', [[14, 12], [18, 12]]).put('cart', 11.6, 17.8, { rot: 0.7 }).each('rubble', [[7.4, 19.4], [26.4, 12], [8.4, 11.6]]).put('statue', 16, 15.4, { label: 'Its face was chiselled off' });
      s.scatter(['bones', 'rubble'], s.where((g) => g === 'mud' || g === 'cobble'), 0.09).scatter(['dead-tree', 'thorns', 'rock'], s.where((g, _, z) => (g === 'blight' || g === 'ash' || g === 'dry-grass') && z > 21), 0.36).clear(s.rect(13, 21, 6, 5), 0.2);
      for (const key of Object.keys(s.board.walls)) if (!s.board.walls[key].opening && s.chance(0.14)) s.board.walls[key] = { kind: 'ruin' };
      s.start([16, 23.4], [15, 24], [17, 24], [16, 24.8], [14.4, 23.2]);
    },
  },
  {
    id: 'clockwork-vault',
    name: 'The Counting Machine',
    summary: 'A hall of metal floors and levers. It has been counting for a thousand years, and it is nearly done.',
    tags: ['machine', 'dungeon', 'ruin', 'castle', 'trap', 'corridor', 'workshop', 'laboratory', 'boss', 'puzzle'],
    width: 28,
    depth: 22,
    fill: 'void',
    ambience: { time: 'underground', weather: 'embers', table: 'slate', sound: 'machine' },
    draw(s) {
      s.room(2, 3, 24, 12, { floor: 'metal', wall: 'metal' }).room(11, 15, 6, 5, { floor: 'metal', wall: 'metal' });
      const slots = [...s.rect(6, 5, 3, 8), ...s.rect(19, 5, 3, 8)];
      s.ground('acid', slots).level(slots, -1);
      s.level(s.rect(11, 5, 6, 5), 1).level(s.rect(12, 5, 4, 3), 2);
      s.each('bridge', [[7.5, 7.5], [20.5, 10.5]], { rot: E, tint: '#6d737c' });
      s.put('orb', 14, 6.4, { scale: 1.5, label: 'The counter' }).each('lever', [[3.4, 4.2], [24.6, 4.2], [3.4, 13.8], [24.6, 13.8]]).each('pillar', [[10.4, 4.6], [17.6, 4.6], [10.4, 12], [17.6, 12]], { tint: '#5a6069' }).each('blade-trap', [[14, 11.6]], { rot: S }).each('fire-jet', [[12.5, 13.5], [15.5, 13.5]]).each('floating-crystal', [[4.4, 9], [23.6, 9]]).each('statue', [[4, 6], [24, 6], [12, 18.6], [16, 18.6]], { tint: '#8a8f98' }).put('chest', 24.6, 11.8, { rot: W }).put('rune-stone', 3.6, 11.8);
      s.door('h', 13, 15, 'portcullis', { kind: 'metal' }).door('h', 14, 15, 'portcullis', { kind: 'metal' }).door('h', 13, 20, 'arch').door('h', 14, 20, 'arch');
      for (const [x, z] of [[9.4, 3.3], [18.6, 3.3], [11.3, 17], [16.7, 17]] as const) s.hang('torch', x, z, { tint: '#7fd4ff' });
      s.start([14, 18], [13, 17.6], [15, 17.6], [13.4, 18.8], [14.8, 18.8]);
    },
  },
  {
    id: 'drifting-steps',
    name: 'The Drifting Steps',
    summary: 'Islands in the sky, tied together with old bridges. Do not look down.',
    tags: ['sky', 'clouds', 'cliff', 'bridge', 'magic', 'temple', 'boss', 'floating', 'climb'],
    width: 32,
    depth: 24,
    fill: 'void',
    ambience: { time: 'day', weather: 'petals', table: 'sky', sound: 'wind' },
    draw(s) {
      const isle = (x: number, z: number, r: number, level: number, ground: 'grass' | 'meadow' | 'marble' | 'cloud' = 'grass') => {
        const cells = s.blob(x, z, r, 0.2);
        s.ground(ground, cells).level(cells, level);
        return cells;
      };
      isle(5.4, 18.6, 4, 2);
      isle(14, 15, 3.4, 3, 'meadow');
      isle(23.4, 17.4, 3.4, 4);
      isle(27, 8, 3.2, 6, 'meadow');
      isle(17, 6, 4.6, 8, 'grass');
      isle(6, 7.6, 2.8, 5);
      isle(10.4, 21.6, 1.6, 1, 'cloud');
      isle(20.4, 21.8, 1.8, 2, 'cloud');
      isle(29, 14.6, 1.6, 5, 'cloud');
      isle(11, 3, 1.7, 7, 'cloud');
      s.ground('marble', s.disc(17, 5.6, 2.4));
      s.put('bridge', 10, 16.8, { rot: 1.95, scale: 1.05 }).put('bridge', 18.7, 16.2, { rot: 1.35, scale: 1.15 }).put('bridge', 26, 12.6, { rot: 0.35, scale: 1.55 }).put('bridge', 22.8, 7, { rot: 1.75, scale: 1.05 }).put('bridge', 6, 13, { rot: 0.05, scale: 1.7 }).put('bridge', 10.6, 6.8, { rot: 1.4, scale: 1.2 });
      s.ring('pillar', 17.5, 6, 2.6, 6, { from: 0.3 }).put('floating-crystal', 17.5, 6, { scale: 1.3 }).put('stone-arch', 14.4, 15.4, { rot: 1.4, scale: 1.1 }).put('shrine', 27, 6.6).put('blossom-tree', 28.2, 9.2).put('blossom-tree', 4, 20).put('oak', 24.6, 18.8, { scale: 0.8 }).put('chest', 5.4, 6.8).put('star-shard', 11, 3).put('angel-statue', 14, 4.4, { rot: E });
      s.scatter(['flowers', 'bush', 'rock'], s.where((g) => g === 'grass' || g === 'meadow'), 0.3).clear(s.blob(5.4, 19, 2.2, 0), 0);
      s.start([5, 19], [4, 18.6], [6, 19.4], [5.4, 18], [6.6, 18]);
    },
  },
  {
    id: 'glass-sea',
    name: 'The Glass Sea',
    summary: 'A place between places: a floor of stars, slow crystals and doors that lead elsewhere.',
    tags: ['magic', 'strange', 'portal', 'astral', 'boss', 'dream', 'stars', 'temple', 'puzzle'],
    width: 28,
    depth: 22,
    fill: 'void',
    ambience: { time: 'night', weather: 'motes', table: 'stars', sound: 'magic' },
    draw(s) {
      const floor = [...s.disc(14, 10, 6), ...s.along([[14, 21], [14, 15]], 3), ...s.along([[8, 10], [3, 6]], 2), ...s.along([[20, 10], [25, 6]], 2), ...s.disc(3, 5, 2.3), ...s.disc(24, 5, 2.3), ...s.disc(14, 19, 2.6)];
      s.ground('astral', floor).ground('crystal', s.minus(s.disc(14, 10, 6), s.disc(14, 10, 4.6)));
      s.level(s.disc(14, 10, 2.4), 1).level(s.disc(3, 5, 2.3), 2).level(s.disc(24, 5, 2.3), 2).level(s.along([[7, 9.4], [5, 7.6]], 2), 1).level(s.along([[21, 9.4], [23, 7.6]], 2), 1);
      s.put('portal', 14.5, 4.6, { scale: 1.3 }).put('portal', 3.4, 4, { rot: 0.7, tint: '#49d3c0' }).put('portal', 24.6, 4, { rot: -0.7, tint: '#ff7aa8' }).ring('floating-crystal', 14.5, 10.5, 5.4, 6, { from: 0.52 }).put('magic-circle', 14.5, 10.5, { scale: 1.2 }).each('rune-stone', [[11.6, 15.4], [17.4, 15.4]]).each('crystals', [[2, 7], [26, 7], [12, 20.6], [17, 20.4]]).put('star-shard', 14.5, 10.5).each('broken-pillar', [[9.4, 7], [19.6, 13.6]], { tint: '#6a6fb0' });
      s.start([14.5, 18.8], [13.4, 19], [15.6, 19], [13.6, 20], [15.4, 20]);
    },
  },
  {
    id: 'drowned-court',
    name: 'The Drowned Court',
    summary: 'A palace on the bottom of the sea. The fish bow to somebody who is not there.',
    tags: ['sea', 'water', 'underwater', 'ruin', 'temple', 'castle', 'magic', 'boss', 'coast'],
    width: 30,
    depth: 22,
    fill: 'seabed',
    ambience: { time: 'dusk', weather: 'bubbles', table: 'sea', sound: 'sea' },
    draw(s) {
      s.roll(1, 8).over(['seabed'], 'sand', s.patches(s.all(), 0.4, 5)).hill(3.6, 4, 4, 4).hill(26.6, 18, 4, 3);
      const court = s.rect(8, 3, 14, 12);
      s.level(court, 1).ground('mosaic', court).level(s.rect(12, 3, 6, 4), 2).level(s.rect(13, 3, 4, 2), 3).ground('marble', s.rect(12, 3, 6, 4));
      s.fence(8, 3, 14, 12, 'marble').gap('h', 14, 15, 2);
      for (const key of Object.keys(s.board.walls)) if (s.chance(0.32)) s.board.walls[key] = { kind: 'ruin' };
      s.over(['mosaic'], 'seabed', s.patches(court, 0.32, 3));
      s.put('throne', 15, 3.8, { tint: '#e0705c' }).each('pillar', [[10.4, 6], [19.6, 6], [10.4, 9.4], [19.6, 9.4], [10.4, 12.6], [19.6, 12.6]]).each('broken-pillar', [[6, 16.6], [24, 6.4]]).put('chest', 17.4, 4).put('orb', 12.4, 5, { label: 'A pearl' }).put('statue', 12.4, 16.6).put('statue', 17.6, 16.6).put('anchor', 25, 12, { rot: 0.7 }).put('rowboat', 4.4, 11.6, { rot: 0.8, label: 'It sank with everyone' }).put('rib-cage', 24.4, 9.6, { rot: 1.2 }).put('bell', 7, 19, { rot: 0.4 });
      s.scatter(['coral', 'tall-grass', 'rock'], s.where((g) => g === 'seabed' || g === 'sand'), 0.42).clear(s.rect(12, 17, 6, 5), 0.2);
      s.start([15, 19], [14, 19.4], [16, 19.4], [14.4, 20.4], [15.6, 20.4]);
    },
  },
  {
    id: 'bell-below',
    name: 'The Bell Below',
    summary: 'A round chapel under the ground, half under water. The rope of its bell still moves.',
    tags: ['chapel', 'crypt', 'temple', 'water', 'flooded', 'cave', 'stairs', 'ruin', 'dungeon', 'underground', 'undead', 'boss'],
    width: 28,
    depth: 26,
    fill: 'void',
    ambience: { time: 'underground', weather: 'mist', table: 'slate', sound: 'crypt' },
    draw(s) {
      // Steps down from the top, an anteroom, then the round chapel.
      s.room(12, 0, 4, 5, { floor: 'cobble' }).room(10, 5, 8, 4, { floor: 'flagstone' }).plan(s.disc(14, 16, 7.6), 'flagstone').door('h', 13, 5, 'arch').door('h', 14, 5, 'arch').door('h', 13, 9, 'gate').door('h', 14, 9, 'gate');
      s.level(s.rect(12, 0, 4, 2), 5).level(s.rect(12, 2, 4, 2), 4).level(s.rect(12, 4, 4, 1), 3).level(s.rect(10, 5, 8, 4), 3);
      const chapel = s.disc(14, 16, 7.6);
      s.level(chapel, 2).level(s.rect(12, 9, 4, 3), 3);
      const pool = s.minus(s.disc(14, 17, 6.2), [...s.disc(14, 17.4, 2.2), ...s.rect(13, 10, 2, 6)]);
      s.level(pool, 1).ground('shallows', pool).ground('deep-water', s.minus(s.blob(18.4, 18.6, 1.9, 0.3), s.disc(14, 17.4, 2.2)));
      s.level(s.disc(14, 17.4, 2.2), 3).ground('mosaic', s.disc(14, 17.4, 2.2));
      s.put('altar', 14, 18.4, { rot: N }).put('bell', 14, 16.6, { label: 'The bell' }).put('rope-coil', 14.9, 16.8, { label: 'The bell rope' }).each('candles', [[12.8, 18.4], [15.2, 18.4]], { state: 'lit' });
      s.ring('pillar', 14, 16, 5.2, 6, { from: 0.5 }).each('broken-pillar', [[9, 12.4]]).each('angel-statue', [[14, 22.7]], { rot: N }).each('sarcophagus', [[7.9, 16], [20.1, 16]], { rot: E }).put('coffin', 10, 21, { rot: 0.7, state: 'open', label: 'It floats' }).put('bench', 10.4, 14.4, { rot: 0.4 }).put('bench', 17.6, 13.6, { rot: -0.7 });
      s.each('urn', [[10.6, 5.6], [17.4, 5.6]]).put('holy-font', 16.6, 7.6, { label: 'Dry' }).put('rubble', 11, 8.2).put('skull-pile', 17.2, 8.4).scatter(['rubble', 'bones'], s.where((g) => g === 'flagstone'), 0.12);
      s.room(21, 17, 5, 5, { floor: 'flagstone' }).door('v', 21, 18, 'door', { secret: true, dc: 14 }).level(s.rect(21, 17, 5, 5), 2).put('chest', 24.8, 18.4, { rot: W }).put('gold-pile', 24, 20.6).put('relic', 23, 18.6);
      for (const [x, z] of [[12.2, 3], [15.8, 3], [10.2, 7], [17.8, 7]] as const) s.hang('torch', x, z, { state: s.chance(0.5) ? 'lit' : 'out' });
      s.start([13.4, 1], [14.6, 1], [13.4, 2.4], [14.6, 2.4], [14, 3.6]);
      s.pin(15.4, 16.2, 'The rope is wet', { icon: 'info', color: '#6bd6ff', notes: 'Whoever rings the bell wakes what sleeps under the water.' });
    },
  },
  {
    id: 'long-feast',
    name: 'Tomb of the Long Feast',
    summary: 'An entrance hall, a banquet that never ended and a throne room, one behind the other under a hill.',
    tags: ['tomb', 'throne', 'hall', 'banquet', 'crypt', 'entrance', 'corridor', 'dungeon', 'hill', 'castle', 'undead', 'boss'],
    width: 40,
    depth: 24,
    fill: 'void',
    ambience: { time: 'underground', weather: 'motes', table: 'slate', sound: 'crypt' },
    draw(s) {
      // The hill with the door, the entrance hall, the banquet hall, the throne room.
      s.ground('snow', s.rect(0, 5, 5, 14)).room(5, 8, 7, 8, { floor: 'flagstone' }).room(12, 11, 3, 2, { floor: 'cobble' }).room(15, 5, 12, 14, { floor: 'checker' }).room(27, 11, 2, 2, { floor: 'cobble' }).room(29, 6, 9, 12, { floor: 'marble' });
      s.door('v', 5, 11, 'gate', { state: 'closed' }).door('v', 5, 12, 'gate', { state: 'closed' }).door('v', 12, 11, 'arch').door('v', 12, 12, 'arch').door('v', 15, 11, 'gate').door('v', 15, 12, 'gate').door('v', 27, 11, 'portcullis', { state: 'closed' }).door('v', 27, 12, 'portcullis', { state: 'closed' }).door('v', 29, 11, 'arch').door('v', 29, 12, 'arch');
      s.each('snow-pine', [[1, 6.4], [2.6, 17.6], [3.8, 6]]).each('standing-stone', [[3.6, 9.4], [3.6, 14.6]]);
      s.each('statue', [[7, 9], [10, 9]], { rot: S }).each('statue', [[7, 15], [10, 15]], { rot: N }).put('rune-stone', 8.5, 8.7, { label: 'A riddle in old letters' }).put('pressure-plate', 11.4, 12).each('arrow-trap', [[13.4, 11.2]]);
      // Side chambers of the hall
      s.room(6, 2, 5, 6, { floor: 'flagstone' }).door('h', 8, 8).room(6, 16, 5, 6, { floor: 'flagstone' }).door('h', 8, 16).each('coffin', [[7, 3], [8.6, 3], [10, 3]]).each('coffin', [[7, 21], [8.6, 21]], { rot: N }).put('chest', 10, 20.6, { rot: N }).put('web', 6.6, 2.6).put('urn', 10.4, 6);
      // The feast
      s.seats('long-table', 21, 8.6).seats('long-table', 21, 15.4).ground('carpet', s.rect(15, 11, 12, 2)).each('candles', [[20, 8.6], [22, 8.6], [20, 15.4], [22, 15.4]], { y: 0.7, state: 'lit' }).each('pillar', [[17.4, 10.2], [24.6, 10.2], [17.4, 13.8], [24.6, 13.8]]).put('fireplace', 21, 5.45, { rot: S }).each('barrel', [[16, 18], [17, 18.2]]).each('chandelier', [[21, 12]]).put('bookpile', 25.8, 6.4);
      for (const [x, z] of [[18, 5.2], [24, 5.2], [18, 18.8], [24, 18.8]] as const) s.hang('banner', x, z, { tint: '#3d5a80' });
      s.room(18, 19, 5, 4, { floor: 'flagstone' }).door('h', 20, 19).put('table', 20.4, 21).put('cauldron', 22, 21.8).each('sacks', [[19, 22]]);
      // The throne
      s.level(s.rect(34, 8, 4, 8), 1).level(s.rect(36, 10, 2, 4), 2).ground('carpet', s.rect(29, 11, 7, 2)).put('throne', 37, 12, { rot: W }).each('pillar', [[31, 8], [34, 8], [31, 16], [34, 16]]).each('brazier', [[35.4, 9.4], [35.4, 14.6]], { state: 'lit' }).each('sarcophagus', [[36.6, 7.4], [36.6, 16.6]], { rot: E }).each('gold-pile', [[37.2, 9.4], [36.8, 14.8]]).put('chest', 35, 16.8, { rot: N });
      s.scatter(['bones', 'rubble'], s.where((g) => g === 'flagstone' || g === 'cobble'), 0.1);
      s.start([2, 12], [1.2, 11], [1.2, 13], [2.6, 10.8], [2.6, 13.2]);
      s.pin(28, 12.6, 'The grate', { icon: 'door', notes: 'It opens when all the cups in the hall are full, or for somebody very strong.' });
    },
  },
];

/** Bare ground to draw on, or to play on when only the distances matter. */
export const BLANKS: Preset[] = [
  { id: 'open-field', name: 'Open field', summary: 'Grass and sky, and room for your own ideas.', tags: ['field', 'meadow', 'nature', 'empty'], width: 28, depth: 20, fill: 'grass', ambience: { time: 'day', weather: 'clear', table: 'wood' }, draw: (s) => void s.start([14, 17], [13, 17.6], [15, 17.6], [12, 17], [16, 17]) },
  { id: 'bare-stone', name: 'Bare stone', summary: 'One large floor of stone slabs.', tags: ['dungeon', 'hall', 'empty'], width: 24, depth: 18, fill: 'flagstone', ambience: { time: 'dusk', weather: 'clear', table: 'slate' }, draw: (s) => void s.start([12, 15], [11, 15.6], [13, 15.6], [10, 15], [14, 15]) },
  { id: 'open-sand', name: 'Open sand', summary: 'Sand to the edge of the table.', tags: ['desert', 'sand', 'beach', 'empty'], width: 28, depth: 20, fill: 'sand', ambience: { time: 'day', weather: 'clear', table: 'felt' }, draw: (s) => void s.start([14, 17], [13, 17.6], [15, 17.6], [12, 17], [16, 17]) },
  { id: 'open-snow', name: 'Open snow', summary: 'Fresh snow without a single track.', tags: ['snow', 'winter', 'empty'], width: 28, depth: 20, fill: 'snow', ambience: { time: 'day', weather: 'snow', table: 'slate' }, draw: (s) => void s.start([14, 17], [13, 17.6], [15, 17.6], [12, 17], [16, 17]) },
  { id: 'empty-dark', name: 'Empty dark', summary: 'Nothing at all, for a dungeon you draw room by room.', tags: ['dungeon', 'empty'], width: 32, depth: 24, fill: 'void', ambience: { time: 'underground', weather: 'clear', table: 'slate' }, draw: () => {} },
];
