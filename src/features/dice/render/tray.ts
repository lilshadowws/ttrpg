/** Builds a tray from its design: floor, rim, ornaments, light and air. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RGBAFormat,
  SphereGeometry,
  SpotLight,
  TorusGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import { seeded } from '@/core/random';
import {
  createMotes,
  createSurface,
  grassField,
  patchMaterial,
  pebbles,
  surface,
  type MoodName,
  type MoteKind,
  type Motes,
  type PlanarReflection,
  type Stage,
  type SurfaceName,
  type SurfaceOptions,
  type Grade,
} from '@/three';
import { arenaFor, rimHeight, rimWidth, trayOutline, type P2 } from '../design/trayShapes';
import type { AirId, FloorId, MoodId, RimId, TrayDesign } from '../design/types';
import { skeleton } from '../geometry/dieMesh';
import { insideArena, type Arena } from '../physics/throw';
import { emblemFor, runeOrder, runeStrip } from './emblem';
import { SPREAD } from './print';
import { bandProfile, cornerPlaces, piece, placesAlong, rimProfile, rope, sweep } from './sweep';
import { dressFloor, type FloorExtras } from './trayFloor';

export interface TrayModel {
  design: TrayDesign;
  group: Group;
  arena: Arena;
  /** A die has landed here. */
  ring(x: number, z: number, strength: number, color?: string): void;
  update(delta: number, time: number): void;
  dispose(): void;
  /** Average colour of the lit floor, for looking through clear dice. */
  ground: Color;
}

/** Light and colour grade of each mood. The trays use the moods of the shared 3D stage. */
export const STAGE_MOODS: Record<
  MoodId,
  {
    mood: MoodName;
    beam: string;
    power: number;
    from: [number, number, number];
    /** Times the usual exposure: dice have to be easy to read. */
    bright: number;
    /** A plain lamp over the tray where it is dark, so that dice keep their own colours. */
    lamp: number;
    /** Where the mood's own colour grade would drown the colours of the dice. */
    grade?: Partial<Grade>;
  }
> = {
  hearth: { mood: 'tavern', beam: '#ffb978', power: 1, from: [-9, 17, -9], bright: 1.4, lamp: 9 },
  daylight: { mood: 'day', beam: '#fff2d0', power: 1.1, from: [10, 19, -8], bright: 1, lamp: 0 },
  moon: { mood: 'moonlight', beam: '#a9c4ff', power: 1.1, from: [-9, 19, -8], bright: 1.35, lamp: 24 },
  twilight: { mood: 'twilight', beam: '#ffb08a', power: 1, from: [-12, 14, -7], bright: 1.15, lamp: 15 },
  arcane: { mood: 'astral', beam: '#c9a4ff', power: 1.1, from: [14, 15.5, -7], bright: 1.25, lamp: 30 },
  forest: { mood: 'forest', beam: '#f3f0b8', power: 1.2, from: [8, 19, -9], bright: 1.2, lamp: 10 },
  inferno: { mood: 'volcano', beam: '#ff8a4a', power: 1, from: [9, 16, -10], bright: 1.25, lamp: 24, grade: { temperature: 0.1, contrast: 1.06, shadowAmount: 0.12, vignette: 0.32 } },
  frost: { mood: 'snow', beam: '#e2f1ff', power: 0.65, from: [-10, 18, -8], bright: 1, lamp: 0 },
};

interface FloorPlan {
  surface: SurfaceName;
  /** Units one texture tile covers. Dice are about 2 units across. */
  tile: number;
  /** Roughness when dull and when it shines. */
  rough: [number, number];
  mirror: boolean;
  relief?: number;
  options?: SurfaceOptions;
  /** Brightness of the floor, for clear dice. */
  light: number;
}

const FLOORS: Record<FloorId, FloorPlan> = {
  felt: { surface: 'felt', tile: 3.2, rough: [1, 0.8], mirror: false, light: 0.7 },
  velvet: { surface: 'velvet', tile: 3, rough: [1, 0.7], mirror: false, light: 0.55 },
  leather: { surface: 'leather', tile: 2.6, rough: [1.1, 0.42], mirror: true, light: 0.6 },
  wood: { surface: 'planks', tile: 7, rough: [1.1, 0.3], mirror: true, light: 0.5 },
  parchment: { surface: 'parchment', tile: 9, rough: [1, 0.6], mirror: false, light: 0.9 },
  stone: { surface: 'flagstone', tile: 8, rough: [1.05, 0.38], mirror: true, light: 0.45 },
  marble: { surface: 'marble', tile: 11, rough: [1.8, 0.35], mirror: true, light: 0.8 },
  obsidian: { surface: 'obsidian', tile: 9, rough: [2.4, 0.4], mirror: true, light: 0.12 },
  metal: { surface: 'iron', tile: 4, rough: [1.1, 0.4], mirror: true, light: 0.35 },
  grass: { surface: 'grass', tile: 6, rough: [1, 1], mirror: false, light: 0.45 },
  sand: { surface: 'sand', tile: 6.5, rough: [1, 0.9], mirror: false, light: 0.8 },
  ice: { surface: 'ice', tile: 9, rough: [1.6, 0.35], mirror: true, light: 0.8 },
  water: { surface: 'water', tile: 9, rough: [1, 0.3], mirror: true, relief: 0.8, light: 0.2 },
  lava: { surface: 'lava', tile: 8, rough: [1, 0.8], mirror: false, light: 0.9 },
  stars: { surface: 'plain', tile: 6, rough: [0.5, 0.05], mirror: true, light: 0.15 },
};
/** These surfaces are white and take the full colour. The others are only shaded by it. */
const TINTED = new Set<FloorId>(['felt', 'velvet', 'leather']);

const RIMS: Record<RimId, { surface: SurfaceName; tile: number; rough: number; soft: boolean; tinted: boolean; options?: SurfaceOptions }> = {
  wood: { surface: 'wood', tile: 4.4, rough: 0.9, soft: false, tinted: false },
  metal: { surface: 'steel', tile: 2.4, rough: 0.9, soft: false, tinted: true },
  leather: { surface: 'leather', tile: 1.7, rough: 0.9, soft: true, tinted: true },
  stone: { surface: 'stone', tile: 4, rough: 1, soft: false, tinted: false },
  marble: { surface: 'marble', tile: 6, rough: 1, soft: false, tinted: false },
  bone: { surface: 'bone', tile: 2.4, rough: 0.8, soft: true, tinted: false },
  crystal: { surface: 'crystal', tile: 2.6, rough: 0.6, soft: false, tinted: true },
};

const AIRS: Partial<Record<AirId, { kind: MoteKind; count: number; color?: string; brightness?: number; /** Times the usual size. */ dot?: number }>> = {
  dust: { kind: 'dust', count: 320 },
  embers: { kind: 'embers', count: 110, brightness: 3, dot: 0.75 },
  fireflies: { kind: 'fireflies', count: 34, brightness: 2.4, dot: 0.6 },
  snow: { kind: 'snow', count: 620 },
  petals: { kind: 'snow', count: 170, color: '#ffb3cf', dot: 1.6 },
  stars: { kind: 'magic', count: 170, brightness: 2.6, dot: 0.7 },
};

/** Shades of a surface that has its own colours: light tones keep it, dark ones darken it. */
function shade(color: string, base: string, amount = 1): Color {
  const wanted = new Color(color);
  const own = new Color(base);
  const k = (a: number, b: number) => Math.min(2.4, Math.max(0.02, a / Math.max(b, 0.03)));
  return new Color(1, 1, 1).lerp(new Color(k(wanted.r, own.r), k(wanted.g, own.g), k(wanted.b, own.b)), amount);
}
/** Average colours of the surfaces that are not white. */
const OWN: Partial<Record<SurfaceName, string>> = {
  planks: '#85603c', parchment: '#dcc697', flagstone: '#77716a', marble: '#d8d1c7', obsidian: '#24222b', iron: '#7c7f86', grass: '#587a34',
  sand: '#d3b07a', ice: '#aed3e6', water: '#1a4c57', lava: '#3a231c', wood: '#663a1f', stone: '#78746d', bone: '#dccfae', steel: '#c4c9d0', plain: '#ffffff',
};

export interface TrayOptions {
  /** Puts the tray on a table that runs to the horizon. Off for a tray that floats over the page. */
  table: boolean;
}

export async function buildTray(stage: Stage, design: TrayDesign, options: TrayOptions): Promise<TrayModel> {
  const { quality } = stage;
  const outline = trayOutline(design.shape, design.size, true);
  const arena = arenaFor(design);
  const height = rimHeight(design);
  const width = rimWidth(design);
  const group = new Group();
  const owned: { dispose(): void }[] = [];
  const updates: ((delta: number, time: number) => void)[] = [];
  const own = <T extends { dispose(): void }>(thing: T): T => {
    owned.push(thing);
    return thing;
  };
  const add = (geometry: BufferGeometry, material: Material, shadow = true): Mesh => {
    const mesh = new Mesh(own(geometry), material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const metalColor = design.trim ?? '#d8b25a';
  const metal = (rough = 0.7, color = metalColor) =>
    own(createSurface('steel', { mapping: 'triplanar', tileSize: 1.6, color: shade(color, OWN.steel!), roughness: rough }));

  /* ------------------------------------------------------------------------------------------ floor */
  const plan = FLOORS[design.floor] ?? FLOORS.felt;
  const tint = TINTED.has(design.floor) ? new Color(design.floorColor) : shade(design.floorColor, OWN[plan.surface] ?? '#ffffff', design.floor === 'stars' ? 1 : 0.85);
  const floorMaterial = own(
    createSurface(plan.surface, {
      mapping: 'world',
      tileSize: plan.tile,
      color: tint,
      roughness: plan.rough[0] + (plan.rough[1] - plan.rough[0]) * design.shine,
      relief: plan.relief,
      ...(design.floor === 'lava' ? { emissive: design.floorAccent, emissiveIntensity: 5 } : {}),
      ...plan.options,
    }),
  );
  const blank = own(new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat));
  blank.needsUpdate = true;
  let reach = Infinity;
  for (let a = 0; a < 48; a++) {
    // How far a circle around the middle can grow before it meets the rim.
    const [x, z] = [Math.cos((a / 48) * Math.PI * 2), Math.sin((a / 48) * Math.PI * 2)];
    let r = 0.5;
    while (r < 20 && insideArena(arena, x * r, z * r) > 1.1) r += 0.1;
    reach = Math.min(reach, r);
  }
  const extras: FloorExtras = dressFloor(floorMaterial, design, await emblemFor(design), reach * (0.45 + design.emblemSize * 0.55), blank);
  const floor = add(floorGeometry(outline), floorMaterial, false);
  let mirror: PlanarReflection | null = null;
  if (plan.mirror && design.shine > 0.12) {
    mirror = stage.addReflection(floor, { height: 0, strength: Math.min(1, design.shine * 1.25), distortion: design.floor === 'water' ? 0.6 : 0.2 });
  }
  if (design.floor === 'lava') {
    updates.push((_, time) => {
      floorMaterial.emissiveIntensity = 4.2 + Math.sin(time * 0.7) * 0.9 + Math.sin(time * 1.9) * 0.35;
    });
  }
  if (design.floor === 'grass' || design.floor === 'sand') {
    const box = { minX: -11 * design.size, maxX: 11 * design.size, minZ: -9 * design.size, maxZ: 9 * design.size, seed: 7 };
    const mask = (x: number, z: number) => {
      const room = insideArena(arena, x, z);
      return room < 0.25 ? 0 : design.floor === 'grass' ? 0.95 : room < 1.3 ? 0.4 : 0.02;
    };
    const cover =
      design.floor === 'grass'
        ? grassField({ ...box, density: 9 * quality.density, mask, scale: [1.1, 1.9], colors: [tone(design.floorColor, 0.75), design.floorColor, tone(design.floorColor, 1.3)] })
        : pebbles({ ...box, density: 1.6 * quality.density, mask, scale: [0.6, 1.5] });
    cover.castShadow = false;
    group.add(cover);
  }

  /* -------------------------------------------------------------------------------------------- rim */
  const r = RIMS[design.rim] ?? RIMS.wood;
  const rimMaterial = own(
    createSurface(r.surface, {
      mapping: 'uv',
      roughness: r.rough,
      color: r.tinted ? (r.surface === 'steel' ? shade(design.rimColor, OWN.steel!) : design.rimColor) : shade(design.rimColor, OWN[r.surface] ?? '#ffffff', 0.9),
      ...(design.rim === 'crystal' ? { emissive: design.rimColor, emissiveIntensity: 0.35 } : {}),
      ...r.options,
    }),
  );
  add(sweep(outline, rimProfile(width, height, r.soft), r.tile), rimMaterial);
  const top = height + 0.012;
  if (design.trim && !r.soft && design.ornament !== 'rope') {
    const line = metal(0.55);
    const middle = design.ornament === 'runes' || design.ornament === 'gems' || design.ornament === 'studs';
    const bands: [number, number][] = middle ? [[width * 0.16, width * 0.16 + 0.07], [width * 0.84 - 0.07, width * 0.84]] : [[width * 0.24, width * 0.24 + 0.1]];
    for (const [a, b] of bands) add(sweep(outline, bandProfile(a, b, top + 0.012), 1), line);
  }
  // A foot under the rim, so that the tray looks heavy.
  add(sweep(outline, rimProfile(width + 0.34, 0.26, false, 1.3).map((p) => ({ ...p, out: p.out - 0.12 })), r.tile), rimMaterial);

  /* -------------------------------------------------------------------------------------- ornaments */
  await decorate({ design, group, outline, height, width, stage, own, add, metal, updates });

  /* ------------------------------------------------------------------------------- table and light */
  const moodPlan = STAGE_MOODS[design.mood] ?? STAGE_MOODS.hearth;
  stage.setMood(moodPlan.mood);
  stage.setGrade(stage.grade, { exposure: stage.grade.exposure * moodPlan.bright, ...moodPlan.grade });
  if (options.table) {
    const table = add(
      new PlaneGeometry(150, 150).rotateX(-Math.PI / 2),
      surface('planks', { mapping: 'world', tileSize: 10, color: '#8a7668', roughness: 0.92 }),
      false,
    );
    table.position.y = -1.1;
  }
  let beam: SpotLight | null = null;
  if (design.shafts > 0.02) {
    const visible = quality.volumetricSteps > 0;
    beam = new SpotLight(moodPlan.beam, 900 * moodPlan.power * (0.35 + design.shafts * 0.65), 60, 0.36, 0.75, 2);
    beam.position.set(...moodPlan.from);
    beam.target.position.set(0.5, 0, 0);
    group.add(beam, beam.target);
    // Without volumetric light it still lights the tray, so that it looks as bright on every machine.
    if (visible) {
      beam.castShadow = true;
      beam.shadow.mapSize.setScalar(quality.level === 'medium' ? 512 : 1024);
      beam.shadow.camera.near = 4;
      beam.shadow.camera.far = 40;
      beam.shadow.bias = -0.0006;
      beam.shadow.normalBias = 0.03;
      stage.addBeam(beam, { strength: 0.25 + design.shafts * 0.9, haze: 0.65, forward: 0.35 });
    }
  }
  const air = AIRS[design.air];
  let motes: Motes | null = null;
  if (air) {
    motes = createMotes({ kind: air.kind, count: Math.round(air.count * Math.max(0.35, quality.density)), size: [22, 9, 17], color: air.color, brightness: air.brightness });
    motes.material.uniforms.dot.value *= air.dot ?? 1;
    group.add(motes);
  }
  updates.push((delta, time) => {
    extras.update(delta, time);
    motes?.update(time);
  });

  const ground = (TINTED.has(design.floor) ? tint.clone() : new Color(design.floorColor)).multiplyScalar(plan.light);
  stage.scene.add(group);

  return {
    design,
    group,
    arena,
    ground,
    ring: extras.ring,
    update(delta, time) {
      for (const update of updates) update(delta, time);
    },
    dispose() {
      if (mirror) stage.removeReflection(mirror);
      if (beam) {
        stage.volumetrics.remove(beam);
        beam.shadow.map?.depthTexture?.dispose();
        beam.shadow.map?.dispose();
        beam.dispose();
      }
      group.traverse((object) => {
        const light = object as PointLight;
        if (light.isPointLight) stage.volumetrics.remove(light);
        if (object instanceof InstancedMesh) object.dispose();
      });
      motes?.dispose();
      stage.scene.remove(group);
      for (const thing of owned) thing.dispose();
    },
  };
}

const tone = (color: string, by: number) => `#${new Color(color).multiplyScalar(by).getHexString()}`;

/** The floor in pieces that know how far they are from the rim. */
function floorGeometry(outline: readonly P2[]): BufferGeometry {
  const position: number[] = [];
  const edge: number[] = [];
  const index: number[] = [];
  for (const quad of skeleton(outline.map(([x, z]) => [x, -z] as [number, number]))) {
    const start = edge.length;
    for (const p of quad) {
      position.push(p.x, 0, -p.y);
      edge.push(p.d);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const geometry = new BufferGeometry();
  const n = edge.length;
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => position[Math.floor(i / 2) * 3 + (i % 2) * 2] / 8), 2));
  geometry.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 1));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/* ------------------------------------------------------------------------------------------ ornaments */

interface Workshop {
  design: TrayDesign;
  group: Group;
  outline: P2[];
  height: number;
  width: number;
  stage: Stage;
  own<T extends { dispose(): void }>(thing: T): T;
  add(geometry: BufferGeometry, material: Material, shadow?: boolean): Mesh;
  metal(rough?: number, color?: string): MeshStandardMaterial;
  updates: ((delta: number, time: number) => void)[];
}

const helper = new Object3D();

function many(w: Workshop, geometry: BufferGeometry, material: Material, places: Matrix4[]): InstancedMesh {
  const mesh = new InstancedMesh(w.own(geometry), material, Math.max(1, places.length));
  places.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.count = places.length;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  w.group.add(mesh);
  return mesh;
}

function at(x: number, y: number, z: number, turn = 0, scale = 1, tilt = 0, roll = 0): Matrix4 {
  helper.position.set(x, y, z);
  helper.rotation.set(tilt, turn, roll, 'YXZ');
  helper.scale.setScalar(scale);
  helper.updateMatrix();
  return helper.matrix.clone();
}

async function decorate(w: Workshop) {
  const { design, outline, height, width } = w;
  const color = design.ornamentColor;
  const middle = width / 2;
  switch (design.ornament) {
    case 'corners': {
      const metal = w.metal(0.62, color);
      const profile = rimProfile(width + 0.14, height + 0.09, RIMS[design.rim].soft).map((p) => ({ ...p, out: p.out - 0.07, up: p.up }));
      const places = cornerPlaces(outline, middle);
      for (const place of places) w.add(sweep(piece(outline, place.index, 1.25), profile, 1.6, false), metal);
      many(w, new SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), w.metal(0.4, color), places.map((p) => at(p.x, height + 0.07, p.z)));
      break;
    }
    case 'studs': {
      const places = placesAlong(outline, middle, 1.15, 0.5);
      many(w, new SphereGeometry(Math.min(0.2, width * 0.2), 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), w.metal(0.45, color), places.map((p) => at(p.x, height - 0.01, p.z)));
      break;
    }
    case 'gems': {
      const places = placesAlong(outline, middle, 3.1, 0.5);
      const r = Math.min(0.42, width * 0.32);
      const gem = w.own(createSurface('crystal', { mapping: 'triplanar', tileSize: 3, color, emissive: color, emissiveIntensity: 0.7, roughness: 0.35 }));
      gem.flatShading = true;
      many(w, new CylinderGeometry(r * 0.62, r, r * 0.55, 8).translate(0, r * 0.2, 0), gem, places.map((p) => at(p.x, height, p.z, p.turn)));
      many(w, new TorusGeometry(r * 1.03, r * 0.17, 8, 24).rotateX(Math.PI / 2), w.metal(0.5), places.map((p) => at(p.x, height + 0.02, p.z)));
      break;
    }
    case 'runes':
      await runeRing(w, middle);
      break;
    case 'rope': {
      const rough = w.own(createSurface('linen', { mapping: 'uv', color, roughness: 1 }));
      w.add(rope(outline, middle, height + 0.1, Math.min(0.42, width * 0.36)), rough);
      break;
    }
    case 'candles':
      candles(w, middle);
      break;
    case 'crystals':
      crystalClusters(w, middle);
      break;
    case 'none':
      break;
  }
}

async function runeRing(w: Workshop, middle: number) {
  const { texture, count: letters } = await runeStrip();
  const places = placesAlong(w.outline, middle, 1.25, 0.5);
  const order = runeOrder(places.length, letters, 41);
  const size = Math.min(1.05, w.width * 0.72);
  const geometry = new PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  geometry.setAttribute('aRune', new InstancedBufferAttribute(Float32Array.from(order.map((o, i) => o + i / places.length / 1.01)), 1));
  const time = { value: 0 };
  const material = w.own(new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, color: new Color(w.design.ornamentColor).multiplyScalar(2.6) }));
  patchMaterial(material, {
    id: `runes:${letters}`,
    uniforms: { runeMap: { value: texture }, runeTime: time },
    vertex: [
      ['#include <common>', '$&\nattribute float aRune;\nvarying vec3 vRune;'],
      ['#include <begin_vertex>', '$&\nvRune = vec3( uv.x, 1.0 - uv.y, aRune );'],
    ],
    fragment: [
      ['#include <common>', '$&\nvarying vec3 vRune;\nuniform sampler2D runeMap;\nuniform float runeTime;'],
      [
        '#include <color_fragment>',
        `$&
        {
          float letter = floor( vRune.z + 0.001 );
          float phase = fract( vRune.z ) * 6.2832;
          float d = ( texture2D( runeMap, vec2( ( letter + clamp( vRune.x, 0.01, 0.99 ) ) / ${letters}.0, vRune.y ) ).r - 0.5 ) * ${SPREAD.toFixed(2)};
          float soft = fwidth( vRune.x );
          float ink = smoothstep( - soft, soft, d );
          float wave = 0.55 + 0.45 * sin( runeTime * 1.3 - phase * 3.0 );
          diffuseColor.rgb *= 0.55 + 0.75 * wave;
          diffuseColor.a = max( ink, exp( min( d, 0.0 ) * 42.0 ) * 0.2 );
        }`,
      ],
    ],
  });
  const mesh = many(w, geometry, material, places.map((p) => at(p.x, w.height + 0.02, p.z, p.turn)));
  mesh.castShadow = mesh.receiveShadow = false;
  w.updates.push((_, now) => {
    time.value = now;
  });
}

function candles(w: Workshop, middle: number) {
  const random = seeded(23);
  const places = cornerPlaces(w.outline, middle).flatMap((p) => {
    // Three candles of different height at every corner of the tray.
    const spots: { x: number; z: number; h: number; r: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const a = p.turn + (i - 1) * 2.2;
      const d = i === 1 ? 0 : 0.55;
      spots.push({ x: p.x + Math.cos(a) * d, z: p.z - Math.sin(a) * d, h: i === 1 ? 1.5 + random() * 0.7 : 0.6 + random() * 0.7, r: i === 1 ? 0.3 : 0.24 });
    }
    return spots;
  });
  const wax = w.own(createSurface('plain', { color: '#f1e2c0', roughness: 0.55, mapping: 'triplanar', emissive: '#ff9b45', emissiveIntensity: 0.09 }));
  const body = new LatheGeometry([new Vector2(0, 1), new Vector2(0.55, 0.985), new Vector2(0.82, 1.02), new Vector2(1, 0.97), new Vector2(1.03, 0.6), new Vector2(1, 0.3), new Vector2(1.12, 0.02), new Vector2(1.3, 0)].reverse(), 20);
  const stretch = (s: { x: number; z: number; h: number; r: number }) =>
    new Matrix4().compose(new Vector3(s.x, w.height - 0.02, s.z), new Quaternion(), new Vector3(s.r, s.h, s.r));
  many(w, body, wax, places.map(stretch));
  many(w, new CylinderGeometry(0.022, 0.028, 0.16, 6).translate(0, 0.07, 0), w.own(new MeshStandardMaterial({ color: '#1c120c', roughness: 1 })), places.map((s) => at(s.x, w.height + s.h - 0.02, s.z)));
  const flame = w.own(new MeshBasicMaterial({ color: new Color(w.design.ornamentColor).lerp(new Color('#ffd9a0'), 0.45).multiplyScalar(7), toneMapped: false }));
  const drop = new LatheGeometry([new Vector2(0, 0), new Vector2(0.06, 0.05), new Vector2(0.085, 0.12), new Vector2(0.06, 0.24), new Vector2(0.02, 0.36), new Vector2(0, 0.42)], 10);
  const flames = many(w, drop, flame, places.map((s) => at(s.x, w.height + s.h + 0.05, s.z)));
  flames.castShadow = flames.receiveShadow = false;
  flames.instanceMatrix.setUsage(DynamicDrawUsage);
  const lights: PointLight[] = [];
  const count = w.stage.quality.level === 'low' ? 0 : w.stage.quality.level === 'medium' ? 2 : 4;
  const tall = places.filter((_, i) => i % 3 === 1);
  const step = Math.max(1, tall.length / Math.max(1, count));
  for (let i = 0; i < Math.min(count, tall.length); i++) {
    const s = tall[Math.floor(i * step)];
    const light = new PointLight(new Color(w.design.ornamentColor).lerp(new Color('#ffb066'), 0.4), 26, 16, 2);
    light.position.set(s.x, w.height + s.h + 0.35, s.z);
    w.group.add(light);
    w.stage.addGlow(light, 0.5);
    lights.push(light);
  }
  w.updates.push((_, time) => {
    places.forEach((s, i) => {
      const f = 1 + Math.sin(time * 9 + i * 2.1) * 0.09 + Math.sin(time * 23 + i * 5.3) * 0.06;
      flames.setMatrixAt(i, at(s.x, w.height + s.h + 0.05, s.z, 0, f, Math.sin(time * 2.3 + i) * 0.09, Math.cos(time * 1.7 + i * 1.7) * 0.09));
    });
    flames.instanceMatrix.needsUpdate = true;
    lights.forEach((light, i) => {
      light.intensity = 26 * (1 + Math.sin(time * 11 + i * 4) * 0.08 + Math.sin(time * 5.3 + i * 9) * 0.07);
    });
  });
}

function crystalClusters(w: Workshop, middle: number) {
  const random = seeded(77);
  const places: Matrix4[] = [];
  for (const p of cornerPlaces(w.outline, middle)) {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + random();
      const lean = i === 0 ? 0.08 : 0.35 + random() * 0.45;
      const size = i === 0 ? 1.5 + random() * 0.4 : 0.55 + random() * 0.65;
      const d = i === 0 ? 0 : 0.28;
      places.push(at(p.x + Math.sin(a) * d, w.height - 0.12, p.z + Math.cos(a) * d, a, size, lean));
    }
  }
  const { ornamentColor } = w.design;
  const glass = w.own(createSurface('crystal', { mapping: 'triplanar', tileSize: 2.4, color: ornamentColor, emissive: ornamentColor, emissiveIntensity: 0.85, roughness: 0.4 }));
  glass.flatShading = true;
  const shaft = new CylinderGeometry(0.2, 0.26, 0.9, 6).translate(0, 0.45, 0);
  const tip = new ConeGeometry(0.2, 0.34, 6).translate(0, 1.07, 0);
  many(w, shaft, glass, places);
  many(w, tip, glass, places);
  if (w.stage.quality.level !== 'low') {
    const [first, , third] = cornerPlaces(w.outline, middle);
    for (const p of [first, third]) {
      if (!p) continue;
      const light = new PointLight(ornamentColor, 16, 11, 2);
      light.position.set(p.x * 0.94, w.height + 1.3, p.z * 0.94);
      w.group.add(light);
      w.stage.addGlow(light, 0.35);
    }
  }
}
