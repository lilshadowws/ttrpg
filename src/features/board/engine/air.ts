/**
 * What rises from the ground and from fires: sparks and smoke, embers over lava, mist on water, pollen over a meadow,
 * bubbles in a swamp, glimmer over crystals. All in one draw call, moved by the graphics card.
 */

import { BufferGeometry, Color, CustomBlending, Float32BufferAttribute, OneFactor, OneMinusSrcAlphaFactor, Points, ShaderMaterial, Vector4 } from 'three';
import type { Flame } from '@/figures/props/kit';
import { hash2 } from '../model/rng';
import { terrainByCode, VOID, type TerrainId } from '../model/terrain';
import type { Board } from '../model/types';
import type { HeightField } from './field';

export type AirKind = 'spark' | 'smoke' | 'ember' | 'mist' | 'pollen' | 'firefly' | 'bubble' | 'glimmer';

interface AirLook {
  color: string;
  bright: number;
  /** 0 only adds light, 1 covers what is behind it. */
  cover: number;
  /** How far it rises in its life, how far it strays, how long it lives in seconds, and its size. */
  rise: number;
  stray: number;
  life: number;
  size: number;
}

const LOOKS: Record<AirKind, AirLook> = {
  spark: { color: '#ff9a3c', bright: 6, cover: 0, rise: 1.5, stray: 0.22, life: 1.7, size: 0.022 },
  smoke: { color: '#6b6560', bright: 0.16, cover: 0.16, rise: 2.1, stray: 0.3, life: 5.5, size: 0.5 },
  ember: { color: '#ff7a2a', bright: 5, cover: 0, rise: 2.2, stray: 0.5, life: 4, size: 0.024 },
  mist: { color: '#cfdbe6', bright: 0.1, cover: 0.1, rise: 0.22, stray: 0.7, life: 13, size: 2 },
  pollen: { color: '#fff0c0', bright: 1.1, cover: 0, rise: 0.7, stray: 0.7, life: 11, size: 0.02 },
  firefly: { color: '#d8ff8a', bright: 5, cover: 0, rise: 0.4, stray: 0.9, life: 7, size: 0.045 },
  bubble: { color: '#b8e07a', bright: 0.7, cover: 0.3, rise: 0.32, stray: 0.05, life: 2.6, size: 0.05 },
  glimmer: { color: '#b89dff', bright: 3.4, cover: 0, rise: 0.8, stray: 0.25, life: 4.5, size: 0.026 },
};
const KINDS = Object.keys(LOOKS) as AirKind[];

/** What rises from each kind of ground, for each cell. */
const GROUND: Partial<Record<TerrainId, { kind: AirKind; many: number; when?: 'day' | 'night' }[]>> = {
  lava: [{ kind: 'ember', many: 1.6 }, { kind: 'smoke', many: 0.08 }],
  shallows: [{ kind: 'mist', many: 0.07 }],
  'deep-water': [{ kind: 'mist', many: 0.05 }],
  swamp: [{ kind: 'mist', many: 0.14 }, { kind: 'bubble', many: 0.5 }, { kind: 'firefly', many: 0.12, when: 'night' }],
  acid: [{ kind: 'bubble', many: 1.4 }],
  grass: [{ kind: 'pollen', many: 0.14, when: 'day' }, { kind: 'firefly', many: 0.05, when: 'night' }],
  meadow: [{ kind: 'pollen', many: 0.35, when: 'day' }, { kind: 'firefly', many: 0.09, when: 'night' }],
  forest: [{ kind: 'pollen', many: 0.25, when: 'day' }, { kind: 'firefly', many: 0.09, when: 'night' }],
  jungle: [{ kind: 'pollen', many: 0.25, when: 'day' }, { kind: 'firefly', many: 0.1, when: 'night' }],
  crystal: [{ kind: 'glimmer', many: 0.6 }],
  astral: [{ kind: 'glimmer', many: 0.35 }],
  fungus: [{ kind: 'glimmer', many: 0.3 }],
};

/** The most points from the ground and from fires, before the quality level takes its share. */
const MOST_GROUND = 900;
const MOST_FIRES = 36;

/** Places on a board where something rises, never more than `most`. */
export function risers(board: Board, field: Pick<HeightField, 'at' | 'liquid'>, most: number): { kind: AirKind; x: number; y: number; z: number }[] {
  const { time, weather } = board.ambience;
  const dark = time === 'night' || time === 'dusk' || time === 'underground';
  const dry = weather !== 'rain' && weather !== 'storm' && weather !== 'snow';
  const plans = board.ground.map((code) =>
    code === VOID
      ? []
      : (GROUND[terrainByCode(code).id as TerrainId] ?? []).filter(({ kind, when }) => (dry || (kind !== 'pollen' && kind !== 'firefly')) && (!when || (when === 'night') === dark) && !(kind === 'firefly' && time === 'underground')),
  );
  const all = plans.reduce((sum, list) => sum + list.reduce((n, one) => n + one.many, 0), 0);
  const thin = Math.min(1, most / Math.max(1, all));
  const out: { kind: AirKind; x: number; y: number; z: number }[] = [];
  plans.forEach((list, cell) => {
    list.forEach(({ kind, many }, which) => {
      const wanted = many * thin;
      const count = Math.floor(wanted) + (hash2(cell, which, 501) < wanted % 1 ? 1 : 0);
      for (let i = 0; i < count && out.length < most; i++) {
        const x = (cell % board.width) + hash2(cell, i, which * 7 + 502);
        const z = Math.floor(cell / board.width) + hash2(cell, i, which * 7 + 503);
        const y = Math.max(field.at(x, z), field.liquid[cell]);
        out.push({ kind, x, y: y + (kind === 'pollen' || kind === 'firefly' ? 0.25 + hash2(cell, i, 504) * 1.1 : 0), z });
      }
    });
  });
  return out;
}

const VERTEX = /* glsl */ `
attribute vec4 seed;
attribute vec3 tone;
uniform vec4 look[ ${KINDS.length} ];
uniform vec4 way[ ${KINDS.length} ];
uniform float time, scale;
varying vec4 vColor;
varying float vSoft;
void main() {
  int kind = int( seed.w + 0.5 );
  vec4 how = way[ kind ];
  float age = fract( time / ( how.z * ( 0.7 + 0.6 * seed.x ) ) + seed.y );
  float turn = seed.z * 6.2831853;
  vec3 p = position;
  p.y += how.x * age * ( 0.6 + 0.8 * seed.x );
  float far = how.y * ( 0.25 + age );
  p.x += ( sin( turn + time * ( 0.5 + seed.x ) + age * 3.0 ) * 0.6 + cos( turn * 3.0 ) * 0.4 ) * far;
  p.z += ( cos( turn * 1.7 + time * ( 0.4 + seed.y ) + age * 2.0 ) * 0.6 + sin( turn * 5.0 ) * 0.4 ) * far;
  float large = kind == 1 || kind == 3 ? 0.45 + age : 1.0;
  float shown = smoothstep( 0.0, 0.18, age ) * smoothstep( 1.0, 0.55, age );
  /* Fireflies glow and go dark again. */
  if ( kind == 5 ) shown *= pow( 0.5 + 0.5 * sin( time * ( 1.1 + seed.x ) + turn ), 3.0 );
  if ( kind == 6 ) shown = step( 0.05, age ) * step( age, 0.8 );
  vColor = vec4( look[ kind ].rgb * tone, look[ kind ].a ) * shown;
  vSoft = kind == 1 || kind == 3 ? 1.0 : 0.0;
  vec4 view = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp( how.w * large * ( 0.7 + 0.6 * seed.x ) * projectionMatrix[1][1] * scale / max( - view.z, 0.1 ), 1.0, 180.0 );
}`;

const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying float vSoft;
void main() {
  float d = length( gl_PointCoord - 0.5 ) * 2.0;
  float a = 1.0 - smoothstep( 0.0, 1.0, d );
  a = mix( a * a, a * a * ( 3.0 - 2.0 * a ), vSoft );
  if ( a < 0.004 ) discard;
  gl_FragColor = vColor * a;
}`;

export class Air {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly density: number;
  private ground: ReturnType<typeof risers> = [];
  private fires: readonly Flame[] = [];
  private fireKey = '';

  constructor(density: number) {
    this.density = Math.min(1, density);
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      uniforms: {
        time: { value: 0 },
        scale: { value: 500 },
        look: { value: KINDS.map((kind) => { const { color, bright, cover } = LOOKS[kind]; const c = new Color(color); return new Vector4(c.r * bright, c.g * bright, c.b * bright, cover); }) },
        way: { value: KINDS.map((kind) => { const { rise, stray, life, size } = LOOKS[kind]; return new Vector4(rise, stray, life, size); }) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.points = new Points(new BufferGeometry(), material);
    this.points.name = 'air';
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
    this.points.onBeforeRender = (renderer) => {
      material.uniforms.scale.value = (renderer.getRenderTarget()?.height ?? renderer.domElement.height) / 2;
    };
  }

  /** How bright mist and smoke are: they have no light of their own. */
  set daylight(value: number) {
    const look = this.points.material.uniforms.look.value as Vector4[];
    for (const kind of ['smoke', 'mist', 'bubble'] as const) {
      const { color, bright } = LOOKS[kind];
      const c = new Color(color).multiplyScalar(bright * value);
      look[KINDS.indexOf(kind)].set(c.r, c.g, c.b, LOOKS[kind].cover);
    }
  }

  setBoard(board: Board, field: HeightField) {
    this.ground = risers(board, field, Math.round(MOST_GROUND * this.density));
    this.build();
  }

  setFires(flames: readonly Flame[]) {
    const fires = flames.filter((flame) => flame.size > 0.05).sort((a, b) => b.size - a.size).slice(0, MOST_FIRES);
    const key = fires.map((f) => `${f.x.toFixed(2)},${f.y.toFixed(2)},${f.z.toFixed(2)},${f.size.toFixed(2)}`).join(';');
    if (key === this.fireKey) return;
    this.fireKey = key;
    this.fires = fires;
    this.build();
  }

  private build() {
    const place: number[] = [];
    const seed: number[] = [];
    const tone: number[] = [];
    const add = (kind: AirKind, x: number, y: number, z: number, color?: Color) => {
      const n = place.length / 3;
      place.push(x, y, z);
      seed.push(hash2(n, 1, 9), hash2(n, 2, 9), hash2(n, 3, 9), KINDS.indexOf(kind));
      if (color) tone.push(color.r, color.g, color.b);
      else tone.push(1, 1, 1);
    };
    for (const one of this.ground) add(one.kind, one.x, one.y, one.z);
    const base = new Color(LOOKS.spark.color);
    for (const { x, y, z, size, color } of this.fires) {
      // Candles only glow. A fire throws sparks, and a large one smokes.
      const sparks = Math.round(Math.min(12, (size - 0.1) * 26) * (0.4 + 0.6 * this.density));
      const c = new Color(color ?? '#ff9a3c');
      const tint = new Color(c.r / base.r, c.g / Math.max(0.05, base.g), Math.min(8, c.b / Math.max(0.05, base.b)));
      for (let i = 0; i < sparks; i++) add('spark', x + (hash2(i, x, 11) - 0.5) * size * 0.5, y + size * 0.4, z + (hash2(i, z, 12) - 0.5) * size * 0.5, tint);
      if (size > 0.24) for (let i = 0; i < 4; i++) add('smoke', x, y + size * 1.1, z);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
    geometry.setAttribute('seed', new Float32BufferAttribute(seed, 4));
    geometry.setAttribute('tone', new Float32BufferAttribute(tone, 3));
    this.points.geometry.dispose();
    this.points.geometry = geometry;
    this.points.visible = place.length > 0;
  }

  update(time: number) {
    this.points.material.uniforms.time.value = time;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
