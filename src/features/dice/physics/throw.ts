/**
 * Throws dice for real, ahead of time.
 *
 * A throw is simulated in one go with Rapier and recorded. Once it is known which face each die ends on, the die
 * is turned in its own frame so that the wanted value takes that place. The body of a die looks the same after such
 * a turn, so the recorded tumble stays physically exact and still ends on values that were decided beforehand.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import { seeded } from '@/core/random';
import {
  bodySymmetries,
  readableTurn,
  readOutcome,
  restHeight,
  type DieShape,
} from '../geometry/shapes';
import { qMul, qRandom, scale as scaleV, type Q4, type V3 } from '../geometry/vec';

export type Rapier = typeof RAPIER;

let loading: Promise<Rapier> | null = null;

/** Loads the physics engine once, in its own chunk. */
export function loadRapier(): Promise<Rapier> {
  loading ??= import('@dimforge/rapier3d-compat').then(async (m) => {
    const rapier = ((m as unknown as { default?: Rapier }).default ?? m) as Rapier;
    await rapier.init();
    return rapier;
  });
  return loading;
}

export interface Surface {
  friction: number;
  /** 0 is dead (velvet), 0.6 is lively (stone). */
  bounce: number;
}

/** What the physics needs to know about a tray. The floor is at y = 0. */
export interface Arena {
  /** Inner edge of the rim as x, z pairs, in order around the tray. */
  outline: readonly (readonly [number, number])[];
  /** Height of the visible rim. Above it an unseen wall keeps the dice in. */
  rim: number;
  floor: Surface;
  wall: Surface;
}

export interface DieToThrow {
  shape: DieShape;
  /** Radius in world units. */
  radius: number;
  /** Index into `shape.outcomes` that has to end on top. */
  wanted: number;
  /** Heavier materials push others aside. 1 is resin. */
  density?: number;
  /** Where this die starts. Left out, it starts in the thrower's hand. */
  from?: V3;
  /** Starts with a hop from where it lies, for rerolls and exploding dice. */
  hop?: boolean;
}

/** A die that already lies on the tray and stays there. */
export interface RestingDie {
  shape: DieShape;
  radius: number;
  position: V3;
  orientation: Q4;
}

export interface ThrowGesture {
  /** Where the hand opens, in world units. */
  origin: V3;
  /** Direction and speed of the hand, in world units per second. */
  velocity: V3;
}

export interface Hit {
  /** Seconds from the start. */
  time: number;
  die: number;
  against: 'floor' | 'wall' | 'die';
  /** Speed of the impact in world units per second. */
  speed: number;
  /** Where it happened. */
  x: number;
  z: number;
}

export interface ThrowRecording {
  dice: number;
  /** Seconds between two frames. */
  step: number;
  frames: number;
  /** x y z qx qy qz qw for each die, frame after frame. The wanted value is already on top at the end. */
  data: Float32Array;
  hits: Hit[];
  /** Seconds at which each die came to rest. */
  settledAt: number[];
  /** Times that a die leaning on something had to be knocked loose. */
  nudges: number;
  /** How well the numbers can be read from the near side, from -1 (all upside down) to 1. */
  readable: number;
}

export interface ThrowOptions {
  arena: Arena;
  dice: DieToThrow[];
  resting?: RestingDie[];
  seed: number;
  gesture?: ThrowGesture;
  /** World units per second squared. */
  gravity?: number;
}

/** Lower than on a real table, where dice of this size would be too fast to follow. */
export const GRAVITY = 190;
const DT = 1 / 120;
const RECORD_EVERY = 2;
const MAX_SECONDS = 7;
const FLAT = 0.9994;
/** Steps a die has to lie still before it counts as at rest, or before it gets a tap when it leans on something. */
const REST = 12;
const LEAN = 34;

/** Half the size of the arena along x and z. */
export function arenaExtent(arena: Arena): { x: number; z: number } {
  let x = 0;
  let z = 0;
  for (const [px, pz] of arena.outline) {
    x = Math.max(x, Math.abs(px));
    z = Math.max(z, Math.abs(pz));
  }
  return { x, z };
}

/** Distance from a point to the nearest edge of the arena, positive inside. */
export function insideArena(arena: Arena, x: number, z: number): number {
  let best = Infinity;
  const pts = arena.outline;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ez = bz - az;
    const l = Math.hypot(ex, ez) || 1;
    // Outlines run counter-clockwise seen from above (x right, z towards the viewer), so inside is this side.
    const d = ((x - ax) * ez - (z - az) * ex) / l;
    best = Math.min(best, d);
  }
  return best;
}

export function simulateThrow(rapier: Rapier, options: ThrowOptions): ThrowRecording {
  const { arena, dice, resting = [], seed } = options;
  const gravity = options.gravity ?? GRAVITY;
  const random = seeded(seed);
  const world = new rapier.World({ x: 0, y: -gravity, z: 0 });
  world.timestep = DT;
  world.numSolverIterations = 8;
  const events = new rapier.EventQueue(true);

  const floorHandles = new Set<number>();
  const wallHandles = new Set<number>();
  buildArena(rapier, world, arena, floorHandles, wallHandles);

  for (const r of resting) {
    const bodyDesc = rapier.RigidBodyDesc.fixed()
      .setTranslation(r.position[0], r.position[1], r.position[2])
      .setRotation({
        x: r.orientation[0],
        y: r.orientation[1],
        z: r.orientation[2],
        w: r.orientation[3],
      });
    const rb = world.createRigidBody(bodyDesc);
    world.createCollider(
      hull(rapier, r.shape, r.radius).setFriction(0.15).setRestitution(0.35),
      rb,
    );
  }

  const starts = startingPlaces(options, random);
  const dieOf = new Map<number, number>();
  const bodies = dice.map((d, i) => {
    const s = starts[i];
    const desc = rapier.RigidBodyDesc.dynamic()
      .setTranslation(s.position[0], s.position[1], s.position[2])
      .setRotation({
        x: s.orientation[0],
        y: s.orientation[1],
        z: s.orientation[2],
        w: s.orientation[3],
      })
      .setLinvel(s.velocity[0], s.velocity[1], s.velocity[2])
      .setAngvel({ x: s.spin[0], y: s.spin[1], z: s.spin[2] })
      .setLinearDamping(0.06)
      .setAngularDamping(0.22)
      .setCcdEnabled(true);
    const rb = world.createRigidBody(desc);
    const collider = world.createCollider(
      hull(rapier, d.shape, d.radius)
        .setDensity(d.density ?? 1)
        .setFriction(0.4)
        .setRestitution(0.42)
        .setActiveEvents(rapier.ActiveEvents.COLLISION_EVENTS),
      rb,
    );
    dieOf.set(collider.handle, i);
    return rb;
  });

  const n = dice.length;
  const maxFrames = Math.ceil(MAX_SECONDS / (DT * RECORD_EVERY)) + 2;
  let data = new Float32Array(n * 7 * Math.min(maxFrames, 260));
  let frames = 0;
  const hits: Hit[] = [];
  const settledAt = new Array<number>(n).fill(0);
  const still = new Array<number>(n).fill(0);
  const done = new Array<boolean>(n).fill(false);
  const before: V3[] = starts.map((s) => s.velocity);
  const calm = dice.map((d) => (d.shape.body === 'coin' ? 1.1 : d.shape.solid.faces.length > 30 ? 1 : 2.2));
  let nudges = 0;

  const record = () => {
    if ((frames + 1) * n * 7 > data.length) {
      const larger = new Float32Array(Math.min(maxFrames * n * 7, data.length * 2));
      larger.set(data);
      data = larger;
    }
    let o = frames * n * 7;
    for (const b of bodies) {
      const p = b.translation();
      const q = b.rotation();
      data[o++] = p.x;
      data[o++] = p.y;
      data[o++] = p.z;
      data[o++] = q.x;
      data[o++] = q.y;
      data[o++] = q.z;
      data[o++] = q.w;
    }
    frames++;
  };

  record();
  const maxSteps = Math.floor(MAX_SECONDS / DT);
  for (let step = 1; step <= maxSteps; step++) {
    world.step(events);
    const time = step * DT;
    events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = dieOf.get(h1);
      const b = dieOf.get(h2);
      const die = a ?? b;
      if (die === undefined) return;
      const other = a === undefined ? h1 : h2;
      const v = before[die];
      const against = floorHandles.has(other) ? 'floor' : wallHandles.has(other) ? 'wall' : 'die';
      const w = a !== undefined && b !== undefined ? before[b] : ([0, 0, 0] as V3);
      const speed =
        against === 'floor'
          ? Math.abs(v[1])
          : Math.hypot(v[0] - w[0], against === 'wall' ? 0 : v[1] - w[1], v[2] - w[2]);
      const p = bodies[die].translation();
      if (speed > 3) hits.push({ time, die, against, speed, x: p.x, z: p.z });
    });

    let resting = 0;
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      const v = b.linvel();
      const w = b.angvel();
      before[i] = [v.x, v.y, v.z];
      const speed = Math.hypot(v.x, v.y, v.z) + dice[i].radius * Math.hypot(w.x, w.y, w.z);
      still[i] = speed < 0.9 ? still[i] + 1 : 0;
      // Coins spin on their edge and balls roll on for ages. The longer they take, the more the tray slows them.
      if (time > calm[i] && step % 12 === 0) {
        const drag = (time - calm[i]) * 2.4;
        b.setAngularDamping(0.22 + drag);
        b.setLinearDamping(0.06 + drag * 0.6);
      }
      if (still[i] >= REST) {
        if (!done[i]) {
          const q = b.rotation();
          const p = b.translation();
          const o: Q4 = [q.x, q.y, q.z, q.w];
          const { index, flatness } = readOutcome(dice[i].shape, o);
          const height = restHeight(dice[i].shape, index) * dice[i].radius;
          if (flatness > FLAT && Math.abs(p.y - height) < 0.12 * dice[i].radius) {
            done[i] = true;
            settledAt[i] = time;
          } else if (still[i] >= LEAN && step < maxSteps - 160) {
            // Leaning on the rim or on another die. Give it a tap towards the middle, as a player would.
            const r = Math.hypot(p.x, p.z) || 1;
            const push = 7 + 9 * random();
            const m = b.mass();
            b.applyImpulse(
              {
                x: m * (-(p.x / r) * push + (random() - 0.5) * 16),
                y: m * (24 + 16 * random()),
                z: m * (-(p.z / r) * push + (random() - 0.5) * 16),
              },
              true,
            );
            b.setAngvel(
              { x: (random() - 0.5) * 26, y: (random() - 0.5) * 26, z: (random() - 0.5) * 26 },
              true,
            );
            nudges++;
            still[i] = 0;
          }
        }
      } else if (done[i] && still[i] === 0 && speed > 2.5) {
        done[i] = false; // Something bumped into it.
      }
      if (done[i]) resting++;
    }
    if (step % RECORD_EVERY === 0) record();
    if (resting === n) break;
  }
  record();

  // Put each wanted value where the die came to rest.
  const last = (frames - 1) * n * 7;
  let readable = 0;
  for (let i = 0; i < n; i++) {
    const o = last + i * 7 + 3;
    const final: Q4 = [data[o], data[o + 1], data[o + 2], data[o + 3]];
    const landed = readOutcome(dice[i].shape, final).index;
    const { turn, upright } = readableTurn(dice[i].shape, dice[i].wanted, landed, final, random());
    readable += upright / n;
    if (bodySymmetries(dice[i].shape.body).length === 0) continue;
    for (let f = 0; f < frames; f++) {
      const k = f * n * 7 + i * 7 + 3;
      const q = qMul([data[k], data[k + 1], data[k + 2], data[k + 3]], turn);
      data[k] = q[0];
      data[k + 1] = q[1];
      data[k + 2] = q[2];
      data[k + 3] = q[3];
    }
  }

  world.free();
  events.free();
  return {
    dice: n,
    step: DT * RECORD_EVERY,
    frames,
    data: data.subarray(0, frames * n * 7),
    hits,
    settledAt,
    nudges,
    readable,
  };
}

/**
 * Throws a few times with different luck and keeps the prettiest: no die had to be tapped loose, it does not drag on,
 * and the numbers stand upright. The values are the same in all of them, so this changes nothing about the roll.
 */
export function bestThrow(rapier: Rapier, options: ThrowOptions, tries = 5, budget = 70): ThrowRecording {
  const start = performance.now();
  let best: ThrowRecording | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < tries; i++) {
    // Every device has to pick the same throw, so only a very slow one is allowed to stop early.
    if (best && performance.now() - start > budget * (options.dice.length > 12 ? 2 : 1)) break;
    const made = simulateThrow(rapier, { ...options, seed: options.seed + i * 7919 });
    const seconds = (made.frames - 1) * made.step;
    const score = made.nudges * 1.2 + Math.max(0, seconds - 2.3) * 1.5 + Math.max(0, 1.3 - seconds) * 1.2 - made.readable * 0.7;
    if (score < bestScore) {
      best = made;
      bestScore = score;
    }
  }
  return best!;
}

const hullCache = new Map<string, Float32Array>();

function hull(rapier: Rapier, shape: DieShape, radius: number): RAPIER.ColliderDesc {
  const key = `${shape.body}:${radius.toFixed(4)}`;
  let points = hullCache.get(key);
  if (!points) {
    points = new Float32Array(shape.solid.vertices.flatMap((v) => [...scaleV(v, radius)]));
    if (hullCache.size > 200) hullCache.clear();
    hullCache.set(key, points);
  }
  const desc = rapier.ColliderDesc.convexHull(points);
  if (!desc) throw new Error(`No collision shape for ${shape.id}`);
  return desc;
}

function buildArena(
  rapier: Rapier,
  world: RAPIER.World,
  arena: Arena,
  floors: Set<number>,
  walls: Set<number>,
): void {
  const size = arenaExtent(arena);
  const floor = world.createCollider(
    rapier.ColliderDesc.cuboid(size.x + 20, 5, size.z + 20)
      .setTranslation(0, -5, 0)
      .setFriction(arena.floor.friction)
      .setRestitution(arena.floor.bounce),
  );
  floors.add(floor.handle);
  const pts = arena.outline;
  const thick = 4;
  for (let i = 0; i < pts.length; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ez = bz - az;
    const l = Math.hypot(ex, ez);
    if (l < 1e-6) continue;
    // Outward direction, for an outline that runs counter-clockwise seen from above.
    const ox = -ez / l;
    const oz = ex / l;
    const angle = Math.atan2(-ez, ex);
    const rotation = { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) };
    const cx = (ax + bx) / 2 + ox * thick;
    const cz = (az + bz) / 2 + oz * thick;
    const rim = world.createCollider(
      rapier.ColliderDesc.cuboid(l / 2 + 0.4, arena.rim / 2, thick)
        .setTranslation(cx, arena.rim / 2, cz)
        .setRotation(rotation)
        .setFriction(arena.wall.friction)
        .setRestitution(arena.wall.bounce),
    );
    walls.add(rim.handle);
    // Unseen and slippery, set back a little so that a die can kiss the top of the rim and still fall in.
    world.createCollider(
      rapier.ColliderDesc.cuboid(l / 2 + 0.4, 30, thick)
        .setTranslation(cx, arena.rim + 30, cz)
        .setRotation(rotation)
        .setFriction(0)
        .setRestitution(0.4),
    );
  }
}

interface Start {
  position: V3;
  orientation: Q4;
  velocity: V3;
  spin: V3;
}

/** Loose handful of dice, thrown from the near side of the tray or from where the player let go. */
function startingPlaces(options: ThrowOptions, random: () => number): Start[] {
  const { arena, dice, gesture } = options;
  const size = arenaExtent(arena);
  const reach = Math.max(size.x, size.z);
  const side = (random() - 0.5) * 1.1;
  const speed = 34 + reach * 2 + random() * 16;
  const hand: ThrowGesture = gesture ?? {
    origin: [side * size.x * 0.85, 7.5 + random() * 1.5, size.z * 0.74],
    velocity: [-side * speed * 0.8 + (random() - 0.5) * 14, -4 - random() * 12, -speed],
  };
  const v = Math.hypot(hand.velocity[0], hand.velocity[2]);
  const dir: [number, number] = v < 1 ? [0, -1] : [hand.velocity[0] / v, hand.velocity[2] / v];
  const across: [number, number] = [-dir[1], dir[0]];

  const inHand = dice.filter((d) => !d.from).length;
  const largest = Math.max(...dice.map((d) => d.radius));
  const gap = largest * 2.08;
  const columns = Math.max(
    1,
    Math.min(
      Math.floor((Math.min(size.x, size.z) * 1.35) / gap),
      Math.ceil(Math.sqrt(inHand * 1.7)),
    ),
  );
  let k = 0;
  return dice.map((d) => {
    const orientation = qRandom(random(), random(), random());
    const spin: V3 = [
      (random() - 0.5) * 2 * 20 + dir[1] * 20,
      (random() - 0.5) * 2 * 14,
      (random() - 0.5) * 2 * 20 - dir[0] * 20,
    ];
    if (d.from) {
      const towardsMiddle = Math.hypot(d.from[0], d.from[2]) || 1;
      return {
        position: [d.from[0], d.from[1] + 0.05, d.from[2]],
        orientation,
        velocity: [
          (-d.from[0] / towardsMiddle) * 10 + (random() - 0.5) * 20,
          52 + random() * 14,
          (-d.from[2] / towardsMiddle) * 10 + (random() - 0.5) * 20,
        ],
        spin,
      };
    }
    const column = k % columns;
    const row = Math.floor(k / columns);
    const layer = Math.floor(row / 3);
    k++;
    const inRow = Math.min(columns, inHand - row * columns);
    const a = (column - (inRow - 1) / 2) * gap + (random() - 0.5) * gap * 0.06;
    const back = (row % 3) * gap;
    const p: V3 = [
      hand.origin[0] + across[0] * a - dir[0] * back,
      hand.origin[1] + layer * gap + random() * 0.15 * gap,
      hand.origin[2] + across[1] * a - dir[1] * back,
    ];
    const wobble = 0.82 + random() * 0.36;
    return {
      position: keepInside(arena, p, d.radius * 1.05),
      orientation,
      velocity: [
        hand.velocity[0] * wobble + (random() - 0.5) * 9,
        hand.velocity[1] * wobble + (random() - 0.5) * 6,
        hand.velocity[2] * wobble + (random() - 0.5) * 9,
      ],
      spin,
    };
  });
}

/** Moves a starting place inside the walls. Heights stay as they are. */
function keepInside(arena: Arena, p: V3, margin: number): V3 {
  let [x, , z] = p;
  for (let i = 0; i < 24; i++) {
    const room = insideArena(arena, x, z);
    if (room >= margin) break;
    const r = Math.hypot(x, z) || 1;
    const pull = Math.min(r, margin - room + 0.02);
    x -= (x / r) * pull;
    z -= (z / r) * pull;
  }
  return [x, p[1], z];
}
