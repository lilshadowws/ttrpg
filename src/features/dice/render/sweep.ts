/** Shapes that run along the outline of a tray: rims, metal lines, ropes. */
import { BufferAttribute, BufferGeometry } from 'three';
import type { P2 } from '../design/trayShapes';

/** A point of the profile: outwards from the inner edge, up, and the direction it faces. */
export interface ProfilePoint {
  out: number;
  up: number;
  face: [out: number, up: number];
}

interface Corner {
  p: P2;
  /** Directions out of the tray, for the stretch before and the stretch after this corner. */
  before: P2;
  after: P2;
  /** Direction and length that keep the width even around the corner. */
  miter: P2;
  smooth: boolean;
  /** Length along the outline up to here. */
  at: number;
}

export function corners(outline: readonly P2[], closed = true): Corner[] {
  const n = outline.length;
  const normals = outline.map((a, i): P2 => {
    const b = outline[(i + 1) % n];
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(ex, ez) || 1;
    return [-ez / l, ex / l];
  });
  let at = 0;
  return outline.map((p, i) => {
    const before = !closed && i === 0 ? normals[0] : normals[(i + n - 1) % n];
    const after = !closed && i === n - 1 ? normals[n - 2] : normals[i];
    const cos = before[0] * after[0] + before[1] * after[1];
    const k = 1 / Math.max(0.25, 1 + cos);
    const corner: Corner = {
      p,
      before,
      after,
      miter: [(before[0] + after[0]) * k, (before[1] + after[1]) * k],
      smooth: cos > 0.8,
      at,
    };
    const next = outline[(i + 1) % n];
    at += Math.hypot(next[0] - p[0], next[1] - p[1]);
    return corner;
  });
}

/** Pulls a profile along the outline. `tile` is the size of one texture tile. */
export function sweep(outline: readonly P2[], profile: readonly ProfilePoint[], tile: number, closed = true): BufferGeometry {
  const list = corners(outline, closed);
  const n = list.length;
  const m = profile.length;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let across = 0;
  const side = profile.map((q, i) => {
    if (i) across += Math.hypot(q.out - profile[i - 1].out, q.up - profile[i - 1].up);
    return across / tile;
  });
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = list[i];
    const b = list[(i + 1) % n];
    const length = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]);
    if (length < 1e-6) continue;
    const start = position.length / 3;
    for (const [corner, face, end] of [
      [a, a.smooth ? unit(a.miter) : a.after, 0],
      [b, b.smooth ? unit(b.miter) : a.after, 1],
    ] as const) {
      const along = (a.at + end * length) / tile;
      profile.forEach((q, k) => {
        position.push(corner.p[0] + corner.miter[0] * q.out, q.up, corner.p[1] + corner.miter[1] * q.out);
        normal.push(face[0] * q.face[0], q.face[1], face[1] * q.face[0]);
        // Mitred corners shift the texture so that the grain is cut at an angle, as a joiner would.
        const cut = corner.smooth ? 0 : ((end ? -1 : 1) * Math.tan(Math.acos(Math.min(1, dot(corner.before, corner.after))) / 2) * -q.out) / tile;
        uv.push(along + cut, side[k]);
      });
    }
    for (let k = 0; k + 1 < m; k++) {
      const [p, q, r, s] = [start + k, start + k + 1, start + m + k, start + m + k + 1];
      index.push(p, q, r, q, s, r);
    }
  }
  return finish(position, normal, uv, index);
}

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const unit = (a: P2): P2 => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};

function finish(position: number[], normal: number[], uv: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** A rounded bar: up the inside, over the top and down the outside. `soft` makes it a cushion. */
export function rimProfile(width: number, height: number, soft: boolean, foot = 1.1): ProfilePoint[] {
  const points: ProfilePoint[] = [];
  const r = soft ? Math.min(width / 2, height * 0.8) : Math.min(width, height) * 0.2;
  const arc = (cx: number, cy: number, from: number, to: number, steps: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      points.push({ out: cx + Math.cos(t) * r, up: cy + Math.sin(t) * r, face: [Math.cos(t), Math.sin(t)] });
    }
  };
  points.push({ out: 0, up: -0.05, face: [-1, 0] }, { out: 0, up: height - r, face: [-1, 0] });
  arc(r, height - r, Math.PI, Math.PI / 2, soft ? 8 : 5);
  arc(width - r, height - r, Math.PI / 2, 0, soft ? 8 : 5);
  points.push({ out: width, up: height - r, face: [1, 0] }, { out: width, up: -foot, face: [1, 0] });
  return points;
}

/** A flat band on top of the rim. */
export const bandProfile = (from: number, to: number, up: number): ProfilePoint[] => [
  { out: from, up: up - 0.05, face: [-1, 0.2] },
  { out: from + 0.02, up, face: [-0.5, 0.86] },
  { out: to - 0.02, up, face: [0.5, 0.86] },
  { out: to, up: up - 0.05, face: [1, 0.2] },
];

/** The piece of an outline within `reach` of one of its corners. */
export function piece(outline: readonly P2[], middle: number, reach: number): P2[] {
  const n = outline.length;
  const walk = (step: 1 | -1): P2[] => {
    const out: P2[] = [];
    let left = reach;
    for (let k = 1; k < n; k++) {
      const a = outline[(((middle + step * (k - 1)) % n) + n) % n];
      const b = outline[(((middle + step * k) % n) + n) % n];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l >= left) {
        out.push([a[0] + ((b[0] - a[0]) * left) / l, a[1] + ((b[1] - a[1]) * left) / l]);
        break;
      }
      out.push(b);
      left -= l;
    }
    return out;
  };
  return [...walk(-1).reverse(), outline[middle], ...walk(1)];
}

/** Evenly spread places on a line that runs `out` from the outline. */
export function placesAlong(outline: readonly P2[], out: number, gap: number, shift = 0): { x: number; z: number; turn: number }[] {
  const list = corners(outline).map((c): P2 => [c.p[0] + c.miter[0] * out, c.p[1] + c.miter[1] * out]);
  const n = list.length;
  const lengths = list.map((a, i) => Math.hypot(list[(i + 1) % n][0] - a[0], list[(i + 1) % n][1] - a[1]));
  const total = lengths.reduce((s, l) => s + l, 0);
  const count = Math.max(3, Math.round(total / gap));
  const places: { x: number; z: number; turn: number }[] = [];
  let i = 0;
  let passed = 0;
  for (let k = 0; k < count; k++) {
    const at = (((k + shift) % count) / count) * total;
    if (at < passed) {
      i = 0;
      passed = 0;
    }
    while (i < n - 1 && passed + lengths[i] < at) passed += lengths[i++];
    const t = lengths[i] ? (at - passed) / lengths[i] : 0;
    const a = list[i];
    const b = list[(i + 1) % n];
    places.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, turn: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) });
  }
  return places;
}

/** The places where the outline really turns, or evenly spread ones on a round tray. */
export function cornerPlaces(outline: readonly P2[], out: number, atLeast = 4): { x: number; z: number; turn: number; index: number }[] {
  const list = corners(outline);
  const n = list.length;
  // A rounded corner is a run of small turns. Its middle counts.
  const bend = list.map((c) => Math.acos(Math.min(1, Math.max(-1, dot(c.before, c.after)))));
  const picked: number[] = [];
  if (bend.some((b) => b > 0.35)) list.forEach((_, i) => bend[i] > 0.35 && picked.push(i));
  else {
    for (let i = 0; i < n; i++) {
      const length = (j: number) => Math.hypot(outline[(j + 1) % n][0] - outline[j % n][0], outline[(j + 1) % n][1] - outline[j % n][1]);
      // Starts a run after a long straight stretch.
      if (length((i + n - 1) % n) < 2.5 || bend[i] < 0.02) continue;
      let j = i;
      while (length(j) < 2.5 && j < i + n) j++;
      picked.push(Math.floor((i + j) / 2) % n);
    }
  }
  if (picked.length < 3) {
    const step = n / Math.max(atLeast, 4);
    picked.length = 0;
    for (let k = 0; k < Math.max(atLeast, 4); k++) picked.push(Math.floor(step * (k + 0.5)) % n);
  }
  return picked.map((i) => {
    const c = list[i];
    const m = unit(c.miter);
    return { x: c.p[0] + c.miter[0] * out, z: c.p[1] + c.miter[1] * out, turn: Math.atan2(m[0], m[1]), index: i };
  });
}

/** A twisted rope laid along the outline. */
export function rope(outline: readonly P2[], out: number, up: number, radius: number): BufferGeometry {
  const path = placesAlong(outline, out, radius * 0.7);
  const n = path.length;
  const m = 18;
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const strands = 3;
  // A whole number of twists, so that the end meets the start.
  const twists = Math.round((n * radius * 0.7) / (radius * 5.2));
  for (let i = 0; i <= n; i++) {
    const p = path[i % n];
    const before = path[(i + n - 1) % n];
    const after = path[(i + 1) % n];
    const [dx, dz] = unit([after.x - before.x, after.z - before.z]);
    const [ox, oz] = [-dz, dx];
    const twist = (i / n) * twists * Math.PI * 2;
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * Math.PI * 2;
      const lobe = Math.abs(Math.cos(((a + twist) * strands) / 2));
      const r = radius * (0.72 + 0.28 * lobe);
      const slope = (-0.28 * strands * 0.5 * Math.sin((a + twist) * strands) * 0.5) / Math.max(0.2, lobe);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      position.push(p.x + ox * c * r, up + s * r, p.z + oz * c * r);
      const [nc, ns] = unit([c + s * slope, s - c * slope]);
      normal.push(ox * nc, ns, oz * nc);
      uv.push((i / n) * twists, k / m);
    }
  }
  const w = m + 1;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m; k++) {
      const a = i * w + k;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  return finish(position, normal, uv, index);
}
