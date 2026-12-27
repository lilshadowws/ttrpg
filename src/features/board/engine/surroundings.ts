/** What the board stands on: a wooden tray on a table, a floating island, the open sea or the stars. */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  SRGBColorSpace,
  Vector2,
  type Material,
} from 'three';
import { block, extrude } from '@/figures/sculpt/solids';
import { createSurface, patchMaterial, type PlanarReflection, type Stage } from '@/three';
import { fbm2, hash2 } from '../model/rng';
import type { Board, TableStyle } from '../model/types';
import type { HeightField } from './field';

/** Space between the board and the rim of its tray. */
const RIM = 0.42;

function meshOf(raw: { position: ArrayLike<number>; normal: ArrayLike<number>; index: ArrayLike<number> }, material: Material): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(raw.position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(raw.normal), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array((raw.position.length / 3) * 2), 2));
  geometry.setIndex(Array.from(raw.index));
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

const MIST = /* glsl */ `
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + 1.0 ), f.x ), f.y ); }
float fbm( vec2 p ) { return noise( p ) * 0.5 + noise( p * 2.1 + 3.0 ) * 0.27 + noise( p * 4.3 + 7.0 ) * 0.15 + noise( p * 9.0 ) * 0.08; }
`;

export class Surroundings {
  readonly group = new Group();
  private readonly stage: Stage;
  private readonly clocks: { value: number }[] = [];
  private owned: { dispose(): void }[] = [];
  private mirror: PlanarReflection | null = null;
  private key = '';

  constructor(stage: Stage) {
    this.stage = stage;
    this.group.name = 'surroundings';
  }

  /** `mirror` lets the table reflect the board; only useful when no water does. */
  set(board: Board, field: HeightField, style: TableStyle, mirror: boolean) {
    const shape = style === 'sky' ? board.ground.join('') : '';
    const key = [board.width, board.depth, field.floor.toFixed(2), style, mirror, board.name, shape].join('|');
    if (key === this.key) return;
    this.key = key;
    this.clear();
    const { width: w, depth: d } = board;
    const { floor } = field;
    if (style === 'wood' || style === 'slate' || style === 'felt') this.table(w, d, floor, style, board.name, mirror);
    else if (style === 'sky') this.island(board, field);
    else if (style === 'sea') this.sea(w, d, floor);
    else this.space(w, d, floor, style === 'stars');
  }

  private table(w: number, d: number, floor: number, style: 'wood' | 'slate' | 'felt', name: string, mirror: boolean) {
    const top = floor - 0.34;
    const cloth = { wood: null, slate: null, felt: '#1f4a3a' }[style];
    const material =
      style === 'wood'
        ? this.keep(createSurface('planks', { mapping: 'world', tileSize: 9, colors: ['#6b4226', '#3d2413', '#1a0e07'], roughness: 0.72, relief: 0.5 }))
        : style === 'slate'
          ? this.keep(createSurface('stone', { mapping: 'world', tileSize: 7, colors: ['#4a5058', '#2b3036', '#3a4148'], roughness: 0.7 }))
          : this.keep(createSurface('felt', { mapping: 'world', tileSize: 3, color: cloth! }));
    const plane = new Mesh(new PlaneGeometry(260, 260).rotateX(-Math.PI / 2), material);
    this.owned.push(plane.geometry);
    plane.position.set(w / 2, top, d / 2);
    plane.receiveShadow = true;
    this.group.add(plane);
    if (mirror && style !== 'felt') {
      this.mirror = this.stage.addReflection(plane, { height: top, strength: 0.75 });
    }

    // The tray: a plate and four mitred sides.
    const wood = this.keep(createSurface('wood', { mapping: 'world', tileSize: 2.6, colors: ['#5d3319', '#2f170a', '#160a04'] }));
    const plate = meshOf(block([w + RIM * 2, 0.34, d + RIM * 2], 0.02), wood);
    plate.position.set(w / 2, floor - 0.17, d / 2);
    this.group.add(plate);
    const profile: [number, number][] = [[0, 0], [0.62, 0], [0.62, 0.3], [0.55, 0.4], [0.5, 0.42], [0.44, 0.52], [0.2, 0.56], [0.08, 0.52], [0, 0.44]];
    for (const [length, x, z, turn] of [
      [w + RIM * 2, w / 2, d + RIM, 0],
      [w + RIM * 2, w / 2, -RIM, Math.PI],
      [d + RIM * 2, w + RIM, d / 2, Math.PI / 2],
      [d + RIM * 2, -RIM, d / 2, -Math.PI / 2],
    ] as const) {
      const raw = extrude(profile, length + 1.24, 0);
      const position = Array.from(raw.position);
      for (let i = 0; i < position.length; i += 3) {
        // The ends are cut at an angle, so that the corners meet.
        const out = position[i];
        const along = position[i + 2];
        position[i + 2] = Math.sign(along) * (length / 2 + out);
      }
      const side = meshOf({ ...raw, position }, wood);
      side.geometry.computeVertexNormals();
      side.rotation.y = turn - Math.PI / 2;
      side.position.set(x, floor - 0.34, z);
      this.group.add(side);
    }
    // A brass plate with the name of the place.
    const brass = this.keep(createSurface('gold', { mapping: 'world', roughness: 1.3, colors: ['#c79a4a', '#8b6226', '#4f3510'] }));
    const length = Math.min(w * 0.7, 0.9 + name.length * 0.19);
    const sign = meshOf(block([length, 0.03, 0.34], 0.012), brass);
    sign.position.set(w / 2, floor + 0.225, d + RIM + 0.32);
    this.group.add(sign);
    const words = this.words(name, length, 0.34);
    words.position.set(w / 2, floor + 0.243, d + RIM + 0.32);
    this.group.add(words);
  }

  private words(text: string, width: number, height: number): Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(2048, Math.round(width * 320));
    canvas.height = Math.round(canvas.width * (height / width));
    const g = canvas.getContext('2d')!;
    let size = canvas.height * 0.62;
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-display') || 'serif';
    const fits = () => {
      g.font = `600 ${size}px ${font}`;
      return g.measureText(text).width < canvas.width * 0.92;
    };
    while (!fits() && size > 8) size *= 0.94;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2a1605';
    g.fillText(text, canvas.width / 2, canvas.height * 0.53);
    const map = this.keep(new CanvasTexture(canvas));
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    const material = this.keep(new MeshStandardMaterial({ map, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    const mesh = new Mesh(new PlaneGeometry(width, height).rotateX(-Math.PI / 2), material);
    this.owned.push(mesh.geometry);
    return mesh;
  }

  /** A piece of land that hangs in the air over a sea of clouds. */
  private island(board: Board, field: HeightField) {
    const { width: w, depth: d } = board;
    const n = (w + 1) * (d + 1);
    const inside = (x: number, z: number) => !field.isVoid(x, z);
    // How far each corner is from the rim, in cells.
    const far = new Float32Array(n).fill(Infinity);
    for (let z = 0; z <= d; z++)
      for (let x = 0; x <= w; x++) {
        const rim = !inside(x, z) || !inside(x - 1, z) || !inside(x, z - 1) || !inside(x - 1, z - 1);
        if (rim) far[z * (w + 1) + x] = 0;
      }
    for (const step of [1, -1])
      for (let i = step > 0 ? 0 : n - 1; i >= 0 && i < n; i += step) {
        const x = i % (w + 1);
        const z = Math.floor(i / (w + 1));
        for (const [ox, oz, cost] of [[-step, 0, 1], [0, -step, 1], [-step, -step, 1.41], [step, -step, 1.41]]) {
          const [px, pz] = [x + ox, z + oz];
          if (px >= 0 && pz >= 0 && px <= w && pz <= d) far[i] = Math.min(far[i], far[pz * (w + 1) + px] + cost);
        }
      }
    const position = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = i % (w + 1);
      const z = Math.floor(i / (w + 1));
      const deep = far[i] === 0 ? 0 : 0.4 + far[i] ** 0.92 * (0.7 + fbm2(x * 0.35, z * 0.35, 4) * 1.7) + hash2(x, z, 9) * 0.6;
      position.set([x + (far[i] ? (hash2(x, z, 1) - 0.5) * 0.6 : 0), field.floor - deep, z + (far[i] ? (hash2(x, z, 2) - 0.5) * 0.6 : 0)], i * 3);
    }
    const index: number[] = [];
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        if (!inside(x, z)) continue;
        const a = z * (w + 1) + x;
        index.push(a, a + 1, a + w + 1, a + 1, a + w + 2, a + w + 1);
      }
    let geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 3));
    geometry.setIndex(index);
    geometry = geometry.toNonIndexed();
    geometry.computeVertexNormals();
    this.owned.push(geometry);
    const rock = new Mesh(geometry, this.keep(createSurface('stone', { mapping: 'world', tileSize: 2.4 })));
    rock.receiveShadow = true;
    this.group.add(rock);
    this.haze(w, d, field.floor - 11, '#e8f0ff', '#8fb4e6', 0.95);
    this.haze(w, d, field.floor - 6.5, '#ffffff', '#cfe0f8', 0.5);
  }

  private haze(w: number, d: number, y: number, light: string, dark: string, strength: number) {
    const time = { value: 0 };
    this.clocks.push(time);
    const material = this.keep(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { time, light: { value: new Color(light) }, dark: { value: new Color(dark) }, strength: { value: strength } },
        vertexShader: 'varying vec2 vAt; varying vec2 vUv; void main() { vAt = ( modelMatrix * vec4( position, 1.0 ) ).xz; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `${MIST}
          varying vec2 vAt; varying vec2 vUv; uniform float time, strength; uniform vec3 light, dark;
          void main() {
            vec2 p = vAt * 0.055 + vec2( time * 0.006, time * 0.003 );
            float n = fbm( p + fbm( p * 1.7 - time * 0.004 ) * 0.8 );
            float a = smoothstep( 0.32, 0.72, n );
            float rim = 1.0 - smoothstep( 0.25, 0.5, length( vUv - 0.5 ) );
            gl_FragColor = vec4( mix( dark, light, smoothstep( 0.35, 0.85, n ) ), a * rim * strength );
          }`,
      }),
    );
    const plane = new Mesh(new PlaneGeometry(240, 240).rotateX(-Math.PI / 2), material);
    this.owned.push(plane.geometry);
    plane.position.set(w / 2, y, d / 2);
    plane.renderOrder = -2;
    this.group.add(plane);
  }

  private sea(w: number, d: number, floor: number) {
    const time = { value: 0 };
    this.clocks.push(time);
    const top = floor + 0.5;
    const material = this.keep(new MeshStandardMaterial({ color: '#0d4a63', roughness: 0.12, metalness: 0 }));
    patchMaterial(material, {
      id: 'open-sea',
      uniforms: { seaTime: time, seaBoard: { value: new Vector2(w, d) } },
      vertex: [
        ['#include <common>', '$&\nvarying vec2 vAt;'],
        ['#include <begin_vertex>', '$&\nvAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xz;'],
      ],
      fragment: [
        ['#include <common>', `$&\n${MIST}\nvarying vec2 vAt; uniform float seaTime; uniform vec2 seaBoard;`],
        [
          '#include <map_fragment>',
          `vec2 q = abs( vAt - seaBoard * 0.5 ) - seaBoard * 0.5;
          float away = length( max( q, 0.0 ) );
          float f = fbm( vAt * 1.6 + vec2( seaTime * 0.12, - seaTime * 0.1 ) );
          float lap = 0.12 + 0.1 * sin( seaTime * 0.9 + fbm( vAt * 0.6 ) * 6.0 );
          float foam = ( 1.0 - smoothstep( 0.0, 0.16, abs( away - lap - 0.12 ) ) ) * smoothstep( 0.4, 0.6, f );
          foam += smoothstep( 0.66, 0.78, fbm( vAt * 0.35 + seaTime * 0.03 ) ) * smoothstep( 0.5, 0.62, f ) * 0.35;
          diffuseColor.rgb = mix( mix( vec3( 0.06, 0.34, 0.38 ), diffuseColor.rgb, smoothstep( 0.0, 5.0, away ) ), vec3( 0.86, 0.95, 0.97 ), clamp( foam, 0.0, 1.0 ) );`,
        ],
        [
          '#include <normal_fragment_maps>',
          `{
            vec2 e = vec2( 0.05, 0.0 );
            #define SEA( p ) ( fbm( ( p ) * 0.7 + vec2( seaTime * 0.13, seaTime * 0.07 ) ) + 0.5 * fbm( ( p ) * 1.9 - vec2( seaTime * 0.11, - seaTime * 0.15 ) ) )
            float h = SEA( vAt );
            vec2 g = vec2( SEA( vAt + e.xy ) - h, SEA( vAt + e.yx ) - h ) / e.x;
            normal = normalize( ( viewMatrix * vec4( normalize( vec3( - g.x * 0.14, 1.0, - g.y * 0.14 ) ), 0.0 ) ).xyz );
          }`,
        ],
      ],
    });
    const plane = new Mesh(new PlaneGeometry(300, 300).rotateX(-Math.PI / 2), material);
    this.owned.push(plane.geometry);
    plane.position.set(w / 2, top, d / 2);
    plane.receiveShadow = true;
    this.group.add(plane);
  }

  private space(w: number, d: number, floor: number, stars: boolean) {
    this.haze(w, d, floor - 4, stars ? '#5a49c8' : '#2a3350', stars ? '#140c3a' : '#05070d', stars ? 0.45 : 0.6);
    if (!stars) return;
    const count = 1600;
    const place = new Float32Array(count * 3);
    const tone = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const h = hash2(i, 1) * 2 - 1;
      const a = hash2(i, 2) * Math.PI * 2;
      const s = Math.sqrt(1 - h * h);
      const r = 90 + hash2(i, 3) * 40;
      place.set([w / 2 + Math.cos(a) * s * r, h * r, d / 2 + Math.sin(a) * s * r], i * 3);
      const k = 0.4 + hash2(i, 4) ** 6 * 7;
      const warm = hash2(i, 5);
      tone.set([k * (0.75 + warm * 0.35), k * 0.86, k * (1.15 - warm * 0.4)], i * 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    geometry.setAttribute('tone', new BufferAttribute(tone, 3));
    this.owned.push(geometry);
    const time = { value: 0 };
    this.clocks.push(time);
    const material = this.keep(
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { time },
        vertexShader: `attribute vec3 tone; varying vec3 vTone; uniform float time;
          void main() { float k = 0.8 + 0.2 * sin( time * 1.4 + position.x * 3.0 ); vTone = tone * k; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = 1.6 + min( tone.g, 4.0 ); }`,
        fragmentShader: 'varying vec3 vTone; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vTone * ( 1.0 - smoothstep( 0.2, 1.0, r ) ), 1.0 ); }',
      }),
    );
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  update(time: number) {
    for (const clock of this.clocks) clock.value = time;
  }

  private clear() {
    if (this.mirror) this.stage.removeReflection(this.mirror);
    this.mirror = null;
    for (const child of this.group.children) if (child instanceof Mesh) child.geometry.dispose();
    for (const thing of this.owned) thing.dispose();
    this.owned = [];
    this.clocks.length = 0;
    this.group.clear();
  }

  dispose() {
    this.clear();
    this.key = '';
  }
}
