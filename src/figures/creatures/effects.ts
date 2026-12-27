import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type IUniform,
  NormalBlending,
  type Object3D,
  Points,
  ShaderMaterial,
} from 'three';
import { seeded } from '@/core/random';
import type { Words } from './words';

/** Small living things around a creature: flames, smoke, snow, sparks, drops and flies. */
type Kind = 'flames' | 'embers' | 'smoke' | 'frost' | 'mist' | 'dust' | 'sparkle' | 'flies' | 'dripping' | 'lightning';
const NUMBER: Record<Kind, number> = { flames: 0, embers: 1, smoke: 2, frost: 3, mist: 4, dust: 4, sparkle: 5, flies: 6, dripping: 7, lightning: 8 };
const COUNT: Record<Kind, number> = { flames: 90, embers: 34, smoke: 26, frost: 34, mist: 20, dust: 14, sparkle: 30, flies: 16, dripping: 18, lightning: 26 };
const BRIGHT = new Set<Kind>(['flames', 'embers', 'sparkle', 'lightning', 'frost']);

const VERTEX = /* glsl */ `
attribute vec4 seed;
uniform float time, size, tall, pixels;
uniform int kind;
varying float vLife;
varying vec4 vSeed;
void main() {
  vec3 p = position;
  float speed = kind == 0 ? 1.25 : kind == 1 ? 0.5 : kind == 2 ? 0.32 : kind == 3 ? 0.4 : kind == 4 ? 0.16 : kind == 5 ? 0.6 : kind == 6 ? 0.0 : kind == 7 ? 0.75 : 2.6;
  float t = fract( time * speed * ( 0.75 + seed.x * 0.5 ) + seed.y );
  float s = size;
  float w = time * 2.0 + seed.z * 40.0;
  if ( kind == 0 ) { p.y += t * tall * ( 0.12 + 0.2 * seed.w ); p.x += sin( w ) * tall * 0.012; s *= ( 1.0 - t ) * ( 0.7 + seed.w * 0.7 ); }
  else if ( kind == 1 ) { p.y += t * tall * 0.75; p.xz += vec2( sin( w + t * 5.0 ), cos( w * 0.8 + t * 4.0 ) ) * tall * 0.07 * t; s *= 0.16 * ( 1.0 - t * 0.6 ); }
  else if ( kind == 2 ) { p.y += t * tall * 0.65; p.xz += vec2( sin( w * 0.3 ), cos( w * 0.27 ) ) * tall * 0.12 * t; s *= 1.0 + t * 2.4; }
  else if ( kind == 3 ) { p.y -= t * p.y; p.xz += vec2( sin( w * 0.6 ), cos( w * 0.5 ) ) * tall * 0.05; s *= 0.16; }
  else if ( kind == 4 ) { p.y = tall * ( 0.03 + 0.09 * seed.w ); p.xz *= 1.0 + t * 0.5; s *= 1.6 + t * 2.0; }
  else if ( kind == 5 ) { p += ( seed.xyz - 0.5 ) * tall * 0.3; p.y += t * tall * 0.06; s *= 0.28 * abs( sin( t * 3.14159 ) ); }
  else if ( kind == 6 ) { float r = tall * ( 0.18 + seed.w * 0.3 ); p = vec3( sin( w * ( 0.5 + seed.x ) ) * r, tall * ( 0.55 + seed.y * 0.55 ) + sin( w * 1.7 ) * tall * 0.05, cos( w * ( 0.4 + seed.z ) ) * r ); s *= 0.1; }
  else if ( kind == 7 ) { p.y -= t * t * p.y; s *= 0.16; }
  else { p += ( seed.xyz - 0.5 ) * tall * 0.12; s *= step( 0.72, fract( sin( floor( time * 9.0 ) * 12.9 + seed.y * 78.0 ) * 43758.5 ) ) * 1.1; }
  vLife = t;
  vSeed = seed;
  vec4 view = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * view;
  float scale = length( modelMatrix[ 1 ].xyz );
  gl_PointSize = min( 220.0, s * scale * pixels * projectionMatrix[ 1 ][ 1 ] * 0.5 / gl_Position.w );
}`;
const FRAGMENT = /* glsl */ `
uniform vec3 tone, tone2;
uniform int kind;
uniform float time;
varying float vLife;
varying vec4 vSeed;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length( q );
  vec3 c = tone;
  float a = 0.0;
  if ( kind == 0 ) {
    float n = noise( q * 2.2 + vec2( vSeed.x * 20.0, time * 3.0 ) );
    float body = 1.0 - smoothstep( 0.25, 0.85, length( vec2( q.x * ( 1.3 - q.y * 0.6 ), q.y * 0.9 ) ) + n * 0.35 );
    c = mix( tone, tone2, smoothstep( 0.25, 0.95, body ) * ( 1.0 - vLife ) ) * 1.5;
    a = body * ( 1.0 - vLife ) * 0.62;
  } else if ( kind == 1 ) { a = ( 1.0 - smoothstep( 0.2, 1.0, r ) ) * ( 1.0 - vLife ); c = mix( tone, tone2, 0.4 ) * 2.4; }
  else if ( kind == 2 || kind == 4 ) {
    float n = noise( q * 1.8 + vSeed.xy * 20.0 + time * 0.2 );
    a = ( 1.0 - smoothstep( 0.1, 1.0, r + n * 0.4 ) ) * sin( vLife * 3.14159 ) * ( kind == 2 ? 0.3 : 0.2 );
  } else if ( kind == 3 ) { a = ( 1.0 - smoothstep( 0.3, 1.0, r ) ) * sin( vLife * 3.14159 ) * 0.8; c = tone * 1.3; }
  else if ( kind == 5 ) { float star = max( 0.0, 1.0 - abs( q.x * q.y ) * 26.0 - r ); a = star; c = mix( tone, vec3( 1.0 ), star * 0.6 ) * 2.2; }
  else if ( kind == 6 ) { a = step( r, 0.7 ) * 0.9; c = vec3( 0.02 ); }
  else if ( kind == 7 ) { a = ( 1.0 - smoothstep( 0.5, 0.95, length( q * vec2( 1.5, 0.9 ) ) ) ) * 0.85; }
  else { float x = q.x + ( noise( vec2( q.y * 4.0 + vSeed.x * 50.0, floor( time * 18.0 ) ) ) - 0.5 ) * 1.1; a = smoothstep( 0.16, 0.0, abs( x ) ) * ( 1.0 - q.y * q.y ); c = mix( tone, vec3( 1.0 ), a * 0.7 ) * 2.6; }
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( c, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export interface Effects {
  add(to: Object3D): void;
  update(time: number): void;
  dispose(): void;
}

/** `points` are places on the skin of the resting model, in the space of the object they are added to. */
export function effectsFor(words: Words, accent: string, primary: string, points: ArrayLike<number>, tall: number, seed: number): Effects | null {
  const kinds = (Object.keys(NUMBER) as Kind[]).filter((k) => words.has(k));
  if (words.has('fire', 'wings:fire') && !kinds.includes('flames')) kinds.push('flames');
  if (words.has('steam') && !kinds.includes('mist')) kinds.push('mist');
  if (words.has('shadow') && !kinds.includes('smoke')) kinds.push('smoke');
  if (!kinds.length || points.length < 9) return null;
  const random = seeded(seed);
  const clock: IUniform<number> = { value: 0 };
  const made = kinds.map((kind) => {
    const n = COUNT[kind];
    const position = new Float32Array(n * 3);
    const seeds = new Float32Array(n * 4);
    const count = points.length / 3;
    for (let i = 0; i < n; i++) {
      let best = Math.floor(random() * count);
      for (let k = 0; k < 3; k++) {
        const other = Math.floor(random() * count);
        const higher = points[other * 3 + 1] > points[best * 3 + 1];
        if (kind === 'dripping' ? !higher && k > 1 : higher && (kind === 'flames' || kind === 'smoke')) best = other;
      }
      position.set([points[best * 3], points[best * 3 + 1], points[best * 3 + 2]], i * 3);
      seeds.set([random(), random(), random(), random()], i * 4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setAttribute('seed', new BufferAttribute(seeds, 4));
    const tones: Record<Kind, [string, string]> = {
      flames: [warm(accent), '#fff0a8'],
      embers: [warm(accent), '#ffd070'],
      smoke: [words.has('shadow') ? '#0c0a12' : '#55504c', '#000000'],
      frost: ['#dff2ff', '#ffffff'],
      mist: [words.has('shadow') ? '#15121c' : '#cfd6dc', '#ffffff'],
      dust: ['#a58f6c', '#ffffff'],
      sparkle: [accent, '#ffffff'],
      flies: ['#050505', '#000000'],
      dripping: [words.has('slime', 'translucent') ? primary : mixWater(primary), '#ffffff'],
      lightning: [accent, '#ffffff'],
    };
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: BRIGHT.has(kind) ? AdditiveBlending : NormalBlending,
      uniforms: {
        time: clock,
        kind: { value: NUMBER[kind] },
        size: { value: tall * (kind === 'flames' ? 0.2 : kind === 'smoke' || kind === 'mist' || kind === 'dust' ? 0.2 : 0.16) },
        tall: { value: tall },
        pixels: { value: 900 },
        tone: { value: new Color(tones[kind][0]) },
        tone2: { value: new Color(tones[kind][1]) },
      },
    });
    const cloud = new Points(geometry, material);
    cloud.frustumCulled = false;
    cloud.renderOrder = 3;
    cloud.onBeforeRender = (renderer) => {
      material.uniforms.pixels.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height;
    };
    return cloud;
  });
  return {
    add: (to) => made.forEach((c) => to.add(c)),
    update: (time) => {
      clock.value = time;
    },
    dispose: () => {
      for (const c of made) {
        c.geometry.dispose();
        c.material.dispose();
      }
    },
  };
}
const warm = (c: string) => {
  const { r, g, b } = new Color(c);
  // Dark or grey accents still burn like fire.
  return Math.max(r, g, b) - Math.min(r, g, b) < 0.12 ? '#ff6a1a' : c;
};
const mixWater = (c: string) => `#${new Color(c).lerp(new Color('#9fc4d8'), 0.5).getHexString()}`;
