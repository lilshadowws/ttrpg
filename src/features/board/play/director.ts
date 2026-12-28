/**
 * Runs the board at an open table. It shows the session on the 3D view and turns pointer and keys into
 * actions. No React in here: the cards and bars around the board read the same state by themselves.
 */

import { newId } from '@/core/ids';
import { allowed, dispatch, onSessionEvent, sendEvent, subscribeSession, together, type SessionEvent } from '@/core/session';
import type { Ruleset } from '@/rules/types';
import { toast } from '@/ui';
import type { BoardSignals } from '../encounter/actions';
import { planMove } from '../encounter/intents';
import { activeEntry, charactersOf, controls, turnsOf } from '../encounter/people';
import { nextNumber, tokenFromEntity } from '../encounter/place';
import { viewNow } from '../encounter/redact';
import type { BoardControls, Pointed, Pull } from '../engine/controls';
import type { Mark } from '../engine/ground';
import type { BoardView } from '../engine/view';
import { areaCells, squareFrom } from '../model/areas';
import { OPENINGS, propDefOr } from '../model/catalog';
import { nextDoorState } from '../model/edit';
import { followBoard } from '../editor/draft';
import { Drafter } from '../editor/drafter';
import { boardProfile } from '../model/games';
import { brushCells, cellIndex, clampTo, facingTo, footprint, hexAt, hexCentre, rectCells, rectFrom, round2, snap } from '../model/grid';
import { defaultMode, isHostile, movementLeft, moveOptionsFor, opportunities, pathFeet, reachOf, speedOf, type Reach, type ReachNode } from '../model/movement';
import { roomCells } from '../model/rooms';
import type { Board, BoardPatch, Id, MoveMode, Point, Scene, Stroke, Token } from '../model/types';
import { pickTarget, removeFigures, strikeArea, toggleRow, draftSize, insideOf } from './combat';
import { now, type Now } from './now';
import { pictureOf } from './pictures';
import { boardUi, pickTool, resetBoardUi, select, setBoardUi, shapeArea, toggle, useBoardUi } from './ui';
import { distanceWords, feetBetween, listWords } from './words';

const GAP = 70;
const LIT = '#7fd2ff';
const FARTHER = '#ffc861';
const TOO_FAR = '#ff6f5e';
const TIP = 'play:tip';

interface Lit {
  token: Token;
  scene: Scene;
  reach: Reach;
  /** Feet that cost nothing extra, and feet that take a dash or a roll. */
  free: number;
  most: number;
  mode: MoveMode;
}

/** The director of the board that is on the screen, for parts outside of it. */
let onStage: Director | null = null;
export const director = () => onStage;

/** Starts to run the board of a view. */
export function direct(...parts: ConstructorParameters<typeof Director>): Director {
  onStage = new Director(...parts);
  return onStage;
}

type Spot = Point & { facing: number; origin?: Point };

export class Director {
  readonly view: BoardView;
  readonly controls: BoardControls;
  readonly ruleset: Ruleset;
  /** Opens the sheet of a hero. */
  openCharacter: ((id: Id) => void) | null = null;
  /** The drawing tools, for changes in the middle of a game. */
  readonly drafter: Drafter;
  private built = false;
  private at: Now | null = null;
  private due = true;
  private hovered: Pointed | null = null;
  private over: Id | null = null;
  private lit: Lit | null = null;
  private litKey: unknown[] = [];
  private inside: readonly Id[] = [];
  private sent = 0;
  /** A figure that was just put down and is not on this device yet. */
  private awaited: Id | null = null;
  private lastTurn: Id | null | undefined = undefined;
  private watch: { key: unknown[]; watched: Uint8Array | null } = { key: [], watched: null };
  private extra: Mark[] = [];
  private ruler: { points: Point[]; live: Point | null } | null = null;
  private rulerOff: ReturnType<typeof setTimeout> | null = null;
  private readonly guests = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly stops: (() => void)[] = [];

  constructor(view: BoardView, controlsOf: BoardControls, ruleset: Ruleset) {
    this.view = view;
    this.controls = controlsOf;
    this.ruleset = ruleset;
    this.drafter = new Drafter(view, ruleset, () => (this.due = true));
    controlsOf.handlers = { hover: this.hover, press: this.press, click: this.click, menu: this.menu, key: this.key };
    this.stops.push(
      subscribeSession(() => (this.due = true)),
      useBoardUi.subscribe(() => (this.due = true)),
      onSessionEvent(this.signal),
      view.stage.onFrame(() => {
        if (!this.due) return;
        this.due = false;
        this.sync();
      }),
    );
    this.sync();
  }

  dispose() {
    for (const stop of this.stops) stop();
    this.drafter.dispose();
    for (const timer of this.guests.values()) clearTimeout(timer);
    if (this.rulerOff) clearTimeout(this.rulerOff);
    if (onStage === this) onStage = null;
  }

  /* --------------------------------------------------------------- picture */

  private sync() {
    const before = this.at;
    const at = (this.at = now());
    if (!at) return;
    const { scene, session, viewer } = at;
    const newcomer = before?.viewer.id !== viewer.id;
    if (before && (before.scene.id !== scene.id || newcomer)) {
      this.lastTurn = undefined;
      this.putAway();
      resetBoardUi({ sceneId: newcomer ? null : boardUi().sceneId });
      // Whoever takes over the device sees their own hero first.
      const hero = newcomer && viewer.role === 'player' ? Object.values(scene.tokens).find((token) => token.characterId && controls(session, viewer, token)) : undefined;
      if (hero) this.visit(hero.id);
    }
    const present = (id: Id) => scene.tokens[id] !== undefined;
    if (this.awaited && present(this.awaited)) {
      const id = this.awaited;
      this.awaited = null;
      queueMicrotask(() => this.visit(id));
    }
    const { selected, targets } = boardUi();
    if (!selected.every(present) || !targets.every(present)) setBoardUi({ selected: selected.filter(present), targets: targets.filter(present) });
    this.takeTurns(at);
    const ui = boardUi();
    this.inside = ui.tool === 'area' && ui.area.at ? this.insideAt(scene, ui.area.at) : ui.tool === 'area' ? this.inside : [];
    const marked = ui.resolve ? ui.resolve.rows.map((row) => row.id) : [...ui.targets, ...this.inside];
    const building = ui.tool === 'build' && at.isGm;
    if (building) followBoard(scene.board, this.build);
    else if (this.built) this.drafter.rest();
    this.built = building;
    const picture = pictureOf(session, building ? { ...scene, board: this.drafter.shown() ?? scene.board } : scene, viewer, {
      names: ui.cinema ? 'none' : ui.names,
      selected: ui.selected,
      targets: marked,
      hovered: this.over,
      conditions: this.ruleset.conditions,
      note: (token) => this.apart(token),
      watched: this.watched(at),
    });
    this.view.show(building ? { ...picture, drafting: true } : picture);
    this.view.figures.selected = new Set(ui.selected);
    this.view.figures.targets = new Set(marked);
    this.view.figures.hovered = this.over;
    this.lightUp();
    // A shape under the pointer is drawn by `hover` below. Taking it away first would start this all over again.
    if (ui.tool === 'area' && (ui.area.at || !this.hovered)) this.showArea(ui.area.at ?? null);
    else if (ui.tool !== 'area' && before && !building) this.view.setPreview([]);
    this.paintMarks();
    if (this.hovered && !this.controls.busy) this.hover(this.hovered);
  }

  /** The cells in view, worked out again only when something about them changed. */
  private watched({ scene, encounter, viewer, session }: Now): Uint8Array | null {
    const key = [scene, encounter.rules, viewer.id, charactersOf(session)];
    if (key.some((part, i) => part !== this.watch.key[i])) this.watch = { key, watched: viewOf({ scene, encounter, viewer, session } as Now) };
    return this.watch.watched;
  }

  /** Whoever is on gets chosen on the device that plays them, and the camera goes there. */
  private takeTurns(at: Now) {
    const entry = activeEntry(turnsOf(at.session));
    const id = entry?.tokenId ?? null;
    if (id === this.lastTurn) return;
    const first = this.lastTurn === undefined;
    this.lastTurn = id;
    const token = id ? at.scene.tokens[id] : undefined;
    if (!token) return;
    if (controls(at.session, at.viewer, token) && !boardUi().resolve) select([token.id]);
    if (first && Object.keys(at.scene.tokens).length > 1) return;
    if (boardUi().follow && !this.view.rig.shows(token.x, token.z)) this.view.rig.look(token.x, token.z);
  }

  /** How far a figure is from the chosen one, for its label. */
  private apart(token: Token): string | undefined {
    const at = this.at;
    const chosen = this.chosen();
    if (!at || !chosen || chosen.id === token.id || (this.over !== token.id && !boardUi().targets.includes(token.id))) return undefined;
    return distanceWords(feetBetween(at.scene, chosen, token, at.encounter.rules), this.ruleset);
  }

  /** The one chosen figure, if there is exactly one. */
  private chosen(): Token | undefined {
    const { selected } = boardUi();
    return selected.length === 1 ? this.at?.scene.tokens[selected[0]] : undefined;
  }

  private mine(token: Token | undefined): token is Token {
    return token !== undefined && this.at !== null && controls(this.at.session, this.at.viewer, token);
  }

  private mayMove(token: Token): boolean {
    return token.locked !== true && allowed({ type: 'encounter/move', payload: { id: token.id, to: { x: token.x, z: token.z } } }).ok;
  }

  /* -------------------------------------------------------------- movement */

  /** Works out where the chosen figure can go. */
  private lightUp() {
    const { at } = this;
    const token = this.chosen();
    const { tool, mode, resolve, aim } = boardUi();
    const key = [at?.scene, token, tool, mode, at?.encounter.rules, at && turnsOf(at.session).running, resolve === null, aim === null];
    if (key.every((part, i) => part === this.litKey[i])) return;
    this.litKey = key;
    this.lit = null;
    if (!at || tool !== 'move' || resolve || aim || !this.mine(token) || token.status !== 'up' || !this.mayMove(token)) return;
    this.lit = litFor(at, token, mode ?? defaultMode(token));
  }

  private readonly build = (patch: BoardPatch) => {
    if (this.at) void dispatch({ type: 'encounter/editBoard', payload: { sceneId: this.at.scene.id, patch } });
  };

  private paintMarks() {
    const { at, lit } = this;
    if (!at) return;
    if (this.built) return this.view.setMarks(this.drafter.marks());
    const { board } = at.scene;
    const marks: Mark[] = [];
    const hex = board.grid.kind === 'hex';
    const fine = hex ? 4 : lit && lit.token.size < 1 ? 2 : 1;
    if (lit) {
      const near: number[] = [];
      const far: number[] = [];
      const columns = board.width * fine;
      const done = new Set<number>();
      for (const node of [...lit.reach.nodes.values()].sort((a, b) => a.cost - b.cost)) {
        if (node.pass || node.cost > lit.most) continue;
        const list = node.cost <= lit.free ? near : far;
        for (const cell of cellsOf(board, node, lit.token.size, fine, columns)) {
          if (done.has(cell)) continue;
          done.add(cell);
          list.push(cell);
        }
      }
      marks.push({ color: LIT, alpha: 0.3, cells: near }, { color: FARTHER, alpha: 0.22, cells: far });
    }
    // Brushes paint whole cells, whatever the grid is.
    for (const mark of this.extra) marks.push(fine === 1 ? mark : { ...mark, cells: finer(mark.cells, board.width, fine) });
    this.view.setMarks(marks, fine);
  }

  private nodeAt(p: Point): ReachNode | undefined {
    const { lit } = this;
    if (!lit) return undefined;
    const node = lit.reach.at(clampTo(lit.scene.board, lit.token.size, p));
    return node && node.cost <= lit.most && node.cost > 0 ? node : undefined;
  }

  /** Draws the way there and says how long it is. */
  private showWay(token: Token, path: readonly Point[], feet: number, free: number, most: number, reason?: string) {
    const at = this.at!;
    const { board } = at.scene;
    const split = free < feet ? lengthUpTo(path, board, free, feet) : undefined;
    const bad = feet > most + 0.01;
    this.view.line('way', { points: path, color: LIT, beyond: bad ? TOO_FAR : FARTHER, ...(split === undefined ? {} : { split }), width: 0.13, flow: true, arrow: true, round: true, through: true });
    const end = path[path.length - 1];
    const notes: string[] = [];
    if (reason) notes.push(reason);
    else if (bad) notes.push(`${Math.round(feet - most)} ft too far`);
    else if (feet > free + 0.01) notes.push(boardProfile(at.session.gameId).movement === 'bands' ? 'farther than one move' : 'with a dash');
    if (at.encounter.rules.opportunityAttacks && boardProfile(at.session.gameId).opportunityAttacks && turnsOf(at.session).running && !token.turn.disengaged) {
      const strikers = opportunities(at.scene, token, path, at.encounter.rules);
      if (strikers.length) notes.push(`${listWords(strikers.slice(0, 2).map((one) => one.name))} can strike`);
    }
    this.tip(end, distanceWords(feet, this.ruleset), notes.join(', '));
  }

  /** A short text on the board, beside what the pointer does. */
  private tip(p: Point | null, name = '', note = '') {
    this.view.labels.set(TIP, p ? { name, strong: true, ...(note ? { note } : {}) } : null);
    if (p) this.view.labels.place(TIP, p.x, (this.view.field?.surface(p) ?? 0) + 0.55, p.z, true);
  }

  private clearWay() {
    this.view.line('way', null);
    this.tip(null);
  }

  /** Drops everything that is only drawn while the pointer works. */
  private putAway() {
    this.clearWay();
    this.extra = [];
    this.inside = [];
    this.view.setPreview([]);
    this.measure(null);
  }

  /** Walks a figure to a place, as the rules of the table allow. */
  async walk(token: Token, to: Point): Promise<boolean> {
    const { mode } = boardUi();
    const answer = await dispatch({ type: 'encounter/move', payload: { id: token.id, to: { x: round2(to.x), z: round2(to.z) }, ...(mode ? { mode } : {}) } });
    if (!answer.ok) {
      this.view.figures.hold(token.id, null);
      toast({ text: answer.reason, tone: 'bad' });
    }
    this.controls.refresh();
    return answer.ok;
  }

  /* --------------------------------------------------------------- pointer */

  private readonly hover = (pointed: Pointed | null) => {
    this.hovered = pointed;
    if (this.built) return this.drafter.handlers.hover?.(pointed);
    const { at } = this;
    const over = pointed?.hit.token ?? null;
    if (over !== this.over) {
      this.over = over;
      this.view.figures.hovered = over;
      this.due = true;
    }
    if (!pointed || !at) {
      this.clearWay();
      if (boardUi().tool === 'area' && !boardUi().area.at) this.showArea(null);
      return;
    }
    const { hit } = pointed;
    const ui = boardUi();
    let cursor = '';
    if (ui.tool === 'move') {
      const token = over ? at.scene.tokens[over] : undefined;
      if (ui.aim) cursor = 'crosshair';
      else if (token) cursor = this.mine(token) && this.mayMove(token) && !ui.resolve ? 'grab' : 'pointer';
      else if (hit.pin || this.usable(pointed)) cursor = 'pointer';
      const node = !token && !hit.pin && !this.usable(pointed) && hit.ground ? this.nodeAt(hit) : undefined;
      if (node && this.lit) {
        cursor = 'pointer';
        const { lit } = this;
        this.showWay(lit.token, lit.reach.path(node), node.cost, lit.free, lit.most);
      } else this.clearWay();
    } else {
      cursor = ui.tool === 'erase' ? 'cell' : ui.tool === 'point' ? 'pointer' : 'crosshair';
      if (ui.tool === 'area') {
        if (!ui.area.at) this.showArea(this.aimAt(pointed));
      } else if (ui.tool === 'measure') {
        if (this.ruler) this.measure({ points: this.ruler.points, live: this.rulerEnd(pointed) });
      } else if (ui.tool === 'fog') this.brush(new Set(this.fogCells(pointed, null)));
      else if (ui.tool === 'place') this.ghost(pointed);
    }
    this.controls.cursor = cursor;
  };

  private readonly press = (pointed: Pointed): Pull | null => {
    const { at } = this;
    if (!at) return null;
    const { hit } = pointed;
    const { tool, resolve, aim } = boardUi();
    if (this.built) return this.drafter.handlers.press?.(pointed) ?? null;
    if (pointed.alt) return null;
    switch (tool) {
      case 'move': {
        const token = hit.token ? at.scene.tokens[hit.token] : undefined;
        if (token && !resolve && !aim && this.mine(token) && this.mayMove(token)) return this.carry(token, pointed);
        if (pointed.shift && !token) return this.box(pointed);
        return null;
      }
      case 'measure':
        return this.stretch(pointed);
      case 'area':
        return this.lay(pointed);
      case 'draw':
        return this.pen(pointed);
      case 'erase':
        return this.wipe();
      case 'fog':
        return this.uncover(pointed);
      default:
        return null;
    }
  };

  private readonly click = (pointed: Pointed, count: number) => {
    const { at } = this;
    if (!at) return;
    const { hit } = pointed;
    const ui = boardUi();
    if (ui.menu) return setBoardUi({ menu: null });
    if (this.built) return this.drafter.handlers.click?.(pointed, count);
    if (pointed.alt || ui.tool === 'point') return this.ping(hit, pointed.shift && at.isGm);
    if (ui.tool === 'place') return void this.putDown(pointed);
    if (ui.tool !== 'move') return;
    const token = hit.token ? at.scene.tokens[hit.token] : undefined;
    if (ui.aim) {
      if (token) void pickTarget(this.ruleset, token.id);
      else setBoardUi({ aim: null });
      return;
    }
    if (token) return this.clickToken(token, pointed, count);
    if (hit.pin) return setBoardUi({ pin: ui.pin === hit.pin ? null : hit.pin });
    if (ui.pin) setBoardUi({ pin: null });
    if (this.usable(pointed)) return void this.use(pointed);
    const node = hit.ground ? this.nodeAt(hit) : undefined;
    if (node && this.lit && !ui.resolve) {
      const { token: walker } = this.lit;
      this.clearWay();
      return void this.walk(walker, node);
    }
    if (!pointed.shift && !ui.resolve) {
      select([]);
      setBoardUi({ targets: [] });
    }
  };

  private clickToken(token: Token, pointed: Pointed, count: number) {
    const ui = boardUi();
    if (ui.resolve) return toggleRow(token.id);
    if (count === 2) return this.open(token);
    if (count > 2) return;
    if (pointed.shift) return select(toggle(ui.selected, token.id));
    if (pointed.ctrl) return setBoardUi({ targets: toggle(ui.targets, token.id) });
    const chosen = this.chosen();
    if (this.mine(chosen) && chosen.id !== token.id && isHostile(chosen, token)) {
      const only = ui.targets.length === 1 && ui.targets[0] === token.id;
      return setBoardUi({ targets: only ? [] : [token.id] });
    }
    select([token.id]);
    setBoardUi({ targets: [] });
  }

  /** The sheet of a hero, or the page of a creature. */
  open(token: Token) {
    if (token.characterId) this.openCharacter?.(token.characterId);
    else if (this.at?.isGm) {
      select([token.id]);
      setBoardUi({ page: token.id });
    } else select([token.id]);
  }

  private readonly menu = (pointed: Pointed) => {
    const { at } = this;
    if (!at || at.viewer.role === 'spectator') return;
    if (this.built) return this.drafter.handlers.menu?.(pointed);
    const { hit } = pointed;
    this.clearWay();
    if (hit.token && !boardUi().selected.includes(hit.token) && this.mine(at.scene.tokens[hit.token])) select([hit.token]);
    const { token, prop, pin, wall } = hit;
    setBoardUi({
      menu: { x: hit.clientX, y: hit.clientY, at: { x: hit.x, z: hit.z }, ...(token ? { token } : {}), ...(prop ? { prop } : {}), ...(pin ? { pin } : {}), ...(wall ? { wall } : {}) },
    });
  };

  /* ------------------------------------------------------------ keyboard */

  private readonly key = (event: KeyboardEvent): boolean => {
    const { at } = this;
    if (!at) return false;
    const ui = boardUi();
    if (this.built && !ui.menu && this.drafter.handlers.key?.(event)) return true;
    if (event.key === 'Escape') {
      if (this.ruler) this.measure(null);
      else if (ui.menu) setBoardUi({ menu: null });
      else if (ui.aim) setBoardUi({ aim: null });
      else if (ui.area.at) shapeArea({ at: undefined });
      else if (ui.tool !== 'move') pickTool('move');
      else if (ui.resolve) setBoardUi({ resolve: null });
      else if (ui.pin || ui.page) setBoardUi({ pin: null, page: null });
      else if (ui.targets.length) setBoardUi({ targets: [] });
      else if (ui.selected.length) select([]);
      else if (ui.cinema) setBoardUi({ cinema: false });
      else return false;
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const step = STEPS[event.key];
    const chosen = this.chosen();
    if (step && this.mine(chosen) && this.mayMove(chosen) && ui.tool === 'move') {
      this.stepTo(chosen, step);
      return true;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && at.isGm && ui.selected.length) {
      void removeFigures(ui.selected);
      return true;
    }
    return false;
  };

  /** One step with the arrow keys, in the direction that looks that way on the screen. */
  private stepTo(token: Token, [dx, dz]: readonly [number, number]) {
    const quarter = Math.round(this.view.rig.goal.yaw / (Math.PI / 2)) * (Math.PI / 2);
    const [s, c] = [Math.sin(quarter), Math.cos(quarter)];
    const board = this.at!.scene.board;
    const wanted = { x: token.x + dx * c + dz * s, z: token.z - dx * s + dz * c };
    const to = clampTo(board, token.size, snap(board.grid.kind, token.size, wanted));
    if (to.x !== token.x || to.z !== token.z) void this.walk(token, to);
  }

  /* ------------------------------------------------------- carrying figures */

  private carry(token: Token, _start: Pointed): Pull {
    const at = this.at!;
    const { selected } = boardUi();
    const group = selected.includes(token.id) ? selected.map((id) => at.scene.tokens[id]).filter((one): one is Token => this.mine(one) && this.mayMove(one)) : [token];
    const { board } = at.scene;
    const limited = !at.isGm;
    let last: Point | null = null;
    const place = (now: Pointed): Point => {
      const p = clampTo(board, token.size, now.hit.ground ?? now.hit);
      return now.ctrl ? { x: round2(p.x), z: round2(p.z) } : clampTo(board, token.size, snap(board.grid.kind, token.size, p));
    };
    const spots = (to: Point) =>
      group.map((one) => {
        const p = { x: one.x + to.x - token.x, z: one.z + to.z - token.z };
        return { one, to: one === token ? to : clampTo(board, one.size, snap(board.grid.kind, one.size, p)) };
      });
    const release = () => {
      for (const one of group) this.tell('encounter/drag', { sceneId: at.scene.id, id: one.id, to: null }, one);
      this.clearWay();
    };
    if (!selected.includes(token.id)) select([token.id]);
    const profile = boardProfile(at.session.gameId);
    const running = turnsOf(at.session).running;
    const mode = boardUi().mode ?? defaultMode(token);
    const free = profile.movement === 'bands' ? (profile.freeMove?.feet ?? Infinity) : running ? movementLeft(token, mode) : Infinity;
    const most = profile.movement === 'speed' && running && at.encounter.rules.limitMoves && limited ? free : Infinity;
    return {
      move: (pointed) => {
        const to = place(pointed);
        const moved = !last || last.x !== to.x || last.z !== to.z;
        const lifted = clampTo(board, token.size, pointed.hit.ground ?? pointed.hit);
        for (const { one } of spots(to)) this.view.figures.hold(one.id, { x: one.x + lifted.x - token.x, z: one.z + lifted.z - token.z });
        if (!moved) return;
        last = to;
        for (const spot of spots(to)) this.tell('encounter/drag', { sceneId: at.scene.id, id: spot.one.id, to: { x: round2(spot.to.x), z: round2(spot.to.z) } }, spot.one, true);
        if (group.length > 1) {
          this.tip(to, `${group.length} figures`, distanceWords(pathFeet(board, [token, to], at.encounter.rules.diagonals), this.ruleset));
          return;
        }
        if (to.x === token.x && to.z === token.z) return this.clearWay();
        const route = planMove(at.session, at.scene, token, to, mode, false);
        if ('ok' in route) {
          this.view.line('way', { points: [token, to], color: TOO_FAR, width: 0.09, alpha: 0.7, through: true });
          this.tip(to, distanceWords(pathFeet(board, [token, to], at.encounter.rules.diagonals), this.ruleset), at.isGm ? 'no way through, put down anyway' : 'something is in the way');
        } else this.showWay(token, route.path, route.feet, free, most);
      },
      end: (pointed) => {
        const to = place(pointed);
        release();
        if (to.x === token.x && to.z === token.z) {
          for (const one of group) this.view.figures.hold(one.id, null);
          return;
        }
        if (group.length > 1) void this.moveGroup(spots(to));
        else void this.walk(token, to);
      },
      cancel: () => {
        release();
        for (const one of group) this.view.figures.hold(one.id, null);
      },
    };
  }

  private async moveGroup(spots: { one: Token; to: Point }[]) {
    if (this.at?.isGm) {
      const answer = await dispatch({ type: 'encounter/place', payload: { places: spots.map(({ one, to }) => ({ id: one.id, x: round2(to.x), z: round2(to.z) })) } });
      if (!answer.ok) toast({ text: answer.reason, tone: 'bad' });
      return;
    }
    await together(async () => {
      for (const { one, to } of spots) await this.walk(one, to);
    });
  }

  /** Draws a frame around figures to choose them together. */
  private box(start: Pointed): Pull {
    const frame = document.createElement('div');
    frame.className = 'pointer-events-none absolute z-10 rounded-control border-2 border-accent bg-accent/15';
    const { canvas } = this.view.stage;
    canvas.after(frame);
    const rect = canvas.getBoundingClientRect();
    let corners = [0, 0, 0, 0];
    const already = boardUi().selected;
    return {
      move: ({ hit }) => {
        const [x0, x1] = [start.hit.clientX - rect.left, hit.clientX - rect.left].sort((a, b) => a - b);
        const [y0, y1] = [start.hit.clientY - rect.top, hit.clientY - rect.top].sort((a, b) => a - b);
        corners = [x0, y0, x1, y1];
        Object.assign(frame.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
      },
      end: () => {
        frame.remove();
        const [x0, y0, x1, y1] = corners;
        const found = Object.values(this.at?.scene.tokens ?? {}).filter((token) => {
          const p = this.view.project(token.x, token.z, 0.4);
          return p && p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && token.status !== 'dead';
        });
        select([...new Set([...already, ...found.map((token) => token.id)])]);
      },
      cancel: () => frame.remove(),
    };
  }

  /* ----------------------------------------------------- doors and things */

  private usable({ hit }: Pointed): boolean {
    const board = this.at?.scene.board;
    if (!board) return false;
    if (hit.wall) {
      const wall = board.walls[hit.wall];
      return Boolean(wall?.opening && OPENINGS[wall.opening].moves);
    }
    const prop = hit.prop ? board.props[hit.prop] : undefined;
    if (!prop) return false;
    const def = propDefOr(prop.kind);
    return (def.states?.length ?? 0) > 1 && (this.at!.isGm || def.group !== 'traps') && !(prop.locked && !this.at!.isGm);
  }

  /** Opens a door, lights a torch, springs a trap. */
  private async use({ hit }: Pointed) {
    const { scene } = this.at!;
    let answer;
    if (hit.wall) answer = await dispatch({ type: 'encounter/door', payload: { sceneId: scene.id, edge: hit.wall, state: nextDoorState(scene.board.walls[hit.wall]) ?? 'open' } });
    else if (hit.prop) {
      const prop = scene.board.props[hit.prop];
      const states = propDefOr(prop.kind).states ?? [];
      const next = states[(states.indexOf(prop.state ?? states[0]) + 1) % states.length];
      answer = await dispatch({ type: 'encounter/prop', payload: { sceneId: scene.id, id: prop.id, state: next } });
    }
    if (answer && !answer.ok) toast({ text: answer.reason, tone: 'bad' });
  }

  /* ---------------------------------------------------------- live signals */

  /** Sends a short-lived message to the others, not too often. */
  private tell<T extends keyof BoardSignals>(type: T, payload: BoardSignals[T], about?: Token, often = false) {
    const time = performance.now();
    if (often && time - this.sent < GAP) return;
    if (often) this.sent = time;
    sendEvent({ type, payload, ...(about?.visibility && about.visibility !== 'all' ? { to: about.visibility } : {}) });
  }

  private color(): string {
    const at = this.at;
    return (at && at.session.participants[at.viewer.id]?.color) || '#ffd166';
  }

  ping(p: Point, everyone = false) {
    const at = this.at;
    if (!at) return;
    const [x, z] = [round2(p.x), round2(p.z)];
    this.view.ping(x, z, this.color());
    this.tell('encounter/ping', { sceneId: at.scene.id, x, z, color: this.color() });
    if (everyone) this.tell('encounter/look', { sceneId: at.scene.id, x, z });
  }

  private readonly signal = (event: SessionEvent) => {
    const { at } = this;
    if (!at || event.from === at.viewer.id) return;
    const { type, payload } = event as SessionEvent<string, BoardSignals[keyof BoardSignals]>;
    if (!payload || payload.sceneId !== at.scene.id) return;
    if (type === 'encounter/ping') {
      const { x, z, color } = payload as BoardSignals['encounter/ping'];
      this.view.ping(x, z, color);
    } else if (type === 'encounter/look') {
      const { x, z, zoom } = payload as BoardSignals['encounter/look'];
      this.view.rig.look(x, z, zoom);
    } else if (type === 'encounter/drag') {
      const { id, to } = payload as BoardSignals['encounter/drag'];
      if (!at.scene.tokens[id]) return;
      this.view.figures.hold(id, to);
      this.later(`drag:${id}`, () => this.view.figures.hold(id, null), to !== null);
    } else if (type === 'encounter/ruler') {
      const { points, color } = payload as BoardSignals['encounter/ruler'];
      const key = `ruler:${event.from}`;
      this.drawRuler(key, points, color);
      this.later(key, () => this.drawRuler(key, [], color), points.length > 0);
    }
  };

  /** Puts away what somebody left lying when their device went silent. */
  private later(key: string, run: () => void, on: boolean) {
    clearTimeout(this.guests.get(key));
    this.guests.delete(key);
    if (on) this.guests.set(key, setTimeout(run, 6000));
  }

  /* ---------------------------------------------------------------- ruler */

  private rulerEnd(pointed: Pointed): Point {
    const at = this.at!;
    const token = pointed.hit.token ? at.scene.tokens[pointed.hit.token] : undefined;
    if (token) return { x: token.x, z: token.z };
    const { board } = at.scene;
    const p = clampTo(board, 0, pointed.hit);
    return pointed.ctrl || board.grid.kind === 'none' ? { x: round2(p.x), z: round2(p.z) } : snap(board.grid.kind, 1, p);
  }

  private stretch(pointed: Pointed): Pull {
    const start = this.rulerEnd(pointed);
    const points = this.ruler ? [...this.ruler.points, start] : [start];
    return {
      instant: true,
      move: (at) => this.measure({ points, live: this.rulerEnd(at) }),
      end: (at) => {
        const end = this.rulerEnd(at);
        if (Math.hypot(end.x - start.x, end.z - start.z) < 0.1) {
          // A click sets a corner, and the ruler follows the pointer until the next one.
          this.measure({ points, live: end });
          return;
        }
        this.measure({ points: [...points, end], live: null });
        this.rulerOff = setTimeout(() => this.measure(null), 5000);
      },
      cancel: () => this.measure(null),
    };
  }

  private measure(ruler: { points: Point[]; live: Point | null } | null) {
    if (this.rulerOff) clearTimeout(this.rulerOff);
    this.rulerOff = null;
    if (!ruler && !this.ruler) return;
    this.ruler = ruler?.live === null ? null : ruler;
    const points = ruler ? [...ruler.points, ...(ruler.live ? [ruler.live] : [])] : [];
    this.drawRuler('ruler', points, this.color());
    if (this.at) this.tell('encounter/ruler', { sceneId: this.at.scene.id, points: points.slice(-12), color: this.color() }, undefined, ruler !== null && ruler.live !== null);
  }

  private drawRuler(key: string, points: readonly Point[], color: string) {
    const at = this.at;
    if (!at || points.length < 2) {
      this.view.line(key, null);
      this.view.labels.set(key, null);
      return;
    }
    this.view.line(key, { points, color, width: 0.1, arrow: true, through: true });
    const end = points[points.length - 1];
    const { labels, field } = this.view;
    labels.set(key, { name: distanceWords(pathFeet(at.scene.board, points, at.encounter.rules.diagonals), this.ruleset), strong: true });
    labels.place(key, end.x, (field?.surface(end) ?? 0) + 0.6, end.z, true);
  }

  /* ---------------------------------------------------------------- areas */

  private aimAt(pointed: Pointed): Spot | null {
    const at = this.at!;
    const { area } = boardUi();
    const p = pointed.hit;
    const from = area.from ? at.scene.tokens[area.from] : undefined;
    if (area.anchored && from) {
      const facing = facingTo(from, p);
      if (area.shape === 'circle') return { x: from.x, z: from.z, facing: 0 };
      if (area.shape === 'square') return { ...squareFrom(from, area.size, p), facing: 0, origin: { x: from.x, z: from.z } };
      const edge = from.size / 2;
      return { x: from.x + Math.sin(facing) * edge, z: from.z + Math.cos(facing) * edge, facing };
    }
    const free = pointed.ctrl || at.scene.board.grid.kind !== 'square';
    // Blasts start on corners and middles, so that they cover whole cells.
    return { x: free ? round2(p.x) : Math.round(p.x * 2) / 2, z: free ? round2(p.z) : Math.round(p.z * 2) / 2, facing: 0 };
  }

  private insideAt(scene: Scene, spot: Spot): Id[] {
    return insideOf(scene, spot);
  }

  private showArea(spot: Spot | null) {
    const { at } = this;
    if (!at) return;
    const { area } = boardUi();
    if (!spot) {
      this.view.setPreview([]);
      this.brush(new Set());
      if (this.inside.length) this.due = true;
      this.inside = [];
      return this.tip(null);
    }
    const size = draftSize(at.scene);
    const shape = { shape: area.shape, size, width: area.width, ...spot };
    this.view.setPreview([{ ...shape, color: area.color, look: area.look }]);
    this.extra = [{ color: area.color, alpha: 0.24, cells: areaCells(at.scene.board, shape) }];
    this.paintMarks();
    const inside = this.insideAt(at.scene, spot);
    if (inside.join() !== this.inside.join()) {
      this.inside = inside;
      this.due = true;
    }
    const chosen = area.from ? at.scene.tokens[area.from] : this.chosen();
    const far = chosen && !area.anchored ? `${distanceWords(pathFeet(at.scene.board, [chosen, spot], 'true'), this.ruleset)} away` : '';
    if (area.at) this.tip(null);
    else this.tip(spot, area.name, [inside.length === 1 ? 'one inside' : inside.length ? `${inside.length} inside` : 'nobody inside', far].filter(Boolean).join(', '));
  }

  private lay(pointed: Pointed): Pull | null {
    const { area } = boardUi();
    const start = area.at && !area.deedId ? null : this.aimAt(pointed);
    if (area.at) shapeArea({ at: undefined });
    const from = start ?? this.aimAt(pointed);
    if (!from) return null;
    const turns = !area.anchored && area.shape !== 'circle';
    const spot = (at: Pointed) => {
      if (area.anchored) return this.aimAt(at) ?? from;
      if (!turns) return this.aimAt(at) ?? from;
      const far = Math.hypot(at.hit.x - from.x, at.hit.z - from.z);
      return { ...from, facing: far > 0.3 ? facingTo(from, at.hit) : from.facing };
    };
    return {
      instant: true,
      move: (at) => this.showArea(spot(at)),
      end: (at) => {
        shapeArea({ at: spot(at) });
        this.tip(null);
        if (boardUi().area.deedId) void strikeArea(this.ruleset);
      },
      cancel: () => this.showArea(null),
    };
  }

  /* ------------------------------------------------------------------ pen */

  private pen(_pointed: Pointed): Pull {
    const at = this.at!;
    const { pen } = boardUi();
    const points: Point[] = [];
    const { board } = at.scene;
    return {
      instant: true,
      move: ({ hit }) => {
        const p = clampTo(board, 0, hit);
        const last = points[points.length - 1];
        if (last && Math.hypot(p.x - last.x, p.z - last.z) < 0.09) return;
        points.push({ x: round2(p.x), z: round2(p.z) });
        if (points.length > 1) this.view.line('pen', { points, color: pen.color, width: pen.width, ink: true });
      },
      end: () => {
        if (points.length < 2) points.push({ x: points[0].x + 0.05, z: points[0].z });
        const stroke: Stroke = {
          id: newId(),
          color: pen.color,
          width: pen.width,
          points: thinned(points).flatMap((p) => [p.x, p.z]),
          by: at.viewer.id,
          ...(pen.secret && at.isGm ? { hidden: true } : {}),
        };
        void dispatch({ type: 'encounter/draw', payload: { sceneId: at.scene.id, stroke } }).then((answer) => {
          this.view.line('pen', null);
          if (!answer.ok) toast({ text: answer.reason, tone: 'bad' });
        });
      },
      cancel: () => this.view.line('pen', null),
    };
  }

  private wipe(): Pull {
    const gone = new Set<Id>();
    return {
      instant: true,
      move: ({ hit }) => {
        const at = this.at!;
        const ids = Object.values(at.scene.board.strokes)
          .filter((stroke) => !gone.has(stroke.id) && (at.isGm || stroke.by === at.viewer.id) && nearStroke(stroke, hit, 0.3))
          .map((stroke) => stroke.id);
        if (!ids.length) return;
        for (const id of ids) gone.add(id);
        void dispatch({ type: 'encounter/erase', payload: { sceneId: at.scene.id, ids } });
      },
      end: () => {},
      cancel: () => {},
    };
  }

  /* ------------------------------------------------------------------ fog */

  private fogCells(pointed: Pointed, start: Point | null): number[] {
    const { board } = this.at!.scene;
    const { fog } = boardUi();
    const cell = { x: Math.floor(pointed.hit.x), z: Math.floor(pointed.hit.z) };
    if (fog.shape === 'room') return roomCells(board, pointed.hit);
    const cells = fog.shape === 'rect' && start ? rectCells(board, rectFrom({ x: Math.floor(start.x), z: Math.floor(start.z) }, cell)) : brushCells(board, cell, fog.shape === 'rect' ? 0 : fog.radius);
    return cells.map((c) => cellIndex(board, c.x, c.z));
  }

  private brush(cells: ReadonlySet<number>) {
    const { reveal } = boardUi().fog;
    this.extra = cells.size ? [{ color: reveal ? '#fff0b8' : '#5b4a9c', alpha: 0.45, cells }] : [];
    this.paintMarks();
  }

  private uncover(start: Pointed): Pull {
    const cells = new Set<number>();
    const { shape, reveal } = boardUi().fog;
    return {
      instant: true,
      move: (at) => {
        if (shape !== 'brush') cells.clear();
        for (const cell of this.fogCells(at, start.hit)) cells.add(cell);
        this.brush(cells);
      },
      end: () => {
        const { scene } = this.at!;
        void (async () => {
          if (!scene.fog.enabled) await dispatch({ type: 'encounter/fog', payload: { sceneId: scene.id, patch: { enabled: true, mode: 'manual' } } });
          await dispatch({ type: 'encounter/reveal', payload: { sceneId: scene.id, cells: [...cells], on: reveal } });
          this.brush(new Set());
        })();
      },
      cancel: () => this.brush(new Set()),
    };
  }

  /* ------------------------------------------------------- new creatures */

  private footOf(pointed: Pointed): { token: Token; board: Board } | null {
    const at = this.at!;
    const { placing } = boardUi();
    const entity = placing && this.ruleset.entities.find((one) => one.id === placing.entityId);
    if (!placing || !entity) return null;
    const { board } = at.scene;
    const token = tokenFromEntity(entity, pointed.hit, { side: placing.side, hidden: placing.hidden });
    Object.assign(token, clampTo(board, token.size, snap(board.grid.kind, token.size, clampTo(board, token.size, pointed.hit))));
    return { token, board };
  }

  private ghost(pointed: Pointed) {
    const found = this.footOf(pointed);
    if (!found) return;
    const { token, board } = found;
    this.extra = [{ color: token.side === 'foe' ? '#ff7a66' : '#7dffa6', alpha: 0.5, cells: footprint(board, token, token.size).map((c) => cellIndex(board, c.x, c.z)) }];
    this.paintMarks();
    this.tip(token, token.name, 'click to put it down');
  }

  private async putDown(pointed: Pointed) {
    const found = this.footOf(pointed);
    const at = this.at!;
    if (!found) return pickTool('move');
    const { token } = found;
    const number = nextNumber(Object.values(at.scene.tokens), token.entityId ?? '');
    if (number > 1) token.name = `${token.name} ${number}`;
    // It looks at the closest hero.
    const heroes = Object.values(at.scene.tokens).filter((one) => isHostile(one, token));
    const near = heroes.sort((a, b) => Math.hypot(a.x - token.x, a.z - token.z) - Math.hypot(b.x - token.x, b.z - token.z))[0];
    if (near) token.facing = facingTo(token, near);
    const answer = await dispatch({ type: 'encounter/addTokens', payload: { sceneId: at.scene.id, tokens: [token] } });
    if (!answer.ok) toast({ text: answer.reason, tone: 'bad' });
    if (!pointed.shift && !boardUi().placing) pickTool('move');
  }

  /* --------------------------------------------------------------- camera */

  /** Turns the camera to a figure and chooses it. */
  visit(id: Id, choose = true) {
    const token = this.at?.scene.tokens[id];
    if (!token) {
      // On its way to this board: the camera goes there when it arrives.
      this.awaited = id;
      return;
    }
    this.view.rig.look(token.x, token.z, Math.min(this.view.rig.goal.distance, 14));
    if (choose) select([id]);
  }
}

const STEPS: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/* ------------------------------------------------------------------ helpers */

function viewOf({ scene, encounter, viewer, session }: Now): Uint8Array | null {
  if (!scene.fog.enabled) return null;
  // The game master sees where the party can look at this moment.
  return viewNow(scene, encounter.rules, viewer.role === 'gm' ? { id: '', role: 'spectator' } : viewer, session);
}

function litFor(at: Now, token: Token, mode: MoveMode): Lit {
  const { scene, encounter, session } = at;
  const profile = boardProfile(session.gameId);
  const options = moveOptionsFor(scene, token, encounter.rules, mode);
  const running = turnsOf(session).running;
  let free: number;
  let most: number;
  if (profile.movement === 'bands') {
    free = profile.freeMove?.feet ?? 30;
    most = profile.marks.includes('action') ? free * 2 : free;
  } else {
    const speed = speedOf(token, mode);
    free = running ? options.budget : speed;
    most = profile.maneuvers && (!running || !token.turn.action) ? free + speed : free;
    // Players can't go farther than the table allows.
    if (running && encounter.rules.limitMoves && !at.isGm) most = free;
  }
  return { token, scene, reach: reachOf(scene, token, { ...options, budget: most }), free, most, mode };
}

function cellsOf(board: Board, node: ReachNode, size: number, fine: number, columns: number): number[] {
  if (board.grid.kind === 'hex') {
    const c = hexCentre(hexAt(node));
    const own = hexAt(c);
    const out: number[] = [];
    for (let z = Math.floor((c.z - 0.6) * fine); z <= Math.ceil((c.z + 0.6) * fine); z++)
      for (let x = Math.floor((c.x - 0.5) * fine); x <= Math.ceil((c.x + 0.5) * fine); x++) {
        if (x < 0 || z < 0 || x >= columns || z >= board.depth * fine) continue;
        const hex = hexAt({ x: (x + 0.5) / fine, z: (z + 0.5) / fine });
        if (hex.col === own.col && hex.row === own.row) out.push(z * columns + x);
      }
    return out;
  }
  if (fine === 2) return [Math.floor(node.z * 2) * columns + Math.floor(node.x * 2)];
  return footprint(board, node, size).map((c) => c.z * board.width + c.x);
}

function* finer(cells: Iterable<number>, width: number, fine: number): Generator<number> {
  for (const cell of cells) {
    const x = (cell % width) * fine;
    const z = Math.floor(cell / width) * fine;
    for (let dz = 0; dz < fine; dz++) for (let dx = 0; dx < fine; dx++) yield (z + dz) * width * fine + x + dx;
  }
}

/** Length of the path on the board after so many of its feet. */
function lengthUpTo(path: readonly Point[], _board: Board, free: number, feet: number): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) total += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
  return feet > 0 ? (total * free) / feet : 0;
}

/** Leaves out points on a line that is nearly straight. */
function thinned(points: readonly Point[]): Point[] {
  const out: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [out[out.length - 1], points[i], points[i + 1]];
    const area = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z));
    if (area > 0.004 || Math.hypot(b.x - a.x, b.z - a.z) > 1.5) out.push(b);
  }
  if (points.length > 1) out.push(points[points.length - 1]);
  return out;
}

function nearStroke(stroke: Stroke, p: Point, reach: number): boolean {
  const { points } = stroke;
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [ax, az, bx, bz] = [points[i], points[i + 1], points[i + 2], points[i + 3]];
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(p.x - ax - dx * t, p.z - az - dz * t) <= reach + stroke.width / 2) return true;
  }
  return false;
}
