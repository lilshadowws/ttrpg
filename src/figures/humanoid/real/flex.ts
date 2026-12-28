import { type Object3D, Quaternion, Vector3 } from 'three';
import { MUSCLES } from './muscles';

/**
 * Muscles at work. Every frame the angles of the joints say how short each muscle is. A short muscle gets thick, a
 * stretched one thin, because it keeps its volume. The mass hangs on springs, so it trails behind a quick movement and
 * comes to rest a moment later. The skin shader lifts and moves the surface with it (`uMuscle`, `uShake`).
 */
const HOST: Record<string, string> = {
  deltoid: 'upper', pectoral: 'chest', biceps: 'upper', triceps: 'upper', forearm: 'fore', latissimus: 'chest', abdominal: 'spine', gluteus: 'thigh',
  quadriceps: 'thigh', hamstring: 'thigh', calf: 'shin', trapezius: 'chest',
};
const SIDED = new Set(['upper', 'fore', 'thigh', 'shin']);
/** How freely the mass of a muscle swings. */
const LOOSE: Record<string, number> = { gluteus: 1, pectoral: 0.9, quadriceps: 0.8, hamstring: 0.8, calf: 0.8, triceps: 0.7, biceps: 0.5, abdominal: 0.5, latissimus: 0.4 };

const sat = (v: number) => Math.max(0, Math.min(1, v));
const IDLE = new Quaternion();

export interface Flex {
  /** Call after the bones have moved. Without time everything jumps to where it comes to rest. */
  update(delta: number): void;
}

export function makeFlex(
  bones: Record<string, Object3D>,
  rest: readonly { name: string; at: readonly [number, number, number] }[],
  armDir: readonly [number, number, number],
  unit: number,
  strength: number,
  softness: number,
  rise: Float32Array,
  shake: Float32Array,
): Flex {
  const count = MUSCLES.length;
  const where = new Map(rest.map((b) => [b.name, b.at]));
  const turn = (name: string) => bones[name]?.quaternion ?? IDLE;
  const angle = (name: string) => 2 * Math.acos(Math.min(1, Math.abs(turn(name).w)));
  const now = new Float32Array(count * 2);
  const places = Array.from({ length: count * 2 }, (_, i) => {
    const { name, a, b } = MUSCLES[i % count]!;
    const left = i < count;
    const host = HOST[name]!;
    const bone = SIDED.has(host) ? `${host}.${left ? 'L' : 'R'}` : host;
    const joint = where.get(bone) ?? [0, 0, 0];
    // The middle of the muscle, roughly: a decimetre of the neutral body is close enough for a pendulum.
    const middle = new Vector3(((a[0] + b[0]) / 2) * (left ? 1 : -1) * unit, 0, ((a[2] + b[2]) / 2) * unit);
    middle.x -= joint[0];
    middle.y = SIDED.has(host) ? -1.1 * unit : 0.4 * unit;
    return { bone: bones[bone], middle, before: new Vector3(), pace: new Vector3(), at: new Vector3(), speed: new Vector3(), loose: LOOSE[name] ?? 0.3 };
  });
  const dir = new Vector3();
  const v = new Vector3();
  const w = new Vector3();
  const q = new Quaternion();
  let started = false;

  /** How short every muscle is: 0 at rest, 1 fully, below 0 stretched. */
  const target = (i: number): number => {
    const side = i < count ? 'L' : 'R';
    const out = i < count ? 1 : -1;
    const elbow = angle(`fore.${side}`);
    const knee = angle(`shin.${side}`);
    dir.set(armDir[0] * out, armDir[1], armDir[2]).applyQuaternion(turn(`upper.${side}`));
    const raised = sat((dir.y - armDir[1]) / 1.4);
    const leg = v.set(0, -1, 0).applyQuaternion(turn(`thigh.${side}`));
    const bow = w.set(0, 1, 0).applyQuaternion(turn('spine')).z;
    switch (MUSCLES[i % count]!.name) {
      case 'deltoid':
        return raised * 0.9 + 0.35 * sat(dir.z);
      case 'pectoral':
        return sat(dir.z * 0.8 - dir.x * out * 0.5 + 0.2) - 0.5 * raised;
      case 'biceps':
        return elbow / 1.9 - 0.18;
      case 'triceps':
        return 0.55 * raised * sat(1 - elbow) - 0.25 * sat(elbow / 2);
      case 'forearm':
        return 0.25 + 0.4 * sat(elbow / 2) + 0.5 * sat(angle(`hand.${side}`));
      case 'latissimus':
        return 0.3 * sat(-dir.z) - 0.5 * raised;
      case 'abdominal':
        return bow * 1.8;
      case 'gluteus':
        return sat(-leg.z * 2.2) - 0.45 * sat(leg.z);
      case 'quadriceps':
        return 0.75 * sat(leg.z * 1.4) + 0.3 * sat(knee) - 0.3 * sat(knee - 1.2);
      case 'hamstring':
        return knee / 1.7 - 0.3 * sat(leg.z);
      case 'calf':
        return sat(angle(`foot.${side}`) * 1.4) + 0.2 * sat(knee);
      default:
        return raised * raised;
    }
  };

  return {
    update(delta) {
      const jump = !started || delta <= 0 || delta > 0.25;
      started = true;
      const amount = unit * (0.45 + 0.85 * strength);
      for (let i = 0; i < count * 2; i++) {
        const goal = Math.max(-0.5, Math.min(1.15, target(i)));
        // Muscles tense faster than they let go.
        const rate = goal > now[i]! ? 16 : 7;
        now[i] = jump ? goal : now[i]! + (goal - now[i]!) * (1 - Math.exp(-rate * delta));
        rise[i] = now[i]! * MUSCLES[i % count]!.rise * amount;

        const m = places[i]!;
        if (!m.bone) continue;
        m.bone.updateWorldMatrix(true, false);
        v.copy(m.middle).applyMatrix4(m.bone.matrixWorld);
        if (jump) {
          m.before.copy(v);
          m.pace.set(0, 0, 0);
          m.at.set(0, 0, 0);
          m.speed.set(0, 0, 0);
        } else {
          const size = m.bone.matrixWorld.getMaxScaleOnAxis() || 1;
          w.copy(v).sub(m.before).divideScalar(delta * size);
          m.before.copy(v);
          // What the bone does to the mass, seen from the bone in its rest pose.
          dir.copy(w).sub(m.pace).divideScalar(delta);
          m.pace.copy(w);
          dir.applyQuaternion(m.bone.getWorldQuaternion(q).invert()).clampLength(0, 260 * unit);
          // A tense muscle is stiff.
          const tense = sat(now[i]!);
          const stiff = 620 + 900 * tense;
          const steps = Math.ceil(delta / 0.008);
          const h = delta / steps;
          for (let k = 0; k < steps; k++) {
            m.speed.addScaledVector(m.at, -stiff * h).addScaledVector(dir, -h).multiplyScalar(Math.exp(-(9 + 12 * tense) * h));
            m.at.addScaledVector(m.speed, h);
          }
          m.at.clampLength(0, 0.16 * unit);
        }
        const soft = m.loose * softness;
        shake[i * 3] = m.at.x * soft;
        shake[i * 3 + 1] = m.at.y * soft;
        shake[i * 3 + 2] = m.at.z * soft;
      }
    },
  };
}
