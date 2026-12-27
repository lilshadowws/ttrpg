import type { TrayDie } from '../design/collection';
import { outcomesFor, printUp, restHeight } from '../geometry/shapes';
import { qAxisAngle, qFromTo, qMul, qRotate, type Q4, type V3 } from '../geometry/vec';

/** Place, turn and size of a die that lies on the floor with its value on top and the number upright. */
export function restingPose(die: TrayDie, size: number, spot: V3, turn = 0): { position: V3; rotation: Q4; radius: number } {
  const { shape, design } = die.model;
  const [outcome] = outcomesFor(shape, die.natural);
  const radius = size * shape.scale * design.size;
  let rotation = qFromTo(shape.outcomes[outcome].up, [0, 1, 0]);
  const up = printUp(shape, outcome);
  if (up) {
    const v = qRotate(rotation, up);
    rotation = qMul(qAxisAngle([0, 1, 0], Math.atan2(v[0], v[2]) * -1 + Math.PI + turn), rotation);
  }
  return { position: [spot[0], restHeight(shape, outcome) * radius, spot[2]], rotation, radius };
}
