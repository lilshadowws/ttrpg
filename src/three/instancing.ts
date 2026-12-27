import {
  BufferGeometry,
  Color,
  ConeGeometry,
  DodecahedronGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3,
  type ColorRepresentation,
  type Material,
  type Mesh,
} from 'three';
import { seeded } from '@/core/random';
import { patchMaterial } from './patch';
import { surface } from './surfaces';

/**
 * PROCEDURAL INSTANCING
 * Rules place thousands of copies of a shape, and the graphics card draws them in one go.
 */
export interface Placement {
  x: number;
  y: number;
  z: number;
  /** Turn around the upright axis, in radians. */
  turn: number;
  scale: number;
  /** Leaning, in radians. */
  tilt?: number;
  color?: ColorRepresentation;
}

export interface ScatterRules {
  /** Area on the ground, in units. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** How many per square unit. */
  density: number;
  seed: number;
  /** Chance from 0 to 1 at a place, for paths, clearings and shores. */
  mask?: (x: number, z: number) => number;
  /** Height of the ground at a place. */
  height?: (x: number, z: number) => number;
  scale?: [min: number, max: number];
  tilt?: number;
  /** Colours to vary between. */
  colors?: ColorRepresentation[];
  /** 0 stands in rows, 1 is fully scattered. Default 0.95. */
  jitter?: number;
}

/** Spreads places evenly but without a visible grid. The same rules always give the same result. */
export function scatter(rules: ScatterRules): Placement[] {
  const random = seeded(rules.seed);
  const cell = 1 / Math.sqrt(Math.max(rules.density, 1e-4));
  const { mask, height, scale = [0.8, 1.2], tilt = 0, colors, jitter = 0.95 } = rules;
  const result: Placement[] = [];
  const mix = new Color();
  for (let z = rules.minZ; z < rules.maxZ; z += cell) {
    for (let x = rules.minX; x < rules.maxX; x += cell) {
      const px = x + cell * (0.5 + (random() - 0.5) * jitter);
      const pz = z + cell * (0.5 + (random() - 0.5) * jitter);
      const [chance, turn, size, lean, tone] = [random(), random(), random(), random(), random()];
      if (px > rules.maxX || pz > rules.maxZ || (mask && chance > mask(px, pz))) continue;
      let color: string | undefined;
      if (colors?.length) {
        const at = tone * (colors.length - 1);
        const i = Math.min(Math.floor(at), colors.length - 2);
        color = `#${(colors.length === 1 ? mix.set(colors[0]) : mix.set(colors[i]).lerp(new Color(colors[i + 1]), at - i)).getHexString()}`;
      }
      result.push({
        x: px,
        y: height?.(px, pz) ?? 0,
        z: pz,
        turn: turn * Math.PI * 2,
        scale: scale[0] + (scale[1] - scale[0]) * size,
        tilt: tilt * lean,
        color,
      });
    }
  }
  return result;
}

const helper = new Object3D();

/** One shape at many places, drawn in one call. */
export function instanced(
  geometry: BufferGeometry,
  material: Material | Material[],
  places: readonly Placement[],
  options: { castShadow?: boolean; receiveShadow?: boolean; dynamic?: boolean } = {},
): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, Math.max(1, places.length));
  mesh.count = places.length;
  if (options.dynamic) mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  const color = new Color();
  places.forEach((place, i) => {
    helper.position.set(place.x, place.y, place.z);
    helper.rotation.set(place.tilt ?? 0, place.turn, 0, 'YXZ');
    helper.scale.setScalar(place.scale);
    helper.updateMatrix();
    mesh.setMatrixAt(i, helper.matrix);
    if (place.color !== undefined) mesh.setColorAt(i, color.set(place.color));
  });
  mesh.castShadow = options.castShadow ?? true;
  mesh.receiveShadow = options.receiveShadow ?? true;
  mesh.computeBoundingSphere();
  return mesh;
}

/**
 * Collects still meshes and turns every group that shares a shape and a material into one
 * instanced mesh. Good for walls, floors, furniture and anything else that repeats.
 *
 *   const batch = new Batch();
 *   for (const tile of tiles) batch.add(tileMesh, matrix);
 *   scene.add(...batch.build());
 */
export class Batch {
  private groups = new Map<string, { geometry: BufferGeometry; material: Material; matrices: Matrix4[]; colors: (Color | null)[]; shadow: boolean }>();

  add(geometry: BufferGeometry, material: Material, matrix: Matrix4, color?: ColorRepresentation, castShadow = true) {
    const key = `${geometry.uuid}|${material.uuid}|${castShadow}`;
    let group = this.groups.get(key);
    if (!group) this.groups.set(key, (group = { geometry, material, matrices: [], colors: [], shadow: castShadow }));
    group.matrices.push(matrix.clone());
    group.colors.push(color === undefined ? null : new Color(color));
    return this;
  }

  /** Adds every mesh of an object, for example a table with its legs. */
  addObject(object: Object3D, matrix = new Matrix4()) {
    object.updateMatrixWorld(true);
    object.traverse((child) => {
      const mesh = child as Mesh;
      if (mesh.isMesh && !Array.isArray(mesh.material)) {
        this.add(mesh.geometry, mesh.material, new Matrix4().multiplyMatrices(matrix, mesh.matrixWorld), undefined, mesh.castShadow);
      }
    });
    return this;
  }

  build(): InstancedMesh[] {
    return [...this.groups.values()].map(({ geometry, material, matrices, colors, shadow }) => {
      const mesh = new InstancedMesh(geometry, material, matrices.length);
      matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      if (colors.some(Boolean)) colors.forEach((color, i) => mesh.setColorAt(i, color ?? new Color(1, 1, 1)));
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      return mesh;
    });
  }
}

/* ------------------------------------------------------- ready-made plants and stones */

/** Shared clock for everything that sways. The stage's owner moves it with `tickWind`. */
export const windTime = { value: 0 };
export function tickWind(time: number) {
  windTime.value = time;
}

/** Lets a material sway in the wind. The top of the shape moves, the foot stays. */
export function swaying<M extends MeshStandardMaterial>(material: M, strength = 0.12): M {
  return patchMaterial(material, {
    id: 'wind',
    uniforms: { windTime, windStrength: { value: strength } },
    vertex: [
      ['#include <common>', '$&\nuniform float windTime;\nuniform float windStrength;'],
      [
        '#include <begin_vertex>',
        `$&
        {
          #ifdef USE_INSTANCING
            vec3 windAt = instanceMatrix[3].xyz;
          #else
            vec3 windAt = modelMatrix[3].xyz;
          #endif
          float windGust = sin( windTime * 0.9 + windAt.x * 0.35 + windAt.z * 0.28 ) * 0.6 + sin( windTime * 2.3 + windAt.x * 1.1 - windAt.z * 0.7 ) * 0.4;
          transformed.xz += vec2( 0.9, 0.45 ) * windGust * windStrength * transformed.y * transformed.y;
        }`,
      ],
    ],
  });
}

let bladeGeometry: BufferGeometry | null = null;
/** A tuft of seven curved blades of grass. */
export function grassTuft(): BufferGeometry {
  if (bladeGeometry) return bladeGeometry;
  const random = seeded(11);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const turn = new Quaternion();
  const point = new Vector3();
  for (let blade = 0; blade < 7; blade++) {
    const height = 0.13 + random() * 0.12;
    const width = 0.012 + random() * 0.008;
    const lean = 0.05 + random() * 0.09;
    const foot = new Vector3((random() - 0.5) * 0.12, 0, (random() - 0.5) * 0.12);
    turn.setFromEuler(new Euler(0, random() * Math.PI * 2, 0));
    const start = positions.length / 3;
    const steps = 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = width * (1 - t * t);
      for (const side of i === steps ? [0] : [-1, 1]) {
        point.set(side * w, height * t, lean * t * t).applyQuaternion(turn).add(foot);
        positions.push(point.x, point.y, point.z);
        const normal = new Vector3(side * 0.35, 0.75, 0.55).normalize().applyQuaternion(turn);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(side * 0.5 + 0.5, t);
        const shade = 0.42 + 0.58 * t;
        colors.push(shade, shade, shade);
      }
      if (i > 0) {
        const a = start + (i - 1) * 2;
        if (i < steps) index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        else index.push(a, a + 1, a + 2);
      }
    }
  }
  bladeGeometry = new BufferGeometry();
  bladeGeometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  bladeGeometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  bladeGeometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  bladeGeometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  bladeGeometry.setIndex(index);
  return bladeGeometry;
}

let grassMaterial: MeshStandardMaterial | null = null;
/** A field of swaying grass. Call tickWind(time) each frame. */
export function grassField(rules: Omit<ScatterRules, 'density'> & { density?: number }): InstancedMesh {
  grassMaterial ??= swaying(
    new MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, vertexColors: true, side: DoubleSide }),
    1.4,
  );
  const places = scatter({ density: 26, scale: [0.7, 1.35], tilt: 0.12, colors: ['#4f7a2e', '#86a943', '#a7b152'], ...rules });
  return instanced(grassTuft(), grassMaterial, places, { castShadow: false });
}

let pebbleGeometry: BufferGeometry | null = null;
/** Loose stones, half sunk into the ground. */
export function pebbles(rules: Omit<ScatterRules, 'density'> & { density?: number }): InstancedMesh {
  pebbleGeometry ??= (() => {
    const geometry = new DodecahedronGeometry(0.06, 1);
    const random = seeded(3);
    const position = geometry.getAttribute('position');
    const moved = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(3)).join();
      if (!moved.has(key)) moved.set(key, 0.8 + random() * 0.4);
      const k = moved.get(key)!;
      position.setXYZ(i, position.getX(i) * k, position.getY(i) * k * 0.65, position.getZ(i) * k);
    }
    geometry.computeVertexNormals();
    return geometry;
  })();
  const places = scatter({ density: 1.2, scale: [0.4, 1.7], tilt: 0.5, colors: ['#8d8780', '#6b655f', '#a59a88'], ...rules });
  return instanced(pebbleGeometry, surface('plain', { mapping: 'triplanar' }), places);
}

/** Glowing crystals that grow out of the ground in clusters. */
export function crystals(
  rules: Omit<ScatterRules, 'density'> & { density?: number; color?: ColorRepresentation; glow?: number },
): InstancedMesh {
  const { color = '#7fd4ff', glow = 1.6, ...rest } = rules;
  const geometry = new ConeGeometry(0.09, 0.5, 6, 1);
  geometry.translate(0, 0.22, 0);
  const material = surface('crystal', { color, emissive: color, emissiveIntensity: glow, mapping: 'triplanar' });
  return instanced(geometry, material, scatter({ density: 0.15, scale: [0.5, 1.8], tilt: 0.6, ...rest }));
}
