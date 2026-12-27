import type { V3 } from '../../sculpt';

/**
 * The anatomical body: a CC0 mesh by the MakeHuman and MPFB teams with a few hundred shape targets, joints and
 * expressions. `scripts/body/pack.py` makes the file. It is loaded once, by the worker that builds figures.
 */
export interface BodyData {
  /** Corners of the neutral body in decimetres, then one point per joint. */
  position: Float32Array;
  count: number;
  /** First and last corner of each part. */
  ranges: Record<'body' | 'eyes' | 'lashes' | 'teeth' | 'tongue' | 'tights' | 'skirt', [number, number]>;
  joints: Record<string, number>;
  quads: Record<string, Uint16Array>;
  /** Corner numbers into `uv` for every corner of `quads.body`. */
  uvquads: Uint16Array;
  uv: Float32Array;
  bones: string[];
  /** Four per corner. */
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
  targets: Map<string, { rows: Uint32Array; delta: Float32Array }>;
}

interface Header {
  unit: number;
  ranges: BodyData['ranges'];
  joints: Record<string, number>;
  bones: string[];
  arrays: Record<string, [at: number, size: number, kind: 'int16' | 'uint16' | 'uint8']>;
  targets: Record<string, [count: number, rows: number, delta: number]>;
}

export function parseBody(buffer: ArrayBuffer): BodyData {
  const length = new DataView(buffer).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as Header;
  const start = 4 + length;
  const read = (name: string) => {
    const [at, size, kind] = head.arrays[name]!;
    const Kind = { int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array }[kind];
    return new Kind(buffer, start + at, size);
  };
  /** Stored as all x, all y, all z, because that packs better. */
  const weave = (from: ArrayLike<number>, width: number, scale: number) => {
    const n = from.length / width;
    const to = new Float32Array(from.length);
    for (let i = 0; i < n; i++) for (let k = 0; k < width; k++) to[i * width + k] = from[k * n + i]! * scale;
    return to;
  };
  const position = weave(read('position'), 3, head.unit);
  const quads: Record<string, Uint16Array> = {};
  for (const name of Object.keys(head.arrays)) if (name.startsWith('quads.')) quads[name.slice(6)] = read(name) as Uint16Array;
  const targets: BodyData['targets'] = new Map();
  for (const [name, [count, rowsAt, deltaAt]] of Object.entries(head.targets)) {
    const steps = new Uint16Array(buffer, start + rowsAt, count);
    const rows = new Uint32Array(count);
    let row = 0;
    for (let i = 0; i < count; i++) rows[i] = row += steps[i]!;
    targets.set(name, { rows, delta: weave(new Int16Array(buffer, start + deltaAt, count * 3), 3, head.unit) });
  }
  const index = read('skinIndex');
  const count = index.length / 4;
  const skinIndex = new Uint8Array(index.length);
  for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) skinIndex[i * 4 + k] = index[k * count + i]!;
  return {
    position,
    count,
    ranges: head.ranges,
    joints: head.joints,
    quads,
    uvquads: read('uvquads.body') as Uint16Array,
    uv: weave(read('uv'), 2, 1 / 65535),
    bones: head.bones,
    skinIndex,
    skinWeight: weave(read('skinWeight'), 4, 1 / 255),
    targets,
  };
}

let loading: Promise<BodyData> | undefined;

/** Loads the body once. The file is gzipped by us, so any static host can serve it as it is. */
export function loadBody(): Promise<BodyData> {
  loading ??= (async () => {
    const answer = await fetch(new URL('./body.bin', import.meta.url));
    if (!answer.ok || !answer.body) throw new Error('The body could not be loaded');
    const whole = new Uint8Array(await answer.arrayBuffer());
    // A host may already have unpacked it.
    if (whole[0] !== 0x1f || whole[1] !== 0x8b) return parseBody(whole.buffer);
    const stream = new Blob([whole]).stream().pipeThrough(new DecompressionStream('gzip'));
    return parseBody(await new Response(stream).arrayBuffer());
  })();
  loading.catch(() => (loading = undefined));
  return loading;
}

export type Weights = Record<string, number>;

/** The body with shapes mixed in: positions of all corners and joints. */
export function morph(body: BodyData, weights: Weights): Float32Array {
  const p = body.position.slice();
  for (const [name, w] of Object.entries(weights)) {
    if (Math.abs(w) < 0.002) continue;
    const t = body.targets.get(name);
    if (!t) continue;
    for (let i = 0; i < t.rows.length; i++) {
      const o = t.rows[i]! * 3;
      p[o]! += t.delta[i * 3]! * w;
      p[o + 1]! += t.delta[i * 3 + 1]! * w;
      p[o + 2]! += t.delta[i * 3 + 2]! * w;
    }
  }
  return p;
}

export const pointOf = (p: Float32Array, i: number): V3 => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
