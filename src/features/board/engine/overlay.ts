/** Things drawn over the board that are not part of it: paths, rulers, pings, pen lines, pins, light bulbs and frames. */

import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
} from 'three';
import type { Id, Pin, Point, Stroke } from '../model/types';
import type { HeightField } from './field';
import type { Labels } from './labels';
import type { Pickable } from './pick';

export interface RibbonSpec {
  points: readonly Point[];
  color: string;
  /** Second colour for the part after `split`, for example beyond the speed. */
  beyond?: string;
  /** Length after which the second colour starts, in units. */
  split?: number;
  /** In units. */
  width?: number;
  alpha?: number;
  /** Dashes that run along the line. */
  flow?: boolean;
  arrow?: boolean;
  closed?: boolean;
  /** Rounds the corners. */
  round?: boolean;
  /** Also shows faintly through walls and figures. */
  through?: boolean;
  /** Pen lines lie flat and don't glow. */
  ink?: boolean;
}

const RIBBON_VERTEX = `attribute vec2 at; varying vec2 vAt; void main() { vAt = at; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
const RIBBON_FRAGMENT = `varying vec2 vAt;
uniform vec3 tone; uniform vec3 beyond; uniform float split, total, time, alpha, flow, glow;
void main() {
  float soft = fwidth( vAt.y ) * 1.5;
  float a = 1.0 - smoothstep( 1.0 - soft, 1.0, abs( vAt.y ) );
  float edge = smoothstep( 0.55, 0.8, abs( vAt.y ) );
  vec3 color = mix( tone, beyond, step( split, vAt.x ) );
  if ( flow > 0.5 ) {
    float dash = fract( vAt.x * 1.9 - time * 1.15 - abs( vAt.y ) * 0.16 );
    a *= mix( 0.38, 1.0, smoothstep( 0.0, 0.08, dash ) * ( 1.0 - smoothstep( 0.56, 0.64, dash ) ) );
  }
  color *= mix( 1.0, 1.35 + edge * 0.5, glow );
  gl_FragColor = vec4( color, a * alpha );
  if ( gl_FragColor.a < 0.01 ) discard;
}`;

/** Cuts the corners of a path twice, so that it runs in curves. */
export function rounded(points: readonly Point[]): Point[] {
  let line = [...points];
  for (let pass = 0; pass < 2 && line.length > 2; pass++) {
    const next: Point[] = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      if (i > 0) next.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 });
      if (i < line.length - 2) next.push({ x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
    }
    next.push(line[line.length - 1]);
    line = next;
  }
  return line;
}

function resample(points: readonly Point[], step: number): { x: number; z: number; far: number }[] {
  const out: { x: number; z: number; far: number }[] = [];
  let far = 0;
  points.forEach((p, i) => {
    if (i === 0) {
      out.push({ ...p, far: 0 });
      return;
    }
    const a = points[i - 1];
    const length = Math.hypot(p.x - a.x, p.z - a.z);
    if (length < 1e-4) return;
    const n = Math.max(1, Math.ceil(length / step));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((p.x - a.x) * k) / n, z: a.z + ((p.z - a.z) * k) / n, far: far + (length * k) / n });
    far += length;
  });
  return out;
}

class Ribbon {
  readonly group = new Group();
  readonly uniforms = {
    tone: { value: new Color() },
    beyond: { value: new Color() },
    split: { value: 1e6 },
    total: { value: 1 },
    time: { value: 0 },
    alpha: { value: 1 },
    flow: { value: 0 },
    glow: { value: 1 },
  };
  private key = '';
  private geometry = new BufferGeometry();
  private readonly mesh: Mesh;
  private readonly ghost: Mesh;

  constructor() {
    const make = (over: object) =>
      new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, vertexShader: RIBBON_VERTEX, fragmentShader: RIBBON_FRAGMENT, uniforms: this.uniforms, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...over });
    this.mesh = new Mesh(this.geometry, make({}));
    const faint = make({ depthTest: false });
    faint.uniforms = { ...this.uniforms, alpha: { value: 0.2 } };
    this.ghost = new Mesh(this.geometry, faint);
    this.mesh.renderOrder = 3;
    this.ghost.renderOrder = 7;
    this.mesh.frustumCulled = this.ghost.frustumCulled = false;
    this.group.add(this.mesh, this.ghost);
  }

  set(spec: RibbonSpec, field: HeightField) {
    const { tone, beyond, split, alpha, flow, glow } = this.uniforms;
    tone.value.set(spec.color);
    beyond.value.set(spec.beyond ?? spec.color);
    split.value = spec.split ?? 1e6;
    alpha.value = spec.alpha ?? 0.95;
    flow.value = spec.flow ? 1 : 0;
    glow.value = spec.ink ? 0 : 1;
    this.ghost.visible = spec.through === true;
    const key = JSON.stringify([spec.points, spec.width, spec.arrow, spec.closed, spec.round, spec.ink]);
    if (key === this.key) return;
    this.key = key;
    this.geometry.dispose();
    this.geometry = ribbonGeometry(spec, field);
    this.mesh.geometry = this.ghost.geometry = this.geometry;
  }

  dispose() {
    this.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    (this.ghost.material as ShaderMaterial).dispose();
  }
}

function ribbonGeometry(spec: RibbonSpec, field: HeightField): BufferGeometry {
  const half = (spec.width ?? 0.13) / 2;
  const lift = spec.ink ? 0.025 : 0.05;
  let line = spec.closed ? [...spec.points, spec.points[0]] : [...spec.points];
  if (spec.round) line = rounded(line);
  const points = resample(line, 0.2);
  const position: number[] = [];
  const at: number[] = [];
  const index: number[] = [];
  const total = points.at(-1)?.far ?? 0;
  const head = spec.arrow && total > 0.4 ? Math.min(0.42, total * 0.6) : 0;
  const height = (x: number, z: number) => {
    if (x < 0 || z < 0 || x >= field.width || z >= field.depth) return field.floor + 0.5;
    return Math.max(field.cover(x, z), field.surface({ x, z })) + lift;
  };
  const body = head ? points.filter((p) => p.far <= total - head + 1e-6) : points;
  if (head && body.length) {
    const last = points[points.length - 1];
    const before = points[Math.max(0, points.length - 2)];
    const d = Math.hypot(last.x - before.x, last.z - before.z) || 1;
    body.push({ x: last.x - ((last.x - before.x) / d) * head, z: last.z - ((last.z - before.z) / d) * head, far: total - head });
  }
  const n = body.length;
  for (let i = 0; i < n; i++) {
    const a = body[Math.max(0, i - 1)];
    const b = body[Math.min(n - 1, i + 1)];
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / d;
    const nz = (b.x - a.x) / d;
    const p = body[i];
    for (const side of [-1, 1]) {
      const x = p.x + nx * half * side;
      const z = p.z + nz * half * side;
      position.push(x, height(x, z), z);
      at.push(p.far, side);
    }
    if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  if (head && n > 0) {
    const tip = points[points.length - 1];
    const base = body[n - 1];
    const d = Math.hypot(tip.x - base.x, tip.z - base.z) || 1;
    const nx = -(tip.z - base.z) / d;
    const nz = (tip.x - base.x) / d;
    const start = position.length / 3;
    const wide = half * 2.9;
    for (const [x, z, v] of [
      [base.x + nx * wide, base.z + nz * wide, 0.2],
      [base.x - nx * wide, base.z - nz * wide, 0.2],
      [tip.x, tip.z, 0.2],
    ]) {
      position.push(x, height(x, z) + 0.006, z);
      at.push(total, v);
    }
    index.push(start, start + 1, start + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('at', new BufferAttribute(new Float32Array(at), 2));
  geometry.setIndex(index);
  return geometry;
}

const PING = `varying vec2 vAt; uniform vec3 tone; uniform float t;
void main() {
  float r = length( vAt );
  float a = 0.0;
  for ( int i = 0; i < 3; i ++ ) {
    float p = clamp( t * 1.7 - float( i ) * 0.22, 0.0, 1.0 );
    float edge = p * 0.95;
    a += ( 1.0 - smoothstep( 0.0, 0.05, abs( r - edge ) ) ) * ( 1.0 - p ) * step( 0.001, p );
  }
  a += ( 1.0 - smoothstep( 0.1, 0.14, r ) ) * ( 1.0 - smoothstep( 0.8, 1.0, t ) ) * 0.8;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( tone * a * 4.0, 1.0 );
}`;

const PILLAR = `varying vec2 vAt; uniform vec3 tone; uniform float t;
void main() {
  float a = pow( 1.0 - vAt.y, 1.6 ) * ( 1.0 - smoothstep( 0.5, 1.0, t ) ) * smoothstep( 0.0, 0.08, t );
  gl_FragColor = vec4( tone * a * 1.6, 1.0 );
}`;

const FLAT_VERTEX = 'varying vec2 vAt; uniform float upright; void main() { vAt = upright > 0.5 ? uv : position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';

interface Ping {
  group: Group;
  t: { value: number };
}

export interface Bulb {
  id: Id;
  x: number;
  z: number;
  y: number;
  color: string;
  on: boolean;
  strong?: boolean;
}

export class Overlay {
  readonly group = new Group();
  private readonly ribbons = new Map<string, Ribbon>();
  private readonly pings: Ping[] = [];
  private readonly pins = new Map<Id, { group: Group; pin: Pin; y: number }>();
  private readonly bulbs = new Map<Id, { mesh: Mesh<SphereGeometry, MeshStandardMaterial>; bulb: Bulb }>();
  private readonly plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  private readonly tube = new CylinderGeometry(0.1, 0.1, 6, 16, 1, true).translate(0, 3, 0);
  private readonly needle = new CylinderGeometry(0.012, 0.004, 0.5, 8).translate(0, 0.25, 0);
  private readonly ball = new SphereGeometry(0.13, 24, 16);
  private readonly steel = new MeshStandardMaterial({ color: '#d9dde2', roughness: 0.25, metalness: 1 });
  private readonly labels: Labels;

  constructor(labels: Labels) {
    this.labels = labels;
    this.group.name = 'overlay';
  }

  ribbon(id: string, spec: RibbonSpec | null, field: HeightField) {
    let ribbon = this.ribbons.get(id);
    if (!spec || spec.points.length < 2) {
      if (ribbon) {
        this.group.remove(ribbon.group);
        ribbon.dispose();
        this.ribbons.delete(id);
      }
      return;
    }
    if (!ribbon) {
      this.ribbons.set(id, (ribbon = new Ribbon()));
      this.group.add(ribbon.group);
    }
    ribbon.set(spec, field);
  }

  /** Pen lines on the board. */
  setStrokes(strokes: Readonly<Record<Id, Stroke>>, field: HeightField, moved: boolean) {
    for (const id of [...this.ribbons.keys()]) if (id.startsWith('stroke:') && (moved || !strokes[id.slice(7)])) this.ribbon(id, null, field);
    for (const stroke of Object.values(strokes)) {
      const points: Point[] = [];
      for (let i = 0; i + 1 < stroke.points.length; i += 2) points.push({ x: stroke.points[i], z: stroke.points[i + 1] });
      if (points.length === 1) points.push({ x: points[0].x + 0.01, z: points[0].z });
      this.ribbon(`stroke:${stroke.id}`, { points, color: stroke.color, width: stroke.width, alpha: stroke.hidden ? 0.5 : 0.92, ink: true }, field);
    }
  }

  ping(x: number, z: number, color: string, field: HeightField) {
    const group = new Group();
    const t = { value: 0 };
    const make = (fragment: string, upright: number) =>
      new ShaderMaterial({ transparent: true, depthWrite: false, depthTest: upright === 1, side: DoubleSide, blending: AdditiveBlending, uniforms: { t, tone: { value: new Color(color) }, upright: { value: upright } }, vertexShader: FLAT_VERTEX, fragmentShader: fragment });
    const rings = new Mesh(this.plane, make(PING, 0));
    rings.scale.setScalar(1.7);
    rings.renderOrder = 8;
    const pillar = new Mesh(this.tube, make(PILLAR, 1));
    group.add(rings, pillar);
    group.position.set(x, field.cover(x, z) + 0.06, z);
    this.group.add(group);
    this.pings.push({ group, t });
  }

  setPins(pins: Readonly<Record<Id, Pin>>, field: HeightField, titles: boolean) {
    for (const [id, entry] of this.pins) {
      if (pins[id] === entry.pin && Math.abs(entry.y - field.surface(entry.pin)) < 1e-3) continue;
      this.group.remove(entry.group);
      entry.group.traverse((child) => {
        if (child instanceof Mesh && child.geometry === this.ball) (child.material as MeshStandardMaterial).dispose();
      });
      this.pins.delete(id);
      if (!pins[id]) this.labels.set(`pin:${id}`, null);
    }
    for (const pin of Object.values(pins)) {
      let entry = this.pins.get(pin.id);
      if (!entry) {
        const group = new Group();
        const needle = new Mesh(this.needle, this.steel);
        const head = new Mesh(this.ball, new MeshStandardMaterial({ color: pin.color, roughness: 0.22 }));
        head.position.y = 0.58;
        needle.castShadow = head.castShadow = true;
        group.add(needle, head);
        const y = field.surface(pin);
        group.position.set(pin.x, y, pin.z);
        group.rotation.z = -0.14;
        this.group.add(group);
        this.pins.set(pin.id, (entry = { group, pin, y }));
      }
      this.labels.set(`pin:${pin.id}`, titles ? { name: pin.title || 'Note', hidden: pin.hidden, strong: true } : null);
      this.labels.place(`pin:${pin.id}`, pin.x + 0.08, entry.y + 0.84, pin.z, true);
    }
  }

  /** Places of lights that have no lamp of their own, for the person drawing. */
  setBulbs(bulbs: readonly Bulb[]) {
    const ids = new Set(bulbs.map((bulb) => bulb.id));
    for (const [id, { mesh }] of this.bulbs) {
      if (ids.has(id)) continue;
      this.group.remove(mesh);
      mesh.material.dispose();
      this.bulbs.delete(id);
    }
    for (const bulb of bulbs) {
      let entry = this.bulbs.get(bulb.id);
      if (!entry) {
        const mesh = new Mesh(this.ball, new MeshStandardMaterial({ roughness: 0.4, blending: NormalBlending }));
        this.group.add(mesh);
        this.bulbs.set(bulb.id, (entry = { mesh, bulb }));
      }
      entry.bulb = bulb;
      entry.mesh.position.set(bulb.x, bulb.y, bulb.z);
      entry.mesh.scale.setScalar(bulb.strong ? 1.35 : 0.9);
      entry.mesh.material.color.set(bulb.on ? '#000000' : '#5b6070');
      entry.mesh.material.emissive.set(bulb.on ? bulb.color : '#000000');
      entry.mesh.material.emissiveIntensity = 3.2;
    }
  }

  /** Pins and bulbs that can be clicked. */
  pickables(): (Pickable & { kind: 'pin' | 'light' })[] {
    const list: (Pickable & { kind: 'pin' | 'light' })[] = [];
    for (const [id, { pin, y }] of this.pins) list.push({ id, kind: 'pin', x: pin.x, y, z: pin.z, radius: 0.2, height: 0.8 });
    for (const [id, { bulb }] of this.bulbs) list.push({ id, kind: 'light', x: bulb.x, y: bulb.y - 0.2, z: bulb.z, radius: 0.24, height: 0.44 });
    return list;
  }

  update(delta: number, time: number) {
    for (const ribbon of this.ribbons.values()) ribbon.uniforms.time.value = time;
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const ping = this.pings[i];
      ping.t.value += delta / 2.4;
      if (ping.t.value < 1) continue;
      this.group.remove(ping.group);
      for (const child of ping.group.children) ((child as Mesh).material as ShaderMaterial).dispose();
      this.pings.splice(i, 1);
    }
  }

  dispose() {
    for (const ribbon of this.ribbons.values()) ribbon.dispose();
    this.ribbons.clear();
    this.setBulbs([]);
    for (const geometry of [this.plane, this.tube, this.needle, this.ball]) geometry.dispose();
    this.steel.dispose();
  }
}
