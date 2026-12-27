import { compile, evaluate } from './field';
import type { Shape, V3 } from './types';

export interface DrapeData {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  index: Uint32Array;
}

/**
 * Lays a flat grid over shapes from the front (looking along -Z), like a wet sticker. Painted faces,
 * emblems and tattoos sit on it. Parts of the grid that miss the shapes are left out.
 */
export function drape(
  shapes: readonly Shape[],
  o: {
    x: [number, number];
    y: [number, number];
    z: [number, number];
    nu: number;
    nv: number;
    lift: number;
  },
): DrapeData {
  const solid = shapes.filter((s) => s.op !== 'paint');
  const F = compile(solid, () => 0);
  const list = Int32Array.from({ length: F.count }, (_, i) => i);
  const at = (x: number, y: number, z: number) => evaluate(F, list, F.count, x, y, z);
  const w = o.nu + 1;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const hit: boolean[] = [];
  const e = (o.x[1] - o.x[0]) * 0.004;
  for (let j = 0; j <= o.nv; j++) {
    for (let i = 0; i <= o.nu; i++) {
      const x = o.x[0] + ((o.x[1] - o.x[0]) * i) / o.nu;
      const y = o.y[1] - ((o.y[1] - o.y[0]) * j) / o.nv;
      let z = o.z[1];
      let found = false;
      for (let k = 0; k < 60 && z > o.z[0]; k++) {
        const d = at(x, y, z);
        if (d < o.lift * 0.05) {
          found = true;
          break;
        }
        z -= Math.max(d * 0.8, o.lift * 0.04);
      }
      const nx = at(x + e, y, z) - at(x - e, y, z);
      const ny = at(x, y + e, z) - at(x, y - e, z);
      const nz = at(x, y, z + e) - at(x, y, z - e);
      const l = Math.hypot(nx, ny, nz) || 1;
      position.push(x + (nx / l) * o.lift, y + (ny / l) * o.lift, z + (nz / l) * o.lift);
      normal.push(nx / l, ny / l, nz / l);
      uv.push(i / o.nu, 1 - j / o.nv);
      hit.push(found && nz / l > 0.12);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < o.nv; j++) {
    for (let i = 0; i < o.nu; i++) {
      const a = j * w + i;
      const b = a + 1;
      const c = a + w;
      const d = c + 1;
      if (hit[a] && hit[b] && hit[c] && hit[d]) index.push(a, c, d, a, d, b);
    }
  }
  return {
    position: Float32Array.from(position),
    normal: Float32Array.from(normal),
    uv: Float32Array.from(uv),
    index: Uint32Array.from(index),
  };
}

/**
 * Finds the outside of shapes of one layer: walks from a point in a direction and returns where it
 * touches. Belts, straps and eyes use it to sit exactly on whatever is underneath.
 */
export function probe(shapes: readonly Shape[]) {
  const F = compile(
    shapes.filter((s) => s.op !== 'paint'),
    () => 0,
  );
  const list = Int32Array.from({ length: F.count }, (_, i) => i);
  return (from: V3, dir: V3, max: number): V3 | undefined => {
    const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
    const [dx, dy, dz] = [dir[0] / l, dir[1] / l, dir[2] / l];
    let t = 0;
    for (let k = 0; k < 90 && t < max; k++) {
      const x = from[0] + dx * t;
      const y = from[1] + dy * t;
      const z = from[2] + dz * t;
      const d = evaluate(F, list, F.count, x, y, z);
      if (d < 4e-4) return [x, y, z];
      t += Math.max(d * 0.8, 5e-4);
    }
    return undefined;
  };
}
