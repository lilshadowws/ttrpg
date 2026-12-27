/** Puts boards and creatures on the table of the running session. */

import { loadRuleset, withPacks } from '@/rules';
import type { SavedPack } from '@/core/game';
import { newId } from '@/core/ids';
import { dispatch, getSession, together } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import { collection } from '@/core/storage';
import type { Entity, Ruleset } from '@/rules/types';
import { shownScene } from '../encounter/people';
import { nextNumber, sceneFromBoard, startSpots, tokenFromEntity } from '../encounter/place';
import { facingTo, inside } from '../model/grid';
import { freeSpots, isHostile, moveOptionsFor, reachOf } from '../model/movement';
import { VOID } from '../model/terrain';
import type { Board, EncounterState, Id, Point, Scene, Side, Token } from '../model/types';
import { heroesFor } from '../play/party';
import { resetBoardUi } from '../play/ui';

/** The rules with everything this person added to them. Screens that have a ruleset already pass it along instead. */
async function rulesetFor(gameId: string): Promise<Ruleset> {
  const [base, packs] = await Promise.all([loadRuleset(gameId), collection<SavedPack>('packs').list()]);
  const mine = packs.filter((pack) => pack.gameId === gameId && pack.enabled !== false);
  return mine.length ? withPacks(base, mine) : base;
}

const entitiesOf = (ruleset: Ruleset) => new Map<string, Entity>(ruleset.entities.map((entity) => [entity.id, entity]));

function encounterNow(): EncounterState | null {
  const session = getSession();
  return session?.slices.encounter === undefined || !session ? null : sliceOf(session, 'encounter');
}

export interface PutOptions {
  /** Shows it to the players at once. Default true. */
  show?: boolean;
  /** Brings the heroes along. Default true. */
  heroes?: boolean;
  ruleset?: Ruleset;
}

/** Puts a board on the table, with its planned creatures and the heroes at its start. Resolves to the id of the scene. */
export async function putOnTable(board: Board, { show = true, heroes = true, ruleset: known }: PutOptions = {}): Promise<Id | null> {
  const session = getSession();
  if (!session) return null;
  const ruleset = known ?? (await rulesetFor(session.gameId));
  const scene = sceneFromBoard(board, entitiesOf(ruleset));
  if (heroes) {
    const party = Object.values(sliceOf(session, 'characters')).map((entry) => entry.character);
    for (const token of heroesFor(scene, party, ruleset, latestFigures(encounterNow()))) scene.tokens[token.id] = token;
  }
  const answer = await dispatch({ type: 'encounter/addScene', payload: { scene, show } });
  if (!answer.ok) return null;
  // The game master looks at it at once, also when nobody else does yet.
  resetBoardUi({ sceneId: show ? null : scene.id });
  return scene.id;
}

/** The figure each hero has now, so that a light or a mount comes along to the next scene. */
export function latestFigures(encounter: EncounterState | null): Map<Id, Token> {
  const found = new Map<Id, Token>();
  if (!encounter) return found;
  const scenes = Object.values(encounter.scenes).sort((a, b) => Number(a.id === encounter.activeId) - Number(b.id === encounter.activeId) || a.addedAt - b.addedAt);
  for (const scene of scenes) for (const token of Object.values(scene.tokens)) if (token.characterId) found.set(token.characterId, token);
  return found;
}

/** Everyone in the party comes to this scene: those who are here go to the start, the others are added. */
export async function bringEveryone(sceneId: Id, known?: Ruleset): Promise<void> {
  const session = getSession();
  const encounter = encounterNow();
  const scene = encounter?.scenes[sceneId];
  if (!session || !encounter || !scene) return;
  const ruleset = known ?? (await rulesetFor(session.gameId));
  const here = Object.values(scene.tokens).filter((token) => token.kind === 'character' && token.status !== 'dead');
  const present = new Set(here.map((token) => token.characterId));
  const party = Object.values(sliceOf(session, 'characters')).map((entry) => entry.character);
  await together(async () => {
    const bare: Scene = { ...scene, tokens: Object.fromEntries(Object.entries(scene.tokens).filter(([, token]) => !here.includes(token))) };
    const spots = startSpots(bare, here.length);
    if (here.length) await dispatch({ type: 'encounter/place', payload: { places: here.slice(0, spots.length).map((token, i) => ({ id: token.id, ...spots[i] })) } });
    const taken = encounterNow()?.scenes[sceneId] ?? scene;
    const tokens = heroesFor(taken, party.filter((hero) => !present.has(hero.id)), ruleset, latestFigures(encounter));
    if (tokens.length) await dispatch({ type: 'encounter/addTokens', payload: { sceneId, tokens } });
  });
}

/* --------------------------------------------------------------- creatures */

export interface FoeOrder {
  entity: string;
  count?: number;
  name?: string;
}

export interface FoeOptions {
  /** The scene on the table when left out. */
  sceneId?: Id;
  side?: Side;
  /** Only the game master sees them at first. */
  hidden?: boolean;
  /** Where they stand. Left out: a good distance away from the heroes. */
  at?: Point;
  /** Saves loading it, for screens that have it already. */
  ruleset?: Ruleset;
}

/**
 * Puts creatures on the open board, by the ids of the game's entities. They get free squares close to each other
 * and look at the heroes. Resolves to the ids of the new figures.
 */
export async function addFoes(orders: readonly (string | FoeOrder)[], options: FoeOptions = {}): Promise<Id[]> {
  const session = getSession();
  const encounter = encounterNow();
  const scene = encounter && (options.sceneId ? encounter.scenes[options.sceneId] : shownScene(encounter));
  if (!session || !encounter || !scene) return [];
  const entities = entitiesOf(options.ruleset ?? (await rulesetFor(session.gameId)));
  const side = options.side ?? 'foe';
  const work: Scene = { ...scene, tokens: { ...scene.tokens } };
  const middle = options.at ?? friendsOf(work, side) ?? meetingPoint(work, encounter, side);
  const made: Token[] = [];
  const heroes = Object.values(work.tokens).filter((token) => isHostile(token, { side }));
  // Large ones first: they need the room.
  const list = orders
    .map((order) => (typeof order === 'string' ? { entity: order } : order) as FoeOrder)
    .flatMap((order) => {
      const entity = entities.get(order.entity);
      return entity ? [{ entity, count: Math.max(1, Math.min(60, order.count ?? 1)), name: order.name }] : [];
    })
    .sort((a, b) => b.entity.squares - a.entity.squares);
  for (const { entity, count, name } of list) {
    for (let i = 0; i < count; i++) {
      const first = nextNumber(Object.values(work.tokens), entity.id);
      const token = tokenFromEntity(entity, middle, { side, hidden: options.hidden, ...(name ? { name: count > 1 ? `${name} ${i + 1}` : name } : count > 1 || first > 1 ? { number: first } : {}) });
      const spot = freeSpots(work, middle, token.size, 1)[0];
      if (!spot) break;
      Object.assign(token, spot);
      const near = heroes.reduce<Token | null>((best, one) => (!best || Math.hypot(one.x - token.x, one.z - token.z) < Math.hypot(best.x - token.x, best.z - token.z) ? one : best), null);
      if (near) token.facing = facingTo(token, near);
      work.tokens[token.id] = token;
      made.push(token);
    }
  }
  if (!made.length) return [];
  const answer = await dispatch({ type: 'encounter/addTokens', payload: { sceneId: scene.id, tokens: made } });
  return answer.ok ? made.map((token) => token.id) : [];
}

/** Where the last ones of this side were put, so that a group grows in one place. */
function friendsOf(scene: Scene, side: Side): Point | null {
  const last = Object.values(scene.tokens)
    .filter((token) => token.side === side && token.kind === 'creature' && token.status === 'up')
    .reduce<Token | null>((best, token) => (!best || token.addedAt > best.addedAt ? token : best), null);
  return last && Date.now() - last.addedAt < 120_000 ? { x: last.x, z: last.z } : null;
}

/** A place that the heroes can walk to, about one long move away, with room around it. */
function meetingPoint(scene: Scene, encounter: EncounterState, side: Side): Point {
  const { board } = scene;
  const heroes = Object.values(scene.tokens).filter((token) => isHostile(token, { side }) && token.status === 'up');
  const centre = { x: board.width / 2, z: board.depth / 2 };
  if (!heroes.length) return openGround(board, centre);
  const from = heroes[0];
  const reach = reachOf(scene, from, { ...moveOptionsFor(scene, from, encounter.rules, 'walk'), budget: 90 });
  const wanted = [...reach.nodes.values()].filter((node) => !node.pass && node.cost >= 30 && node.cost <= 65);
  if (!wanted.length) return openGround(board, centre);
  let best = wanted[0];
  let most = -1;
  for (const node of wanted) {
    let room = 0;
    for (const other of wanted) if (Math.abs(other.x - node.x) <= 2 && Math.abs(other.z - node.z) <= 2) room++;
    const score = room - Math.abs(node.cost - 45) * 0.12 - Math.hypot(node.x - centre.x, node.z - centre.z) * 0.15;
    if (score > most) {
      most = score;
      best = node;
    }
  }
  return { x: best.x, z: best.z };
}

function openGround(board: Board, from: Point): Point {
  let best = from;
  let least = Infinity;
  for (let z = 0; z < board.depth; z++)
    for (let x = 0; x < board.width; x++) {
      if (!inside(board, x, z) || board.ground[z * board.width + x] === VOID) continue;
      const far = Math.hypot(x + 0.5 - from.x, z + 0.5 - from.z);
      if (far < least) {
        least = far;
        best = { x: x + 0.5, z: z + 0.5 };
      }
    }
  return best;
}

/** Keeps the board of a scene, with its creatures, among the own boards. */
export function boardOfScene(scene: Scene): Board {
  const now = Date.now();
  const roster = Object.fromEntries(
    Object.values(scene.tokens)
      .filter((token) => token.entityId && token.status !== 'dead')
      .map((token) => {
        const id = newId();
        return [id, { id, entityId: token.entityId!, name: token.name, x: token.x, z: token.z, facing: token.facing, side: token.side, ...(token.visibility === 'gm' ? { hidden: true } : {}), ...(token.notes ? { notes: token.notes } : {}) }];
      }),
  );
  return { ...scene.board, id: newId(), name: scene.name, roster, strokes: {}, createdAt: now, updatedAt: now };
}
