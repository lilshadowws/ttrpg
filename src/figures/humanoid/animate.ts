import { type Bone, Euler, Quaternion, Vector3 } from 'three';
import { seeded } from '@/core/random';
import type { V3 } from '../sculpt';
import { gripPoint } from './body';
import { clamp, type Frame } from './frame';
import type { Carry } from './gear';
import { girth } from './outfit';
import type { PoseId } from './types';

/**
 * Poses and movement. A stance is a plain list of numbers: joint angles in degrees, where the feet
 * stand and where the hands should be. Stances blend by mixing the numbers, and the legs are then
 * solved so that the feet stay on the ground.
 */
const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'upper.L',
  'upper.R',
  'fore.L',
  'fore.R',
  'hand.L',
  'hand.R',
] as const;
type Joint = (typeof JOINTS)[number];
const NAMES = [
  ...JOINTS.flatMap((j) => [`${j}.x`, `${j}.y`, `${j}.z`]),
  // Shift of the pelvis. y is a share of the leg's length.
  'hip.x',
  'hip.y',
  'hip.z',
  // Feet: outward, up and forward from the rest position, toes out, toes down.
  ...['L', 'R'].flatMap((s) => ['x', 'y', 'z', 'yaw', 'pitch'].map((c) => `foot.${s}.${c}`)),
  // A hand that reaches for a point, given in the rest pose and carried along by the chest.
  ...['L', 'R'].flatMap((s) => ['w', 'x', 'y', 'z'].map((c) => `ik.${s}.${c}`)),
  // How firmly the free hand holds the main weapon.
  'two',
  // The whole body: height, tipping back, turning.
  'root.y',
  'root.z',
  'root.pitch',
  'root.yaw',
];
const AT = new Map(NAMES.map((n, i) => [n, i]));
const at = (name: string): number => {
  const i = AT.get(name);
  if (i === undefined) throw new Error(`No channel "${name}"`);
  return i;
};
type Stance = Float32Array;
type Patch = Record<string, number | V3>;

function apply(s: Stance, ...patches: Patch[]): Stance {
  for (const p of patches) {
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === 'number') s[at(k)] = v;
      else for (let i = 0; i < 3; i++) s[at(`${k}.${'xyz'[i]}`)] = v[i]!;
    }
  }
  return s;
}
const stance = (...patches: Patch[]): Stance => apply(new Float32Array(NAMES.length), ...patches);

type Side = 'L' | 'R';
interface ArmPose {
  /** Raises the arm forward. */
  fwd?: number;
  /** Raises it sideways. */
  out?: number;
  /** Turns the forearm toward the middle (+) or outward (-). */
  turn?: number;
  bend?: number;
  /** Turns the palm up (+) or down (-). */
  roll?: number;
  wrist?: V3;
}
function arm(
  side: Side,
  { fwd = 0, out = 9, turn = 0, bend = 14, roll = 0, wrist = [0, 0, 0] }: ArmPose,
): Patch {
  const s = side === 'L' ? 1 : -1;
  return {
    [`upper.${side}`]: [-fwd, -turn * s, out * s] as V3,
    [`fore.${side}`]: [-bend, roll * s, 0] as V3,
    [`hand.${side}`]: [wrist[0], wrist[1] * s, wrist[2] * s] as V3,
    [`ik.${side}.w`]: 0,
  };
}
const feet = (
  L: [x: number, z: number, yaw: number],
  R: [x: number, z: number, yaw: number],
  drop = 0,
): Patch => ({
  'foot.L.x': L[0],
  'foot.L.z': L[1],
  'foot.L.yaw': L[2],
  'foot.R.x': R[0],
  'foot.R.z': R[1],
  'foot.R.yaw': R[2],
  'hip.y': -drop,
});

export interface Holding {
  main: Carry;
  off: Carry;
}
/** Which hand really holds the main thing. Bows go in the left one, so that the right can draw. */
export const mainSide = (h: Holding): Side => (h.main === 'bow' ? 'L' : 'R');

const HOLD: Record<Carry, ArmPose> = {
  empty: { fwd: -2, out: 9, bend: 18 },
  blade: { fwd: 10, out: 15, turn: -10, bend: 58 },
  heavy: { fwd: 22, out: 4, turn: 36, bend: 66 },
  pole: { fwd: 6, out: 16, turn: -22, bend: 84, roll: 15 },
  bow: { fwd: 8, out: 14, turn: -4, bend: 48 },
  crossbow: { fwd: 24, out: 8, turn: 16, bend: 66 },
  shield: { fwd: 16, out: 16, turn: 34, bend: 72 },
  palm: { fwd: 14, out: 12, turn: -6, bend: 78, roll: 82 },
  lamp: { fwd: 30, out: 16, turn: -8, bend: 60 },
  lute: { fwd: 10, out: 14, turn: 60, bend: 80 },
  claws: { fwd: 14, out: 18, bend: 56, roll: 10 },
};

function holds(h: Holding): Patch[] {
  const side = mainSide(h);
  const other: Side = side === 'L' ? 'R' : 'L';
  const free = h.off === 'empty';
  const list = [arm(side, HOLD[h.main]), arm(other, HOLD[h.off])];
  if ((h.main === 'heavy' || h.main === 'crossbow') && free) list.push({ two: 1 });
  return list;
}

/** The points hands go to, in the rest pose. */
interface Spots {
  hipL: V3;
  hipR: V3;
  chin: V3;
  elbowR: V3;
  crossL: V3;
  crossR: V3;
  cheek: V3;
  neck: V3;
  strum: V3;
}

const reach = (side: Side, p: V3): Patch => ({
  [`ik.${side}.w`]: 1,
  [`ik.${side}.x`]: p[0],
  [`ik.${side}.y`]: p[1],
  [`ik.${side}.z`]: p[2],
});

function poseOf(id: PoseId, h: Holding, spots: Spots): Stance {
  const side = mainSide(h);
  const other: Side = side === 'L' ? 'R' : 'L';
  const offFree = h.off === 'empty';
  const mainFree = h.main === 'empty';
  const base = holds(h);
  const lute =
    h.main === 'lute'
      ? [
          arm('R', { fwd: 12, out: 24, turn: 58, bend: 84 }),
          arm('L', { fwd: 26, out: 30, turn: -8, bend: 100, roll: 40 }),
          reach('R', spots.strum),
          reach('L', spots.neck),
        ]
      : [];
  switch (id) {
    case 'heroic': {
      const main: ArmPose =
        h.main === 'blade'
          ? { fwd: 0, out: 36, turn: -46, bend: 42 }
          : h.main === 'pole'
            ? { fwd: 4, out: 24, turn: -30, bend: 84, roll: 22 }
            : HOLD[h.main];
      return stance(
        feet([0.055, 0.02, 20], [0.06, -0.035, 28], 0.015),
        {
          hips: [0, -5, 0],
          spine: [-3, 0, 0],
          chest: [-6, 5, 0],
          neck: [2, 0, 0],
          head: [-3, 12, 0],
        },
        ...base,
        arm(side, main),
        ...(offFree && !(h.main === 'heavy' || h.main === 'crossbow' || h.main === 'lute')
          ? [
              arm(other, { fwd: -12, out: 40, turn: 40, bend: 95 }),
              reach(other, other === 'L' ? spots.hipL : spots.hipR),
            ]
          : []),
        ...lute,
      );
    }
    case 'ready':
      return stance(
        feet([0.05, 0.12, 10], [0.06, -0.12, 42], 0.075),
        {
          hips: [7, -26, 0],
          spine: [5, 6, 0],
          chest: [4, 10, 0],
          neck: [-4, 4, 0],
          head: [-6, 10, 0],
        },
        ...base,
        ...(h.main === 'blade' ? [arm('R', { fwd: -8, out: 42, turn: -44, bend: 76 })] : []),
        ...(offFree && h.main !== 'heavy' && h.main !== 'crossbow' && h.main !== 'bow'
          ? [arm(other, { fwd: 34, out: 22, turn: 14, bend: 66 })]
          : []),
        ...lute,
      );
    case 'guard':
      return stance(
        feet([0.06, 0.13, 8], [0.075, -0.13, 46], 0.1),
        {
          hips: [8, -32, 0],
          spine: [8, 8, 0],
          chest: [6, 14, 0],
          neck: [-6, 4, 0],
          head: [-8, 8, 0],
        },
        ...base,
        ...(h.off === 'shield'
          ? [arm('L', { fwd: 34, out: 14, turn: 42, bend: 84 })]
          : offFree && h.main !== 'heavy' && h.main !== 'crossbow'
            ? [arm(other, { fwd: 50, out: 10, turn: 30, bend: 70 })]
            : []),
        ...(h.main === 'blade' ? [arm('R', { fwd: 12, out: 40, turn: -40, bend: 78 })] : []),
        ...lute,
      );
    case 'casting':
      return stance(
        feet([0.03, 0.09, 8], [0.045, -0.09, 36], 0.03),
        {
          hips: [2, -14, 0],
          spine: [-3, 4, 0],
          chest: [-5, 6, 0],
          neck: [0, 2, 0],
          head: [-4, 6, 0],
        },
        ...base,
        h.main === 'pole'
          ? arm('R', { fwd: 42, out: 26, turn: -14, bend: 52 })
          : arm(side, {
              fwd: 62,
              out: 22,
              turn: -4,
              bend: 26,
              roll: mainFree ? -50 : 0,
              wrist: [mainFree ? -34 : 24, 0, 0],
            }),
        ...(offFree ? [arm(other, { fwd: 16, out: 30, turn: -22, bend: 84, roll: 78 })] : []),
        ...lute,
      );
    case 'raised':
      return stance(
        feet([0.05, 0.06, 14], [0.055, -0.07, 32], 0.02),
        {
          hips: [0, -10, 0],
          spine: [-4, 2, 0],
          chest: [-9, 6, 0],
          neck: [-4, 0, 0],
          head: [-9, 4, 0],
        },
        ...base,
        { two: 0 },
        h.main === 'pole'
          ? arm('R', { fwd: 78, out: 24, bend: 14 })
          : arm(side, { out: 114, turn: -40, bend: 56, wrist: [36, 0, 0] }),
        ...(offFree ? [arm(other, { fwd: -10, out: 26, bend: 34 })] : []),
      );
    case 'thinking':
      if (!offFree || h.main === 'heavy' || h.main === 'crossbow' || h.main === 'lute')
        return poseOf('relaxed', h, spots);
      return stance(
        feet([0.02, 0.05, 14], [0.02, -0.02, 20], 0.006),
        {
          hips: [0, 4, 1.5],
          'hip.x': -0.012,
          spine: [2, 0, -1],
          chest: [3, -4, 0],
          neck: [6, 0, 0],
          head: [9, -8, 4],
        },
        ...base,
        arm(other, { fwd: 44, out: 8, turn: 30, bend: 128, roll: 40 }),
        reach(other, other === 'L' ? spots.chin : [-spots.chin[0], spots.chin[1], spots.chin[2]]),
        ...(mainFree
          ? [arm('R', { fwd: 26, out: 6, turn: 62, bend: 92 }), reach('R', spots.elbowR)]
          : []),
      );
    case 'sneaking':
      return stance(
        feet([0.05, 0.17, 6], [0.05, -0.17, 26], 0.2),
        {
          hips: [24, -8, 0],
          spine: [12, 4, 0],
          chest: [10, 6, 0],
          neck: [-16, 0, 0],
          head: [-20, 0, 0],
          'hip.z': -0.03,
          'foot.R.pitch': 24,
        },
        ...base,
        ...(h.main === 'blade' ? [arm('R', { fwd: 0, out: 34, turn: -34, bend: 72 })] : []),
        ...(offFree && h.main !== 'heavy' && h.main !== 'crossbow'
          ? [arm(other, { fwd: 34, out: 26, turn: 10, bend: 74 })]
          : []),
      );
    case 'archer':
      if (h.main === 'crossbow')
        return stance(
          feet([0.05, 0.12, 6], [0.06, -0.12, 44], 0.05),
          { hips: [2, -30, 0], chest: [2, 12, 0], head: [2, 14, 5] },
          ...base,
          arm('R', { fwd: 52, out: 20, turn: 30, bend: 40 }),
          { two: 1 },
        );
      if (h.main !== 'bow') return poseOf('ready', h, spots);
      return stance(
        feet([0.05, 0.12, 0], [0.06, -0.12, 58], 0.03),
        {
          hips: [0, -52, 0],
          spine: [0, -8, 0],
          chest: [0, -14, 0],
          neck: [0, 22, 0],
          head: [0, 46, 3],
        },
        arm('L', { fwd: 4, out: 88, turn: -46, bend: 4, roll: 44 }),
        arm('R', { fwd: -20, out: 84, turn: 50, bend: 130 }),
        reach('R', spots.cheek),
      );
    case 'crossed':
      if (!mainFree || !offFree) return poseOf('heroic', h, spots);
      return stance(
        feet([0.045, 0.01, 18], [0.045, 0, 22], 0.008),
        { chest: [-4, 0, 0], head: [2, 8, 0], neck: [2, 0, 0] },
        arm('L', { fwd: 30, out: 14, turn: 70, bend: 100 }),
        arm('R', { fwd: 34, out: 14, turn: 70, bend: 100 }),
        reach('L', spots.crossL),
        reach('R', spots.crossR),
      );
    case 'wave':
      return stance(
        feet([0.02, 0.03, 12], [0.02, -0.03, 18], 0.004),
        { hips: [0, 2, 2], spine: [0, 0, -2], chest: [-2, 2, -3], head: [0, 4, 6] },
        ...base,
        { two: 0 },
        offFree
          ? arm(other, { fwd: 8, out: 98, turn: -86, bend: 74, roll: -20 })
          : arm(side, { out: 114, turn: -40, bend: 56, wrist: [36, 0, 0] }),
      );
    case 'performing':
      if (h.main === 'lute')
        return stance(
          feet([0.03, 0.07, 14], [0.03, -0.05, 26], 0.02),
          { hips: [0, -8, 3], spine: [-2, 2, -2], chest: [-3, 4, 0], head: [6, 14, 6] },
          ...lute,
        );
      return stance(
        feet([-0.02, 0.1, 6], [0.05, -0.07, 40], 0.03),
        { hips: [0, -14, 4], spine: [-4, 4, -3], chest: [-6, 8, -4], head: [-6, 8, 8] },
        ...base,
        ...(offFree ? [arm(other, { fwd: 34, out: 82, turn: -20, bend: 34, roll: 70 })] : []),
        ...(mainFree ? [arm('R', { fwd: 10, out: 62, turn: -10, bend: 46, roll: 60 })] : []),
      );
    case 'relaxed':
    default:
      return stance(
        feet([0.012, 0.035, 12], [0.02, -0.022, 20], 0.006),
        {
          hips: [0, 3, 1.6],
          'hip.x': -0.01,
          spine: [1, -1, -1.2],
          chest: [-1, -3, -0.6],
          neck: [2, 0, 0],
          head: [1, 7, 1.5],
        },
        ...base,
        ...lute,
      );
  }
}

interface Key {
  /** Seconds from the start. */
  t: number;
  s: Stance;
  /** Hits hard instead of easing in. */
  snap?: boolean;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const D = Math.PI / 180;

/** Moves one figure's bones. */
export class Rig {
  /** Seconds one step cycle takes. */
  readonly stride: number;
  /** 0 to 1 while a hit lands. The figure flashes with it. */
  flash = 0;
  down = false;
  private readonly rest = new Map<string, Vector3>();
  private readonly base: Stance;
  private now: Stance;
  private walk = 0;
  private walking = false;
  private phase = 0;
  private keys: Key[] | undefined;
  private clock = 0;
  private hold = false;
  private onDone: (() => void) | undefined;
  private repeat = false;
  private readonly spots: Spots;
  private readonly q: Record<string, Quaternion> = {};
  private readonly p: Record<string, Vector3> = {};
  private readonly offset: number;
  private readonly second: Vector3 | undefined;

  constructor(
    private readonly bones: Record<string, Bone>,
    private readonly f: Frame,
    private readonly holding: Holding,
    private readonly chains: { tail: string[]; cape: string[]; wings: string[] },
    rest: readonly { name: string; at: V3 }[],
    seed: number,
    private readonly fluttering: boolean,
  ) {
    for (const b of rest) {
      this.rest.set(b.name, new Vector3(...b.at));
      this.q[b.name] = new Quaternion();
      this.p[b.name] = new Vector3(...b.at);
    }
    const T = f.T;
    const chest = girth(f, f.chestY);
    const waist = girth(f, f.waistY);
    const low = girth(f, f.pelvisY);
    this.spots = {
      hipL: [low.x + 0.018 * T, f.pelvisY + 0.045 * f.B, 0.01 * T],
      hipR: [-low.x - 0.018 * T, f.pelvisY + 0.045 * f.B, 0.01 * T],
      chin: [0.018 * T, f.B + 0.012 * T, f.skullR[2] + 0.05 * T],
      elbowR: [0.075 * T, lerp3(f.waistY, f.chestY, 0.55), waist.front + 0.075 * T],
      crossL: [-0.075 * T, f.chestY - 0.012 * f.B, chest.front + 0.075 * T],
      crossR: [0.08 * T, f.chestY - 0.055 * f.B, chest.front + 0.05 * T],
      cheek: [-0.03 * T, f.B + 0.07 * f.headH, f.skullR[2] * 0.9 + 0.035 * T],
      neck: [0.2 * T, f.waistY + 0.155 * T, waist.front + 0.1 * T],
      strum: [-0.03 * T, f.waistY + 0.04 * T, waist.front + 0.15 * T],
    };
    this.base = poseOf('relaxed', holding, this.spots);
    this.now = this.base.slice();
    this.stride = 0.86 * Math.sqrt(Math.max(0.3, f.H));
    this.offset = seeded(seed + 97)() * 40;
    const grip = gripPoint(f);
    if (holding.main === 'heavy') this.second = new Vector3(-grip[0], grip[1], grip[2] - 0.125 * T);
    if (holding.main === 'crossbow')
      this.second = new Vector3(
        -grip[0] - f.armDir[0] * 0.17 * T,
        grip[1] + f.armDir[1] * 0.17 * T,
        0.045 * T,
      );
  }

  pose(id: PoseId) {
    this.base.set(poseOf(id, this.holding, this.spots));
  }

  /** Starts a movement. Unknown names finish at once. */
  play(name: string, o: { loop?: boolean; onDone?: () => void } = {}) {
    const finish = this.onDone;
    this.onDone = undefined;
    finish?.();
    if (name === 'idle' || name === 'walk') {
      this.walking = name === 'walk';
      if (this.down || this.hold) this.keys = undefined;
      this.down = false;
      this.hold = false;
      o.onDone?.();
      return;
    }
    const keys = this.move(name);
    if (!keys) {
      o.onDone?.();
      return;
    }
    this.keys = [{ t: 0, s: this.now.slice() }, ...keys];
    this.clock = 0;
    this.hold = name === 'fall';
    this.down = name === 'fall';
    this.repeat = o.loop ?? false;
    this.onDone = o.onDone;
  }

  private move(name: string): Key[] | undefined {
    const b = this.base;
    const make = (...p: Patch[]) => apply(b.slice(), ...p);
    const h = this.holding;
    const side = mainSide(h);
    const other: Side = side === 'L' ? 'R' : 'L';
    const s = side === 'L' ? 1 : -1;
    const free = h.off === 'empty';
    switch (name) {
      case 'attack': {
        if (h.main === 'bow') {
          const aim = poseOf('archer', h, this.spots);
          const loose = apply(aim.slice(), arm('R', { fwd: -44, out: 78, turn: 30, bend: 96 }), {
            'ik.R.w': 0,
            chest: [-4, -14, 0],
          });
          return [
            { t: 0.42, s: aim },
            { t: 0.82, s: aim },
            { t: 0.9, s: loose, snap: true },
            { t: 1.2, s: loose },
            { t: 1.7, s: b },
          ];
        }
        if (h.main === 'crossbow') {
          const aim = poseOf('archer', h, this.spots);
          const kick = apply(aim.slice(), { chest: [-8, 12, 0], 'hip.z': -0.03 });
          return [
            { t: 0.35, s: aim },
            { t: 0.7, s: aim },
            { t: 0.76, s: kick, snap: true },
            { t: 1.0, s: aim },
            { t: 1.4, s: b },
          ];
        }
        if (h.main === 'palm' || h.main === 'lute') return this.move('cast');
        const lunge = feet([0.05, 0.2, 4], [0.06, -0.16, 40], 0.12);
        const back = feet([0.05, 0.05, 6], [0.06, -0.14, 44], 0.06);
        if (h.main === 'pole') {
          const pull = make(
            back,
            { hips: [0, -30, 0], chest: [-2, -14, 0], head: [0, 34, 0] },
            arm('R', { fwd: -46, out: 20, turn: -6, bend: 104, wrist: [66, 0, 0] }),
          );
          const thrust = make(
            lunge,
            { hips: [12, -14, 0], chest: [10, 16, 0], head: [-14, 0, 0] },
            arm('R', { fwd: 64, out: 8, turn: 6, bend: 14, wrist: [66, 0, 0] }),
          );
          return [
            { t: 0.3, s: pull },
            { t: 0.42, s: pull },
            { t: 0.54, s: thrust, snap: true },
            { t: 0.74, s: thrust },
            { t: 1.15, s: b },
          ];
        }
        const up: ArmPose =
          h.main === 'empty' || h.main === 'claws'
            ? { fwd: -34, out: 30, turn: -4, bend: 120 }
            : { fwd: 118, out: 34, turn: -34, bend: 84, wrist: [10, 0, 0] };
        const hit: ArmPose =
          h.main === 'empty' || h.main === 'claws'
            ? { fwd: 82, out: 8, turn: 14, bend: 8 }
            : { fwd: 48, out: 4, turn: 34, bend: 14, wrist: [-18, 0, 0] };
        const wind = make(
          back,
          {
            hips: [-2, s * 26, 0],
            spine: [-4, s * 8, 0],
            chest: [-8, s * 14, 0],
            head: [0, -s * 34, 0],
          },
          arm(side, up),
          ...(free && h.main !== 'heavy'
            ? [arm(other, { fwd: 40, out: 20, turn: 10, bend: 40 })]
            : []),
        );
        const strike = make(
          lunge,
          {
            hips: [14, -s * 18, 0],
            spine: [8, -s * 10, 0],
            chest: [12, -s * 18, 0],
            neck: [-8, 0, 0],
            head: [-12, s * 30, 0],
          },
          arm(side, hit),
          ...(free && h.main !== 'heavy' ? [arm(other, { fwd: -30, out: 26, bend: 50 })] : []),
        );
        const through = apply(
          strike.slice(),
          arm(side, { ...hit, fwd: (hit.fwd ?? 0) - 26, turn: (hit.turn ?? 0) + 16 }),
        );
        return [
          { t: 0.28, s: wind },
          { t: 0.38, s: wind },
          { t: 0.5, s: strike, snap: true },
          { t: 0.62, s: through },
          { t: 1.1, s: b },
        ];
      }
      case 'cast': {
        const gather = make(
          feet([0.03, 0.05, 8], [0.04, -0.06, 30], 0.07),
          { spine: [8, 0, 0], chest: [6, 0, 0], head: [8, 0, 0], two: 0 },
          h.main === 'pole'
            ? arm('R', { fwd: 20, out: 20, turn: 0, bend: 78 })
            : arm(side, { fwd: 34, out: 10, turn: 30, bend: 100, roll: 40 }),
          ...(free ? [arm(other, { fwd: 34, out: 10, turn: 30, bend: 100, roll: 40 })] : []),
        );
        const burst = make(
          feet([0.04, 0.13, 6], [0.05, -0.12, 38], 0.04),
          { hips: [-3, 0, 0], spine: [-6, 0, 0], chest: [-12, 0, 0], head: [-6, 0, 0], two: 0 },
          h.main === 'pole'
            ? arm('R', { fwd: 70, out: 26, turn: -8, bend: 26 })
            : arm(side, { fwd: 88, out: 26, bend: 12, roll: -40, wrist: [-44, 0, 0] }),
          ...(free
            ? [arm(other, { fwd: 88, out: 26, bend: 12, roll: -40, wrist: [-44, 0, 0] })]
            : []),
        );
        return [
          { t: 0.45, s: gather },
          { t: 0.6, s: gather },
          { t: 0.74, s: burst, snap: true },
          { t: 1.15, s: burst },
          { t: 1.65, s: b },
        ];
      }
      case 'hurt': {
        const hit = make(
          feet([0.03, 0.02, 10], [0.05, -0.13, 34], 0.08),
          {
            hips: [-6, 10, 0],
            spine: [-10, 6, 4],
            chest: [14, 10, 5],
            neck: [10, 0, 0],
            head: [16, -12, 6],
            'hip.z': -0.05,
            two: 0,
          },
          arm(other, { fwd: 30, out: 30, turn: 40, bend: 90 }),
        );
        this.flash = 1;
        return [
          { t: 0.08, s: hit, snap: true },
          { t: 0.26, s: hit },
          { t: 0.62, s: b },
        ];
      }
      case 'fall': {
        const buckle = make(
          feet([0.04, 0.05, 14], [0.06, -0.08, 34], 0.3),
          {
            hips: [-10, 8, 0],
            spine: [10, 0, 0],
            chest: [16, 0, 4],
            head: [24, 0, 8],
            two: 0,
            'hip.z': -0.08,
          },
          arm('L', { fwd: 20, out: 30, bend: 40 }),
          arm('R', { fwd: 10, out: 34, bend: 40 }),
        );
        const lie = make(
          feet([0.06, 0.02, 26], [0.09, 0.05, 40], 0.05),
          {
            hips: [0, 0, 0],
            spine: [-2, 0, 0],
            chest: [-3, 0, 0],
            neck: [-2, 0, 0],
            head: [2, 32, 0],
            two: 0,
            'root.pitch': -90,
            'root.y': girth(this.f, this.f.chestY).back * 1.12,
            'root.z': 0.42 * this.f.B,
            'foot.L.pitch': 40,
            'foot.R.pitch': 46,
          },
          arm('L', { fwd: 2, out: 50, turn: -30, bend: 26 }),
          arm('R', { fwd: 2, out: 36, turn: -20, bend: 20 }),
        );
        this.flash = 0.8;
        return [
          { t: 0.3, s: buckle },
          { t: 0.72, s: lie, snap: true },
        ];
      }
      case 'rise': {
        const crouch = make(
          feet([0.05, 0.13, 8], [0.05, -0.12, 30], 0.34),
          { hips: [26, 0, 0], spine: [16, 0, 0], chest: [10, 0, 0], head: [-10, 0, 0], two: 0 },
          arm('L', { fwd: 56, out: 14, bend: 34 }),
        );
        return [
          { t: 0.6, s: crouch },
          { t: 1.25, s: b },
        ];
      }
      case 'cheer': {
        const up = (l: number) =>
          make(
            feet([0.04, 0.02, 14], [0.04, -0.02, 18], l),
            { spine: [-4, 0, 0], chest: [-8, 0, 0], head: [-12, 0, 0], two: 0 },
            h.main === 'pole'
              ? arm('R', { fwd: 84, out: 26, bend: 10 })
              : arm(side, {
                  fwd: 150,
                  out: 18,
                  bend: 10 + l * 200,
                  wrist: [h.main === 'empty' ? 0 : 42, 0, 0],
                }),
            ...(free ? [arm(other, { fwd: 150, out: 24, bend: 14 + l * 200 })] : []),
          );
        return [
          { t: 0.26, s: up(0.01) },
          { t: 0.46, s: up(0.09) },
          { t: 0.66, s: up(0.0) },
          { t: 0.86, s: up(0.09) },
          { t: 1.06, s: up(0.0) },
          { t: 1.55, s: b },
        ];
      }
      default:
        return undefined;
    }
  }

  /** Jumps to the end of any movement, for still pictures and exports. */
  settle(time = 0) {
    this.keys = undefined;
    this.now.set(this.base);
    this.walk = this.walking ? 1 : 0;
    this.solve(this.now.slice(), time);
  }

  update(delta: number, time: number) {
    const dt = Math.min(delta, 0.1);
    const to = this.now;
    if (this.keys) {
      this.clock += dt;
      const last = this.keys[this.keys.length - 1]!;
      let i = 1;
      while (i < this.keys.length - 1 && this.clock > this.keys[i]!.t) i++;
      const a = this.keys[i - 1]!;
      const b = this.keys[i]!;
      const t = clamp((this.clock - a.t) / Math.max(1e-4, b.t - a.t));
      const k = b.snap ? t * t : ease(t);
      for (let c = 0; c < to.length; c++) to[c] = a.s[c]! + (b.s[c]! - a.s[c]!) * k;
      if (this.clock >= last.t && !this.hold) {
        this.keys = this.repeat ? [{ t: 0, s: last.s }, ...this.keys.slice(1)] : undefined;
        this.clock = 0;
        if (!this.repeat) this.done();
      } else if (this.hold && this.clock >= last.t) this.done();
    } else {
      // Drift back to the pose the player chose.
      const k = 1 - Math.exp(-dt * 9);
      for (let c = 0; c < to.length; c++) to[c]! += (this.base[c]! - to[c]!) * k;
    }
    this.flash = Math.max(0, this.flash - dt * 3.4);
    const w = this.walking && !this.down ? 1 : 0;
    this.walk += (w - this.walk) * (1 - Math.exp(-dt * 10));
    if (this.walk > 0.001) this.phase = (this.phase + dt / this.stride) % 1;
    this.solve(to.slice(), time);
  }

  private done() {
    const f = this.onDone;
    this.onDone = undefined;
    f?.();
  }

  private overlay(s: Stance, time: number) {
    const t = time + this.offset;
    const add = (name: string, v: number) => {
      s[at(name)]! += v;
    };
    const calm = this.down ? 0.25 : 1;
    const breath = Math.sin(t * 1.7);
    add('chest.x', -1.1 * breath * calm);
    add('spine.x', 0.5 * breath * calm);
    add('upper.L.z', 0.9 * breath * calm);
    add('upper.R.z', -0.9 * breath * calm);
    if (!this.down) {
      add('hip.y', -0.003 + 0.002 * breath);
      add('hip.x', 0.004 * Math.sin(t * 0.53));
      add('head.y', 5 * Math.sin(t * 0.31) * Math.sin(t * 0.77 + 1));
      add('head.x', 1.6 * Math.sin(t * 0.47 + 2));
      add('head.z', 1.4 * Math.sin(t * 0.39 + 4));
    }
    const w = this.walk;
    if (w > 0.001) {
      for (const [side, start] of [
        ['L', 0],
        ['R', 0.5],
      ] as const) {
        const ph = (this.phase + start) % 1;
        const A = 0.15;
        let z: number;
        let y = 0;
        let pitch: number;
        if (ph < 0.58) {
          const u = ph / 0.58;
          z = A * (1 - 2 * u);
          pitch = u < 0.2 ? -14 * (1 - u / 0.2) : u > 0.72 ? (28 * (u - 0.72)) / 0.28 : 0;
          if (pitch > 0) y = 0.022 * ((u - 0.72) / 0.28);
        } else {
          const u = (ph - 0.58) / 0.42;
          z = A * (-1 + 2 * ease(u));
          y = 0.022 * (1 - u) + 0.075 * Math.sin(Math.PI * u);
          pitch = 28 - 42 * u;
        }
        const mix = (name: string, v: number) => {
          const i = at(name);
          s[i] = s[i]! + (v - s[i]!) * w;
        };
        mix(`foot.${side}.x`, -0.008);
        mix(`foot.${side}.y`, y);
        mix(`foot.${side}.z`, z);
        mix(`foot.${side}.yaw`, 5);
        mix(`foot.${side}.pitch`, pitch);
        const swing = Math.cos(ph * Math.PI * 2) * w;
        const busy = side === mainSide(this.holding) ? this.holding.main : this.holding.off;
        const loose = busy === 'empty' ? 1 : busy === 'blade' || busy === 'claws' ? 0.35 : 0.12;
        add(`upper.${side}.x`, 26 * swing * loose);
        add(`fore.${side}.x`, -14 * w * loose + 9 * swing * loose);
      }
      const twice = Math.cos(this.phase * Math.PI * 4);
      const once = Math.cos(this.phase * Math.PI * 2);
      add('hip.y', (-0.03 + 0.014 * twice) * w);
      add('hips.y', -7 * once * w);
      add('chest.y', 9 * once * w);
      add('head.y', -3 * once * w);
      add('spine.x', 4 * w);
      add('hips.z', 2.4 * Math.sin(this.phase * Math.PI * 2) * w);
    }
  }

  private solve(s: Stance, time: number) {
    this.overlay(s, time);
    const { rest, q, p, f, bones } = this;
    const T = f.T;
    const get = (n: string) => s[at(n)]!;
    const euler = (j: Joint, out: Quaternion) => {
      const i = at(`${j}.x`);
      return out.setFromEuler(E.set(s[i]! * D, s[i + 1]! * D, s[i + 2]! * D, 'ZXY'));
    };
    const r = (n: string) => rest.get(n)!;
    const leg = r('thigh.L').distanceTo(r('shin.L')) + r('shin.L').distanceTo(r('foot.L'));

    // Pelvis. It sinks if a foot would not reach the ground.
    const hipsQ = euler('hips', q.hips!);
    const hipsP = p.hips!.copy(r('hips'));
    hipsP.x += get('hip.x') * T;
    hipsP.y += get('hip.y') * leg;
    hipsP.z += get('hip.z') * T;
    const ankles: Record<Side, Vector3> = { L: ankleL, R: ankleR };
    for (const side of ['L', 'R'] as const) {
      const m = side === 'L' ? 1 : -1;
      ankles[side].copy(r(`foot.${side}`));
      ankles[side].x += m * get(`foot.${side}.x`) * T;
      ankles[side].y += get(`foot.${side}.y`) * T;
      ankles[side].z += get(`foot.${side}.z`) * T;
      // Standing on the toes lifts the ankle.
      const pitch = get(`foot.${side}.pitch`) * D;
      if (pitch > 0) ankles[side].y += Math.sin(pitch) * f.footSize * 1.5;
    }
    for (let k = 0; k < 2; k++) {
      let sink = 0;
      for (const side of ['L', 'R'] as const) {
        A.copy(r(`thigh.${side}`))
          .sub(r('hips'))
          .applyQuaternion(hipsQ)
          .add(hipsP);
        const flat = Math.hypot(A.x - ankles[side].x, A.z - ankles[side].z);
        const most = Math.sqrt(Math.max(0, (leg * 0.998) ** 2 - flat * flat));
        sink = Math.max(sink, A.y - ankles[side].y - most);
      }
      hipsP.y -= sink;
    }
    bones.hips!.position.copy(hipsP);
    bones.hips!.quaternion.copy(hipsQ);

    // The spine, up to the head.
    const link = (name: string, parent: string, local: Quaternion) => {
      p[name]!.copy(r(name)).sub(r(parent)).applyQuaternion(q[parent]!).add(p[parent]!);
      q[name]!.copy(q[parent]!).multiply(local);
      bones[name]!.quaternion.copy(local);
    };
    link('spine', 'hips', euler('spine', Q1));
    link('chest', 'spine', euler('chest', Q1));
    link('neck', 'chest', euler('neck', Q1));
    link('head', 'neck', euler('head', Q1));

    for (const side of ['L', 'R'] as const)
      this.leg(side, ankles[side], get(`foot.${side}.yaw`), get(`foot.${side}.pitch`));
    const main = mainSide(this.holding);
    const order: Side[] = main === 'R' ? ['R', 'L'] : ['L', 'R'];
    for (const side of order) this.arm(side, s, euler);

    // Whole-body moves for falling down and getting up.
    const root = bones.root!;
    root.position.set(0, get('root.y'), get('root.z'));
    root.quaternion.setFromEuler(E.set(get('root.pitch') * D, get('root.yaw') * D, 0));
    this.dangle(time);
  }

  private leg(side: Side, ankle: Vector3, yaw: number, pitch: number) {
    const { rest, q, p, bones } = this;
    const m = side === 'L' ? 1 : -1;
    const r = (n: string) => rest.get(`${n}.${side}`)!;
    const H = p[`thigh.${side}`]!.copy(r('thigh'))
      .sub(rest.get('hips')!)
      .applyQuaternion(q.hips!)
      .add(p.hips!);
    const l1 = r('thigh').distanceTo(r('shin'));
    const l2 = r('shin').distanceTo(r('foot'));
    const u = B.copy(ankle).sub(H);
    const d = clamp(u.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
    u.normalize();
    // The knee points where the toes point, half way.
    const turn = m * yaw * D * 0.7;
    const pole = C.set(Math.sin(turn), 0, Math.cos(turn)).applyQuaternion(
      Q2.setFromAxisAngle(UP, hipYaw(q.hips!) * 0.4),
    );
    pole.addScaledVector(u, -pole.dot(u)).normalize();
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const K = p[`shin.${side}`]!.copy(H).addScaledVector(u, a).addScaledVector(pole, h);
    const F = p[`foot.${side}`]!.copy(H).addScaledVector(u, d);
    aim(q[`thigh.${side}`]!, r('thigh'), r('shin'), H, K, pole);
    aim(q[`shin.${side}`]!, r('shin'), r('foot'), K, F, pole);
    bones[`thigh.${side}`]!.quaternion.copy(
      Q1.copy(q.hips!).invert().multiply(q[`thigh.${side}`]!),
    );
    bones[`shin.${side}`]!.quaternion.copy(
      Q1.copy(q[`thigh.${side}`]!).invert().multiply(q[`shin.${side}`]!),
    );
    Q3.setFromEuler(E.set(pitch * D, m * yaw * D, 0, 'YXZ'));
    bones[`foot.${side}`]!.quaternion.copy(Q1.copy(q[`shin.${side}`]!).invert().multiply(Q3));
  }

  private arm(side: Side, s: Stance, euler: (j: Joint, out: Quaternion) => Quaternion) {
    const { rest, q, p, bones, f } = this;
    const m = side === 'L' ? 1 : -1;
    const r = (n: string) => rest.get(`${n}.${side}`)!;
    const R0 = Q4.setFromAxisAngle(FORWARD, m * f.armAngle);
    const R0i = Q5.copy(R0).invert();
    const Wc = q.chest!;
    const S = p[`upper.${side}`]!.copy(r('upper'))
      .sub(rest.get('chest')!)
      .applyQuaternion(Wc)
      .add(p.chest!);
    const bu = euler(`upper.${side}`, Q1).multiply(R0i);
    const Wu = q[`upper.${side}`]!.copy(Wc).multiply(bu);
    const bf = Q2.copy(R0)
      .multiply(euler(`fore.${side}`, Q3))
      .multiply(R0i);
    const Wf = q[`fore.${side}`]!.copy(Wu).multiply(bf);

    const two = side !== mainSide(this.holding) && this.second ? s[at('two')]! : 0;
    const w = Math.max(two, s[at(`ik.${side}.w`)]!);
    if (w > 0.001) {
      const target = B;
      if (two > 0.001 && this.second) {
        const o = side === 'L' ? 'R' : 'L';
        target
          .copy(this.second)
          .sub(rest.get(`hand.${o}`)!)
          .applyQuaternion(q[`hand.${o}`]!)
          .add(p[`hand.${o}`]!);
      } else {
        const i = at(`ik.${side}.x`);
        target
          .set(s[i]!, s[i + 1]!, s[i + 2]!)
          .sub(rest.get('chest')!)
          .applyQuaternion(Wc)
          .add(p.chest!);
      }
      const g = gripPoint(f);
      const palm = V.set(m * g[0], g[1], g[2]);
      const l1 = r('upper').distanceTo(r('fore'));
      const l2 = r('fore').distanceTo(palm);
      const u = C.copy(target).sub(S);
      const d = clamp(u.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
      u.normalize();
      const pole = N.set(m * 0.72, -0.62, -0.36).applyQuaternion(Wc);
      pole.addScaledVector(u, -pole.dot(u)).normalize();
      const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
      const K = A.copy(S).addScaledVector(u, a).addScaledVector(pole, h);
      const G = M.copy(S).addScaledVector(u, d);
      // Turn each part the short way from where the pose put it.
      const du = X.copy(r('fore')).sub(r('upper')).applyQuaternion(Wu).normalize();
      const wantU = Y.copy(K).sub(S).normalize();
      const Wu2 = Q3.setFromUnitVectors(du, wantU).multiply(Wu);
      Wu.slerp(Wu2, w);
      Wf.copy(Wu).multiply(bf);
      const df = X.copy(palm).sub(r('fore')).applyQuaternion(Wf).normalize();
      const wantF = Y.copy(G).sub(K).normalize();
      const Wf2 = Q3.setFromUnitVectors(df, wantF).multiply(Wf);
      Wf.slerp(Wf2, w);
    }
    bones[`upper.${side}`]!.quaternion.copy(Q1.copy(Wc).invert().multiply(Wu));
    bones[`fore.${side}`]!.quaternion.copy(Q1.copy(Wu).invert().multiply(Wf));
    p[`fore.${side}`]!.copy(r('fore')).sub(r('upper')).applyQuaternion(Wu).add(S);
    p[`hand.${side}`]!.copy(r('hand')).sub(r('fore')).applyQuaternion(Wf).add(p[`fore.${side}`]!);
    const bh = Q2.copy(R0)
      .multiply(euler(`hand.${side}`, Q3))
      .multiply(R0i);
    const Wh = q[`hand.${side}`]!.copy(Wf).multiply(bh);
    if (two > 0.001) {
      // Close the free hand around the weapon's shaft.
      const o = side === 'L' ? 'R' : 'L';
      const shaft = Y.copy(
        this.holding.main === 'crossbow' ? X.set(-m * f.armDir[0], f.armDir[1], 0) : FORWARD,
      )
        .applyQuaternion(q[`hand.${o}`]!)
        .normalize();
      const mine = X.copy(FORWARD).applyQuaternion(Wh).normalize();
      if (mine.dot(shaft) < 0) shaft.negate();
      Wh.slerp(Q3.setFromUnitVectors(mine, shaft).multiply(Wh), two * 0.9);
    }
    bones[`hand.${side}`]!.quaternion.copy(Q1.copy(Wf).invert().multiply(Wh));
  }

  /** Tails, capes and wings move on their own. */
  private dangle(time: number) {
    const { bones, chains } = this;
    const t = time + this.offset;
    const w = this.walk;
    const calm = this.down ? 0.15 : 1;
    chains.tail.forEach((name, i) => {
      const k = i / Math.max(1, chains.tail.length - 1);
      bones[name]!.quaternion.setFromEuler(
        E.set(
          (Math.sin(t * 0.9 - i * 0.7) * 3.4 + 6 * w * (1 - k)) * D * calm,
          Math.sin(t * (1.15 + w) - i * 0.75) * (5 + 6 * k + 4 * w) * D * calm,
          0,
        ),
      );
    });
    chains.cape.forEach((name, i) => {
      const sway =
        Math.sin(t * 1.1 - i * 0.8) * 1.5 + Math.sin(this.phase * Math.PI * 4 - i) * 4 * w;
      bones[name]!.quaternion.setFromEuler(
        E.set(
          (sway + (i === 0 ? 5 : 7) * w) * D * calm,
          Math.sin(t * 0.7 - i * 0.6) * 1.6 * D * calm,
          0,
        ),
      );
    });
    for (const name of chains.wings) {
      const m = name.endsWith('.L') ? 1 : -1;
      const i = Number(name[4]) - 1;
      const beat = this.fluttering
        ? Math.sin(t * 26) * 7 + Math.sin(t * 1.3) * 5
        : Math.sin(t * 1.25 - i * 0.7) * (3 + i * 1.6) - (i === 0 ? 4 : 0);
      bones[name]!.quaternion.setFromEuler(
        E.set(
          0,
          m * beat * D * (this.fluttering && i > 0 ? 0.15 : 1),
          m * (this.fluttering ? 0 : beat * 0.4) * D,
        ),
      );
    }
  }
}

const lerp3 = (a: number, b: number, t: number) => a + (b - a) * t;
function hipYaw(q: Quaternion): number {
  return 2 * Math.atan2(q.y, q.w);
}

/** Turns a limb so that it runs from `a2` to `b2` with its front toward `front`. */
function aim(out: Quaternion, a: Vector3, b: Vector3, a2: Vector3, b2: Vector3, front: Vector3) {
  basis(BA, X.copy(b).sub(a).normalize(), FORWARD);
  basis(BB, X.copy(b2).sub(a2).normalize(), front);
  out.copy(BB).multiply(BA.invert());
}
/** A frame whose -Y runs along `down` and whose +Z is as close to `front` as possible. */
function basis(out: Quaternion, down: Vector3, front: Vector3) {
  Y.copy(down).negate();
  Z.copy(front).addScaledVector(Y, -front.dot(Y)).normalize();
  W.crossVectors(Y, Z);
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = [
    W.x,
    Y.x,
    Z.x,
    W.y,
    Y.y,
    Z.y,
    W.z,
    Y.z,
    Z.z,
  ];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
  }
}

// Scratch values, so that a board full of figures makes no garbage.
const E = new Euler();
const Q1 = new Quaternion();
const Q2 = new Quaternion();
const Q3 = new Quaternion();
const Q4 = new Quaternion();
const Q5 = new Quaternion();
const BA = new Quaternion();
const BB = new Quaternion();
const A = new Vector3();
const B = new Vector3();
const C = new Vector3();
const N = new Vector3();
const M = new Vector3();
const V = new Vector3();
const W = new Vector3();
const X = new Vector3();
const Y = new Vector3();
const Z = new Vector3();
const ankleL = new Vector3();
const ankleR = new Vector3();
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);
