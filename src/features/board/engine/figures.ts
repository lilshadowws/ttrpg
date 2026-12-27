/** The figures on the board: miniatures on round bases that walk, fight, fall and get up again. */

import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
  type BufferAttribute,
} from 'three';
import { buildFigure, type Figure, type FigureSpec } from '@/figures';
import { lathe } from '@/figures/sculpt/solids';
import { patchMaterial } from '@/three';
import type { Id, Point, Scene, Side, Token } from '../model/types';
import { reachOf } from '../model/movement';
import type { HeightField } from './field';
import type { Labels} from './labels';
import { type LabelInfo } from './labels';
import type { BoardLook, FigureState } from './look';
import type { Pickable } from './pick';

export const SIDE_COLORS: Record<Side, string> = { party: '#4fa3ff', ally: '#53d08a', neutral: '#d8c9a0', foe: '#ff5a4a' };

/** How a figure is shown right now. The view works this out from the scene. */
export interface FigureView {
  token: Token;
  /** 0 to 1, or null when this person may not know. */
  health: number | null;
  /** It is this one's turn, or it has the spotlight. */
  active?: boolean;
  /** Players can't see it. Only the game master gets these at all. */
  hidden?: boolean;
  label: LabelInfo | null;
}

const WALK = 4.4;

/* -------------------------------------------------------------------- base */

const BASE_PROFILE: [number, number][] = [[0, 0], [0.98, 0], [1, 0.02], [1, 0.55], [0.955, 0.86], [0.9, 1], [0, 1]];
let baseShape: BufferGeometry | null = null;
function baseGeometry(): BufferGeometry {
  if (baseShape) return baseShape;
  const raw = lathe(BASE_PROFILE, 48, 0.5);
  baseShape = new BufferGeometry();
  const holder = new CylinderGeometry();
  const make = (array: ArrayLike<number>, size: number) => {
    const attribute = holder.getAttribute('position').clone() as BufferAttribute;
    attribute.array = new Float32Array(array);
    attribute.itemSize = size;
    (attribute as { count: number }).count = array.length / size;
    return attribute;
  };
  baseShape.setAttribute('position', make(raw.position, 3));
  baseShape.setAttribute('normal', make(raw.normal, 3));
  baseShape.setIndex(Array.from(raw.index));
  holder.dispose();
  return baseShape;
}

const haloShape = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

const HALO_FRAGMENT = /* glsl */ `
varying vec2 vAt;
uniform vec3 tone;
uniform float time, chosen, turn, hover, inner, aimed;
void main() {
  float r = length( vAt );
  float a = atan( vAt.x, vAt.y );
  float w = fwidth( r );
  float shine = 0.0;
  /* Chosen: turning dashes. */
  float ring = 1.0 - smoothstep( 0.018, 0.018 + w * 1.5, abs( r - inner * 1.14 ) );
  float dash = smoothstep( 0.18, 0.24, abs( fract( a * 1.9098593 + time * 0.22 ) - 0.5 ) );
  shine += chosen * ring * dash * 2.6;
  shine += hover * ( 1.0 - smoothstep( 0.012, 0.012 + w * 1.5, abs( r - inner * 1.1 ) ) ) * 1.2;
  /* Its turn: a slow pulse that spreads. */
  float beat = fract( time * 0.45 );
  float wave = 1.0 - smoothstep( 0.0, 0.05 + w, abs( r - inner - beat * ( 0.98 - inner ) ) );
  shine += turn * ( wave * ( 1.0 - beat ) * 1.6 + exp( - max( 0.0, r - inner ) * 9.0 ) * 0.85 * step( inner * 0.98, r ) );
  /* Aimed at: four red brackets that close in. */
  float quarter = abs( fract( a / 1.5707963 + 0.5 ) - 0.5 );
  float grip = inner * ( 1.24 + 0.05 * sin( time * 4.0 ) );
  float hook = ( 1.0 - smoothstep( 0.03, 0.03 + w * 1.5, abs( r - grip ) ) ) * smoothstep( 0.2, 0.23, quarter );
  hook = max( hook, ( 1.0 - smoothstep( 0.02, 0.03, 0.5 - quarter ) ) * smoothstep( grip - 0.14, grip - 0.14 + w, r ) * ( 1.0 - smoothstep( grip, grip + w, r ) ) );
  float red = aimed * hook * 2.4;
  if ( shine + red < 0.004 || r > 1.0 ) discard;
  gl_FragColor = vec4( tone * shine + vec3( 1.0, 0.16, 0.1 ) * red, clamp( ( shine + red ) * 0.4, 0.0, 0.9 ) );
}`;

/* ------------------------------------------------------------------- nodes */

interface Node {
  id: Id;
  view: FigureView;
  group: Group;
  /** Carries the figure above its base when it flies. */
  holder: Group;
  base: Mesh<BufferGeometry, MeshStandardMaterial>;
  halo: Mesh<PlaneGeometry, ShaderMaterial>;
  stem: Mesh | null;
  figure: Figure | null;
  figureKey: string;
  state: FigureState;
  ring: { value: Color };
  life: { value: number };
  glow: { value: number };
  /** Where it still has to walk. */
  path: Point[];
  speed: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  lift: number;
  fade: number;
  walking: boolean;
  fallen: boolean;
  gone: boolean;
  flash: number;
  tilt: number;
  /** A nudge towards a target during a blow. */
  lunge: { x: number; z: number; t: number } | null;
  height: number;
  held: Point | null;
}

export class FigureLayer {
  readonly group = new Group();
  readonly labels: Labels;
  private readonly look: BoardLook;
  private readonly nodes = new Map<Id, Node>();
  private readonly queue: { node: Node; spec: FigureSpec; key: string }[] = [];
  private building = false;
  private disposed = false;
  selected = new Set<Id>();
  /** Figures that somebody aims at, or that a card is about. */
  targets = new Set<Id>();
  hovered: Id | null = null;
  /** Seen straight from above, figures lie down on their bases, so that you see them and not only their hats. */
  flat = false;
  /** Turn of the camera, for lying figures. */
  yaw = 0;
  private lying = 0;

  constructor(look: BoardLook, labels: Labels) {
    this.look = look;
    this.labels = labels;
    this.group.name = 'figures';
  }

  /** Brings the figures in line with the scene. New places are walked to, unless `instant`. */
  set(views: readonly FigureView[], scene: Scene, field: HeightField, instant = false) {
    const present = new Set<Id>();
    for (const view of views) {
      const { token } = view;
      present.add(token.id);
      let node = this.nodes.get(token.id);
      if (!node) {
        node = this.create(view, field);
        if (instant) node.fade = 1;
      }
      const before = node.view.token;
      node.view = view;
      if (instant) this.settle(node, token, field);
      else if (before.x !== token.x || before.z !== token.z || node.gone) this.send(node, token, scene);
      if (node.gone) node.gone = false;
      this.dressUp(node);
    }
    for (const [id, node] of this.nodes) {
      if (present.has(id)) continue;
      if (instant) this.remove(node);
      else node.gone = true;
    }
  }

  private create(view: FigureView, field: HeightField): Node {
    const { token } = view;
    const group = new Group();
    const holder = new Group();
    const ring = { value: new Color() };
    const life = { value: 1 };
    const glow = { value: 0 };
    const state: FigureState = { bdFade: { value: 0 }, bdFlash: { value: new Vector4(1, 0.25, 0.15, 0) } };
    const material = new MeshStandardMaterial({ color: '#17181c', roughness: 0.42, metalness: 0.1 });
    patchMaterial(material, {
      id: 'token-base',
      uniforms: { tbRing: ring, tbLife: life, tbGlow: glow, tbFade: state.bdFade },
      vertex: [
        ['#include <common>', '$&\nvarying vec3 vTb;'],
        ['#include <begin_vertex>', '$&\nvTb = position;'],
      ],
      fragment: [
        ['#include <common>', '$&\nvarying vec3 vTb;\nuniform vec3 tbRing;\nuniform float tbLife;\nuniform float tbGlow;\nuniform float tbFade;'],
        [
          '#include <map_fragment>',
          `if ( tbFade < 0.995 && fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) > tbFade ) discard;
          float tbR = length( vTb.xz );
          float tbW = fwidth( tbR );
          float tbTurn = fract( atan( vTb.x, vTb.z ) / 6.2831853 + 0.5 );
          float tbOuter = smoothstep( 0.8 - tbW, 0.8 + tbW, tbR ) * step( 0.5, vTb.y );
          float tbInner = smoothstep( 0.66 - tbW, 0.66 + tbW, tbR ) * ( 1.0 - smoothstep( 0.755 - tbW, 0.755 + tbW, tbR ) ) * step( 0.9, vTb.y );
          vec3 tbShow = vec3( 0.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, tbRing * 0.8, tbOuter );
          tbShow += tbRing * tbOuter * ( 0.32 + tbGlow * ( 0.8 + 0.5 * sin( bdTime * 3.0 ) ) );
          if ( tbLife >= 0.0 ) {
            vec3 tbHue = tbLife > 0.6 ? vec3( 0.12, 0.72, 0.28 ) : tbLife > 0.3 ? vec3( 0.95, 0.5, 0.05 ) : vec3( 0.95, 0.06, 0.04 );
            float tbOn = 1.0 - step( tbLife, tbTurn );
            diffuseColor.rgb = mix( diffuseColor.rgb, tbHue * mix( 0.1, 1.0, tbOn ), tbInner );
            tbShow += tbHue * tbInner * tbOn * 0.42;
          }`,
        ],
        ['#include <emissivemap_fragment>', '$&\ntotalEmissiveRadiance += tbShow;'],
      ],
    });
    this.look.adopt(material);
    const base = new Mesh(baseGeometry(), material);
    base.castShadow = true;
    base.receiveShadow = true;
    const halo = new Mesh(
      haloShape,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        uniforms: { tone: { value: new Color('#ffffff') }, time: { value: 0 }, chosen: { value: 0 }, turn: { value: 0 }, hover: { value: 0 }, aimed: { value: 0 }, inner: { value: 0.68 } },
        vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: HALO_FRAGMENT,
      }),
    );
    halo.position.y = 0.035;
    halo.renderOrder = 2;
    halo.visible = false;
    group.add(base, halo, holder);
    this.group.add(group);
    const node: Node = {
      id: token.id, view, group, holder, base, halo, stem: null, figure: null, figureKey: '', state, ring, life, glow,
      path: [], speed: WALK, x: token.x, y: field.surface(token), z: token.z, facing: token.facing, lift: token.lift ?? 0,
      fade: 0, walking: false, fallen: false, gone: false, flash: 0, tilt: 0, lunge: null, height: 1, held: null,
    };
    this.nodes.set(token.id, node);
    return node;
  }

  private dressUp(node: Node) {
    const { token, health, label, active } = node.view;
    const spec: FigureSpec = token.figure ?? { builder: 'pawn', params: {} };
    const key = JSON.stringify(spec);
    if (key !== node.figureKey) {
      node.figureKey = key;
      this.queue.push({ node, spec, key });
      void this.work();
    }
    const radius = Math.max(0.2, token.size * 0.43);
    node.base.scale.set(radius, 0.055 + Math.min(0.05, token.size * 0.012), radius);
    node.halo.scale.setScalar(radius / 0.68);
    node.ring.value.set(token.color ?? SIDE_COLORS[token.side]);
    node.halo.material.uniforms.tone.value.set(active ? '#ffd98a' : '#ffffff');
    node.life.value = health ?? -1;
    node.glow.value = active ? 1 : 0;
    this.labels.set(token.id, label);
    const down = token.status !== 'up';
    if (down !== node.fallen) {
      node.fallen = down;
      node.figure?.play(down ? 'fall' : 'rise');
    }
  }

  /** Builds one figure at a time, so that the picture never freezes for long. */
  private async work() {
    if (this.building) return;
    this.building = true;
    while (this.queue.length && !this.disposed) {
      const { node, spec, key } = this.queue.shift()!;
      if (node.figureKey !== key || !this.nodes.has(node.id)) continue;
      const figure = await buildFigure(spec, { detail: 'board' });
      if (this.disposed || node.figureKey !== key || !this.nodes.has(node.id)) {
        figure.dispose();
        continue;
      }
      if (node.figure) {
        node.holder.remove(node.figure.group);
        node.figure.dispose();
      }
      node.figure = figure;
      node.height = figure.height;
      this.look.dress(figure.group, node.state);
      figure.group.position.y = node.base.scale.y;
      node.holder.add(figure.group);
      figure.play(node.fallen ? 'fall' : 'idle', { loop: !node.fallen });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    this.building = false;
  }

  /** True while figures are still being made. */
  get busy() {
    return this.building || this.queue.length > 0;
  }

  private settle(node: Node, token: Token, field: HeightField) {
    Object.assign(node, { x: token.x, z: token.z, y: field.surface(token), facing: token.facing, lift: token.lift ?? 0, path: [] });
  }

  /** Finds a way from where the figure stands to where it belongs. */
  private send(node: Node, token: Token, scene: Scene) {
    const from = { x: node.x, z: node.z };
    const far = Math.hypot(token.x - from.x, token.z - from.z);
    let way: Point[] = [from, { x: token.x, z: token.z }];
    if (node.held) {
      // It was carried there by hand.
      node.held = null;
      way = [{ x: token.x, z: token.z }];
      Object.assign(node, { x: token.x, z: token.z });
    } else if (far > 1.6 && far < 40) {
      const start = { ...token, x: from.x, z: from.z };
      const reach = reachOf({ ...scene, tokens: { ...scene.tokens, [token.id]: start } }, start, {
        mode: (token.lift ?? 0) > 0 ? 'fly' : 'walk',
        budget: Infinity,
        diagonals: 'true',
        ghost: true,
        climbs: true,
        swims: true,
      });
      const end = reach.at(token);
      const found = end ? reach.path(end) : [];
      if (found.length > 1 && length(found) < far * 2.4 + 4) way = straighten([from, ...found.slice(1, -1), { x: token.x, z: token.z }]);
    }
    node.path = way.slice(1);
    // Long ways are walked faster, so that nobody waits.
    node.speed = Math.max(WALK, length(way) / 2.6);
  }

  /** Follows the pointer while someone drags a figure. */
  hold(id: Id, to: Point | null) {
    const node = this.nodes.get(id);
    if (!node) return;
    node.held = to;
    if (!to) node.path = [{ x: node.view.token.x, z: node.view.token.z }];
  }

  play(id: Id, animation: string) {
    const node = this.nodes.get(id);
    if (!node?.figure || node.fallen) return;
    node.figure.play(animation, { onDone: () => node.figure?.play(node.walking ? 'walk' : 'idle', { loop: true }) });
  }

  /** Steps towards a target and back, as part of a blow. */
  lunge(id: Id, at: Point) {
    const node = this.nodes.get(id);
    if (!node) return;
    const far = Math.hypot(at.x - node.x, at.z - node.z) || 1;
    node.lunge = { x: (at.x - node.x) / far, z: (at.z - node.z) / far, t: 0 };
    this.face(id, at);
  }

  face(id: Id, at: Point) {
    const node = this.nodes.get(id);
    if (node && Math.hypot(at.x - node.x, at.z - node.z) > 0.01) node.view = { ...node.view, token: { ...node.view.token, facing: Math.atan2(at.x - node.x, at.z - node.z) } };
  }

  /** Lights up for a moment. */
  flash(id: Id, color: string, amount = 0.75) {
    const node = this.nodes.get(id);
    if (!node) return;
    const c = new Color(color);
    node.state.bdFlash.value.set(c.r, c.g, c.b, amount);
    node.flash = amount;
  }

  /** Middle of the body, for effects. */
  middle(id: Id, up = 0.55): Vector3 | null {
    const node = this.nodes.get(id);
    return node ? new Vector3(node.x, node.y + node.lift + node.height * up + 0.06, node.z) : null;
  }

  pickables(): Pickable[] {
    const list: Pickable[] = [];
    for (const node of this.nodes.values()) {
      if (node.gone || node.fade < 0.3) continue;
      const radius = Math.max(0.3, node.view.token.size * 0.43);
      const fallen = node.fallen ? 0.35 : 1;
      list.push({ id: node.id, x: node.x, y: node.y, z: node.z, radius, height: Math.max(0.3, (node.height + 0.08) * fallen + node.lift) });
    }
    return list;
  }

  heightOf(id: Id): number {
    return this.nodes.get(id)?.height ?? 1;
  }

  update(delta: number, time: number, field: HeightField) {
    const turnRate = 1 - Math.exp(-delta * 10);
    this.lying += ((this.flat ? 1 : 0) - this.lying) * (1 - Math.exp(-delta * 7));
    if (Math.abs(this.lying - (this.flat ? 1 : 0)) < 0.002) this.lying = this.flat ? 1 : 0;
    for (const node of this.nodes.values()) {
      const { token } = node.view;
      let walking = false;
      let aim = token.facing;
      if (node.held) {
        const k = 1 - Math.exp(-delta * 18);
        const [dx, dz] = [node.held.x - node.x, node.held.z - node.z];
        node.x += dx * k;
        node.z += dz * k;
        if (Math.hypot(dx, dz) > 0.08) aim = Math.atan2(dx, dz);
        else aim = node.facing;
      } else if (node.path.length) {
        let left = node.speed * delta;
        while (left > 0 && node.path.length) {
          const next = node.path[0];
          const [dx, dz] = [next.x - node.x, next.z - node.z];
          const far = Math.hypot(dx, dz);
          if (far > 0.02) aim = Math.atan2(dx, dz);
          if (far <= left) {
            node.x = next.x;
            node.z = next.z;
            left -= far;
            node.path.shift();
          } else {
            node.x += (dx / far) * left;
            node.z += (dz / far) * left;
            left = 0;
          }
        }
        walking = node.path.length > 0;
      }
      if (walking !== node.walking) {
        node.walking = walking;
        if (!node.fallen) node.figure?.play(walking ? 'walk' : 'idle', { loop: true });
      }
      const ground = field.surface(node) + (node.held ? 0.28 : 0);
      node.y += (ground - node.y) * (1 - Math.exp(-delta * 16));
      node.lift += ((token.lift ?? 0) - node.lift) * (1 - Math.exp(-delta * 5));
      let turn = (aim - node.facing) % (Math.PI * 2);
      if (turn > Math.PI) turn -= Math.PI * 2;
      if (turn < -Math.PI) turn += Math.PI * 2;
      node.facing += turn * turnRate;

      const goal = node.gone ? 0 : node.view.hidden ? 0.45 : 1;
      node.fade += Math.sign(goal - node.fade) * Math.min(Math.abs(goal - node.fade), delta * 2.6);
      node.state.bdFade.value = node.fade;
      if (node.gone && node.fade <= 0.01) {
        this.remove(node);
        continue;
      }
      if (node.flash > 0) {
        node.flash = Math.max(0, node.flash - delta * 2.4);
        node.state.bdFlash.value.w = node.flash;
      }

      let [ox, oz] = [0, 0];
      if (node.lunge) {
        node.lunge.t += delta * 3.2;
        const push = Math.sin(Math.min(1, node.lunge.t) * Math.PI) * 0.34;
        [ox, oz] = [node.lunge.x * push, node.lunge.z * push];
        if (node.lunge.t >= 1) node.lunge = null;
      }
      node.group.position.set(node.x + ox, node.y, node.z + oz);
      const bob = node.lift > 0.05 ? Math.sin(time * 1.7 + node.x * 2) * 0.05 : 0;
      node.holder.position.y = Math.max(0, node.lift + bob);
      node.holder.rotation.y = node.facing;
      // A pawn has no animations, so it simply tips over.
      const pawn = node.view.token.figure?.builder === undefined || node.view.token.figure.builder === 'pawn';
      node.tilt += ((node.fallen && pawn ? 1.45 : 0) - node.tilt) * (1 - Math.exp(-delta * 7));
      node.holder.rotation.order = 'YXZ';
      node.holder.rotation.x = node.tilt;
      node.holder.position.x = node.holder.position.z = 0;
      if (this.lying > 0) {
        // Feet towards the lower edge of the screen, face to the camera.
        let turn = (this.yaw - node.facing) % (Math.PI * 2);
        if (turn > Math.PI) turn -= Math.PI * 2;
        if (turn < -Math.PI) turn += Math.PI * 2;
        node.holder.rotation.y = node.facing + turn * this.lying;
        node.holder.rotation.x = node.tilt * (1 - this.lying) - 1.2 * this.lying;
        const back = node.height * 0.42 * this.lying;
        node.holder.position.x = Math.sin(this.yaw) * back;
        node.holder.position.z = Math.cos(this.yaw) * back;
        node.holder.position.y += 0.12 * this.lying * node.height;
      }
      this.stemFor(node);

      const chosen = this.selected.has(node.id);
      const hover = this.hovered === node.id;
      const { uniforms } = node.halo.material;
      uniforms.time.value = time;
      uniforms.chosen.value = chosen ? 1 : 0;
      uniforms.hover.value = hover && !chosen ? 1 : 0;
      const aimed = this.targets.has(node.id);
      uniforms.aimed.value = aimed ? 1 : 0;
      uniforms.turn.value = node.view.active ? 1 : 0;
      node.halo.visible = chosen || hover || aimed || node.view.active === true;
      node.figure?.update(delta, time);
      const top = node.fallen ? 0.45 : node.height + 0.16;
      this.labels.place(node.id, node.x, node.y + node.lift + top, node.z, node.fade > 0.25 && !node.gone);
    }
  }

  /** The clear rod that holds up a flyer, as on a real miniature. */
  private stemFor(node: Node) {
    if (node.lift < 0.12) {
      if (node.stem) node.stem.visible = false;
      return;
    }
    if (!node.stem) {
      node.stem = new Mesh(new CylinderGeometry(0.022, 0.03, 1, 8).translate(0, 0.5, 0), new MeshStandardMaterial({ color: '#cfe4ff', roughness: 0.1, transparent: true, opacity: 0.5 }));
      node.group.add(node.stem);
    }
    node.stem.visible = true;
    node.stem.scale.y = node.holder.position.y + 0.1;
  }

  private remove(node: Node) {
    this.nodes.delete(node.id);
    this.labels.set(node.id, null);
    this.group.remove(node.group);
    node.figure?.dispose();
    node.base.material.dispose();
    node.halo.material.dispose();
    if (node.stem) {
      node.stem.geometry.dispose();
      (node.stem.material as MeshStandardMaterial).dispose();
    }
  }

  dispose() {
    this.disposed = true;
    for (const node of [...this.nodes.values()]) this.remove(node);
  }
}

function length(points: readonly Point[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  return sum;
}

/** Leaves out points on a straight line, so that figures don't stop at every cell. */
function straighten(points: readonly Point[]): Point[] {
  return points.filter((p, i) => {
    if (i === 0 || i === points.length - 1) return true;
    const [a, b] = [points[i - 1], points[i + 1]];
    return Math.abs((p.x - a.x) * (b.z - p.z) - (p.z - a.z) * (b.x - p.x)) > 1e-3;
  });
}
