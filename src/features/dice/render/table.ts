/**
 * A tray you can throw dice on: the tray itself, the dice, the camera, the sound and the sparks in one object.
 *
 *   const table = new DiceTable(stage, { table: true });
 *   await table.setTray(design);
 *   await table.play(result, { look });      // settles when the dice lie still
 */
import { Color, Fog, PointLight, Vector3 } from 'three';
import type { RolledDie, RollResult } from '@/core/dice/types';
import { seeded } from '@/core/random';
import type { Stage } from '@/three';
import { playKnock, playResult } from '../audio/sounds';
import type { CollectionLook } from '../design/clean';
import { trayDice, type TrayDie } from '../design/collection';
import type { DieDesign, TrayDesign } from '../design/types';
import { outcomesFor } from '../geometry/shapes';
import { lerp, qAxisAngle, qConj, qMul, qSlerp, type Q4, type V3 } from '../geometry/vec';
import {
  arenaExtent,
  bestThrow,
  GRAVITY,
  insideArena,
  loadRapier,
  type DieToThrow,
  type ThrowGesture,
  type ThrowRecording,
} from '../physics/throw';
import { Bursts } from './bursts';
import { DiceField, type DieView } from './diceField';
import { restingPose } from './pose';
import { buildTray, STAGE_MOODS, type TrayModel } from './tray';

export type Motion = 'full' | 'short' | 'off';

export interface PlayOptions {
  look: CollectionLook;
  motion?: Motion;
  /** Another roll is waiting. */
  rush?: boolean;
  /** How the player threw, when they threw by hand. */
  gesture?: ThrowGesture | null;
}

export interface TableOptions {
  /** Stands on a wooden table. Off for a tray that floats over a page. */
  table: boolean;
  /** 2 for close-ups. */
  detail?: 1 | 2;
}

/** Most dice that are drawn. The rest of a huge roll only counts. */
export const MAX_SHOWN = 90;

/** A die on the tray. */
interface Lying {
  view: DieView;
  die: TrayDie;
}

interface Flight {
  record: ThrowRecording;
  lying: Lying[];
  /** Seconds of the recording. Starts below zero while the dice fly in. */
  at: number;
  speed: number;
  hit: number;
  /** Slows down before the end, for a moment that matters. */
  suspense: boolean;
  /** Where the dice were in the hand, to blend from. */
  held: { position: V3; rotation: Q4 }[] | null;
  done: () => void;
}

interface Tween {
  wait: number;
  seconds: number;
  age: number;
  run: (t: number) => void;
  end?: () => void;
}

export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** How many dice lie in a row, so that the last row is not left with a lonely one. */
function rowLength(count: number, most: number): number {
  if (count <= 5) return Math.min(count, most);
  const usual = Math.ceil(Math.sqrt(count * 1.8));
  const gaps = (n: number) => Math.ceil(count / n) * n - count;
  const [first = most, ...others] = [usual, usual + 1, usual - 1].filter((n) => n <= most);
  return others.reduce((best, n) => (gaps(n) < gaps(best) ? n : best), first);
}
const ease = (t: number) => t * t * (3 - 2 * t);
const out = (t: number) => 1 - (1 - t) ** 3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const DENSITY: Record<DieDesign['material'], number> = { resin: 1, gem: 1.5, glass: 1.3, metal: 3.4, pearl: 1.2, stone: 1.7, wood: 0.7, bone: 1.1 };
/** Colour of light for a result. */
const MOMENTS: Partial<Record<RollResult['outcome']['tone'], string>> = { triumph: '#ffd36a', hope: '#ffc65c', fear: '#a05cff', disaster: '#ff3b2a' };

const HAND = 5.2;
const FLY_IN = 0.16;

/** Nothing moves in a window that nobody sees, so everything there happens at once. */
const unseen = () => typeof document !== 'undefined' && document.hidden;

export class DiceTable {
  readonly field: DiceField;
  readonly bursts = new Bursts();
  /** Free space to keep around the tray, in CSS pixels. */
  padding: Padding = { top: 12, right: 12, bottom: 12, left: 12 };
  /** Degrees above the table, degrees around it, and how close. */
  readonly view = { height: 60, turn: 0, zoom: 1 };
  /** Follows the pointer a little, from -1 to 1. */
  readonly lean = { x: 0, y: 0 };
  /** Moves the camera towards the dice when they lie still. */
  pushIn = 0.12;
  sound = true;
  calm = false;
  tray: TrayModel | null = null;
  onSettle: ((result: RollResult) => void) | null = null;

  private readonly stage: Stage;
  private readonly options: TableOptions;
  private readonly moment = new PointLight('#ffffff', 0, 16, 1.6);
  private readonly lamp = new PointLight('#fff0dc', 0, 40, 1.5);
  private readonly random = seeded(4711);
  private readonly stopFrames: () => void;
  private lying: Lying[] = [];
  private leaving = new Set<DieView>();
  private flights: Flight[] = [];
  private tweens: Tween[] = [];
  private hand: { lying: Lying[]; at: V3; speed: V3; target: V3; spin: number[]; offsets: V3[]; time: number } | null = null;
  private grabbed: { lying: Lying; home: { position: V3; rotation: Q4 }; held: boolean; up: number; wait: number } | null = null;
  /** Counts the calls of `show`, so that only the last one counts. */
  private wish = 0;
  private shake = 0;
  private focus = { x: 0, z: 0, amount: 0 };
  private focusNow = { x: 0, z: 0, amount: 0 };
  private viewNow = { height: 60, turn: 0, zoom: 1, x: 0, y: 0 };
  private fitted = { key: '', distance: 30, dx: 0, dy: 0 };
  /** The same, but moving there gently when a panel opens or closes. */
  private fitNow = { size: '', distance: 30, dx: 0, dy: 0 };
  private wanted: TrayDesign | null = null;
  private level: string;
  private disposed = false;

  constructor(stage: Stage, options: TableOptions) {
    this.stage = stage;
    this.options = options;
    this.level = stage.quality.level;
    this.field = new DiceField(stage.quality.level, options.detail ?? 1);
    this.moment.position.set(0, 4, 0);
    this.lamp.position.set(-3.5, 8, 5);
    stage.scene.add(this.field.group, this.bursts.points, this.moment, this.lamp);
    stage.addGlow(this.moment, 0.5);
    this.stopFrames = stage.onFrame((delta, time) => this.frame(delta, time));
    document.addEventListener('visibilitychange', this.onSight);
  }

  private readonly onSight = () => {
    if (unseen()) this.finish();
  };

  /* --------------------------------------------------------------------------------------------- tray */

  /** Replaces the tray. The old one stays until the new one is ready. */
  async setTray(design: TrayDesign): Promise<void> {
    if (this.wanted && JSON.stringify(this.wanted) === JSON.stringify(design)) return;
    this.wanted = design;
    const made = await buildTray(this.stage, design, { table: this.options.table });
    if (this.disposed || this.wanted !== design) {
      made.dispose();
      return;
    }
    const reshaped = this.tray && (this.tray.design.shape !== design.shape || this.tray.design.size !== design.size);
    this.tray?.dispose();
    this.tray = made;
    this.field.light.uSunDir.value.copy(this.stage.key.position).sub(this.stage.key.target.position).normalize();
    this.field.light.uGround.value.copy(made.ground);
    if (reshaped) for (const l of this.lying) l.view.position = this.keepIn(l.view.position, l.view.radius);
    this.stage.invalidate();
  }

  private keepIn(p: V3, margin: number): V3 {
    if (!this.tray) return p;
    let [x, , z] = p;
    for (let i = 0; i < 30 && insideArena(this.tray.arena, x, z) < margin; i++) {
      x *= 0.94;
      z *= 0.94;
    }
    return [x, p[1], z];
  }

  /** Draws textures and compiles shaders before they are needed. */
  async prepare(dice: readonly TrayDie[]): Promise<void> {
    await this.field.prepare(dice.map((d) => d.model));
  }

  /** How big dice are, so that this many fit. */
  private dieSize(count: number): number {
    const size = this.tray ? arenaExtent(this.tray.arena) : { x: 9, z: 6.5 };
    return clamp(Math.sqrt((size.x * size.z * 3.4 * 0.21) / (Math.max(1, count) * 4)), 0.4, 1.42);
  }

  /* ----------------------------------------------------------------------------------------- showcase */

  /**
   * Lays dice out in rows, best side up, to look at before the throw. `live` is for changes to a design: the dice
   * stay where they are and only look different.
   */
  async show(dice: readonly TrayDie[], live = false): Promise<void> {
    const some = dice.slice(0, 40);
    const wish = ++this.wish;
    await this.prepare(some);
    if (this.disposed || wish !== this.wish || this.flights.length || this.hand) return;
    this.grabbed = null;
    const size = this.dieSize(some.length) * 1.02;
    const gap = size * 2.55;
    const extent = this.tray ? arenaExtent(this.tray.arena) : { x: 9, z: 6.5 };
    const columns = Math.max(1, rowLength(some.length, Math.max(1, Math.floor((extent.x * 1.72) / gap))));
    const rows = Math.ceil(some.length / columns);
    const free = [...this.lying];
    const next: Lying[] = some.map((die, i) => {
      const row = Math.floor(i / columns);
      const inRow = Math.min(columns, some.length - row * columns);
      const column = (i % columns) - (inRow - 1) / 2;
      const place = restingPose(die, size, [column * gap, 0, (row - (rows - 1) / 2) * gap * 0.98 + Math.abs(column) ** 1.7 * -0.1 + 0.3], (column * 7 * Math.PI) / 180);
      let at = free.findIndex((l) => l.die.model === die.model);
      if (at < 0 && live) {
        at = free.findIndex((l) => l.die.model.shape.sides === die.model.shape.sides && l.die.model.kind === die.model.kind);
        if (at >= 0) {
          const { view: was } = free[at];
          const view = this.field.add(die.model, was.seed);
          Object.assign(view, { position: was.position, rotation: was.rotation, radius: was.radius, shown: 1 });
          this.field.remove(was);
          free[at] = { view, die };
        }
      }
      if (at >= 0) {
        const [old] = free.splice(at, 1);
        const from = { p: old.view.position, q: old.view.rotation, r: old.view.radius, glow: old.view.glow, dim: old.view.dim };
        const far = Math.hypot(from.p[0] - place.position[0], from.p[2] - place.position[2]);
        this.tween(0.32, (t) => {
          const e = ease(t);
          const p = lerp(from.p, place.position, e);
          old.view.position = [p[0], p[1] + Math.sin(Math.PI * t) * Math.min(1.6, far * 0.3), p[2]];
          old.view.rotation = qSlerp(from.q, place.rotation, e);
          old.view.radius = from.r + (place.radius - from.r) * e;
          old.view.glow = from.glow * (1 - e);
          old.view.dim = from.dim * (1 - e);
        });
        return { view: old.view, die };
      }
      const view = this.field.add(die.model);
      view.position = place.position;
      view.rotation = place.rotation;
      view.radius = place.radius;
      view.shown = 0;
      this.tween(
        0.34,
        (t) => {
          view.shown = out(t);
          view.position = [place.position[0], place.position[1] + (1 - out(t)) * 1.5, place.position[2]];
        },
        i * 0.03,
      );
      return { view, die };
    });
    for (const l of free) this.dissolve(l.view);
    this.lying = next;
    this.focus.amount = 0;
    this.moment.intensity = 0;
    this.field.tidy(40);
  }

  /* ------------------------------------------------------------------------------- turning one die */

  /** Takes hold of the die under a point of the view, to look at it from all sides. */
  grab(x: number, y: number): TrayDie | null {
    const places = this.places();
    let best = -1;
    let near = 1.1;
    places.forEach((p, i) => {
      const d = Math.hypot(p.x - x, p.y - y) / p.r;
      if (d < near) {
        near = d;
        best = i;
      }
    });
    if (best < 0 || this.busy) return null;
    const l = this.lying[best];
    if (this.grabbed?.lying !== l) this.grabbed = { lying: l, home: { position: l.view.position, rotation: l.view.rotation }, held: true, up: 0, wait: 0 };
    this.grabbed.held = true;
    return l.die;
  }

  /** Turns the die in the fingers by a movement of the pointer in pixels. */
  turnGrabbed(dx: number, dy: number) {
    const g = this.grabbed;
    if (!g) return;
    const { camera } = this.stage;
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const turn = qMul(qAxisAngle([up.x, up.y, up.z], dx * 0.011), qAxisAngle([right.x, right.y, right.z], dy * 0.011));
    g.lying.view.rotation = qMul(turn, g.lying.view.rotation);
    g.up = 1;
  }

  /** Lets the die go. After a moment it lies down again as before. */
  releaseGrabbed() {
    if (this.grabbed) Object.assign(this.grabbed, { held: false, wait: this.grabbed.up ? 1.4 : 0 });
  }

  private moveGrabbed(delta: number) {
    const g = this.grabbed!;
    const { view } = g.lying;
    if (!g.held && (g.wait -= delta) <= 0) {
      g.up = 0;
      const k = 1 - Math.exp(-delta * 9);
      view.rotation = qSlerp(view.rotation, g.home.rotation, k);
      if (Math.abs(view.position[1] - g.home.position[1]) < 0.004) {
        Object.assign(view, g.home);
        this.grabbed = null;
        return;
      }
    }
    const [x, y, z] = g.home.position;
    view.position = lerp(view.position, [x, y + g.up * view.radius * 0.9, z], 1 - Math.exp(-delta * 12));
  }

  /* --------------------------------------------------------------------------------------------- throw */

  /** Throws the dice of a decided roll. Settles when they lie still. */
  async play(result: RollResult, options: PlayOptions): Promise<void> {
    const motion: Motion = options.motion ?? 'full';
    const dice = trayDice(options.look, result.dice.slice(0, MAX_SHOWN + 10)).slice(0, MAX_SHOWN);
    if (!this.tray || this.disposed) return;
    this.wish++;
    this.grabbed = null;
    this.finish();
    if (!dice.length) {
      this.clear();
      this.onSettle?.(result);
      return;
    }
    const [rapier] = await Promise.all([loadRapier(), this.field.prepare(dice.map((d) => d.model))]);
    if (this.disposed || !this.tray) return;
    const waves = new Map<number, TrayDie[]>();
    for (const die of dice) {
      const { wave } = die.dice[0];
      waves.set(wave, [...(waves.get(wave) ?? []), die]);
    }
    const size = this.dieSize(dice.length);
    const order = [...waves.keys()].sort((a, b) => a - b);
    this.focus.amount = 0;
    const fast = motion !== 'full' || options.rush === true;
    for (const wave of order) {
      const now = waves.get(wave)!;
      const last = wave === order[order.length - 1];
      await this.throwWave(rapier, now, {
        size,
        seed: result.seed + wave * 104729,
        first: wave === order[0],
        speed: options.rush ? 2 : motion === 'short' ? 1.6 : 1,
        fast,
        off: motion === 'off' || unseen(),
        suspense: last && !fast && (result.outcome.critical === true || result.outcome.tone === 'disaster'),
        gesture: wave === order[0] ? (options.gesture ?? null) : null,
      });
      if (this.disposed) return;
      if (!last && !fast) await this.wait(0.22);
    }
    this.celebrate(result, motion);
    if (this.sound && result.outcome.tone !== 'neutral') playResult(result.outcome.tone);
    this.onSettle?.(result);
  }

  private async throwWave(
    rapier: Parameters<typeof bestThrow>[0],
    dice: TrayDie[],
    how: { size: number; seed: number; first: boolean; speed: number; fast: boolean; off: boolean; suspense: boolean; gesture: ThrowGesture | null },
  ) {
    const { arena } = this.tray!;
    const chance = seeded(how.seed);
    const parents = dice.map((d) => {
      const id = d.dice[0].from;
      return id ? this.lying.find((l) => l.die.dice.some((r) => r.id === id)) : undefined;
    });
    // Dice that are rolled again leave their place. Dice that explode stay and send out another one.
    const again = new Set(parents.filter((p, i) => p && dice[i].dice[0].from && isPickedUp(p.die.dice, dice[i].dice[0])) as Lying[]);
    const toThrow: DieToThrow[] = dice.map((d, i) => {
      const { shape, design } = d.model;
      const options = outcomesFor(shape, d.natural);
      const radius = how.size * shape.scale * design.size;
      const parent = parents[i];
      return {
        shape,
        radius,
        wanted: options[Math.floor(chance() * options.length)],
        density: DENSITY[design.material],
        ...(parent
          ? {
              from: again.has(parent)
                ? parent.view.position
                : ([parent.view.position[0], parent.view.position[1] + (parent.view.radius + radius) * 1.04, parent.view.position[2]] as V3),
              hop: true,
            }
          : {}),
      };
    });
    const resting = how.first ? [] : this.lying.filter((l) => !again.has(l)).map((l) => ({ shape: l.die.model.shape, radius: l.view.radius, position: l.view.position, orientation: l.view.rotation }));
    const { level } = this.stage.quality;
    const tries = dice.length > 40 ? 1 : dice.length > 14 ? 2 : level === 'low' ? 3 : 5;
    const record = bestThrow(rapier, { arena, dice: toThrow, resting, seed: how.seed, ...(how.gesture ? { gesture: how.gesture } : {}) }, tries);

    /* Which die on the table becomes which die of the throw. */
    const held = this.hand;
    this.hand = null;
    const free = how.first ? [...(held?.lying ?? []), ...this.lying] : [];
    const bodies: Lying[] = dice.map((die, i) => {
      const parent = parents[i];
      if (parent && again.has(parent)) {
        this.lying = this.lying.filter((l) => l !== parent);
        this.field.remove(parent.view);
        const view = this.field.add(die.model);
        view.flash = 0.8;
        this.tween(0.25, (t) => (view.flash = 0.8 * (1 - t)));
        return { view, die };
      }
      const at = free.findIndex((l) => l.die.model === die.model);
      if (at >= 0) return { view: free.splice(at, 1)[0].view, die };
      const view = this.field.add(die.model);
      view.shown = 0;
      if (parent) view.flash = 1;
      return { view, die };
    });
    for (const l of free) this.dissolve(l.view, how.fast ? 0.15 : 0.28);
    if (how.first) this.lying = [];
    bodies.forEach((b, i) => {
      b.view.radius = b.view.shown > 0 ? b.view.radius : toThrow[i].radius;
      b.view.dim = 0;
    });

    if (how.off) {
      const end = (record.frames - 1) * record.step;
      bodies.forEach((b, i) => {
        const p = sample(record, i, end);
        b.view.position = p.position;
        b.view.rotation = p.rotation;
        b.view.radius = toThrow[i].radius;
        this.tween(0.2, (t) => (b.view.shown = Math.max(b.view.shown, t)));
      });
      this.lying.push(...bodies);
      await this.wait(0.2);
      return;
    }

    /* Dice on the tray are gathered up first, the others come out of the dark at the near side. */
    const known = bodies.filter((b) => b.view.shown > 0.5).length;
    const lead = parents.some(Boolean) || held ? 0 : FLY_IN;
    if (known && how.first && !held && !how.fast) {
      const from = bodies.map((b) => ({ p: b.view.position, q: b.view.rotation, r: b.view.radius, glow: b.view.glow }));
      await new Promise<void>((done) =>
        this.tween(
          0.3,
          (t) => {
            const e = ease(t);
            bodies.forEach((b, i) => {
              if (b.view.shown <= 0.5) return;
              const to = sample(record, i, -lead);
              const p = lerp(from[i].p, to.position, e);
              b.view.position = [p[0], p[1] + Math.sin(Math.PI * t) * 0.8, p[2]];
              b.view.rotation = qSlerp(from[i].q, to.rotation, e);
              b.view.radius = from[i].r + (toThrow[i].radius - from[i].r) * e;
              b.view.glow = from[i].glow * (1 - e);
            });
          },
          0,
          done,
        ),
      );
      if (this.disposed) return;
    }
    const handPlaces = held ? bodies.map((b) => ({ position: b.view.position, rotation: b.view.rotation })) : null;
    bodies.forEach((b, i) => {
      if (!held) b.view.radius = toThrow[i].radius;
      if (b.view.shown < 1) {
        const from = b.view.shown;
        const parent = parents[i];
        this.tween(parent ? 0.08 : lead * 0.9, (t) => {
          b.view.shown = from + (1 - from) * t;
          if (parent) b.view.flash = 1 - t;
        });
      }
    });
    this.lying.push(...bodies);
    await new Promise<void>((done) => {
      this.flights.push({ record, lying: bodies, at: -lead, speed: how.speed, hit: 0, suspense: how.suspense, held: handPlaces, done });
    });
  }

  /** Ends everything that is in the air at once. */
  finish() {
    for (const f of [...this.flights]) this.land(f);
    for (const t of this.tweens.splice(0)) {
      t.run(1);
      t.end?.();
    }
  }

  private land(f: Flight) {
    const end = (f.record.frames - 1) * f.record.step;
    f.lying.forEach((l, i) => {
      const p = sample(f.record, i, end);
      l.view.position = p.position;
      l.view.rotation = p.rotation;
      l.view.shown = 1;
    });
    this.flights = this.flights.filter((x) => x !== f);
    f.done();
  }

  /** Lights up what counts, greys out what does not, and marks a great or terrible result. */
  private celebrate(result: RollResult, motion: Motion) {
    const { tone } = result.outcome;
    const special = (l: Lying) => l.die.dice.some((d) => d.marks?.includes('critical') || d.marks?.includes('fumble'));
    const any = this.lying.some(special);
    let x = 0;
    let z = 0;
    let n = 0;
    for (const l of this.lying) {
      const kept = l.die.dice.some((d) => d.kept);
      const star = special(l);
      const from = { glow: l.view.glow, dim: l.view.dim };
      const target = kept ? (star ? 1 : any ? 0.3 : 0.45) : 0;
      this.tween(0.5, (t) => {
        l.view.glow = kept ? from.glow + (target - from.glow) * t + Math.sin(Math.PI * t) * 0.5 : from.glow * (1 - t);
        l.view.dim = kept ? from.dim * (1 - t) : from.dim + (0.78 - from.dim) * t;
      });
      if (star && motion !== 'off') {
        l.view.flash = 1;
        this.tween(0.45, (t) => (l.view.flash = 1 - t));
      }
      if (kept && (!any || star)) {
        x += l.view.position[0];
        z += l.view.position[2];
        n++;
      }
    }
    if (!n) return;
    x /= n;
    z /= n;
    this.focus = { x, z, amount: motion === 'full' && !this.calm ? 1 : 0 };
    const color = MOMENTS[tone];
    if (!color) return;
    const strong = tone === 'triumph' || tone === 'disaster';
    this.moment.color.set(color);
    this.moment.position.set(x, 4.6, z - 0.6);
    const peak = strong ? 58 : 24;
    this.tween(strong ? 2.6 : 1.8, (t) => (this.moment.intensity = peak * Math.min(1, t * 9) * (1 - t) ** 1.6 + peak * 0.1 * Math.min(1, t * 4)));
    if (motion === 'off' || this.calm) return;
    if (tone === 'triumph') {
      for (const l of this.lying.filter((v) => (any ? special(v) : v.die.dice.some((d) => d.kept))).slice(0, 4)) {
        const [px, py, pz] = l.view.position;
        this.bursts.celebrate(px, py + 0.4, pz, l.view.model.design.landing === 'none' ? color : l.view.model.design.colors[2], 1);
        this.tray?.ring(px, pz, 0.6, color);
      }
      this.shake = Math.max(this.shake, 0.25);
    } else if (tone === 'disaster') {
      this.shake = 0.7;
      for (const l of this.lying.filter(special).slice(0, 2)) {
        this.bursts.land('dust', l.view.position[0], l.view.position[2], '#401010', 1);
        this.tray?.ring(l.view.position[0], l.view.position[2], 1, color);
      }
    } else this.tray?.ring(x, z, 0.35, color);
  }

  /** Takes all dice off the tray. */
  clear(seconds = 0.3) {
    this.finish();
    if (this.hand) this.lying.push(...this.hand.lying);
    this.hand = null;
    for (const l of this.lying) this.dissolve(l.view, seconds);
    this.lying = [];
    this.focus.amount = 0;
  }

  private dissolve(view: DieView, seconds = 0.28) {
    if (this.leaving.has(view)) return;
    this.leaving.add(view);
    const from = view.shown;
    this.tween(
      seconds,
      (t) => (view.shown = from * (1 - t)),
      0,
      () => {
        this.leaving.delete(view);
        this.field.remove(view);
      },
    );
  }

  get empty() {
    return this.lying.length === 0;
  }

  get busy() {
    return this.flights.length > 0;
  }

  /* ---------------------------------------------------------------------------------------------- hand */

  /** Takes dice into the hand. Those that lie on the tray are picked up. */
  async hold(dice: readonly TrayDie[], x: number, y: number): Promise<boolean> {
    const some = dice.slice(0, MAX_SHOWN);
    await this.prepare(some);
    if (this.disposed || this.busy || this.hand || !this.tray) return false;
    const at = this.project(x, y, HAND);
    if (!at) return false;
    const size = this.dieSize(some.length);
    const free = [...this.lying];
    const lying = some.map((die) => {
      const k = free.findIndex((l) => l.die.model === die.model);
      if (k >= 0) return { view: free.splice(k, 1)[0].view, die };
      const view = this.field.add(die.model);
      view.position = at;
      view.shown = 0;
      this.tween(0.15, (t) => (view.shown = t));
      return { view, die };
    });
    for (const l of free) this.dissolve(l.view);
    for (const l of lying) {
      l.view.glow = l.view.dim = 0;
      l.view.radius = size * l.die.model.shape.scale * l.die.model.design.size;
    }
    this.lying = [];
    this.focus.amount = 0;
    // A loose ball of dice around the pointer.
    const offsets: V3[] = lying.map((_, i) => {
      if (lying.length === 1) return [0, 0, 0];
      const r = size * 1.12 * Math.cbrt(i + 0.6) * 1.15;
      const a = i * 2.39996;
      const h = ((i * 0.618034) % 1) * 2 - 1;
      const flat = Math.sqrt(1 - h * h * 0.6);
      return [Math.cos(a) * r * flat, h * r * 0.5, Math.sin(a) * r * flat];
    });
    this.hand = { lying, at, speed: [0, 0, 0], target: at, spin: lying.map(() => this.random() * 6), offsets, time: 0 };
    return true;
  }

  /** Moves the hand to a point of the view, in CSS pixels. */
  moveHand(x: number, y: number) {
    const at = this.project(x, y, HAND);
    if (this.hand && at) this.hand.target = at;
  }

  /** Lets go. The dice stay in the air until `play` is called with the gesture. */
  letGo(): ThrowGesture | null {
    const { hand } = this;
    if (!hand) return null;
    let [vx, , vz] = hand.speed;
    const speed = Math.hypot(vx, vz);
    const top = 105;
    if (speed > top) {
      vx *= top / speed;
      vz *= top / speed;
    }
    return { origin: hand.at, velocity: [vx, -Math.min(18, 4 + speed * 0.12), vz] };
  }

  /** Puts the dice back without a throw. */
  dropHand() {
    const { hand } = this;
    if (!hand) return;
    this.hand = null;
    this.lying = hand.lying;
    void this.show(hand.lying.map((l) => l.die));
  }

  /** Where a point of the view, in CSS pixels, meets the plane at this height. */
  project(x: number, y: number, height: number): V3 | null {
    const { camera, width, height: tall } = this.stage;
    const from = camera.position;
    const ray = new Vector3((x / width) * 2 - 1, 1 - (y / tall) * 2, 0.5).unproject(camera).sub(from).normalize();
    if (Math.abs(ray.y) < 1e-4) return null;
    const t = (height - from.y) / ray.y;
    if (t < 0) return null;
    return [from.x + ray.x * t, height, from.z + ray.z * t];
  }

  /** The rolled dice with their place in the view, in CSS pixels, for labels. */
  places(): { dice: RolledDie[]; x: number; y: number; r: number }[] {
    const { camera, width, height } = this.stage;
    return this.lying.map((l) => {
      const p = new Vector3(...l.view.position).project(camera);
      const top = new Vector3(l.view.position[0], l.view.position[1], l.view.position[2] - l.view.radius).project(camera);
      return { dice: l.die.dice, x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height, r: (Math.abs(top.y - p.y) / 2) * height };
    });
  }

  /** The die under a point of the view. */
  dieAt(x: number, y: number): RolledDie[] | null {
    let best: RolledDie[] | null = null;
    let near = Infinity;
    for (const p of this.places()) {
      const d = Math.hypot(p.x - x, p.y - y) / p.r;
      if (d < 1.15 && d < near) {
        near = d;
        best = p.dice;
      }
    }
    return best;
  }

  /* --------------------------------------------------------------------------------------------- frame */

  private tween(seconds: number, run: (t: number) => void, wait = 0, end?: () => void) {
    if (seconds <= 0 || unseen()) {
      run(1);
      end?.();
      return;
    }
    this.tweens.push({ wait, seconds, age: 0, run, ...(end ? { end } : {}) });
  }

  private wait(seconds: number): Promise<void> {
    return new Promise((done) => this.tween(seconds, () => {}, 0, done));
  }

  private frame(passed: number, time: number) {
    // The clock of the first picture can lie before the moment the view was started.
    const delta = Math.max(0, passed);
    if (this.stage.quality.level !== this.level && !this.busy && !this.hand) this.rebuild();
    this.tray?.update(delta, time);
    for (const t of [...this.tweens]) {
      t.age += delta;
      if (t.age < t.wait) continue;
      const k = Math.min(1, (t.age - t.wait) / t.seconds);
      t.run(k);
      if (k >= 1) {
        const at = this.tweens.indexOf(t);
        if (at >= 0) this.tweens.splice(at, 1);
        t.end?.();
      }
    }
    if (this.tray) this.lamp.intensity += (STAGE_MOODS[this.tray.design.mood].lamp - this.lamp.intensity) * (1 - Math.exp(-delta * 5));
    if (this.hand) this.moveHeld(delta);
    if (this.grabbed) this.moveGrabbed(delta);
    for (const f of [...this.flights]) this.fly(f, delta);
    this.moveCamera(delta, time);
    this.field.update(time);
    this.bursts.update(time, this.stage.canvas.height / 2);
  }

  private fly(f: Flight, delta: number) {
    const end = (f.record.frames - 1) * f.record.step;
    let { speed } = f;
    if (f.suspense) {
      const left = end - f.at;
      if (left < 0.5) speed *= 0.45 + 0.55 * clamp(left / 0.5, 0, 1);
    }
    f.at += delta * speed;
    const { hits } = f.record;
    while (f.hit < hits.length && hits[f.hit].time <= f.at) this.strike(f, hits[f.hit++]);
    if (f.at >= end) {
      this.land(f);
      return;
    }
    f.lying.forEach((l, i) => {
      const now = sample(f.record, i, f.at);
      if (f.held && f.at < 0.12) {
        const k = ease(clamp(f.at / 0.12, 0, 1));
        l.view.position = lerp(f.held[i].position, now.position, k);
        l.view.rotation = qSlerp(f.held[i].rotation, now.rotation, k);
      } else {
        l.view.position = now.position;
        l.view.rotation = now.rotation;
      }
      const { design } = l.die.model;
      if (design.trail && f.at < f.record.settledAt[i] - 0.15) {
        const [x, y, z] = l.view.position;
        this.bursts.trail(x, y, z, design.colors[2], l.view.radius * 1.1);
        if (this.level !== 'low') this.bursts.trail(x, y, z, design.colors[1], l.view.radius * 0.8);
      }
    });
  }

  private strike(f: Flight, hit: ThrowRecording['hits'][number]) {
    const { design } = f.lying[hit.die].die.model;
    const force = clamp((hit.speed - 4) / 62, 0, 1);
    const size = f.lying[hit.die].view.radius;
    const extent = arenaExtent(this.tray!.arena);
    if (this.sound) {
      playKnock({ material: design.material, against: hit.against, floor: this.tray!.design.floor, rim: this.tray!.design.rim, force, size, pan: (hit.x / extent.x) * 0.6 });
    }
    if (hit.against !== 'floor') return;
    const ripple = design.landing === 'ripple';
    this.tray!.ring(hit.x, hit.z, force * (ripple ? 1 : 0.4), ripple ? design.colors[2] : undefined);
    if (hit.speed > 14) this.bursts.land(design.landing, hit.x, hit.z, design.colors[2], force);
    if (!this.calm && f.lying.length < 20) this.shake = Math.min(0.5, this.shake + force * 0.16);
  }

  private moveHeld(delta: number) {
    const h = this.hand!;
    h.time += delta;
    const pull = 1 - Math.exp(-delta * 22);
    const next = lerp(h.at, h.target, pull);
    const speed: V3 = [(next[0] - h.at[0]) / Math.max(delta, 1e-3), 0, (next[2] - h.at[2]) / Math.max(delta, 1e-3)];
    h.speed = lerp(h.speed, speed, 1 - Math.exp(-delta * 14));
    h.at = next;
    const fast = Math.min(60, Math.hypot(h.speed[0], h.speed[2]));
    h.lying.forEach((l, i) => {
      const k = h.spin[i];
      const wobble = 0.05 + fast * 0.012;
      const o = h.offsets[i];
      const target: V3 = [
        h.at[0] + o[0] + Math.sin(h.time * 13 + k * 3) * wobble,
        h.at[1] + o[1] + Math.sin(h.time * 17 + k * 5) * wobble,
        h.at[2] + o[2] + Math.cos(h.time * 15 + k * 4) * wobble,
      ];
      const follow = 1 - Math.exp(-delta * (h.time < 0.25 ? 14 : 40));
      l.view.position = lerp(l.view.position, target, follow);
      const axis: V3 = [Math.sin(k * 9), Math.cos(k * 7), Math.sin(k * 5 + 1)];
      const long = Math.hypot(...axis) || 1;
      l.view.rotation = qMul(qAxisAngle([axis[0] / long, axis[1] / long, axis[2] / long], delta * (0.7 + fast * 0.28)), l.view.rotation);
    });
  }

  /* -------------------------------------------------------------------------------------------- camera */

  /** Distance and shift at which the whole tray fits into the free part of the view. */
  private fit(): typeof this.fitted {
    const { width, height, camera } = this.stage;
    const { padding: p, tray } = this;
    const v = this.viewNow;
    const key = [width, height, p.top, p.right, p.bottom, p.left, tray?.design.shape, tray?.design.size, tray?.design.rimWidth, tray?.design.rimHeight, v.height.toFixed(2), v.turn.toFixed(2)].join();
    if (key === this.fitted.key) return this.fitted;
    const outline = tray ? tray.arena.outline : ([[-9, 6.5], [9, 6.5], [9, -6.5], [-9, -6.5]] as const);
    const rim = tray ? tray.arena.rim : 1.5;
    const wide = tray ? 0.8 + tray.design.rimWidth * 1.5 + 0.35 : 1.5;
    const points = outline.flatMap(([x, z]) => {
      const l = Math.hypot(x, z) || 1;
      const [ox, oz] = [x + (x / l) * wide, z + (z / l) * wide];
      return [new Vector3(ox, rim, oz), new Vector3(ox, -0.6, oz)];
    });
    const [e, a] = [(v.height * Math.PI) / 180, (v.turn * Math.PI) / 180];
    const away = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const right = new Vector3(Math.cos(a), 0, -Math.sin(a));
    const up = new Vector3().crossVectors(away, right);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const bounds = (distance: number) => {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const q of points) {
        const depth = distance - q.dot(away);
        const x = q.dot(right) / (depth * tan * camera.aspect);
        const y = q.dot(up) / (depth * tan);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      return { x0, x1, y0, y1 };
    };
    const freeW = Math.max(0.2, 2 - ((p.left + p.right) / width) * 2);
    const freeH = Math.max(0.2, 2 - ((p.top + p.bottom) / height) * 2);
    let [near, far] = [14, 160];
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      const b = bounds(mid);
      if (b.x1 - b.x0 <= freeW && b.y1 - b.y0 <= freeH) far = mid;
      else near = mid;
    }
    const b = bounds(far);
    const middleX = (p.left - p.right) / width;
    const middleY = (p.bottom - p.top) / height;
    this.fitted = { key, distance: far, dx: middleX - (b.x0 + b.x1) / 2, dy: middleY - (b.y0 + b.y1) / 2 };
    return this.fitted;
  }

  private moveCamera(delta: number, time: number) {
    const k = 1 - Math.exp(-delta * 7);
    const slow = 1 - Math.exp(-delta * 3.2);
    const now = this.viewNow;
    const still = this.calm ? 0 : 1;
    now.height += (this.view.height - now.height) * k;
    now.turn += (this.view.turn - now.turn) * k;
    now.zoom += (this.view.zoom - now.zoom) * k;
    if (Math.abs(this.view.height - now.height) < 0.01) now.height = this.view.height;
    if (Math.abs(this.view.turn - now.turn) < 0.01) now.turn = this.view.turn;
    now.x += (this.lean.x * still - now.x) * slow;
    now.y += (this.lean.y * still - now.y) * slow;
    const f = this.focusNow;
    f.amount += (this.focus.amount - f.amount) * slow;
    f.x += (this.focus.x - f.x) * (f.amount < 0.02 ? 1 : slow);
    f.z += (this.focus.z - f.z) * (f.amount < 0.02 ? 1 : slow);

    const { camera, width, height } = this.stage;
    const goal = this.fit();
    const fit = this.fitNow;
    const size = `${width}x${height}`;
    const move = fit.size === size ? 1 - Math.exp(-delta * 6) : 1;
    fit.size = size;
    fit.distance += (goal.distance - fit.distance) * move;
    fit.dx += (goal.dx - fit.dx) * move;
    fit.dy += (goal.dy - fit.dy) * move;
    const e = ((now.height + now.y * 2.2) * Math.PI) / 180;
    const a = ((now.turn + now.x * 3.2) * Math.PI) / 180;
    const closer = f.amount * this.pushIn;
    const distance = (fit.distance * (1 - closer)) / now.zoom;
    const pull = Math.min(1, closer * 2.2 + (now.zoom - 1) * 0.6 * f.amount);
    const [tx, tz] = [f.x * pull, f.z * pull];
    this.shake *= Math.exp(-delta * 9);
    const s = this.shake * still * 0.35;
    camera.position.set(
      tx + Math.sin(a) * Math.cos(e) * distance + Math.sin(time * 71) * s,
      Math.sin(e) * distance + Math.sin(time * 83 + 1) * s,
      tz + Math.cos(a) * Math.cos(e) * distance + Math.sin(time * 67 + 2) * s,
    );
    camera.up.set(0, 1, 0);
    if (now.height > 89) camera.up.set(-Math.sin(a), 0, -Math.cos(a));
    camera.lookAt(tx, 0, tz);
    // Beside wide panels the camera stands far away. The haze begins behind the tray all the same.
    const { fog } = this.stage.scene;
    if (fog instanceof Fog) Object.assign(fog, { near: distance + 9, far: distance + 75 });
    // Shifts the picture into the free part of the view without changing the perspective.
    camera.setViewOffset(width, height, (-fit.dx * width) / 2, (fit.dy * height) / 2, width, height);
  }

  /** The picture quality changed: materials and tray are made again. */
  private rebuild() {
    this.level = this.stage.quality.level;
    if (!this.field.setQuality(this.stage.quality.level)) return;
    const design = this.wanted;
    this.wanted = null;
    if (design) void this.setTray({ ...design });
  }

  dispose() {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onSight);
    this.stopFrames();
    this.finish();
    this.tray?.dispose();
    this.stage.volumetrics.remove(this.moment);
    this.stage.scene.remove(this.field.group, this.bursts.points, this.moment, this.lamp);
    this.field.dispose();
    this.bursts.dispose();
  }
}

/** Rolled again means the old die leaves. Exploded means that it stays. */
function isPickedUp(parent: readonly RolledDie[], child: RolledDie): boolean {
  const old = parent.find((d) => d.id === child.from);
  return old?.marks?.includes('rerolled') === true && !old.marks.includes('exploded');
}

/** Place and turn of a die at a time of the recording. Before its start the dice come flying in. */
function sample(record: ThrowRecording, die: number, seconds: number): { position: V3; rotation: Q4 } {
  const { data, step, frames, dice } = record;
  const read = (frame: number): { p: V3; q: Q4 } => {
    const o = (frame * dice + die) * 7;
    return { p: [data[o], data[o + 1], data[o + 2]], q: [data[o + 3], data[o + 4], data[o + 5], data[o + 6]] };
  };
  if (seconds < 0) {
    const [a, b] = [read(0), read(1)];
    const t = seconds;
    const v: V3 = [(b.p[0] - a.p[0]) / step, (b.p[1] - a.p[1]) / step, (b.p[2] - a.p[2]) / step];
    const d = qMul(b.q, qConj(a.q));
    const s = Math.hypot(d[0], d[1], d[2]) || 1;
    const angle = 2 * Math.atan2(Math.hypot(d[0], d[1], d[2]), d[3]);
    return {
      position: [a.p[0] + v[0] * t, a.p[1] + v[1] * t - 0.5 * GRAVITY * 0.35 * t * t, a.p[2] + v[2] * t],
      rotation: qMul(qAxisAngle([d[0] / s, d[1] / s, d[2] / s], (angle * t) / step), a.q),
    };
  }
  const at = Math.min(frames - 1, seconds / step);
  const f = Math.floor(at);
  const a = read(f);
  if (f >= frames - 1) return { position: a.p, rotation: a.q };
  const b = read(f + 1);
  const k = at - f;
  return { position: lerp(a.p, b.p, k), rotation: qSlerp(a.q, b.q, k) };
}

export const lightOf = (tone: RollResult['outcome']['tone']): Color | null => (MOMENTS[tone] ? new Color(MOMENTS[tone]) : null);
