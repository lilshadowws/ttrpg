/**
 * THE BOARD IN 3D
 * One object that shows a board with everything on it and says what lies under the pointer. It knows nothing
 * about rules, turns or React: `show()` gives it a picture, and it works out what changed.
 */

import { Color, Group, PointLight, TextureLoader, Vector3, type Texture } from 'three';
import type { Flame } from '@/figures/props/kit';
import { patchMaterial, tickWind, type PlanarReflection, type Stage } from '@/three';
import type { Board, AreaEffect, EdgeKey, Id, Point, Prop, Scene, Zone } from '../model/types';
import { edgeKey, nearestEdge, parseEdge, type Edge } from '../model/grid';
import { lightsOf, sightGridOf, type PlacedLight } from '../model/sight';
import { terrainByCode, terrainCode, VOID } from '../model/terrain';
import { Air } from './air';
import { Blanket } from './blanket';
import { CameraRig } from './camera';
import { Effects } from './effects';
import type { HeightField } from './field';
import { FigureLayer, type FigureView } from './figures';
import { Flames } from './flames';
import { Ground, Markings, type Mark } from './ground';
import { Growth } from './growth';
import { Labels } from './labels';
import { Liquids } from './liquids';
import { aimSink, BoardLook } from './look';
import { Overlay, type Bulb } from './overlay';
import { groundHit, pickProp, pickRound, pickWall, planeHit, rayAt, type GroundHit } from './pick';
import { PropLayer } from './propLayer';
import { Scenery } from './scenery';
import { Surroundings } from './surroundings';
import { baseOf, Walls } from './walls';

/** Everything the view needs to draw. Unchanged parts keep their identity, so little is worked out again. */
export interface Picture {
  scene: Scene;
  figures: readonly FigureView[];
  /** Cells that are watched at this moment. Null when nothing is veiled. */
  watched: Uint8Array | null;
  /** Cells the players have uncovered: '0' or '1' for each. Null without fog. */
  uncovered: string | null;
  /** Players can't see what isn't uncovered. The game master sees it hatched. */
  covered: boolean;
  /** Shows starting places, bare lights and the titles of pins, for the person who draws. */
  drafting?: boolean;
}

/** What lies under the pointer, nearest first. */
export interface Hit {
  /** Client coordinates, for menus. */
  clientX: number;
  clientY: number;
  /** Place on the ground, also outside the board. */
  x: number;
  z: number;
  ground: GroundHit | null;
  token?: Id;
  prop?: Id;
  pin?: Id;
  light?: Id;
  /** A door, gate or window, or any wall while drafting. */
  wall?: EdgeKey;
  /** The edge between cells nearest to the place on the ground. */
  edge?: EdgeKey;
}

export type WallMode = 'auto' | 'full' | 'low';

const DRIVEN_LIGHTS = 14;
/** Terrain that shines enough to mirror the room. */
const POLISHED = new Set([terrainCode('marble'), terrainCode('checker'), terrainCode('mosaic'), terrainCode('ice'), terrainCode('astral'), terrainCode('metal')]);

export class BoardView {
  readonly stage: Stage;
  readonly look: BoardLook;
  readonly rig: CameraRig;
  readonly labels = new Labels();
  readonly figures: FigureLayer;
  readonly marks = new Markings();
  readonly overlay: Overlay;
  readonly scenery: Scenery;
  private readonly effects: Effects;
  private readonly walls: Walls;
  private readonly props: PropLayer;
  private readonly liquids: Liquids;
  private readonly growth: Growth;
  private readonly surroundings: Surroundings;
  private readonly flames = new Flames();
  private readonly blanket: Blanket;
  private readonly air: Air;
  private readonly root = new Group();
  private readonly lampGroup = new Group();
  private readonly lamps: PointLight[] = [];
  private ground: Ground | null = null;
  private floorMirror: PlanarReflection | null = null;
  private picture: Picture | null = null;
  private lampKey = '';
  private lampBoard: Board | null = null;
  private lights: PlacedLight[] = [];
  private filled: { board: Board; seen: string; copy: Board } | null = null;
  private backdropId = '';
  private backdrop: Texture | null = null;
  private readonly stops: (() => void)[] = [];
  private lampDue = 0;
  private shadowArea = 0;
  private wallMode: WallMode = 'auto';
  private readonly right = new Vector3();
  /** Gives the address of a stored picture, for the game master's own maps. */
  assetUrl: (id: string) => Promise<string | null> = () => Promise.resolve(null);
  /** Runs after every frame. */
  onFrame: ((delta: number, time: number) => void) | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    this.look = new BoardLook();
    this.rig = new CameraRig(stage.camera);
    this.figures = new FigureLayer(this.look, this.labels);
    this.overlay = new Overlay(this.labels);
    this.effects = new Effects(this.figures, this.labels, this.rig);
    this.scenery = new Scenery(stage, this.look);
    this.walls = new Walls(this.look);
    this.props = new PropLayer(this.look);
    this.liquids = new Liquids(stage, this.look, this.marks, stage.quality.level === 'low' ? 2 : 4);
    this.growth = new Growth(this.look, stage.quality.density);
    // Grass is too small to miss in the water, and there is a lot of it.
    this.liquids.unmirrored.push(this.growth.group);
    this.surroundings = new Surroundings(stage);
    this.blanket = new Blanket(stage.quality.level === 'low' ? 2 : 5);
    this.air = new Air(stage.quality.density);
    this.root.name = 'board';
    this.root.add(
      this.surroundings.group,
      this.liquids.group,
      this.walls.group,
      this.props.group,
      this.growth.group,
      this.flames.mesh,
      this.air.points,
      this.figures.group,
      this.effects.group,
      this.overlay.group,
      this.blanket.mesh,
    );
    stage.scene.add(this.root);
    // These lights only make the air glow. The light on the board itself comes from the lamp map.
    for (let i = 0; i < DRIVEN_LIGHTS; i++) {
      const lamp = new PointLight('#ffb066', 0, 3, 2);
      lamp.visible = false;
      this.lampGroup.add(lamp);
      this.lamps.push(lamp);
      stage.addGlow(lamp, 0.55);
    }
    this.rig.ground = (x, z) => this.ground?.field.at(x, z) ?? 0;
    // Right above the picture, and under everything that React lays over it.
    stage.canvas.after(this.labels.element);
    this.stops.push(stage.onFrame((delta, time) => this.frame(delta, time)));
  }

  get field(): HeightField | null {
    return this.ground?.field ?? null;
  }

  get board(): Board | null {
    return this.picture?.scene.board ?? null;
  }

  /** True while figures are still being built. */
  get busy() {
    return this.figures.busy;
  }

  /** Shows a picture. A picture of another scene appears at once; changes to the same one are animated. */
  show(picture: Picture) {
    this.stage.wake();
    const before = this.picture;
    const { scene } = picture;
    const fresh = !before || before.scene.id !== scene.id;
    this.picture = picture;
    const board = picture.covered && picture.uncovered !== null ? this.fill(scene.board, picture.uncovered) : scene.board;
    const changed = this.draw(board, fresh);
    const field = this.ground!.field;

    this.light(scene, board, changed);
    const { uniforms } = this.look;
    if (fresh || before.watched !== picture.watched) this.look.view.set(picture.watched, fresh);
    if (fresh || before.uncovered !== picture.uncovered) this.look.view.setKnown(picture.uncovered);
    uniforms.bdVeil.value = picture.watched ? (picture.covered ? 1 : 0.35) : 0;
    this.marks.uniforms.mkUnseen.value = picture.uncovered !== null && !picture.covered ? 1 : 0;
    if (fresh || changed || before.uncovered !== picture.uncovered || before.covered !== picture.covered) this.cover(picture, field, fresh);

    this.figures.set(picture.figures, scene, field, fresh);
    if (fresh || before.scene.effects !== scene.effects || before.scene.tokens !== scene.tokens) this.areas(scene);
    this.effects.setBeats(scene.beats, scene.tokens, fresh);
    this.overlay.setPins(scene.board.pins, field, true);
    if (fresh || changed || before.scene.board.strokes !== scene.board.strokes) this.overlay.setStrokes(scene.board.strokes, field, fresh || changed);
    this.overlay.setBulbs(picture.drafting ? bulbsOf(scene.board, field) : []);
    if (fresh) this.rig.fit(true);
  }

  /** Brings the built parts in line with the board. Returns true when the ground, walls or props changed. */
  private draw(board: Board, fresh: boolean): boolean {
    const old = this.ground ? this.drawn : null;
    this.drawn = board;
    if (old === board) return false;
    const resized = !old || old.width !== board.width || old.depth !== board.depth;
    if (resized) {
      this.look.resize(board.width, board.depth);
      this.rig.setBounds(board.width, board.depth);
    }
    const { stage } = this;
    if (!this.ground) {
      this.ground = new Ground(board, this.look, this.marks, { textureSize: Math.min(512, stage.quality.textureSize), fine: { low: 4, medium: 5, high: 6, ultra: 8 }[stage.quality.level] });
      this.root.add(this.ground.group);
    } else this.ground.setBoard(board);
    const { field } = this.ground;
    const terrain = !old || old.ground !== board.ground || old.height !== board.height;
    if (terrain) this.liquids.setBoard(board, field);
    if (terrain || old.walls !== board.walls) this.walls.setBoard(board, field);
    if (this.props.set(board.props, field) || fresh) this.lampDue = 0;
    if (terrain || old.props !== board.props) this.growth.set(board, field);
    if (terrain || old.ambience !== board.ambience || old.name !== board.name) {
      const wet = this.liquids.mirrored >= 6;
      const polished = wet ? null : polishedLevel(board, field);
      this.mirrorFloor(polished);
      this.surroundings.set(board, field, board.ambience.table, !wet && polished === null);
      this.scenery.set(board);
      this.air.daylight = this.scenery.daylight;
      this.blanket.tint(this.scenery.mist.clone().multiplyScalar(0.35), this.scenery.mist.clone().lerp(PALE, 0.22));
    }
    if (!old || old.grid !== board.grid) {
      const { grid } = board;
      this.marks.uniforms.mkGrid.value = grid.kind === 'none' || !grid.visible ? 0 : grid.kind === 'hex' ? 2 : 1;
    }
    if (terrain || old.ambience !== board.ambience) this.air.setBoard(board, field);
    if (terrain || old.zones !== board.zones) this.zones(board);
    this.picturesque(board);
    return true;
  }
  private drawn: Board | null = null;

  /** Floors of marble and ice show the room upside down. */
  private mirrorFloor(level: number | null) {
    if (level === null) {
      if (this.floorMirror) this.floorMirror.strength = 0;
      return;
    }
    const { ground, stage } = this;
    const first = ground?.group.children[0];
    if (!ground || !first || stage.quality.reflectionScale === 0) return;
    if (!this.floorMirror) {
      this.floorMirror = stage.addReflection(first as never, { height: level, strength: 0.8, distortion: 0.5 });
      this.floorMirror.exclude(ground.group).exclude(this.growth.group).exclude(this.overlay.group);
      // Only what lies in the mirror's own plane may use its picture.
      patchMaterial(ground.material, {
        id: 'planarOnly',
        fragment: [['float planarMix = planarStrength * planarFlat', 'float planarMix = ( 1.0 - smoothstep( 0.03, 0.08, abs( vPlanarWorld.y - planarHeight ) ) ) * planarStrength * planarFlat']],
      });
    }
    this.floorMirror.height = level;
    this.floorMirror.strength = 0.8;
  }

  /** Cells the players don't know are drawn as level ground under the mist, of a kind on which nothing grows or lies. */
  private fill(board: Board, seen: string): Board {
    if (this.filled && this.filled.board === board && this.filled.seen === seen) return this.filled.copy;
    const plain = terrainCode('dark-planks');
    const ground = board.ground.map((code, i) => (seen[i] === '1' ? code : plain));
    const height = board.height.map((level, i) => (seen[i] === '1' ? level : 0));
    // Unknown ground lies as high as what is known around it.
    let edge = ground.flatMap((_, i) => (seen[i] === '1' && board.ground[i] !== VOID ? [i] : []));
    const done = new Uint8Array(ground.length);
    for (const i of edge) done[i] = 1;
    while (edge.length) {
      const next: number[] = [];
      for (const i of edge) {
        const x = i % board.width;
        for (const j of [x > 0 ? i - 1 : -1, x < board.width - 1 ? i + 1 : -1, i - board.width, i + board.width]) {
          if (j < 0 || j >= ground.length || done[j]) continue;
          done[j] = 1;
          if (seen[j] === '1') continue;
          height[j] = height[i];
          next.push(j);
        }
      }
      edge = next;
    }
    const copy: Board = { ...board, ground, height };
    this.filled = { board, seen, copy };
    return copy;
  }

  private cover(picture: Picture, field: HeightField, instant: boolean) {
    if (!picture.covered || picture.uncovered === null) {
      this.blanket.set(null, field, instant);
      return;
    }
    const { uncovered } = picture;
    this.blanket.set(
      Uint8Array.from({ length: uncovered.length }, (_, i) => (uncovered[i] === '1' ? 0 : 1)),
      field,
      instant,
    );
  }

  private light(scene: Scene, board: Board, changed: boolean) {
    const lights = [...lightsOf({ board, tokens: scene.tokens, effects: scene.effects }), ...glowing(board)];
    const key = lights.map((l) => [l.x.toFixed(2), l.z.toFixed(2), l.at.toFixed(2), l.color, l.bright, l.dim].join()).join(';');
    const walls = changed && (this.lampBoard?.walls !== board.walls || this.lampBoard.props !== board.props || this.lampBoard.ground !== board.ground || this.lampBoard.height !== board.height);
    if (key === this.lampKey && !walls) return;
    this.lampKey = key;
    this.lampBoard = board;
    this.lights = lights;
    const { field } = this.ground!;
    this.look.lamps.set(lights, sightGridOf(board), (x, z) => field.at(x, z), walls);
    this.lampDue = 0;
  }

  private areas(scene: Scene) {
    const effects: AreaEffect[] = Object.values(scene.effects).map((effect) => {
      const carrier = effect.attachedTo ? scene.tokens[effect.attachedTo] : undefined;
      return carrier ? { ...effect, x: carrier.x, z: carrier.z } : effect;
    });
    const auras = Object.values(scene.tokens).flatMap((token) =>
      token.aura && token.status !== 'dead' ? [{ shape: 'circle' as const, x: token.x, z: token.z, facing: 0, size: token.aura.radius + token.size / 2, color: token.aura.color, look: 'plain' as const, strength: 0.6 }] : [],
    );
    this.marks.setAreas([...auras, ...effects.map((effect) => ({ ...effect, strength: effect.visibility && effect.visibility !== 'all' ? 0.55 : 1 })), ...this.preview]);
    this.effects.setAreas(effects);
  }
  private preview: Parameters<Markings['setAreas']>[0][number][] = [];

  /** Shapes that are only being aimed. */
  setPreview(areas: typeof this.preview) {
    this.preview = areas;
    if (this.picture) this.areas(this.picture.scene);
  }

  private zones(board: Board) {
    const zones = Object.values(board.zones);
    this.marks.setZones(
      zones.map((zone) => ({ color: zone.color, alpha: zone.hidden ? 0.45 : 0.8, cells: zone.cells })),
      board.width,
      board.depth,
    );
    for (const id of this.zoneLabels) if (!board.zones[id]) this.labels.set(`zone:${id}`, null);
    this.zoneLabels = zones.map((zone) => zone.id);
    const { field } = this.ground!;
    for (const zone of zones) {
      const at = middleOf(zone, board);
      this.labels.set(`zone:${zone.id}`, zone.name ? { name: zone.name, hidden: zone.hidden } : null);
      this.labels.place(`zone:${zone.id}`, at.x, field.surface(at) + 0.1, at.z, true);
    }
  }
  private zoneLabels: Id[] = [];

  /** The game master's own map picture. */
  private picturesque(board: Board) {
    const { backdrop } = board;
    const { ground } = this;
    if (!ground) return;
    if (!backdrop) {
      this.backdropId = '';
      ground.setBackdrop(null);
      return;
    }
    if (backdrop.imageId === this.backdropId) {
      if (this.backdrop) ground.setBackdrop(this.backdrop, backdrop);
      return;
    }
    const id = (this.backdropId = backdrop.imageId);
    void this.assetUrl(id).then(async (url) => {
      if (!url || this.backdropId !== id) return;
      const texture = await new TextureLoader().loadAsync(url);
      const now = this.drawn?.backdrop;
      if (this.backdropId !== id || !now) return texture.dispose();
      texture.anisotropy = this.stage.quality.anisotropy;
      this.backdrop?.dispose();
      this.backdrop = texture;
      ground.setBackdrop(texture, now);
    });
  }

  /** Colours groups of cells: where a figure can go, what a tool will change. */
  setMarks(marks: readonly Mark[], fine = 1) {
    const { board } = this;
    if (board) this.marks.setMarks(marks, board.width * fine, board.depth * fine, fine);
  }

  setGrid(alpha: number, color: string) {
    this.marks.uniforms.mkGridAlpha.value = alpha;
    this.marks.uniforms.mkGridColor.value.set(color);
  }

  /** 'auto' lowers walls between the camera and what it looks at. */
  set wallStyle(mode: WallMode) {
    this.wallMode = mode;
    this.look.uniforms.bdCut.value = mode === 'low' ? 0.42 : 100;
  }

  /* ----------------------------------------------------------------- pointer */

  /** What is under a place on the screen. */
  hit(clientX: number, clientY: number): Hit {
    const { stage, picture } = this;
    const rect = stage.canvas.getBoundingClientRect();
    const ray = rayAt(stage.camera, clientX - rect.left, clientY - rect.top, rect.width, rect.height);
    const field = this.ground?.field;
    const ground = field ? groundHit(ray, field) : null;
    const at = ground ?? planeHit(ray, 0) ?? { x: 0, z: 0 };
    const hit: Hit = { clientX, clientY, x: at.x, z: at.z, ground };
    if (!picture || !field) return hit;
    const { board } = picture.scene;
    if (ground) hit.edge = keyOf(nearestEdge(ground));
    const before = (ground?.far ?? Infinity) + 0.05;
    const wall = pickWall(ray, board, (key) => baseOf(parseEdge(key), board, field), { openingsOnly: !picture.drafting, before });
    const figure = pickRound(ray, this.figures.pickables(), Math.min(before + 0.6, wall ? wall.far + 0.4 : Infinity));
    if (figure) {
      hit.token = figure.thing.id;
      return hit;
    }
    const small = pickRound(ray, this.overlay.pickables(), before + 0.3);
    if (small) {
      hit[small.thing.kind] = small.thing.id;
      return hit;
    }
    if (wall) hit.wall = wall.key;
    const prop = pickProp(ray, this.shownProps(), (one) => this.props.feet.get(one.id) ?? 0, ground);
    if (prop && (!wall || prop.far < wall.far)) hit.prop = prop.prop.id;
    return hit;
  }

  private shownProps(): Prop[] {
    return this.picture ? Object.values(this.picture.scene.board.props) : [];
  }

  /** Where a place on the board is on the screen, relative to the view. Null when it is behind the camera. */
  project(x: number, z: number, up = 0): { x: number; y: number } | null {
    const y = (this.ground?.field.surface({ x, z }) ?? 0) + up;
    this.right.set(x, y, z).project(this.stage.camera);
    if (this.right.z > 1) return null;
    return { x: (this.right.x * 0.5 + 0.5) * this.stage.width, y: (0.5 - this.right.y * 0.5) * this.stage.height };
  }

  /** How far the ground moves when the pointer goes from one place to another. */
  between(ax: number, ay: number, bx: number, by: number): Point {
    const { stage, rig } = this;
    const rect = stage.canvas.getBoundingClientRect();
    const at = (x: number, y: number) => planeHit(rayAt(stage.camera, x - rect.left, y - rect.top, rect.width, rect.height), rig.now.y);
    const a = at(ax, ay);
    const b = at(bx, by);
    if (!a || !b) return { x: 0, z: 0 };
    const [dx, dz] = [a.x - b.x, a.z - b.z];
    // Near the horizon a small step on the screen is a very long way.
    const limit = rig.now.distance * 0.25;
    const k = Math.min(1, limit / Math.max(1e-6, Math.hypot(dx, dz)));
    return { x: dx * k, z: dz * k };
  }

  ping(x: number, z: number, color: string) {
    if (this.ground) this.overlay.ping(x, z, color, this.ground.field);
  }

  line(id: string, spec: Parameters<Overlay['ribbon']>[1]) {
    if (this.ground) this.overlay.ribbon(id, spec, this.ground.field);
  }

  /* ------------------------------------------------------------------ frames */

  private frame(delta: number, time: number) {
    const { rig, look, stage } = this;
    const field = this.ground?.field;
    if (!field) return;
    this.labels.resize(stage.width, stage.height);
    tickWind(time);
    rig.update(delta, time);
    this.aim();
    this.walls.update(delta);
    this.props.update(time);
    this.flames.update(time);
    this.air.update(time);
    this.surroundings.update(time);
    this.figures.flat = rig.isFlat;
    this.figures.yaw = rig.now.yaw;
    this.figures.update(delta, time, field);
    this.effects.update(delta, field);
    this.overlay.update(delta, time);
    this.blanket.update(delta, time);
    look.update(delta, time);
    this.scenery.update(delta, time, rig.now.distance, stage.camera);
    this.lampDue -= delta;
    if (this.lampDue <= 0) this.driveLamps();
    for (const lamp of this.lamps) {
      if (!lamp.visible) continue;
      const seed = lamp.userData.seed as number;
      lamp.intensity = (lamp.userData.power as number) * (0.88 + 0.12 * Math.sin(time * 9.1 + seed) * Math.sin(time * 4.3 + seed * 1.7));
    }
    this.lampGroup.updateMatrixWorld();
    this.labels.update(stage.camera);
    this.onFrame?.(delta, time);
  }

  /** Points shadows and sinking walls at what the camera looks at. */
  private aim() {
    const { rig, stage, look } = this;
    const { distance } = rig.now;
    const field = this.ground!.field;
    const whole = Math.hypot(field.width, field.depth) / 2 + 3;
    const wanted = Math.min(whole, Math.max(5, distance * 0.72));
    // Steps keep the edges of shadows from crawling while the camera moves.
    const area = Math.min(whole, 5 * 1.25 ** Math.ceil(Math.log(wanted / 5) / Math.log(1.25)));
    const { shadow } = stage.key;
    if (Math.abs(area - this.shadowArea) > 0.01) {
      this.shadowArea = area;
      Object.assign(shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 0.5, far: 60 + area * 2 });
      shadow.camera.updateProjectionMatrix();
      shadow.normalBias = 0.012 + area * 0.0016;
      const way = stage.key.position.clone().sub(stage.key.target.position).normalize().multiplyScalar(30 + area);
      stage.key.position.copy(stage.key.target.position).add(way);
    }
    const grain = (area * 2) / shadow.mapSize.x;
    const step = Math.max(grain * 16, 0.25);
    const x = area >= whole ? field.width / 2 : Math.round(rig.focus.x / step) * step;
    const z = area >= whole ? field.depth / 2 : Math.round(rig.focus.z / step) * step;
    stage.aimLight(x, 0, z);
    aimSink(look.uniforms, rig.focus, stage.camera.position, this.wallMode === 'auto' && !rig.isFlat ? Math.max(3, distance * 0.62) : 0.001);
  }

  /** Gives the nearest flames a glow in the air, and all flames their picture. */
  private driveLamps() {
    this.lampDue = 0.4;
    const all: Flame[] = [...this.props.flames];
    for (const token of Object.values(this.picture?.scene.tokens ?? {})) {
      if (!token.light || token.status === 'dead') continue;
      const at = this.figures.middle(token.id, 0.7);
      if (at) all.push({ x: at.x + 0.3 * token.size, y: at.y, z: at.z, size: 0.11, color: token.light.color });
    }
    this.flames.set(all);
    this.air.setFires(this.props.flames);
    const { focus } = this.rig;
    const near = [...all].sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z));
    this.lamps.forEach((lamp, i) => {
      const flame = near[i];
      lamp.visible = flame !== undefined;
      if (!flame) return;
      lamp.position.set(flame.x, flame.y + flame.size * 0.5, flame.z);
      lamp.color.set(flame.color ?? '#ff9a3c');
      lamp.distance = 1.2 + flame.size * 7;
      lamp.userData = { seed: flame.x * 5.1 + flame.z * 3.3, power: 0.9 + flame.size * 5 };
    });
  }

  dispose() {
    for (const stop of this.stops) stop();
    this.stage.scene.remove(this.root);
    for (const part of [this.surroundings, this.liquids, this.walls, this.props, this.growth, this.flames, this.air, this.figures, this.effects, this.overlay, this.blanket, this.scenery, this.marks, this.labels, this.look]) part.dispose();
    this.ground?.dispose();
    this.backdrop?.dispose();
  }
}

const PALE = new Color('#c9d4e8');
const keyOf = ({ dir, x, z }: Edge) => edgeKey(dir, x, z);

/** The height most of the polished floor lies at, when there is enough of it. */
function polishedLevel(board: Board, field: HeightField): number | null {
  const count = new Map<number, number>();
  for (let i = 0; i < board.ground.length; i++) {
    if (!POLISHED.has(board.ground[i])) continue;
    const level = Math.round(field.level(i) * 100) / 100;
    count.set(level, (count.get(level) ?? 0) + 1);
  }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 9 ? best[0] : null;
}

const GLOW: Partial<Record<string, { color: string; bright: number; dim: number }>> = {
  lava: { color: '#ff6a20', dim: 4.6, bright: 2.4 },
  acid: { color: '#9be22f', dim: 2.6, bright: 1 },
  crystal: { color: '#a884ff', dim: 2, bright: 0.8 },
};

/** Light that glowing ground throws on what stands beside it. Only its shores need a lamp. */
function glowing(board: Board): PlacedLight[] {
  const out: PlacedLight[] = [];
  const { width, depth, ground } = board;
  const done = new Uint8Array(ground.length);
  for (let i = 0; i < ground.length && out.length < 70; i++) {
    if (ground[i] === VOID || done[i]) continue;
    const glow = GLOW[terrainByCode(ground[i]).id];
    if (!glow) continue;
    const x = i % width;
    const z = Math.floor(i / width);
    let shore = false;
    let [sx, sz, n] = [0, 0, 0];
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const [cx, cz] = [x + dx, z + dz];
        if (cx < 0 || cz < 0 || cx >= width || cz >= depth) continue;
        const j = cz * width + cx;
        if (ground[j] !== ground[i]) shore ||= ground[j] !== VOID;
        else if (dx >= 0 && dz >= 0) {
          sx += cx + 0.5;
          sz += cz + 0.5;
          n++;
          done[j] = 1;
        }
      }
    if (shore) out.push({ x: sx / n, z: sz / n, at: board.height[i] * 0.5 + 0.35, color: glow.color, bright: glow.bright, dim: glow.dim, flicker: false });
  }
  return out;
}

function bulbsOf(board: Board, field: HeightField): Bulb[] {
  return Object.values(board.lights).map((light) => ({ id: light.id, x: light.x, z: light.z, y: field.surface(light) + (light.y ?? 1), color: light.color, on: light.on }));
}

/** The cell of a zone that lies nearest to its middle, so that the name never floats beside a crooked one. */
function middleOf(zone: Zone, board: Board): Point {
  let [x, z] = [0, 0];
  for (const cell of zone.cells) {
    x += (cell % board.width) + 0.5;
    z += Math.floor(cell / board.width) + 0.5;
  }
  x /= Math.max(1, zone.cells.length);
  z /= Math.max(1, zone.cells.length);
  let best = { x, z };
  let far = Infinity;
  for (const cell of zone.cells) {
    const p = { x: (cell % board.width) + 0.5, z: Math.floor(cell / board.width) + 0.5 };
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < far) [best, far] = [p, d];
  }
  return best;
}
