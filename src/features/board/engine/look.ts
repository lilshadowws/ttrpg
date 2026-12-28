/**
 * What every material on the board has in common: torchlight that stops at walls, the veil over places
 * nobody sees now, snow and wet weather, and walls that sink out of the way of the camera.
 *
 * One `BoardLook` belongs to one board view. Materials are copies of the shared surfaces, so other 3D views
 * never see these changes, and the textures themselves are not copied.
 */

import {
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGBAFormat,
  UnsignedByteType,
  Vector2,
  Vector4,
  type IUniform,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Mesh,
  type Vector3,
} from 'three';
import { propMaterial, type PropMaterial } from '@/figures/props/materials';
import { cloneWithPatches, patchMaterial, surface, type SurfaceName, type SurfaceOptions } from '@/three';
import { noise2 } from '../model/rng';
import { clearLine, type PlacedLight, type SightGrid } from '../model/sight';

/** What one figure can change about its own look. */
export interface FigureState extends Record<string, IUniform> {
  /** 1 solid, 0 gone. Drawn as fine grain, so nothing has to be sorted. */
  bdFade: IUniform<number>;
  /** A colour laid over the whole figure (rgb) and how much of it (a). */
  bdFlash: IUniform<Vector4>;
}

export interface LookUniforms extends Record<string, IUniform> {
  bdSize: IUniform<Vector2>;
  bdLight: IUniform<DataTexture>;
  bdLightDir: IUniform<DataTexture>;
  bdView: IUniform<DataTexture>;
  /** How dark seen but unwatched places are: 0 leaves everything as it is. */
  bdVeil: IUniform<number>;
  bdSnow: IUniform<number>;
  bdWet: IUniform<number>;
  bdTime: IUniform<number>;
  /** Light that figures have of their own, so that they stand out in the dark. */
  bdLift: IUniform<number>;
  /** Where the camera looks (x, y, z), and how far around it walls sink (w). */
  bdFocus: IUniform<Vector4>;
  /** Direction from the camera to the focus, flat on the ground. */
  bdAhead: IUniform<Vector2>;
  /** Height walls are cut down to, or a large number. */
  bdCut: IUniform<number>;
}

export const LOOK_COMMON = /* glsl */ `
uniform vec2 bdSize;
uniform sampler2D bdLight;
uniform sampler2D bdLightDir;
uniform sampler2D bdView;
uniform float bdVeil;
uniform float bdSnow;
uniform float bdWet;
uniform float bdTime;
float bdHash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float bdNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( bdHash( i ), bdHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( bdHash( i + vec2( 0.0, 1.0 ) ), bdHash( i + vec2( 1.0 ) ), f.x ), f.y );
}
/* Lamplight that reaches a point, already stopped by walls. */
vec3 bdLamp( vec3 p, vec3 n ) {
  vec2 at = ( p.xz + n.xz * 0.3 ) / bdSize;
  vec3 light = texture2D( bdLight, at ).rgb;
  vec4 way = texture2D( bdLightDir, at );
  vec3 dir = normalize( vec3( way.x * 2.0 - 1.0, 0.42, way.y * 2.0 - 1.0 ) );
  float facing = clamp( dot( n, dir ) * 0.72 + 0.28, 0.0, 1.0 );
  return light * mix( 0.62, facing * 1.15, way.z );
}
/* Places out of sight are drawn dark and grey. */
vec3 bdUnder( vec3 color, vec3 p, vec3 n ) {
  if ( bdVeil <= 0.0 ) return color;
  vec2 wobble = vec2( bdNoise( p.xz * 2.1 + bdTime * 0.07 ), bdNoise( p.zx * 2.1 - bdTime * 0.06 ) ) - 0.5;
  float seen = texture2D( bdView, ( p.xz + n.xz * 0.3 + wobble * 0.35 ) / bdSize ).r;
  float hide = bdVeil * ( 1.0 - smoothstep( 0.3, 0.75, seen ) );
  vec3 grey = vec3( dot( color, vec3( 0.3, 0.55, 0.15 ) ) ) * vec3( 0.72, 0.84, 1.1 );
  return mix( color, mix( grey, color, 0.25 ) * 0.2, hide );
}
`;

const VERTEX: [string, string][] = [
  ['#include <common>', '$&\nvarying vec3 vBdPos;\nvarying vec3 vBdNormal;'],
  [
    '#include <project_vertex>',
    `$&
    {
      vec4 bdP = vec4( transformed, 1.0 );
      vec3 bdN = objectNormal;
      #ifdef USE_INSTANCING
        bdP = instanceMatrix * bdP;
        bdN = mat3( instanceMatrix ) * bdN;
      #endif
      vBdPos = ( modelMatrix * bdP ).xyz;
      vBdNormal = mat3( modelMatrix ) * bdN;
    }`,
  ],
];

const SNOW = `$&
{
  vec3 bdUp = normalize( vBdNormal );
  float bdTop = smoothstep( 0.45, 0.8, bdUp.y + ( bdNoise( vBdPos.xz * 6.0 ) - 0.5 ) * 0.4 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.91, 0.97 ), bdSnow * bdTop );
  diffuseColor.rgb *= 1.0 - bdWet * 0.32;
}`;

const LAMPS = `$&
reflectedLight.directDiffuse += bdLamp( vBdPos, normalize( vBdNormal ) ) * material.diffuseContribution * RECIPROCAL_PI;`;

/**
 * Thin things let light through: a leaf against the sun is brighter than one lit from the front, a candle shines through
 * its own wax. Light that arrives on the far side comes out on this one, in the colour of the thing.
 */
const THIN = `$&
{
  float thMost = max( material.diffuseContribution.r, max( material.diffuseContribution.g, material.diffuseContribution.b ) );
  vec3 thTint = material.diffuseContribution * ( 0.5 + material.diffuseContribution / max( thMost, 0.001 ) );
  #if NUM_DIR_LIGHTS > 0
    /* directLight still holds the sun, with its shadow. A crown of leaves shades itself, so part of it always gets through. */
    vec3 thSun = mix( directionalLights[ 0 ].color, directLight.color, 0.72 );
    vec3 thWay = directionalLights[ 0 ].direction;
    float thThrough = pow( saturate( - dot( geometryViewDir, thWay ) * 0.9 + 0.1 ), 3.0 ) * 1.6 + saturate( - dot( normal, thWay ) ) * 0.55;
    reflectedLight.directDiffuse += thSun * thThrough * bdThin * thTint * RECIPROCAL_PI;
  #endif
  reflectedLight.directDiffuse += bdLamp( vBdPos, - normalize( vBdNormal ) ) * 0.55 * bdThin * thTint * RECIPROCAL_PI;
}`;

/** How much light each material lets through, 0 to 1. */
const THINNESS: Partial<Record<PropMaterial, number>> = { leaf: 0.8, blade: 0.8, cloth: 0.35, sailcloth: 0.5, paper: 0.5, thatch: 0.25, ice: 0.6, snow: 0.3, crystal: 0.5, slime: 0.7, skin: 0.35, bone: 0.12 };

const VEIL = 'outgoingLight = bdUnder( outgoingLight, vBdPos, normalize( vBdNormal ) );\n$&';

/** Walls between the camera and what it looks at sink, so that the rooms behind them stay visible. */
const SINK: [string, string][] = [
  ['#include <common>', '$&\nuniform vec4 bdFocus;\nuniform vec2 bdAhead;\nuniform float bdCut;\nvarying float vBdSunk;'],
  [
    '#include <begin_vertex>',
    `$&
    vBdSunk = 0.0;
    #ifdef USE_INSTANCING
    {
      vec3 sinkAt = instanceMatrix[3].xyz;
      vec2 sinkTo = sinkAt.xz - bdFocus.xz;
      float sinkAhead = dot( sinkTo, bdAhead );
      float sinkSide = abs( dot( sinkTo, vec2( - bdAhead.y, bdAhead.x ) ) );
      float sink = smoothstep( 0.2, 1.2, - sinkAhead ) * ( 1.0 - smoothstep( bdFocus.w * 0.8, bdFocus.w, - sinkAhead ) )
        * ( 1.0 - smoothstep( bdFocus.w * 0.8, bdFocus.w, sinkSide ) );
      float sinkTall = length( instanceMatrix[1].xyz );
      float sinkTop = min( bdCut, mix( 50.0, 0.42, sink ) ) / sinkTall;
      vBdSunk = step( sinkTop, transformed.y );
      transformed.y = min( transformed.y, sinkTop );
    }
    #endif`,
  ],
];

/** Beams and plaster of a sunk wall end at the same height. One plain colour there keeps them from flickering through each other. */
const CUT: [string, string][] = [
  ['#include <common>', '$&\nvarying float vBdSunk;'],
  ['#include <color_fragment>', '$&\nif ( vBdSunk > 0.999 ) diffuseColor.rgb = vec3( 0.075, 0.06, 0.05 );'],
];

const wrapped = new WeakSet<Material>();

export class BoardLook {
  readonly uniforms: LookUniforms;
  readonly lamps: LampMap;
  readonly view: ViewMap;
  private readonly materials = new Map<string, MeshStandardMaterial>();

  constructor() {
    this.lamps = new LampMap();
    this.view = new ViewMap();
    this.uniforms = {
      bdSize: { value: new Vector2(1, 1) },
      bdLight: { value: this.lamps.light },
      bdLightDir: { value: this.lamps.way },
      bdView: { value: this.view.texture },
      bdVeil: { value: 0 },
      bdSnow: { value: 0 },
      bdWet: { value: 0 },
      bdTime: { value: 0 },
      bdLift: { value: 0.05 },
      bdFocus: { value: new Vector4(0, 0, 0, 0) },
      bdAhead: { value: new Vector2(0, 1) },
      bdCut: { value: 100 },
    };
  }

  /** A surface from the shared library, made ready for the board. The same request gives the same material. */
  material(name: SurfaceName, options: SurfaceOptions = {}, sinks = false): MeshStandardMaterial {
    const key = `${name}|${sinks}|${JSON.stringify(options)}`;
    let material = this.materials.get(key);
    if (!material) {
      material = this.adopt(cloneWithPatches(surface(name, options)), sinks);
      this.materials.set(key, material);
    }
    return material;
  }

  /** The material of a prop or wall part, made ready for the board. */
  part(name: PropMaterial, wall = false): MeshStandardMaterial {
    const key = `part|${name}|${wall}`;
    let material = this.materials.get(key);
    if (!material) {
      material = this.adopt(cloneWithPatches(propMaterial(name, wall ? 'world' : 'triplanar')), wall);
      const thin = THINNESS[name];
      if (thin) this.thin(material, thin);
      this.materials.set(key, material);
    }
    return material;
  }

  /** Adds the board's light and veil to a material that belongs to this board alone. */
  adopt<M extends Material>(material: M, sinks = false): M {
    const fragment: [string, string][] = [
      ['#include <common>', `$&\n${LOOK_COMMON}\nvarying vec3 vBdPos;\nvarying vec3 vBdNormal;`],
      ['#include <color_fragment>', SNOW],
      ['#include <lights_fragment_end>', LAMPS],
      ['#include <opaque_fragment>', VEIL],
    ];
    if (sinks) patchMaterial(material, { id: 'sink', uniforms: this.uniforms, vertex: SINK, fragment: CUT });
    return patchMaterial(material, { id: 'board', uniforms: this.uniforms, vertex: VERTEX, fragment });
  }

  /** Lets light through a material that this look has adopted. */
  thin<M extends Material>(material: M, amount: number): M {
    return patchMaterial(material, {
      id: 'thin',
      uniforms: { bdThin: { value: amount } },
      fragment: [
        ['#include <common>', '$&\nuniform float bdThin;'],
        ['#include <lights_fragment_end>', THIN],
      ],
    });
  }

  /** Lights a figure like the rest of the board. Its own shader changes stay. */
  dress(object: Object3D, state: FigureState = { bdFade: { value: 1 }, bdFlash: { value: new Vector4() } }) {
    object.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      for (const material of [mesh.material].flat()) {
        if (wrapped.has(material) || !('isMeshStandardMaterial' in material)) continue;
        wrapped.add(material);
        const compile = material.onBeforeCompile.bind(material);
        const key = material.customProgramCacheKey.bind(material);
        const uniforms = { ...this.uniforms, ...state };
        material.onBeforeCompile = (shader, renderer) => {
          compile(shader, renderer);
          Object.assign(shader.uniforms, uniforms);
          const edit = (source: string, edits: [string, string][]) =>
            edits.reduce((text, [find, to]) => text.replace(find, () => to.replaceAll('$&', find)), source);
          shader.vertexShader = edit(shader.vertexShader, VERTEX);
          shader.fragmentShader = edit(shader.fragmentShader, [
            ['#include <common>', `$&\n${LOOK_COMMON}\nvarying vec3 vBdPos;\nvarying vec3 vBdNormal;\nuniform float bdFade;\nuniform vec4 bdFlash;\nuniform float bdLift;`],
            ['#include <map_fragment>', 'if ( bdFade < 0.995 && bdHash( floor( gl_FragCoord.xy ) ) > bdFade ) discard;\n$&'],
            ['#include <lights_fragment_end>', LAMPS],
            // In the dark, figures keep enough light of their own to be told apart.
            ['#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * bdLift * ( 0.3 + 0.7 * saturate( dot( normal, normalize( vViewPosition ) ) ) );\noutgoingLight = mix( outgoingLight, bdFlash.rgb, bdFlash.a );\n$&'],
          ]);
        };
        material.customProgramCacheKey = () => `${key()}|board-figure`;
        material.needsUpdate = true;
      }
    });
  }

  resize(width: number, depth: number) {
    this.uniforms.bdSize.value.set(width, depth);
    this.lamps.resize(width, depth);
    this.view.resize(width, depth);
  }

  update(delta: number, time: number) {
    this.uniforms.bdTime.value = time;
    this.lamps.update(time);
    this.view.update(delta);
  }

  dispose() {
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
    this.lamps.dispose();
    this.view.dispose();
  }
}

/* --------------------------------------------------------------- lamplight */

/** Light samples along each side of a cell. */
const FINE = 3;

interface Pool {
  key: string;
  x0: number;
  z0: number;
  width: number;
  depth: number;
  amount: Float32Array;
  /** Direction to the light, times the amount. */
  dx: Float32Array;
  dz: Float32Array;
  color: [number, number, number];
  flicker: boolean;
  seed: number;
}

const halfOne = DataUtils.toHalfFloat(1);

function halfTexture(width: number, height: number): DataTexture {
  const texture = new DataTexture(new Uint16Array(width * height * 4).fill(0), width, height, RGBAFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function byteTexture(width: number, height: number, fill = 0): DataTexture {
  const texture = new DataTexture(new Uint8Array(width * height * 4).fill(fill), width, height, RGBAFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function reshape(texture: DataTexture, data: Uint8Array | Uint16Array, width: number, height: number) {
  texture.dispose();
  texture.image = { data, width, height } as unknown as typeof texture.image;
  texture.needsUpdate = true;
}

/** Hex colour to linear light. */
function linear(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.replace('#', '').slice(0, 6).padEnd(6, 'f'), 16);
  const f = (v: number) => (v / 255) ** 2.2;
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
}

/**
 * All torches, fires and glowing things, drawn into one small picture of the board. Any number of them costs
 * the same, and each stops at walls and shut doors.
 */
export class LampMap {
  readonly light = halfTexture(1, 1);
  readonly way = byteTexture(1, 1);
  /** Brightness of all lamps together. */
  gain = 4.6;
  private width = 1;
  private depth = 1;
  private pools: Pool[] = [];
  private cache = new Map<string, Pool>();
  private sum = new Float32Array(3);
  private last = -1;
  private dirty = true;

  resize(width: number, depth: number) {
    const w = width * FINE;
    const h = depth * FINE;
    if (w === this.width && h === this.depth) return;
    this.width = w;
    this.depth = h;
    this.sum = new Float32Array(w * h * 3);
    reshape(this.light, new Uint16Array(w * h * 4).fill(halfOne), w, h);
    reshape(this.way, new Uint8Array(w * h * 4), w, h);
    this.cache.clear();
    this.dirty = true;
  }

  /** Lamps by place and size. `changed` empties the cache after walls or doors changed. */
  set(lights: readonly PlacedLight[], grid: SightGrid, floor: (x: number, z: number) => number, changed: boolean) {
    if (changed) this.cache.clear();
    const next = new Map<string, Pool>();
    this.pools = lights
      .filter((light) => light.dim > 0)
      .map((light) => {
        const key = [light.x.toFixed(2), light.z.toFixed(2), light.at.toFixed(2), light.bright, light.dim].join();
        const pool = this.cache.get(key) ?? next.get(key) ?? this.pour(light, grid, floor, key);
        next.set(key, pool);
        return { ...pool, color: linear(light.color), flicker: light.flicker === true };
      });
    this.cache = next;
    this.dirty = true;
    this.drawWays();
  }

  /** Works out where the light of one lamp falls. */
  private pour(light: PlacedLight, grid: SightGrid, floor: (x: number, z: number) => number, key: string): Pool {
    const reach = light.dim + 1;
    const x0 = Math.max(0, Math.floor((light.x - reach) * FINE));
    const z0 = Math.max(0, Math.floor((light.z - reach) * FINE));
    const x1 = Math.min(this.width - 1, Math.ceil((light.x + reach) * FINE));
    const z1 = Math.min(this.depth - 1, Math.ceil((light.z + reach) * FINE));
    const width = Math.max(0, x1 - x0 + 1);
    const depth = Math.max(0, z1 - z0 + 1);
    const amount = new Float32Array(width * depth);
    const dx = new Float32Array(width * depth);
    const dz = new Float32Array(width * depth);
    // A flame is not a point, so its shadows have soft edges.
    const spots = [
      [0, 0],
      [0.13, 0.05],
      [-0.09, 0.11],
      [-0.05, -0.13],
    ];
    const near = Math.max(0.8, light.bright * 0.55);
    for (let j = 0; j < depth; j++)
      for (let i = 0; i < width; i++) {
        const px = (x0 + i + 0.5) / FINE;
        const pz = (z0 + j + 0.5) / FINE;
        const ex = light.x - px;
        const ez = light.z - pz;
        const d = Math.hypot(ex, ez);
        if (d > reach) continue;
        const y = floor(px, pz) + 0.35;
        let open = 0;
        for (const [ox, oz] of spots) if (clearLine(grid, light.x + ox, light.at, light.z + oz, px, y, pz)) open++;
        if (!open) continue;
        const edge = Math.max(0, 1 - (d / reach) ** 3);
        const value = ((edge * edge) / (1 + (d / near) ** 2)) * (open / spots.length);
        const k = j * width + i;
        amount[k] = value;
        dx[k] = (ex / Math.max(d, 0.35)) * value;
        dz[k] = (ez / Math.max(d, 0.35)) * value;
      }
    return { key, x0, z0, width, depth, amount, dx, dz, color: [1, 1, 1], flicker: false, seed: light.x * 13.7 + light.z * 7.3 };
  }

  private drawWays() {
    const n = this.width * this.depth;
    const x = new Float32Array(n);
    const z = new Float32Array(n);
    const all = new Float32Array(n);
    for (const pool of this.pools) {
      const bright = Math.max(...pool.color);
      for (let j = 0; j < pool.depth; j++)
        for (let i = 0; i < pool.width; i++) {
          const from = j * pool.width + i;
          const to = (pool.z0 + j) * this.width + pool.x0 + i;
          x[to] += pool.dx[from] * bright;
          z[to] += pool.dz[from] * bright;
          all[to] += pool.amount[from] * bright;
        }
    }
    const data = (this.way.image as unknown as { data: Uint8Array }).data;
    for (let i = 0; i < n; i++) {
      const length = Math.hypot(x[i], z[i]);
      const k = length > 1e-6 ? 1 / Math.max(length, 1e-6) : 0;
      data[i * 4] = 127.5 + x[i] * k * 127.5;
      data[i * 4 + 1] = 127.5 + z[i] * k * 127.5;
      data[i * 4 + 2] = all[i] > 1e-6 ? Math.min(255, (length / all[i]) * 255) : 0;
      data[i * 4 + 3] = 255;
    }
    this.way.needsUpdate = true;
  }

  update(time: number) {
    const lively = this.pools.some((pool) => pool.flicker);
    if (!this.dirty && (!lively || time - this.last < 1 / 26)) return;
    this.dirty = false;
    this.last = time;
    const { sum, width } = this;
    sum.fill(0);
    for (const pool of this.pools) {
      const beat = pool.flicker
        ? 0.86 + 0.2 * noise2(time * 5.3 + pool.seed, pool.seed) + 0.1 * noise2(time * 13 + pool.seed, 7) - 0.08
        : 1;
      const [r, g, b] = pool.color;
      const k = this.gain * beat;
      for (let j = 0; j < pool.depth; j++) {
        let from = j * pool.width;
        let to = ((pool.z0 + j) * width + pool.x0) * 3;
        for (let i = 0; i < pool.width; i++, from++, to += 3) {
          const a = pool.amount[from];
          if (a === 0) continue;
          const v = a * k;
          sum[to] += r * v;
          sum[to + 1] += g * v;
          sum[to + 2] += b * v;
        }
      }
    }
    const data = (this.light.image as unknown as { data: Uint16Array }).data;
    for (let i = 0, o = 0; i < sum.length; i += 3, o += 4) {
      data[o] = DataUtils.toHalfFloat(Math.min(400, sum[i]));
      data[o + 1] = DataUtils.toHalfFloat(Math.min(400, sum[i + 1]));
      data[o + 2] = DataUtils.toHalfFloat(Math.min(400, sum[i + 2]));
      data[o + 3] = halfOne;
    }
    this.light.needsUpdate = true;
  }

  dispose() {
    this.light.dispose();
    this.way.dispose();
  }
}

/* -------------------------------------------------------------- what is seen */

/** Which cells are watched right now. Changes fade in and out. */
export class ViewMap {
  readonly texture = byteTexture(1, 1, 255);
  private now = new Float32Array(1).fill(1);
  private goal = new Float32Array(1).fill(1);
  private moving = false;

  resize(width: number, depth: number) {
    const n = width * depth;
    if (this.now.length === n && (this.texture.image as { width: number }).width === width) return;
    this.now = new Float32Array(n).fill(1);
    this.goal = new Float32Array(n).fill(1);
    reshape(this.texture, new Uint8Array(n * 4).fill(255), width, depth);
  }

  set(cells: Uint8Array | null, instant = false) {
    for (let i = 0; i < this.goal.length; i++) this.goal[i] = cells ? (cells[i] ? 1 : 0) : 1;
    if (instant) this.now.set(this.goal);
    this.moving = true;
  }

  /** Cells the players have ever seen, as '0' and '1'. Null when there is no fog. */
  setKnown(cells: string | null) {
    const data = (this.texture.image as unknown as { data: Uint8Array }).data;
    for (let i = 0; i < this.goal.length; i++) data[i * 4 + 1] = !cells || cells[i] === '1' ? 255 : 0;
    this.texture.needsUpdate = true;
  }

  update(delta: number) {
    if (!this.moving) return;
    const data = (this.texture.image as unknown as { data: Uint8Array }).data;
    const step = Math.min(1, delta * 4);
    let moving = false;
    for (let i = 0; i < this.now.length; i++) {
      const gap = this.goal[i] - this.now[i];
      if (Math.abs(gap) > 0.01) {
        this.now[i] += Math.sign(gap) * Math.min(Math.abs(gap), step);
        moving = true;
      } else this.now[i] = this.goal[i];
      data[i * 4] = this.now[i] * 255;
    }
    this.moving = moving;
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}

/** Points the walls that should sink away from the camera. */
export function aimSink(uniforms: LookUniforms, focus: Vector3, eye: Vector3, radius: number) {
  uniforms.bdFocus.value.set(focus.x, focus.y, focus.z, radius);
  uniforms.bdAhead.value.set(focus.x - eye.x, focus.z - eye.z).normalize();
}
