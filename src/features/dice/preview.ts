/** The dice of a roll that has not been made yet, best side up. */
import type { RollRequest } from '@/core/dice/types';
import type { CollectionLook } from './design/clean';
import { trayDice, type TrayDie } from './design/collection';
import { resolveRequest, type DiceRules } from './engine/resolve';

const best = { die: (sides: number) => sides };

export function previewDice(request: RollRequest, look: CollectionLook, rules: DiceRules): TrayDie[] {
  try {
    const { dice } = resolveRequest(request, { rng: best, rules, seed: 1, at: 0 });
    return trayDice(look, dice.filter((d) => d.wave === 0));
  } catch {
    return [];
  }
}
