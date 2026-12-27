/** All fires on the board in one draw call. Each flame turns to the camera and is bright enough to bloom. */

import {
  AdditiveBlending,
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import type { Flame } from '@/figures/props/kit';

const VERTEX = /* glsl */ `
attribute vec4 place;
attribute vec4 tone;
varying vec2 vUv;
varying vec4 vTone;
varying float vHigh;
void main() {
  vUv = uv;
  vTone = tone;
  vec3 eye = cameraPosition - place.xyz;
  float steep = smoothstep( 0.55, 0.98, normalize( eye ).y );
  vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), eye ) + vec3( 1e-5, 0.0, 0.0 ) );
  vec3 up = normalize( mix( vec3( 0.0, 1.0, 0.0 ), cross( normalize( eye ), right ), steep ) );
  float size = place.w;
  vec3 at = place.xyz + right * ( uv.x - 0.5 ) * size * 1.05 + up * ( uv.y - 0.12 - steep * 0.3 ) * size * 1.5;
  vHigh = steep;
  gl_Position = projectionMatrix * viewMatrix * vec4( at, 1.0 );
}`;

const FRAGMENT = /* glsl */ `
uniform float time;
varying vec2 vUv;
varying vec4 vTone;
varying float vHigh;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
void main() {
  float seed = vTone.a * 37.0;
  float t = time * 1.7 + seed;
  vec2 p = vec2( vUv.x - 0.5, vUv.y );
  float n = noise( vec2( p.x * 5.0 + seed, p.y * 3.2 - t * 2.1 ) ) * 0.65 + noise( vec2( p.x * 11.0 - seed, p.y * 7.0 - t * 3.6 ) ) * 0.35;
  p.x += ( n - 0.5 ) * 0.34 * p.y;
  p.x += sin( t * 1.3 + p.y * 3.0 ) * 0.035 * p.y;
  float wide = 0.27 * pow( max( 0.0, p.y * 1.25 ), 0.42 ) * pow( max( 0.0, 1.0 - p.y ), 0.85 ) * 1.55;
  float body = 1.0 - smoothstep( 0.35, 1.0, abs( p.x ) / max( wide, 0.001 ) );
  body *= smoothstep( 0.0, 0.1, p.y ) * ( 0.72 + n * 0.55 );
  body *= 1.0 - smoothstep( 0.62 + n * 0.28, 1.0, p.y );
  float core = smoothstep( 0.45, 0.95, body * ( 1.25 - p.y * 0.8 ) );
  vec3 cool = vTone.rgb * vec3( 1.0, 0.32, 0.12 );
  vec3 color = mix( cool, vTone.rgb, smoothstep( 0.1, 0.55, body ) );
  color = mix( color, vec3( 1.0, 0.86, 0.55 ) * ( vTone.rgb * 0.5 + 0.6 ), core );
  color *= 1.1 + core * 6.5 + body * 1.8;
  float glow = exp( - dot( ( vUv - vec2( 0.5, 0.34 ) ) * vec2( 1.0, 1.0 ), ( vUv - vec2( 0.5, 0.34 ) ) ) * 22.0 );
  gl_FragColor = vec4( color * body + vTone.rgb * glow * 0.2, 1.0 );
  if ( max( gl_FragColor.r, max( gl_FragColor.g, gl_FragColor.b ) ) < 0.004 ) discard;
}`;

export class Flames {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private room = 0;

  constructor() {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    geometry.setAttribute('uv', quad.getAttribute('uv'));
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.reserve(16);
    geometry.instanceCount = 0;
  }

  private reserve(count: number) {
    if (count <= this.room) return;
    this.room = Math.max(count, this.room * 2);
    for (const name of ['place', 'tone']) {
      const attribute = new InstancedBufferAttribute(new Float32Array(this.room * 4), 4);
      attribute.setUsage(DynamicDrawUsage);
      this.mesh.geometry.setAttribute(name, attribute);
    }
  }

  set(flames: readonly Flame[]) {
    this.reserve(flames.length);
    const place = this.mesh.geometry.getAttribute('place') as InstancedBufferAttribute;
    const tone = this.mesh.geometry.getAttribute('tone') as InstancedBufferAttribute;
    const color = new Color();
    flames.forEach((flame, i) => {
      color.set(flame.color ?? '#ff8a2a');
      place.setXYZW(i, flame.x, flame.y, flame.z, flame.size);
      tone.setXYZW(i, color.r, color.g, color.b, (flame.x * 7.31 + flame.z * 3.17) % 1);
    });
    place.needsUpdate = tone.needsUpdate = true;
    this.mesh.geometry.instanceCount = flames.length;
    this.mesh.visible = flames.length > 0;
  }

  update(time: number) {
    this.mesh.material.uniforms.time.value = time;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
