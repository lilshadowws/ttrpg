/** The `encounter` part of a session: the boards in play. Pure; it runs on the authority and in tests. */

import type { SessionAction, SessionState, Slice, Viewer, Verdict } from '@/core/session/types';
import { ALLOWED, refuse } from '@/core/session/types';
import { turnsSlice } from '@/core/session/slices/turns';
import { applyPatch } from '../model/board';
import { OPENINGS, propDefOr } from '../model/catalog';
import { edgeMiddle, facingTo, parseEdge } from '../model/grid';
import { sharedView } from '../model/sight';
import type {
  Beat,
  Board,
  EncounterState,
  Id,
  Scene,
  TableRules,
  Token,
  TokenCondition,
  Until,
} from '../model/types';
import type { EncounterActions } from './actions';
import {
  charactersOf,
  activeEntry,
  characterOf,
  controls,
  lookers,
  sceneOf,
  sceneWith,
  sceneWithEffect,
  shownScene,
  turnsOf,
} from './people';
import { redactEncounter } from './redact';

export const DEFAULT_RULES: TableRules = {
  diagonals: 'equal',
  limitMoves: true,
  turnLock: true,
  opportunityAttacks: true,
  foeHealth: 'words',
  sharedSight: true,
  darkness: true,
  playerDamage: true,
  playersDraw: true,
};

const NOTHING: EncounterState = { activeId: null, scenes: {}, rules: DEFAULT_RULES };
/** How many things that just happened are kept for the other screens. */
const BEATS = 12;

type Known = { [T in keyof EncounterActions]: SessionAction<T, EncounterActions[T]> }[keyof EncounterActions];

/* ---------------------------------------------------------------- helpers */

function withScene(slice: EncounterState, scene: Scene): EncounterState {
  return slice.scenes[scene.id] === scene ? slice : { ...slice, scenes: { ...slice.scenes, [scene.id]: scene } };
}

function changeToken(slice: EncounterState, id: Id, change: (token: Token, scene: Scene) => Token): EncounterState {
  const scene = sceneWith(slice, id);
  if (!scene) return slice;
  const token = scene.tokens[id];
  const next = change(token, scene);
  return next === token ? slice : withScene(slice, { ...scene, tokens: { ...scene.tokens, [id]: next } });
}

function addBeats(scene: Scene, beats: readonly Beat[]): Scene {
  const known = new Set(scene.beats.map((beat) => beat.id));
  const fresh = beats.filter((beat) => !known.has(beat.id));
  return fresh.length ? { ...scene, beats: [...scene.beats, ...fresh].slice(-BEATS) } : scene;
}

/** Uncovers what the party sees from where it stands, and from each point it passed. */
function uncover(scene: Scene, rules: TableRules, state: SessionState, moved?: { id: Id; path: readonly { x: number; z: number }[] }): Scene {
  if (!scene.fog.enabled || scene.fog.mode !== 'sight') return scene;
  const party = lookers(scene, state, { id: '', role: 'spectator' }, true);
  const views: (Uint8Array | null)[] = [];
  if (moved && party.some((token) => token.id === moved.id)) {
    const token = scene.tokens[moved.id];
    for (const p of thin(moved.path)) views.push(sharedView(scene, [{ ...token, x: p.x, z: p.z }], rules));
  } else if (moved) return scene;
  else views.push(sharedView(scene, party, rules));
  let seen: string[] | null = null;
  const old = fitSeen(scene.fog.seen, scene.board);
  for (const view of views) {
    if (!view) continue;
    for (let i = 0; i < view.length; i++) {
      if (view[i] && (seen ?? old)[i] !== '1') (seen ??= [...old])[i] = '1';
    }
  }
  return seen ? { ...scene, fog: { ...scene.fog, seen: seen.join('') } } : scene;
}

/** Start, end and every second point between, which is enough to not miss a side passage. */
function thin<T>(path: readonly T[]): T[] {
  return path.filter((_, i) => i === 0 || i === path.length - 1 || i % 2 === 0);
}

export function fitSeen(seen: string, board: Pick<Board, 'width' | 'depth'>): string {
  const cells = board.width * board.depth;
  return seen.length === cells ? seen : seen.slice(0, cells).padEnd(cells, '0');
}

function countDown(until: Until | undefined, tokenId: Id, edge: 'start' | 'end'): Until | undefined | 'over' {
  if (until?.kind !== 'turn' || until.tokenId !== tokenId || until.edge !== edge) return until;
  return until.rounds <= 0 ? 'over' : { ...until, rounds: until.rounds - 1 };
}

/** Conditions of creatures and effects that run out when a turn starts or ends. */
function passTime(scene: Scene, tokenId: Id, edge: 'start' | 'end'): Scene {
  let tokens = scene.tokens;
  for (const token of Object.values(scene.tokens)) {
    let conditions: Record<string, TokenCondition> | null = null;
    for (const condition of Object.values(token.conditions)) {
      const until = countDown(condition.until, tokenId, edge);
      if (until === condition.until) continue;
      conditions ??= { ...token.conditions };
      if (until === 'over') delete conditions[condition.id];
      else conditions[condition.id] = { ...condition, until };
    }
    let timers: Record<string, Until> | null = null;
    for (const [id, timer] of Object.entries(token.timers ?? {})) {
      const until = countDown(timer, tokenId, edge);
      if (until === timer) continue;
      timers ??= { ...token.timers };
      if (until === 'over' || !until) delete timers[id];
      else timers[id] = until;
    }
    if (conditions || timers) {
      tokens = {
        ...tokens,
        [token.id]: { ...token, ...(conditions ? { conditions } : {}), ...(timers ? { timers } : {}) },
      };
    }
  }
  let effects = scene.effects;
  for (const effect of Object.values(scene.effects)) {
    const until = countDown(effect.until, tokenId, edge);
    if (until === effect.until) continue;
    effects = { ...effects };
    if (until === 'over') delete effects[effect.id];
    else effects[effect.id] = { ...effect, until };
  }
  return tokens === scene.tokens && effects === scene.effects ? scene : { ...scene, tokens, effects };
}

/** Turn changes come from the turns slice; the same step is worked out here to see who starts and who ends. */
function followTurns(slice: EncounterState, action: SessionAction, state: SessionState): EncounterState {
  const before = turnsOf(state);
  const after = turnsSlice.reduce(before, action, state);
  if (after === before || (after.activeId === before.activeId && after.round === before.round)) return slice;
  const ended = before.running ? before.order.find((entry) => entry.id === before.activeId)?.tokenId : undefined;
  const started = after.running ? after.order.find((entry) => entry.id === after.activeId)?.tokenId : undefined;
  let next = slice;
  if (action.type !== 'turns/previous') {
    if (ended) {
      const scene = sceneWith(next, ended);
      if (scene) next = withScene(next, passTime(scene, ended, 'end'));
    }
    if (started) {
      const scene = sceneWith(next, started);
      if (scene) next = withScene(next, passTime(scene, started, 'start'));
    }
  }
  if (started) next = changeToken(next, started, (token) => ({ ...token, turn: { moved: 0 } }));
  return next;
}

/* ----------------------------------------------------------------- reduce */

function reduce(slice: EncounterState, action: SessionAction, state: SessionState): EncounterState {
  if (action.type.startsWith('turns/')) return followTurns(slice, action, state);
  if (!action.type.startsWith('encounter/')) return slice;
  const known = action as Known;
  switch (known.type) {
    case 'encounter/addScene': {
      const { scene, show } = known.payload;
      const fitted = { ...scene, fog: { ...scene.fog, seen: fitSeen(scene.fog.seen, scene.board) } };
      const next = withScene(slice, uncover(fitted, slice.rules, state));
      return show ? { ...next, activeId: scene.id } : next;
    }
    case 'encounter/removeScene': {
      if (!slice.scenes[known.payload.id]) return slice;
      const { [known.payload.id]: _removed, ...scenes } = slice.scenes;
      return { ...slice, scenes, activeId: slice.activeId === known.payload.id ? null : slice.activeId };
    }
    case 'encounter/showScene': {
      const { id } = known.payload;
      if (id === slice.activeId || (id !== null && !slice.scenes[id])) return slice;
      return { ...slice, activeId: id };
    }
    case 'encounter/renameScene': {
      const scene = slice.scenes[known.payload.id];
      const name = known.payload.name.trim();
      return scene && name && name !== scene.name ? withScene(slice, { ...scene, name }) : slice;
    }
    case 'encounter/rules': {
      const rules = { ...slice.rules, ...known.payload.patch };
      const changed = (Object.keys(rules) as (keyof TableRules)[]).some((key) => rules[key] !== slice.rules[key]);
      return changed ? { ...slice, rules } : slice;
    }

    case 'encounter/editBoard': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene) return slice;
      const board = applyPatch(scene.board, known.payload.patch);
      if (board === scene.board) return slice;
      const fog = { ...scene.fog, seen: fitSeen(scene.fog.seen, board) };
      return withScene(slice, uncover({ ...scene, board, fog }, slice.rules, state));
    }
    case 'encounter/door': {
      const scene = sceneOf(slice, known.payload.sceneId);
      const wall = scene?.board.walls[known.payload.edge];
      if (!scene || !wall?.opening || wall.state === known.payload.state) return slice;
      const walls = { ...scene.board.walls, [known.payload.edge]: { ...wall, state: known.payload.state } };
      return withScene(slice, uncover({ ...scene, board: { ...scene.board, walls } }, slice.rules, state));
    }
    case 'encounter/prop': {
      const scene = sceneOf(slice, known.payload.sceneId);
      const prop = scene?.board.props[known.payload.id];
      if (!scene || !prop || prop.state === known.payload.state) return slice;
      const props = { ...scene.board.props, [prop.id]: { ...prop, state: known.payload.state } };
      return withScene(slice, uncover({ ...scene, board: { ...scene.board, props } }, slice.rules, state));
    }
    case 'encounter/fog': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene) return slice;
      const fog = { ...scene.fog, ...known.payload.patch };
      fog.seen = fitSeen(fog.seen, scene.board);
      return withScene(slice, uncover({ ...scene, fog }, slice.rules, state));
    }
    case 'encounter/reveal': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene) return slice;
      const seen = [...fitSeen(scene.fog.seen, scene.board)];
      const value = known.payload.on ? '1' : '0';
      let changed = false;
      for (const i of known.payload.cells) {
        if (seen[i] === undefined || seen[i] === value) continue;
        seen[i] = value;
        changed = true;
      }
      return changed ? withScene(slice, { ...scene, fog: { ...scene.fog, seen: seen.join('') } }) : slice;
    }
    case 'encounter/draw': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene) return slice;
      const { stroke } = known.payload;
      return withScene(slice, { ...scene, board: applyPatch(scene.board, { strokes: { [stroke.id]: stroke } }) });
    }
    case 'encounter/erase': {
      const scene = sceneOf(slice, known.payload.sceneId);
      const gone = known.payload.ids.filter((id) => scene?.board.strokes[id]);
      if (!scene || !gone.length) return slice;
      const strokes = Object.fromEntries(gone.map((id) => [id, null]));
      return withScene(slice, { ...scene, board: applyPatch(scene.board, { strokes }) });
    }

    case 'encounter/addTokens': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene || !known.payload.tokens.length) return slice;
      const tokens = { ...scene.tokens };
      for (const token of known.payload.tokens) tokens[token.id] = token;
      return withScene(slice, uncover({ ...scene, tokens }, slice.rules, state));
    }
    case 'encounter/removeTokens': {
      let next = slice;
      for (const id of known.payload.ids) {
        const scene = sceneWith(next, id);
        if (!scene) continue;
        const { [id]: _removed, ...tokens } = scene.tokens;
        const effects = Object.values(scene.effects).some((effect) => effect.attachedTo === id)
          ? Object.fromEntries(Object.entries(scene.effects).filter(([, effect]) => effect.attachedTo !== id))
          : scene.effects;
        next = withScene(next, { ...scene, tokens, effects });
      }
      return next;
    }
    case 'encounter/move':
      // A request. The authority turns it into 'encounter/moved'.
      return slice;
    case 'encounter/moved': {
      const { id, path, feet, diagonals, lift } = known.payload;
      const end = path[path.length - 1];
      const scene = sceneWith(slice, id);
      if (!end || !scene) return slice;
      const token = scene.tokens[id];
      const before = path[path.length - 2] ?? token;
      const counted = turnsOf(state).running;
      const moved: Token = {
        ...token,
        x: end.x,
        z: end.z,
        facing: before.x === end.x && before.z === end.z ? token.facing : round(facingTo(before, end)),
        turn: counted
          ? { ...token.turn, moved: token.turn.moved + feet, diagonals: (token.turn.diagonals ?? 0) + (diagonals ?? 0) }
          : token.turn,
      };
      if (lift !== undefined) {
        if (lift > 0) moved.lift = lift;
        else delete moved.lift;
      }
      const effects = carried(scene, id, end);
      return withScene(slice, uncover({ ...scene, tokens: { ...scene.tokens, [id]: moved }, effects }, slice.rules, state, { id, path }));
    }
    case 'encounter/place': {
      let next = slice;
      const touched = new Set<Id>();
      for (const place of known.payload.places) {
        const scene = sceneWith(next, place.id);
        if (!scene) continue;
        const token = { ...scene.tokens[place.id], x: place.x, z: place.z };
        if (place.facing !== undefined) token.facing = place.facing;
        if (place.lift !== undefined) {
          if (place.lift > 0) token.lift = place.lift;
          else delete token.lift;
        }
        touched.add(scene.id);
        next = withScene(next, {
          ...scene,
          tokens: { ...scene.tokens, [token.id]: token },
          effects: carried(scene, token.id, token),
        });
      }
      for (const id of touched) next = withScene(next, uncover(next.scenes[id], slice.rules, state));
      return next;
    }
    case 'encounter/face':
      return changeToken(slice, known.payload.id, (token) =>
        token.facing === known.payload.facing ? token : { ...token, facing: known.payload.facing },
      );
    case 'encounter/patchToken': {
      const next = changeToken(slice, known.payload.id, (token) => cleaned({ ...token, ...known.payload.patch, id: token.id }));
      const scene = sceneWith(next, known.payload.id);
      return scene && next !== slice ? withScene(next, uncover(scene, slice.rules, state)) : next;
    }
    case 'encounter/useTurn':
      return changeToken(slice, known.payload.id, (token) => ({ ...token, turn: { ...token.turn, ...known.payload.patch } }));

    case 'encounter/attack':
    case 'encounter/damage':
    case 'encounter/heal':
      // Requests. The authority turns them into new values and beats.
      return slice;
    case 'encounter/vitals':
      return changeToken(slice, known.payload.id, (token) => {
        const { vitals, status } = known.payload;
        const next = { ...token };
        // The numbers of a character live on its sheet.
        if (!token.characterId) next.vitals = { ...token.vitals, ...vitals };
        if (status && status !== token.status) {
          next.status = status;
          if (status === 'up') delete next.deathSaves;
          else delete next.concentration;
        }
        return next;
      });
    case 'encounter/condition': {
      const { id, condition, on } = known.payload;
      return changeToken(slice, id, (token) => {
        const conditions = { ...token.conditions };
        const timers = { ...token.timers };
        if (on) {
          conditions[condition.id] = condition;
          if (condition.until) timers[condition.id] = condition.until;
          else delete timers[condition.id];
        } else {
          delete conditions[condition.id];
          delete timers[condition.id];
        }
        // A character's conditions are on its sheet; the figure keeps only how long they last.
        return token.characterId ? { ...token, conditions, timers } : { ...token, conditions };
      });
    }
    case 'encounter/beats': {
      const scene = sceneOf(slice, known.payload.sceneId);
      return scene ? withScene(slice, addBeats(scene, known.payload.beats)) : slice;
    }

    case 'encounter/addEffect': {
      const scene = sceneOf(slice, known.payload.sceneId);
      if (!scene) return slice;
      const { effect } = known.payload;
      return withScene(slice, { ...scene, effects: { ...scene.effects, [effect.id]: effect } });
    }
    case 'encounter/patchEffect': {
      const scene = sceneWithEffect(slice, known.payload.id);
      if (!scene) return slice;
      const effect = { ...scene.effects[known.payload.id], ...known.payload.patch };
      return withScene(slice, { ...scene, effects: { ...scene.effects, [effect.id]: effect } });
    }
    case 'encounter/removeEffect': {
      const scene = sceneWithEffect(slice, known.payload.id);
      if (!scene) return slice;
      const { [known.payload.id]: _removed, ...effects } = scene.effects;
      return withScene(slice, { ...scene, effects });
    }
    default:
      return slice;
  }
}

/** Effects attached to a figure go where it goes. */
function carried(scene: Scene, tokenId: Id, to: { x: number; z: number }): Scene['effects'] {
  let effects = scene.effects;
  for (const effect of Object.values(scene.effects)) {
    if (effect.attachedTo === tokenId) effects = { ...effects, [effect.id]: { ...effect, x: to.x, z: to.z } };
  }
  return effects;
}

/** Drops keys that were set to undefined, because undefined doesn't survive JSON. */
function cleaned(token: Token): Token {
  for (const key of Object.keys(token) as (keyof Token)[]) if (token[key] === undefined) delete token[key];
  return token;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/* ------------------------------------------------------------ permissions */

const REACH = 1.8;
/** What players may change on their own figure. */
const OWN_PATCH = new Set(['deathSaves', 'concentration', 'light', 'lift', 'facing', 'aura']);

function nearOwnFigure(scene: Scene, state: SessionState, person: Viewer, p: { x: number; z: number }, reach = REACH): boolean {
  return Object.values(scene.tokens).some(
    (token) =>
      token.status === 'up' &&
      controls(state, person, token) &&
      Math.hypot(token.x - p.x, token.z - p.z) <= reach + token.size / 2,
  );
}

function canPerform(slice: EncounterState, actor: Viewer, action: SessionAction, state: SessionState): Verdict {
  if (actor.role === 'gm') return ALLOWED;
  const known = action as Known;
  const scene = shownScene(slice);
  if (!scene) return refuse('There is no board on the table yet.');
  const own = (id: Id): Verdict => {
    const token = scene.tokens[id];
    return token && controls(state, actor, token) ? ALLOWED : refuse('This figure belongs to someone else.');
  };
  switch (known.type) {
    case 'encounter/move': {
      const verdict = own(known.payload.id);
      if (!verdict.ok) return verdict;
      const token = scene.tokens[known.payload.id];
      if (token.status !== 'up') return refuse(`${token.name} is down and can't move.`);
      if (token.locked) return refuse(`The game master keeps ${token.name} in place.`);
      const turns = turnsOf(state);
      const active = activeEntry(turns);
      if (slice.rules.turnLock && turns.running && turns.mode === 'initiative' && active?.tokenId !== token.id)
        return refuse(`Wait for ${token.name}'s turn.`);
      return ALLOWED;
    }
    case 'encounter/addTokens': {
      // A player brings their own hero, once, onto the board that everybody sees.
      const { sceneId, tokens } = known.payload;
      if (sceneId && sceneId !== scene.id) return refuse('Only the game master can do that.');
      const present = new Set(Object.values(scene.tokens).map((token) => token.characterId));
      const mine = tokens.every((token) => token.kind === 'character' && token.side === 'party' && !scene.tokens[token.id] && token.characterId && charactersOf(state)[token.characterId]?.ownerId === actor.id && !present.has(token.characterId));
      return mine ? ALLOWED : refuse('You can only bring your own hero.');
    }
    case 'encounter/face':
    case 'encounter/useTurn':
    case 'encounter/condition':
      return own(known.payload.id);
    case 'encounter/patchToken':
      return Object.keys(known.payload.patch).every((key) => OWN_PATCH.has(key)) ? own(known.payload.id) : refuse('Only the game master can do that.');
    case 'encounter/attack':
      return own(known.payload.from);
    case 'encounter/damage': {
      if (!slice.rules.playerDamage) return refuse('The game master applies damage at this table.');
      if (known.payload.from) return own(known.payload.from);
      return known.payload.hits.every((hit) => own(hit.id).ok) ? ALLOWED : refuse('Pick the figure that deals the damage.');
    }
    case 'encounter/heal': {
      const friends = known.payload.ids.every((id) => {
        const token = scene.tokens[id];
        return token && (token.side === 'party' || token.side === 'ally' || controls(state, actor, token));
      });
      return friends ? ALLOWED : refuse('You can only heal friends.');
    }
    case 'encounter/door': {
      const wall = scene.board.walls[known.payload.edge];
      if (!wall?.opening || wall.secret || !OPENINGS[wall.opening].moves) return refuse('Nothing opens here.');
      if (wall.state === 'locked') return refuse('It is locked.');
      if (known.payload.state !== 'open' && known.payload.state !== 'closed') return refuse('Only the game master does that.');
      if (!nearOwnFigure(scene, state, actor, edgeMiddle(parseEdge(known.payload.edge)))) return refuse('Move next to the door first.');
      return ALLOWED;
    }
    case 'encounter/prop': {
      const prop = scene.board.props[known.payload.id];
      if (!prop || prop.hidden) return refuse('Nothing to use here.');
      const def = propDefOr(prop.kind);
      if (!def.states?.includes(known.payload.state) || def.group === 'traps') return refuse('Nothing to use here.');
      if (!nearOwnFigure(scene, state, actor, prop, REACH + def.radius)) return refuse('Move closer first.');
      return ALLOWED;
    }
    case 'encounter/draw':
      if (!slice.rules.playersDraw) return refuse('Drawing is for the game master at this table.');
      return known.payload.stroke.by === actor.id ? ALLOWED : refuse('Sign your own drawing.');
    case 'encounter/erase':
      return known.payload.ids.every((id) => scene.board.strokes[id]?.by === actor.id)
        ? ALLOWED
        : refuse('You can only wipe out your own drawing.');
    case 'encounter/addEffect':
      return known.payload.effect.byId === actor.id ? ALLOWED : refuse('Sign your own effect.');
    case 'encounter/patchEffect':
    case 'encounter/removeEffect':
      return scene.effects[known.payload.id]?.byId === actor.id ? ALLOWED : refuse('This effect belongs to someone else.');
    default:
      return refuse('Only the game master can do that.');
  }
}

export const encounterSlice: Slice<EncounterState> = {
  key: 'encounter',
  initial: () => NOTHING,
  reduce,
  redact: redactEncounter,
  canPerform,
};

export { characterOf };
