import type { Frame } from '../frame';
import { feminine, linenOf } from './shape';
import type { Look } from '../../sculpt';
import { lookOf } from '../../sculpt/field';
import type { LayerMesh } from '../../sculpt/mesher';
import type { HumanoidLook } from '../types';
import type { BodyData } from './data';
import type { FittedBody } from './fit';
import { musclesAt } from './muscles';
import { refine, smoothNormals, type TriangleMesh } from './tessellate';

export interface SkinWear {
  /** The people's own skin, scales or fur. */
  skin: Look;
  gloves?: Look;
  glovePuff: number;
  /** Animal heads, hooves and paws are sculpted, so the real ones are left out. */
  head: boolean;
  hands: boolean;
  legs: boolean;
  /** Nothing is worn there, so the figure keeps its underwear on. */
  bareTorso: boolean;
  bareHips: boolean;
}

/** 0 on bare skin, 1 where a figure without clothes still wears something. The shader has the same lines. */
export function underwear(x: number, y: number, z: number, wear: { bareTorso: boolean; bareHips: boolean }, fem: number): number {
  const ax = Math.abs(x);
  const soft = (d: number) => Math.max(0, Math.min(1, d / 0.12 + 0.5));
  let d = -1;
  if (wear.bareHips) d = Math.max(d, Math.min(2.6 - ax, 1.15 - 0.1 * Math.cos(x * 2) - y, y + 0.95 + ax * 0.1));
  if (wear.bareTorso && fem > 0.3)
    d = Math.max(d, Math.min(1.75 - ax, y - 3.35, 4.75 - (z < 0 ? 0.35 : 0) + ax * 0.12 - y), Math.min(0.17 - Math.abs(ax - 0.98), y - 4.5, 6 - y));
  return soft(d);
}

const TEETH: Look = { color: '#efe6d2', rough: 0.22 };
const TONGUE: Look = { color: '#a8474c', rough: 0.3 };
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Where fine triangles pay off: eyes, lips, nose and ears first, then the rest of the face and the hands. */
function closeness(x: number, y: number, z: number): number {
  const ax = Math.abs(x);
  if (y > 6.2) {
    const eye = Math.hypot(ax - 0.31, (y - 7.28) * 1.4, z - 1.25);
    const lips = Math.hypot(ax * 0.7, (y - 6.72) * 1.6, z - 1.45);
    const nose = Math.hypot(ax, (y - 7.02) * 0.9, z - 1.6);
    const ear = Math.hypot((ax - 0.75) * 1.5, (y - 7.15) * 0.8, z - 0.2);
    const near = Math.min(eye, lips, nose, ear);
    return near < 0.36 ? 1 : 0.62;
  }
  if (ax > 3.9) return 0.62;
  return y > 5.2 ? 0.45 : 0.3;
}

export function skinMesh(body: BodyData, fit: FittedBody, look: HumanoidLook, wear: SkinWear, f: Frame, fine: boolean, blink: Float32Array | undefined, boneIndex: (name: string) => number): LayerMesh {
  const { position: P } = fit;
  const C = body.position;
  const out: LayerMesh = { position: [], normal: [], color: [], surf: [], skinIndex: [], skinWeight: [], index: [], canon: [], muscle: [], blink: [] };
  const parent = body.bones.map((n) => {
    const side = n.endsWith('.L') ? '.L' : n.endsWith('.R') ? '.R' : '';
    if (n.startsWith('finger')) return 'hand' + side;
    if (n.startsWith('toes')) return 'foot' + side;
    if (n.startsWith('collar')) return 'chest';
    if (n.startsWith('eye') || n === 'jaw') return 'head';
    return n;
  });
  const isHead = parent.map((n) => n === 'head');
  const isHand = parent.map((n) => n.startsWith('hand'));
  const isLeg = parent.map((n) => /^(thigh|shin|foot)/.test(n));
  const numbers = parent.map(boneIndex);
  const share = (i: number, test: boolean[]) => {
    let s = 0;
    for (let k = 0; k < 4; k++) if (test[body.skinIndex[i * 4 + k]!]) s += body.skinWeight[i * 4 + k]!;
    return s;
  };
  const fem = feminine(look);
  const bone = [0, 0, 0, 0];

  for (const part of ['body', 'teeth', 'tongue'] as const) {
    if (part !== 'body' && (!wear.head || !fine)) continue;
    const quads = body.quads[part]!;
    const [from, to] = body.ranges[part];
    const n = to - from;
    const drop = new Uint8Array(n);
    if (part === 'body') {
      for (let i = 0; i < n; i++) {
        if (!wear.head && share(i, isHead) > 0.5) drop[i] = 1;
        if (!wear.hands && share(i, isHand) > 0.6) drop[i] = 1;
        if (!wear.legs && share(i, isLeg) > 0.55) drop[i] = 1;
      }
    }
    const index: number[] = [];
    for (let q = 0; q < quads.length; q += 4) {
      const [a, b, c, d] = [quads[q]! - from, quads[q + 1]! - from, quads[q + 2]! - from, quads[q + 3]! - from];
      if (drop[a] || drop[b] || drop[c] || drop[d]) continue;
      index.push(a, b, c);
      if (c !== d) index.push(a, c, d);
    }
    const position = Array.from(P.subarray(from * 3, to * 3));
    const normal = smoothNormals(position, index);
    const canon = Array.from(C.subarray(from * 3, to * 3));
    // One number per joint while splitting, so that averages stay right.
    const joints = [...new Set(numbers)];
    const slot = new Map(joints.map((j, i) => [j, i]));
    const weights = new Array<number>(n * joints.length).fill(0);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) weights[i * joints.length + slot.get(numbers[body.skinIndex[(from + i) * 4 + k]!]!)!]! += body.skinWeight[(from + i) * 4 + k]!;
    const lids = new Array<number>(n * 3).fill(0);
    if (blink) for (let i = 0; i < n * 3; i++) lids[i] = blink[from * 3 + i]!;
    const mesh: TriangleMesh = { position, normal, index, more: [{ width: 3, data: canon }, { width: joints.length, data: weights }, { width: 3, data: lids }] };
    if (fine && part === 'body') {
      const unit = 0.0105 * f.T;
      for (let round = 0; round < 2; round++) {
        const split = refine(mesh, (a, b, length, bend) => {
          const near = closeness((canon[a * 3]! + canon[b * 3]!) / 2, (canon[a * 3 + 1]! + canon[b * 3 + 1]!) / 2, (canon[a * 3 + 2]! + canon[b * 3 + 2]!) / 2);
          const bendy = near >= 1 ? 0.0015 : near > 0.5 ? 0.004 : 0.02;
          return length > (unit * 0.36) / near ** 1.5 || (bend > bendy && length > (unit * 0.13) / near);
        });
        if (!split) break;
      }
      mesh.normal = smoothNormals(mesh.position, mesh.index);
    }
    const linen = lookOf({ color: linenOf(look) });
    const first = out.position.length / 3;
    const count = mesh.position.length / 3;
    const base = lookOf(part === 'teeth' ? TEETH : part === 'tongue' ? TONGUE : wear.skin);
    const plain = part === 'body' && look.skin.texture === 'skin';
    const glove = wear.gloves && lookOf(wear.gloves);
    const handSlots = joints.map((j) => [boneIndex('hand.L'), boneIndex('hand.R')].includes(j));
    for (let i = 0; i < count; i++) {
      const [x, y, z] = [canon[i * 3]!, canon[i * 3 + 1]!, canon[i * 3 + 2]!];
      let l = base;
      let tex = plain ? 15 : base.tex;
      let puff = 0;
      let cloth = 0;
      if (part === 'body') {
        let hand = 0;
        for (let k = 0; k < joints.length; k++) if (handSlots[k]) hand += weights[i * joints.length + k]!;
        const under = underwear(x, y, z, wear, fem);
        if (glove && hand > 0.5) {
          l = glove;
          tex = glove.tex;
          puff = wear.glovePuff;
        } else if (under > 0) {
          puff = 0.0045 * f.T * under;
          cloth = under;
        }
      }
      for (let k = 0; k < 3; k++) out.position.push(mesh.position[i * 3 + k]! + mesh.normal[i * 3 + k]! * puff);
      out.normal.push(mesh.normal[i * 3]!, mesh.normal[i * 3 + 1]!, mesh.normal[i * 3 + 2]!);
      // The shader paints underwear with a crisp edge. Files that are saved from the figure only have these colours.
      const dyed = cloth > 0.5 ? linen : l;
      out.color.push(dyed.red, dyed.green, dyed.blue);
      out.surf.push(byte(l.rough), byte(l.metal), byte(l.glow), tex);
      out.canon!.push(x, y, z);
      out.blink!.push(lids[i * 3]!, lids[i * 3 + 1]!, lids[i * 3 + 2]!);
      if (part === 'body') musclesAt(x, y, z, out.muscle!);
      else out.muscle!.push(0, 0, 0, 0);
      // The four strongest joints.
      const row = i * joints.length;
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        let best = -1;
        for (let j = 0; j < joints.length; j++) if ((best < 0 || weights[row + j]! > weights[row + best]!) && (k === 0 || !bone.slice(0, k).includes(j))) best = j;
        bone[k] = best;
        sum += weights[row + best]!;
      }
      for (let k = 0; k < 4; k++) {
        out.skinIndex.push(joints[bone[k]!]!);
        out.skinWeight.push(sum > 0 ? weights[row + bone[k]!]! / sum : k === 0 ? 1 : 0);
      }
    }
    for (const i of mesh.index) out.index.push(i + first);
  }
  return out;
}
