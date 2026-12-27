/** Caves, woods and villages. No two are the same. */
import { cellIndex } from '../model/grid';
import type { Point } from '../model/types';
import { E, N, S, W, type Sketch, type Spot } from '../presets/sketch';
import { nameOf } from './words';

/** The largest group of cells that hang together. */
function largest(s: Sketch, cells: readonly Point[]): Point[] {
  const left = new Map(cells.map((c) => [cellIndex(s.board, c.x, c.z), c]));
  let best: Point[] = [];
  for (const [key, first] of left) {
    left.delete(key);
    const group = [first];
    for (const c of group)
      for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const [x, z] = [c.x + dx, c.z + dz];
        if (x < 0 || z < 0 || x >= s.width || z >= s.depth) continue;
        const next = cellIndex(s.board, x, z);
        const found = left.get(next);
        if (!found) continue;
        left.delete(next);
        group.push(found);
      }
    if (group.length > best.length) best = group;
  }
  return best;
}

/** Up to `count` free cells around a place, for the heroes to stand on. */
function gather(s: Sketch, cells: readonly Point[], x: number, z: number, count = 5): Spot[] {
  return [...cells]
    .sort((a, b) => Math.hypot(a.x + 0.5 - x, a.z + 0.5 - z) - Math.hypot(b.x + 0.5 - x, b.z + 0.5 - z))
    .slice(0, count)
    .map((c) => [c.x + 0.5, c.z + 0.5] as const);
}

export function drawCave(s: Sketch) {
  s.board.name = nameOf(s, 'cave');
  const [w, h] = [s.width, s.depth];
  // Hollows joined by tunnels, with uneven walls. The first one is the way in.
  const hollows: { x: number; z: number; r: number }[] = [];
  for (let tries = 0; tries < 300 && hollows.length < 7; tries++) {
    const one = { x: s.between(5, w - 5), z: s.between(5, h - 5), r: s.between(2.6, 4.4) };
    if (hollows.every((other) => Math.hypot(one.x - other.x, one.z - other.z) > one.r + other.r + 0.8)) hollows.push(one);
  }
  hollows.sort((a, b) => a.x - b.x);
  const found = new Map<number, Point>();
  const add = (cells: readonly Point[]) => {
    for (const c of cells) if (c.x > 0 && c.z > 0 && c.x < w - 1 && c.z < h - 1) found.set(cellIndex(s.board, c.x, c.z), c);
  };
  hollows.forEach((one, i) => {
    add(s.blob(one.x, one.z, one.r, 0.4, i * 31));
    if (i === 0) return;
    const near = hollows.slice(0, i).reduce((best, other) => (Math.hypot(one.x - other.x, one.z - other.z) < Math.hypot(one.x - best.x, one.z - best.z) ? other : best));
    add(s.along([[near.x, near.z], [(near.x + one.x) / 2 + s.between(-2, 2), (near.z + one.z) / 2 + s.between(-2, 2)], [one.x, one.z]], s.between(1.6, 2.6), 0.4));
  });
  const cells = largest(s, [...found.values()]);
  s.plan(cells, 'cave', 'cave');
  s.over(['cave'], 'rock', s.patches(cells, 0.3, 4));
  const first = hollows[0];
  const last = hollows[hollows.length - 1];
  const pool = hollows[Math.floor(hollows.length / 2)];
  const water = s.blob(pool.x, pool.z, pool.r * 0.6, 0.3, 5);
  s.over(['cave', 'rock'], 'shallows', water);
  s.over(['cave', 'rock'], 'fungus', s.blob(last.x, last.z, last.r * 0.8, 0.4, 9));
  const dry = s.where((g, x, z) => (g === 'cave' || g === 'rock') && Math.hypot(x - first.x, z - first.z) > 2.6);
  // Tunnels stay free, so that nobody has to climb over a stalagmite to go on.
  const roomy = dry.filter((c) => s.disc(c.x, c.z, 1).every((n) => s.at(n.x, n.z) !== 'void'));
  s.scatter(['stalagmites', 'rock', 'crystals'], roomy, 0.55).scatter(['mushrooms', 'giant-mushroom'], s.where((g) => g === 'fungus'), 0.7).scatter(['bones'], roomy, 0.1);
  s.near('campfire', first.x + 1.4, first.z).near('chest', last.x, last.z, { rot: N }).near(s.chance(0.5) ? 'eggs' : 'gold-pile', last.x + 1.2, last.z + 0.6);
  s.start(...gather(s, s.where((g) => g === 'cave' || g === 'rock'), first.x - 0.6, first.z));
  s.pin(last.x, last.z, 'The deepest part', { icon: 'danger', color: '#ff6b5e', notes: 'Whatever lives here sleeps in this hollow.' });
}

const HEARTS = ['camp', 'stones', 'tree', 'ruin', 'den'] as const;

export function drawForest(s: Sketch) {
  s.board.name = nameOf(s, 'forest');
  const [w, h] = [s.width, s.depth];
  s.over(['forest'], 'grass', s.patches(s.all(), 0.42, 6)).over(['forest'], 'moss', s.patches(s.all(), 0.22, 4, 9)).roll(1, 9);
  const heart = { x: w * s.between(0.55, 0.72), z: h * s.between(0.35, 0.65) };
  const glade = s.blob(heart.x, heart.z, 4.2, 0.25);
  const entry = h * s.between(0.3, 0.7);
  const route: Spot[] = [[-1, entry], [w * 0.25, entry + s.between(-3, 3)], [heart.x - 3, heart.z], [heart.x + 3, heart.z + s.between(-2, 2)], [w + 1, h * s.between(0.25, 0.75)]];
  const path = s.along(route, 2, 0.25);
  s.level([...glade, ...s.along(route, 3.6)], 0);
  const brookAt = w * s.between(0.3, 0.42);
  const brook = s.chance(0.6) ? s.along([[brookAt, -1], [brookAt + s.between(-2, 2), h * 0.35], [brookAt + s.between(-2, 2), h * 0.7], [brookAt + s.between(-3, 3), h + 1]], 1.8, 0.3) : [];
  s.level(brook, 0).ground('grass', glade).ground('shallows', brook).ground('dirt', s.minus(path, brook));
  const trees = s.one([['oak', 'birch', 'oak', 'pine'], ['pine', 'pine', 'birch'], ['autumn-tree', 'oak', 'birch']]);
  s.scatter(trees, s.minus(s.where((g) => g === 'forest' || g === 'moss' || g === 'grass'), glade), 0.85);
  s.scatter(['ferns', 'bush', 'mushrooms', 'stump', 'log'], s.minus(s.where((g) => g === 'forest' || g === 'grass'), glade), 0.4);
  s.scatter(['flowers', 'tall-grass'], glade, 0.15).scatter(['rock', 'boulder'], s.where((g) => g === 'moss'), 0.3);
  s.clear(path, 0.6).clear(brook, 0.2);
  // The path comes from the left and runs on to the right through the glade.
  const { x, z } = heart;
  const kind = s.one(HEARTS);
  if (kind === 'camp') s.put('campfire', x, z - 1.8).put('tent', x - 2.2, z - 3, { rot: 0.5 }).put('tent', x + 2, z - 3.1, { rot: -0.5 }).near('sacks', x + 1.2, z + 2.2).near('bedroll', x - 1.4, z + 2);
  if (kind === 'stones') s.ring('standing-stone', x, z, 3.1, 7).put('magic-circle', x, z, { state: 'dormant' });
  if (kind === 'tree') s.put('great-tree', x, z - 3).near('shrine', x + 1.8, z - 1.8).near('flowers', x - 1.8, z + 2);
  if (kind === 'ruin') s.fence(Math.floor(x) - 2, Math.floor(z) - 4, 5, 3, 'ruin').gap('h', Math.floor(x), Math.floor(z) - 1).put('statue', Math.floor(x) + 0.5, Math.floor(z) - 3.2).near('rubble', x + 2.6, z + 2).near('broken-pillar', x - 2.4, z + 2);
  if (kind === 'den') s.put('boulder', x - 1.6, z - 2.6, { scale: 1.3 }).put('boulder', x + 1.4, z - 2.8, { scale: 1.2 }).put('rib-cage', x, z + 2.6).near('bones', x + 1.8, z + 1.8).near('skull-pile', x, z - 1.8);
  s.clear(s.rect(0, Math.floor(entry) - 2, 4, 5), 0.2);
  s.start(...gather(s, s.where((g, cx) => g === 'dirt' && cx < 6), 2, entry));
}

export function drawVillage(s: Sketch) {
  s.board.name = nameOf(s, 'village');
  const [w, h] = [s.width, s.depth];
  const at = Math.round(h / 2 + s.between(-1.5, 1.5));
  const square = { x: Math.round(w * s.between(0.42, 0.58)), z: at };
  const road = s.along([[-1, at + s.between(-2, 2)], [w * 0.25, at], [square.x, at], [w * 0.75, at], [w + 1, at + s.between(-2, 2)]], 2.4, 0.1);
  const lane = s.along([[square.x, at], [square.x + s.between(-2, 2), s.chance(0.5) ? -1 : h + 1]], 1.8, 0.1);
  const plaza = s.disc(square.x, square.z, 3);
  s.over(['grass'], 'meadow', s.patches(s.all(), 0.3, 5)).ground('dirt', [...road, ...lane]).ground('cobble', plaza);
  s.put(s.chance(0.6) ? 'well' : 'fountain', square.x + 0.5, square.z + 0.5).put('notice-board', square.x - 1.7, square.z - 1.8);
  if (s.chance(0.7)) s.put('stall', square.x + 2.2, square.z - 1.6, { rot: W });

  // Yards on both sides of the road. Each has a house that looks at it, a garden or a field.
  const taken = new Set([...road, ...lane, ...plaza].map((c) => cellIndex(s.board, c.x, c.z)));
  const free = (x: number, z: number, width: number, depth: number) =>
    x >= 0 && z >= 0 && x + width <= w && z + depth <= h && s.rect(x, z, width, depth).every((c) => !taken.has(cellIndex(s.board, c.x, c.z)));
  const take = (x: number, z: number, width: number, depth: number) => s.rect(x, z, width, depth).forEach((c) => taken.add(cellIndex(s.board, c.x, c.z)));
  for (const north of [true, false])
    for (let x = s.int(1, 2); x < w - 4; x += s.int(5, 6)) {
      const reach = [0, 1, 2, 3].find((back) => free(x, north ? at - 5 - back : at + 2 + back, 4, 4));
      if (reach === undefined) continue;
      const z = north ? at - 5 - reach : at + 2 + reach;
      take(x, z, 4, 4);
      s.put(s.one(['house', 'cottage', 'cottage']), x + 2, z + 2, { rot: north ? S : N });
      const front = north ? z + 3.7 : z + 0.3;
      s.near(s.one(['barrel', 'crate', 'bench', 'sacks']), x + 0.4, front);
      const behind = north ? z - 4 : z + 4;
      if (!free(x, behind, 4, 4)) continue;
      take(x, behind, 4, 4);
      const use = s.one(['field', 'garden', 'washing', 'pen']);
      if (use === 'field') s.ground('field', s.rect(x, behind, 4, 4)).scatter(['crops'], s.rect(x, behind, 4, 4), 1).near('scarecrow', x + 2, behind + 2);
      if (use === 'garden') s.fence(x, behind, 4, 4, 'hedge').gap('h', x + 1, north ? behind + 4 : behind).scatter(['flowers', 'berry-bush'], s.rect(x, behind, 4, 4), 0.6);
      if (use === 'washing') s.put('washing-line', x + 2, behind + 2).near('hay', x + 1, behind + 3);
      if (use === 'pen') s.fence(x, behind, 4, 4, 'fence').gap('h', x + 1, north ? behind + 4 : behind).near('hay', x + 3, behind + 1).near('cart', x + 1.4, behind + 1.6, { rot: E });
    }
  s.each('lamp-post', [[square.x - 2.6, square.z + 2.4], [square.x + 3, square.z + 2.4]]);
  s.scatter(['oak', 'birch', 'bush', 'flowers'], s.where((g, x, z) => (g === 'grass' || g === 'meadow') && !taken.has(cellIndex(s.board, x, z))), 0.4).clear([...road, ...lane], 0.3);
  s.start(...gather(s, s.where((g, x) => g === 'dirt' && x < 6), 2, at));
}
