import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { requestSpec, type RollResult } from '@/core/dice';
import { collection } from '@/core/storage';
import type { Character, CharacterSheetState } from '@/core/types/character';
import type { Choices, DerivedSheet, RollSpec, Ruleset, Vital } from '@/rules/types';
import { toast } from '@/ui';

export type Edge = '-1' | '0' | '1';

/** What every part of a sheet needs, whether the hero is at a table or just on this device. */
export interface SheetTools {
  character: Character;
  ruleset: Ruleset;
  sheet: DerivedSheet;
  editable: boolean;
  /** Changes play values. Maps such as `vitals` and `uses` are merged, everything else is replaced. */
  patch(change: Partial<CharacterSheetState>): void;
  /** Throws dice for the hero, with the advantage that is set for the next roll. */
  roll(spec: RollSpec): Promise<RollResult>;
  edge: Edge;
  setEdge(edge: Edge): void;
  /** Saves new answers, for example other spells after a rest. */
  rechoose(choices: Choices): void;
}

export const SheetContext = createContext<SheetTools | null>(null);
export function useSheet(): SheetTools {
  const tools = useContext(SheetContext);
  if (!tools) throw new Error('This part belongs inside a character sheet');
  return tools;
}

const MERGED = ['vitals', 'uses', 'coins', 'ready', 'extra'] as const;

export function mergeSheet(sheet: CharacterSheetState, change: Partial<CharacterSheetState>): CharacterSheetState {
  const next: CharacterSheetState = { ...sheet, ...change };
  for (const key of MERGED) if (change[key]) Object.assign(next, { [key]: { ...sheet[key], ...change[key] } });
  return next;
}

export const vitalNow = (character: Character, vital: Vital) => Math.min(vital.max, Math.max(0, character.sheet.vitals[vital.id] ?? vital.start));

/** Applies what a roll does to the one who rolled. At a table the table does this for everybody. */
export function effectsOn(character: Character, sheet: DerivedSheet, result: RollResult): { vitals: Record<string, number>; notes: string[] } {
  const vitals: Record<string, number> = {};
  const notes: string[] = [];
  for (const effect of result.outcome.effects) {
    if (effect.on !== 'actor' || !effect.delta) continue;
    const vital = sheet.vitals.find((one) => one.id === effect.resource);
    if (!vital) continue;
    const now = vitals[vital.id] ?? vitalNow(character, vital);
    const next = Math.min(vital.max, Math.max(0, now + effect.delta));
    if (next === now) continue;
    vitals[vital.id] = next;
    notes.push(`${next > now ? '+' : '−'}${Math.abs(next - now)} ${vital.label}`);
  }
  return { vitals, notes };
}

/** A sheet that belongs to a hero saved on this device, away from any table. */
export function useSoloSheet(character: Character, ruleset: Ruleset): SheetTools {
  const [edge, setEdge] = useState<Edge>('0');
  const sheet = useMemo(() => ruleset.derive(character.choices), [ruleset, character.choices]);
  // Several quick changes build on each other, even before the saved record comes back.
  const latest = useRef(character);
  if (latest.current.id !== character.id || character.updatedAt >= latest.current.updatedAt) latest.current = character;

  const save = useCallback((next: Character) => {
    latest.current = next;
    collection<Character>('characters')
      .put(next)
      .catch(() => toast({ text: 'This change could not be saved on this device.', tone: 'bad' }));
  }, []);
  const patch = useCallback((change: Partial<CharacterSheetState>) => save({ ...latest.current, sheet: mergeSheet(latest.current.sheet, change), updatedAt: Date.now() }), [save]);
  const rechoose = useCallback((choices: Choices) => save({ ...latest.current, choices, updatedAt: Date.now() }), [save]);

  const roll = useCallback(
    async (spec: RollSpec) => {
      const harm = spec.rollType === 'damage';
      const result = await requestSpec(spec, { actorId: character.id, actorName: character.name, ...(edge !== '0' && !harm ? { advantage: Number(edge) } : {}) });
      if (!harm) setEdge('0');
      const { vitals, notes } = effectsOn(latest.current, sheet, result);
      if (notes.length) {
        patch({ vitals });
        toast({ text: `${character.name}: ${notes.join(', ')}`, tone: 'good' });
      }
      return result;
    },
    [character.id, character.name, edge, patch, sheet],
  );
  return useMemo(() => ({ character, ruleset, sheet, editable: true, patch, rechoose, roll, edge, setEdge }), [character, ruleset, sheet, patch, rechoose, roll, edge]);
}

/** Vitals that are spell slots stand beside the spells, not beside the wounds. */
export const isSlot = (vital: Vital) => /^(spell-)?slots?-/.test(vital.id) || /slots?$/i.test(vital.id.replace(/^armou?r.*/, ''));

export const statsOf = (sheet: DerivedSheet): Record<string, string> => Object.fromEntries(sheet.stats.map((stat) => [stat.id, stat.value]));

/** The one that counts for staying on your feet. */
export const mainVital = (sheet: DerivedSheet): Vital | undefined => sheet.vitals.find((vital) => /^(hp|hit-?points|hearts|health)$/.test(vital.id)) ?? sheet.vitals[0];

/** Starts at nothing and has no real limit, such as temporary Hit Points. */
export const isOpen = (vital: Vital) => vital.style === 'pool' && vital.start === 0 && vital.max >= 50;
