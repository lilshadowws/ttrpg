/** Water, swamp, lava, acid and the dark below holes: surfaces that lie on the ground and move. */

import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type IUniform,
  type Texture,
} from 'three';
import { patchMaterial, type PlanarReflection, type Stage } from '@/three';
import { surfaceMaps } from '@/three/surfaces';
import { terrainByCode, VOID } from '../model/terrain';
import type { Board } from '../model/types';
import type { HeightField } from './field';
import { MARKS_GLSL, type Markings } from './ground';
import type { BoardLook } from './look';

type LiquidKind = 'water' | 'swamp' | 'lava' | 'acid' | 'abyss';

const STYLE: Record<LiquidKind, { number: number; shallow: string; deep: string; thick: number; waves: number; rough: number }> = {
  water: { number: 0, shallow: '#3f9ba0', deep: '#0a3550', thick: 2.4, waves: 0.55, rough: 0.07 },
  swamp: { number: 1, shallow: '#5b6231', deep: '#23290f', thick: 9, waves: 0.22, rough: 0.16 },
  lava: { number: 2, shallow: '#ff6a1f', deep: '#ff3b08', thick: 99, waves: 0, rough: 0.85 },
  acid: { number: 3, shallow: '#a8e832', deep: '#3f8f12', thick: 7, waves: 0.3, rough: 0.12 },
  abyss: { number: 4, shallow: '#0a0d16', deep: '#05070d', thick: 99, waves: 0, rough: 1 },
};

const HEAD = /* glsl */ `
varying vec4 vLq;
uniform float lqKind;
uniform vec3 lqShallow;
uniform vec3 lqDeep;
uniform float lqThick;
uniform float lqWaves;
uniform sampler2D lqNormals;
float lqFbm( vec2 p ) { return bdNoise( p ) * 0.55 + bdNoise( p * 2.1 + 7.0 ) * 0.28 + bdNoise( p * 4.3 + 3.0 ) * 0.17; }
`;

const BODY = /* glsl */ `
vec3 lqN = normalize( vBdNormal );
vec3 lqGlow = vec3( 0.0 );
float lqRough = roughness;
vec2 lqP = vBdPos.xz;
float lqT = bdTime;
float lqAlpha = 1.0;
bool lqFlat = lqN.y > 0.5;
float lqDepth = vLq.x;
vec2 lqBend = vec2( 0.0 );
if ( lqWaves > 0.0 && lqFlat ) {
  vec3 a = texture2D( lqNormals, lqP * 0.21 + vec2( lqT * 0.017, lqT * 0.011 ) ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( lqNormals, lqP.yx * 0.37 + vec2( - lqT * 0.015, lqT * 0.021 ) ).xyz * 2.0 - 1.0;
  vec3 c = texture2D( lqNormals, lqP * 0.93 + vec2( lqT * 0.03, - lqT * 0.026 ) ).xyz * 2.0 - 1.0;
  lqBend = ( a.xy + b.yx + c.xy * 0.45 ) * lqWaves;
}
if ( lqKind < 0.5 ) {
  float soft = 1.0 - exp( - max( lqDepth, 0.0 ) * lqThick );
  diffuseColor.rgb = mix( lqShallow, lqDeep, smoothstep( 0.06, 0.85, lqDepth ) );
  lqAlpha = mix( 0.12, 0.94, soft );
  if ( lqFlat ) {
    float f = lqFbm( lqP * 4.5 + vec2( lqT * 0.24, - lqT * 0.19 ) );
    float lap = 0.5 + 0.5 * sin( lqT * 0.9 + bdNoise( lqP * 0.7 ) * 6.0 );
    float edge = lqDepth - 0.045 - 0.05 * lap;
    float foam = ( 1.0 - smoothstep( 0.0, 0.05, abs( edge ) ) ) * smoothstep( 0.42, 0.62, f );
    foam += ( 1.0 - smoothstep( 0.0, 0.05, lqDepth ) ) * smoothstep( 0.3, 0.6, f ) * 0.8;
    foam += smoothstep( 0.0, 0.5, vLq.w ) * smoothstep( 0.4, 0.62, f );
    foam = clamp( foam, 0.0, 1.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.92, 0.97, 0.98 ), foam );
    lqAlpha = max( lqAlpha, foam * 0.9 );
    lqRough = mix( lqRough, 0.8, foam );
    lqAlpha *= smoothstep( -0.03, 0.015, lqDepth );
  } else {
    /* A fall, or the cut side of the board. */
    float streak = bdNoise( vec2( ( vBdPos.x + vBdPos.z ) * 9.0, vBdPos.y * 1.6 + lqT * 3.4 ) ) * 0.6 + bdNoise( vec2( ( vBdPos.x + vBdPos.z ) * 23.0, vBdPos.y * 3.0 + lqT * 5.0 ) ) * 0.4;
    float white = smoothstep( 0.45, 0.8, streak + vLq.z * 0.25 ) * vLq.y;
    diffuseColor.rgb = mix( mix( lqShallow, lqDeep, smoothstep( 0.0, 0.8, lqDepth ) ), vec3( 0.9, 0.96, 1.0 ), white );
    lqAlpha = mix( 0.82, 0.7 + white * 0.3, vLq.y );
    lqBend = vec2( streak - 0.5 ) * vLq.y;
  }
} else if ( lqKind < 1.5 ) {
  float weed = smoothstep( 0.5, 0.62, lqFbm( lqP * 1.1 + 20.0 ) ) * smoothstep( 0.35, 0.5, bdNoise( lqP * 13.0 ) );
  float ring = 0.0;
  for ( int i = 0; i < 2; i ++ ) {
    vec2 q = lqP * ( 0.8 + float( i ) * 0.55 ) + float( i ) * 9.3;
    vec2 id = floor( q );
    float beat = fract( lqT * 0.23 + bdHash( id ) );
    vec2 m = fract( q ) - 0.25 - 0.5 * vec2( bdHash( id + 3.0 + floor( lqT * 0.23 + bdHash( id ) ) ), bdHash( id + 8.0 ) );
    float r = length( m );
    ring += ( 1.0 - smoothstep( 0.0, 0.02, abs( r - beat * 0.3 ) ) ) * ( 1.0 - beat );
  }
  diffuseColor.rgb = mix( mix( lqShallow, lqDeep, smoothstep( 0.02, 0.25, lqDepth ) ), vec3( 0.2, 0.33, 0.07 ) * ( 0.6 + 0.8 * bdNoise( lqP * 21.0 ) ), weed );
  diffuseColor.rgb += ring * 0.05;
  lqBend += ring * 0.2;
  lqRough = mix( lqRough, 0.75, weed );
  lqAlpha = mix( 0.75, 0.97, 1.0 - exp( - max( lqDepth, 0.0 ) * lqThick ) ) * smoothstep( -0.03, 0.02, lqDepth );
} else if ( lqKind < 2.5 ) {
  vec2 q = lqFlat ? lqP : vec2( ( vBdPos.x + vBdPos.z ) * 1.4, vBdPos.y * 0.6 + lqT * 0.5 );
  vec2 warp = vec2( lqFbm( q * 0.55 + lqT * 0.035 ), lqFbm( q.yx * 0.55 - lqT * 0.03 + 11.0 ) );
  float flow = lqFbm( q * 0.9 + warp * 1.8 + vec2( lqT * 0.05, - lqT * 0.035 ) );
  float vein = 1.0 - smoothstep( 0.0, 0.11, abs( flow - 0.5 ) );
  float plate = smoothstep( 0.52, 0.66, flow );
  float grain = bdNoise( q * 9.0 );
  vec3 crust = vec3( 0.045, 0.028, 0.026 ) * ( 0.6 + 0.9 * grain );
  float heat = clamp( vein * 1.0 + ( 1.0 - plate ) * 0.4 + ( grain - 0.5 ) * 0.2, 0.0, 1.0 );
  float shore = 1.0 - smoothstep( 0.0, 0.14, lqDepth );
  heat = clamp( heat + ( lqFlat ? shore * 0.5 : 0.25 ), 0.0, 1.0 );
  diffuseColor.rgb = crust;
  lqGlow = mix( vec3( 0.55, 0.03, 0.0 ), mix( vec3( 1.0, 0.19, 0.012 ), vec3( 1.0, 0.62, 0.13 ), smoothstep( 0.72, 1.0, heat ) ), smoothstep( 0.18, 0.75, heat ) ) * pow( heat, 1.9 ) * 2.5;
  lqGlow *= 0.9 + 0.1 * sin( lqT * 0.8 + warp.x * 9.0 );
  lqBend = ( vec2( bdNoise( q * 5.0 ), bdNoise( q * 5.0 + 4.0 ) ) - 0.5 ) * plate;
} else if ( lqKind < 3.5 ) {
  float swirl = lqFbm( lqP * 0.9 + vec2( lqFbm( lqP * 0.7 + lqT * 0.05 ), lqT * 0.04 ) * 1.6 );
  float pop = 0.0;
  for ( int i = 0; i < 2; i ++ ) {
    vec2 q = lqP * ( 1.7 + float( i ) * 1.1 ) + float( i ) * 5.1;
    vec2 id = floor( q );
    float beat = fract( lqT * 0.5 + bdHash( id ) );
    vec2 m = fract( q ) - 0.3 - 0.4 * vec2( bdHash( id + 2.0 ), bdHash( id + 6.0 ) );
    float r = length( m );
    pop += ( 1.0 - smoothstep( 0.0, 0.03, r - beat * 0.16 ) ) * ( 1.0 - smoothstep( 0.8, 1.0, beat ) ) * step( 0.5, bdHash( id + 12.0 ) );
  }
  diffuseColor.rgb = mix( lqShallow, lqDeep, smoothstep( 0.3, 0.7, swirl ) );
  lqGlow = diffuseColor.rgb * ( 0.35 + pop * 0.9 + ( 1.0 - smoothstep( 0.0, 0.1, lqDepth ) ) * 0.8 );
  lqBend += pop * 0.3;
  lqAlpha = mix( 0.6, 0.95, 1.0 - exp( - max( lqDepth, 0.0 ) * lqThick ) ) * smoothstep( -0.03, 0.02, lqDepth );
} else {
  float mist = lqFbm( lqP * 0.5 + vec2( lqT * 0.03, - lqT * 0.02 ) + lqFbm( lqP * 0.9 - lqT * 0.03 ) );
  diffuseColor.rgb = vec3( 0.0 );
  lqGlow = mix( vec3( 0.0015, 0.002, 0.005 ), vec3( 0.012, 0.02, 0.05 ), smoothstep( 0.35, 0.8, mist ) );
}
#ifdef LQ_MARKS
  if ( lqFlat ) mkAll( lqP, diffuseColor.rgb, lqGlow, lqRough );
#endif
diffuseColor.a = lqAlpha;
`;

interface Sheet {
  position: number[];
  normal: number[];
  /** Depth, falling, distance under the top, foam. */
  lq: number[];
  index: number[];
}

const SIDES = [
  { dx: 0, dz: -1 },
  { dx: 1, dz: 0 },
  { dx: 0, dz: 1 },
  { dx: -1, dz: 0 },
] as const;

export class Liquids {
  /** What the water does not need to show upside down. */
  readonly unmirrored: Object3D[] = [];
  readonly group = new Group();
  private readonly materials = new Map<string, MeshStandardMaterial>();
  private meshes: Mesh[] = [];
  private mirror: PlanarReflection | null = null;
  private readonly look: BoardLook;
  private readonly marks: Markings;
  private readonly stage: Stage;
  private readonly fine: number;
  /** Number of cells that mirror the scene, so that the view can choose where to spend its reflections. */
  mirrored = 0;

  constructor(stage: Stage, look: BoardLook, marks: Markings, fine: number) {
    this.stage = stage;
    this.look = look;
    this.marks = marks;
    this.fine = fine;
    this.group.name = 'liquids';
  }

  setBoard(board: Board, field: HeightField) {
    this.clear();
    const { width, depth } = board;
    const levels = new Map<string, { kind: LiquidKind; level: number; cells: number }>();
    const kinds = new Array<LiquidKind | null>(width * depth).fill(null);
    const holes = innerHoles(board);
    for (let i = 0; i < kinds.length; i++) {
      if (holes[i]) {
        kinds[i] = 'abyss';
        continue;
      }
      const liquid = board.ground[i] === VOID ? undefined : terrainByCode(board.ground[i]).liquid;
      if (!liquid) continue;
      kinds[i] = liquid === 'deep' ? 'water' : liquid;
      const key = `${kinds[i]}|${field.liquid[i].toFixed(3)}`;
      const entry = levels.get(key);
      if (entry) entry.cells++;
      else levels.set(key, { kind: kinds[i]!, level: field.liquid[i], cells: 1 });
    }
    if (holes.some(Boolean)) {
      const sheet = newSheet();
      for (let i = 0; i < kinds.length; i++) if (holes[i]) quad(sheet, i % width, Math.floor(i / width), 1, () => [field.floor + 0.2, 9, 0]);
      this.show(sheet, 'abyss', false);
    }
    const waters = [...levels.values()].filter((entry) => entry.kind === 'water').sort((a, b) => b.cells - a.cells);
    this.mirrored = waters[0]?.cells ?? 0;
    for (const { kind, level } of levels.values()) {
      const sheet = this.sheetFor(board, field, kinds, kind, level);
      const mesh = this.show(sheet, kind, kind === 'water' && level === waters[0].level);
      if (mesh && kind === 'water' && level === waters[0].level) {
        this.mirror = this.stage.addReflection(mesh, { height: level, strength: 1, distortion: 1.4 });
        this.mirror.exclude(this.group);
        for (const object of this.unmirrored) this.mirror.exclude(object);
      }
    }
  }

  private sheetFor(board: Board, field: HeightField, kinds: (LiquidKind | null)[], kind: LiquidKind, level: number): Sheet {
    const { width, depth } = board;
    const sheet = newSheet();
    const at = (x: number, z: number) => (x < 0 || z < 0 || x >= width || z >= depth ? -1 : z * width + x);
    const mine = (cell: number) => cell >= 0 && kinds[cell] === kind && Math.abs(field.liquid[cell] - level) < 1e-3;
    const done = new Set<number>();
    for (let z = 0; z < depth; z++)
      for (let x = 0; x < width; x++) {
        const cell = z * width + x;
        if (!mine(cell)) continue;
        this.top(sheet, field, cell, x, z, level);
        // The water runs on under the slopes of the shore, so that the ground itself draws the shoreline.
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) {
            const other = at(x + dx, z + dz);
            if (other < 0 || done.has(other) || kinds[other] || board.ground[other] === VOID) continue;
            if (terrainByCode(board.ground[other]).laid || field.level(other) < level) continue;
            done.add(other);
            this.top(sheet, field, other, x + dx, z + dz, level);
          }
        for (const side of SIDES) {
          const other = at(x + side.dx, z + side.dz);
          const open = other < 0 || (board.ground[other] === VOID && kinds[other] !== 'abyss');
          if (open) {
            this.side(sheet, field, cell, x, z, side, level, 0);
            continue;
          }
          const below = kinds[other] === 'abyss' ? field.floor : kinds[other] ? field.liquid[other] : field.level(other);
          if (below < level - 0.12) this.fall(sheet, x, z, side, level, below, kind);
        }
      }
    return sheet;
  }

  private top(sheet: Sheet, field: HeightField, cell: number, x: number, z: number, level: number) {
    quad(sheet, x, z, field.plain[cell] ? 1 : this.fine, (u, v) => [level, level - field.inCell(cell, u, v), 0]);
  }

  /** The cut side at the rim of the board. */
  private side(sheet: Sheet, field: HeightField, cell: number, x: number, z: number, side: { dx: number; dz: number }, level: number, falling: number) {
    const n = this.fine;
    const start = sheet.position.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const u = side.dx === 0 ? (side.dz > 0 ? t : 1 - t) : side.dx > 0 ? 1 : 0;
      const v = side.dz === 0 ? (side.dx > 0 ? 1 - t : t) : side.dz > 0 ? 1 : 0;
      const bottom = Math.min(level, field.inCell(cell, u, v));
      const px = x + u + side.dx * 0.004;
      const pz = z + v + side.dz * 0.004;
      sheet.position.push(px, level, pz, px, bottom, pz);
      sheet.normal.push(side.dx, 0, side.dz, side.dx, 0, side.dz);
      sheet.lq.push(0.05, falling, 0, 0, level - bottom, falling, level - bottom, 0);
    }
    for (let i = 0; i < n; i++) {
      const a = start + i * 2;
      sheet.index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }

  private fall(sheet: Sheet, x: number, z: number, side: { dx: number; dz: number }, level: number, below: number, kind: LiquidKind) {
    const n = 4;
    const rows = Math.max(2, Math.min(12, Math.ceil((level - below) / 0.4)));
    const start = sheet.position.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const u = side.dx === 0 ? (side.dz > 0 ? t : 1 - t) : side.dx > 0 ? 1 : 0;
        const v = side.dz === 0 ? (side.dx > 0 ? 1 - t : t) : side.dz > 0 ? 1 : 0;
        const k = j / rows;
        // The water leaps a little before it drops.
        const out = (kind === 'lava' ? 0.1 : 0.16) * Math.sqrt(k) + 0.02;
        const y = level - (level - below) * k * k;
        sheet.position.push(x + u + side.dx * out, y, z + v + side.dz * out);
        sheet.normal.push(side.dx, 0.15, side.dz);
        sheet.lq.push(0.35, 1, k, 0);
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const a = start + j * (n + 1) + i;
        const c = a + n + 1;
        sheet.index.push(a, c, a + 1, a + 1, c, c + 1);
      }
  }

  private show(sheet: Sheet, kind: LiquidKind, mirror: boolean): Mesh | null {
    if (!sheet.index.length) return null;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(sheet.position), 3));
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(sheet.normal), 3));
    geometry.setAttribute('lq', new BufferAttribute(new Float32Array(sheet.lq), 4));
    geometry.setIndex(new BufferAttribute(new Uint32Array(sheet.index), 1));
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, this.materialFor(kind, mirror));
    mesh.receiveShadow = true;
    // Water comes after figures that stand in it, and before the marks that float above it.
    mesh.renderOrder = kind === 'lava' || kind === 'abyss' ? 0 : 1;
    this.meshes.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  private materialFor(kind: LiquidKind, mirror: boolean): MeshStandardMaterial {
    const key = `${kind}|${mirror}`;
    const known = this.materials.get(key);
    if (known) return known;
    const style = STYLE[kind];
    const solid = kind === 'lava' || kind === 'abyss';
    const material = this.look.adopt(new MeshStandardMaterial({ roughness: style.rough, metalness: 0, transparent: !solid, depthWrite: solid }));
    const normals: Texture = surfaceMaps('water', { size: Math.min(512, this.stage.quality.textureSize) }).normalMap;
    const uniforms: Record<string, IUniform> = {
      ...this.marks.uniforms,
      lqKind: { value: style.number },
      lqShallow: { value: new Color(style.shallow) },
      lqDeep: { value: new Color(style.deep) },
      lqThick: { value: style.thick },
      lqWaves: { value: style.waves },
      lqNormals: { value: normals },
    };
    patchMaterial(material, {
      id: `liquid:${kind === 'abyss' ? 'plain' : 'marks'}`,
      uniforms,
      defines: kind === 'abyss' ? undefined : { LQ_MARKS: '' },
      vertex: [
        ['#include <common>', '$&\nattribute vec4 lq;\nvarying vec4 vLq;'],
        ['#include <begin_vertex>', '$&\nvLq = lq;'],
      ],
      fragment: [
        ['void main() {', `${MARKS_GLSL}\n${HEAD}\n$&`],
        ['#include <map_fragment>', BODY],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp( lqRough, 0.03, 1.0 );'],
        [
          '#include <normal_fragment_maps>',
          `{
            vec3 lqAcross = lqFlat ? vec3( lqBend.x, 0.0, lqBend.y ) : vec3( lqN.z, 0.0, - lqN.x ) * lqBend.x;
            normal = normalize( ( viewMatrix * vec4( normalize( lqN + lqAcross * 0.35 ), 0.0 ) ).xyz );
          }`,
        ],
        ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += lqGlow;'],
      ],
    });
    this.materials.set(key, material);
    return material;
  }

  private clear() {
    if (this.mirror) this.stage.removeReflection(this.mirror);
    this.mirror = null;
    for (const mesh of this.meshes) mesh.geometry.dispose();
    this.meshes = [];
    this.group.clear();
    // The reflection patched its material, so a new one is made for the next mirror.
    this.materials.get('water|true')?.dispose();
    this.materials.delete('water|true');
  }

  dispose() {
    this.clear();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
  }
}

/** Holes inside the board. Missing cells at the rim only change its outline. */
export function innerHoles(board: Board): Uint8Array {
  const { width, depth, ground } = board;
  const holes = new Uint8Array(width * depth);
  for (let i = 0; i < holes.length; i++) if (ground[i] === VOID) holes[i] = 1;
  const queue: number[] = [];
  const drop = (i: number) => {
    if (holes[i]) {
      holes[i] = 0;
      queue.push(i);
    }
  };
  for (let x = 0; x < width; x++) {
    drop(x);
    drop((depth - 1) * width + x);
  }
  for (let z = 0; z < depth; z++) {
    drop(z * width);
    drop(z * width + width - 1);
  }
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % width;
    if (x > 0) drop(i - 1);
    if (x < width - 1) drop(i + 1);
    if (i >= width) drop(i - width);
    if (i < width * (depth - 1)) drop(i + width);
  }
  return holes;
}

const newSheet = (): Sheet => ({ position: [], normal: [], lq: [], index: [] });

function quad(sheet: Sheet, x: number, z: number, n: number, at: (u: number, v: number) => [y: number, depth: number, foam: number]) {
  const start = sheet.position.length / 3;
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= n; i++) {
      const [y, deep, foam] = at(i / n, j / n);
      sheet.position.push(x + i / n, y, z + j / n);
      sheet.normal.push(0, 1, 0);
      sheet.lq.push(deep, 0, 0, foam);
    }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = start + j * (n + 1) + i;
      const c = a + n + 1;
      sheet.index.push(a, c, a + 1, a + 1, c, c + 1);
    }
}
