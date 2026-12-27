/**
 * Requests that the authority works out: walking, hitting, healing, conditions. Each turns into the plain
 * changes that follow from it, plus a line in the log, as one step that can be undone.
 */

import { newId } from '@/core/ids';
import { registerIntentResolver, sliceOf } from '@/core/session/engine';
import type { LogEntry } from '@/core/session/slices/log';
import type { ActionInput, IntentResolver, SessionAction, SessionState, Verdict, Visibility } from '@/core/session/types';
import { refuse, ALLOWED } from '@/core/session/types';
import { gmOf, viewerOf } from '@/core/session/visibility';
import { boardProfile } from '../model/games';
import { moveOptionsFor, opportunities, reachOf } from '../model/movement';
import type { Beat, EncounterState, Id, MoveMode, Scene, Token } from '../model/types';
import type { EncounterActions } from './actions';
import { applyHeal, applyHit, healthVital, vitalOf } from './health';
import { characterOf, sceneWith, turnsOf, valuesOf } from './people';
import { encounterSlice } from './slice';

type Payload<T extends keyof EncounterActions> = EncounterActions[T];

const encounterOf = (state: SessionState): EncounterState => sliceOf(state, 'encounter');

/* -------------------------------------------------------------------- log */

function line(state: SessionState, action: SessionAction, about: Token, text: string, visibility?: Visibility): ActionInput {
  const owner = characterOf(state, about)?.ownerId ?? about.controllers?.[0] ?? gmOf(state)?.id ?? action.actorId;
  const entry: LogEntry = {
    id: newId(),
    at: action.at,
    kind: 'event',
    byId: owner,
    name: about.name,
    text,
    visibility: visibility ?? about.visibility ?? 'all',
  };
  const color = characterOf(state, about)?.character.color ?? about.color;
  if (color) entry.color = color;
  return { type: 'log/add', payload: { entry } };
}

/** The narrower of two circles of people, so a line never gives away a hidden figure. */
function both(a: Visibility | undefined, b: Visibility | undefined): Visibility {
  if (a === 'gm' || b === 'gm') return 'gm';
  if (Array.isArray(a) && Array.isArray(b)) return a.filter((id) => b.includes(id));
  return Array.isArray(a) ? a : Array.isArray(b) ? b : 'all';
}

/* ------------------------------------------------------------------- moves */

export interface Route {
  path: { x: number; z: number }[];
  feet: number;
  diagonals: number;
}

/** The way a figure would take, or why it can't. Also used to preview a move. */
export function planMove(
  state: SessionState,
  scene: Scene,
  token: Token,
  to: { x: number; z: number },
  mode: MoveMode | undefined,
  limited: boolean,
): Route | Verdict {
  const { rules } = encounterOf(state);
  const options = moveOptionsFor(scene, token, rules, mode);
  const counted = limited && rules.limitMoves && turnsOf(state).running;
  const reach = reachOf(scene, token, { ...options, budget: counted ? options.budget : Infinity });
  const node = reach.at(to);
  if (node) {
    const path = reach.path(node);
    let diagonals = 0;
    for (let i = 1; i < path.length; i++) if (path[i].x !== path[i - 1].x && path[i].z !== path[i - 1].z) diagonals++;
    return { path, feet: Math.round(node.cost), diagonals };
  }
  if (counted) {
    const far = reachOf(scene, token, { ...options, budget: Infinity }).at(to);
    if (far)
      return refuse(
        `That takes ${Math.round(far.cost)} feet, and ${token.name} has ${Math.round(options.budget)} feet left.`,
      );
  }
  return refuse('Something is in the way.');
}

const isVerdict = (value: Route | Verdict): value is Verdict => 'ok' in value;

const resolveMove: IntentResolver = (action, state) => {
  const { id, to, mode, lift } = action.payload as Payload<'encounter/move'>;
  const slice = encounterOf(state);
  const scene = sceneWith(slice, id);
  if (!scene) return refuse('This figure is not on the board.');
  const token = scene.tokens[id];
  const actor = viewerOf(state, action.actorId);
  const route = planMove(state, scene, token, to, mode, actor.role !== 'gm');
  if (isVerdict(route)) {
    // The game master can always put a figure where the story needs it.
    if (actor.role === 'gm') return { type: 'encounter/place', payload: { places: [{ id, x: to.x, z: to.z }] } };
    return route;
  }
  const steps: ActionInput[] = [
    { type: 'encounter/moved', payload: { id, ...route, ...(lift === undefined ? {} : { lift }) } },
  ];
  if (slice.rules.opportunityAttacks && boardProfile(state.gameId).opportunityAttacks && turnsOf(state).running) {
    for (const other of opportunities(scene, token, route.path, slice.rules)) {
      steps.push(
        line(
          state,
          action,
          other,
          `can strike at ${token.name}, who leaves its reach. That uses its reaction.`,
          both(other.visibility, token.visibility),
        ),
      );
    }
  }
  return steps;
};

/* ------------------------------------------------------------------ attacks */

const resolveAttack: IntentResolver = (action, state) => {
  const attack = action.payload as Payload<'encounter/attack'>;
  const scene = sceneWith(encounterOf(state), attack.from);
  const from = scene?.tokens[attack.from];
  if (!scene || !from) return refuse('This figure is not on the board.');
  const beats: Beat[] = [];
  const steps: ActionInput[] = [];
  for (const id of attack.to) {
    const target = scene.tokens[id];
    if (!target) continue;
    const defence = target.stats.defence?.value;
    const result =
      attack.result ??
      (attack.total === undefined || defence === undefined ? 'hit' : attack.total >= defence ? 'hit' : 'miss');
    beats.push({
      id: newId(),
      kind: 'attack',
      from: from.id,
      to: id,
      style: attack.style,
      ...(attack.type ? { type: attack.type } : {}),
      result,
      at: action.at,
    });
    const words = { hit: 'hits', miss: 'misses', crit: 'lands a critical hit on' }[result];
    steps.push(line(state, action, from, `${words} ${target.name} with ${attack.name}.`, both(from.visibility, target.visibility)));
  }
  if (!beats.length) return refuse('Pick a target first.');
  return [{ type: 'encounter/beats', payload: { sceneId: scene.id, beats } }, ...steps];
};

/* ------------------------------------------------------- damage and healing */

/** "Hit Points" as one: "Hit Point". */
const singular = (label: string) => label.replace(/s$/, '');

/** New values for a figure, on its sheet or on the board. */
function writeValues(token: Token, vitals: Record<string, number>, status: Token['status']): ActionInput[] {
  const steps: ActionInput[] = [];
  if (token.characterId && Object.keys(vitals).length)
    steps.push({ type: 'characters/sheet', payload: { id: token.characterId, patch: { vitals } } });
  if (!token.characterId || status !== token.status)
    steps.push({ type: 'encounter/vitals', payload: { id: token.id, vitals: token.characterId ? {} : vitals, status } });
  return steps;
}

const resolveDamage: IntentResolver = (action, state) => {
  const { hits, from, label } = action.payload as Payload<'encounter/damage'>;
  const slice = encounterOf(state);
  const steps: ActionInput[] = [];
  const beats = new Map<Id, Beat[]>();
  const profile = boardProfile(state.gameId);
  const turns = turnsOf(state);
  for (const hit of hits) {
    const scene = sceneWith(slice, hit.id);
    const token = scene?.tokens[hit.id];
    if (!scene || !token || token.status === 'dead') continue;
    const values = valuesOf(state, token);
    const result = applyHit(token.stats, values, hit);
    const hp = healthVital(token.stats);
    const hasHealth = hp !== undefined;
    const status: Token['status'] = result.falls ? (token.kind === 'character' ? 'down' : 'dead') : token.status;
    steps.push(...writeValues(token, result.vitals, status));
    const list = beats.get(scene.id) ?? [];
    list.push({
      id: newId(),
      kind: 'damage',
      ...(from ? { from } : {}),
      to: token.id,
      ...(hit.type ? { type: hit.type } : {}),
      amount: hasHealth ? result.lost : hit.amount,
      at: action.at,
    });
    if (status !== token.status) list.push({ id: newId(), kind: 'fall', to: token.id, at: action.at });
    beats.set(scene.id, list);

    const marks = hp?.style === 'damage';
    const why = result.because.length ? ` (${result.because.join(', ')})` : '';
    const source = label ? ` from ${label}` : '';
    const what = marks
      ? `marks ${result.lost} ${result.lost === 1 ? singular(hp.label) : hp.label}${source}${why}.`
      : `takes ${hasHealth ? result.lost : hit.amount} ${hit.type ? `${hit.type} ` : ''}damage${source}${why}.`;
    steps.push(line(state, action, token, what));
    if (status !== token.status) {
      steps.push(line(state, action, token, status === 'dead' ? 'is defeated.' : 'goes down.'));
      const entry = turns.order.find((e) => e.tokenId === token.id);
      if (status === 'dead' && entry) steps.push({ type: 'turns/remove', payload: { id: entry.id } });
    } else if (token.status === 'down' && result.lost === 0 && hit.amount > 0 && profile.deathSaves) {
      steps.push(line(state, action, token, 'is hit while down, which counts as a failed death save.'));
    } else if (profile.concentration && token.concentration && result.lost > 0) {
      const target = Math.max(10, Math.floor(result.lost / 2));
      steps.push(
        line(state, action, token, `must make a Constitution save of ${target} to keep ${token.concentration} going.`),
      );
    }
  }
  if (!steps.length) return refuse('Pick a target first.');
  for (const [sceneId, list] of beats) steps.unshift({ type: 'encounter/beats', payload: { sceneId, beats: list } });
  return steps;
};

const resolveHeal: IntentResolver = (action, state) => {
  const { ids, amount, vital, label } = action.payload as Payload<'encounter/heal'>;
  const slice = encounterOf(state);
  const steps: ActionInput[] = [];
  const beats = new Map<Id, Beat[]>();
  for (const id of ids) {
    const scene = sceneWith(slice, id);
    const token = scene?.tokens[id];
    if (!scene || !token) continue;
    const health = healthVital(token.stats);
    const def = vital ? vitalOf(token.stats, vital) : health;
    if (!def) continue;
    const { vitals, gained } = applyHeal(token.stats, valuesOf(state, token), amount, vital);
    const rises = def === health && gained > 0 && token.status !== 'up';
    if (!gained && !rises) {
      steps.push(line(state, action, token, `already has all ${def.label}.`));
      continue;
    }
    steps.push(...writeValues(token, vitals, rises ? 'up' : token.status));
    const list = beats.get(scene.id) ?? [];
    list.push({ id: newId(), kind: 'heal', to: id, amount: gained, at: action.at });
    if (rises) list.push({ id: newId(), kind: 'rise', to: id, at: action.at });
    beats.set(scene.id, list);
    const source = label ? ` from ${label}` : '';
    const what =
      def.style === 'damage'
        ? `clears ${gained} ${gained === 1 ? singular(def.label) : def.label}${source}.`
        : `gets back ${gained} ${gained === 1 ? singular(def.label) : def.label}${source}.`;
    steps.push(line(state, action, token, what));
    if (rises) steps.push(line(state, action, token, 'is back on their feet.'));
  }
  if (!steps.length) return refuse('Pick who to heal first.');
  for (const [sceneId, list] of beats) steps.unshift({ type: 'encounter/beats', payload: { sceneId, beats: list } });
  return steps;
};

/* --------------------------------------------------------------- conditions */

const resolveCondition: IntentResolver = (action, state) => {
  const { id, condition, on } = action.payload as Payload<'encounter/condition'>;
  const scene = sceneWith(encounterOf(state), id);
  const token = scene?.tokens[id];
  if (!token) return refuse('This figure is not on the board.');
  const steps: ActionInput[] = [{ type: action.type, payload: action.payload, id: action.id }];
  const character = characterOf(state, token);
  if (character) {
    const others = character.character.sheet.conditions.filter((entry) => entry.id !== condition.id);
    const conditions = on
      ? [...others, { id: condition.id, ...(condition.level === undefined ? {} : { level: condition.level }) }]
      : others;
    steps.push({ type: 'characters/sheet', payload: { id: character.character.id, patch: { conditions } } });
  }
  const level = condition.level && condition.level > 1 ? ` ${condition.level}` : '';
  steps.push(line(state, action, token, on ? `is now ${condition.name}${level}.` : `is no longer ${condition.name}.`));
  return steps;
};

/* -------------------------------------------------------------------- turns */

/** Ends conditions of characters whose time is up, and says when a new round begins. */
const resolveTurn: IntentResolver = (action, state) => {
  const before = encounterOf(state);
  const after = encounterSlice.reduce(before, action, state);
  const steps: ActionInput[] = [{ type: action.type, payload: action.payload, id: action.id }];
  if (after === before) return undefined;
  for (const scene of Object.values(before.scenes)) {
    for (const token of Object.values(scene.tokens)) {
      if (!token.characterId || !token.timers) continue;
      const left = after.scenes[scene.id]?.tokens[token.id]?.timers ?? {};
      const over = Object.keys(token.timers).filter((id) => !left[id]);
      if (!over.length) continue;
      const character = characterOf(state, token);
      if (!character) continue;
      const conditions = character.character.sheet.conditions.filter((entry) => !over.includes(entry.id));
      steps.push({ type: 'characters/sheet', payload: { id: token.characterId, patch: { conditions } } });
      for (const id of over)
        steps.push(line(state, action, token, `is no longer ${token.conditions[id]?.name ?? id}.`));
    }
  }
  return steps.length > 1 ? steps : undefined;
};

const resolveRemove: IntentResolver = (action, state) => {
  const { ids } = action.payload as Payload<'encounter/removeTokens'>;
  const entries = turnsOf(state).order.filter((entry) => entry.tokenId && ids.includes(entry.tokenId));
  if (!entries.length) return undefined;
  return [
    { type: action.type, payload: action.payload, id: action.id },
    ...entries.map((entry) => ({ type: 'turns/remove', payload: { id: entry.id } })),
  ];
};

const resolveDoor: IntentResolver = (action, state) => {
  const { edge, sceneId, state: next } = action.payload as Payload<'encounter/door'>;
  const slice = encounterOf(state);
  const scene = sceneId ? slice.scenes[sceneId] : slice.activeId ? slice.scenes[slice.activeId] : undefined;
  if (!scene?.board.walls[edge]?.opening) return refuse('Nothing opens here.');
  return scene.board.walls[edge].state === next ? ALLOWED : undefined;
};

let registered = false;

/** Called once from the list of session slices. */
export function registerEncounterIntents() {
  if (registered) return;
  registered = true;
  registerIntentResolver('encounter/move', resolveMove);
  registerIntentResolver('encounter/attack', resolveAttack);
  registerIntentResolver('encounter/damage', resolveDamage);
  registerIntentResolver('encounter/heal', resolveHeal);
  registerIntentResolver('encounter/condition', resolveCondition);
  registerIntentResolver('encounter/removeTokens', resolveRemove);
  registerIntentResolver('encounter/door', resolveDoor);
  registerIntentResolver('turns/next', resolveTurn);
  registerIntentResolver('turns/focus', resolveTurn);
}
