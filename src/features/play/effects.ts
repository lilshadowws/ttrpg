import { dispatch, getSession, type KnownAction, type SessionState } from '@/core/session';
import { sliceOf } from '@/core/session/engine';
import type { RollResult } from '@/core/dice';
import type { Character } from '@/core/types/character';
import type { Ruleset } from '@/rules/types';
import { vitalValue } from './lib';

export interface EffectPlan {
  actions: KnownAction[];
  /** What happened, in words: "Mira gains 1 Hope". */
  notes: string[];
}

const amount = (delta: number) => (delta > 0 ? `gains ${delta}` : `loses ${-delta}`);

/** The character that rolled. The dice know the character itself or its figure on the board. */
export function rollerOf(session: SessionState, result: RollResult): Character | undefined {
  const { actorId } = result.request;
  if (!actorId) return undefined;
  const characters = sliceOf(session, 'characters');
  if (characters[actorId]) return characters[actorId].character;
  for (const scene of Object.values(sliceOf(session, 'encounter').scenes)) {
    const characterId = scene.tokens[actorId]?.characterId;
    if (characterId) return characters[characterId]?.character;
  }
  return undefined;
}

/**
 * What a roll changes at the table: Hope for the hero, Fear for the game master. The dice only report it.
 * Effects on a target are not here, because hitting someone is a decision of its own.
 */
export function planEffects(session: SessionState, ruleset: Ruleset, result: RollResult): EffectPlan {
  const plan: EffectPlan = { actions: [], notes: [] };
  const roller = rollerOf(session, result);
  const change = (character: Character, resource: string, delta: number) => {
    const vital = ruleset.derive(character.choices).vitals.find((one) => one.id === resource);
    if (!vital) return;
    const before = vitalValue(character.sheet.vitals, vital);
    const after = Math.min(vital.max, Math.max(0, before + delta));
    if (after === before) return;
    plan.actions.push({ type: 'characters/sheet', payload: { id: character.id, patch: { vitals: { [vital.id]: after } } } });
    plan.notes.push(`${character.name} ${amount(after - before)} ${vital.label}`);
  };
  for (const { resource, delta, on } of result.outcome.effects) {
    if (!delta) continue;
    if (on === 'actor' && roller) change(roller, resource, delta);
    const shared = ruleset.play.tableResources.find((one) => one.id === resource);
    if (shared && (on === 'gm' || on === 'party')) {
      const before = sliceOf(session, 'counters').values[resource] ?? shared.start;
      const after = Math.min(shared.max, Math.max(0, before + delta));
      if (after === before) continue;
      // One at a time, because a player's roll may only hand out single points.
      for (let i = 0; i < Math.abs(after - before); i++) {
        plan.actions.push({ type: 'counters/add', payload: { key: resource, delta: Math.sign(after - before), max: shared.max } });
      }
      plan.notes.push(`${on === 'gm' ? 'The game master' : 'The party'} ${amount(after - before)} ${shared.label}`);
    } else if (on === 'party') {
      for (const { character } of Object.values(sliceOf(session, 'characters'))) change(character, resource, delta);
    }
  }
  return plan;
}

const applied = new Set<string>();

/** Applies what a roll changes, once for each roll. Resolves to what happened, in words. */
export async function applyEffects(ruleset: Ruleset, result: RollResult): Promise<string[]> {
  const session = getSession();
  if (!session || result.hidden || applied.has(result.id)) return [];
  applied.add(result.id);
  const { actions, notes } = planEffects(session, ruleset, result);
  for (const action of actions) await dispatch(action);
  return notes;
}
