/** The mist over places that nobody has explored yet. A few drifting layers that hide what lies below. */

import { BufferAttribute, BufferGeometry, Color, DataTexture, LinearFilter, Mesh, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2 } from 'three';
import type { HeightField } from './field';

const VERTEX = /* glsl */ `
attribute float layer;
varying vec2 vAt;
varying float vLayer;
varying float vFar;
void main() {
  vAt = position.xz;
  vLayer = layer;
  vec4 eye = modelViewMatrix * vec4( position, 1.0 );
  vFar = - eye.z;
  gl_Position = projectionMatrix * eye;
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vLayer;
varying float vFar;
uniform sampler2D hidden;
uniform vec2 size;
uniform float time;
uniform vec3 dark;
uniform vec3 light;
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
float fbm( vec2 p ) { return noise( p ) * 0.52 + noise( p * 2.07 + 3.1 ) * 0.27 + noise( p * 4.3 + 7.7 ) * 0.14 + noise( p * 8.9 ) * 0.07; }
void main() {
  vec2 drift = vec2( time * 0.05, - time * 0.032 ) * ( 0.6 + vLayer * 0.7 );
  float cloud = fbm( vAt * 0.62 + drift + vLayer * 3.7 );
  vec2 wobble = vec2( cloud, fbm( vAt.yx * 0.62 - drift + 9.0 ) ) - 0.5;
  float cover = texture2D( hidden, ( vAt + wobble * 0.55 ) / size ).r;
  float solid = smoothstep( 0.42, 0.62, cover );
  float puff = smoothstep( 0.3 + vLayer * 0.34, 0.62 + vLayer * 0.34, cloud );
  float a = vLayer < 0.05 ? solid : solid * puff * 0.8;
  if ( a < 0.01 ) discard;
  vec3 color = mix( dark, light, cloud * 0.55 + vLayer * 0.42 );
  gl_FragColor = vec4( color, a );
}`;

export class Blanket {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly texture: DataTexture;
  private goal = new Float32Array(1);
  private now = new Float32Array(1);
  private moving = false;
  private readonly layers: number;

  constructor(layers: number) {
    this.layers = layers;
    this.texture = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    this.mesh = new Mesh(
      new BufferGeometry(),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          hidden: { value: this.texture },
          size: { value: new Vector2(1, 1) },
          time: { value: 0 },
          dark: { value: new Color('#0b0f1a') },
          light: { value: new Color('#3a465e') },
        },
      }),
    );
    this.mesh.renderOrder = 5;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Colours of the mist, taken from the light around the board. */
  tint(dark: Color, light: Color) {
    this.mesh.material.uniforms.dark.value.copy(dark);
    this.mesh.material.uniforms.light.value.copy(light);
  }

  /** `hidden` has a 1 for every cell that is covered. Null takes the mist away. */
  set(hidden: Uint8Array | null, field: HeightField, instant: boolean) {
    this.mesh.visible = hidden !== null;
    if (!hidden) return;
    const { width, depth } = field;
    const image = this.texture.image as unknown as { data: Uint8Array; width: number; height: number };
    if (image.width !== width || image.height !== depth) {
      this.texture.dispose();
      this.texture.image = { data: new Uint8Array(width * depth * 4).fill(255), width, height: depth } as unknown as typeof this.texture.image;
      this.now = new Float32Array(width * depth).fill(1);
      this.goal = new Float32Array(width * depth).fill(1);
      this.mesh.material.uniforms.size.value.set(width, depth);
      instant = true;
    }
    this.goal = Float32Array.from(hidden);
    if (instant) this.now = this.goal.slice();
    this.moving = true;
    this.shape(hidden, field);
  }

  /** The mist lies over the ground around it, so that no edges show below. */
  private shape(hidden: Uint8Array, field: HeightField) {
    const { width, depth } = field;
    const heights = new Float32Array((width + 1) * (depth + 1));
    const known = new Float32Array(width * depth);
    for (let i = 0; i < known.length; i++) known[i] = hidden[i] ? -Infinity : Math.max(field.level(i), field.liquid[i]);
    // Heights spread from the explored places into the mist.
    let edge: number[] = [];
    for (let i = 0; i < known.length; i++) if (known[i] > -Infinity) edge.push(i);
    if (!edge.length) known.fill(0);
    while (edge.length) {
      const next: number[] = [];
      for (const i of edge) {
        const x = i % width;
        for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
          if (j < 0 || j >= known.length || known[j] > -Infinity) continue;
          known[j] = known[i];
          next.push(j);
        }
      }
      edge = next;
    }
    for (let z = 0; z <= depth; z++)
      for (let x = 0; x <= width; x++) {
        let top = -Infinity;
        for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
          const [cx, cz] = [x + dx, z + dz];
          if (cx >= 0 && cz >= 0 && cx < width && cz < depth) top = Math.max(top, known[cz * width + cx]);
        }
        heights[z * (width + 1) + x] = top;
      }
    const position: number[] = [];
    const layer: number[] = [];
    const index: number[] = [];
    for (let l = 0; l < this.layers; l++) {
      const start = position.length / 3;
      const t = this.layers === 1 ? 0 : l / (this.layers - 1);
      for (let z = 0; z <= depth; z++)
        for (let x = 0; x <= width; x++) {
          position.push(x, heights[z * (width + 1) + x] + 0.05 + t * 0.62, z);
          layer.push(t);
        }
      for (let z = 0; z < depth; z++)
        for (let x = 0; x < width; x++) {
          // Cells without mist around them need no mesh.
          let near = false;
          for (let dz = -1; dz <= 1 && !near; dz++)
            for (let dx = -1; dx <= 1 && !near; dx++) {
              const [cx, cz] = [x + dx, z + dz];
              near = cx >= 0 && cz >= 0 && cx < width && cz < depth && (hidden[cz * width + cx] === 1 || this.now[cz * width + cx] > 0.02);
            }
          if (!near) continue;
          const a = start + z * (width + 1) + x;
          index.push(a, a + width + 1, a + 1, a + 1, a + width + 1, a + width + 2);
        }
    }
    this.mesh.geometry.dispose();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('layer', new BufferAttribute(new Float32Array(layer), 1));
    geometry.setIndex(index);
    this.mesh.geometry = geometry;
  }

  update(delta: number, time: number) {
    if (!this.mesh.visible) return;
    this.mesh.material.uniforms.time.value = time;
    if (!this.moving) return;
    const { data } = this.texture.image as unknown as { data: Uint8Array };
    let moving = false;
    for (let i = 0; i < this.now.length; i++) {
      const gap = this.goal[i] - this.now[i];
      if (Math.abs(gap) > 0.004) {
        this.now[i] += Math.sign(gap) * Math.min(Math.abs(gap), delta * 2.2);
        moving = true;
      }
      data[i * 4] = this.now[i] * 255;
    }
    this.moving = moving;
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
