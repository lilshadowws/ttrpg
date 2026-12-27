import { Group, MathUtils, Raycaster, Vector2, Vector3 } from 'three';
import { lessMotion } from '@/core/comfort';
import { buildFigure, type Figure, type FigureAnimation, type FigureSpec } from '@/figures';
import { type HumanoidFigure, isHumanoid } from '@/figures/humanoid';
import type { GameMeta } from '@/rules/types';
import type { Stage } from '@/three';
import { buildPaintTable, type PaintTable } from './set';

export interface StageHero {
  id: string;
  spec: FigureSpec;
  color: string;
}
export type Focus = 'body' | 'face' | 'back' | 'feet';
/** How much of the view is covered by panels, in pixels. The hero stands in the middle of the rest. */
export interface Inset {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Stand {
  id: string;
  key: string;
  poseless: string;
  species: string;
  /** Counts the requests, so that a slow old build never replaces a newer one. */
  ticket: number;
  busy: boolean;
  waiting: StageHero | null;
  place: Group;
  turn: Group;
  figure: Figure | null;
  height: number;
  scale: number;
  /** How far up and out it reaches with all it holds, and the seconds until that is measured again. */
  reach: { top: number; radius: number };
  measure: number[];
  grow: number;
  at: Vector3;
  hero: StageHero;
}

/** Everybody is shown a bit closer to the same size, so that small people are not lost. */
const shownScale = (height: number) => (1.62 * Math.sqrt(Math.max(0.3, height) / 1.62)) / Math.max(0.3, height);
const ease = (delta: number, speed: number) => (lessMotion() ? 1 : 1 - Math.exp(-delta * speed));

/** The creator's 3D view: one hero to work on, or a few side by side to choose from. */
export class HeroScene {
  /** Called with the id of the hero that was clicked, when there is more than one. */
  onPick?: (id: string) => void;
  onHover?: (id: string | null) => void;
  /** Called when a figure is on screen for the first time or after a change. */
  onReady?: () => void;

  private readonly stage: Stage;
  private readonly table: PaintTable;
  private stands: Stand[] = [];
  private inset: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
  private shift = new Vector2();
  private focus: Focus = 'body';
  private selected: string | null = null;
  private angle = 0.35;
  private angleGoal: number | null = null;
  private speed = 0;
  private zoom = 0;
  private zoomGoal = 0;
  private held = false;
  private moved = 0;
  private last = new Vector2();
  private aim = new Vector3(0, 0.8, 0);
  private distance = 8;
  private lift = 0.5;
  private started = false;
  private disposed = false;
  private readonly cleanups: (() => void)[] = [];
  private readonly pointer = new Vector2(9, 9);
  private readonly ray = new Raycaster();
  private hovered: string | null = null;

  constructor(stage: Stage, game: GameMeta) {
    this.stage = stage;
    this.table = buildPaintTable(stage, game);
    this.listen();
    this.cleanups.push(stage.onFrame((delta, time) => this.frame(delta, time)));
  }

  /** Shows these heroes. Ones that are there already are only repainted where they changed. */
  setHeroes(heroes: readonly StageHero[]) {
    const old = new Map(this.stands.map((stand) => [stand.id, stand]));
    const spread = heroes.length > 1 ? Math.min(1.36, 4.4 / (heroes.length - 1)) : 0;
    this.stands = heroes.map((hero, i) => {
      const x = (i - (heroes.length - 1) / 2) * spread;
      const at = new Vector3(x, 0, heroes.length > 1 ? 0.25 - Math.abs(x) * 0.16 : 0);
      let stand = old.get(hero.id);
      if (stand) old.delete(hero.id);
      else {
        const place = new Group();
        const turn = new Group();
        place.add(turn);
        place.position.copy(at);
        this.stage.scene.add(place);
        stand = { id: hero.id, key: '', poseless: '', species: '', ticket: 0, busy: false, waiting: null, place, turn, figure: null, height: 1.6, scale: 1, reach: { top: 1.6, radius: 0.5 }, measure: [], grow: 0, at, hero };
      }
      stand.at = at;
      stand.hero = hero;
      void this.build(stand, hero);
      return stand;
    });
    for (const gone of old.values()) this.drop(gone);
    if (heroes.length === 1) this.table.setAccent(heroes[0]!.color);
    this.stage.invalidate();
  }

  setPaints(colors: readonly string[]) {
    this.table.setPaints(colors);
  }
  setInset(inset: Inset) {
    this.inset = inset;
  }
  setSelected(id: string | null) {
    if (this.selected === id) return;
    this.selected = id;
    const stand = this.stands.find((one) => one.id === id);
    if (stand) {
      stand.figure?.play('cheer');
      this.table.setAccent(stand.hero.color);
    }
  }
  setFocus(focus: Focus) {
    if (this.focus === focus) return;
    const wasBack = this.focus === 'back';
    this.focus = focus;
    this.zoomGoal = 0;
    if (focus === 'back') this.angleGoal = this.nearest(Math.PI + 0.35);
    else if (focus === 'face') this.angleGoal = this.nearest(0.28);
    else if (wasBack) this.angleGoal = this.nearest(0.35);
  }
  play(animation: FigureAnimation) {
    const stand = this.stands.find((one) => one.id === this.selected) ?? this.stands[0];
    stand?.figure?.play(animation);
  }
  /** The figure on screen, for exports of exactly what one sees. */
  get figure(): Figure | null {
    return this.stands[0]?.figure ?? null;
  }
  get turned(): number {
    return this.angle;
  }

  /** The full turn closest to where the figure stands now, so it never spins the long way round. */
  private nearest(angle: number) {
    return angle + Math.round((this.angle - angle) / (Math.PI * 2)) * Math.PI * 2;
  }

  private async build(stand: Stand, hero: StageHero) {
    const key = JSON.stringify(hero.spec);
    if (key === stand.key && !stand.busy) return;
    if (stand.busy) {
      stand.waiting = hero;
      return;
    }
    const params = hero.spec.params as { pose?: string; species?: string };
    const poseless = JSON.stringify({ ...hero.spec, params: { ...params, pose: '' } });
    if (stand.figure && poseless === stand.poseless && isHumanoid(stand.figure) && params.pose) {
      (stand.figure as HumanoidFigure).setPose(params.pose as HumanoidFigure['look']['pose']);
      stand.measure = [0.7, 1.4];
      stand.key = key;
      return;
    }
    stand.busy = true;
    const ticket = ++stand.ticket;
    try {
      const figure = await buildFigure(hero.spec, { detail: 'preview' });
      if (this.disposed || ticket !== stand.ticket || !this.stands.includes(stand)) {
        figure.dispose();
        return;
      }
      const fresh = !stand.figure;
      const other = stand.species !== (params.species ?? hero.spec.builder);
      stand.figure?.group.removeFromParent();
      stand.figure?.dispose();
      stand.figure = figure;
      stand.height = figure.height;
      stand.scale = shownScale(figure.height);
      stand.reach = { top: figure.height, radius: figure.radius };
      figure.group.scale.multiplyScalar(stand.scale);
      stand.turn.add(figure.group);
      stand.key = key;
      stand.poseless = poseless;
      stand.species = params.species ?? hero.spec.builder;
      if (fresh || other) stand.grow = 0;
      figure.play('idle', { loop: true });
      if (isHumanoid(figure)) {
        if (!fresh) figure.settle();
        stand.measure = fresh ? [0.05, 1.2] : [0.05];
      }
      this.onReady?.();
      this.stage.invalidate();
    } catch (error) {
      console.error('This figure could not be made', error);
    } finally {
      stand.busy = false;
      const next = stand.waiting;
      stand.waiting = null;
      if (next && !this.disposed) void this.build(stand, next);
    }
  }

  private drop(stand: Stand) {
    stand.ticket++;
    stand.figure?.dispose();
    stand.figure = null;
    stand.place.removeFromParent();
  }

  private listen() {
    const { canvas } = this.stage;
    const point = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      this.pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    };
    const down = (event: PointerEvent) => {
      this.held = true;
      this.moved = 0;
      this.angleGoal = null;
      this.last.set(event.clientX, event.clientY);
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      point(event);
      if (!this.held) return;
      const dx = event.clientX - this.last.x;
      this.moved += Math.abs(dx) + Math.abs(event.clientY - this.last.y);
      this.last.set(event.clientX, event.clientY);
      if (this.stands.length > 1) return;
      this.angle += dx * 0.011;
      this.speed = dx * 0.011 * 60;
    };
    const up = (event: PointerEvent) => {
      if (this.held && this.moved < 6 && event.type === 'pointerup') {
        point(event);
        const id = this.under();
        if (id && this.stands.length > 1) this.onPick?.(id);
      }
      this.held = false;
    };
    const leave = () => this.pointer.set(9, 9);
    const wheel = (event: WheelEvent) => {
      if (this.stands.length > 1) return;
      event.preventDefault();
      this.zoomGoal = MathUtils.clamp(this.zoomGoal - event.deltaY * 0.0011, -0.45, 1);
    };
    const reset = () => {
      this.zoomGoal = 0;
      this.angleGoal = this.nearest(this.focus === 'back' ? Math.PI + 0.35 : 0.35);
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('dblclick', reset);
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'pan-y';
    this.cleanups.push(() => {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('dblclick', reset);
    });
  }

  /** Who is under the mouse. A simple column around each figure is easier to hit than the figure itself. */
  private under(): string | null {
    if (Math.abs(this.pointer.x) > 1) return null;
    this.ray.setFromCamera(this.pointer, this.stage.camera);
    let best: { id: string; off: number } | null = null;
    const near = new Vector3();
    const column = new Vector3();
    for (const stand of this.stands) {
      const height = stand.height * stand.scale;
      for (const y of [0.15, 0.4, 0.65, 0.9]) {
        column.copy(stand.place.position).setY(stand.place.position.y + height * y);
        this.ray.ray.closestPointToPoint(column, near);
        const off = near.distanceTo(column);
        if (off < 0.42 && (!best || off < best.off)) best = { id: stand.id, off };
      }
    }
    return best?.id ?? null;
  }

  private frame(delta: number, time: number) {
    const { camera, canvas } = this.stage;
    const many = this.stands.length > 1;

    // Turning
    if (!this.held) {
      if (this.angleGoal !== null) {
        this.angle += (this.angleGoal - this.angle) * ease(delta, 5);
        this.speed = 0;
        if (Math.abs(this.angleGoal - this.angle) < 0.002) this.angleGoal = null;
      } else {
        this.speed *= Math.exp(-delta * 3);
        this.angle += this.speed * delta;
      }
    }
    this.zoom += (this.zoomGoal - this.zoom) * ease(delta, 8);

    if (many) {
      const id = this.held ? this.hovered : this.under();
      if (id !== this.hovered) {
        this.hovered = id;
        canvas.style.cursor = id ? 'pointer' : 'default';
        this.onHover?.(id);
      }
    } else canvas.style.cursor = this.held ? 'grabbing' : 'grab';

    // Figures
    for (const stand of this.stands) {
      stand.grow = Math.min(1, stand.grow + delta * (lessMotion() ? 9 : 2.8));
      const pop = stand.figure ? 1 - (1 - stand.grow) ** 3 : 0;
      const chosen = many && stand.id === this.selected;
      const hover = many && stand.id === this.hovered;
      const goal = stand.at.clone();
      if (chosen) goal.z += 0.55;
      stand.place.position.lerp(goal, ease(delta, 6));
      stand.turn.scale.setScalar((0.86 + 0.14 * pop) * (hover && !chosen ? 1.03 : 1));
      stand.turn.position.y = 0.14 * (1 - pop);
      stand.turn.rotation.y = many ? -stand.at.x * 0.13 + Math.sin(time * 0.4 + stand.at.x) * 0.05 : this.angle;
      stand.figure?.update(delta, time);
      // The camera makes room for what is held up, once the arms have arrived there.
      if (stand.measure.length) {
        stand.measure = stand.measure.map((wait) => wait - delta);
        if (stand.measure[0]! <= 0 && stand.figure && isHumanoid(stand.figure)) {
          stand.measure.shift();
          const { top, radius } = stand.figure.reach();
          const own = stand.figure.group.scale.y / stand.scale;
          stand.reach = { top: top * own, radius: radius * own };
        }
      }
    }

    this.moveCamera(camera, delta, many);
    this.table.update(delta, time);
  }

  private moveCamera(camera: Stage['camera'], delta: number, many: boolean) {
    const { clientWidth: w, clientHeight: h } = this.stage.canvas;
    if (!w || !h) return;
    const { left, right, top, bottom } = this.inset;
    const freeW = Math.max(120, w - left - right);
    const freeH = Math.max(120, h - top - bottom);
    const half = Math.tan(MathUtils.degToRad(camera.fov) / 2);

    // What should fill the free part of the view.
    const aim = new Vector3();
    let tall: number;
    let wide: number;
    let lift: number;
    const main = this.stands[0];
    if (many || !main) {
      aim.set(0, 0.92, 0);
      tall = 2.55;
      wide = 5.9;
      lift = 0.55;
    } else {
      const height = main.height * main.scale;
      const figure = main.figure;
      if (this.focus === 'face' && figure && isHumanoid(figure)) {
        const head = figure.headPoint(aim);
        // The head sways a little while the figure breathes. The camera does not.
        aim.set(aim.x * 0.4, aim.y, aim.z * 0.4);
        tall = head * 2.5;
        wide = head * 2.3;
        lift = 0.02;
      } else if (this.focus === 'feet') {
        aim.set(0, height * 0.28, 0);
        tall = height * 0.8;
        wide = height * 0.75;
        lift = 0.35;
      } else {
        const top = MathUtils.clamp(main.reach.top * main.scale, height, height * 1.5);
        aim.set(0, top * 0.5, 0);
        tall = top * 1.16;
        wide = MathUtils.clamp(main.reach.radius * main.scale * 2.05, 1.05, 2);
        lift = 0.42;
      }
      if (this.zoom > 0) {
        const { x, y, z } = aim;
        aim.set(x, MathUtils.lerp(y, height * 0.82, this.zoom * (this.focus === 'body' ? 0.8 : 0)), z);
      }
      const factor = this.zoom >= 0 ? 1 - this.zoom * 0.62 : 1 - this.zoom;
      tall *= factor;
      wide *= factor;
    }
    const distance = Math.max(((tall / 2) * (h / freeH)) / half, ((wide / 2) * (h / freeW)) / half);

    const amount = this.started ? ease(delta, 4.2) : 1;
    this.aim.lerp(aim, amount);
    this.distance += (distance - this.distance) * amount;
    this.lift += (lift - this.lift) * amount;
    const wantX = (left - right) / 2;
    const wantY = (top - bottom) / 2;
    this.shift.x += (wantX - this.shift.x) * amount;
    this.shift.y += (wantY - this.shift.y) * amount;
    this.started = true;

    camera.position.set(this.aim.x, this.aim.y + this.lift * Math.min(1.6, this.distance / 5), this.aim.z + this.distance);
    camera.lookAt(this.aim);
    camera.setViewOffset(w, h, -this.shift.x, -this.shift.y, w, h);
  }

  dispose() {
    this.disposed = true;
    for (const stop of this.cleanups) stop();
    for (const stand of this.stands) this.drop(stand);
    this.stands = [];
    this.stage.camera.clearViewOffset();
    this.table.dispose();
  }
}
