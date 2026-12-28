import { compile, type Field, lookOf, mirrored, sphereOf, TEXTURES } from './field';
import { bakeOcclusion, buriedIn, emptyMesh, type LayerMesh, meshLayer, paintOnto, smoothJoints, tuckUnder } from './mesher';
import type { RawGeometry, SculptData, SculptInput, Shape, Solid } from './types';

export type * from './types';
export {
  createFigureMaterial,
  type FigureUniforms,
  type FigureMaterial,
  type FigureMaterialOptions,
  figureMaterial,
  setFigureDetail,
} from './material';
export { geometryOf, makeMesh, posed, type SculptMesh } from './mesh';
export { type DrapeData, drape, probe } from './drape';
export * from './solids';

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * Turns shapes and solids into one skinned mesh. Runs without a DOM, gives the same result for the
 * same input, and returns plain typed arrays that can be sent from a worker.
 */
export function sculpt(input: SculptInput): SculptData {
  const { bones, solids = [], cell = 0.015, cells = {}, weld = 0.05, cull = true } = input;
  const numbers = new Map(bones.map((b, i) => [b.name, i]));
  const boneIndex = (name: string) => {
    const i = numbers.get(name);
    if (i === undefined) throw new Error(`sculpt: no bone named "${name}"`);
    return i;
  };

  const groups = new Map<string, Shape[]>();
  const put = (s: Shape) => {
    const name = s.layer ?? 'body';
    const group = groups.get(name);
    if (group) group.push(s);
    else groups.set(name, [s]);
  };
  for (const s of input.shapes) {
    put(s);
    if (s.mirror) put(mirrored(s));
  }
  const layers = [...groups].map(([name, shapes]) => ({ name, field: compile(shapes, boneIndex) }));

  const parts: LayerMesh[] = [];
  if (input.skin) {
    const part: LayerMesh = input.skin(boneIndex);
    const over = layers.filter((l) => !input.loose?.includes(l.name)).map((l) => l.field);
    const tuck = input.tuck ?? { reach: cell, below: cell * 0.3 };
    for (const { name, field } of layers) if (['body', 'hands', 'head'].includes(name)) paintOnto(part, field, (tex) => tex === TEXTURES.indexOf('cloth'));
    dropHidden(part, buriedIn(part, over, input.tuck?.drop ?? tuck.below * 3));
    tuckUnder(part, over, tuck.reach, tuck.below);
    parts.push(part);
  }
  for (const { name, field } of layers) {
    const size = cells[name] ?? cell;
    const part = meshLayer(field, size, weld);
    if (groups.get(name)!.some((s) => s.kind === 'hull')) smoothJoints(part, input.tuck?.drop ? 2 : 4);
    const over = layers.filter((l) => input.beneath?.[name]?.includes(l.name)).map((l) => l.field);
    if (over.length) tuckUnder(part, over, size * 1.6, size * 0.35);
    if (cull && layers.length > 1) {
      const others = layers.filter((l) => l.name !== name).map((l) => l.field);
      dropHidden(part, buriedIn(part, others, size * 0.6));
    }
    parts.push(part);
  }
  for (const s of solids) parts.push(solidPart(s, boneIndex));
  const fields = layers.map((l) => l.field);
  const reach = shadowReach(fields);
  for (const p of parts) bakeOcclusion(p, fields, reach);
  return pack(parts, input);
}

/** The buffers behind sculpted data, for `postMessage(data, transferables(data))`. */
export function transferables(d: SculptData): ArrayBuffer[] {
  return [d.position, d.normal, d.color, d.surf, d.skinIndex, d.skinWeight, d.index, d.canon, d.muscle, d.blink]
    .filter((a) => a !== undefined)
    .map((a) => a.buffer as ArrayBuffer);
}

function pack(parts: readonly LayerMesh[], input: SculptInput): SculptData {
  let vertices = 0;
  let indices = 0;
  for (const p of parts) {
    vertices += p.position.length / 3;
    indices += p.index.length;
  }
  const data: SculptData = {
    bones: input.bones.map((b) => ({ ...b })),
    position: new Float32Array(vertices * 3),
    normal: new Float32Array(vertices * 3),
    color: new Uint8Array(vertices * 4),
    surf: new Uint8Array(vertices * 4),
    skinIndex: new Uint16Array(vertices * 4),
    skinWeight: new Float32Array(vertices * 4),
    index: new Uint32Array(indices),
    min: [0, 0, 0],
    max: [0, 0, 0],
    ...(input.skin
      ? { canon: new Float32Array(vertices * 3), muscle: new Uint8Array(vertices * 4), blink: new Float32Array(vertices * 3) }
      : {}),
  };
  let v = 0;
  let t = 0;
  for (const p of parts) {
    const count = p.position.length / 3;
    data.position.set(p.position, v * 3);
    data.normal.set(p.normal, v * 3);
    data.surf.set(p.surf, v * 4);
    data.skinIndex.set(p.skinIndex, v * 4);
    data.skinWeight.set(p.skinWeight, v * 4);
    if (p.canon) data.canon?.set(p.canon, v * 3);
    if (p.blink) data.blink?.set(p.blink, v * 3);
    if (p.muscle && data.muscle) for (let i = 0; i < p.muscle.length; i++) data.muscle[v * 4 + i] = i % 2 ? byte(p.muscle[i]!) : p.muscle[i]!;
    for (let i = 0; i < count; i++) {
      const o = (v + i) * 4;
      // Square-root encoding keeps dark colours smooth in one byte. The shader squares it again.
      for (let k = 0; k < 3; k++) {
        data.color[o + k] = byte(Math.sqrt(Math.max(0, p.color[i * 3 + k]!)));
      }
      data.color[o + 3] = byte(p.ao?.[i] ?? 1);
    }
    for (let i = 0; i < p.index.length; i++) data.index[t + i] = p.index[i]! + v;
    v += count;
    t += p.index.length;
  }
  if (vertices > 0) {
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < data.position.length; i++) {
      const a = (i % 3) as 0 | 1 | 2;
      const q = data.position[i]!;
      if (q < min[a]) min[a] = q;
      if (q > max[a]) max[a] = q;
    }
    data.min = min;
    data.max = max;
  }
  return data;
}

/** How far to look for shade. A tenth of the height works for a mouse and for a dragon. */
function shadowReach(fields: readonly Field[]): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const F of fields) {
    for (let i = 0; i < F.count; i++) {
      lo = Math.min(lo, sphereOf(F, i, 1) - sphereOf(F, i, 3));
      hi = Math.max(hi, sphereOf(F, i, 1) + sphereOf(F, i, 3));
    }
  }
  return hi > lo ? Math.min(0.14, Math.max(0.03, (hi - lo) * 0.1)) : 0.1;
}

/** Removes triangles whose three corners are all hidden, and the vertices nobody uses after that. */
function dropHidden(part: LayerMesh, hidden: Uint8Array) {
  if (!hidden.includes(1)) return;
  const count = hidden.length;
  const index: number[] = [];
  const renumber = new Int32Array(count).fill(-1);
  for (let i = 0; i < part.index.length; i += 3) {
    const a = part.index[i]!;
    const b = part.index[i + 1]!;
    const c = part.index[i + 2]!;
    if (hidden[a] && hidden[b] && hidden[c]) continue;
    index.push(a, b, c);
    renumber[a] = renumber[b] = renumber[c] = 0;
  }
  let next = 0;
  for (let i = 0; i < count; i++) if (renumber[i] === 0) renumber[i] = next++;
  const keep = (from: number[], width: number) => {
    const to: number[] = [];
    for (let i = 0; i < count; i++) {
      if (renumber[i]! < 0) continue;
      for (let k = i * width; k < (i + 1) * width; k++) to.push(from[k]!);
    }
    return to;
  };
  part.position = keep(part.position, 3);
  part.normal = keep(part.normal, 3);
  part.color = keep(part.color, 3);
  part.surf = keep(part.surf, 4);
  part.skinIndex = keep(part.skinIndex, 4);
  part.skinWeight = keep(part.skinWeight, 4);
  if (part.canon) part.canon = keep(part.canon, 3);
  if (part.blink) part.blink = keep(part.blink, 3);
  if (part.muscle) part.muscle = keep(part.muscle, 4);
  part.index = index.map((i) => renumber[i]!);
}

function raw(geo: Solid['geo']): RawGeometry {
  if (!('attributes' in geo)) return geo;
  const position = geo.getAttribute('position');
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const normal = geo.getAttribute('normal');
  const color = geo.getAttribute('color');
  const index = geo.getIndex();
  return {
    position: position.array,
    normal: normal.array,
    index: index ? index.array : Array.from({ length: position.count }, (_, i) => i),
    ...(color ? { color: color.array } : {}),
  };
}

function solidPart(solid: Solid, boneIndex: (name: string) => number): LayerMesh {
  const g = raw(solid.geo);
  const look = lookOf(solid);
  const count = g.position.length / 3;
  const bone = boneIndex(solid.bone);
  const c = g.color;
  const part = emptyMesh();
  part.position = Array.from(g.position);
  part.normal = Array.from(g.normal);
  part.index = Array.from(g.index);
  for (let i = 0; i < count; i++) {
    part.color.push(
      look.red * (c ? c[i * 3]! : 1),
      look.green * (c ? c[i * 3 + 1]! : 1),
      look.blue * (c ? c[i * 3 + 2]! : 1),
    );
    part.surf.push(byte(look.rough), byte(look.metal), byte(look.glow), look.tex);
    const pairs = solid.weights?.[i];
    for (let k = 0; k < 4; k++) {
      const pair = pairs?.[k];
      part.skinIndex.push(pair ? boneIndex(pair[0]) : pairs ? 0 : k === 0 ? bone : 0);
      part.skinWeight.push(pair ? pair[1] : pairs ? 0 : k === 0 ? 1 : 0);
    }
  }
  return part;
}
