import type { RolledDie } from '@/core/dice';
import { gameMeta } from '@/core/game';
import type { CollectionLook } from '../../design/clean';
import { designFor, trayDie, type TrayDie } from '../../design/collection';
import type { DieDesign } from '../../design/types';

/** A die that can look different from the rest of the set. */
export interface Scope {
  /** 'all', or the slot in the collection. */
  id: string;
  label: string;
  sides: number;
  role?: string;
}

const SIZES: Scope[] = [
  { id: 'd4', label: 'd4', sides: 4 },
  { id: 'd6', label: 'd6', sides: 6 },
  { id: 'd8', label: 'd8', sides: 8 },
  { id: 'd10', label: 'd10', sides: 10 },
  { id: 'tens', label: 'Tens', sides: 10, role: 'tens' },
  { id: 'd12', label: 'd12', sides: 12 },
  { id: 'd20', label: 'd20', sides: 20 },
];
const BALL: Scope = { id: 'd100', label: 'd100', sides: 100 };
const COIN: Scope = { id: 'd2', label: 'Coin', sides: 2 };
const PARTS: Scope[] = [
  { id: 'hope', label: 'Hope', sides: 12, role: 'hope' },
  { id: 'fear', label: 'Fear', sides: 12, role: 'fear' },
  { id: 'advantage', label: 'Advantage', sides: 6, role: 'advantage' },
  { id: 'disadvantage', label: 'Disadvantage', sides: 6, role: 'disadvantage' },
];

/** The dice of a set that make sense in this game, and those that the set changes already. */
export function scopesFor(look: CollectionLook, gameId: string): Scope[] {
  const duality = gameId === 'daggerheart' || PARTS.some((p) => look.slots[p.id]);
  const coin = (gameMeta(gameId)?.dice ?? []).includes('d2') || look.slots.d2 !== undefined || gameId === 'freeform';
  const sizes = SIZES.filter((s) => s.id !== 'tens' || look.percentile === 'pair');
  return [...(coin ? [COIN] : []), ...sizes, ...(look.percentile === 'ball' ? [BALL] : []), ...(duality ? PARTS : [])];
}

export const designOf = (look: CollectionLook, scope: Scope | null): DieDesign => (scope ? designFor(look, scope.sides, scope.role) : look.design);

/** A die of the scope for the stage, showing a value. Its id leads back to the scope. */
export function sampleOf(look: CollectionLook, scope: Scope, value = scope.sides): TrayDie {
  const die: RolledDie = { id: scope.id, sides: scope.sides, value: scope.role === 'tens' ? (value % 10) * 10 : value, natural: value, kept: true, sign: 1, wave: 0, ...(scope.role ? { role: scope.role } : {}) };
  return trayDie(look, die);
}
