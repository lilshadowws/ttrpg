import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Texture,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { patchMaterial } from '@/three/patch';
import {
  createFigureMaterial,
  type FigureUniforms,
  geometryOf,
  makeMesh,
  type SculptData,
  type SculptMesh,
} from '../sculpt';
import type { Figure, FigureBuilder, FigureOptions, FigureSpec } from '../types';
import { Rig } from './animate';
import { type FaceTextures, paintFace, paintRealFace } from './face';
import { lidGeometry } from './beast';
import { type EyeFlash, makeEye } from './real/eyes';
import { makeFlex } from './real/flex';
import { dropPlates, makePlates } from './real/plates';
import { linenOf } from './real/shape';
import { addSkin, type SkinUniforms } from './real/skinMaterial';
import { type Built, make } from './make';
import type { Fur } from './real/fur';
import { dropFur, dropStrands, type Hair, makeFur, makeHair } from './real/strandMaterial';
import type { Strands } from './real/strands';
import { clamp } from './frame';
import type { Detail, Recipe } from './recipe';
import { completeLook } from './species';
import type { HumanoidLook } from './types';

type Rest = Omit<Recipe, 'input'>;

// ------------------------------------------------------------------------------------ Sculpting jobs

let worker: Worker | undefined | null;
let jobs = 0;
const waiting = new Map<number, { resolve: (b: Built) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker =
      typeof Worker === 'undefined'
        ? null
        : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (worker) {
    worker.onmessage = (
      event: MessageEvent<{ id: number; data?: SculptData; rest?: Rest; strands?: Strands; fur?: Fur; plates?: Fur; error?: string }>,
    ) => {
      const { id, data, rest, strands, fur, plates, error } = event.data;
      const job = waiting.get(id);
      waiting.delete(id);
      if (data && rest) job?.resolve({ data, rest, ...(strands ? { strands } : {}), ...(fur ? { fur } : {}), ...(plates ? { plates } : {}) });
      else job?.reject(new Error(error ?? 'The figure could not be built'));
    };
    worker.onerror = () => {
      // Some hosts block workers. Everything still works on the main thread, a little slower.
      worker = null;
      for (const job of waiting.values()) job.reject(new Error('worker'));
      waiting.clear();
    };
  }
  return worker;
}

async function run(look: HumanoidLook, detail: Detail, solid: boolean): Promise<Built> {
  const w = getWorker();
  if (!w) return make(look, detail, solid);
  const id = ++jobs;
  try {
    return await new Promise<Built>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      w.postMessage({ id, look, detail, solid });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'worker') return make(look, detail, solid);
    throw error;
  }
}

// ------------------------------------------------------------------------------------ Shared results

/** Faces are painted, so most changes to a face do not need a new shape. */
function shapeKey(look: HumanoidLook, detail: Detail, solid: boolean): string {
  const { face, ...rest } = look;
  const painted =
    look.head.shape === 'human' || look.head.shape === 'shade' || look.head.shape === 'mushroom';
  return JSON.stringify([
    detail,
    solid,
    // Brows and lashes are strands, so they belong to the shape.
    look.head.shape === 'human' ? [face.brows, face.lashes] : 0,
    { ...rest, pose: '' },
    painted
      ? 0
      : [
          face.eyeColor,
          face.eyeColor2,
          face.eyeSize,
          face.eyeWhite,
          face.pupils,
          face.eyeGlow,
          face.eyeCount,
          face.eyes,
        ],
  ]);
}

interface Shared<T> {
  value: Promise<T>;
  users: number;
  free: (v: T) => void;
}
/** Keeps the latest results, and frees the graphics memory of old ones that nobody shows. */
class Pool<T> {
  private readonly map = new Map<string, Shared<T>>();
  constructor(private readonly keep: number) {}
  take(key: string, make: () => Promise<T>, free: (v: T) => void): Promise<T> {
    let e = this.map.get(key);
    if (e) this.map.delete(key);
    else {
      e = { value: make(), users: 0, free };
      e.value.catch(() => this.map.delete(key));
    }
    e.users++;
    this.map.set(key, e);
    this.trim();
    return e.value;
  }
  give(key: string) {
    const e = this.map.get(key);
    if (e) e.users--;
    this.trim();
  }
  private trim() {
    if (this.map.size <= this.keep) return;
    for (const [key, e] of this.map) {
      if (this.map.size <= this.keep) break;
      if (e.users > 0) continue;
      this.map.delete(key);
      void e.value.then(e.free, () => {});
    }
  }
}
const shapes = new Pool<Built>(24);
const faces = new Pool<FaceTextures | undefined>(24);

function faceGeometry(
  rest: Rest,
  headAt: readonly [number, number, number],
): BufferGeometry | undefined {
  const d = rest.face?.drape;
  if (!d || d.index.length === 0) return undefined;
  const g = new BufferGeometry();
  const moved = d.position.slice();
  for (let i = 0; i < moved.length; i += 3) {
    moved[i]! -= headAt[0];
    moved[i + 1]! -= headAt[1];
    moved[i + 2]! -= headAt[2];
  }
  g.setAttribute('position', new BufferAttribute(moved, 3));
  g.setAttribute('normal', new BufferAttribute(d.normal, 3));
  g.setAttribute('uv', new BufferAttribute(d.uv, 2));
  g.setIndex(new BufferAttribute(d.index, 1));
  return g;
}

// ------------------------------------------------------------------------------------ Bases

const DARK = new MeshStandardMaterial({ color: '#26231f', roughness: 0.85 });
const RIM = new CylinderGeometry(0.955, 1, 1, 48);
const TIE = new TorusGeometry(1, 0.32, 10, 28);
const HOOP = new TorusGeometry(0.97, 0.035, 10, 48).rotateX(Math.PI / 2);

function makeBase(
  radius: number,
  color: string | undefined,
): { group: Group; ring: MeshStandardMaterial; height: number } {
  const group = new Group();
  const height = 0.055;
  const disc = new Mesh(RIM, DARK);
  disc.scale.set(radius, height, radius);
  disc.position.y = height / 2;
  const ring = new MeshStandardMaterial({
    color: new Color(color ?? '#8a8173'),
    roughness: 0.4,
    metalness: 0.15,
  });
  const hoop = new Mesh(HOOP, ring);
  hoop.scale.set(radius, radius * 0.8, radius);
  hoop.position.y = height;
  for (const m of [disc, hoop]) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return { group, ring, height };
}

// ------------------------------------------------------------------------------------ The figure

/** A humanoid figure can do a little more than others: change its pose, and hand out its parts for export. */
export interface HumanoidFigure extends Figure {
  look: HumanoidLook;
  setPose(pose: HumanoidLook['pose']): void;
  /** Jumps to the chosen pose at once, for pictures and exports. */
  settle(time?: number): void;
  sculpture: SculptMesh;
  face?: Mesh;
  /** Writes the middle of the head in world space and returns how high the head is, for close-ups. */
  headPoint(target: Vector3): number;
  /**
   * How far the figure reaches as it stands now, with everything it holds: up from the ground and out from the middle,
   * before the scale of its group. `height` is only the body. For cameras.
   */
  reach(): { top: number; radius: number };
}

/** The rest of the figure can flash and turn grey, so loose pieces have to follow. */
function flashing(skin: MeshStandardMaterial, figure: Pick<FigureUniforms, 'uFlash' | 'uFlashAmount' | 'uGrey'>) {
  patchMaterial(skin, {
    id: 'face:v1',
    uniforms: {
      uFlash: figure.uFlash,
      uFlashAmount: figure.uFlashAmount,
      uGrey: figure.uGrey,
    },
    fragment: [
      [
        '#include <common>',
        '$&\nuniform vec3 uFlash;\nuniform float uFlashAmount;\nuniform float uGrey;',
      ],
      [
        '#include <map_fragment>',
        '$&\ndiffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), uGrey );',
      ],
      [
        '#include <emissivemap_fragment>',
        '$&\ntotalEmissiveRadiance = mix( totalEmissiveRadiance, uFlash, uFlashAmount );',
      ],
    ],
  });
}

export function isHumanoid(figure: Figure): figure is HumanoidFigure {
  return 'sculpture' in figure;
}

export async function buildHumanoid(
  raw: unknown,
  options: FigureOptions = {},
  scale = 1,
): Promise<HumanoidFigure> {
  const look = completeLook(raw);
  const detail = options.detail ?? 'board';
  const solid = options.solid ?? false;
  const key = shapeKey(look, detail, solid);
  const built = await shapes.take(
    key,
    () => run(look, detail, solid),
    (b) => {
      geometryOf(b.data).dispose();
      dropStrands(b.strands);
      dropFur(b.fur);
      dropPlates(b.plates);
    },
  );
  const { data, rest, strands } = built;
  const size = detail === 'preview' ? 768 : 128;
  const faceKey = rest.face
    ? JSON.stringify([
        size,
        look.face,
        look.skin,
        look.head,
        look.hair.beard,
        look.hair.color,
        look.species,
      ])
    : '';
  const paint = rest.face
    ? await faces.take(
        faceKey,
        () => Promise.resolve(paintFace(look, rest.face!.map, size)),
        (t) => t?.dispose(),
      )
    : undefined;

  const material = createFigureMaterial();
  let skin: SkinUniforms | undefined;
  let made: FaceTextures | undefined;
  if (data.canon) {
    made = rest.eyes && !rest.eyes[0]?.dir ? paintRealFace(look, detail === 'preview' ? 1024 : 256) : undefined;
    const roots = new Color(look.hair.color);
    skin = {
      uBlink: { value: 0 },
      uMuscle: { value: new Float32Array(24) },
      uShake: { value: new Float32Array(72) },
      uFace: { value: made?.color ?? null },
      uFaceFine: { value: made?.gloss ?? null },
      uHasFace: { value: made ? 1 : 0 },
      uAge: { value: look.face.age },
      uCanon: { value: rest.frame.headH / 2.33 },
      uRoots: { value: roots },
      uScalp: { value: strands?.scalp ?? 0 },
      uShadow: { value: look.hair.beard === 'none' ? 0 : 0.8 },
      uUnder: { value: new Color(linenOf(look)) },
      uWear: { value: new Vector2(rest.under?.torso ? 1 : 0, rest.under?.hips ? 1 : 0) },
    };
    addSkin(material, skin);
  }
  const sculpture = makeMesh(data, material);
  const group = new Group();
  const inner = new Group();
  inner.add(sculpture.mesh);
  group.add(inner);

  const own: { dispose(): void }[] = [material];
  let face: Mesh | undefined;
  let blink: ((closed: boolean) => void) | undefined;
  const headAt = data.bones.find((b) => b.name === 'head')!.at;
  const g = paint ? faceGeometry(rest, headAt) : undefined;
  if (paint && g) {
    // Copies share the picture on the graphics card, but every figure blinks on its own.
    const map = paint.color.clone();
    const glow = paint.glow?.clone();
    const gloss = paint.gloss?.clone();
    const skin = new MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      roughness: gloss ? 1 : 0.5,
      ...(gloss ? { roughnessMap: gloss } : {}),
      ...(glow
        ? { emissive: new Color('#ffffff'), emissiveMap: glow, emissiveIntensity: 2.6 }
        : {}),
    });
    // The rest of the figure can flash and turn grey, so the face has to follow.
    flashing(skin, material.figure);
    face = new Mesh(g, skin);
    face.receiveShadow = true;
    face.renderOrder = 1;
    face.frustumCulled = false;
    sculpture.bones.head!.add(face);
    const textures = [map, glow, gloss].filter((t): t is Texture => t !== undefined);
    blink = (closed) => {
      for (const t of textures) t.offset.set(closed ? 0.5 : 0, 0);
    };
    own.push(g, skin, ...textures);
  }

  if (made) own.push(made);
  const lids: { mesh: Mesh; shut: number }[] = [];
  const eyes = (rest.eyes ?? []).map(({ at, r, dir, tilt = 0, up = 0.5, low = 0.4, lid }, i) => {
    const eye = makeEye(look, i as 0 | 1, material.figure as unknown as EyeFlash, dir !== undefined);
    eye.position.set(at[0] - headAt[0], at[1] - headAt[1], at[2] - headAt[2]);
    eye.scale.setScalar(r);
    if (dir) {
      eye.up.set(0, 1, 0);
      eye.lookAt(eye.position.x + dir[0], eye.position.y + dir[1], eye.position.z + dir[2]);
      eye.rotateZ(tilt);
      const skin = new MeshStandardMaterial({ color: lid ?? look.skin.color, roughness: 0.46 });
      flashing(skin, material.figure);
      for (const [from, to] of [[up, 1.9], [-low, -1.5]] as const) {
        const { position, normal, index } = lidGeometry(from, to, true);
        const g = new BufferGeometry();
        g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
        g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
        g.setIndex(Array.from(index));
        const mesh = new Mesh(g, skin);
        mesh.castShadow = mesh.receiveShadow = true;
        eye.add(mesh);
        // They meet a little below the middle.
        lids.push({ mesh, shut: from + low * 0.6 });
        own.push(g);
      }
      own.push(skin);
    }
    sculpture.bones.head!.add(eye);
    own.push(eye.material);
    return eye;
  });
  let locks: Hair | undefined;
  const chest = data.bones.find((b) => b.name === 'chest')!.at;
  if (strands) {
    locks = makeHair(strands, headAt, chest, material.figure);
    sculpture.bones.head!.add(locks.mesh);
    own.push(locks);
    for (const { at, along, r } of strands.ties) {
      const tie = new Mesh(TIE, new MeshStandardMaterial({ color: look.outfit.second, roughness: 0.7 }));
      tie.position.set(at[0] - headAt[0], at[1] - headAt[1], at[2] - headAt[2]);
      tie.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(...along));
      tie.scale.setScalar(r);
      tie.castShadow = true;
      sculpture.bones.head!.add(tie);
      own.push(tie.material);
    }
  }
  if (built.fur) {
    const fur = makeFur(built.fur, sculpture.mesh, material.figure);
    inner.add(fur.mesh);
    own.push(fur);
  }
  if (built.plates) {
    const plates = makePlates(built.plates, sculpture.mesh, material.figure, 0.4);
    inner.add(plates.mesh);
    own.push(plates);
  }
  const flex = skin && makeFlex(sculpture.bones, data.bones, rest.frame.armDir, rest.frame.headH / 2.33, look.body.muscle, 0.6 + 0.6 * clamp(look.body.belly), skin.uMuscle.value, skin.uShake.value);
  /** Everything soft follows the bones: muscles and hair. */
  const comb = (delta: number) => {
    flex?.update(delta);
    locks?.follow(sculpture.bones.head!, sculpture.bones.chest!, delta);
  };
  if (skin && eyes.length) {
    const { uBlink } = skin;
    blink = (closed) => {
      uBlink.value = closed ? 1 : 0;
      for (const l of lids) l.mesh.rotation.x = closed ? l.shut : 0;
      if (locks) locks.blink.value = uBlink.value;
    };
  }

  const T = scale;
  const base = options.base ? makeBase(rest.radius * 1.12, options.ringColor) : undefined;
  if (base) {
    group.add(base.group);
    inner.position.y = base.height;
    own.push(base.ring);
  }
  group.scale.setScalar(T);

  const rig = new Rig(
    sculpture.bones,
    rest.frame,
    rest.carry,
    rest.chains,
    data.bones,
    look.seed,
    look.extras.wings === 'insect' || look.extras.wings === 'butterfly',
  );
  rig.pose(look.pose);
  rig.settle();
  comb(0);

  let nextBlink = 1 + (look.seed % 7) * 0.6;
  let shut = false;
  let grey = 0;
  let disposed = false;
  return {
    group,
    look,
    sculpture,
    ...(face ? { face } : {}),
    height: (rest.height + (base?.height ?? 0)) * T,
    radius: rest.radius * 1.12 * T,
    play: (animation, o) => rig.play(animation, o),
    setPose: (pose) => rig.pose(pose),
    settle: (time) => {
      rig.settle(time);
      comb(0);
      blink?.(false);
    },
    headPoint(target) {
      const { skull, headH } = rest.frame;
      const bone = sculpture.bones.head!;
      bone.updateWorldMatrix(true, false);
      target
        .set(skull[0] - headAt[0], skull[1] - headAt[1], skull[2] - headAt[2])
        .applyMatrix4(bone.matrixWorld);
      return headH * bone.getWorldScale(new Vector3()).y;
    },
    reach() {
      const { mesh } = sculpture;
      const points = mesh.geometry.getAttribute('position');
      const at = new Vector3();
      let top = 0;
      let radius = 0;
      // Tails, wings and capes may run out of the picture a little. The hero should not get small because of them.
      const joints = mesh.geometry.getAttribute('skinIndex');
      const trailing = data.bones.map((b) => (/^(tail|wing|cape)/.test(b.name) ? 0.6 : 1));
      mesh.updateWorldMatrix(true, true);
      // Every seventh point is close enough, and quick.
      for (let i = 0; i < points.count; i += 7) {
        mesh.applyBoneTransform(i, at.fromBufferAttribute(points, i));
        top = Math.max(top, at.y);
        radius = Math.max(radius, Math.hypot(at.x, at.z) * trailing[joints.getX(i)]!);
      }
      return { top, radius };
    },
    update(delta, time) {
      if (disposed) return;
      rig.update(delta, time);
      comb(delta);
      material.figure.uFlashAmount.value = rig.flash * rig.flash * 0.7;
      const to = rig.down ? 0.55 : 0;
      if (Math.abs(to - grey) > 0.002) {
        grey += (to - grey) * Math.min(1, delta * 2);
        material.figure.uGrey.value = grey;
      }
      if (blink) {
        nextBlink -= delta;
        const closed = rig.down || rig.flash > 0.3 || nextBlink < 0.13;
        if (closed !== shut) {
          shut = closed;
          blink(closed);
        }
        if (nextBlink < 0) nextBlink = 2.2 + ((time * 7.3) % 3.4);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      sculpture.mesh.skeleton.dispose();
      for (const o of own) o.dispose();
      shapes.give(key);
      if (faceKey) faces.give(faceKey);
    },
  };
}

export const humanoidBuilder: FigureBuilder = {
  id: 'humanoid',
  build: (spec: FigureSpec, options: FigureOptions) =>
    buildHumanoid(spec.params, options, spec.scale ?? 1),
};

/** The spec that a character or a saved token keeps. */
export function figureSpec(look: HumanoidLook, scale?: number): FigureSpec {
  return {
    builder: 'humanoid',
    params: look as unknown as Record<string, unknown>,
    ...(scale ? { scale } : {}),
  };
}
