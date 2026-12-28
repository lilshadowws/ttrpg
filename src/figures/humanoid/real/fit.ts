import { Matrix4, Quaternion, Vector3 } from 'three';
import type { V3 } from '../../sculpt';
import type { HandPose } from '../body';
import { beastLegs, clamp, type Frame, lerp, measure } from '../frame';
import type { HumanoidLook } from '../types';
import { type BodyData, morph, pointOf, type Weights } from './data';

/** The real body in the figure's own size and rest pose, and its measurements for clothes, hats and weapons. */
export interface FittedBody {
  /** Corners in board units. Same numbering as the data. */
  position: Float32Array;
  frame: Frame;
  /** Bends a corner that was moved in decimetres, for expressions such as a blink. */
  headScale: number;
  eyes: { at: V3; r: number }[];
  /** Left corner of the lower lip, for tusks. */
  lip: V3;
  /** How far each corner moves when the eyes shut. */
  blink: Float32Array;
}

const AVERAGE = 1.129;

type Move = (p: Vector3, i: number) => Vector3;

const v = (p: V3) => new Vector3(...p);

/** Bend of each finger joint in degrees, from the palm out, and for the thumb. */
const HANDS: Record<HandPose, { fingers: [number, number, number]; thumb: [number, number, number]; spread: number }> = {
  open: { fingers: [14, 20, 12], thumb: [4, 8, 8], spread: 1 },
  grip: { fingers: [62, 78, 42], thumb: [34, 26, 30], spread: 0.2 },
  fist: { fingers: [78, 92, 58], thumb: [42, 34, 40], spread: 0 },
  cradle: { fingers: [32, 36, 22], thumb: [10, 12, 14], spread: 0.8 },
};

export function fitBody(body: BodyData, look: HumanoidLook, weights: Weights, hands: { left: HandPose; right: HandPose }): FittedBody {
  const P = morph(body, weights);
  const base = measure(look);
  const b = look.body;
  const J = (name: string) => v(pointOf(P, body.joints[name]!));
  const [from, to] = body.ranges.body;

  let ground = Infinity;
  let crown = -Infinity;
  let chin = Infinity;
  const mouth = J('mouth');
  for (let i = from; i < to; i++) {
    const y = P[i * 3 + 1]!;
    if (y < ground) ground = y;
    if (y > crown) crown = y;
    if (Math.abs(P[i * 3]!) < 0.12 && P[i * 3 + 2]! > mouth.z + 0.25 && y > mouth.y - 0.8 && y < chin) chin = y;
  }

  const H = base.H;
  const rel = H / AVERAGE;
  // Small people have larger heads and stockier limbs, giants the other way round.
  const headK = rel ** -0.36 * (1 + 0.13 * clamp(b.headSize, -1, 1));
  const wide = rel ** -0.16;
  const legK = (1 + 0.13 * b.legs) * rel ** 0.12;
  const armK = (1 + 0.13 * b.arms) * rel ** 0.1;
  const neckK = 1 + 0.35 * b.neck;
  const footK = wide * (1 + 0.22 * b.feet);
  const handK = wide * (1 + 0.24 * b.hands);

  const hip = J('l-upper-leg');
  const knee = J('l-knee');
  const ankle = J('l-ankle');
  const neck = J('neck');
  const head = J('head');
  const z0 = J('l-shoulder').z;
  const total = (ankle.y - ground) * footK + (hip.y - ankle.y) * legK + (neck.y - hip.y) + (head.y - neck.y) * neckK + (crown - head.y) * headK;
  const k = H / total;
  const w = k * wide;

  const ankleY = (ankle.y - ground) * k * footK;
  const kneeY = ankleY + (knee.y - ankle.y) * k * legK;
  const hipY = kneeY + (hip.y - knee.y) * k * legK;
  const trunk = (p: Vector3) => new Vector3(p.x * w, hipY + (p.y - hip.y) * k, (p.z - z0) * w);
  const broad = 1 + 0.1 * b.shoulders;
  const neckTo = trunk(neck);
  const headTo = new Vector3(0, neckTo.y + (head.y - neck.y) * k * neckK, neckTo.z + (head.z - neck.z) * w);
  const shoulderTo = trunk(J('l-shoulder'));
  shoulderTo.x *= broad;
  shoulderTo.z = 0;
  const { armDir, armAngle } = base;
  const upper = J('l-elbow').distanceTo(J('l-shoulder')) * k * armK;
  const fore = J('l-hand').distanceTo(J('l-elbow')) * k * armK;
  const along = v(armDir);
  const elbowTo = shoulderTo.clone().addScaledVector(along, upper);
  const wristTo = elbowTo.clone().addScaledVector(along, fore);
  const stand = Math.max(hip.x * w, w * 1.02);
  const hipTo = new Vector3(stand, hipY, 0);
  const kneeTo = new Vector3(stand * 1.12, kneeY, 0.012 * k * 10);
  const ankleTo = new Vector3(stand * 1.2, ankleY, -0.012 * k * 10);

  // ---- One move per joint, for the left side. The right side is the mirror image.
  const moves = new Map<string, Move>();
  const flip = (m: Move): Move => (p, i) => {
    p.x = -p.x;
    const q = m(p, i);
    q.x = -q.x;
    return q;
  };
  const pair = (name: string, left: Move, right: Move = left) => {
    moves.set(`${name}.L`, left);
    moves.set(`${name}.R`, flip(right));
  };
  const limb = (a: Vector3, z: Vector3, aTo: Vector3, zTo: Vector3, thick: number, twist?: { to: Quaternion; much: number }): Move => {
    const d = z.clone().sub(a);
    const length = d.length();
    d.normalize();
    const e = zTo.clone().sub(aTo);
    const stretch = e.length() / length;
    e.normalize();
    const turn = new Quaternion().setFromUnitVectors(d, e);
    const q = new Quaternion();
    return (p) => {
      p.sub(a);
      const t = p.dot(d);
      p.addScaledVector(d, -t).multiplyScalar(thick);
      q.copy(turn);
      if (twist) q.slerp(twist.to, clamp(t / length) * twist.much);
      return p.applyQuaternion(q).addScaledVector(e, t * stretch).add(aTo);
    };
  };

  const torso: Move = (p) => trunk(p);
  for (const n of ['hips', 'spine', 'chest']) moves.set(n, torso);
  pair('collar', (p) => {
    const out = clamp(p.x / 1.7);
    const q = trunk(p);
    q.x *= lerp(1, broad, out);
    return q;
  });
  moves.set('neck', (p) => new Vector3(p.x * w, neckTo.y + (p.y - neck.y) * k * neckK, neckTo.z + (p.z - neck.z) * w));
  const headS = k * headK;
  const skull: Move = (p) => p.sub(head).multiplyScalar(headS).add(headTo);
  for (const n of ['head', 'jaw', 'eye.L', 'eye.R']) moves.set(n, skull);
  pair('thigh', limb(hip, knee, hipTo, kneeTo, w));
  pair('shin', limb(knee, ankle, kneeTo, ankleTo, w));
  const foot: Move = (p) => {
    p.sub(ankle).multiplyScalar(k * footK);
    // Feet point a little outwards, both the same.
    return p.applyAxisAngle(new Vector3(0, 1, 0), 0.02).add(ankleTo);
  };
  pair('foot', foot);
  pair('toes', foot);

  // ---- The hand turns so that the palm looks at the body and the thumb forward.
  const wrist = J('l-hand');
  const knuckle = J('l-finger-3-1');
  const handSize = (knuckle.distanceTo(wrist) * k * handK) / 1.22;
  const basis = (x: Vector3, z: Vector3) => {
    const a = x.clone().normalize();
    const c = z.clone().addScaledVector(a, -z.dot(a)).normalize();
    return new Matrix4().makeBasis(a, c.clone().cross(a), c);
  };
  const forward = new Vector3(0, 0, 1);
  const palm = along.clone().cross(forward);
  const handTurn = new Quaternion().setFromRotationMatrix(
    basis(along, forward).multiply(basis(knuckle.clone().sub(wrist), J('l-finger-2-1').sub(J('l-finger-5-1'))).transpose()),
  );
  const intoHand = (p: Vector3) => p.sub(wrist).applyQuaternion(handTurn).multiplyScalar(k * handK).add(wristTo);
  pair('upper', limb(J('l-shoulder'), J('l-elbow'), shoulderTo, elbowTo, w));
  pair('fore', limb(J('l-elbow'), wrist, elbowTo, wristTo, w, { to: handTurn, much: 0.86 }));
  pair('hand', intoHand);
  // The palm bends towards the body, so the axis has the sign that brings the fingers there.
  const inwards = new Vector3(along.y, -along.x, 0).normalize();
  const axis = along.clone().cross(inwards).normalize();
  const finger = (n: number, pose: HandPose) => {
    const shape = HANDS[pose];
    const joints = [1, 2, 3].map((j) => intoHand(J(`l-finger-${n}-${j}`)));
    const thumb = n === 1;
    const turns: Move[] = [];
    let whole = new Matrix4();
    for (let j = 0; j < 3; j++) {
      const degrees = (thumb ? shape.thumb : shape.fingers)[j]! + (thumb ? 0 : (n - 3) * (pose === 'open' ? 4 : 2));
      const about = thumb ? axis.clone().addScaledVector(along, -0.75).normalize() : axis;
      const at = joints[j]!;
      const step = new Matrix4()
        .makeTranslation(at)
        .multiply(new Matrix4().makeRotationAxis(about, (degrees * Math.PI) / 180))
        .multiply(new Matrix4().makeTranslation(at.clone().negate()));
      whole = whole.clone().multiply(step);
      const m = whole;
      turns.push((p) => intoHand(p).applyMatrix4(m));
    }
    return turns;
  };
  for (let n = 1; n <= 5; n++) {
    const left = finger(n, hands.left);
    const right = finger(n, hands.right);
    for (let j = 0; j < 3; j++) pair(`finger${n}${j + 1}`, left[j], right[j]);
  }

  // ---- Every corner goes where its joints take it.
  const position = new Float32Array(body.count * 3);
  const list = body.bones.map((n) => moves.get(n)!);
  const p = new Vector3();
  const sumTo = new Vector3();
  for (let i = 0; i < body.count; i++) {
    sumTo.set(0, 0, 0);
    let much = 0;
    for (let q = 0; q < 4; q++) {
      const s = body.skinWeight[i * 4 + q]!;
      if (s < 0.004) continue;
      p.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!);
      sumTo.addScaledVector(list[body.skinIndex[i * 4 + q]!]!(p, i), s);
      much += s;
    }
    if (much > 0) sumTo.multiplyScalar(1 / much);
    else sumTo.copy(skull(p.set(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!), i));
    sumTo.toArray(position, i * 3);
  }

  // ---- Measurements
  const chinY = headTo.y + (chin - head.y) * headS;
  const headH = H - chinY;
  const eyeY = headTo.y + (J('l-eye').y - head.y) * headS;
  let wideHead = 0;
  let front = -Infinity;
  let behind = Infinity;
  const headBone = body.bones.indexOf('head');
  const strong = (i: number) => body.bones[body.skinIndex[i * 4]!]!;
  for (let i = from; i < to; i++) {
    if (body.skinIndex[i * 4] !== headBone) continue;
    const y = position[i * 3 + 1]!;
    // Above the ears.
    if (y > eyeY + headH * 0.16) wideHead = Math.max(wideHead, Math.abs(position[i * 3]!));
    if (y > eyeY + headH * 0.08) {
      front = Math.max(front, position[i * 3 + 2]!);
      behind = Math.min(behind, position[i * 3 + 2]!);
    }
  }
  const thick = (bone: string, a: Vector3, z: Vector3, t: number) => {
    const d = z.clone().sub(a);
    const length = d.length();
    d.normalize();
    let sum = 0;
    let n = 0;
    for (let i = from; i < to; i++) {
      if (!strong(i).startsWith(bone) || position[i * 3]! < 0) continue;
      p.set(position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!).sub(a);
      const s = p.dot(d);
      if (Math.abs(s / length - t) > 0.07) continue;
      sum += p.addScaledVector(d, -s).length();
      n++;
    }
    return n ? sum / n : 0.05 * k * 10;
  };
  const shoulderY = trunk(J('l-shoulder')).y + 0.042 * chinY;
  const pelvisY = hipY + 0.02 * chinY;
  const rows: NonNullable<Frame['trunk']> = [];
  const low = hipY - 0.05 * chinY;
  for (let r = 0; r <= 14; r++) {
    const y = lerp(low, shoulderY, r / 14);
    let x = 0;
    let f = 0;
    let bk = 0;
    for (let i = from; i < to; i++) {
      if (Math.abs(position[i * 3 + 1]! - y) > 0.022 * k * 10) continue;
      const bone = strong(i);
      if (/^(upper|fore|hand|finger|head|jaw)/.test(bone)) continue;
      x = Math.max(x, Math.abs(position[i * 3]!));
      f = Math.max(f, position[i * 3 + 2]!);
      bk = Math.max(bk, -position[i * 3 + 2]!);
    }
    rows.push([y, x, f, bk]);
  }
  const row = (y: number) => rows.reduce((a, c) => (Math.abs(c[0] - y) < Math.abs(a[0] - y) ? c : a));
  const chestY = lerp(pelvisY, shoulderY, 0.62);
  const waistY = lerp(pelvisY, shoulderY, 0.3);
  const chest = row(chestY);
  const T = (chinY / 0.945) ** 0.86;
  const frame: Frame = {
    ...base,
    headH,
    B: chinY,
    T,
    hip: hipTo.toArray(),
    knee: kneeTo.toArray(),
    ankle: ankleTo.toArray(),
    toe: [ankleTo.x + 0.1 * w, 0.022 * T, (J('l-foot-1').z - ankle.z) * k * footK * 1.05],
    ...(['human', 'machine'].includes(look.extras.legs) ? {} : beastLegs(look, hipTo.x, hipTo.y, T, base.footSize)),
    shoulder: shoulderTo.toArray(),
    elbow: elbowTo.toArray(),
    wrist: wristTo.toArray(),
    hand: wristTo.clone().addScaledVector(along, handSize * 0.75).toArray(),
    pelvisY,
    waistY,
    chestY,
    shoulderY,
    neckY: neckTo.y,
    headY: headTo.y,
    skull: [0, chinY + headH * 0.54, (front + behind) / 2],
    skullR: [wideHead, headH * 0.5, (front - behind) / 2],
    hipW: row(pelvisY)[1] / 1.07,
    waistW: row(waistY)[1],
    chestW: chest[1],
    depth: clamp((chest[2] + chest[3]) / 2 / chest[1], 0.5, 1),
    rThigh: thick('thigh', hipTo, kneeTo, 0.3),
    rKnee: thick('shin', kneeTo, ankleTo, 0.03),
    rCalf: thick('shin', kneeTo, ankleTo, 0.3),
    rAnkle: thick('shin', kneeTo, ankleTo, 0.86),
    rUpper: thick('upper', shoulderTo, elbowTo, 0.5),
    rElbow: thick('fore', elbowTo, wristTo, 0.06),
    rFore: thick('fore', elbowTo, wristTo, 0.3),
    rWrist: thick('fore', elbowTo, wristTo, 0.9),
    rNeck: 0,
    handSize,
    footSize: (0.95 * k * footK) / 1.05,
    armAngle,
    trunk: rows,
  };
  let ring = 0;
  let n = 0;
  const middle = lerp(neckTo.y, headTo.y, 0.4);
  for (let i = from; i < to; i++) {
    if (strong(i) !== 'neck' || Math.abs(position[i * 3 + 1]! - middle) > 0.02 * T) continue;
    ring += Math.hypot(position[i * 3]!, position[i * 3 + 2]! - neckTo.z);
    n++;
  }
  frame.rNeck = n ? ring / n : base.rNeck;
  void palm;

  const eyes = (['L', 'R'] as const).map((side) => {
    const at = J(side === 'L' ? 'l-eye' : 'r-eye');
    let r = 0;
    const [a, z] = body.ranges.eyes;
    const half = (z - a) / 2;
    const first = side === 'L' ? a : a + half;
    for (let i = first; i < first + half; i++) r = Math.max(r, Math.hypot(P[i * 3]! - at.x, P[i * 3 + 1]! - at.y));
    return { at: skull(at, 0).toArray() as V3, r: r * headS };
  });
  const blink = new Float32Array(body.count * 3);
  const shut = body.targets.get('x-eyeBlink')!;
  for (let i = 0; i < shut.rows.length; i++) for (let q = 0; q < 3; q++) blink[shut.rows[i]! * 3 + q] = shut.delta[i * 3 + q]! * headS;
  // The corner of the neutral body that lies on the lower lip, a little left of the middle.
  let lip = 0;
  let close = Infinity;
  for (let i = from; i < to; i++) {
    const far = Math.hypot(body.position[i * 3]! - 0.17, body.position[i * 3 + 1]! - 6.68, body.position[i * 3 + 2]! - 1.6);
    if (far < close) {
      close = far;
      lip = i;
    }
  }
  return { position, frame, headScale: headS, eyes, lip: pointOf(position, lip), blink };
}
