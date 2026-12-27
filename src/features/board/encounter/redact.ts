/**
 * What players may know of a board in play. Hidden figures, secret doors, notes, unseen ground and the
 * exact health of foes are taken out here, on the game master's device.
 *
 * Parts that didn't change keep their identity, so that online patches stay small. Redacting a redacted
 * scene changes nothing.
 */

import type { SessionState, Viewer } from '@/core/session/types';
import { canSee } from '@/core/session/visibility';
import { footprint, parseEdge, edgeCells, inside } from '../model/grid';
import { sharedView } from '../model/sight';
import type { Board, EncounterState, Scene, TableRules, Token, Wall } from '../model/types';
import { healthLeft, healthWord } from './health';
import { charactersOf, controls, lookers } from './people';

export function redactEncounter(slice: EncounterState, viewer: Viewer, state: SessionState): EncounterState {
  if (viewer.role === 'gm') return slice;
  const shown = slice.activeId ? slice.scenes[slice.activeId] : undefined;
  if (!shown) return Object.keys(slice.scenes).length === 0 && !slice.activeId ? slice : emptied(slice);
  const scene = redactScene(shown, slice.rules, viewer, state);
  const only = Object.keys(slice.scenes).length === 1;
  if (only && scene === shown) return slice;
  return { ...slice, scenes: scenesOf(scene) };
}

const lists = new WeakMap<Scene, Record<string, Scene>>();
function scenesOf(scene: Scene): Record<string, Scene> {
  let list = lists.get(scene);
  if (!list) lists.set(scene, (list = { [scene.id]: scene }));
  return list;
}

const empties = new WeakMap<EncounterState, EncounterState>();
function emptied(slice: EncounterState): EncounterState {
  let copy = empties.get(slice);
  if (!copy) empties.set(slice, (copy = { ...slice, activeId: null, scenes: {} }));
  return copy;
}

interface CachedScene {
  rules: TableRules;
  characters: unknown;
  scene: Scene;
}
const scenes = new WeakMap<Scene, Map<string, CachedScene>>();

export function redactScene(scene: Scene, rules: TableRules, viewer: Viewer, state: SessionState): Scene {
  const key = `${viewer.role}:${viewer.id}`;
  let views = scenes.get(scene);
  if (!views) scenes.set(scene, (views = new Map()));
  const characters = charactersOf(state);
  const old = views.get(key);
  if (old && old.rules === rules && old.characters === characters) return old.scene;

  const view = viewNow(scene, rules, viewer, state);
  const board = redactBoard(scene.board, scene.fog.enabled ? scene.fog.seen : null);
  const tokens = keepMap(scene.tokens, (token) => redactToken(token, scene, rules, viewer, state, view));
  const effects = keepMap(scene.effects, (effect) => (canSee(effect.visibility, viewer) ? effect : null));
  const beats = redactBeats(scene, tokens);
  const same =
    board === scene.board && tokens === scene.tokens && effects === scene.effects && beats === scene.beats;
  const result = same ? scene : { ...scene, board, tokens, effects, beats };
  views.set(key, { rules, characters, scene: result });
  return result;
}

/** Cells the viewer sees at this moment. Null when nothing is hidden by fog. */
export function viewNow(scene: Scene, rules: TableRules, viewer: Viewer, state: SessionState): Uint8Array | null {
  if (!scene.fog.enabled) return null;
  if (scene.fog.mode === 'manual') {
    const out = new Uint8Array(scene.board.width * scene.board.depth);
    for (let i = 0; i < out.length; i++) out[i] = scene.fog.seen[i] === '1' ? 1 : 0;
    return out;
  }
  return (
    sharedView(scene, lookers(scene, state, viewer, rules.sharedSight), rules) ??
    new Uint8Array(scene.board.width * scene.board.depth)
  );
}

/** Copies a map without the entries the callback drops, or gives the map itself when nothing changed. */
function keepMap<T>(map: Record<string, T>, keep: (item: T) => T | null): Record<string, T> {
  let changed = false;
  const out: Record<string, T> = {};
  for (const [id, item] of Object.entries(map)) {
    const kept = keep(item);
    if (kept !== item) changed = true;
    if (kept !== null) out[id] = kept;
  }
  return changed ? out : map;
}

/* ----------------------------------------------------------------- figures */

const tokenCopies = new WeakMap<Token, Map<string, Token>>();

function redactToken(
  token: Token,
  scene: Scene,
  rules: TableRules,
  viewer: Viewer,
  state: SessionState,
  view: Uint8Array | null,
): Token | null {
  const own = controls(state, viewer, token);
  const friend = own || token.side === 'party' || token.kind === 'character';
  if (!own && !canSee(token.visibility, viewer)) return null;
  if (!friend && view) {
    const seen = footprint(scene.board, token, token.size).some((c) => view[c.z * scene.board.width + c.x]);
    if (!seen) return null;
  }
  if (friend) return token.notes === undefined ? token : copyOf(token, 'friend', () => without(token, ['notes']));
  const health = token.healthView ?? (token.side === 'foe' || token.side === 'neutral' ? rules.foeHealth : 'exact');
  // Already redacted, by the game master's device.
  if (token.healthHint !== undefined && token.stats.vitals.length === 0) return token;
  return copyOf(token, health, () => {
    const left = healthLeft(token.stats, token.vitals);
    const copy = without(token, ['notes', 'entity']);
    copy.stats = { vitals: [], speeds: {} };
    copy.vitals = {};
    if (health === 'exact') {
      copy.stats.vitals = token.stats.vitals.filter((vital) => vital.id === 'hp');
      copy.vitals = Object.fromEntries(Object.entries(token.vitals).filter(([id]) => id === 'hp'));
    }
    copy.healthHint =
      left === null || health === 'hidden' || health === 'exact'
        ? token.status === 'up'
          ? 'fresh'
          : 'gone'
        : health === 'bar'
          ? Math.ceil(left * 10) / 10
          : healthWord(left);
    if (health === 'hidden' || left === null) delete copy.healthHint;
    copy.turn = { moved: 0 };
    delete copy.deathSaves;
    return copy;
  });
}

function copyOf(token: Token, kind: string, make: () => Token): Token {
  let copies = tokenCopies.get(token);
  if (!copies) tokenCopies.set(token, (copies = new Map()));
  let copy = copies.get(kind);
  if (!copy) copies.set(kind, (copy = make()));
  return copy;
}

function without<T extends object>(item: T, keys: (keyof T)[]): T {
  const copy = { ...item };
  for (const key of keys) delete copy[key];
  return copy;
}

function redactBeats(scene: Scene, tokens: Record<string, Token>): Scene['beats'] {
  if (tokens === scene.tokens) return scene.beats;
  let changed = false;
  const out: Scene['beats'] = [];
  for (const beat of scene.beats) {
    const from = beat.from && !tokens[beat.from] ? undefined : beat.from;
    const to = beat.to && !tokens[beat.to] ? undefined : beat.to;
    if (!to && !from) {
      changed = true;
      continue;
    }
    const target = to ? tokens[to] : undefined;
    // Exact numbers would give away what the health view hides.
    const hideAmount = beat.amount !== undefined && target !== undefined && target.stats.vitals.length === 0;
    if (from === beat.from && to === beat.to && !hideAmount) {
      out.push(beat);
      continue;
    }
    changed = true;
    const copy = { ...beat };
    if (!from) delete copy.from;
    if (!to) delete copy.to;
    if (hideAmount) delete copy.amount;
    out.push(copy);
  }
  if (!changed) return scene.beats;
  // Keep one identity for each result, or online play would resend it.
  const text = JSON.stringify(out);
  const known = beatCopies.get(scene.beats);
  if (known?.has(text)) return known.get(text) as Scene['beats'];
  const views = known ?? new Map<string, Scene['beats']>();
  views.set(text, out);
  beatCopies.set(scene.beats, views);
  return out;
}
const beatCopies = new WeakMap<Scene['beats'], Map<string, Scene['beats']>>();

/* ------------------------------------------------------------------- board */

const boards = new WeakMap<Board, Map<string | null, Board>>();

/** The drawing without secrets and, when fog is on, without the cells nobody has seen. */
export function redactBoard(board: Board, seen: string | null): Board {
  let copies = boards.get(board);
  if (!copies) boards.set(board, (copies = new Map()));
  const known = copies.get(seen);
  if (known) return known;
  const { width } = board;
  const visible = (x: number, z: number) => {
    const cx = Math.floor(x);
    const cz = Math.floor(z);
    return seen === null || (inside(board, cx, cz) && seen[cz * width + cx] === '1');
  };
  const near = (p: { x: number; z: number }) =>
    visible(p.x, p.z) || visible(p.x - 0.6, p.z) || visible(p.x + 0.6, p.z) || visible(p.x, p.z - 0.6) || visible(p.x, p.z + 0.6);

  const cells = (list: number[], cover: number) =>
    seen === null || list.every((value, i) => seen[i] === '1' || value === cover)
      ? list
      : list.map((value, i) => (seen[i] === '1' ? value : cover));

  let walls = board.walls;
  const wallCopies: Record<string, Wall> = {};
  let wallsChanged = false;
  for (const [key, wall] of Object.entries(board.walls)) {
    if (seen !== null && !edgeCells(parseEdge(key)).some((c) => visible(c.x, c.z))) {
      wallsChanged = true;
      continue;
    }
    const kept = plainWall(wall);
    if (kept !== wall) wallsChanged = true;
    wallCopies[key] = kept;
  }
  if (wallsChanged) walls = wallCopies;

  const out: Board = {
    ...board,
    ground: cells(board.ground, 0),
    height: cells(board.height, 0),
    walls,
    props: keepMap(board.props, (prop) =>
      prop.hidden || !near(prop) ? null : prop.notes === undefined ? prop : cached(prop, () => without(prop, ['notes'])),
    ),
    lights: keepMap(board.lights, (light) => (near(light) ? light : null)),
    zones: keepMap(board.zones, (zone) => {
      if (zone.hidden) return null;
      const left = seen === null ? zone.cells : zone.cells.filter((i) => seen[i] === '1');
      if (left.length === 0) return null;
      if (left.length === zone.cells.length && zone.notes === undefined) return zone;
      return { ...without(zone, ['notes']), cells: left };
    }),
    pins: keepMap(board.pins, (pin) =>
      pin.hidden || !near(pin) ? null : pin.notes === undefined ? pin : cached(pin, () => without(pin, ['notes'])),
    ),
    strokes: keepMap(board.strokes, (stroke) => (stroke.hidden ? null : stroke)),
    roster: Object.keys(board.roster).length ? {} : board.roster,
    starts: board.starts.length ? [] : board.starts,
  };
  if (board.description || board.origin) {
    delete out.description;
    delete out.origin;
  }
  const same = (Object.keys(board) as (keyof Board)[]).every((key) => out[key] === board[key]);
  const result = same ? board : out;
  if (copies.size > 24) copies.clear();
  copies.set(seen, result);
  return result;
}

const copies = new WeakMap<object, object>();
function cached<T extends object>(item: T, make: () => T): T {
  let copy = copies.get(item);
  if (!copy) copies.set(item, (copy = make()));
  return copy as T;
}

/** A secret door looks like the wall it is in, and nobody sees how hard a lock is. */
function plainWall(wall: Wall): Wall {
  if (!wall.secret && wall.dc === undefined) return wall;
  return cached(wall, () => (wall.secret ? { kind: wall.kind } : without(wall, ['dc'])));
}
