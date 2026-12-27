import { requestFromSpec, requestSpec, resolveRoll } from '@/core/dice';
import { dispatch, getSession, together, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { Character } from '@/core/types/character';
import type { PlayRules, RestChoice, RestMove, RollSpec, Ruleset, Vital } from '@/rules/types';
import { vitalValue } from './lib';

export type Rest = PlayRules['rests'][number];

/** One hero in a rest: what comes back by itself, and what they may choose to do. */
export interface Rester {
  character: Character;
  vitals: Vital[];
  /** "3 Hit Points", "Second Wind" */
  back: string[];
  patch: { vitals: Record<string, number>; uses: Record<string, number> };
  choice?: RestChoice;
}

/** A move somebody chose, and the hero it is for. */
export interface RestPick {
  move: string;
  for: string;
}
export type RestPicks = Record<string, RestPick[]>;

/** What a rest gives back. `only` is for one hero who rests alone. */
export function planRest(session: SessionState, ruleset: Ruleset, rest: Rest, only?: string): Rester[] {
  const comesBack = (when: string | undefined) => when !== undefined && rest.restores.includes(when);
  return Object.values(sliceOf(session, 'characters'))
    .filter(({ character }) => !only || character.id === only)
    .map(({ character }) => {
      const sheet = ruleset.derive(character.choices);
      const patch: Rester['patch'] = { vitals: {}, uses: {} };
      const back: string[] = [];
      for (const vital of sheet.vitals) {
        const now = vitalValue(character.sheet.vitals, vital);
        if (!comesBack(vital.recovers) || now === vital.start) continue;
        patch.vitals[vital.id] = vital.start;
        back.push(`${Math.abs(vital.start - now)} ${vital.label}`);
      }
      for (const feature of sheet.features) {
        const used = character.sheet.uses[feature.id] ?? 0;
        if (!feature.uses || !used) continue;
        const { per, partly } = feature.uses;
        const by = comesBack(per) ? used : partly && comesBack(partly.per) ? Math.min(used, partly.amount) : 0;
        if (!by) continue;
        patch.uses[feature.id] = used - by;
        back.push(by < used ? `${by} ${feature.name}` : feature.name);
      }
      return { character, vitals: sheet.vitals, back, patch, choice: sheet.restMoves?.[rest.id] };
    });
}

/** The value of a vital during the rest, with everything that happened in it so far. */
const during = (rester: Rester, vital: Vital) => rester.patch.vitals[vital.id] ?? vitalValue(rester.character.sheet.vitals, vital);

/** Makes a vital better by some points, or as good as new. Returns by how much. */
function improve(rester: Rester, vital: Vital, amount: number | 'all'): number {
  const now = during(rester, vital);
  const next =
    vital.style === 'damage'
      ? amount === 'all'
        ? 0
        : Math.max(0, now - amount)
      : amount === 'all'
        ? Math.max(now, vital.start)
        : Math.min(vital.max, now + amount);
  if (next !== now) rester.patch.vitals[vital.id] = next;
  return Math.abs(next - now);
}

/** How often this hero can still pay for a move. */
export function affordable(rester: Rester, move: RestMove): number {
  const { cost } = move;
  const vital = cost && rester.vitals.find((one) => one.id === cost.vital);
  if (!cost || !vital) return Infinity;
  const now = during(rester, vital);
  return Math.floor((vital.style === 'damage' ? vital.max - now : now) / cost.amount);
}

type Throw = (spec: RollSpec, character: Character) => Promise<number>;

/** Goes through the chosen moves one by one. Changes the patches of the heroes and tells what each move did. */
export async function playMoves(resters: Rester[], picks: RestPicks, roll: Throw): Promise<Record<string, string[]>> {
  const told: Record<string, string[]> = {};
  for (const rester of resters) {
    const { character, choice } = rester;
    for (const pick of picks[character.id] ?? []) {
      const move = choice?.moves.find((one) => one.id === pick.move);
      if (!move || affordable(rester, move) < 1) continue;
      const cost = move.cost && rester.vitals.find((one) => one.id === move.cost!.vital);
      if (cost) rester.patch.vitals[cost.id] = during(rester, cost) + move.cost!.amount * (cost.style === 'damage' ? 1 : -1);
      const target = resters.find((one) => one.character.id === pick.for) ?? rester;
      const gained: string[] = [];
      let last = 0;
      for (const { vital: id, amount } of move.gives) {
        if (typeof amount === 'object') last = Math.max(0, await roll(amount, character));
        const vital = target.vitals.find((one) => one.id === id);
        if (!vital) continue;
        const by = improve(target, vital, typeof amount === 'object' || amount === 'same' ? last : amount);
        gained.push(`${by} ${vital.label}`);
      }
      const whom = target === rester ? '' : ` for ${target.character.name}`;
      (told[character.id] ??= []).push(`${move.label}${whom}${gained.length ? ` (${gained.join(', ')})` : ''}`);
    }
  }
  return told;
}

const quietly: Throw = async (spec, character) => (await resolveRoll(requestFromSpec(spec, { actorId: character.id, actorName: character.name }))).total;
const inSight: Throw = async (spec, character) => (await requestSpec(spec, { actorId: character.id, actorName: character.name })).total;

/**
 * Takes the rest: everything that comes back by itself, and then the chosen moves. A hero who rests alone throws the
 * dice for everyone to see, a whole party gets the numbers at once. Resolves to a function that takes it all back.
 */
export async function takeRest(options: { ruleset: Ruleset; rest: Rest; picks: RestPicks; only?: string; byId: string; logId: string }): Promise<(() => boolean) | null> {
  const { ruleset, rest, picks, only, byId, logId } = options;
  const session = getSession();
  if (!session) return null;
  const resters = planRest(session, ruleset, rest, only);
  const told = await playMoves(resters, picks, only ? inSight : quietly);
  const gains: string[] = [];
  return together(async () => {
    for (const { character, patch } of resters) {
      if (Object.keys(patch.vitals).length + Object.keys(patch.uses).length) await dispatch({ type: 'characters/sheet', payload: { id: character.id, patch } });
    }
    if (!only) {
      for (const gain of rest.gains ?? []) {
        const resource = ruleset.play.tableResources.find((one) => one.id === gain.resource);
        if (!resource) continue;
        const rolled = typeof gain.amount === 'number' ? gain.amount : (await resolveRoll(requestFromSpec(gain.amount))).total;
        const before = sliceOf(session, 'counters').values[resource.id] ?? resource.start;
        const after = Math.min(resource.max, before + rolled + (gain.perHero ?? 0) * resters.length);
        await dispatch({ type: 'counters/set', payload: { key: resource.id, value: after } });
        gains.push(`${resource.owner === 'party' ? 'The party' : `The ${ruleset.meta.gameMasterTitle}`} gains ${after - before} ${resource.label}`);
      }
    }
    const lines = resters.flatMap(({ character, back }) => {
      const all = [...back, ...(told[character.id] ?? [])];
      return all.length ? [`${character.name}: ${all.join(', ')}`] : [];
    });
    const text = [rest.label, ...(lines.length ? lines : ['Nobody needed anything back']), ...gains].join('. ');
    await dispatch({ type: 'log/add', payload: { entry: { id: logId, at: Date.now(), kind: 'event', byId, name: '', text: `${text}.`, visibility: 'all' } } });
  });
}
