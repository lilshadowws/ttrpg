/** What happens in a fight, made visible: swings, arrows, bolts, sparks, healing light and flying numbers. */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from 'three';
import { seeded } from '@/core/random';
import { healthVital } from '../encounter/health';
import type { AreaEffect, AreaLook, Beat, Token } from '../model/types';
import type { CameraRig } from './camera';
import type { HeightField } from './field';
import type { FigureLayer } from './figures';
import type { Labels } from './labels';

/** Colours for kinds of harm. Games name them differently, so parts of words are enough. */
const HARM: [RegExp, string][] = [
  [/fire|burn|flame|heat/, '#ff6a1f'],
  [/cold|ice|frost/, '#7fd4ff'],
  [/lightning|electr|shock|spark/, '#9cc4ff'],
  [/thunder|sonic/, '#b9b2ff'],
  [/acid/, '#a8e62e'],
  [/poison|venom|toxic/, '#6fd13f'],
  [/necro|death|dark|shadow|curse/, '#8a5cff'],
  [/radiant|holy|light|sun/, '#ffe08a'],
  [/psychic|mind/, '#ff6fd2'],
  [/force|arcane|magic|mag/, '#b07bff'],
];

export function harmColor(type: string | undefined, style?: Beat['style']): string {
  const word = type?.toLowerCase() ?? '';
  for (const [find, color] of HARM) if (find.test(word)) return color;
  return style === 'magic' ? '#a47bff' : '#ffe9cf';
}

const isMagic = (type: string | undefined) => HARM.some(([find]) => find.test(type?.toLowerCase() ?? ''));

const chance = seeded(20317);
const spread = (amount: number) => (chance() - 0.5) * 2 * amount;

/* ------------------------------------------------------------------ sparks */

const ROOM = 1400;

interface Spark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  span: number;
  size: number;
  r: number;
  g: number;
  b: number;
  pull: number;
  drag: number;
}

class Sparks {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly list: Spark[] = [];
  private readonly place: InstancedBufferAttribute;
  private readonly tone: InstancedBufferAttribute;
  private readonly way: InstancedBufferAttribute;

  constructor() {
    const quad = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    const attribute = () => new InstancedBufferAttribute(new Float32Array(ROOM * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.place = attribute();
    this.tone = attribute();
    this.way = attribute();
    geometry.setAttribute('place', this.place);
    geometry.setAttribute('tone', this.tone);
    geometry.setAttribute('way', this.way);
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        vertexShader: `attribute vec4 place; attribute vec4 tone; attribute vec4 way; varying vec2 vAt; varying vec4 vTone;
          void main() {
            vec4 eye = viewMatrix * vec4( place.xyz, 1.0 );
            vec2 dir = ( viewMatrix * vec4( way.xyz, 0.0 ) ).xy;
            float speed = length( dir );
            dir = speed > 0.001 ? dir / speed : vec2( 0.0, 1.0 );
            /* Fast sparks are drawn long, like in a photograph. */
            vec2 side = vec2( - dir.y, dir.x );
            float along = 1.0 + min( speed * 0.55, 5.0 );
            eye.xy += ( side * position.x + dir * position.y * along ) * place.w;
            vAt = position.xy * 2.0; vTone = tone;
            gl_Position = projectionMatrix * eye;
          }`,
        fragmentShader: `varying vec2 vAt; varying vec4 vTone;
          void main() { float a = 1.0 - smoothstep( 0.1, 1.0, length( vAt ) ); gl_FragColor = vec4( vTone.rgb * a * a * vTone.a, 1.0 ); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  add(at: Vector3, color: Color, options: { bright?: number; size?: number; span?: number; vx?: number; vy?: number; vz?: number; pull?: number; drag?: number }) {
    if (this.list.length >= ROOM) this.list.shift();
    const { bright = 5, size = 0.06, span = 0.6, vx = 0, vy = 0, vz = 0, pull = 0, drag = 0.6 } = options;
    this.list.push({ x: at.x, y: at.y, z: at.z, vx, vy, vz, life: 0, span, size, r: color.r * bright, g: color.g * bright, b: color.b * bright, pull, drag });
  }

  update(delta: number) {
    const { list } = this;
    let count = 0;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      s.life += delta;
      if (s.life >= s.span) continue;
      const slow = Math.exp(-s.drag * delta * 4);
      s.vx *= slow;
      s.vz *= slow;
      s.vy = s.vy * slow - s.pull * delta;
      s.x += s.vx * delta;
      s.y += s.vy * delta;
      s.z += s.vz * delta;
      list[count] = s;
      const t = s.life / s.span;
      const fade = Math.min(1, t * 12) * (1 - t) ** 1.4;
      this.place.setXYZW(count, s.x, s.y, s.z, s.size * (1 - t * 0.5));
      this.tone.setXYZW(count, s.r, s.g, s.b, fade);
      this.way.setXYZW(count, s.vx, s.vy, s.vz, 0);
      count++;
    }
    list.length = count;
    this.mesh.visible = count > 0;
    this.mesh.geometry.instanceCount = count;
    if (count) this.place.needsUpdate = this.tone.needsUpdate = this.way.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/* ------------------------------------------------------------------ shapes */

interface Passing {
  object: Mesh | Group;
  age: number;
  span: number;
  step(t: number, delta: number): void;
  done?(): void;
}

const WAVE = `varying vec2 vAt; uniform vec3 tone; uniform float t;
void main() {
  float r = length( vAt );
  float edge = mix( 0.1, 0.96, 1.0 - pow( 1.0 - t, 2.4 ) );
  float ring = 1.0 - smoothstep( 0.0, 0.05 + 0.1 * t, abs( r - edge ) );
  float inside = smoothstep( edge, edge * 0.2, r ) * 0.0 + ( 1.0 - step( edge, r ) ) * pow( r / max( edge, 0.01 ), 4.0 ) * 0.4;
  float a = ( ring + inside ) * ( 1.0 - t );
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( tone * a * 4.0, a * 0.4 );
}`;

const SLASH = `varying vec2 vAt; uniform vec3 tone; uniform float t;
void main() {
  /* x runs along the swing, y from the inner to the outer edge. */
  float head = mix( - 0.15, 1.35, t );
  float tail = head - 0.75;
  float along = smoothstep( tail, head - 0.06, vAt.x ) * ( 1.0 - smoothstep( head - 0.05, head, vAt.x ) );
  float across = pow( vAt.y, 2.2 ) * ( 1.0 - smoothstep( 0.93, 1.0, vAt.y ) );
  float ends = smoothstep( 0.0, 0.2, vAt.x ) * ( 1.0 - smoothstep( 0.8, 1.0, vAt.x ) );
  float a = along * across * ends;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( tone * a * 7.0, a * 0.5 );
}`;

const VERTEX = 'attribute vec2 at; varying vec2 vAt; void main() { vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';

function glowMaterial(fragment: string, color: string): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { tone: { value: new Color(color) }, t: { value: 0 } },
    vertexShader: VERTEX,
    fragmentShader: fragment,
  });
}

function waveGeometry(): BufferGeometry {
  const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const position = plane.getAttribute('position');
  plane.setAttribute('at', new BufferAttribute(new Float32Array(Array.from({ length: position.count }, (_, i) => [position.getX(i), position.getZ(i)]).flat()), 2));
  return plane;
}

/** A sickle of light, as wide as a swing. */
function slashGeometry(): BufferGeometry {
  const position: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const angle = (u - 0.5) * 2.5;
    const thick = 0.42 * Math.sin(Math.PI * u) ** 0.7;
    for (const v of [0, 1]) {
      const r = 0.78 - thick * (1 - v);
      position.push(Math.sin(angle) * r, 0, Math.cos(angle) * r - 0.35);
      at.push(u, v);
    }
    if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('at', new BufferAttribute(new Float32Array(at), 2));
  geometry.setIndex(index);
  return geometry;
}

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);

/* ----------------------------------------------------------------- effects */

export class Effects {
  readonly group = new Group();
  private readonly sparks = new Sparks();
  private passing: Passing[] = [];
  private later: { at: number; run: () => void }[] = [];
  private clock = 0;
  private readonly figures: FigureLayer;
  private readonly labels: Labels;
  private readonly rig: CameraRig;
  private readonly wave = waveGeometry();
  private readonly slash = slashGeometry();
  private readonly shaft = new CylinderGeometry(0.012, 0.012, 0.62, 6).rotateX(Math.PI / 2);
  private readonly head = new CylinderGeometry(0, 0.034, 0.1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.35);
  private readonly ball = new IcosahedronGeometry(0.1, 2);
  private readonly wood = new MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.8 });
  private readonly steel = new MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.3, metalness: 1 });
  private areas: { effect: AreaEffect; color: Color; due: number }[] = [];
  private seen = new Set<string>();

  constructor(figures: FigureLayer, labels: Labels, rig: CameraRig) {
    this.figures = figures;
    this.labels = labels;
    this.rig = rig;
    this.group.name = 'effects';
    this.group.add(this.sparks.mesh);
  }

  /** Shows what is new. The first call only learns what already happened. */
  setBeats(beats: readonly Beat[], tokens: Readonly<Record<string, Token>>, first: boolean) {
    const fresh = beats.filter((beat) => !this.seen.has(beat.id));
    this.seen = new Set(beats.map((beat) => beat.id));
    if (first) return;
    for (const beat of fresh) this.play(beat, tokens);
  }

  private play(beat: Beat, tokens: Readonly<Record<string, Token>>) {
    const { from, to } = beat;
    const target = to ? this.figures.middle(to) : null;
    const source = from ? this.figures.middle(from, 0.6) : null;
    const color = harmColor(beat.type, beat.style);
    if (beat.kind === 'attack') {
      if (!target) return;
      const magic = beat.style === 'magic' || isMagic(beat.type);
      const miss = beat.result === 'miss';
      if (from) {
        this.figures.play(from, beat.style === 'magic' ? 'cast' : 'attack');
        this.figures.face(from, target);
      }
      const land = () => {
        if (miss) {
          this.labels.float('Miss', 'miss', target.x, target.y + 0.5, target.z);
          return;
        }
        if (to) {
          this.figures.flash(to, color);
          this.figures.play(to, 'hurt');
        }
        this.burst(target, color, beat.result === 'crit' ? 46 : 22, magic);
        if (beat.result === 'crit') {
          this.labels.float('Critical', 'crit', target.x, target.y + 0.7, target.z);
          this.rig.knock(1);
        }
      };
      if (beat.style === 'melee' || !source || !beat.style) {
        if (from) this.figures.lunge(from, target);
        this.after(0.16, () => this.swing(source ?? target, target, color));
        this.after(0.3, land);
        return;
      }
      const far = source.distanceTo(target);
      const end = miss ? target.clone().add(new Vector3(spread(0.6), 0.5, spread(0.6))) : target;
      this.after(0.22, () => {
        if (magic && /lightning|electr|shock/.test(beat.type ?? '')) {
          this.bolt(source, end, color);
          land();
        } else if (magic) this.orb(source, end, color, 0.2 + far * 0.045, land);
        else this.arrow(source, end, 0.12 + far * 0.03, land);
      });
      return;
    }
    if (!target || !to) {
      if (beat.kind === 'cast' && from && source) this.cast(from, source, color);
      return;
    }
    if (beat.kind === 'damage') {
      const strong = beat.result === 'crit';
      this.after(0.05, () => {
        this.figures.flash(to, color);
        this.figures.play(to, 'hurt');
        this.burst(target, color, strong ? 50 : 26, isMagic(beat.type));
        if (beat.amount !== undefined) this.labels.float(beat.amount > 0 ? `−${beat.amount}` : 'No harm', beat.amount > 0 ? (strong ? 'crit' : 'harm') : 'miss', target.x, target.y + 0.45, target.z);
        const token = tokens[to];
        const hp = token && healthVital(token.stats);
        if (hp && beat.amount && beat.amount >= hp.max * 0.4) this.rig.knock(0.7);
      });
    } else if (beat.kind === 'heal') {
      this.ring(target, '#7dff9a', 0.9);
      const tone = new Color('#7dff9a');
      for (let i = 0; i < 26; i++) {
        const a = chance() * Math.PI * 2;
        const r = 0.2 + chance() * 0.3;
        this.sparks.add(new Vector3(target.x + Math.cos(a) * r, target.y - 0.5 + chance() * 0.3, target.z + Math.sin(a) * r), tone, { vy: 0.6 + chance() * 0.9, span: 0.7 + chance() * 0.7, size: 0.05, drag: 0.1, bright: 4 });
      }
      if (beat.amount) this.labels.float(`+${beat.amount}`, 'heal', target.x, target.y + 0.45, target.z);
    } else if (beat.kind === 'fall') {
      this.after(0.35, () => this.dust(target));
    } else if (beat.kind === 'rise') this.ring(target, '#ffe9a8', 0.8);
    else if (beat.kind === 'cast') this.cast(to, target, color);
  }

  private after(seconds: number, run: () => void) {
    this.later.push({ at: this.clock + seconds, run });
  }

  private pass(object: Mesh | Group, span: number, step: (t: number, delta: number) => void, done?: () => void) {
    this.group.add(object);
    this.passing.push({ object, age: 0, span, step, done });
  }

  private cast(id: string, at: Vector3, color: string) {
    this.figures.play(id, 'cast');
    this.ring(at, color, 1.1);
    const tone = new Color(color);
    for (let i = 0; i < 30; i++) {
      const a = chance() * Math.PI * 2;
      this.sparks.add(new Vector3(at.x + Math.cos(a) * 0.55, at.y - 0.5, at.z + Math.sin(a) * 0.55), tone, { vx: -Math.cos(a) * 0.5, vz: -Math.sin(a) * 0.5, vy: 0.9 + chance(), span: 0.8 + chance() * 0.4, size: 0.05, drag: 0.1 });
    }
  }

  private burst(at: Vector3, color: string, count: number, magic: boolean) {
    const tone = new Color(color);
    for (let i = 0; i < count; i++) {
      const way = new Vector3(spread(1), chance() * 1.1, spread(1)).normalize().multiplyScalar(magic ? 1.4 + chance() * 2.2 : 2 + chance() * 4);
      this.sparks.add(at, tone, { vx: way.x, vy: way.y, vz: way.z, span: 0.25 + chance() * (magic ? 0.8 : 0.4), size: magic ? 0.05 + chance() * 0.06 : 0.03 + chance() * 0.03, pull: magic ? 0.4 : 6, drag: magic ? 0.9 : 0.5, bright: magic ? 6 : 8 });
    }
  }

  private dust(at: Vector3) {
    const tone = new Color('#8d8272');
    for (let i = 0; i < 26; i++) {
      const a = chance() * Math.PI * 2;
      this.sparks.add(new Vector3(at.x, at.y - 0.45, at.z), tone, { vx: Math.cos(a) * (0.7 + chance()), vz: Math.sin(a) * (0.7 + chance()), vy: 0.2 + chance() * 0.3, span: 0.5 + chance() * 0.5, size: 0.16, bright: 0.25, drag: 1 });
    }
  }

  /** A ring that runs out over the ground. */
  ring(at: Vector3, color: string, size: number) {
    const material = glowMaterial(WAVE, color);
    const mesh = new Mesh(this.wave, material);
    mesh.position.set(at.x, at.y - 0.5, at.z);
    mesh.scale.setScalar(size);
    this.pass(mesh, 0.75, (t) => (material.uniforms.t.value = t), () => material.dispose());
  }

  private swing(from: Vector3, at: Vector3, color: string) {
    const material = glowMaterial(SLASH, color);
    const mesh = new Mesh(this.slash, material);
    const way = at.clone().sub(from).setY(0);
    if (way.lengthSq() < 1e-4) way.set(0, 0, 1);
    way.normalize();
    mesh.position.copy(at).addScaledVector(way, -0.12);
    const turn = new Quaternion().setFromUnitVectors(FORWARD, way);
    const tilt = new Quaternion().setFromAxisAngle(FORWARD, (chance() < 0.5 ? 1 : -1) * (0.35 + chance() * 0.5));
    mesh.quaternion.copy(turn).multiply(tilt);
    mesh.scale.set(chance() < 0.5 ? 1 : -1, 1, 1);
    this.pass(mesh, 0.26, (t) => (material.uniforms.t.value = t), () => material.dispose());
  }

  private arrow(from: Vector3, to: Vector3, span: number, land: () => void) {
    const arrow = new Group();
    arrow.add(new Mesh(this.shaft, this.wood), new Mesh(this.head, this.steel));
    const high = from.distanceTo(to) * 0.06;
    const tone = new Color('#fff4dc');
    const at = (t: number) => from.clone().lerp(to, t).add(new Vector3(0, Math.sin(t * Math.PI) * high, 0));
    this.pass(
      arrow,
      span,
      (t) => {
        const p = at(t);
        const next = at(Math.min(1, t + 0.05));
        arrow.position.copy(p);
        const way = (t < 0.95 ? next.sub(p) : to.clone().sub(at(0.95))).normalize();
        if (way.lengthSq() > 0.5) arrow.quaternion.setFromUnitVectors(FORWARD, way);
        this.sparks.add(p, tone, { bright: 0.8, size: 0.03, span: 0.16 });
      },
      land,
    );
  }

  private orb(from: Vector3, to: Vector3, color: string, span: number, land: () => void) {
    const tone = new Color(color);
    const material = new MeshStandardMaterial({ color: '#000', emissive: tone, emissiveIntensity: 9 });
    const mesh = new Mesh(this.ball, material);
    const high = from.distanceTo(to) * 0.05;
    this.pass(
      mesh,
      span,
      (t) => {
        mesh.position.copy(from).lerp(to, t * t * (1.6 - 0.6 * t));
        mesh.position.y += Math.sin(t * Math.PI) * high;
        mesh.scale.setScalar(0.6 + 0.5 * Math.min(1, t * 5));
        for (let i = 0; i < 3; i++) {
          this.sparks.add(mesh.position.clone().add(new Vector3(spread(0.06), spread(0.06), spread(0.06))), tone, { size: 0.07 + chance() * 0.05, span: 0.3 + chance() * 0.25, vx: spread(0.4), vy: spread(0.4), vz: spread(0.4), bright: 4 });
        }
      },
      () => {
        material.dispose();
        this.ring(new Vector3(to.x, to.y, to.z), color, 0.8);
        land();
      },
    );
  }

  private bolt(from: Vector3, to: Vector3, color: string) {
    const group = new Group();
    const material = new MeshStandardMaterial({ color: '#000', emissive: new Color(color), emissiveIntensity: 14 });
    let geometry = boltGeometry(from, to);
    const mesh = new Mesh(geometry, material);
    group.add(mesh);
    let shape = 0;
    this.pass(
      group,
      0.34,
      (t) => {
        if (Math.floor(t * 5) !== shape) {
          shape = Math.floor(t * 5);
          geometry.dispose();
          geometry = boltGeometry(from, to);
          mesh.geometry = geometry;
        }
        material.emissiveIntensity = 14 * (1 - t) * (shape % 2 ? 0.45 : 1);
      },
      () => {
        geometry.dispose();
        material.dispose();
      },
    );
  }

  /** Spells that stay on the board keep throwing off sparks. */
  setAreas(effects: readonly AreaEffect[]) {
    this.areas = effects.map((effect) => ({ effect, color: new Color(effect.color), due: 0 }));
  }

  private simmer(delta: number, field: HeightField) {
    for (const area of this.areas) {
      const { effect, color } = area;
      const kind = SIMMER[effect.look];
      if (!kind) continue;
      const wide = effect.shape === 'line' ? effect.size * (effect.width ?? 1) : effect.shape === 'cone' ? effect.size ** 2 / 2 : effect.shape === 'square' ? effect.size ** 2 : Math.PI * effect.size ** 2;
      area.due += delta * kind.rate * Math.min(wide, 90);
      while (area.due > 1) {
        area.due--;
        const p = inArea(effect);
        if (p.x < 0 || p.z < 0 || p.x >= field.width || p.z >= field.depth || field.isVoid(Math.floor(p.x), Math.floor(p.z))) continue;
        this.sparks.add(new Vector3(p.x, field.cover(p.x, p.z) + chance() * kind.high, p.z), kind.color ? new Color(kind.color) : color, {
          vx: spread(kind.sway),
          vz: spread(kind.sway),
          vy: kind.up * (0.5 + chance()),
          span: kind.span * (0.6 + chance() * 0.8),
          size: kind.size * (0.6 + chance() * 0.8),
          bright: kind.bright,
          pull: 0,
          drag: 0.08,
        });
      }
    }
  }

  update(delta: number, field: HeightField) {
    this.clock += delta;
    if (this.later.length) {
      const due = this.later.filter((entry) => entry.at <= this.clock);
      if (due.length) {
        this.later = this.later.filter((entry) => entry.at > this.clock);
        for (const entry of due) entry.run();
      }
    }
    if (this.passing.length) {
      const over: Passing[] = [];
      for (const thing of this.passing) {
        thing.age += delta;
        thing.step(Math.min(1, thing.age / thing.span), delta);
        if (thing.age >= thing.span) over.push(thing);
      }
      if (over.length) {
        this.passing = this.passing.filter((thing) => !over.includes(thing));
        for (const thing of over) {
          this.group.remove(thing.object);
          thing.done?.();
        }
      }
    }
    this.simmer(delta, field);
    this.sparks.update(delta);
  }

  dispose() {
    for (const thing of this.passing) thing.done?.();
    this.passing = [];
    this.later = [];
    this.sparks.dispose();
    for (const geometry of [this.wave, this.slash, this.shaft, this.head, this.ball]) geometry.dispose();
    this.wood.dispose();
    this.steel.dispose();
  }
}

const SIMMER: Partial<Record<AreaLook, { rate: number; up: number; high: number; span: number; size: number; bright: number; sway: number; color?: string }>> = {
  fire: { rate: 2.6, up: 1.1, high: 0.3, span: 0.9, size: 0.06, bright: 7, sway: 0.25, color: '#ff7a22' },
  ice: { rate: 0.9, up: -0.15, high: 1.2, span: 1.6, size: 0.04, bright: 3, sway: 0.2, color: '#cfefff' },
  poison: { rate: 1.1, up: 0.35, high: 0.25, span: 1.8, size: 0.1, bright: 0.9, sway: 0.2 },
  holy: { rate: 1.3, up: 0.6, high: 0.1, span: 1.6, size: 0.05, bright: 5, sway: 0.06 },
  dark: { rate: 1, up: 0.3, high: 0.4, span: 1.7, size: 0.12, bright: 0.6, sway: 0.25 },
  lightning: { rate: 1.6, up: 0.4, high: 0.9, span: 0.22, size: 0.05, bright: 11, sway: 3 },
  magic: { rate: 1.1, up: 0.45, high: 0.2, span: 1.5, size: 0.055, bright: 5, sway: 0.18 },
};

function inArea(effect: AreaEffect): { x: number; z: number } {
  const s = Math.sin(effect.facing);
  const c = Math.cos(effect.facing);
  if (effect.shape === 'circle') {
    const a = chance() * Math.PI * 2;
    const r = Math.sqrt(chance()) * effect.size;
    return { x: effect.x + Math.cos(a) * r, z: effect.z + Math.sin(a) * r };
  }
  let along: number;
  let across: number;
  if (effect.shape === 'cone') {
    along = Math.sqrt(chance()) * effect.size;
    across = spread(along / 2);
  } else if (effect.shape === 'line') {
    along = chance() * effect.size;
    across = spread((effect.width ?? 1) / 2);
  } else {
    along = spread(effect.size / 2);
    across = spread(effect.size / 2);
  }
  return { x: effect.x + along * s + across * c, z: effect.z + along * c - across * s };
}

/** A jagged strip of light between two points. */
function boltGeometry(from: Vector3, to: Vector3): BufferGeometry {
  const steps = Math.max(5, Math.round(from.distanceTo(to) * 3));
  const way = to.clone().sub(from);
  const side = way.clone().cross(UP).normalize();
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  let count = 0;
  const strand = (width: number, wild: number, start: number, end: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = start + ((end - start) * i) / steps;
      const loose = Math.sin(t * Math.PI) * wild;
      const p = from.clone().addScaledVector(way, t).addScaledVector(side, spread(loose)).addScaledVector(UP, spread(loose));
      const w = width * (1 - (0.6 * i) / steps);
      position.push(p.x, p.y + w, p.z, p.x + side.x * w, p.y - w, p.z + side.z * w, p.x - side.x * w, p.y - w, p.z - side.z * w);
      normal.push(0, 1, 0, side.x, -0.5, side.z, -side.x, -0.5, -side.z);
      if (i < steps)
        for (let k = 0; k < 3; k++) {
          const a = count + k;
          const b = count + ((k + 1) % 3);
          index.push(a, b, a + 3, b, b + 3, a + 3);
        }
      count += 3;
    }
  };
  strand(0.03, 0.24, 0, 1);
  strand(0.013, 0.42, 0.1 + Math.floor(chance() * 3) * 0.1, 0.95);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  geometry.setIndex(index);
  return geometry;
}
