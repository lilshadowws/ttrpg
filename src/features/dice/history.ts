/** The last rolls of this device, and rolls that were saved to use again. */
import type { RollResult } from '@/core/dice/types';
import { collection, type StoredDoc } from '@/core/storage';
import type { DiceMacro } from './design/types';

export interface RollRecord extends StoredDoc {
  gameId: string;
  result: RollResult;
}

export const rollLog = collection<RollRecord>('dice.log');
export const macros = collection<DiceMacro>('dice.macros');

/** How many rolls are kept. */
const KEEP = 200;

export async function remember(result: RollResult): Promise<void> {
  if (result.hidden) return;
  try {
    // The look is a few kB for every roll and the dice in use are known anyway.
    const { look: _, ...rest } = result;
    await rollLog.put({ id: result.id, name: result.request.label ?? result.formula, gameId: result.request.gameId, createdAt: result.at, updatedAt: result.at, result: rest });
    const all = await rollLog.list();
    for (const old of all.slice(KEEP)) await rollLog.remove(old.id);
  } catch (error) {
    // A full disk must not break a roll.
    console.warn('The roll was not added to the history', error);
  }
}

export async function forgetAll(gameId: string): Promise<RollRecord[]> {
  const mine = (await rollLog.list()).filter((r) => r.gameId === gameId);
  for (const r of mine) await rollLog.remove(r.id);
  return mine;
}
