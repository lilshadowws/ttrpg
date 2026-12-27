/** Rooms, corridors and doors that hang together, with something in every room. */
import { propDefOr } from '../model/catalog';
import { propFits } from '../model/edit';
import { edgeKey } from '../model/grid';
import { propCovers } from '../model/props';
import type { WallKind } from '../model/types';
import type { TerrainId } from '../model/terrain';
import { E, N, S, W, type Sketch, type Spot } from '../presets/sketch';
import { nameOf } from './words';

interface Room {
  x: number;
  z: number;
  width: number;
  depth: number;
}

const NOTHING = -2;
const CORRIDOR = -1;

const middle = (room: Room) => ({ x: room.x + Math.floor(room.width / 2), z: room.z + Math.floor(room.depth / 2) });
const distance = (a: Room, b: Room) => {
  const [p, q] = [middle(a), middle(b)];
  return Math.abs(p.x - q.x) + Math.abs(p.z - q.z);
};

export function drawDungeon(s: Sketch, wanted: number, look: { floor: TerrainId; hall: TerrainId; wall: WallKind }) {
  s.board.name = nameOf(s, 'dungeon');
  const rooms = placeRooms(s, wanted);
  const owner = new Int16Array(s.width * s.depth).fill(NOTHING);
  rooms.forEach((room, i) => {
    for (const c of s.rect(room.x, room.z, room.width, room.depth)) owner[c.z * s.width + c.x] = i;
  });

  // Every room is joined to the closest one that is joined already. A few more ways make circles to run in.
  const ways: [number, number][] = [];
  const joined = [0];
  while (joined.length < rooms.length) {
    let best: [number, number] | null = null;
    for (const a of joined)
      for (let b = 0; b < rooms.length; b++) if (!joined.includes(b) && (!best || distance(rooms[a], rooms[b]) < distance(rooms[best[0]], rooms[best[1]]))) best = [a, b];
    if (!best) break;
    ways.push(best);
    joined.push(best[1]);
  }
  for (let i = 0; i < Math.floor(rooms.length / 4); i++) {
    const [a, b] = [s.int(0, rooms.length - 1), s.int(0, rooms.length - 1)];
    if (a !== b && distance(rooms[a], rooms[b]) < 18 && !ways.some((way) => way.includes(a) && way.includes(b))) ways.push([a, b]);
  }
  const doors = new Set<string>();
  for (const [a, b] of ways) dig(s, owner, doors, middle(rooms[a]), middle(rooms[b]));

  s.ground(look.floor, s.where((_, x, z) => owner[z * s.width + x] >= 0));
  s.ground(look.hall, s.where((_, x, z) => owner[z * s.width + x] === CORRIDOR));
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= s.width || z >= s.depth ? NOTHING : owner[z * s.width + x]);
  for (let z = 0; z <= s.depth; z++)
    for (let x = 0; x <= s.width; x++) {
      if (x < s.width && at(x, z) !== at(x, z - 1)) s.board.walls[edgeKey('h', x, z)] = { kind: look.wall };
      if (z < s.depth && at(x, z) !== at(x - 1, z)) s.board.walls[edgeKey('v', x, z)] = { kind: look.wall };
    }

  // The way in is as far from the last room as possible.
  const far = furthest(rooms, ways, 0);
  const entrance = furthest(rooms, ways, far);
  const doorsOf = rooms.map((_, i) => [...doors].filter((key) => sidesOf(key, at).includes(i)));
  for (const key of doors) {
    const [dir, x, z] = readEdge(key);
    const sides = sidesOf(key, at);
    const alone = sides.some((i) => i >= 0 && i !== entrance && i !== far && doorsOf[i].length === 1);
    if (sides.includes(far)) s.door(dir, x, z, 'gate', { kind: look.wall });
    else if (alone && s.chance(0.3)) s.door(dir, x, z, 'door', { secret: true, dc: 15, kind: look.wall });
    else if (s.chance(0.3)) s.door(dir, x, z, 'arch', { kind: look.wall });
    else s.door(dir, x, z, 'door', { kind: look.wall, ...(!sides.includes(entrance) && s.chance(0.2) ? { state: 'locked', dc: 13 } : {}) });
  }

  // Nothing may stand in front of a door.
  const free = (room: Room, i: number) => {
    const near = doorsOf[i].map((key) => {
      const [dir, x, z] = readEdge(key);
      return dir === 'h' ? ([x + 0.5, z] as const) : ([x, z + 0.5] as const);
    });
    return (x: number, z: number, reach = 1.1) =>
      x > room.x + 0.3 && z > room.z + 0.3 && x < room.x + room.width - 0.3 && z < room.z + room.depth - 0.3 && near.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > reach);
  };
  const kinds = shuffled(s, Object.keys(FILLINGS) as (keyof typeof FILLINGS)[]);
  let turn = 0;
  rooms.forEach((room, i) => {
    const put: Put = (kind, x, z, options) => {
      // Moved a little when something stands there already, but never in front of a door.
      const open = free(room, i);
      const reach = propDefOr(kind).radius + 0.75;
      for (let tries = 0; tries < 12; tries++) {
        const [px, pz] = [x + s.between(-1, 1) * tries * 0.1, z + s.between(-1, 1) * tries * 0.1];
        if (!open(px, pz, reach) || !propFits(s.board, kind, { x: px, z: pz })) continue;
        s.put(kind, px, pz, options);
        const last = Object.keys(s.board.props).at(-1)!;
        if (propDefOr(kind).solid && !passable(s, room, doorsOf[i])) delete s.board.props[last];
        return;
      }
    };
    if (i === entrance) {
      put('banner', room.x + 1, room.z + 0.4);
      const c = middle(room);
      s.start([c.x + 0.5, c.z + 0.5], [c.x - 0.5, c.z + 0.5], [c.x + 0.5, c.z - 0.5], [c.x - 0.5, c.z - 0.5], [c.x + 1.5, c.z + 0.5]);
    } else (i === far ? lastRoom : FILLINGS[kinds[turn++ % kinds.length]])(s, room, put);
    for (const [x, z] of [[room.x + 1.2, room.z + 0.2], [room.x + room.width - 1.2, room.z + room.depth - 0.2]] as Spot[]) if (free(room, i)(x, z < room.z + 1 ? room.z + 0.4 : z - 0.2, 0.9)) s.hang('torch', x, z, { state: i === entrance || s.chance(0.7) ? 'lit' : 'out' });
  });
  s.scatter(['bones', 'rubble'], s.where((_, x, z) => at(x, z) === CORRIDOR), 0.1);
}

function placeRooms(s: Sketch, wanted: number): Room[] {
  const rooms: Room[] = [];
  for (let tries = 0; tries < 600 && rooms.length < wanted; tries++) {
    const [width, depth] = [s.int(4, 8), s.int(4, 7)];
    const room = { x: s.int(1, s.width - width - 1), z: s.int(1, s.depth - depth - 1), width, depth };
    if (rooms.every((one) => room.x > one.x + one.width + 1 || one.x > room.x + room.width + 1 || room.z > one.z + one.depth + 1 || one.z > room.z + room.depth + 1)) rooms.push(room);
  }
  return rooms;
}

const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Finds the cheapest way, digs the corridor and remembers where it goes through a wall. */
function dig(s: Sketch, owner: Int16Array, doors: Set<string>, from: { x: number; z: number }, to: { x: number; z: number }) {
  const [w, h] = [s.width, s.depth];
  const cost = new Float64Array(w * h).fill(Infinity);
  const before = new Int32Array(w * h).fill(-1);
  const open = new Set<number>();
  const goal = to.z * w + to.x;
  cost[from.z * w + from.x] = 0;
  open.add(from.z * w + from.x);
  while (open.size) {
    let here = -1;
    for (const one of open) if (here < 0 || cost[one] < cost[here]) here = one;
    if (here === goal) break;
    open.delete(here);
    const [x, z] = [here % w, Math.floor(here / w)];
    for (const [dx, dz] of STEPS) {
      const [nx, nz] = [x + dx, z + dz];
      // The rim stays solid, so that every corridor has a wall on both sides.
      if (nx < 1 || nz < 1 || nx >= w - 1 || nz >= h - 1) continue;
      const next = nz * w + nx;
      const [a, b] = [owner[here], owner[next]];
      const through = (a >= 0 || b >= 0) && a !== b;
      const price = (b === NOTHING ? 1.6 : 1) + (through && !doors.has(edgeBetween(x, z, nx, nz)) ? 9 : 0);
      if (cost[here] + price < cost[next]) {
        cost[next] = cost[here] + price;
        before[next] = here;
        open.add(next);
      }
    }
  }
  for (let here = goal; before[here] >= 0; here = before[here]) {
    const last = before[here];
    const [a, b] = [owner[here], owner[last]];
    if ((a >= 0 || b >= 0) && a !== b) doors.add(edgeBetween(here % w, Math.floor(here / w), last % w, Math.floor(last / w)));
  }
  for (let here = goal; here >= 0; here = before[here]) if (owner[here] === NOTHING) owner[here] = CORRIDOR;
}

const edgeBetween = (x: number, z: number, nx: number, nz: number): string => (x === nx ? edgeKey('h', x, Math.max(z, nz)) : edgeKey('v', Math.max(x, nx), z));

function readEdge(key: string): ['h' | 'v', number, number] {
  const [dir, x, z] = key.split(':');
  return [dir as 'h' | 'v', Number(x), Number(z)];
}

function sidesOf(key: string, at: (x: number, z: number) => number): number[] {
  const [dir, x, z] = readEdge(key);
  return [at(x, z), dir === 'h' ? at(x, z - 1) : at(x - 1, z)];
}

function furthest(rooms: readonly Room[], ways: readonly [number, number][], from: number): number {
  const steps = rooms.map(() => Infinity);
  steps[from] = 0;
  const queue = [from];
  for (const here of queue)
    for (const way of ways) {
      if (!way.includes(here)) continue;
      const next = way[0] === here ? way[1] : way[0];
      if (steps[next] > steps[here] + 1) {
        steps[next] = steps[here] + 1;
        queue.push(next);
      }
    }
  return steps.reduce((best, value, i) => (value > steps[best] ? i : best), from);
}

/** Whether every door of a room can be reached from every other one, around the things that stand in it. */
function passable(s: Sketch, room: Room, doors: readonly string[]): boolean {
  const solid = Object.values(s.board.props).filter((prop) => propDefOr(prop.kind).solid);
  const inRoom = (x: number, z: number) => x >= room.x && z >= room.z && x < room.x + room.width && z < room.z + room.depth;
  const free = (x: number, z: number) => inRoom(x, z) && !solid.some((prop) => propCovers(prop, propDefOr(prop.kind), { x: x + 0.5, z: z + 0.5 }));
  const goals = doors.map((key) => {
    const [dir, x, z] = readEdge(key);
    return inRoom(x, z) ? { x, z } : dir === 'h' ? { x, z: z - 1 } : { x: x - 1, z };
  });
  if (!goals.length) return true;
  const seen = new Set([`${goals[0].x}:${goals[0].z}`]);
  const queue = [goals[0]];
  for (const { x, z } of queue)
    for (const [dx, dz] of STEPS) {
      const key = `${x + dx}:${z + dz}`;
      if (seen.has(key) || !free(x + dx, z + dz)) continue;
      seen.add(key);
      queue.push({ x: x + dx, z: z + dz });
    }
  return goals.every(({ x, z }) => free(x, z) && seen.has(`${x}:${z}`));
}

function shuffled<T>(s: Sketch, items: readonly T[]): T[] {
  return items.map((item) => ({ item, at: s.rng() })).sort((a, b) => a.at - b.at).map(({ item }) => item);
}

type Put = (kind: string, x: number, z: number, options?: Parameters<Sketch['put']>[3]) => void;
type Filling = (s: Sketch, room: Room, put: Put) => void;

/** What the heroes came for. */
const lastRoom: Filling = (s, room, put) => {
  const c = { x: room.x + room.width / 2, z: room.z + room.depth / 2 };
  put('throne', c.x, room.z + 0.8);
  put('chest', c.x + 1.3, room.z + 0.8);
  put('gold-pile', c.x - 1.4, room.z + 0.9);
  for (const dx of [-1, 1]) put('brazier', c.x + dx * (room.width / 2 - 0.8), c.z + 0.6);
  s.pin(c.x, c.z, 'The last room', { icon: 'danger', color: '#ff6b5e', notes: 'This room is the furthest from the way in. A good place for whoever rules here.' });
};

const FILLINGS = {
  tomb: (_s, room, put) => {
    for (let x = room.x + 1.2; x < room.x + room.width - 0.6; x += 1.8) put('sarcophagus', x, room.z + room.depth / 2);
    put('urn', room.x + 0.7, room.z + 0.7);
    put('candles', room.x + room.width - 0.8, room.z + 0.8);
  },
  library: (s, room, put) => {
    for (let x = room.x + 0.8; x < room.x + room.width - 0.5; x += 1.1) put('bookshelf', x, room.z + 0.45, { rot: S });
    put('desk', room.x + room.width / 2, room.z + room.depth / 2, { rot: N });
    put('bookpile', room.x + room.width / 2 + 1, room.z + room.depth / 2 + s.between(-0.4, 0.4));
    put('candles', room.x + room.width / 2, room.z + room.depth / 2 - 0.9);
  },
  prison: (_s, room, put) => {
    for (let z = room.z + 0.8; z < room.z + room.depth - 0.5; z += 1.3) put('cage', room.x + 0.8, z);
    put('rack', room.x + room.width - 1, room.z + room.depth / 2);
    put('stool', room.x + room.width / 2, room.z + 1.2);
  },
  guards: (_s, room, put) => {
    put('round-table', room.x + room.width / 2, room.z + room.depth / 2);
    for (const [dx, dz] of [[-0.8, 0], [0.8, 0], [0, 0.8]]) put('stool', room.x + room.width / 2 + dx, room.z + room.depth / 2 + dz);
    put('weapon-rack', room.x + 0.5, room.z + room.depth / 2, { rot: E });
    put('bedroll', room.x + room.width - 0.8, room.z + 1);
    put('bedroll', room.x + room.width - 0.8, room.z + room.depth - 1);
  },
  store: (s, room, put) => {
    const cells = s.rect(room.x, room.z, room.width, 2);
    for (let i = 0; i < 6; i++) {
      const c = s.one(cells);
      put(s.one(['barrel', 'crate', 'sacks', 'urn']), c.x + 0.5, c.z + 0.5);
    }
    if (s.chance(0.5)) put('chest', room.x + room.width - 0.8, room.z + room.depth - 0.8, { rot: W });
  },
  shrine: (s, room, put) => {
    const c = { x: room.x + room.width / 2, z: room.z + room.depth / 2 };
    put('magic-circle', c.x, c.z);
    put(s.chance(0.5) ? 'altar' : 'blood-altar', c.x, room.z + 0.8);
    for (const [dx, dz] of [[-1.4, -1.2], [1.4, -1.2], [-1.4, 1.2], [1.4, 1.2]]) put('candles', c.x + dx, c.z + dz);
  },
  traps: (s, room, put) => {
    const c = { x: Math.floor(room.x + room.width / 2) + 0.5, z: Math.floor(room.z + room.depth / 2) + 0.5 };
    put('spikes', c.x, c.z);
    put('pressure-plate', c.x - 1, c.z);
    put(s.chance(0.5) ? 'pit' : 'fire-jet', c.x + 1, c.z);
    put('lever', room.x + room.width - 0.7, room.z + 0.7);
    s.pin(c.x, c.z + 1, 'A trap', { icon: 'danger', color: '#ff6b5e', notes: 'The plate sets off what lies beside it. The lever in the corner makes the room safe.' });
  },
  nest: (s, room, put) => {
    const cells = s.rect(room.x, room.z, room.width, room.depth);
    for (let i = 0; i < 4; i++) {
      const c = s.one(cells);
      put('web', c.x + 0.5, c.z + 0.5);
    }
    put('eggs', room.x + 1.2, room.z + 1.2);
    put('bones', room.x + room.width / 2, room.z + room.depth / 2);
  },
} satisfies Record<string, Filling>;
