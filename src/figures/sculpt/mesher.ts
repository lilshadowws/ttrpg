import {
  ADD,
  blendOf,
  bound,
  CUT,
  distance,
  evaluate,
  type Field,
  hullJoints,
  isHull,
  lastTubeT,
  lookAt,
  PAINT,
  smin,
  sphereOf,
} from './field';

/**
 * Meshes a smooth-blended group of shapes with surface nets, then slides every vertex onto the exact
 * surface. Space is split into blocks and then into small sub-blocks, and each of those only looks at
 * the shapes that can reach it. The cost follows the surface area, not the volume.
 */

const BLOCK = 8;
const SUB = 4;

export interface LayerMesh {
  position: number[];
  normal: number[];
  color: number[];
  surf: number[];
  skinIndex: number[];
  skinWeight: number[];
  index: number[];
  /** Baked occlusion per vertex. 1 is fully open. */
  ao?: number[];
  /** For real skin: the place on the neutral body, two muscles with their share, and how far the point moves in a blink. */
  canon?: number[];
  muscle?: number[];
  blink?: number[];
}

export const emptyMesh = (): LayerMesh => ({
  position: [],
  normal: [],
  color: [],
  surf: [],
  skinIndex: [],
  skinWeight: [],
  index: [],
});

// Scratch space that is reused between calls, so sculpting many figures doesn't churn memory.
let grid = new Float32Array(0);
let vertexOf = new Int32Array(0);

function reserve(size: number) {
  if (grid.length < size) {
    grid = new Float32Array(size);
    vertexOf = new Int32Array(size);
  }
  grid.fill(Number.NaN, 0, size);
  vertexOf.fill(-1, 0, size);
}

interface Block {
  /** Grid position of the first corner. */
  x: number;
  y: number;
  z: number;
  list: Int32Array;
}

/**
 * Keeps the shapes that can matter within `half` of a block's centre. Returns undefined when the
 * surface cannot pass through the block.
 */
function reachable(
  F: Field,
  from: Int32Array,
  cx: number,
  cy: number,
  cz: number,
  reach: number,
  slack: number,
  kmax: number,
  scratch: Int32Array,
): Int32Array | undefined {
  let n = 0;
  let touches = false;
  let buried = false;
  for (let k = 0; k < from.length; k++) {
    const i = from[k]!;
    const d = bound(F, i, cx, cy, cz);
    const near = d - reach;
    if (F.op[i] === ADD) {
      if (near < blendOf(F, i) + slack) scratch[n++] = i;
      if (near < kmax / 4 + slack) touches = true;
      if (d < -reach - slack) buried = true;
    } else if (near < blendOf(F, i) + slack) {
      scratch[n++] = i;
      if (F.op[i] === CUT) buried = false;
    }
  }
  return touches && !buried ? scratch.slice(0, n) : undefined;
}

export function meshLayer(F: Field, cell: number, weld: number): LayerMesh {
  const out = emptyMesh();
  let x0 = Infinity;
  let y0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let z1 = -Infinity;
  let kmax = 0;
  for (let i = 0; i < F.count; i++) {
    if (F.op[i] !== ADD) continue;
    const r = sphereOf(F, i, 3);
    kmax = Math.max(kmax, blendOf(F, i));
    x0 = Math.min(x0, sphereOf(F, i, 0) - r);
    y0 = Math.min(y0, sphereOf(F, i, 1) - r);
    z0 = Math.min(z0, sphereOf(F, i, 2) - r);
    x1 = Math.max(x1, sphereOf(F, i, 0) + r);
    y1 = Math.max(y1, sphereOf(F, i, 1) + r);
    z1 = Math.max(z1, sphereOf(F, i, 2) + r);
  }
  if (!(x1 > x0)) return out;
  const pad = kmax / 4 + cell * 2;
  // Snap to the grid so that the same shapes always give the same mesh. The half cell keeps x = 0 off
  // the grid planes, which gives symmetric figures a clean middle line.
  x0 = Math.floor((x0 - pad) / cell) * cell + cell * 0.5;
  y0 = Math.floor((y0 - pad) / cell) * cell;
  z0 = Math.floor((z0 - pad) / cell) * cell;
  const bxn = Math.max(1, Math.ceil((x1 + pad - x0) / cell / BLOCK));
  const byn = Math.max(1, Math.ceil((y1 + pad - y0) / cell / BLOCK));
  const bzn = Math.max(1, Math.ceil((z1 + pad - z0) / cell / BLOCK));
  const nx = bxn * BLOCK + 1;
  const ny = byn * BLOCK + 1;
  const nz = bzn * BLOCK + 1;
  const sy = nx;
  const sz = nx * ny;
  reserve(nx * ny * nz);

  const everything = Int32Array.from({ length: F.count }, (_, i) => i);
  const scratch = new Int32Array(F.count);
  const slack = cell * 1.5;
  const half = (BLOCK * cell) / 2;
  const halfSub = (SUB * cell) / 2;
  const blocks: Block[] = [];
  for (let bz = 0; bz < bzn; bz++) {
    for (let by = 0; by < byn; by++) {
      for (let bx = 0; bx < bxn; bx++) {
        const gx = bx * BLOCK;
        const gy = by * BLOCK;
        const gz = bz * BLOCK;
        const wide = reachable(
          F,
          everything,
          x0 + gx * cell + half,
          y0 + gy * cell + half,
          z0 + gz * cell + half,
          half * Math.sqrt(3),
          slack,
          kmax,
          scratch,
        );
        if (!wide) continue;
        for (let c = 0; c < 8; c++) {
          const x = gx + (c & 1) * SUB;
          const y = gy + ((c >> 1) & 1) * SUB;
          const z = gz + ((c >> 2) & 1) * SUB;
          const list = reachable(
            F,
            wide,
            x0 + x * cell + halfSub,
            y0 + y * cell + halfSub,
            z0 + z * cell + halfSub,
            halfSub * Math.sqrt(3),
            slack,
            kmax,
            scratch,
          );
          if (list) blocks.push({ x, y, z, list });
        }
      }
    }
  }

  // Sample the field on the corners of every active sub-block.
  for (const b of blocks) {
    const n = b.list.length;
    for (let k = 0; k <= SUB; k++) {
      const z = z0 + (b.z + k) * cell;
      for (let j = 0; j <= SUB; j++) {
        const y = y0 + (b.y + j) * cell;
        let at = (b.z + k) * sz + (b.y + j) * sy + b.x;
        for (let i = 0; i <= SUB; i++, at++) {
          const v = grid[at]!;
          if (v === v) continue; // already sampled by a neighbour
          grid[at] = evaluate(F, b.list, n, x0 + (b.x + i) * cell, y, z);
        }
      }
    }
  }

  // One vertex for every cell that the surface passes through.
  const near = new Int32Array(F.count);
  const eps = cell * 0.4;
  const push = cell * 0.75;
  const blobs: Blob[] = [];
  for (const b of blocks) {
    const list = b.list;
    const n = list.length;
    for (let k = 0; k < SUB; k++) {
      for (let j = 0; j < SUB; j++) {
        for (let i = 0; i < SUB; i++) {
          const gx = b.x + i;
          const gy = b.y + j;
          const gz = b.z + k;
          const at = gz * sz + gy * sy + gx;
          const v0 = grid[at]!;
          const v1 = grid[at + 1]!;
          const v2 = grid[at + sy]!;
          const v3 = grid[at + sy + 1]!;
          const v4 = grid[at + sz]!;
          const v5 = grid[at + sz + 1]!;
          const v6 = grid[at + sz + sy]!;
          const v7 = grid[at + sz + sy + 1]!;
          const negative =
            (v0 < 0 ? 1 : 0) +
            (v1 < 0 ? 1 : 0) +
            (v2 < 0 ? 1 : 0) +
            (v3 < 0 ? 1 : 0) +
            (v4 < 0 ? 1 : 0) +
            (v5 < 0 ? 1 : 0) +
            (v6 < 0 ? 1 : 0) +
            (v7 < 0 ? 1 : 0);
          if (negative === 0 || negative === 8) continue;
          let u = 0;
          let v = 0;
          let w = 0;
          let m = 0;
          const alongX = (a: number, c: number, y: number, z: number) => {
            if (a < 0 === c < 0) return;
            u += a / (a - c);
            v += y;
            w += z;
            m++;
          };
          const alongY = (a: number, c: number, x: number, z: number) => {
            if (a < 0 === c < 0) return;
            u += x;
            v += a / (a - c);
            w += z;
            m++;
          };
          const alongZ = (a: number, c: number, x: number, y: number) => {
            if (a < 0 === c < 0) return;
            u += x;
            v += y;
            w += a / (a - c);
            m++;
          };
          alongX(v0, v1, 0, 0);
          alongX(v2, v3, 1, 0);
          alongX(v4, v5, 0, 1);
          alongX(v6, v7, 1, 1);
          alongY(v0, v2, 0, 0);
          alongY(v1, v3, 1, 0);
          alongY(v4, v6, 0, 1);
          alongY(v5, v7, 1, 1);
          alongZ(v0, v4, 0, 0);
          alongZ(v1, v5, 1, 0);
          alongZ(v2, v6, 0, 1);
          alongZ(v3, v7, 1, 1);
          u /= m;
          v /= m;
          w /= m;
          const px = x0 + (gx + u) * cell;
          const py = y0 + (gy + v) * cell;
          const pz = z0 + (gz + w) * cell;

          // First step: the slope comes free from the corners.
          const u1 = 1 - u;
          const w1 = 1 - w;
          const vv = 1 - v;
          let dx = ((v1 - v0) * vv + (v3 - v2) * v) * w1 + ((v5 - v4) * vv + (v7 - v6) * v) * w;
          let dy = ((v2 - v0) * u1 + (v3 - v1) * u) * w1 + ((v6 - v4) * u1 + (v7 - v5) * u) * w;
          let dz = ((v4 - v0) * u1 + (v5 - v1) * u) * vv + ((v6 - v2) * u1 + (v7 - v3) * u) * v;
          let g = Math.sqrt(dx * dx + dy * dy + dz * dz);
          let few = 0;
          let acc = 1e3;
          for (let q = 0; q < n; q++) {
            const s = list[q]!;
            const d = distance(F, s, px, py, pz);
            const blend = blendOf(F, s);
            if (d < blend + slack * 1.4) near[few++] = s;
            if (F.op[s] === ADD) acc = smin(acc, d, blend);
            else if (F.op[s] === CUT) acc = -smin(-acc, d, blend);
          }
          let x = px;
          let y = py;
          let z = pz;
          if (g > 1e-9) {
            const step = Math.max(-push, Math.min(push, acc / Math.max(g / cell, 0.3)));
            x -= (dx / g) * step;
            y -= (dy / g) * step;
            z -= (dz / g) * step;
          }
          // Second step: four taps give the exact normal and what is left of the distance.
          const a = evaluate(F, near, few, x + eps, y - eps, z - eps);
          const c = evaluate(F, near, few, x - eps, y - eps, z + eps);
          const d = evaluate(F, near, few, x - eps, y + eps, z - eps);
          const e = evaluate(F, near, few, x + eps, y + eps, z + eps);
          dx = a - c - d + e;
          dy = -a - c + d + e;
          dz = -a + c - d + e;
          g = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (g > 1e-9) {
            dx /= g;
            dy /= g;
            dz /= g;
            const slope = Math.max(g / (4 * eps), 0.3);
            const step = Math.max(-push, Math.min(push, (a + c + d + e) / 4 / slope));
            x -= dx * step;
            y -= dy * step;
            z -= dz * step;
          } else dy = 1;
          vertexOf[at] = out.position.length / 3;
          out.position.push(
            Math.max(px - cell, Math.min(px + cell, x)),
            Math.max(py - cell, Math.min(py + cell, y)),
            Math.max(pz - cell, Math.min(pz + cell, z)),
          );
          out.normal.push(dx, dy, dz);
          shade(F, near, few, x, y, z, weld, blobs, out);
        }
      }
    }
  }

  // Two triangles for every grid edge that crosses the surface, split along the shorter diagonal.
  const p = out.position;
  const index = out.index;
  const gap = (i: number, j: number) => {
    const ux = p[i * 3]! - p[j * 3]!;
    const uy = p[i * 3 + 1]! - p[j * 3 + 1]!;
    const uz = p[i * 3 + 2]! - p[j * 3 + 2]!;
    return ux * ux + uy * uy + uz * uz;
  };
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (gap(a, c) <= gap(b, d)) {
      if (flip) index.push(a, c, b, a, d, c);
      else index.push(a, b, c, a, c, d);
    } else if (flip) index.push(b, a, d, b, d, c);
    else index.push(b, d, a, b, c, d);
  };
  for (const b of blocks) {
    for (let k = 0; k < SUB; k++) {
      for (let j = 0; j < SUB; j++) {
        for (let i = 0; i < SUB; i++) {
          const gx = b.x + i;
          const gy = b.y + j;
          const gz = b.z + k;
          const at = gz * sz + gy * sy + gx;
          const inner = grid[at]! < 0;
          const v = vertexOf[at]!;
          if (gy > 0 && gz > 0 && inner !== grid[at + 1]! < 0) {
            quad(vertexOf[at - sy - sz]!, vertexOf[at - sz]!, v, vertexOf[at - sy]!, !inner);
          }
          if (gx > 0 && gz > 0 && inner !== grid[at + sy]! < 0) {
            quad(vertexOf[at - 1 - sz]!, vertexOf[at - 1]!, v, vertexOf[at - sz]!, !inner);
          }
          if (gx > 0 && gy > 0 && inner !== grid[at + sz]! < 0) {
            quad(vertexOf[at - 1 - sy]!, vertexOf[at - sy]!, v, vertexOf[at - 1]!, !inner);
          }
        }
      }
    }
  }
  return out;
}

interface Blob {
  bone: number;
  w: number;
}

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Colour, surface and bone weights at one point of the surface. */
function shade(
  F: Field,
  list: Int32Array,
  n: number,
  x: number,
  y: number,
  z: number,
  weld: number,
  blobs: Blob[],
  out: LayerMesh,
) {
  let acc = 1e3;
  let closest = 1e3;
  let red = 0;
  let green = 0;
  let blue = 0;
  let rough = 0;
  let metal = 0;
  let glow = 0;
  let tex = 0;
  let texW = -1;
  for (let k = 0; k < n; k++) {
    const i = list[k]!;
    const op = F.op[i];
    const blend = blendOf(F, i);
    const d = distance(F, i, x, y, z);
    let w: number;
    if (op === PAINT) {
      const t = Math.min(1, Math.max(0, 0.5 - d / Math.max(blend, 1e-4)));
      w = t * t * (3 - 2 * t);
    } else {
      const soft = Math.max(blend * 0.6, 1e-4);
      if (op === ADD) {
        w = acc > 100 ? 1 : Math.min(1, Math.max(0, 0.5 + (0.5 * (acc - d)) / soft));
        acc = smin(acc, d, blend);
        closest = Math.min(closest, d);
      } else {
        w = Math.min(1, Math.max(0, 0.5 + (0.5 * (-d - acc)) / soft));
        acc = -smin(-acc, d, blend);
      }
    }
    if (w <= 0) continue;
    red += (lookAt(F, i, 0) - red) * w;
    green += (lookAt(F, i, 1) - green) * w;
    blue += (lookAt(F, i, 2) - blue) * w;
    rough += (lookAt(F, i, 3) - rough) * w;
    metal += (lookAt(F, i, 4) - metal) * w;
    glow += (lookAt(F, i, 5) - glow) * w;
    if (w >= 0.5 || texW < 0) {
      tex = F.tex[i]!;
      texW = w;
    }
  }
  out.color.push(red, green, blue);
  out.surf.push(byte(rough), byte(metal), byte(glow), tex);

  // Bone weights: every shape pulls in proportion to how close its surface is.
  blobs.length = 0;
  const pull = (bone: number, w: number) => {
    if (w <= 0) return;
    for (const b of blobs) {
      if (b.bone === bone) {
        b.w += w;
        return;
      }
    }
    blobs.push({ bone, w });
  };
  for (let k = 0; k < n; k++) {
    const i = list[k]!;
    if (F.op[i] !== ADD) continue;
    const d = distance(F, i, x, y, z);
    const t = 1 - (d - closest) / (weld + blendOf(F, i) * 0.5);
    if (t <= 0) continue;
    const joints = F.boneOf[i];
    if (isHull(F, i)) hullJoints(F, i, x, y, z, (bone, w) => pull(bone, w * t * t));
    else if (joints) {
      const c = lastTubeT(F);
      const lo = Math.max(0, Math.min(joints.length - 1, Math.floor(c)));
      const hi = Math.min(joints.length - 1, lo + 1);
      pull(joints[lo]!, t * t * (1 - (c - lo)));
      pull(joints[hi]!, t * t * (c - lo));
    } else pull(F.bone[i]!, t * t);
  }
  blobs.sort((a, b) => b.w - a.w);
  let sum = 0;
  for (let i = 0; i < 4 && i < blobs.length; i++) sum += blobs[i]!.w;
  for (let i = 0; i < 4; i++) {
    const b = blobs[i];
    out.skinIndex.push(b ? b.bone : 0);
    out.skinWeight.push(b && sum > 0 ? b.w / sum : i === 0 && sum <= 0 ? 1 : 0);
  }
}

/** Collects the shapes of a layer whose reach comes within `r` of a point. */
function gather(F: Field, x: number, y: number, z: number, r: number, into: Int32Array): number {
  let n = 0;
  for (let i = 0; i < F.count; i++) {
    if (F.op[i] === PAINT) continue;
    const dx = x - sphereOf(F, i, 0);
    const dy = y - sphereOf(F, i, 1);
    const dz = z - sphereOf(F, i, 2);
    const far = sphereOf(F, i, 3) + blendOf(F, i) + r;
    if (dx * dx + dy * dy + dz * dz <= far * far) into[n++] = i;
  }
  return n;
}

/** Marks the vertices that lie deeper than `depth` inside another layer. */
export function buriedIn(part: LayerMesh, others: readonly Field[], depth: number): Uint8Array {
  const count = part.position.length / 3;
  const hidden = new Uint8Array(count);
  const list = new Int32Array(Math.max(1, ...others.map((F) => F.count)));
  for (let i = 0; i < count; i++) {
    const x = part.position[i * 3]!;
    const y = part.position[i * 3 + 1]!;
    const z = part.position[i * 3 + 2]!;
    for (const F of others) {
      const n = gather(F, x, y, z, 0, list);
      if (n > 0 && evaluate(F, list, n, x, y, z) < -depth) {
        hidden[i] = 1;
        break;
      }
    }
  }
  return hidden;
}

/** Bakes soft contact shadows into the vertices by feeling along the normal for nearby shapes. */
export function bakeOcclusion(part: LayerMesh, layers: readonly Field[], reach: number) {
  const count = part.position.length / 3;
  const ao = new Array<number>(count);
  const list = new Int32Array(Math.max(1, ...layers.map((F) => F.count)));
  const free = [0, 0, 0];
  const steps = [0.18, 0.45, 1];
  const weight = [0.4, 0.33, 0.27];
  for (let i = 0; i < count; i++) {
    const x = part.position[i * 3]!;
    const y = part.position[i * 3 + 1]!;
    const z = part.position[i * 3 + 2]!;
    const nx = part.normal[i * 3]!;
    const ny = part.normal[i * 3 + 1]!;
    const nz = part.normal[i * 3 + 2]!;
    for (let k = 0; k < 3; k++) free[k] = reach * steps[k]!;
    for (const F of layers) {
      const n = gather(F, x, y, z, reach * 2, list);
      if (n === 0) continue;
      for (let k = 0; k < 3; k++) {
        const h = reach * steps[k]!;
        const d = evaluate(F, list, n, x + nx * h, y + ny * h, z + nz * h);
        if (d < free[k]!) free[k] = d;
      }
    }
    let dark = 0;
    for (let k = 0; k < 3; k++) {
      const h = reach * steps[k]!;
      dark += Math.min(1, Math.max(0, (h - free[k]!) / h)) * weight[k]!;
    }
    ao[i] = Math.max(0, 1 - dark * 1.15);
  }
  part.ao = ao;
}

/** Evens out which joints the corners of a garment follow, so that no single corner is pulled out of its place. */
export function smoothJoints(part: LayerMesh, rounds: number) {
  const count = part.position.length / 3;
  const { index } = part;
  const start = new Int32Array(count + 1);
  for (const i of index) start[i + 1]! += 2;
  for (let i = 0; i < count; i++) start[i + 1]! += start[i]!;
  const next = new Int32Array(index.length * 2);
  const fill = start.slice();
  for (let t = 0; t < index.length; t += 3)
    for (let k = 0; k < 3; k++) {
      const a = index[t + k]!;
      next[fill[a]!++] = index[t + ((k + 1) % 3)]!;
      next[fill[a]!++] = index[t + ((k + 2) % 3)]!;
    }
  const sum = new Map<number, number>();
  for (let r = 0; r < rounds; r++) {
    const joint = part.skinIndex.slice();
    const share = part.skinWeight.slice();
    for (let i = 0; i < count; i++) {
      const from = start[i]!;
      const to = start[i + 1]!;
      if (from === to) continue;
      sum.clear();
      const take = (v: number, w: number) => {
        for (let k = 0; k < 4; k++) {
          const s = share[v * 4 + k]! * w;
          if (s > 0) sum.set(joint[v * 4 + k]!, (sum.get(joint[v * 4 + k]!) ?? 0) + s);
        }
      };
      take(i, 0.35);
      for (let k = from; k < to; k++) take(next[k]!, 0.65 / (to - from));
      const best = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const all = best.reduce((s, b) => s + b[1], 0) || 1;
      for (let k = 0; k < 4; k++) {
        part.skinIndex[i * 4 + k] = best[k]?.[0] ?? 0;
        part.skinWeight[i * 4 + k] = (best[k]?.[1] ?? 0) / all;
      }
    }
  }
}

/** Tucks a mesh in under the shapes it should lie beneath: points that stick out by less than `reach` go just below. */
export function tuckUnder(part: LayerMesh, others: readonly Field[], reach: number, below: number) {
  const list = new Int32Array(Math.max(1, ...others.map((F) => F.count)));
  const e = reach * 0.2;
  for (let i = 0; i < part.position.length; i += 3) {
    for (const F of others) {
      const x = part.position[i]!;
      const y = part.position[i + 1]!;
      const z = part.position[i + 2]!;
      const n = gather(F, x, y, z, reach * 2, list);
      if (n === 0) continue;
      const d = evaluate(F, list, n, x, y, z);
      if (d > reach || d < -below) continue;
      const gx = evaluate(F, list, n, x + e, y, z) - d;
      const gy = evaluate(F, list, n, x, y + e, z) - d;
      const gz = evaluate(F, list, n, x, y, z + e) - d;
      const l = Math.hypot(gx, gy, gz);
      if (l < 1e-9) continue;
      // Right at the edge of the reach nothing moves, so the skin runs smoothly under the hem.
      const t = d <= 0 ? 1 : 1 - (d / reach) ** 2;
      const move = (-(d + below) / l) * t;
      part.position[i] = x + gx * move;
      part.position[i + 1] = y + gy * move;
      part.position[i + 2] = z + gz * move;
    }
  }
}

/** Mixes painted shapes, such as stripes and runes, into the colours of a finished mesh. */
export function paintOnto(part: LayerMesh, F: Field, skip: (surf: number) => boolean) {
  const list = new Int32Array(Math.max(1, F.count));
  for (let i = 0; i < part.position.length / 3; i++) {
    if (skip(part.surf[i * 4 + 3]!)) continue;
    const x = part.position[i * 3]!;
    const y = part.position[i * 3 + 1]!;
    const z = part.position[i * 3 + 2]!;
    const n = gather(F, x, y, z, 0.03, list);
    for (let k = 0; k < n; k++) {
      const s = list[k]!;
      if (F.op[s] !== PAINT) continue;
      const t = Math.min(1, Math.max(0, 0.5 - distance(F, s, x, y, z) / Math.max(blendOf(F, s), 1e-4)));
      const w = t * t * (3 - 2 * t);
      if (w <= 0) continue;
      for (let c = 0; c < 3; c++) part.color[i * 3 + c]! += (lookAt(F, s, c) - part.color[i * 3 + c]!) * w;
      part.surf[i * 4] = Math.round(part.surf[i * 4]! + (lookAt(F, s, 3) * 255 - part.surf[i * 4]!) * w);
      part.surf[i * 4 + 2] = Math.round(part.surf[i * 4 + 2]! + (lookAt(F, s, 5) * 255 - part.surf[i * 4 + 2]!) * w);
    }
  }
}
