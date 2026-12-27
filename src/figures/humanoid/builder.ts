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
  geometryOf,
  makeMesh,
  sculpt,
  type SculptData,
  type SculptMesh,
} from '../sculpt';
import type { Figure, FigureBuilder, FigureOptions, FigureSpec } from '../types';
import { Rig } from './animate';
import { type FaceTextures, paintFace, paintRealFace } from './face';
import { type EyeFlash, makeEye } from './real/eyes';
import { addSkin, type SkinUniforms } from './real/skinMaterial';
import { type Detail, humanoidRecipe, type Recipe } from './recipe';
import { loadBody } from './real/data';
import { completeLook } from './species';
import type { HumanoidLook } from './types';

type Rest = Omit<Recipe, 'input'>;
interface Built {
  data: SculptData;
  rest: Rest;
}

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
      event: MessageEvent<{ id: number; data?: SculptData; rest?: Rest; error?: string }>,
    ) => {
      const { id, data, rest, error } = event.data;
      const job = waiting.get(id);
      waiting.delete(id);
      if (data && rest) job?.resolve({ data, rest });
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

async function sculptHere(look: HumanoidLook, detail: Detail): Promise<Built> {
  const { input, ...rest } = humanoidRecipe(look, detail, await loadBody().catch(() => undefined));
  return { data: sculpt(input), rest };
}

async function run(look: HumanoidLook, detail: Detail): Promise<Built> {
  const w = getWorker();
  if (!w) return sculptHere(look, detail);
  const id = ++jobs;
  try {
    return await new Promise<Built>((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      w.postMessage({ id, look, detail });
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'worker') return sculptHere(look, detail);
    throw error;
  }
}

// ------------------------------------------------------------------------------------ Shared results

/** Faces are painted, so most changes to a face do not need a new shape. */
function shapeKey(look: HumanoidLook, detail: Detail): string {
  const { face, ...rest } = look;
  const painted =
    look.head.shape === 'human' || look.head.shape === 'shade' || look.head.shape === 'mushroom';
  return JSON.stringify([
    detail,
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
  const key = shapeKey(look, detail);
  const built = await shapes.take(
    key,
    () => run(look, detail),
    (b) => geometryOf(b.data).dispose(),
  );
  const { data, rest } = built;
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
    made = rest.eyes ? paintRealFace(look, detail === 'preview' ? 1024 : 256) : undefined;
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
      uScalp: { value: 0 },
      uShadow: { value: look.hair.beard === 'none' ? 0 : 0.8 },
      uUnder: { value: new Color('#d9cfbd') },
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
    patchMaterial(skin, {
      id: 'face:v1',
      uniforms: {
        uFlash: material.figure.uFlash,
        uFlashAmount: material.figure.uFlashAmount,
        uGrey: material.figure.uGrey,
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
  const eyes = (rest.eyes ?? []).map(({ at, r }, i) => {
    const eye = makeEye(look, i as 0 | 1, material.figure as unknown as EyeFlash);
    eye.position.set(at[0] - headAt[0], at[1] - headAt[1], at[2] - headAt[2]);
    eye.scale.setScalar(r);
    sculpture.bones.head!.add(eye);
    own.push(eye.material);
    return eye;
  });
  if (skin && eyes.length) {
    const { uBlink } = skin;
    blink = (closed) => (uBlink.value = closed ? 1 : 0);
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
      mesh.updateWorldMatrix(true, true);
      // Every seventh point is close enough, and quick.
      for (let i = 0; i < points.count; i += 7) {
        mesh.applyBoneTransform(i, at.fromBufferAttribute(points, i));
        top = Math.max(top, at.y);
        radius = Math.max(radius, Math.hypot(at.x, at.z));
      }
      return { top, radius };
    },
    update(delta, time) {
      if (disposed) return;
      rig.update(delta, time);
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
