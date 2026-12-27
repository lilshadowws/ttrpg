/** Sparks, dust, frost, petals and stars: small things that fly up where a die lands, and trails of light. */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  ShaderMaterial,
  type ColorRepresentation,
} from 'three';
import { seeded } from '@/core/random';
import type { LandingId } from '../design/types';

const ROOM = 1400;
/** round and hot, soft cloud, four-pointed star, petal, flake */
const FORMS = { spark: 0, dust: 1, star: 2, petal: 3, flake: 4 } as const;

const VERTEX = /* glsl */ `
attribute vec3 aSpeed;
attribute vec4 aLife;   /* born, seconds, size, form */
attribute vec4 aColor;  /* colour, how fast it falls */
uniform float uTime;
uniform float uPixels;
varying vec4 vColor;
varying vec2 vForm;
void main() {
  float age = uTime - aLife.x;
  float t = age / aLife.y;
  if ( age < 0.0 || t >= 1.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = 0.0; return; }
  float form = aLife.w;
  float drag = form == 1.0 ? 2.6 : form >= 3.0 ? 1.7 : 1.1;
  float way = ( 1.0 - exp( - drag * age ) ) / drag;
  vec3 p = position + aSpeed * way;
  p.y -= aColor.w * age * age * 0.5;
  if ( form >= 3.0 ) p.xz += vec2( sin( age * 3.0 + position.x * 9.0 ), cos( age * 2.6 + position.z * 7.0 ) ) * 0.25 * t;
  /* Sparks hop once on the floor. */
  p.y = form == 1.0 ? max( p.y, 0.05 ) : abs( p.y ) * ( p.y < 0.0 ? 0.35 : 1.0 ) + 0.03;
  float grow = form == 1.0 ? 0.6 + 1.8 * t : 1.0 - t * t * 0.7;
  float fade = form == 1.0 ? ( 1.0 - t ) * 0.32 : 1.0 - t * t;
  vColor = vec4( aColor.rgb, fade );
  vForm = vec2( form, age * 4.0 + position.x * 11.0 );
  vec4 view = viewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * view;
  gl_PointSize = clamp( aLife.z * grow * uPixels * projectionMatrix[ 1 ][ 1 ] / - view.z, 1.5, 180.0 );
}`;

const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec2 vForm;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float form = floor( vForm.x + 0.5 );
  float c = cos( vForm.y ), s = sin( vForm.y );
  vec2 q = vec2( c * p.x - s * p.y, s * p.x + c * p.y );
  float a;
  vec3 color = vColor.rgb;
  float cover = 0.0;
  if ( form < 0.5 ) { float r = length( p ); a = smoothstep( 1.0, 0.0, r ); a *= a; color *= 1.0 + 2.5 * smoothstep( 0.45, 0.0, r ); }
  else if ( form < 1.5 ) { a = smoothstep( 1.0, 0.1, length( p ) ); a *= a; cover = 0.75; }
  else if ( form < 2.5 ) { vec2 b = abs( p ); a = smoothstep( 0.28, 0.0, sqrt( b.x ) * sqrt( b.y ) ) * smoothstep( 1.0, 0.2, length( p ) ); }
  else if ( form < 3.5 ) { float w = 0.42 * ( 1.0 - q.y * q.y ) * ( 1.0 + 0.4 * q.y ); a = smoothstep( w, w - 0.12, abs( q.x ) ); color *= 0.75 + 0.35 * q.y; cover = 1.0; }
  else { float k = 0.0; for ( int i = 0; i < 3; i ++ ) { float t = float( i ) * 1.0472; float d = abs( q.x * sin( t ) - q.y * cos( t ) ); k = max( k, smoothstep( 0.13, 0.03, d ) ); } a = k * smoothstep( 1.0, 0.75, length( p ) ); cover = 0.3; }
  a *= vColor.a;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( color * a, a * cover );
}`;

export class Bursts {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly from = new BufferAttribute(new Float32Array(ROOM * 3), 3);
  private readonly speed = new BufferAttribute(new Float32Array(ROOM * 3), 3);
  private readonly life = new BufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly color = new BufferAttribute(new Float32Array(ROOM * 4), 4);
  private next = 0;
  private time = 0;
  private busyUntil = 0;
  private readonly random = seeded(1234);
  private readonly tint = new Color();

  constructor() {
    const geometry = new BufferGeometry();
    for (const [name, attribute] of [['position', this.from], ['aSpeed', this.speed], ['aLife', this.life], ['aColor', this.color]] as const) {
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    }
    this.life.array.fill(-1e6);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uTime: { value: 0 }, uPixels: { value: 400 } },
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      premultipliedAlpha: true,
    });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.visible = false;
  }

  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number, seconds: number, size: number, form: number, fall: number, bright: number) {
    const i = this.next;
    this.next = (this.next + 1) % ROOM;
    this.from.setXYZ(i, x, y, z);
    this.speed.setXYZ(i, vx, vy, vz);
    this.life.setXYZW(i, this.time, seconds, size, form);
    this.color.setXYZW(i, this.tint.r * bright, this.tint.g * bright, this.tint.b * bright, fall);
    this.busyUntil = Math.max(this.busyUntil, this.time + seconds);
  }

  /** What flies up when a die lands. Force from 0 to 1. */
  land(kind: LandingId, x: number, z: number, color: ColorRepresentation, force: number) {
    if (kind === 'none' || kind === 'ripple') return;
    const r = this.random;
    this.tint.set(color);
    const count = Math.round({ sparks: 26, dust: 14, frost: 18, petals: 12, stars: 16 }[kind] * (0.35 + force * 0.75));
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2;
      const out = 0.35 + r() * 0.65;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      if (kind === 'sparks') this.put(x + c * 0.5, 0.1, z + s * 0.5, c * out * 9, 4 + r() * 11 * force, s * out * 9, 0.4 + r() * 0.5, 0.09 + r() * 0.08, FORMS.spark, 26, 5);
      else if (kind === 'dust') {
        this.tint.set(color).lerp(new Color('#cbb79a'), 0.7);
        this.put(x + c * 0.7, 0.1, z + s * 0.7, c * out * 3.4, 0.6 + r() * 1.5, s * out * 3.4, 0.7 + r() * 0.6, 0.7 + r() * 0.6, FORMS.dust, 0, 0.5);
      } else if (kind === 'frost') this.put(x + c * 0.6, 0.2, z + s * 0.6, c * out * 5, 2 + r() * 4, s * out * 5, 0.8 + r() * 0.7, 0.16 + r() * 0.2, FORMS.flake, 3.4, 2.2);
      else if (kind === 'petals') this.put(x + c * 0.5, 0.2, z + s * 0.5, c * out * 5, 3 + r() * 5, s * out * 5, 1.2 + r() * 1, 0.24 + r() * 0.14, FORMS.petal, 4.5, 0.85);
      else this.put(x + c * 0.6, 0.3, z + s * 0.6, c * out * 5, 2 + r() * 6, s * out * 5, 0.6 + r() * 0.7, 0.2 + r() * 0.3, FORMS.star, 3, 3.6);
    }
  }

  /** One bit of a trail. */
  trail(x: number, y: number, z: number, color: ColorRepresentation, size: number) {
    const r = this.random;
    this.tint.set(color);
    this.put(x + (r() - 0.5) * size, Math.max(0.1, y + (r() - 0.5) * size), z + (r() - 0.5) * size, 0, 0, 0, 0.3 + r() * 0.3, 0.12 + r() * 0.16, FORMS.spark, 0.5, 2.6);
  }

  /** A fountain around a die, for a critical success. */
  celebrate(x: number, y: number, z: number, color: ColorRepresentation, amount = 1) {
    const r = this.random;
    this.tint.set(color);
    for (let i = 0; i < 70 * amount; i++) {
      const a = r() * Math.PI * 2;
      const out = Math.sqrt(r()) * 6;
      const star = r() < 0.4;
      this.put(x, y, z, Math.cos(a) * out, 7 + r() * 12, Math.sin(a) * out, 0.8 + r() * 0.9, star ? 0.22 + r() * 0.3 : 0.08 + r() * 0.08, star ? FORMS.star : FORMS.spark, 16, star ? 3 : 5);
    }
  }

  update(time: number, pixels: number) {
    this.time = time;
    const { uniforms } = this.points.material;
    uniforms.uTime.value = time;
    uniforms.uPixels.value = pixels;
    this.points.visible = time < this.busyUntil + 0.1;
    if (this.points.visible) for (const a of [this.from, this.speed, this.life, this.color]) a.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
