import type { DiceGroup, RollSpec } from '@/rules/types';
import { newId } from '../ids';
import { randomSeed, rollDie } from '../random';
import type { DiceApi, RolledDie, RollKind, RollRequest, RollResult } from './types';

export type {
  DiceApi,
  RolledDie,
  RollEffect,
  RollKind,
  RollKindOption,
  RollLook,
  RollModifier,
  RollOutcome,
  RollRequest,
  RollResult,
} from './types';

/**
 * How everything in the app rolls dice:
 *
 *   const result = await requestRoll({ gameId, kind: 'formula', label: 'Fall damage', formula: '3d6' });
 *   const result = await requestSpec(attack.damage, { actorId, playerId });   // a RollSpec from the rules
 *
 * The dice feature registers itself with registerDice(). Until it is loaded, a plain roller without
 * 3D dice answers, so callers never have to check.
 */
let api: DiceApi | null = null;
let loader: (() => Promise<DiceApi>) | null = null;
let loading: Promise<DiceApi> | null = null;

/** Called by the dice feature. `load` runs the first time someone rolls. */
export function registerDice(load: () => Promise<DiceApi>) {
  loader = load;
}

async function dice(): Promise<DiceApi> {
  if (api) return api;
  if (!loader) return plainDice;
  loading ??= loader();
  try {
    api = await loading;
    return api;
  } catch (error) {
    console.error('The 3D dice could not load, so rolls are plain numbers for now', error);
    loading = null;
    return plainDice;
  }
}

/** The dice engine, once it is loaded. Loads it when needed. */
export const loadDice = dice;

/** Throws the dice on the tray and settles when they lie still. */
export async function requestRoll(request: RollRequest): Promise<RollResult> {
  return (await dice()).roll({ ...request, id: request.id ?? newId() });
}

/** Decides a roll without showing it, for example many goblins at once. */
export async function resolveRoll(request: RollRequest): Promise<RollResult> {
  return (await dice()).resolve({ ...request, id: request.id ?? newId() });
}

/** Plays a roll that was decided on another device. */
export async function showRoll(result: RollResult): Promise<void> {
  await (await dice()).show(result);
}

/** Every kind of roll a game knows, for building buttons. */
export async function rollKinds(gameId: string): Promise<RollKind[]> {
  const engine = await dice();
  await engine.prepare(gameId);
  return engine.kinds(gameId);
}

/** Loads the dice and the rules of a game ahead of time, so that the first roll starts at once. */
export async function prepareDice(gameId: string): Promise<void> {
  await (await dice()).prepare(gameId);
}

/** Dice groups from the rules as a formula: 4d6kh3 + 1d4. */
export function formulaOf(groups: readonly DiceGroup[]): string {
  let formula = '';
  for (const group of groups) {
    const sign = group.sign === -1 ? '-' : formula ? '+' : '';
    const keep = group.keep
      ? `k${group.keep.mode === 'lowest' ? 'l' : 'h'}${group.keep.count}`
      : '';
    formula += `${sign}${group.count}d${group.sides}${keep}`;
  }
  return formula || '0';
}

/** A roll prepared by the rules (a skill, an attack, a stat block) as a request for the dice. */
export function requestFromSpec(spec: RollSpec, extra: Partial<RollRequest> = {}): RollRequest {
  const parts = spec.parts?.filter((part) => part.value !== 0);
  const known = (parts ?? []).reduce((sum, part) => sum + part.value, 0);
  const modifiers = [...(parts ?? [])];
  if (known !== spec.modifier) modifiers.push({ label: 'Modifier', value: spec.modifier - known });
  return {
    gameId: spec.gameId,
    kind: spec.rollType === 'free' ? 'formula' : spec.rollType,
    label: spec.label,
    spec,
    formula: formulaOf(spec.dice),
    ...(modifiers.length ? { modifiers } : {}),
    ...(spec.target ? { target: spec.target.value } : {}),
    ...(spec.damageType ? { options: { damageType: spec.damageType } } : {}),
    ...extra,
  };
}

export function requestSpec(spec: RollSpec, extra: Partial<RollRequest> = {}): Promise<RollResult> {
  return requestRoll(requestFromSpec(spec, extra));
}

/* ------------------------------------------------------------- plain dice */

const TERM = /([+-]?)\s*(\d*)d(\d+)(?:k([hl])(\d+))?|([+-]?)\s*(\d+)/gi;

/** Rolls "2d6+3", "4d6kh3" and the like with fair random numbers and no 3D. */
export function rollPlain(request: RollRequest): RollResult {
  const formula = request.formula ?? '1d20';
  const rolled: RolledDie[] = [];
  const words: string[] = [];
  let total = 0;
  for (const match of formula.matchAll(TERM)) {
    if (match[3] !== undefined) {
      const sign = match[1] === '-' ? -1 : 1;
      const count = Math.min(200, Number(match[2] || '1'));
      const sides = Math.max(1, Number(match[3]));
      const group: RolledDie[] = Array.from({ length: count }, () => ({
        id: newId(8),
        sides,
        value: rollDie(sides),
        kept: true,
        sign,
        wave: 0,
      }));
      if (match[4]) {
        const keep = Number(match[5]);
        const order = [...group].sort((a, b) =>
          match[4].toLowerCase() === 'h' ? b.value - a.value : a.value - b.value,
        );
        for (const die of order.slice(keep)) {
          die.kept = false;
          die.marks = ['dropped'];
        }
      }
      rolled.push(...group);
      const sum = group.reduce((value, die) => value + (die.kept ? die.value : 0), 0) * sign;
      total += sum;
      words.push(`${group.map((die) => (die.kept ? die.value : `(${die.value})`)).join(' + ')}`);
    } else if (match[7] !== undefined) {
      const value = Number(match[7]) * (match[6] === '-' ? -1 : 1);
      total += value;
      words.push(String(value));
    }
  }
  for (const modifier of request.modifiers ?? []) {
    total += modifier.value;
    words.push(`${modifier.value} ${modifier.label}`);
  }
  const success = request.target === undefined ? undefined : total >= request.target;
  return {
    v: 1,
    id: request.id ?? newId(),
    request,
    formula,
    dice: rolled,
    total,
    breakdown: words.join(' + '),
    outcome: {
      key: success === undefined ? 'total' : success ? 'success' : 'failure',
      ...(success === undefined ? {} : { success, margin: total - (request.target ?? 0) }),
      title: success === undefined ? String(total) : success ? 'Success' : 'Failure',
      tone: success === undefined ? 'neutral' : success ? 'good' : 'bad',
      effects: [],
    },
    seed: randomSeed(),
    at: Date.now(),
  };
}

const plainDice: DiceApi = {
  prepare: async () => {},
  roll: async (request) => rollPlain(request),
  resolve: rollPlain,
  show: async () => {},
  onDecided: () => () => {},
  onSettled: () => () => {},
  kinds: () => [
    { kind: 'formula', label: 'Dice', hint: 'Any dice, such as 2d6+3', needsFormula: true },
  ],
};
