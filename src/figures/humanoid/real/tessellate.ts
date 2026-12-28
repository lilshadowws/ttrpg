/**
 * Adaptive tessellation. WebGL has no tessellation stage, so triangles are split here, before the mesh goes to the
 * graphics card: long edges and edges across a bend get a new corner, flat areas stay coarse. Neighbours always agree
 * on their shared edge, so there are no cracks. New corners are lifted onto the curved surface that the normals
 * describe (Phong tessellation), so the outline gets rounder and not only denser.
 */
export interface TriangleMesh {
  position: number[];
  normal: number[];
  index: number[];
  /** Further numbers per corner, with their width. They are simply averaged. */
  more: { width: number; data: number[] }[];
}

/** One round. `wants` says whether the edge between two corners is too long. Returns how many edges were split. */
export function refine(mesh: TriangleMesh, wants: (a: number, b: number, length: number, bend: number) => boolean, lift = 0.75): number {
  const { position: P, normal: N, index } = mesh;
  const size = P.length / 3;
  const middle = new Map<number, number>();
  const seen = new Set<number>();
  const split = (a: number, b: number): number => {
    const key = a < b ? a * size + b : b * size + a;
    const made = middle.get(key);
    if (made !== undefined) return made;
    if (seen.has(key)) return -1;
    seen.add(key);
    const [ax, ay, az, bx, by, bz] = [P[a * 3]!, P[a * 3 + 1]!, P[a * 3 + 2]!, P[b * 3]!, P[b * 3 + 1]!, P[b * 3 + 2]!];
    const [nx, ny, nz, mx, my, mz] = [N[a * 3]!, N[a * 3 + 1]!, N[a * 3 + 2]!, N[b * 3]!, N[b * 3 + 1]!, N[b * 3 + 2]!];
    if (!wants(a, b, Math.hypot(ax - bx, ay - by, az - bz), 1 - (nx * mx + ny * my + nz * mz))) return -1;
    const x = (ax + bx) / 2;
    const y = (ay + by) / 2;
    const z = (az + bz) / 2;
    const da = (x - ax) * nx + (y - ay) * ny + (z - az) * nz;
    const db = (x - bx) * mx + (y - by) * my + (z - bz) * mz;
    const id = P.length / 3;
    P.push(x - ((da * nx + db * mx) / 2) * lift, y - ((da * ny + db * my) / 2) * lift, z - ((da * nz + db * mz) / 2) * lift);
    const l = Math.hypot(nx + mx, ny + my, nz + mz) || 1;
    N.push((nx + mx) / l, (ny + my) / l, (nz + mz) / l);
    for (const { width, data } of mesh.more) for (let k = 0; k < width; k++) data.push((data[a * width + k]! + data[b * width + k]!) / 2);
    middle.set(key, id);
    return id;
  };
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    let a = index[i]!;
    let b = index[i + 1]!;
    let c = index[i + 2]!;
    let ab = split(a, b);
    let bc = split(b, c);
    let ca = split(c, a);
    const n = +(ab >= 0) + +(bc >= 0) + +(ca >= 0);
    if (n === 0) out.push(a, b, c);
    else if (n === 3) out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    else {
      // Turn the triangle until the first edge is split, and with two split edges the first two.
      while (n === 1 ? ab < 0 : ca >= 0) {
        [a, b, c] = [b, c, a];
        [ab, bc, ca] = [bc, ca, ab];
      }
      if (n === 1) out.push(a, ab, c, ab, b, c);
      else out.push(ab, b, bc, a, ab, bc, a, bc, c);
    }
  }
  mesh.index = out;
  return middle.size;
}

export function smoothNormals(position: ArrayLike<number>, index: ArrayLike<number>, count = position.length / 3): number[] {
  const n = new Float64Array(count * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
    const [ux, uy, uz] = [position[b]! - position[a]!, position[b + 1]! - position[a + 1]!, position[b + 2]! - position[a + 2]!];
    const [vx, vy, vz] = [position[c]! - position[a]!, position[c + 1]! - position[a + 1]!, position[c + 2]! - position[a + 2]!];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (const q of [a, b, c]) {
      n[q]! += x;
      n[q + 1]! += y;
      n[q + 2]! += z;
    }
  }
  const out: number[] = new Array<number>(count * 3);
  for (let i = 0; i < count; i++) {
    const l = Math.hypot(n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!);
    out[i * 3] = l ? n[i * 3]! / l : 0;
    out[i * 3 + 1] = l ? n[i * 3 + 1]! / l : 1;
    out[i * 3 + 2] = l ? n[i * 3 + 2]! / l : 0;
  }
  return out;
}
