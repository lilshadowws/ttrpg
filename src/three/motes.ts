import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  NormalBlending,
  Points,
  ShaderMaterial,
  type ColorRepresentation,
} from 'three';
import { seeded } from '@/core/random';

/**
 * Small things that float in the air: dust in a sunbeam, sparks, fireflies, snow, rain and magic.
 * They move on the graphics card, so thousands cost almost nothing. Bright ones bloom.
 */
export type MoteKind = 'dust' | 'embers' | 'fireflies' | 'snow' | 'rain' | 'magic';

export interface MoteOptions {
  kind: MoteKind;
  count?: number;
  /** Size of the box they live in. */
  size?: [x: number, y: number, z: number];
  color?: ColorRepresentation;
  /** Above 1 they bloom. */
  brightness?: number;
  seed?: number;
}

const LOOKS: Record<MoteKind, { count: number; color: string; brightness: number; dot: number; fall: number; sway: number; blink: number; additive: boolean }> = {
  dust: { count: 260, color: '#ffe6bd', brightness: 0.8, dot: 0.02, fall: -0.02, sway: 0.25, blink: 0.4, additive: true },
  embers: { count: 160, color: '#ff8a3a', brightness: 5, dot: 0.028, fall: 0.55, sway: 0.3, blink: 0.8, additive: true },
  fireflies: { count: 70, color: '#d8ff8a', brightness: 5, dot: 0.05, fall: 0, sway: 0.9, blink: 1, additive: true },
  snow: { count: 900, color: '#ffffff', brightness: 1, dot: 0.035, fall: -0.7, sway: 0.35, blink: 0, additive: false },
  rain: { count: 900, color: '#bcd4ea', brightness: 0.7, dot: 0.05, fall: -9, sway: 0, blink: 0, additive: true },
  magic: { count: 200, color: '#9fd0ff', brightness: 4, dot: 0.035, fall: 0.22, sway: 0.5, blink: 0.9, additive: true },
};

export interface Motes extends Points<BufferGeometry, ShaderMaterial> {
  update(time: number): void;
  dispose(): void;
}

export function createMotes(options: MoteOptions): Motes {
  const look = LOOKS[options.kind];
  const count = options.count ?? look.count;
  const size = options.size ?? [16, 6, 16];
  const random = seeded(options.seed ?? 5);
  const place = new Float32Array(count * 3);
  const random4 = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    place.set([(random() - 0.5) * size[0], random() * size[1], (random() - 0.5) * size[2]], i * 3);
    random4.set([random(), random(), random(), random()], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
  geometry.setAttribute('seed', new Float32BufferAttribute(random4, 4));
  const color = new Color(options.color ?? look.color).multiplyScalar(options.brightness ?? look.brightness);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: look.additive ? AdditiveBlending : NormalBlending,
    uniforms: {
      time: { value: 0 },
      color: { value: color },
      box: { value: size[1] },
      dot: { value: look.dot },
      fall: { value: look.fall },
      sway: { value: look.sway },
      blink: { value: look.blink },
      stretch: { value: options.kind === 'rain' ? 1 : 0 },
      scale: { value: 500 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float time, box, dot, fall, sway, scale;
      varying float vLife;
      varying float vBlink;
      void main() {
        vec3 p = position;
        float speed = fall * ( 0.6 + 0.8 * seed.x );
        p.y = mod( p.y + time * speed, box );
        vLife = smoothstep( 0.0, 0.12, p.y / box ) * smoothstep( 1.0, 0.75, p.y / box );
        p.x += sin( time * ( 0.3 + seed.y ) + seed.z * 6.283 ) * sway;
        p.z += cos( time * ( 0.25 + seed.z ) + seed.w * 6.283 ) * sway;
        p.y += sin( time * ( 0.4 + seed.w ) + seed.x * 6.283 ) * sway * 0.3;
        vBlink = 0.5 + 0.5 * sin( time * ( 0.8 + 2.4 * seed.w ) + seed.y * 6.283 );
        vec4 view = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp( dot * ( 0.5 + seed.x ) * projectionMatrix[1][1] * scale / max( - view.z, 0.1 ), 1.0, 64.0 );
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float blink, stretch;
      varying float vLife;
      varying float vBlink;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        if ( stretch > 0.5 ) q.x *= 9.0;
        float d = length( q ) * 2.0;
        float a = smoothstep( 1.0, 0.1, d );
        a *= a * vLife * mix( 1.0, vBlink * vBlink, blink );
        if ( a < 0.004 ) discard;
        gl_FragColor = vec4( color, a );
      }`,
  });
  const points = new Points(geometry, material) as Motes;
  points.frustumCulled = false;
  points.onBeforeRender = (renderer) => {
    material.uniforms.scale.value = (renderer.getRenderTarget()?.height ?? renderer.domElement.height) / 2;
  };
  points.update = (time) => {
    material.uniforms.time.value = time;
  };
  points.dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return points;
}
