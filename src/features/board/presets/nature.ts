/** Woods, rivers, mountains, sands and seas. */

import { E, N, S, W } from './sketch';
import type { Preset } from './types';

export const NATURE: Preset[] = [
  {
    id: 'forest-road',
    name: 'The Long Green Mile',
    summary: 'A road through old woods, with a fallen tree, a small bridge and plenty of places to hide.',
    tags: ['forest', 'wood', 'trees', 'road', 'wilderness', 'ambush', 'nature', 'travel', 'frontier'],
    width: 32,
    depth: 22,
    fill: 'forest',
    ambience: { time: 'day', weather: 'leaves', table: 'wood', sound: 'forest' },
    draw(s) {
      s.over(['forest'], 'grass', s.patches(s.all(), 0.42, 6));
      s.over(['forest'], 'moss', s.patches(s.all(), 0.2, 4, 9));
      s.roll(1, 9);
      const road = s.along([[-1, 15], [7, 14], [14, 11.5], [21, 11.5], [27, 9], [33, 8]], 2.6, 0.2);
      const brook = s.along([[20, -1], [18.4, 4], [19.5, 9], [18.6, 13], [16.6, 17], [18, 23]], 1.8, 0.3);
      s.level(s.along([[-1, 15], [7, 14], [14, 11.5], [21, 11.5], [27, 9], [33, 8]], 4.4), 0);
      s.ground('dirt', road).level(brook, 0).ground('shallows', brook);
      s.ground('meadow', s.blob(8, 5.5, 3.4)).ground('meadow', s.blob(27, 16.5, 3));
      s.scatter(['oak', 'birch', 'oak', 'pine'], s.where((g) => g === 'forest' || g === 'moss'), 1.15);
      s.scatter(['ferns', 'bush', 'mushrooms', 'stump'], s.where((g) => g === 'forest' || g === 'grass'), 0.45);
      s.scatter(['flowers'], s.where((g) => g === 'meadow'), 0.5);
      s.clear(road, 0.7).clear(brook, 0.2);
      s.put('bridge', 18.9, 11.6, { rot: E });
      s.put('log', 11.6, 12.9, { rot: 1.1, scale: 1.5, label: 'Fallen tree' }).put('log', 12.6, 11.7, { rot: 1.25, scale: 1.4 });
      s.put('boulder', 9.6, 10.6).put('boulder', 24.4, 12.6, { scale: 1.2 }).put('signpost', 4.4, 12.4);
      s.put('cart', 14.6, 10.4, { rot: 0.7, label: 'Cart with a broken wheel' }).put('crate', 15.7, 9.7, { rot: 0.3 }).put('barrel', 14.9, 8.9);
      s.start([2, 14.5], [1.5, 15.5], [3, 15.5], [2.5, 13.5], [1, 14.5]);
      s.pin(12.2, 9.4, 'A good place for an ambush', { icon: 'danger', color: '#ff6b5e', notes: 'The fallen tree stops carts. Whoever hides behind the bushes on both sides has the road between them.' });
    },
  },
  {
    id: 'willow-ford',
    name: 'Willow Ford',
    summary: 'A wide river to cross: the bridge upstream, or cold feet at the ford.',
    tags: ['river', 'crossing', 'ford', 'bridge', 'water', 'road', 'nature', 'wilderness', 'meadow'],
    width: 30,
    depth: 22,
    fill: 'grass',
    ambience: { time: 'day', weather: 'clear', table: 'wood', sound: 'river' },
    draw(s) {
      s.over(['grass'], 'meadow', s.patches(s.all(), 0.34, 7));
      s.hill(4.5, 4.5, 4.4, 3).hill(27, 18.5, 4, 2);
      const river: [number, number][] = [[16, -1], [14, 4], [15.5, 9], [18, 14], [16, 18], [17, 23]];
      const bank = s.along(river, 7.4, 0.22);
      s.level(bank, 0).ground('sand', bank);
      s.ground('shallows', s.along(river, 5.4, 0.18));
      s.ground('deep-water', s.along(river, 3.2, 0.1));
      const road = s.along([[-1, 14], [6, 13.5], [12, 14.6], [17, 14.2], [23, 13], [31, 14]], 2.1, 0.15);
      s.over(['grass', 'meadow'], 'dirt', road);
      s.over(['deep-water', 'shallows'], 'shallows', s.along([[10, 14.5], [17, 14.2], [24, 13.2]], 3.6));
      s.each('rock', [[13.4, 12.4], [20.2, 12.2], [14.2, 16.6], [20.4, 15.8]]);
      s.put('bridge', 14.6, 4.2, { rot: E, scale: 1.75 });
      s.over(['grass', 'meadow'], 'dirt', s.along([[6, 13], [8, 8], [10.4, 4.6]], 1.4)).over(['grass', 'meadow'], 'dirt', s.along([[18.6, 4.4], [22, 7], [23, 12.6]], 1.4));
      s.each('willow', [[11, 8.2], [21.4, 9.6], [12.4, 19], [21, 19.4]]);
      s.scatter(['oak', 'birch', 'bush', 'tall-grass'], s.where((g, x) => (g === 'grass' || g === 'meadow') && (x < 9 || x > 22)), 0.42);
      s.scatter(['flowers', 'ferns'], s.where((g) => g === 'meadow'), 0.35).clear(road, 0.5);
      s.put('rowboat', 18.8, 7.4, { rot: 0.4, y: 0.02 }).put('signpost', 8.2, 12.3).put('shrine', 23.6, 11.2, { rot: W });
      s.put('campfire', 25.5, 17.2, { state: 'out' }).put('log', 26.6, 18.1, { rot: 0.6 });
      s.start([2, 14], [1.5, 15], [2.5, 13], [3, 15], [1, 13.5]);
      s.pin(17, 14.2, 'The ford', { icon: 'info', color: '#6bd6ff', hidden: false, text: 'The water is knee-deep here, and it pulls.', notes: 'Walking through counts as hard ground.' });
    },
  },
  {
    id: 'mountain-pass',
    name: "Eagle's Stair",
    summary: 'A path that climbs along a chasm, one rope bridge and a long way down.',
    tags: ['mountain', 'cliff', 'rocks', 'climb', 'pass', 'bridge', 'snow', 'road', 'wilderness', 'ambush'],
    width: 26,
    depth: 26,
    fill: 'rock',
    ambience: { time: 'day', weather: 'snow', table: 'slate', sound: 'wind' },
    draw(s) {
      s.level(s.all(), 4);
      s.raise(s.where((_, x, z) => z < 17 - x * 0.12), 2).raise(s.where((_, x, z) => z < 11 + x * 0.1), 3).raise(s.where((_, x, z) => z < 5 + Math.sin(x * 0.5)), 4);
      const gap = s.along([[-1, 12], [6, 11.4], [13, 13.4], [20, 11.6], [27, 13]], 3.4, 0.25);
      s.ground('void', gap);
      s.ground('snow', s.where((g, x, z) => g !== 'void' && z < 9 + Math.sin(x * 0.9) * 2));
      s.over(['rock'], 'gravel', s.along([[4, 27], [6, 22], [14, 20.5], [19, 18], [17.4, 15.6]], 2.4, 0.2));
      s.level(s.along([[4, 27], [6, 22], [10, 21]], 3), 4).level(s.along([[10, 21], [14, 20.5]], 3), 5).level(s.along([[14.6, 20.4], [18, 18.8], [17.4, 15.4]], 3), 6);
      const upper = s.along([[17, 10], [15, 7.6], [8, 7], [4, 4], [5, -1]], 2.4, 0.1);
      s.level(s.along([[17, 10], [15, 8]], 3), 7).level(s.along([[15, 7.6], [10, 7]], 3), 8).level(s.along([[9, 7], [5, 5]], 3), 9).level(s.along([[4.4, 4.2], [5, -1]], 3), 10);
      s.over(['snow', 'rock'], 'gravel', upper);
      s.put('bridge', 17.2, 12.6, { scale: 1.9 });
      s.each('spire', [[2, 9], [23, 8.4], [11, 3], [21, 3.4]], { scale: 0.8 }).each('boulder', [[9.4, 18.6], [21.6, 20], [12, 9.6], [2.6, 18]]);
      s.scatter(['snow-pine'], s.where((g, x, z) => g === 'snow' && z < 8), 0.5).scatter(['pine', 'rock'], s.where((g, _, z) => g === 'rock' && z > 15), 0.42).scatter(['rock'], s.where((g) => g === 'snow'), 0.3);
      s.clear(upper, 0.6).clear(s.along([[4, 27], [6, 22], [14, 20.5], [19, 18], [17.4, 15.6]], 2.4), 0.6);
      s.put('shrine', 20.6, 17.2, { rot: W }).put('bones', 8.6, 22.6).put('eggs', 6.6, 2.4, { label: 'A nest' });
      s.start([4.5, 24.5], [5.5, 24], [3.5, 25], [5, 25.2], [6.2, 23]);
      s.pin(17.2, 12.6, 'The bridge sways', { icon: 'danger', color: '#ff6b5e', notes: 'One at a time is safe. A fall is a long one.' });
    },
  },
  {
    id: 'glasswater',
    name: 'Glasswater',
    summary: 'A frozen lake under the snow, thin in the middle and hungry below.',
    tags: ['ice', 'snow', 'lake', 'winter', 'water', 'frozen', 'nature', 'boss'],
    width: 28,
    depth: 22,
    fill: 'snow',
    ambience: { time: 'dusk', weather: 'snow', table: 'slate', sound: 'wind' },
    draw(s) {
      s.hill(3.5, 3.5, 4.5, 4).hill(25, 4, 4.6, 5).hill(24.5, 19.5, 3.6, 2);
      const lake = s.blob(14, 11.5, 8, 0.24);
      s.level(lake, 0).ground('ice', lake).ground('deep-water', s.blob(15.4, 11, 1.7, 0.5)).ground('deep-water', s.blob(10.2, 14, 0.9, 0.5));
      s.scatter(['snow-pine', 'snow-pine', 'dead-tree'], s.where((g) => g === 'snow'), 0.62).scatter(['rock', 'icicles'], s.where((g) => g === 'snow'), 0.22);
      s.each('icicles', [[8, 7.4], [20.4, 14.6], [17.8, 6.2], [9.4, 16.8]], { scale: 1.2 });
      s.clear(s.rect(11, 18, 7, 4), 0.3);
      s.put('hut', 23.6, 13.6, { rot: W }).put('fish-rack', 21.4, 12, { rot: E }).put('rowboat', 19.8, 17.6, { rot: 1.9 }).put('barrel', 22.2, 15.2);
      s.put('campfire', 21.6, 14, { state: 'lit' }).put('dragon-skull', 5.6, 10.2, { rot: E, label: 'Something froze here long ago' });
      s.zone('Thin ice', '#7fd4ff', s.blob(15.4, 11, 3.2, 0.4), { hidden: true, notes: 'Heavy or running creatures break through.', effect: { hazard: 'The ice may break' } });
      s.start([14, 20.5], [13, 20], [15, 20], [12, 20.8], [16, 20.8]);
    },
  },
  {
    id: 'three-palms',
    name: 'Three Palms',
    summary: 'An oasis between dunes and half-buried ruins, where every caravan has to stop.',
    tags: ['desert', 'sand', 'dunes', 'oasis', 'ruins', 'ruin', 'water', 'camp', 'wilderness'],
    width: 30,
    depth: 22,
    fill: 'sand',
    ambience: { time: 'day', weather: 'sand', table: 'felt', sound: 'desert' },
    draw(s) {
      s.hill(4, 6, 5, 4, 0.2).hill(26, 17, 5, 3, 0.2).hill(14, 2, 4.6, 3, 0.2).roll(1, 7);
      const shore = s.blob(16, 12.5, 5.2, 0.25);
      s.level(shore, 0).ground('grass', shore).ground('shallows', s.blob(16, 12.5, 3.7, 0.25)).ground('deep-water', s.blob(16.2, 12.6, 2, 0.3));
      s.each('palm', [[11.2, 10], [20.6, 10.4], [18.8, 17], [12.4, 16.4], [21.4, 14.6]]).scatter(['tall-grass', 'ferns', 'bush'], s.where((g) => g === 'grass'), 0.55);
      s.room(23, 2, 6, 5, { floor: 'sandstone', wall: 'sandstone', level: 0 }).gap('h', 25, 7, 2);
      s.room(1, 15, 5, 5, { floor: 'sandstone', wall: 'sandstone', level: 0 }).gap('v', 6, 17);
      for (const key of Object.keys(s.board.walls)) if (s.chance(0.4)) s.board.walls[key] = { kind: 'ruin' };
      s.over(['sandstone'], 'sand', s.patches(s.all(), 0.35, 3));
      s.each('broken-pillar', [[24, 9], [28, 9.4], [8, 18]]).put('pillar', 26, 8.8).put('obelisk', 7.6, 13.4).put('statue', 26, 3.2);
      s.put('sarcophagus', 3, 16.6, { rot: E }).put('rib-cage', 9.6, 4.4, { rot: 0.8 });
      s.put('tent', 21.8, 19, { rot: N, tint: '#b4533c' }).put('tent', 24.6, 13.4, { rot: W, tint: '#3f7f8c' }).put('campfire', 22.4, 16.6).put('rug', 20.6, 19.4, { tint: '#8e2433' }).put('sacks', 23.4, 20.2).put('urn', 20.2, 20.4);
      s.scatter(['cactus', 'rock', 'bones'], s.where((g) => g === 'sand'), 0.16);
      s.start([14, 20.5], [13, 20], [15, 20.8], [12, 21], [16, 20]);
    },
  },
  {
    id: 'cinder-throat',
    name: 'The Cinder Throat',
    summary: 'Stone islands in a river of fire, inside a mountain that is not asleep.',
    tags: ['volcano', 'lava', 'fire', 'mountain', 'boss', 'dungeon', 'cave', 'ritual'],
    width: 28,
    depth: 24,
    fill: 'ash',
    ambience: { time: 'dusk', weather: 'embers', table: 'void', sound: 'fire' },
    draw(s) {
      s.raise(s.where((_, x, z) => z < 6 + Math.sin(x * 0.7) || x < 3 + Math.sin(z * 0.6) || x > 24 + Math.sin(z * 0.8)), 3);
      s.over(['ash'], 'scorched', s.patches(s.all(), 0.4, 5));
      const river = s.along([[2, 8], [9, 9], [14, 7], [20, 10], [25, 8]], 3.6, 0.3);
      const river2 = s.along([[14, 7.6], [11, 13], [14, 18], [11, 25]], 3.4, 0.3);
      s.level([...river, ...river2], -1).ground('lava', [...river, ...river2]).ground('lava', s.blob(14, 13, 4.4, 0.25)).level(s.blob(14, 13, 4.4, 0.25), -1);
      const isle = s.blob(14, 13, 2.6, 0.12);
      s.ground('rock', isle).level(isle, 1);
      s.put('stone-bridge', 18.6, 13, { rot: E, scale: 1.25 }).put('stone-bridge', 9.4, 13, { rot: E, scale: 1.25 }).put('stone-bridge', 14.4, 9, { scale: 0.95 });
      s.ground('rock', s.blob(14, 4, 2.6, 0.2)).level(s.blob(14, 4, 2.6, 0.2), 2);
      s.put('blood-altar', 14, 12.4).put('relic', 14, 13.8).ring('brazier', 14, 13, 2.1, 4, { from: Math.PI / 4 });
      s.scatter(['obsidian', 'rock', 'spire'], s.where((g) => g === 'ash' || g === 'scorched'), 0.3).scatter(['bones'], s.where((g) => g === 'scorched'), 0.14);
      s.put('dragon-skull', 22, 16.6, { rot: W, scale: 1.2 }).put('gold-pile', 14.6, 3.6);
      s.clear(s.rect(18, 19, 7, 5), 0.3);
      s.start([22, 21.5], [21, 22], [23, 22], [20.5, 21], [23.6, 20.8]);
    },
  },
  {
    id: 'saltlantern-quay',
    name: 'Saltlantern Quay',
    summary: 'A harbour with warehouses, wet planks and one ship that nobody saw arrive.',
    tags: ['harbour', 'harbor', 'beach', 'sea', 'ship', 'water', 'coast', 'town', 'city', 'street', 'crossing'],
    width: 32,
    depth: 24,
    fill: 'deep-water',
    ambience: { time: 'dusk', weather: 'mist', table: 'sea', sound: 'harbour' },
    draw(s) {
      const land = s.where((_, x, z) => z < 9 + Math.sin(x * 0.35) * 0.8);
      s.ground('cobble', land).level(land, 2);
      const plank = (x: number, z: number, w: number, d: number) => s.ground('planks', s.rect(x, z, w, d)).level(s.rect(x, z, w, d), 1);
      plank(0, 9, 32, 2);
      plank(5, 11, 3, 9);
      plank(16, 11, 3, 10);
      plank(19, 17, 5, 3);
      s.put('house', 4, 4, { rot: S }).put('house', 9.4, 3.6, { rot: S, tint: '#8c5c4a' }).put('cottage', 14.4, 4, { rot: S });
      s.room(19, 1, 11, 6, { floor: 'planks', wall: 'timber', level: 2 }).door('h', 24, 7, 'gate').door('v', 19, 4).door('h', 21, 7, 'window').door('h', 27, 7, 'window');
      s.each('crates', [[21, 2.2], [22.4, 2.2], [28.6, 2.3], [28.6, 5]]).each('barrel', [[20, 5.6], [20.8, 5.9], [26, 2], [26.7, 2.2]]).put('sacks', 24.4, 2.2).put('lantern', 24.4, 4);
      s.each('lamp-post', [[2.6, 8.4], [11.6, 8.2], [18, 8.4], [30, 8.6]]).each('dock-post', [[5.2, 13], [5.2, 17], [7.8, 15], [16.2, 14], [16.2, 18], [18.8, 14]]);
      s.put('stall', 7, 8.2, { tint: '#3f7f9c' }).put('fish-rack', 13.4, 9.6).put('fish-rack', 1.8, 10, { rot: E }).each('rope-coil', [[6.4, 19.4], [17.4, 20.4], [28, 9.8]]).each('crate', [[10, 9.7], [10.8, 9.9], [22.8, 18.6], [23.2, 17.6]]).put('anchor', 14.8, 9.9);
      s.put('rowboat', 3.8, 14, { rot: 0.1 }).put('rowboat', 9.2, 17, { rot: 0.2 });
      // The ship lies along the second pier.
      const deck = s.where((_, x, z) => x >= 24 && x < 30 && z >= 10 && z < 23 && !(z < 12 && (x < 26 || x > 27)) && !(z < 14 && (x < 25 || x > 28)));
      s.ground('dark-planks', deck).level(deck, 3);
      for (const c of deck) for (const [dir, x, z, nx, nz] of [['h', c.x, c.z, c.x, c.z - 1], ['h', c.x, c.z + 1, c.x, c.z + 1], ['v', c.x, c.z, c.x - 1, c.z], ['v', c.x + 1, c.z, c.x + 1, c.z]] as const) if (s.at(nx, nz) !== 'dark-planks') s.board.walls[`${dir}:${x}:${z}`] = { kind: 'rail' };
      s.gap('v', 24, 18).put('mast', 27, 16.4).put('ships-wheel', 27, 21, { rot: S }).put('cannon', 25, 15.4, { rot: W }).put('cannon', 29, 15.4, { rot: E }).put('crates', 28.6, 19.4);
      s.start([2, 7.5], [3, 7.2], [1.4, 8.4], [4, 8.2], [2.4, 6.6]);
    },
  },
  {
    id: 'sea-finch',
    name: 'Wreck of the Sea Finch',
    summary: 'A broken ship on a warm beach. The tide is low, for now.',
    tags: ['beach', 'sea', 'ship', 'coast', 'sand', 'water', 'wilderness', 'island', 'cave'],
    width: 30,
    depth: 22,
    fill: 'sand',
    ambience: { time: 'day', weather: 'clear', table: 'sea', sound: 'sea' },
    draw(s) {
      s.ground('shallows', s.where((_, x, z) => z > 13 + Math.sin(x * 0.4) * 1.4)).ground('deep-water', s.where((_, x, z) => z > 17.5 + Math.sin(x * 0.4 + 0.6) * 1.4));
      const cliff = s.where((_, x, z) => z < 5 + Math.sin(x * 0.5) * 1.3);
      s.raise(cliff, 4).ground('grass', cliff).raise(s.where((_, x, z) => z < 2.6 + Math.sin(x * 0.5) * 1.2), 2);
      const cove = s.blob(6, 3.6, 2.4, 0.2);
      s.level(cove, 0).ground('cave', cove);
      // The hull broke in two.
      const bow = s.rect(12, 10, 6, 4);
      const stern = s.rect(20, 13, 6, 5);
      s.ground('dark-planks', bow).level(bow, 1).ground('dark-planks', stern).level(stern, 1);
      s.fence(12, 10, 6, 4, 'rail').fence(20, 13, 6, 5, 'wood').ruin(0.5);
      s.put('mast', 16.4, 12, { rot: 0.6, scale: 0.8, state: 'broken' }).put('ships-wheel', 24.4, 15.4, { rot: W }).each('crate', [[19, 11.6], [18.4, 14.8], [11, 8.6]]).each('barrel', [[10.4, 12.6], [21.2, 11.4], [27.4, 12.2]]).put('chest', 24.8, 16.6, { rot: W }).put('rope-coil', 13.6, 12.6).put('cannon', 22.4, 11.2, { rot: 1.1 }).put('anchor', 9.2, 15.2);
      s.each('palm', [[3.4, 9.2], [26.4, 8.2], [28, 6.8], [8.4, 7.4]]).scatter(['palm', 'bush', 'ferns'], cliff, 0.4).scatter(['rock', 'coral'], s.where((g) => g === 'shallows'), 0.24);
      s.put('campfire', 6.4, 9.6, { state: 'out' }).put('bones', 5.4, 4.2).put('eggs', 6.2, 2.8, { hidden: true, label: 'Turtle eggs, or are they?' });
      s.start([15, 8], [14, 7.4], [16, 7.4], [17, 8.2], [13, 8.2]);
    },
  },
  {
    id: 'sighing-fen',
    name: 'The Sighing Fen',
    summary: 'Black water, soft islands and a plank path that somebody still repairs.',
    tags: ['swamp', 'marsh', 'fog', 'water', 'corrupted', 'nature', 'wilderness', 'witch'],
    width: 30,
    depth: 22,
    fill: 'swamp',
    ambience: { time: 'dusk', weather: 'mist', table: 'felt', sound: 'swamp' },
    draw(s) {
      for (const [x, z, r] of [[4, 17, 3.2], [9, 9, 2.8], [15, 15.4, 3], [21, 8.6, 3.4], [26, 17, 2.8], [15, 3.4, 2.4], [4, 4, 2.4], [27, 3, 2.2]]) {
        const isle = s.blob(x, z, r, 0.35);
        s.ground('mud', isle).ground('moss', s.blob(x, z, r * 0.7, 0.3));
      }
      s.ground('deep-water', s.blob(9.4, 14.6, 1.8, 0.4)).ground('deep-water', s.blob(23, 13, 1.6, 0.4));
      const path = [...s.along([[6, 15], [8.4, 11.6]], 1), ...s.along([[11.4, 10], [14, 12.8]], 1), ...s.along([[17, 13], [19, 10.6]], 1)];
      s.ground('planks', path);
      s.each('willow', [[3.4, 19], [10.6, 8], [26.8, 18.4], [14.2, 2.8]]).scatter(['dead-tree', 'tall-grass', 'mushrooms'], s.where((g) => g === 'moss' || g === 'mud'), 0.6).scatter(['lily-pads', 'tall-grass'], s.where((g) => g === 'swamp'), 0.22);
      s.put('hut', 21.4, 7.4, { rot: S, scale: 1.15 }).put('cauldron', 19.4, 9.4).put('lantern', 22.8, 9.4).put('totem', 24, 8).put('skull-pile', 18.8, 7.6).put('rowboat', 24.6, 11, { rot: 1.2 });
      s.each('standing-stone', [[4, 3], [5.2, 4.8], [2.8, 5]]).put('grave-cross', 27, 16.6, { rot: 0.2 });
      s.clear(path, 0.3).clear(s.blob(4, 17.6, 2, 0.1), 0.1);
      s.start([4, 17.5], [3, 17], [5, 17.4], [4.4, 18.6], [3.2, 18.2]);
    },
  },
  {
    id: 'listening-stones',
    name: 'The Listening Stones',
    summary: 'A ring of stones around an ancient tree. Whoever speaks here is heard.',
    tags: ['grove', 'clearing', 'ritual', 'forest', 'nature', 'magic', 'temple', 'bonfire', 'fey', 'druid', 'night'],
    width: 28,
    depth: 24,
    fill: 'forest',
    ambience: { time: 'dusk', weather: 'fireflies', table: 'wood', sound: 'night' },
    draw(s) {
      const glade = s.blob(14, 11, 7.6, 0.18);
      s.ground('grass', glade).ground('meadow', s.blob(14, 11, 5.4, 0.3)).hill(14, 11, 4.4, 1, 0.1);
      s.ground('moss', s.blob(14, 10.6, 2.6, 0.2));
      s.over(['forest'], 'leaves', s.patches(s.all(), 0.36, 5));
      const path = s.along([[13, 25], [12.4, 20], [14, 15.4]], 1.7, 0.2);
      s.over(['forest', 'grass', 'meadow', 'leaves'], 'dirt', path);
      s.scatter(['oak', 'birch', 'oak', 'autumn-tree'], s.where((g) => g === 'forest' || g === 'leaves'), 1.2).scatter(['ferns', 'mushrooms', 'bush'], s.where((g) => g === 'forest'), 0.45).scatter(['flowers'], s.where((g) => g === 'meadow'), 0.6).clear(path, 0.5).clear(s.blob(14, 11, 6.4, 0.05), 0.2);
      s.scatter(['flowers'], s.where((g) => g === 'meadow'), 0.4);
      s.put('great-tree', 14, 9.4, { scale: 0.9 }).ring('standing-stone', 14, 11, 5.4, 9, { from: 0.35 });
      s.put('magic-circle', 14, 13.4, { state: 'dormant' }).each('candles', [[12.6, 14.2], [15.4, 14.2], [14, 15]]).put('altar', 14, 12.4);
      const pond = s.blob(22.6, 5.4, 2.2, 0.3);
      s.ground('shallows', pond).clear(pond, 0.2).put('lily-pads', 22, 5).put('lily-pads', 23.4, 6);
      s.start([12.6, 21.6], [13.6, 21.8], [11.8, 22.4], [13, 22.8], [14.2, 22.8]);
      s.pin(14, 13.4, 'The stones hum', { icon: 'secret', color: '#c79bff', notes: 'Lighting all three candles wakes the circle.' });
    },
  },
  {
    id: 'millers-rise',
    name: "Miller's Rise",
    summary: 'Fields, a windmill on its hill and a scarecrow that was closer yesterday.',
    tags: ['meadow', 'road', 'field', 'windmill', 'village', 'farm', 'nature', 'frontier', 'house'],
    width: 32,
    depth: 22,
    fill: 'grass',
    ambience: { time: 'day', weather: 'clear', table: 'wood', sound: 'meadow' },
    draw(s) {
      s.over(['grass'], 'meadow', s.patches(s.all(), 0.36, 7));
      s.hill(23, 6, 5.6, 4, 0.15);
      const road = s.along([[-1, 17], [8, 16.4], [16, 14.6], [24, 16], [33, 15]], 2.1, 0.12);
      const lane = s.along([[16, 14.4], [19, 11], [21, 8.4]], 1.4);
      s.ground('dirt', road).over(['grass', 'meadow'], 'gravel', lane);
      s.ground('field', s.rect(2, 3, 9, 6)).ground('field', s.rect(2, 10, 9, 4)).fence(2, 3, 9, 11, 'fence').gap('h', 5, 14, 2).gap('v', 11, 8, 2);
      s.ground('dirt', s.rect(2, 9, 9, 1));
      for (let x = 2.8; x < 10.6; x += 0.95) for (let z = 3.6; z < 8.8; z += 1) s.put('crops', x, z, { scale: s.between(0.85, 1.1) });
      s.put('scarecrow', 6.5, 11.6, { rot: S }).put('windmill', 23, 5.4, { rot: S });
      s.put('cottage', 13.6, 5.4, { rot: S }).put('cottage', 28.4, 11.6, { rot: W, tint: '#7d6a4a' }).put('well', 15.8, 9.4).put('washing-line', 11.9, 9.6, { rot: E }).put('cart', 17.8, 12.4, { rot: 1.2 }).each('hay', [[12.4, 12.4], [13.4, 12.2], [12.9, 13], [26, 9]]).put('sacks', 24.8, 7.4).put('notice-board', 17.8, 17.2, { rot: N });
      s.each('oak', [[29, 3], [15.6, 2.4], [2.6, 19.6], [22, 19.6]]).scatter(['bush', 'flowers', 'tall-grass'], s.where((g, x) => (g === 'grass' || g === 'meadow') && x > 11), 0.22).clear(road, 0.4).clear(lane, 0.3);
      s.start([2, 17], [1.4, 18], [3, 17.8], [2.6, 16], [1, 16.6]);
    },
  },
  {
    id: 'troll-bridge',
    name: 'The Toll',
    summary: 'One stone bridge over a deep gorge, and somebody who lives under it.',
    tags: ['bridge', 'road', 'cliff', 'river', 'crossing', 'mountain', 'ambush', 'duel', 'rocks'],
    width: 30,
    depth: 20,
    fill: 'grass',
    ambience: { time: 'day', weather: 'clear', table: 'wood', sound: 'river' },
    draw(s) {
      s.level(s.all(), 6).roll(1, 8);
      const gorge: [number, number][] = [[14, -1], [15.6, 5], [14.4, 10], [16, 15], [15, 21]];
      s.level(s.along(gorge, 9.6, 0.2), 4).ground('rock', s.along(gorge, 9.6, 0.2)).level(s.along(gorge, 7.2, 0.16), 1).level(s.along(gorge, 4.6, 0.1), 0).ground('shallows', s.along(gorge, 4.4, 0.1)).ground('deep-water', s.along(gorge, 2, 0.1));
      const road = [...s.along([[-1, 10], [5, 10.4], [11, 10]], 2.4), ...s.along([[19, 10], [25, 9.6], [31, 10]], 2.4)];
      s.level(road, 6).over(['grass', 'rock'], 'cobble', road);
      s.level(s.rect(9, 8, 2, 4), 6).level(s.rect(19, 8, 2, 4), 6);
      s.put('stone-bridge', 15, 10, { rot: E, scale: 2.7 });
      const den = s.blob(11.4, 13.6, 1.8, 0.1);
      s.level(den, 1).ground('dirt', den).put('skull-pile', 11, 13.2).put('bones', 12, 14).put('campfire', 11.8, 12.9, { state: 'lit' }).put('gold-pile', 10.8, 14.2, { scale: 0.7 });
      s.each('pillar', [[10, 8.3], [10, 11.7], [20, 8.3], [20, 11.7]], { scale: 0.7 }).put('signpost', 6.4, 8.6).put('cart', 24, 12.4, { rot: 1.8 });
      s.scatter(['pine', 'oak', 'bush', 'rock'], s.where((g, x) => g === 'grass' && (x < 9 || x > 21)), 0.5).scatter(['rock', 'boulder'], s.where((g) => g === 'rock'), 0.3).clear(road, 0.6);
      s.start([2, 10], [1.4, 11], [3, 11], [2, 9], [3.4, 9.6]);
    },
  },
  {
    id: 'white-road',
    name: 'The White Road',
    summary: 'A road between a wall of ice and a drop into fog, with snow above that waits for a loud noise.',
    tags: ['snow', 'pass', 'cliff', 'mountain', 'road', 'winter', 'climb', 'ambush', 'travel'],
    width: 34,
    depth: 20,
    fill: 'snow',
    ambience: { time: 'day', weather: 'snow', table: 'slate', sound: 'wind' },
    draw(s) {
      s.level(s.all(), 4);
      const edge = (x: number) => 14.6 + Math.sin(x * 0.35) * 1.4;
      const wall = (x: number) => 6.4 + Math.sin(x * 0.3 + 1) * 1.3;
      s.ground('void', s.where((_, x, z) => z > edge(x))).ground('rock', s.where((g, x, z) => g !== 'void' && z > edge(x) - 1));
      s.raise(s.where((_, x, z) => z < wall(x)), 5).raise(s.where((_, x, z) => z < wall(x) - 2.4), 3).ground('ice', s.where((_, x, z) => z < wall(x) && z > wall(x) - 1.4));
      const road = s.along([[-1, 11.4], [7, 12], [14, 10.6], [21, 9.4], [28, 11], [35, 11.6]], 2.4, 0.1);
      s.over(['snow'], 'gravel', road);
      s.scatter(['snow-pine', 'rock'], s.where((g, x, z) => g === 'snow' && z < wall(x) - 2.4), 0.45).scatter(['rock'], s.where((g) => g === 'rock'), 0.3).clear(road, 0.4);
      s.each('icicles', [[5, 7.8], [12.4, 6.6], [18.6, 5.8], [26, 7.2], [30, 7.9]], { scale: 1.3 }).each('boulder', [[10, 13], [24.4, 12.6], [16.8, 8.2]]).each('spire', [[3, 2.6], [20.4, 2.2], [31, 3]], { scale: 0.8 });
      s.put('wagon', 19.4, 10.6, { rot: 1.8, label: 'Overturned' }).each('crate', [[20.8, 11.2], [18.2, 11.6]]).put('sacks', 21.4, 10.4).put('blood', 18.8, 12).put('stone-arch', 28.6, 10.9, { rot: E }).put('grave-cross', 12.6, 12.6).put('campfire', 8.4, 10, { state: 'out' });
      s.zone('Loose snow', '#bfe3ff', s.rect(13, 7, 10, 5), { hidden: true, notes: 'A loud noise brings it down. Whoever stands here is swept towards the edge.', effect: { hazard: 'The snow may come down' } });
      s.pin(19.4, 10.6, 'The wagon', { icon: 'info', hidden: false, text: 'The horses are gone. The lines were cut, not torn.' });
      s.start([2, 11.6], [1.2, 10.8], [1.4, 12.4], [3, 10.8], [3.2, 12.4]);
    },
  },
];
