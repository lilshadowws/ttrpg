import type { Bone, V3 } from '../sculpt';
import type { Hulls } from './real/hull';
import type { HumanoidLook } from './types';

/**
 * Measurements of one body, in board units (1 unit is 5 feet). Everything else, from muscles to
 * boots, is placed relative to these, so one recipe fits a halfling and a giant.
 */
export interface Frame {
  /** Full height without hair or horns. */
  H: number;
  /** Chin to crown. */
  headH: number;
  /** Ground to chin. */
  B: number;
  /** General thickness: 1 is an average human of this height. */
  bulk: number;
  /** Size of details such as belts and buckles. 1 for an average human. */
  T: number;
  muscle: number;
  chestAmount: number;
  belly: number;
  hip: V3;
  knee: V3;
  ankle: V3;
  toe: V3;
  shoulder: V3;
  elbow: V3;
  wrist: V3;
  hand: V3;
  /** Direction from shoulder to hand in the rest pose. */
  armDir: V3;
  pelvisY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckY: number;
  headY: number;
  /** Centre and radii of the skull. */
  skull: V3;
  skullR: V3;
  hipW: number;
  waistW: number;
  chestW: number;
  depth: number;
  rThigh: number;
  rKnee: number;
  rCalf: number;
  rAnkle: number;
  rUpper: number;
  rElbow: number;
  rFore: number;
  rWrist: number;
  rNeck: number;
  handSize: number;
  footSize: number;
  /** The angle of the arms away from the body in the rest pose. */
  armAngle: number;
  /** The trunk as measured on a real body, from the hips up: height, half width, front, back. */
  trunk?: [y: number, x: number, front: number, back: number][];
  /** The real body as volumes. Clothes are cut from these when they are there. */
  hulls?: Hulls;
}

const UNIT_CM = 152.4;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** Animals that stand on their toes: the heel is high up behind the shin, like a second knee. */
export const onToes = (look: HumanoidLook) =>
  ['hooves', 'bird'].includes(look.extras.legs) || (['paws', 'claws'].includes(look.extras.legs) && look.head.shape !== 'turtle');

/** Where knee, heel and toes of an animal leg are. */
export function beastLegs(look: HumanoidLook, legX: number, hipY: number, T: number, footSize: number): Pick<Frame, 'knee' | 'ankle' | 'toe'> {
  const legs = look.extras.legs;
  if (legs === 'hooves' || legs === 'bird')
    return { knee: [legX * 1.18, hipY * 0.6, 0.075 * T], ankle: [legX * 1.22, hipY * 0.3, -0.068 * T], toe: [legX * 1.28, 0.03 * T, 0] };
  if (onToes(look))
    return { knee: [legX * 1.18, hipY * 0.58, 0.07 * T], ankle: [legX * 1.2, hipY * 0.25, -0.078 * T], toe: [legX * 1.32, 0.03 * T, 0.012 * T] };
  const frog = legs === 'frog';
  return {
    knee: [legX * (frog ? 1.5 : 1.18), hipY * 0.56, 0.05 * T],
    ankle: [legX * (frog ? 1.35 : 1.2), 0.085 * T, -0.042 * T],
    toe: [legX * (frog ? 1.75 : 1.4), 0.024 * T, footSize * (frog ? 2.1 : 1.6)],
  };
}

export function measure(look: HumanoidLook): Frame {
  const b = look.body;
  const H = clamp(look.heightCm, 45, 420) / UNIT_CM;
  // Small people have large heads for their size, giants small ones. This keeps faces readable.
  const headH = 0.206 * H ** 0.62 * (1 + 0.16 * clamp(b.headSize, -1, 1));
  const B = H - headH;
  const bulk = 1 + 0.3 * clamp(b.build, -1, 1) + 0.12 * b.muscle;
  // Limbs of short people don't shrink as fast as their height, or they would look like sticks.
  const T = 0.945 * (B / 0.945) ** 0.86;
  const thick = T * bulk;

  const hipY = B * (0.525 + 0.045 * b.legs);
  const pelvisY = hipY + 0.02 * B;
  const shoulderY = B * (0.912 - 0.014 * b.neck);
  const chestY = lerp(pelvisY, shoulderY, 0.62);
  const waistY = lerp(pelvisY, shoulderY, 0.3);
  const neckY = shoulderY + 0.015 * B;
  const headY = B * 0.985;

  const hipW = T * (0.098 + 0.02 * b.hips + 0.022 * b.build);
  const waistW = T * (0.088 + 0.03 * b.build + 0.02 * b.belly);
  const chestW = T * (0.112 + 0.024 * b.shoulders + 0.026 * b.build + 0.014 * b.muscle);
  const shoulderW = T * (0.13 + 0.032 * b.shoulders + 0.018 * b.build + 0.018 * b.muscle);

  const armLen = B * (0.4 + 0.055 * b.arms);
  const armAngle = 0.62;
  const armDir: V3 = [Math.sin(armAngle), -Math.cos(armAngle), 0];
  const shoulder: V3 = [shoulderW, shoulderY - 0.042 * B, 0];
  const reach = (t: number): V3 => [
    shoulder[0] + armDir[0] * armLen * t,
    shoulder[1] + armDir[1] * armLen * t,
    0,
  ];
  const handSize = T * 0.05 * (1 + 0.28 * b.hands);
  const footSize = T * 0.062 * (1 + 0.3 * b.feet);

  const legX = Math.max(hipW * 0.66, T * 0.054 * bulk);
  const skullR: V3 = [headH * 0.43, headH * 0.5, headH * 0.47];
  // Where the knee, heel and toes sit. Hooves and bird legs stand on their toes.
  let knee: V3 = [legX * 1.12, hipY * 0.53, 0.006 * T];
  let ankle: V3 = [legX * 1.2, 0.052 * T, -0.012 * T];
  let toe: V3 = [legX * 1.36, 0.022 * T, footSize * 1.9];
  const legs = look.extras.legs;
  if (legs !== 'human' && legs !== 'machine') ({ knee, ankle, toe } = beastLegs(look, legX, hipY, T, footSize));
  return {
    H,
    headH,
    B,
    bulk,
    T: T / 0.945,
    muscle: b.muscle,
    chestAmount: b.chest,
    belly: b.belly,
    hip: [legX, hipY, 0],
    knee,
    ankle,
    toe,
    shoulder,
    elbow: reach(0.5),
    wrist: reach(0.94),
    hand: [
      shoulder[0] + armDir[0] * (armLen + handSize * 0.75),
      shoulder[1] + armDir[1] * (armLen + handSize * 0.75),
      0,
    ],
    armDir,
    pelvisY,
    waistY,
    chestY,
    shoulderY,
    neckY,
    headY,
    skull: [0, B + headH * 0.54, 0.012 * T],
    skullR,
    hipW,
    waistW,
    chestW,
    depth: 0.74 + 0.05 * b.build,
    rThigh: thick * (0.06 + 0.008 * b.hips + 0.006 * b.muscle),
    rKnee: thick * 0.039,
    rCalf: thick * (0.039 + 0.006 * b.muscle),
    rAnkle: thick * 0.026,
    rUpper: thick * (0.034 + 0.01 * b.muscle),
    rElbow: thick * 0.031,
    rFore: thick * (0.032 + 0.006 * b.muscle),
    rWrist: thick * 0.024,
    rNeck: T * (0.038 + 0.013 * b.muscle + 0.008 * b.build),
    handSize,
    footSize,
    armAngle,
  };
}

/** The skeleton. Extra chains are added by tails, wings and capes. */
export function skeleton(f: Frame): Bone[] {
  const flip = (p: V3): V3 => [-p[0], p[1], p[2]];
  const bones: Bone[] = [
    { name: 'root', at: [0, 0, 0] },
    { name: 'hips', parent: 'root', at: [0, f.pelvisY, 0] },
    { name: 'spine', parent: 'hips', at: [0, f.waistY, 0] },
    { name: 'chest', parent: 'spine', at: [0, lerp(f.waistY, f.chestY, 0.5), 0] },
    { name: 'neck', parent: 'chest', at: [0, f.neckY, -0.005] },
    { name: 'head', parent: 'neck', at: [0, f.headY, 0] },
  ];
  for (const side of ['L', 'R'] as const) {
    const s = side === 'L' ? (p: V3) => p : flip;
    bones.push(
      { name: `upper.${side}`, parent: 'chest', at: s(f.shoulder) },
      { name: `fore.${side}`, parent: `upper.${side}`, at: s(f.elbow) },
      { name: `hand.${side}`, parent: `fore.${side}`, at: s(f.wrist) },
      { name: `thigh.${side}`, parent: 'hips', at: s(f.hip) },
      { name: `shin.${side}`, parent: `thigh.${side}`, at: s(f.knee) },
      { name: `foot.${side}`, parent: `shin.${side}`, at: s(f.ankle) },
    );
  }
  return bones;
}
