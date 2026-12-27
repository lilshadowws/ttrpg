/** What a creature could do next, for a game master who has five of them to run. */

import type { Ruleset } from '@/rules/types';
import { conditionsOf } from '../encounter/people';
import { boardProfile } from '../model/games';
import { defaultMode, isHostile, moveOptionsFor, movementLeft, reachOf } from '../model/movement';
import { canSeeToken } from '../model/sight';
import { turnsOf } from '../encounter/people';
import type { Id, Point, Token } from '../model/types';
import type { Deed } from './deeds';
import type { Now } from './now';
import { distanceWords, feetBetween } from './words';

export interface Suggestion {
  text: string;
  target?: Id;
  deed?: Deed;
  move?: Point;
}

const averageOf = (deed: Deed) => deed.damage.reduce((sum, spec) => sum + spec.modifier + spec.dice.reduce((all, die) => all + (die.count * (die.sides + 1)) / 2, 0), 0);

export function suggest(at: Now, token: Token, deeds: readonly Deed[], ruleset: Ruleset): Suggestion | null {
  const { scene, encounter, session } = at;
  if (token.status !== 'up' || !turnsOf(session).running) return null;
  const enemies = Object.values(scene.tokens)
    .filter((one) => one.status === 'up' && isHostile(token, one))
    .map((one) => ({ one, feet: feetBetween(scene, token, one, encounter.rules), seen: canSeeToken(scene, token, one) }))
    .sort((a, b) => Number(b.seen) - Number(a.seen) || a.feet - b.feet);
  if (!enemies.length) return null;
  const attacks = deeds.filter((deed) => (deed.attack || deed.damage.length) && !deed.heals && !deed.cost && !deed.area && deed.kind !== 'reaction');
  const spent = token.turn.action === true;
  if (!spent) {
    // Whoever is weakened already is the first choice among those in reach.
    const options = attacks.flatMap((deed) => enemies.filter(({ feet, seen }) => seen && feet <= (deed.reach ?? 5) + 0.5).map(({ one, feet }) => ({ deed, one, feet, worth: averageOf(deed) + (conditionsOf(session, one).length ? 2 : 0) - (deed.style !== 'melee' && feet <= 5 ? 4 : 0) })));
    const best = options.sort((a, b) => b.worth - a.worth || a.feet - b.feet)[0];
    if (best) return { text: `${best.deed.name} at ${best.one.name}`, target: best.one.id, deed: best.deed };
  }
  const { one, feet } = enemies[0];
  if (feet <= 5) return null;
  const mode = defaultMode(token);
  const profile = boardProfile(session.gameId);
  const budget = profile.movement === 'bands' ? (profile.freeMove?.feet ?? 30) : movementLeft(token, mode);
  if (budget < 5) return null;
  const reach = reachOf(scene, token, { ...moveOptionsFor(scene, token, encounter.rules, mode), budget });
  let best: { p: Point; far: number; cost: number } | null = null;
  for (const node of reach.nodes.values()) {
    if (node.pass || node.cost <= 0) continue;
    const far = Math.max(0, Math.hypot(node.x - one.x, node.z - one.z) - (token.size + one.size) / 2);
    if (!best || far < best.far - 0.05 || (Math.abs(far - best.far) <= 0.05 && node.cost < best.cost)) best = { p: { x: node.x, z: node.z }, far, cost: node.cost };
  }
  if (!best || best.far * scene.board.grid.cellFeet >= feet - 1) return null;
  return { text: `Move closer to ${one.name}, ${distanceWords(feet, ruleset)} away`, target: one.id, move: best.p };
}
