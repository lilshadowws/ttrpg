/** Turns the pointer into changes of the board that is being drawn, and shows it on the 3D view. No React in here. */
import { newId } from '@/core/ids';
import { randomSeed } from '@/core/random';
import type { Entity, Ruleset } from '@/rules/types';
import { tokenFromEntity } from '../encounter/place';
import type { BoardHandlers, Pointed, Pull } from '../engine/controls';
import type { FigureView } from '../engine/figures';
import type { Mark } from '../engine/ground';
import type { BoardView } from '../engine/view';
import { OPENINGS, propDefOr } from '../model/catalog';
import { cutStamp, drawRoom, eraseCells, floodCells, hangOnWall, makeProp, paint, pathCells, placeStamp, scatterProps, sculptHeight, setOpening, setWalls, turnStamp } from '../model/edit';
import { brushCells, cellIndex, clampTo, edgeEnds, edgesBetweenCorners, inside, nearestCorner, parseEdge, rectCells, rectEdges, rectFrom, round2, snap } from '../model/grid';
import { cornerTrail, drawMound, drawPath, drawShapedRoom, pathArea, shapeCells, smoothLine, trailEdges, type PathOptions, type Shape } from '../model/paths';
import { terrainCode } from '../model/terrain';
import type { Board, Point, Prop, RosterEntry, Scene, Token, Zone } from '../model/types';
import { begin, cancel, change, draft, end, pick, removePicked, set, useDraft, type Picked } from './draft';

const PAINT = '#7fd2ff';
const AWAY = '#ff6f5e';
const START = '#4fa3ff';
const GHOST = 'ghost';
const LINE = 'draft:line';
const COURSE = 'draft:course';

export class Drafter {
  /** What the pointer does with a tool in hand. */
  readonly handlers: BoardHandlers;
  private readonly view: BoardView;
  private readonly entities: ReadonlyMap<string, Entity>;
  private readonly tokens = new WeakMap<RosterEntry, Token>();
  private readonly stops: (() => void)[];
  private hovered: Pointed | null = null;
  private area: readonly Point[] = [];
  private ghost: Prop | null = null;
  private wanted = true;
  private working = false;
  /** Decides how a path winds. A new one for every path, and the same while it is laid. */
  private seed = randomSeed();
  private readonly changed: (() => void) | undefined;

  /** With `changed` somebody else shows the board: they are told when to look at `shown()` and `marks()` again. */
  constructor(view: BoardView, ruleset: Ruleset, changed?: () => void) {
    this.view = view;
    this.changed = changed;
    this.entities = new Map(ruleset.entities.map((entity) => [entity.id, entity]));
    this.handlers = { hover: this.hover, press: this.press, click: this.click, menu: this.menu, key: this.key };
    if (changed) {
      this.stops = [useDraft.subscribe(changed)];
      return;
    }
    this.stops = [
      useDraft.subscribe(() => (this.due = true)),
      view.stage.onFrame(() => {
        if (!this.due) return;
        this.due = false;
        this.sync();
      }),
    ];
    this.sync();
  }

  /** Puts the tool away, and whatever was held. */
  rest() {
    cancel();
    this.area = [];
    this.ghost = null;
    this.hovered = null;
    this.edge(null);
    this.view.line(COURSE, null);
    if (draft().course.length) useDraft.setState({ course: [] });
    this.view.setPreview([]);
  }

  dispose() {
    cancel();
    for (const stop of this.stops) stop();
  }

  /* --------------------------------------------------------------- picture */

  private get due() {
    return this.wanted;
  }

  private set due(on: boolean) {
    this.wanted = on;
    if (on) this.changed?.();
  }

  /** The board with whatever is held over it. */
  shown(): Board | null {
    const { board } = draft();
    return board && this.ghost ? { ...board, props: { ...board.props, [GHOST]: this.ghost } } : board;
  }

  private sync() {
    const { board, picked } = draft();
    if (!board) return;
    const tokens: Scene['tokens'] = {};
    const figures: FigureView[] = [];
    for (const entry of Object.values(board.roster)) {
      const token = this.tokenOf(entry);
      if (!token) continue;
      tokens[token.id] = token;
      const strong = picked?.kind === 'creature' && picked.id === entry.id;
      figures.push({ token, health: null, ...(entry.hidden ? { hidden: true } : {}), label: { name: token.name, ...(entry.hidden ? { hidden: true } : {}), ...(strong ? { strong } : {}) } });
    }
    this.view.show({
      scene: { id: board.id, name: board.name, board: this.shown()!, tokens, effects: {}, fog: { enabled: false, mode: 'manual', seen: '' }, beats: [], addedAt: 0 },
      figures,
      watched: null,
      uncovered: null,
      covered: false,
      drafting: true,
    });
    this.view.setMarks(this.marks());
  }

  /** The squares the tool in hand is about to change. Also rings what is chosen. */
  marks(): Mark[] {
    const { board, picked, tool } = draft();
    if (!board) return [];
    const starts = board.starts.map((p) => cellIndex(board, Math.floor(p.x), Math.floor(p.z)));
    const marks: Mark[] = [];
    if (tool !== 'path') this.view.line(COURSE, null);
    if (starts.length) marks.push({ color: START, alpha: tool === 'note' ? 0.7 : 0.35, cells: starts });
    if (this.area.length) marks.push({ color: this.takesAway() ? AWAY : PAINT, alpha: 0.5, cells: this.area.map((c) => cellIndex(board, c.x, c.z)) });
    const at = picked && placeOf(board, picked);
    this.view.setPreview(at ? [{ shape: 'circle', x: at.x, z: at.z, facing: 0, size: at.reach + 0.18, color: '#ffd166', look: 'plain', strength: 1 }] : []);
    if (!this.working && picked?.kind === 'wall') this.edge(picked.id, '#ffd166');
    return marks;
  }

  private tokenOf(entry: RosterEntry): Token | null {
    const known = this.tokens.get(entry);
    if (known) return known;
    const entity = this.entities.get(entry.entityId);
    if (!entity) return null;
    const token = { ...tokenFromEntity(entity, entry, { side: entry.side, facing: entry.facing, hidden: entry.hidden, ...(entry.name ? { name: entry.name } : {}), now: 0 }), id: entry.id };
    this.tokens.set(entry, token);
    return token;
  }

  private takesAway() {
    const { tool } = draft();
    return tool === 'erase' || (tool === 'height' && (draft().height.mode === 'lower' || draft().height.mode === 'hollow'));
  }

  private mark(cells: readonly Point[]) {
    this.area = cells;
    this.due = true;
  }

  private edge(key: string | null, color = PAINT) {
    this.view.line(LINE, key ? { points: edgeEnds(parseEdge(key)), color } : null);
  }

  private readonly hover = (at: Pointed | null) => {
    this.hovered = at;
    const { board, tool, ...now } = draft();
    if (!board) return;
    const cell = at?.hit.ground ? cellOf(at) : null;
    if (tool !== 'thing' || now.thing.many) this.setGhost(null);
    if (!(tool === 'choose' && now.picked?.kind === 'wall')) this.edge(null);
    if (!at || !cell || !inside(board, cell.x, cell.z)) {
      this.setGhost(null);
      this.mark([]);
      return;
    }
    if (tool === 'ground') this.mark(now.ground.shape === 'fill' ? floodCells(board, cell) : brush(board, cell, now.ground.shape === 'brush' ? now.ground.size : 1));
    else if (tool === 'path') this.lay(board, [...now.course, at.hit]);
    else if (tool === 'height') this.mark(brush(board, cell, isMound(now.height.mode) ? 1 : now.height.size));
    else if (tool === 'erase') this.mark(brush(board, cell, now.erase.size));
    else if (tool === 'room' || (tool === 'copy' && !now.stamp)) this.mark([cell]);
    else if (tool === 'copy' && now.stamp) this.mark(rectCells(board, { ...stampAt(now.stamp, cell), width: now.stamp.width, depth: now.stamp.depth }));
    else if (tool === 'note') this.mark(now.note.what === 'zone' ? brush(board, cell, now.note.size) : [cell]);
    else if (tool === 'thing' && now.thing.many) this.mark(brush(board, cell, now.thing.size));
    else if (tool === 'thing') {
      this.mark([]);
      this.setGhost({ ...this.thing(board, at), id: GHOST });
    } else if (tool === 'creature' || tool === 'light') this.mark([cell]);
    else this.mark([]);
    if (tool === 'door') this.edge(at.hit.wall ?? at.hit.edge ?? null);
    if (tool === 'wall') {
      const corner = nearestCorner(at.hit);
      this.view.line(LINE, { points: [{ x: corner.x - 0.12, z: corner.z }, { x: corner.x + 0.12, z: corner.z }], color: PAINT });
    }
  };

  private setGhost(ghost: Prop | null) {
    if (!ghost && !this.ghost) return;
    this.ghost = ghost;
    this.due = true;
  }

  /** Looks again at what the pointer would do, after a key or a setting changed it. */
  refresh() {
    this.hover(this.hovered);
  }

  /* ----------------------------------------------------------------- tools */

  private readonly press = (at: Pointed): Pull | null => {
    const { board, tool, ...now } = draft();
    if (!board) return null;
    if (tool === 'choose') return this.grab(board, at);
    if (!at.hit.ground || at.touch && tool === 'thing' && !now.thing.many) return null;
    this.setGhost(null);
    const first = cellOf(at);
    if (tool === 'ground') {
      if (now.ground.shape === 'fill') return null;
      if (now.ground.shape !== 'brush') return this.box(at, (cells, b) => change(paint(b, cells, terrainCode(now.ground.terrain))), now.ground.shape);
      return this.stroke(at, now.ground.size, (cells, b) => change(paint(b, cells, terrainCode(now.ground.terrain))));
    }
    if (tool === 'path') return this.scribble(at);
    if (tool === 'height') {
      const { mode, size, steps } = now.height;
      if (isMound(mode)) return this.box(at, (cells, b) => change(drawMound(b, cells, mode === 'hill' ? steps : -steps)), 'cave');
      const level = inside(board, first.x, first.z) ? board.height[cellIndex(board, first.x, first.z)] : 0;
      const seed = randomSeed();
      return this.stroke(at, size, (cells, b) => change(sculptHeight(b, cells, mode, { level, seed })));
    }
    if (tool === 'erase') return this.stroke(at, now.erase.size, (cells, b) => change(eraseCells(b, cells, now.erase)));
    if (tool === 'thing' && now.thing.many) return this.stroke(at, now.thing.size, (cells, b) => change(scatterProps(b, cells, [now.thing.kind], { seed: randomSeed(), density: 0.8 })));
    if (tool === 'note' && now.note.what === 'zone') return this.zone(board, at);
    if (tool === 'room') {
      const { shape, wall } = now.room;
      const floor = terrainCode(now.room.floor);
      return this.box(at, (cells, b, rect) => change(shape === 'box' ? drawRoom(b, rect, { floor, wall }) : drawShapedRoom(b, cells, { floor, wall })), shape);
    }
    if (tool === 'copy' && !now.stamp) return this.box(at, (_cells, b, rect) => useDraft.setState({ stamp: cutStamp(b, rect) }));
    if (tool === 'wall') return this.fence(at);
    return null;
  };

  /** Paints while the pointer is down. Every cell is changed once in a stroke. */
  private stroke(from: Pointed, size: number, work: (cells: Point[], board: Board) => void): Pull {
    let last = cellOf(from);
    const done = new Set<number>();
    this.working = true;
    begin();
    const stop = (finish: () => void) => {
      this.working = false;
      finish();
      this.mark([]);
    };
    return {
      instant: true,
      move: (at) => {
        const { board } = draft();
        if (!board || !at.hit.ground) return;
        const next = cellOf(at);
        const cells = pathCells(board, [last, next], size).filter((c) => !done.has(cellIndex(board, c.x, c.z)));
        last = next;
        for (const c of cells) done.add(cellIndex(board, c.x, c.z));
        if (cells.length) work(cells, board);
        this.mark(brush(board, next, size));
      },
      end: () => stop(end),
      cancel: () => stop(cancel),
    };
  }

  /** Pulls up a rectangle and does the work when it is let go. */
  private box(from: Pointed, work: (cells: Point[], board: Board, rect: ReturnType<typeof rectFrom>) => void, shape: Shape = 'box'): Pull {
    const seed = randomSeed();
    const a = cellOf(from);
    let rect = rectFrom(a, a);
    return {
      instant: true,
      move: (at) => {
        const { board } = draft();
        if (!board) return;
        const b = cellOf(at);
        const hold = (value: number, most: number) => Math.min(most - 1, Math.max(0, value));
        rect = rectFrom({ x: hold(a.x, board.width), z: hold(a.z, board.depth) }, { x: hold(b.x, board.width), z: hold(b.z, board.depth) });
        this.mark(shapeCells(board, rect, shape, seed));
      },
      end: () => {
        const { board } = draft();
        this.mark([]);
        if (board) work(shapeCells(board, rect, shape, seed), board, rect);
      },
      cancel: () => this.mark([]),
    };
  }

  /* ----------------------------------------------------------------- paths */

  private pathOptions(): PathOptions {
    return { ...draft().path, seed: this.seed };
  }

  /** Shows where the path would go. */
  private lay(board: Board, points: readonly Point[]) {
    const options = this.pathOptions();
    const line = smoothLine(points, options);
    this.view.line(COURSE, line.length > 1 ? { points: line, color: PAINT, width: 0.1 } : null);
    if (line.length > 1) this.mark(pathArea(board, points, options));
    else this.mark(points.length ? brush(board, { x: Math.floor(points[0].x), z: Math.floor(points[0].z) }, options.width) : []);
  }

  /** Lays the path that was set out with clicks. */
  finish() {
    const { board, course } = draft();
    if (board && course.length > 1) change(drawPath(board, course, this.pathOptions()));
    this.dropCourse();
  }

  private dropCourse() {
    this.seed = randomSeed();
    useDraft.setState({ course: [] });
    this.view.line(COURSE, null);
    this.mark([]);
  }

  /** A path drawn in one go, by hand. The trembling of the hand is taken out. */
  private scribble(from: Pointed): Pull {
    const points: Point[] = [{ x: from.hit.x, z: from.hit.z }];
    const { course } = draft();
    return {
      move: (at) => {
        const { board } = draft();
        if (!board || !at.hit.ground) return;
        const p = { x: at.hit.x, z: at.hit.z };
        const last = points[points.length - 1];
        if (Math.hypot(p.x - last.x, p.z - last.z) > 1.4) points.push(p);
        this.lay(board, [...course, ...points, p]);
      },
      end: (at) => {
        const { board } = draft();
        const last = points[points.length - 1];
        if (Math.hypot(at.hit.x - last.x, at.hit.z - last.z) > 0.6) points.push({ x: at.hit.x, z: at.hit.z });
        const all = [...course, ...points];
        if (board && all.length > 1) change(drawPath(board, all, this.pathOptions()));
        this.dropCourse();
      },
      cancel: () => {
        this.view.line(COURSE, null);
        this.mark([]);
      },
    };
  }

  /** A wall that follows the pointer from corner to corner. */
  private freeFence(from: Pointed): Pull {
    const { wall } = draft();
    let trail = cornerTrail([from.hit]);
    return {
      instant: true,
      move: (at) => {
        trail = cornerTrail([...trail, at.hit]);
        this.view.line(LINE, trail.length > 1 ? { points: trail, color: wall.remove ? AWAY : PAINT } : null);
      },
      end: () => {
        this.edge(null);
        const { board } = draft();
        if (board && trail.length > 1) change(setWalls(board, trailEdges(trail), wall.remove ? null : wall.kind));
      },
      cancel: () => this.edge(null),
    };
  }

  private fence(from: Pointed): Pull {
    if (draft().wall.shape === 'free') return this.freeFence(from);
    const a = nearestCorner(from.hit);
    const { wall } = draft();
    let b = a;
    const box = () => ({ x: Math.min(a.x, b.x), z: Math.min(a.z, b.z), width: Math.abs(a.x - b.x), depth: Math.abs(a.z - b.z) });
    return {
      instant: true,
      move: (at) => {
        b = nearestCorner(at.hit);
        // Held Shift keeps the wall straight.
        if (at.shift && wall.shape === 'line') b = Math.abs(b.x - a.x) > Math.abs(b.z - a.z) ? { x: b.x, z: a.z } : { x: a.x, z: b.z };
        const points = wall.shape === 'line' ? cornersOf(edgesBetweenCorners(a, b), a) : [a, { x: b.x, z: a.z }, b, { x: a.x, z: b.z }, a];
        this.view.line(LINE, a.x === b.x && a.z === b.z ? null : { points, color: wall.remove ? AWAY : PAINT });
      },
      end: () => {
        this.edge(null);
        const { board } = draft();
        if (!board || (a.x === b.x && a.z === b.z)) return;
        const rect = box();
        const keys = wall.shape === 'line' || !rect.width || !rect.depth ? edgesBetweenCorners(a, b) : rectEdges(rect);
        change(setWalls(board, keys, wall.remove ? null : wall.kind));
      },
      cancel: () => this.edge(null),
    };
  }

  private zone(board: Board, at: Pointed): Pull {
    const { note } = draft();
    const known = note.zone ? board.zones[note.zone] : undefined;
    const id = known?.id ?? newId();
    if (!known) set('note', { zone: id });
    const fresh: Zone = known ?? { id, name: 'Area', color: note.color, cells: [] };
    // Starting on a cell of the area takes cells out of it.
    const first = cellOf(at);
    const out = inside(board, first.x, first.z) && fresh.cells.includes(cellIndex(board, first.x, first.z));
    return this.stroke(at, note.size, (cells, b) => {
      const now = b.zones[id] ?? fresh;
      const set = new Set(now.cells);
      for (const c of cells) if (out) set.delete(cellIndex(b, c.x, c.z)); else set.add(cellIndex(b, c.x, c.z));
      change({ zones: { [id]: set.size ? { ...now, cells: [...set] } : null } });
    });
  }

  /* ---------------------------------------------------- choosing and moving */

  private grab(board: Board, at: Pointed): Pull | null {
    const picked = this.under(at);
    if (!picked || picked.kind === 'wall') return null;
    const from = placeOf(board, picked);
    if (!from) return null;
    const start = { x: at.hit.x, z: at.hit.z };
    pick(picked);
    begin();
    return {
      move: (now) => {
        const current = draft().board;
        if (!current) return;
        change(moved(current, picked, { x: from.x + now.hit.x - start.x, z: from.z + now.hit.z - start.z }, now.alt, this.entities));
      },
      end,
      cancel,
    };
  }

  private readonly click = (at: Pointed, count = 1) => {
    const { board, tool, ...now } = draft();
    if (!board) return;
    if (tool === 'choose') {
      const picked = this.under(at);
      if (picked?.kind !== 'wall') this.edge(null);
      pick(picked);
      return;
    }
    if (tool === 'path' && at.hit.ground) return this.waypoint(board, at, count);
    const cell = cellOf(at);
    if (!at.hit.ground || !inside(board, cell.x, cell.z)) return;
    const middle = { x: cell.x + 0.5, z: cell.z + 0.5 };
    if (tool === 'ground' && now.ground.shape === 'fill') change(paint(board, floodCells(board, cell), terrainCode(now.ground.terrain)));
    if (tool === 'door') this.door(board, at);
    if (tool === 'thing') {
      const prop = this.thing(board, at);
      change({ props: { [prop.id]: { ...prop, seed: randomSeed() } } });
      this.refresh();
    }
    if (tool === 'creature') {
      const entity = this.entities.get(now.creature.id);
      if (!entity) return;
      const size = Math.max(1, entity.squares);
      const spot = clampTo(board, size, snap(board.grid.kind, size, at.hit));
      const id = newId();
      change({ roster: { [id]: { id, entityId: entity.id, x: spot.x, z: spot.z, facing: 0, side: now.creature.side, ...(now.creature.hidden ? { hidden: true } : {}) } } });
    }
    if (tool === 'light') {
      const id = newId();
      change({ lights: { [id]: { id, ...middle, on: true, y: 1.2, ...now.light } } });
    }
    if (tool === 'note' && now.note.what === 'start') {
      const has = (p: Point) => Math.floor(p.x) === cell.x && Math.floor(p.z) === cell.z;
      change({ meta: { starts: board.starts.some(has) ? board.starts.filter((p) => !has(p)) : [...board.starts, middle] } });
    }
    if (tool === 'note' && now.note.what === 'note') {
      const id = newId();
      change({ pins: { [id]: { id, x: round2(at.hit.x), z: round2(at.hit.z), icon: 'note', color: '#ffd166', title: 'Note', hidden: true } } });
      useDraft.setState({ picked: { kind: 'pin', id } });
    }
    if (tool === 'copy' && now.stamp) change(placeStamp(board, now.stamp, stampAt(now.stamp, cell)));
  };

  /** One more point of the path. A second click at the same place ends it there. */
  private waypoint(board: Board, at: Pointed, count: number) {
    const { course } = draft();
    if (count > 1 && course.length > 1) return this.finish();
    const next = [...course, { x: round2(at.hit.x), z: round2(at.hit.z) }];
    useDraft.setState({ course: next });
    this.lay(board, next);
  }

  private door(board: Board, at: Pointed) {
    const key = at.hit.wall ?? at.hit.edge;
    if (!key) return;
    const { door, wall } = draft();
    // The same door once more takes it out again.
    if (board.walls[key]?.opening === door.opening) return change(setOpening(board, key, null));
    const patch = setOpening(board, key, door.opening, wall.kind);
    const made = patch.walls?.[key];
    if (!made) return;
    change({ walls: { [key]: { ...made, ...(door.locked && OPENINGS[door.opening].moves ? { state: 'locked' as const, dc: 15 } : {}), ...(door.secret ? { secret: true, dc: 15 } : {}) } } });
  }

  private thing(board: Board, at: Pointed): Prop {
    const { kind, rot, scale } = draft().thing;
    const def = propDefOr(kind);
    const wall = def.onWall ? hangOnWall(board, at.hit) : null;
    if (wall) return makeProp(kind, wall, { rot: wall.rot, scale, seed: 1 });
    return makeProp(kind, settle(board, kind, at.hit, at.alt), { rot, scale, seed: 1 });
  }

  private readonly menu = (at: Pointed) => {
    // The right button chooses with every tool, so that a wrong thing is quickly put right.
    if (draft().course.length) return this.finish();
    const picked = this.under(at);
    useDraft.setState({ tool: 'choose', picked });
  };

  private under({ hit }: Pointed): Picked | null {
    // Figures at a table belong to the game, not to the drawing.
    if (hit.token) return this.changed ? null : { kind: 'creature', id: hit.token };
    if (hit.pin) return { kind: 'pin', id: hit.pin };
    if (hit.light) return { kind: 'light', id: hit.light };
    if (hit.prop && hit.prop !== GHOST) return { kind: 'prop', id: hit.prop };
    if (hit.wall) return { kind: 'wall', id: hit.wall };
    return null;
  }

  /** Turns what is held or chosen by an eighth or a quarter. */
  turn(back = false) {
    const { board, tool, thing, stamp, picked } = draft();
    if (!board) return;
    const step = (kind: string) => (propDefOr(kind).square ? Math.PI / 2 : Math.PI / 4) * (back ? -1 : 1);
    if (tool === 'thing') set('thing', { rot: round2(thing.rot + step(thing.kind)) });
    else if (tool === 'copy' && stamp) useDraft.setState({ stamp: turnStamp(stamp, back ? 3 : 1) });
    else if (picked?.kind === 'prop') {
      const prop = board.props[picked.id];
      if (prop) change({ props: { [prop.id]: { ...prop, rot: round2(prop.rot + step(prop.kind)) } } });
    } else if (picked?.kind === 'creature') {
      const entry = board.roster[picked.id];
      if (entry) change({ roster: { [entry.id]: { ...entry, facing: round2(entry.facing + (Math.PI / 4) * (back ? -1 : 1)) } } });
    }
    this.refresh();
  }

  private readonly key = (event: KeyboardEvent): boolean => {
    if (event.ctrlKey || event.metaKey) return false;
    const { course } = draft();
    if (course.length) {
      if (event.key === 'Enter') this.finish();
      else if (event.key === 'Escape') this.dropCourse();
      else if (event.key === 'Backspace') {
        useDraft.setState({ course: course.slice(0, -1) });
        this.refresh();
      } else return false;
      return true;
    }
    if (event.key === 'Escape') {
      const { picked, stamp, tool } = draft();
      if (picked) pick(null);
      else if (tool === 'copy' && stamp) useDraft.setState({ stamp: null });
      else return false;
      this.edge(null);
      this.refresh();
      return true;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && draft().picked) {
      this.edge(null);
      removePicked();
      return true;
    }
    if (event.key.toLowerCase() === 'r') {
      this.turn(event.shiftKey);
      return true;
    }
    return false;
  };
}

/* ----------------------------------------------------------------- helpers */

const isMound = (mode: string): mode is 'hill' | 'hollow' => mode === 'hill' || mode === 'hollow';

const cellOf = (at: Pointed): Point => ({ x: Math.floor(at.hit.x), z: Math.floor(at.hit.z) });

const brush = (board: Board, cell: Point, size: number) => brushCells(board, cell, Math.max(0, (size - 1) / 2), size > 2);

const stampAt = (stamp: { width: number; depth: number }, cell: Point): Point => ({ x: cell.x - Math.floor(stamp.width / 2), z: cell.z - Math.floor(stamp.depth / 2) });

/** Where a chosen thing stands and how much room it takes. */
function placeOf(board: Board, { kind, id }: Picked): (Point & { reach: number }) | null {
  const at = kind === 'prop' ? board.props[id] : kind === 'light' ? board.lights[id] : kind === 'pin' ? board.pins[id] : kind === 'creature' ? board.roster[id] : undefined;
  if (!at) return null;
  return { x: at.x, z: at.z, reach: kind === 'prop' ? propDefOr(board.props[id].kind).radius * board.props[id].scale : 0.45 };
}

/** Built things stand in line with the squares, grown ones anywhere. Alt lets go of the lines. */
function settle(board: Board, kind: string, p: Point, loose: boolean): Point {
  const line = (n: number) => (propDefOr(kind).square && !loose ? Math.round(n * 2) / 2 : round2(n));
  return { x: Math.min(board.width, Math.max(0, line(p.x))), z: Math.min(board.depth, Math.max(0, line(p.z))) };
}

function moved(board: Board, { kind, id }: Picked, to: Point, loose: boolean, entities: ReadonlyMap<string, Entity>) {
  const free = { x: round2(Math.min(board.width, Math.max(0, to.x))), z: round2(Math.min(board.depth, Math.max(0, to.z))) };
  if (kind === 'prop') {
    const prop = board.props[id];
    if (!prop || prop.locked) return {};
    const wall = propDefOr(prop.kind).onWall ? hangOnWall(board, to) : null;
    return { props: { [id]: { ...prop, ...(wall ?? settle(board, prop.kind, to, loose)) } } };
  }
  if (kind === 'light' && board.lights[id]) return { lights: { [id]: { ...board.lights[id], ...free } } };
  if (kind === 'pin' && board.pins[id]) return { pins: { [id]: { ...board.pins[id], ...free } } };
  if (kind === 'creature' && board.roster[id]) {
    const entry = board.roster[id];
    const size = Math.max(1, entities.get(entry.entityId)?.squares ?? 1);
    return { roster: { [id]: { ...entry, ...clampTo(board, size, snap(board.grid.kind, size, to)) } } };
  }
  return {};
}

/** The corners along a chain of edges, starting at one end. */
function cornersOf(keys: readonly string[], from: Point): Point[] {
  const points = [from];
  for (const key of keys) {
    const [a, b] = edgeEnds(parseEdge(key));
    const last = points[points.length - 1];
    points.push(a.x === last.x && a.z === last.z ? b : a);
  }
  return points;
}
