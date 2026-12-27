/** Where props stand and which space they take. Shared by movement, sight and drawing. */

import { groundY } from './board';
import { propDefOr, type PropDef } from './catalog';
import type { Board, LightSpec, Point, Prop } from './types';

/** Turns a point around the origin by an angle around the vertical axis. */
export function turn(p: Point, angle: number): Point {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c + p.z * s, z: -p.x * s + p.z * c };
}

/** A point on the board in the prop's own, unturned space. */
export function toPropSpace(prop: Prop, p: Point): Point {
  return turn({ x: p.x - prop.x, z: p.z - prop.z }, -prop.rot);
}

/** Whether a point lies within the prop's space, grown by `margin` cells. */
export function propCovers(prop: Prop, def: PropDef, p: Point, margin = 0): boolean {
  if (def.box) {
    const q = toPropSpace(prop, p);
    return (
      Math.abs(q.x) <= (def.box[0] / 2) * prop.scale + margin &&
      Math.abs(q.z) <= (def.box[1] / 2) * prop.scale + margin
    );
  }
  return Math.hypot(p.x - prop.x, p.z - prop.z) <= def.radius * prop.scale + margin;
}

/** Largest distance from the middle of the prop to its rim, in cells. */
export function propReach(prop: Prop, def: PropDef): number {
  return (def.box ? Math.hypot(def.box[0], def.box[1]) / 2 : def.radius) * prop.scale;
}

/** Height of the foot of a prop, in units. */
export function propY(board: Board, prop: Prop): number {
  const def = propDefOr(prop.kind);
  const lift = prop.y ?? 0;
  if (!def.span || !def.box) return groundY(board, prop) + lift;
  // A bridge rests on both banks, however deep the river is.
  const half = (def.box[1] / 2) * prop.scale - 0.1;
  const ends = [half, -half].map((d) => {
    const q = turn({ x: 0, z: d }, prop.rot);
    return groundY(board, { x: prop.x + q.x, z: prop.z + q.z });
  });
  return Math.max(...ends) + lift;
}

/** Height a figure stands at here: the ground, or the top of a bridge or stair. */
export function surfaceY(board: Board, p: Point): number {
  let y = groundY(board, p);
  for (const deck of decksOf(board)) {
    if (propCovers(deck.prop, deck.def, p, 0.05)) y = Math.max(y, deck.top);
  }
  return y;
}

interface Deck {
  prop: Prop;
  def: PropDef;
  top: number;
}

const deckCache = new WeakMap<Board, Deck[]>();

/** Every prop on the board that figures can stand on. */
export function decksOf(board: Board): Deck[] {
  let decks = deckCache.get(board);
  if (!decks) {
    decks = [];
    for (const prop of Object.values(board.props)) {
      const def = propDefOr(prop.kind);
      if (def.deck !== undefined) decks.push({ prop, def, top: propY(board, prop) + def.deck * prop.scale });
    }
    deckCache.set(board, decks);
  }
  return decks;
}

const DARK_STATES = new Set(['out', 'closed', 'dormant', 'armed', 'broken', 'covered']);

/** The light a prop gives now, or undefined when it is out. */
export function propLight(prop: Prop): LightSpec | undefined {
  const def = propDefOr(prop.kind);
  if (!def.light) return undefined;
  const state = prop.state ?? def.states?.[0];
  if (state && DARK_STATES.has(state)) return undefined;
  const { light } = def;
  return prop.scale === 1 ? light : { ...light, y: (light.y ?? 0.5) * prop.scale };
}
