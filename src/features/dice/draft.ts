/** The roll that is being put together, on the dice page and in the small roller. */
import { useMemo, useState } from 'react';
import type { RollRequest } from '@/core/dice/types';
import type { RollType } from '@/rules/types';
import { formatFormula, formulaProblem } from './engine/notation';
import { bonusOf, changeDie, setBonus, termsOf } from './engine/pool';
import { nodeOf } from './engine/resolve';

export interface Draft {
  /** A roll type of the game, or 'formula' for any dice. */
  kind: string;
  formula: string;
  /** Above 0 is advantage, below 0 disadvantage. */
  edge: number;
  target: number | null;
  /** Name of a saved roll. */
  label?: string;
}

/** The dice of a roll type as a formula that can be changed: "1d12[Hope] + 1d12[Fear]". */
export function formulaOfType(type: Pick<RollType, 'dice'>): string {
  return type.dice.map((group, i) => `${group.sign === -1 ? '- ' : i ? '+ ' : ''}${formatFormula(nodeOf(group))}`).join(' ');
}

export const draftOf = (type: RollType | undefined): Draft =>
  type ? { kind: type.id, formula: formulaOfType(type), edge: 0, target: null } : { kind: 'formula', formula: '1d20', edge: 0, target: null };

/** Plain dice have a roll type for each size. They say no more than "any dice". */
export const isPlainType = (type: RollType) => /^(d\d+|dice|free|plain)/.test(type.id) || type.group === 'Dice';

export function requestOf(draft: Draft, gameId: string, type: RollType | undefined, who: Partial<RollRequest> = {}): RollRequest {
  const label = draft.label ?? (type && draft.kind !== 'formula' ? type.label : undefined);
  return {
    gameId,
    kind: draft.kind,
    formula: draft.formula.trim(),
    ...(label ? { label } : {}),
    ...(draft.edge ? { advantage: draft.edge } : {}),
    ...(draft.target !== null ? { target: draft.target } : {}),
    ...who,
  };
}

/** Everything the controls need to build a roll. */
export function useDraft(types: readonly RollType[]) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(types.find((t) => t.compare !== 'none') ?? types[0]));
  return useMemo(() => {
    const type = types.find((t) => t.id === draft.kind);
    const problem = draft.formula.trim() ? formulaProblem(draft.formula) : 'Pick at least one die';
    const change = (part: Partial<Draft>) => setDraft((old) => ({ ...old, ...part }));
    return {
      draft,
      type,
      problem,
      bonus: bonusOf(draft.formula),
      setDraft,
      change,
      /** Starts from a roll type of the game. */
      pick: (id: string) => setDraft((old) => {
        const next = types.find((t) => t.id === id);
        return next ? { ...draftOf(next), target: next.compare !== 'none' && old.target !== null ? old.target : null } : { ...old, kind: 'formula' };
      }),
      addDie: (die: string, by: number) =>
        setDraft((old) => {
          const formula = changeDie(old.formula, die, by);
          return { ...old, formula, label: undefined };
        }),
      setBonus: (value: number) => setDraft((old) => ({ ...old, formula: setBonus(old.formula, value) })),
      clear: () => setDraft((old) => ({ ...old, kind: 'formula', formula: '', edge: 0, label: undefined })),
      /** True when nothing but a flat number is left. */
      empty: termsOf(draft.formula).every((t) => t.node.type === 'number'),
    };
  }, [draft, types]);
}
export type DraftTools = ReturnType<typeof useDraft>;
