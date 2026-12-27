import { together, dispatch, type KnownAction, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { PlayRules, Ruleset } from '@/rules/types';
import { vitalValue } from './lib';

type Rest = PlayRules['rests'][number];

export interface RestPlan {
  actions: KnownAction[];
  /** What comes back, for each hero: "3 Hit Points", "Second Wind". */
  lines: { characterId: string; name: string; back: string[] }[];
}

const plain = (word: string) => word.toLowerCase().replace(/^per /, '');

/** What a rest gives back by itself. Everything a player chooses during it is up to them. */
export function planRest(session: SessionState, ruleset: Ruleset, rest: Rest): RestPlan {
  const plan: RestPlan = { actions: [], lines: [] };
  const restored = new Set(rest.restores.map(plain));
  const comesBack = (when: string | undefined) => when !== undefined && restored.has(plain(when));
  for (const { character } of Object.values(sliceOf(session, 'characters'))) {
    const sheet = ruleset.derive(character.choices);
    const vitals: Record<string, number> = {};
    const uses: Record<string, number> = {};
    const back: string[] = [];
    for (const vital of sheet.vitals) {
      if (!restored.has(plain(vital.id)) && !comesBack(vital.recovers)) continue;
      const now = vitalValue(character.sheet.vitals, vital);
      if (now === vital.start) continue;
      vitals[vital.id] = vital.start;
      back.push(`${Math.abs(vital.start - now)} ${vital.label}`);
    }
    for (const feature of sheet.features) {
      if (!feature.uses || !comesBack(feature.uses.per) || !character.sheet.uses[feature.id]) continue;
      uses[feature.id] = 0;
      back.push(feature.name);
    }
    plan.lines.push({ characterId: character.id, name: character.name, back });
    if (back.length) plan.actions.push({ type: 'characters/sheet', payload: { id: character.id, patch: { vitals, uses } } });
  }
  return plan;
}

/** Takes the rest. Resolves to a function that takes it back, where that is possible. */
export async function takeRest(plan: RestPlan, rest: Rest, byId: string, logId: string): Promise<(() => boolean) | null> {
  const told = plan.lines.filter((line) => line.back.length).map((line) => `${line.name}: ${line.back.join(', ')}`);
  return together(async () => {
    for (const action of plan.actions) await dispatch(action);
    await dispatch({
      type: 'log/add',
      payload: { entry: { id: logId, at: Date.now(), kind: 'event', byId, name: '', text: `${rest.label}. ${told.join('. ') || 'Nobody needed anything back'}.`, visibility: 'all' } },
    });
  });
}
