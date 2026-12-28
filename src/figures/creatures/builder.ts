import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SkinnedMesh,
  TorusGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Bone, BufferAttribute } from 'three';
import type { ModelHint } from '@/rules/types';
import { seeded, seedFrom } from '@/core/random';
import { createFigureMaterial, type FigureMaterial, geometryOf, makeMesh, sculpt, type SculptData, type SculptMesh } from '../sculpt';
import { buildHumanoid, type HumanoidFigure } from '../humanoid';
import type { Figure, FigureAnimation, FigureBuilder, FigureOptions, FigureSpec } from '../types';
import { type Effects, effectsFor } from './effects';
import { head as drawHead } from './heads';
import { Model } from './model';
import { type Person, personOf } from './people';
import { creatureRecipe, type Rest, sculpted } from './recipe';
import { Rig } from './rig';
import { brief, Words } from './words';

interface Built {
  data: SculptData;
  rest: Rest;
}

/* ------------------------------------------------------------- sculpting jobs */

let worker: Worker | undefined | null;
let jobs = 0;
const waiting = new Map<number, { resolve: (b: Built) => void; reject: (e: Error) => void }>();
function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = typeof Worker === 'undefined' ? null : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (worker) {
    worker.onmessage = (event: MessageEvent<{ id: number; error?: string } & Partial<Built>>) => {
      const { id, data, rest, error } = event.data;
      const job = waiting.get(id);
      waiting.delete(id);
      if (data && rest) job?.resolve({ data, rest });
      else job?.reject(new Error(error ?? 'The creature could not be built'));
    };
    worker.onerror = () => {
      // Without a worker everything still works, a little slower.
      worker = null;
      for (const job of waiting.values()) job.reject(new Error('worker'));
      waiting.clear();
    };
  }
  return worker;
}

async function run(hint: ModelHint, key: string, cells: number, fine: boolean): Promise<Built> {
  const here = () => {
    const { input, rest } = creatureRecipe(hint, key, cells, fine);
    return { data: sculpt(input), rest };
  };
  const w = getWorker();
  if (!w) return here();
  const id = ++jobs;
  try {
    return await new Promise<Built>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      w.postMessage({ id, hint, key, cells, fine });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'worker') return here();
    throw error;
  }
}

/** Creatures that look the same share one shape. Old shapes that nobody shows are freed. */
const KEEP = 24;
const pool = new Map<string, { value: Promise<Built>; users: number }>();
function take(key: string, make: () => Promise<Built>): Promise<Built> {
  const known = pool.get(key);
  const entry = known ?? { value: make(), users: 0 };
  if (!known) entry.value.catch(() => pool.delete(key));
  entry.users++;
  pool.delete(key);
  pool.set(key, entry);
  for (const [k, e] of pool) {
    if (pool.size <= KEEP) break;
    if (e.users > 0) continue;
    pool.delete(k);
    void e.value.then((b) => geometryOf(b.data).dispose(), () => {});
  }
  return entry.value;
}
const give = (key: string) => {
  const e = pool.get(key);
  if (e) e.users--;
};

/* ----------------------------------------------------------------------- size */

/**
 * How tall a creature stands on the table, in squares. True to scale for most; a mouse is a little
 * bigger so that it can be seen, and what towers over everything is kept within the room.
 */
export function shownHeight(feet: number): number {
  const h = Math.max(0.2, feet) / 5;
  if (h < 0.4) return 0.2 + h * 0.5;
  return h > 4 ? 4 + (h - 4) * 0.35 : h;
}

/* ---------------------------------------------------------- parts of a person */

/** Keeps the triangles whose strongest bone passes. */
function part(source: BufferGeometry, names: string[], keep: (bone: string) => boolean): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) g.setAttribute(name, attribute);
  const index = source.getIndex()!;
  const si = source.getAttribute('skinIndex');
  const sw = source.getAttribute('skinWeight');
  const count = si.count;
  const ok = new Uint8Array(count);
  const by = names.map(keep);
  for (let i = 0; i < count; i++) {
    let best = 0;
    let bone = 0;
    for (let k = 0; k < 4; k++) {
      const v = sw.getComponent(i, k);
      if (v > best) {
        best = v;
        bone = si.getComponent(i, k);
      }
    }
    ok[i] = by[bone] ? 1 : 0;
  }
  const out: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (ok[a] + ok[b] + ok[c] >= 2) out.push(a, b, c);
  }
  g.setIndex(out);
  g.boundingSphere = source.boundingSphere?.clone() ?? null;
  return g;
}
/** Splits off what follows the named bones even a little. `pull` moves that part, less and less towards the seam, so that no gap opens. */
function parted(source: BufferGeometry, names: string[], keep: (bone: string) => boolean): { still: BufferGeometry; pull(by: Matrix4): BufferGeometry } {
  const index = source.getIndex()!;
  const si = source.getAttribute('skinIndex');
  const sw = source.getAttribute('skinWeight');
  const by = names.map(keep);
  const share = new Float32Array(si.count);
  for (let i = 0; i < si.count; i++) {
    let own = 0;
    let all = 0;
    for (let k = 0; k < 4; k++) {
      const v = sw.getComponent(i, k);
      all += v;
      if (by[si.getComponent(i, k)]) own += v;
    }
    share[i] = all > 0 ? MathUtils.smoothstep(own / all, 0.02, 0.9) : 0;
  }
  const inside: number[] = [];
  const outside: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    (share[a] + share[b] + share[c] > 0 ? inside : outside).push(a, b, c);
  }
  const still = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) still.setAttribute(name, attribute);
  still.setIndex(outside);
  still.boundingSphere = source.boundingSphere?.clone() ?? null;
  return {
    still,
    pull(matrix) {
      const out = moved(still, matrix);
      out.setIndex(inside);
      for (const name of ['position', 'normal']) {
        const from = source.getAttribute(name);
        const to = out.getAttribute(name);
        for (let i = 0; i < from.count; i++) for (let k = 0; k < 3; k++) to.setComponent(i, k, MathUtils.lerp(from.getComponent(i, k), to.getComponent(i, k), share[i]));
      }
      return out;
    },
  };
}
const looked = new WeakSet<BufferGeometry>();
/** Gives a direction to corners that have none, such as the root of a wing. They would glow white. */
function direct(g: BufferGeometry) {
  if (looked.has(g)) return;
  looked.add(g);
  const n = g.getAttribute('normal');
  let changed = false;
  for (let i = 0; i < n.count; i++) {
    if (n.getX(i) ** 2 + n.getY(i) ** 2 + n.getZ(i) ** 2 > 0.2) continue;
    n.setXYZ(i, 0, 1, 0);
    changed = true;
  }
  if (changed) n.needsUpdate = true;
}
const isLeg = (n: string) => /^(thigh|shin|leg|foot|toe|calf|knee|ankle|hoof)/.test(n);

/** A copy that shares shapes and materials, with the shadow material that three.js leaves out. */
function twinOf(source: Object3D): Object3D {
  const copy = source.clone();
  const from: Object3D[] = [];
  source.traverse((o) => from.push(o));
  let i = 0;
  copy.traverse((o) => {
    const { customDepthMaterial, customDistanceMaterial } = from[i++];
    if (customDepthMaterial) o.customDepthMaterial = customDepthMaterial;
    if (customDistanceMaterial) o.customDistanceMaterial = customDistanceMaterial;
  });
  return copy;
}

interface PersonFigure {
  group: Group;
  figure: HumanoidFigure;
  update(delta: number, time: number): void;
  dispose(): void;
}

/** A person from the character creator, with what a monster may need on top. */
async function buildPerson(p: Person, hint: ModelHint, id: string, options: FigureOptions, cut?: 'legs' | 'body'): Promise<PersonFigure> {
  const figure = await buildHumanoid(p.look, { detail: options.detail });
  const { mesh, bones } = figure.sculpture;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const own: { dispose(): void }[] = [];
  const base = mesh.geometry;
  direct(base);
  const upTo = (root: string) => {
    // Everything that hangs from one joint, such as hair, a beard or a hat.
    const set = new Set<string>();
    bones[root]?.traverse((o) => set.add(o.name));
    return set;
  };
  const headBones = upTo('head');
  const drop = (n: string) => (cut === 'legs' && (isLeg(n) || n === 'hips')) || (cut === 'body' && !headBones.has(n) && n !== 'neck') || ((p.head || p.headless) && headBones.has(n));
  if (cut || p.head || p.headless) {
    mesh.geometry = part(base, names, (n) => !drop(n));
    own.push({ dispose: () => mesh.geometry.dispose() });
  }
  // Eyes, the painted face and strands of hair are not part of the skin. They hang from the head.
  const onHead = bones.head.children.filter((o) => !(o as Bone).isBone);
  if (p.head || p.headless) for (const o of onHead) o.visible = false;

  const at = (name: string) => {
    const i = names.indexOf(name);
    return new Vector3().setFromMatrixPosition(new Matrix4().copy(mesh.skeleton.boneInverses[i]).invert());
  };
  if (p.head) {
    // The animal's head sits on the person's neck.
    const m = new Model();
    const words = hint.features.filter((f) => !/^(heads?:|stone$|tail|wings)/.test(f));
    const b = brief({ ...hint, features: words }, id, options.detail === 'preview', p.head === 'pumpkin' ? 'none' : 'fur');
    if (p.head === 'pumpkin') b.looks.skin = { color: '#d9752a', rough: 0.45 };
    const r = figure.headPoint(new Vector3()) * 0.62;
    drawHead(m, b, p.head, [0, r * 0.75, r * 0.12], r, { parent: 'root' });
    m.limb(b.looks.skin, [0, -r * 0.55, -r * 0.1], [0, r * 0.6, 0], r * 0.72, r * 0.7, { bone: 'root', layer: 'head', blend: 0.1 * r });
    const data = sculpt(m.finish(1, r / (options.detail === 'preview' ? 16 : 9)));
    const made = makeMesh(data, mesh.material as FigureMaterial);
    bones.head.add(made.mesh);
    own.push({ dispose: () => geometryOf(data).dispose() });
  }
  if (p.twoHeads) {
    // A second head beside the first.
    const shoulder = at('head');
    const w = Math.max(0.09, at('upper.L').x * 0.62);
    const put = (k: number) => new Matrix4().makeTranslation(k * w, shoulder.y, shoulder.z).multiply(new Matrix4().makeRotationZ(-k * 0.2)).multiply(new Matrix4().makeTranslation(0, -shoulder.y, -shoulder.z));
    // Drawn with the same bones, pulled to the side in the resting pose.
    const { still, pull } = parted(base, names, (n) => headBones.has(n) || n === 'neck');
    const heads = [-1, 1].map((k) => {
      const head = new SkinnedMesh(pull(put(k)), mesh.material);
      head.castShadow = head.receiveShadow = true;
      head.bind(mesh.skeleton, new Matrix4());
      return head;
    });
    mesh.geometry = still;
    mesh.add(...heads);
    const beside = (k: number, parts: Object3D[]) => {
      const group = new Group();
      group.applyMatrix4(new Matrix4().makeTranslation(-shoulder.x, -shoulder.y, -shoulder.z).multiply(put(k)).multiply(new Matrix4().makeTranslation(shoulder.x, shoulder.y, shoulder.z)));
      if (parts.length) group.add(...parts);
      bones.head.add(group);
    };
    beside(-1, onHead.map(twinOf));
    beside(1, onHead);
    own.push({ dispose: () => { still.dispose(); for (const head of heads) head.geometry.dispose(); } });
  }
  for (let i = 1; i <= p.moreArms; i++) {
    // Each pair hangs a little lower and further out than the one above it.
    const drop = (at('upper.L').y - at('spine').y) * 0.3 * i;
    for (const [side, k] of [['L', 1], ['R', -1]] as const) {
      const arm = part(base, names, (n) => /^(upper|fore|hand|finger|thumb|grip)/.test(n) && n.endsWith(`.${side}`));
      const p = at(`upper.${side}`);
      const g = moved(arm, new Matrix4().makeTranslation(p.x - k * 0.02 * i, p.y - drop, p.z - 0.02 * i).multiply(new Matrix4().makeRotationZ(k * 0.42 * i)).multiply(new Matrix4().makeTranslation(-p.x, -p.y, -p.z)));
      const more = new SkinnedMesh(g, mesh.material);
      more.castShadow = more.receiveShadow = true;
      more.bind(mesh.skeleton, new Matrix4());
      mesh.add(more);
      own.push({ dispose: () => { arm.dispose(); g.dispose(); } });
    }
  }
  const group = new Group();
  group.add(figure.group);
  return {
    group,
    figure,
    update: (delta, time) => figure.update(delta, time),
    dispose: () => {
      mesh.geometry = base;
      for (const o of own) o.dispose();
      figure.dispose();
    },
  };
}

function moved(g: BufferGeometry, by: Matrix4): BufferGeometry {
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) out.setAttribute(name, a);
  out.setAttribute('position', (g.getAttribute('position').clone() as BufferAttribute).applyMatrix4(by));
  out.setAttribute('normal', (g.getAttribute('normal').clone() as BufferAttribute).transformDirection(by));
  out.setIndex(g.getIndex());
  out.boundingSphere = g.boundingSphere?.clone().applyMatrix4(by) ?? null;
  return out;
}

/* ----------------------------------------------------------------- see-through */

function opacityOf(words: Words, archetype: string): number {
  if (archetype === 'cube' && words.has('cube:stone')) return 1;
  if (archetype === 'ooze') return words.has('translucent') ? 0.72 : 1;
  if (words.has('translucent')) return archetype === 'ghost' || archetype === 'elemental' || archetype === 'orb' ? 0.62 : 0.72;
  if (archetype === 'ghost') return 0.7;
  return 1;
}
/** Ghosts and jelly: seen through, but never through themselves. */
function fade(materials: Iterable<MeshStandardMaterial>, opacity: number, glow: boolean) {
  for (const m of materials) {
    m.transparent = true;
    m.opacity = opacity;
    m.depthWrite = true;
    if (glow && 'figure' in m) {
      (m as FigureMaterial).figure.uRim.value = 0.9;
    }
    m.needsUpdate = true;
  }
}

/* ----------------------------------------------------------------- the creature */

interface Part {
  group: Group;
  height: number;
  radius: number;
  play(animation: FigureAnimation, o?: { loop?: boolean; onDone?: () => void }): void;
  update(delta: number, time: number): void;
  dispose(): void;
}

async function sculpture(hint: ModelHint, id: string, options: FigureOptions, coarse = 1, phase = 0): Promise<Part> {
  const fine = options.detail === 'preview';
  const cells = Math.round((fine ? 116 : 56) * coarse);
  const words = new Words(hint.features);
  const key = JSON.stringify([hint, seedFrom(id), cells]);
  const built = await take(key, () => run(hint, id, cells, fine));
  const { data, rest } = built;
  const material = createFigureMaterial();
  const see = opacityOf(words, hint.archetype);
  if (see < 1) fade([material], see, true);
  const body: SculptMesh = makeMesh(data, material);
  const inner = new Group();
  inner.add(body.mesh);
  const scale = shownHeight(hint.heightFeet) / rest.size;
  inner.scale.setScalar(scale);
  const group = new Group();
  group.add(inner);
  const rig = new Rig(body.bones, rest.motion, rest.size, seedFrom(id) + phase * 13);
  let jelly: { geometry: BufferGeometry; material: MeshStandardMaterial } | null = null;
  if (words.has('cube:gel')) {
    const geometry = new RoundedBoxGeometry(0.98, 0.98, 0.98, 5, 0.12);
    const clear = new MeshStandardMaterial({ color: hint.colors.primary, transparent: true, opacity: 0.5, roughness: 0.08, emissive: hint.colors.primary, emissiveIntensity: 0.12 });
    const mesh = new Mesh(geometry, clear);
    mesh.scale.setScalar(rest.size);
    mesh.position.y = 0.49 * rest.size - (data.bones.find((b) => b.name === 'body')?.at[1] ?? 0);
    mesh.castShadow = true;
    body.bones.body.add(mesh);
    jelly = { geometry, material: clear };
  }
  const grafts: PersonFigure[] = [];
  for (const g of rest.grafts) {
    const person = personOf({ ...hint, archetype: 'humanoid', heightFeet: 6, features: hint.features.filter((f) => !/^(torso|tail|wings|horns:none|head:human|body|fur|scales|coiled|mounted|bark|mane|cloak|hooves|legs)/.test(f)) }, id);
    person.look.pose = person.look.pose === 'sneaking' ? 'ready' : person.look.pose;
    if (g.part === 'head') person.look.outfit = { ...person.look.outfit, cape: 'none', style: 'none', shoulders: 'none' };
    const made = await buildPerson(person, hint, id, options, g.part === 'head' ? 'body' : 'legs');
    const own = made.figure.height;
    const s = (g.tall * rest.size) / own;
    made.group.scale.setScalar(s);
    const bone = body.bones[g.bone];
    const at = data.bones.find((b) => b.name === g.bone)!.at;
    // The waist or the neck of the person goes where the model wants it.
    const { mesh } = made.figure.sculpture;
    const i = mesh.skeleton.bones.findIndex((b) => b.name === (g.part === 'head' ? 'neck' : 'spine'));
    const pivot = new Vector3().setFromMatrixPosition(new Matrix4().copy(mesh.skeleton.boneInverses[i]).invert()).multiplyScalar(made.figure.group.scale.x * s);
    made.group.position.set(g.at[0] * rest.size - at[0] - pivot.x, g.at[1] * rest.size - at[1] - pivot.y, g.at[2] * rest.size - at[2] - pivot.z);
    bone.add(made.group);
    grafts.push(made);
  }
  let effects: Effects | null = effectsFor(words, hint.colors.accent, hint.colors.primary, data.position, rest.size, seedFrom(id));
  if (coarse < 0.7 && hint.archetype !== 'swarm') effects = coarse < 0.5 ? (effects?.dispose(), null) : effects;
  effects?.add(inner);
  return {
    group,
    height: jelly ? 0.98 * rest.size * scale : (grafts.length ? Math.max(data.max[1], rest.size) : data.max[1]) * scale + rest.motion.hover * rest.size * scale,
    radius: Math.max(0.12, rest.footprint * rest.size * scale),
    play(animation, o) {
      rig.play(animation, o);
      for (const g of grafts) g.figure.play(animation === 'walk' || animation === 'fall' ? 'idle' : animation, { loop: animation === 'walk' || animation === 'idle' });
    },
    update(delta, time) {
      rig.update(delta, time);
      material.figure.uFlashAmount.value = rig.flash * rig.flash * 0.7;
      const grey = material.figure.uGrey;
      grey.value += ((rig.down ? 0.55 : 0) - grey.value) * Math.min(1, delta * 2);
      for (const g of grafts) g.update(delta, time);
      effects?.update(time);
    },
    dispose() {
      for (const g of grafts) g.dispose();
      effects?.dispose();
      jelly?.geometry.dispose();
      jelly?.material.dispose();
      body.mesh.skeleton.dispose();
      material.dispose();
      give(key);
    },
  };
}

async function people(hint: ModelHint, id: string, options: FigureOptions): Promise<Part> {
  const p = personOf(hint, id);
  const words = new Words(hint.features);
  const made = await buildPerson(p, hint, id, options);
  const target = shownHeight(hint.heightFeet);
  const scale = target / made.figure.height;
  const group = new Group();
  const inner = new Group();
  inner.add(made.group);
  group.add(inner);
  made.group.scale.setScalar(scale);
  const see = opacityOf(words, hint.archetype);
  if (see < 1) {
    const list = new Set<MeshStandardMaterial>();
    made.group.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh) for (const m of [mesh.material].flat()) list.add(m as MeshStandardMaterial);
    });
    fade(list, see, true);
  }
  let mount: Part | null = null;
  let seat = 0;
  if (p.mount) {
    const bony = p.mount === 'skeletal-horse';
    const beast: ModelHint = p.mount === 'eel'
      ? { archetype: 'aquatic', colors: hint.colors, features: ['fish:eel', 'fangs', 'slime', 'eyes:glow'], heightFeet: hint.heightFeet * 0.62 }
      : p.mount === 'mortar'
        ? { archetype: 'object', colors: { primary: '#6a5038', secondary: '#4a3a2c', accent: hint.colors.accent }, features: ['object:mortar'], heightFeet: hint.heightFeet * 0.5 }
        : { archetype: 'hoofed', colors: bony ? { primary: '#d8ceb4', secondary: '#4a4a55', accent: hint.colors.accent } : { primary: words.has('shadow', 'glow') ? '#1f1c22' : '#5a3b26', secondary: words.has('shadow') ? '#3a3342' : '#241812', accent: hint.colors.accent }, features: ['head:horse', 'mane', 'heavy', ...(bony ? ['bone', 'bones-showing', 'gaunt', 'eyes:glow'] : words.has('flames') ? ['flames', 'eyes:glow'] : []), ...(words.has('plate-armour') ? ['plates'] : [])], heightFeet: 6 };
    mount = await sculpture(beast, `${id}-mount`, options, 0.9);
    inner.add(mount.group);
    // Riders sit with their legs astride: the figure sinks into the saddle.
    const tall = made.figure.height * scale;
    const back = p.mount === 'mortar' ? shownHeight(beast.heightFeet) * 0.45 : p.mount === 'eel' ? mount.height * 0.72 : shownHeight(beast.heightFeet) * 0.99;
    const fit = p.mount === 'mortar' ? 0.95 : (shownHeight(6.1) / tall) * 1;
    made.group.scale.multiplyScalar(fit);
    seat = back - tall * fit * 0.46;
    made.group.position.set(0, seat, p.mount === 'eel' ? 0 : -0.08);
    straddle(made.figure, p.mount !== 'mortar');
  }
  const floats = words.has('floating', 'flying') && !p.mount;
  const position = made.figure.sculpture.mesh.geometry.getAttribute('position');
  const effects = effectsFor(words, hint.colors.accent, hint.colors.primary, position.array, made.figure.height, seedFrom(id));
  effects?.add(made.group);
  let down = 0;
  let fallen = false;
  const height = p.mount ? seat + made.figure.height * made.group.scale.x : target;
  return {
    group,
    height: height + (floats ? 0.14 * target : 0),
    radius: Math.max(mount?.radius ?? 0, made.figure.radius * made.group.scale.x),
    play(animation, o) {
      if (animation === 'fall') fallen = true;
      if (animation === 'rise') fallen = false;
      mount?.play(animation, { loop: o?.loop });
      made.figure.play(p.mount && (animation === 'walk' || animation === 'fall') ? 'idle' : floats && animation === 'walk' ? 'idle' : animation, o);
    },
    update(delta, time) {
      down += ((fallen ? 1 : 0) - down) * (1 - Math.exp(-delta * 5));
      if (floats) inner.position.y = (0.14 + Math.sin(time * 1.5) * 0.03) * target * (1 - down);
      made.update(delta, time);
      if (p.mount) {
        straddle(made.figure, p.mount !== 'mortar');
        // A rider goes down with the horse.
        made.group.rotation.z = down * 1.35;
        made.group.position.set(down * -seat * 0.9, seat * (1 - down * 0.8), -0.08);
      }
      mount?.update(delta, time);
      effects?.update(time);
    },
    dispose() {
      made.dispose();
      mount?.dispose();
      effects?.dispose();
    },
  };
}

/** Opens the legs of a rider around the horse. */
function straddle(figure: HumanoidFigure, wide: boolean) {
  const { bones } = figure.sculpture;
  for (const [s, k] of [['L', 1], ['R', -1]] as const) {
    const thigh = bones[`thigh.${s}`];
    const shin = bones[`shin.${s}`];
    if (!thigh || !shin) continue;
    thigh.rotation.set(wide ? -1.05 : -0.2, 0, k * (wide ? 0.72 : 0.1));
    shin.rotation.set(wide ? 1.15 : 0.3, 0, k * (wide ? -0.45 : 0));
  }
}

/* --------------------------------------------------------------------- swarms */

interface Member {
  hint: (h: ModelHint) => ModelHint;
  count: number;
  person?: boolean;
  /** How far they spread, in squares for a swarm that fills one. */
  spread: number;
  air?: number;
}
const small = (archetype: ModelHint['archetype'], features: string[], feet: number) => (h: ModelHint): ModelHint => ({ archetype, colors: h.colors, features: [...features, ...h.features.filter((f) => /^(glow|flames|eyes:|fangs|shadow|rotting|translucent|scales|sparkle|metal|spikes|cap:|rags|leather|hood|robe|halo|scrap-armour|big-ears|sash|wings:|claws)/.test(f) && !(/^wings/.test(f) && archetype !== 'humanoid' && archetype !== 'dragon'))], heightFeet: feet, held: h.held });
const SWARMS: Record<string, Member> = {
  rats: { hint: small('quadruped', ['head:rat', 'fur', 'tail:thin'], 1.3), count: 9, spread: 0.42 },
  vermin: { hint: small('quadruped', ['head:rat', 'shaggy', 'fangs', 'big-mouth', 'tail:thin'], 1.7), count: 8, spread: 0.42 },
  hounds: { hint: small('quadruped', ['head:wolf', 'fur', 'fangs'], 3), count: 5, spread: 0.62 },
  bats: { hint: small('avian', ['head:bat', 'wings:bat', 'fur', 'flying'], 1.7), count: 9, spread: 0.45, air: 0.7 },
  birds: { hint: small('avian', ['head:bird', 'wings:feather', 'feathers', 'flying'], 1.8), count: 8, spread: 0.45, air: 0.7 },
  insects: { hint: small('insect', ['insect:ant'], 1), count: 12, spread: 0.42 },
  beetles: { hint: small('insect', ['insect:beetle'], 1), count: 11, spread: 0.42 },
  wasps: { hint: small('insect', ['insect:wasp', 'wings:insect', 'flying', 'stripes'], 1.4), count: 9, spread: 0.42, air: 0.65 },
  mosquitoes: { hint: small('insect', ['insect:mosquito', 'wings:insect', 'flying'], 2), count: 5, spread: 0.45, air: 0.6 },
  spiders: { hint: small('spider', ['fur', 'eyes:many'], 0.9), count: 11, spread: 0.42 },
  snakes: { hint: small('serpent', ['head:snake', 'scales', 'fangs', 'coiled'], 1.8), count: 7, spread: 0.42 },
  fish: { hint: small('aquatic', ['fish:piranha', 'fangs'], 1.5), count: 9, spread: 0.45, air: 0.35 },
  eels: { hint: small('aquatic', ['fish:eel', 'fangs'], 1.2), count: 7, spread: 0.5, air: 0.2 },
  hands: { hint: small('object', ['object:hand'], 1.3), count: 8, spread: 0.42 },
  wisps: { hint: small('orb', ['orb:wisp', 'floating'], 1.7), count: 6, spread: 0.42, air: 0.6 },
  tumbleweeds: { hint: small('plant', ['plant:tumbleweed'], 1.6), count: 6, spread: 0.5 },
  wyrmlings: { hint: small('dragon', ['wings:bat', 'slim', 'horns'], 2.6), count: 4, spread: 0.55 },
  goblins: { hint: small('humanoid', ['goblin'], 3), count: 5, spread: 0.6, person: true },
  people: { hint: small('humanoid', [], 5.7), count: 5, spread: 0.75, person: true },
  zombies: { hint: small('humanoid', ['rotting'], 5.6), count: 5, spread: 0.75, person: true },
  skeletons: { hint: small('skeleton', ['bone'], 5.6), count: 5, spread: 0.75, person: true },
  ghosts: { hint: small('ghost', ['translucent', 'floating'], 5.8), count: 5, spread: 0.75, person: true },
};

async function swarm(hint: ModelHint, id: string, options: FigureOptions): Promise<Part> {
  const words = new Words(hint.features);
  let kind = words.pick('swarm', 'rats');
  if (words.has('insect:mosquito')) kind = 'mosquitoes';
  const s = SWARMS[kind] ?? SWARMS.rats;
  const one = s.hint(hint);
  const random = seeded(seedFrom(id));
  const group = new Group();
  const parts: { part: Part; at: Vector3; phase: number; home: number }[] = [];
  // A few on the hub, the rest around it in the pattern of a sunflower.
  for (let i = 0; i < s.count; i++) {
    const r = s.spread * Math.sqrt((i + 0.35) / s.count);
    const a = i * 2.39996 + random() * 0.5;
    const part = s.person ? await people(one, `${id}-${i % 3}`, options) : await sculpture(one, id, options, s.count > 7 ? 0.5 : 0.62, i);
    const at = new Vector3(Math.sin(a) * r, s.air ? 0.12 + random() * s.air : 0, Math.cos(a) * r);
    part.group.position.copy(at);
    part.group.rotation.y = (random() - 0.5) * (s.person ? 0.9 : 1.9);
    part.group.scale.setScalar(0.88 + random() * 0.24);
    group.add(part.group);
    parts.push({ part, at, phase: random() * 6, home: part.group.rotation.y });
  }
  const effects = !s.person && words.has('mist', 'smoke', 'lightning') ? effectsFor(words, hint.colors.accent, hint.colors.primary, parts.flatMap((p) => p.at.toArray()), 0.6, seedFrom(id)) : null;
  effects?.add(group);
  let walking = false;
  const tall = Math.max(...parts.map((p) => p.part.height * p.part.group.scale.x + p.at.y));
  return {
    group,
    height: tall,
    radius: s.spread + 0.12,
    play(animation, o) {
      walking = animation === 'walk';
      parts.forEach(({ part }, i) => {
        const run = () => part.play(animation, i === 0 ? o : { loop: o?.loop });
        // Not all at once: a pack is never in step.
        if (i === 0 || animation === 'idle' || animation === 'walk') run();
        else setTimeout(run, i * 45);
      });
    },
    update(delta, time) {
      for (const p of parts) {
        p.part.update(delta, time + p.phase);
        if (s.person) continue;
        const w = walking ? 0.03 : 0.045;
        p.part.group.position.set(p.at.x + Math.sin(time * 0.7 + p.phase) * w, p.at.y + (s.air ? Math.sin(time * 1.3 + p.phase * 2) * 0.05 : 0), p.at.z + Math.cos(time * 0.6 + p.phase * 1.7) * w);
        p.part.group.rotation.y = walking ? p.home * 0.25 : p.home + Math.sin(time * 0.5 + p.phase) * 0.4;
      }
      effects?.update(time);
    },
    dispose() {
      for (const p of parts) p.part.dispose();
      effects?.dispose();
    },
  };
}

/* -------------------------------------------------------------------- builder */

const RIM = new CylinderGeometry(0.955, 1, 1, 48);
const HOOP = new TorusGeometry(0.97, 0.035, 10, 48).rotateX(Math.PI / 2);

export const PLAIN: ModelHint = { archetype: 'humanoid', colors: { primary: '#8a7a66', secondary: '#c8b89a', accent: '#d9b04a' }, features: [], heightFeet: 6 };

/** Reads whatever was saved and fills in the rest, so that an old or home-made entry never fails. */
export function hintOf(params: Record<string, unknown>): ModelHint {
  const raw = (params.hint ?? {}) as Partial<ModelHint>;
  const color = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback);
  return {
    archetype: raw.archetype ?? PLAIN.archetype,
    colors: { primary: color(raw.colors?.primary, PLAIN.colors.primary), secondary: color(raw.colors?.secondary, PLAIN.colors.secondary), accent: color(raw.colors?.accent, PLAIN.colors.accent) },
    features: Array.isArray(raw.features) ? raw.features.filter((f) => typeof f === 'string') : [],
    held: Array.isArray(raw.held) ? raw.held.filter((f) => typeof f === 'string') : undefined,
    heightFeet: Number.isFinite(raw.heightFeet) && raw.heightFeet! > 0 ? raw.heightFeet! : PLAIN.heightFeet,
  };
}

export async function buildCreature(spec: FigureSpec, options: FigureOptions = {}): Promise<Figure> {
  const hint = hintOf(spec.params);
  const id = String(spec.params.id ?? spec.params.name ?? hint.archetype);
  const made = hint.archetype === 'swarm' ? await swarm(hint, id, options) : sculpted(hint.archetype) ? await sculpture(hint, id, options) : await people(hint, id, options);
  const scale = spec.scale ?? 1;
  const group = new Group();
  group.add(made.group);
  let ring: MeshStandardMaterial | null = null;
  let dark: MeshStandardMaterial | null = null;
  let lift = 0;
  if (options.base) {
    const r = made.radius * 1.12;
    lift = 0.055;
    dark = new MeshStandardMaterial({ color: '#26231f', roughness: 0.85 });
    ring = new MeshStandardMaterial({ color: new Color(options.ringColor ?? '#8a8173'), roughness: 0.4, metalness: 0.15 });
    const disc = new Mesh(RIM, dark);
    disc.scale.set(r, lift, r);
    disc.position.y = lift / 2;
    const hoop = new Mesh(HOOP, ring);
    hoop.scale.set(r, r * 0.8, r);
    hoop.position.y = lift;
    disc.receiveShadow = hoop.receiveShadow = true;
    group.add(disc, hoop);
    made.group.position.y = lift;
  }
  group.scale.setScalar(scale);
  return {
    group,
    height: (made.height + lift) * scale,
    radius: made.radius * (options.base ? 1.12 : 1) * scale,
    play: (animation, o) => made.play(animation, o),
    update: (delta, time) => made.update(delta, time),
    dispose() {
      group.removeFromParent();
      made.dispose();
      ring?.dispose();
      dark?.dispose();
    },
  };
}

export const creatureBuilder: FigureBuilder = { id: 'creature', build: buildCreature };
